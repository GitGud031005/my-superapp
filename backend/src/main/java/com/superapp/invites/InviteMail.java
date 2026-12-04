package com.superapp.invites;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import com.superapp.invites.InvitesApi.Mail;
import com.superapp.invites.InvitesApi.Schedule;
import com.superapp.ledger.MemberDirectory.Contact;

/**
 * Fills {@code resources/invites/email.html}. Every PNG in {@code resources/invites/images} is attached under its file name
 * as content id; files named {@code letter-*.png} are alternatives, and each mail shows one of them as {@code cid:letter}.
 */
@Component
class InviteMail {

	private static final String LETTER_PREFIX = "letter-";

	private static final String[] WEEKDAYS = { "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật" };

	private static final DateTimeFormatter DAY_MONTH = DateTimeFormatter.ofPattern("dd/MM");

	private static final DateTimeFormatter HOUR_MINUTE = DateTimeFormatter.ofPattern("HH:mm");

	private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{(\\w+)}}");

	private final String publicUrl;

	private final String html;

	private final String text;

	private final Map<String, String> images = new LinkedHashMap<>();

	private final List<String> letters;

	InviteMail(InvitesProperties properties) {
		this.publicUrl = properties.publicUrl().replaceAll("/+$", "");
		try {
			this.html = new ClassPathResource("invites/email.html").getContentAsString(StandardCharsets.UTF_8);
			this.text = new ClassPathResource("invites/email.txt").getContentAsString(StandardCharsets.UTF_8);
			for (Resource image : new PathMatchingResourcePatternResolver().getResources("classpath*:invites/images/*.png")) {
				images.put(image.getFilename().replaceFirst("\\.png$", ""),
						Base64.getEncoder().encodeToString(image.getContentAsByteArray()));
			}
		}
		catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
		this.letters = images.keySet().stream().filter((name) -> name.startsWith(LETTER_PREFIX)).sorted().toList();
	}

	Map<String, String> images() {
		return images;
	}

	Mail render(Contact contact, Schedule schedule, LocalDate playDate, String token) {
		String weekday = weekday(playDate.getDayOfWeek());
		String link = publicUrl + "/ledger/rsvp#t=" + token;
		String start = HOUR_MINUTE.format(schedule.startTime());
		String end = HOUR_MINUTE.format(schedule.endTime());
		Map<String, String> values = Map.of("name", contact.name(), "weekday", weekday, "date", DAY_MONTH.format(playDate),
				"time", start + "–" + end, "startTime", start, "endTime", end, "venue", schedule.venue(), "mapUrl", mapUrl(schedule),
				"yesUrl", link + "&a=yes", "noUrl", link + "&a=no");
		String subject = "🏸 %s ơi, nhận kèo cầu %s?".formatted(contact.name(),
				weekday.substring(0, 1).toLowerCase(Locale.ROOT) + weekday.substring(1));
		return new Mail(contact.id(), contact.email(), subject, fill(html, values, true), fill(text, values, false), inline());
	}

	private Map<String, String> inline() {
		Map<String, String> inline = new LinkedHashMap<>();
		images.keySet().stream().filter((name) -> !name.startsWith(LETTER_PREFIX)).forEach((name) -> inline.put(name, name));
		if (!letters.isEmpty()) {
			inline.put("letter", letters.get(ThreadLocalRandom.current().nextInt(letters.size())));
		}
		return inline;
	}

	private static String mapUrl(Schedule schedule) {
		return schedule.mapUrl().isEmpty()
				? "https://www.google.com/maps/search/?api=1&query=" + URLEncoder.encode(schedule.venue(), StandardCharsets.UTF_8)
				: schedule.mapUrl();
	}

	private static String weekday(DayOfWeek day) {
		return WEEKDAYS[day.getValue() - 1];
	}

	private static String fill(String template, Map<String, String> values, boolean escape) {
		return PLACEHOLDER.matcher(template).replaceAll((match) -> {
			String value = values.getOrDefault(match.group(1), match.group());
			return Matcher.quoteReplacement(escape ? HtmlUtils.htmlEscape(value, StandardCharsets.UTF_8.name()) : value);
		});
	}

}
