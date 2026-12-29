package com.superapp.invites;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.superapp.badminton.BadmintonInvitationEmail;
import com.superapp.invites.InviteTokens.Link;
import com.superapp.invites.InvitesApi.Mail;
import com.superapp.invites.InvitesApi.Outbox;
import com.superapp.invites.InvitesApi.Schedule;
import com.superapp.invites.InvitesService.MailKind;
import com.superapp.invites.InvitesService.MailRequest;

@Component
class InviteMail {

	private final String publicUrl;

	private final InviteTokens tokens;

	InviteMail(InvitesProperties properties, InviteTokens tokens) {
		this.publicUrl = properties.publicUrl().replaceAll("/+$", "");
		this.tokens = tokens;
	}

	Outbox render(MailRequest request) {
		var contact = request.contact();
		Schedule schedule = request.schedule();
		LocalDate playDate = request.playDate();
		UUID memberId = contact.id();
		var rendered = request.kind() == MailKind.REMINDER
				? BadmintonInvitationEmail.reminder(playDate, schedule.startTime(), schedule.endTime(), schedule.venue(),
						schedule.courtNumber())
				: invitation(memberId, playDate, schedule);

		Map<String, String> inline = new LinkedHashMap<>();
		Map<String, String> images = new LinkedHashMap<>();
		for (var image : rendered.inlineImages()) {
			inline.put(image.contentId(), image.contentId());
			images.put(image.contentId(), Base64.getEncoder().encodeToString(image.png()));
		}
		var mail = new Mail(memberId, contact.email(), rendered.subject(), rendered.html(), rendered.plainText(), inline);
		return new Outbox(playDate, List.of(mail), images);
	}

	private BadmintonInvitationEmail.Rendered invitation(UUID memberId, LocalDate playDate, Schedule schedule) {
		String link = publicUrl + "/ledger/rsvp#t=" + tokens.sign(new Link(memberId, playDate));
		var details = new BadmintonInvitationEmail.Details(playDate,
				schedule.startTime(), schedule.endTime(), schedule.venue(), mapUrl(schedule), URI.create(link + "&a=yes"),
				URI.create(link + "&a=no"));
		long seed = memberId.getMostSignificantBits() ^ memberId.getLeastSignificantBits()
				^ (playDate.toEpochDay() * 0x9E3779B97F4A7C15L);
		return BadmintonInvitationEmail.render(details, BadmintonInvitationEmail.challengeFor(seed));
	}

	private static URI mapUrl(Schedule schedule) {
		return URI.create(schedule.mapUrl().isEmpty()
				? "https://www.google.com/maps/search/?api=1&query=" + URLEncoder.encode(schedule.venue(), StandardCharsets.UTF_8)
				: schedule.mapUrl());
	}

}
