package com.superapp.badminton;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.net.URI;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class BadmintonInvitationEmailTests {

	@ParameterizedTest
	@ValueSource(strings = { "KÈO CẦU", "THỨ HAI", "THỨ BA", "THỨ TƯ", "THỨ NĂM", "THỨ SÁU", "THỨ BẢY", "CHỦ NHẬT" })
	void headlineLeavesRoomForVietnameseMarksAboveAndBelow(String text) {
		var image = new BufferedImage(700, 138, BufferedImage.TYPE_INT_ARGB);
		var graphics = image.createGraphics();
		try {
			BadmintonInvitationArtwork.headline(graphics, text, 0, 0, false);
		}
		finally {
			graphics.dispose();
		}

		// Only check the opaque tiles, excluding the translucent drop shadow.
		int width = 0;
		while (width < image.getWidth() && image.getRGB(width, 0) >>> 24 == 255) {
			width++;
		}
		assertThat(width).isPositive();
		var edge = image.getRGB(0, 0, width, 1, null, 0, width);
		for (int y = 0; y < 6; y++) {
			assertThat(image.getRGB(0, y, width, 1, null, 0, width)).isEqualTo(edge);
			assertThat(image.getRGB(0, image.getHeight() - 1 - y, width, 1, null, 0, width)).isEqualTo(edge);
		}
	}

	@Test
	void aSeedAlwaysPicksTheSameLetter() {
		assertThat(BadmintonInvitationEmail.challengeFor(415L)).isEqualTo(BadmintonInvitationEmail.challengeFor(415L));
	}

	private static BadmintonInvitationEmail.Rendered invitation() {
		var details = new BadmintonInvitationEmail.Details(LocalDate.of(2026, 12, 5),
				LocalTime.of(19, 0), LocalTime.of(21, 0), "Court A", URI.create("https://example.com/court"),
				URI.create("https://example.com/rsvp#a=yes"), URI.create("https://example.com/rsvp#a=no"));
		return BadmintonInvitationEmail.render(details, BadmintonInvitationEmail.challengeFor(415L));
	}

	@Test
	void blankInboxPreviewPrecedesTheVisibleLetterAndStaysOutOfPlainText() {
		var rendered = invitation();
		assertThat(rendered.subject()).isEqualTo("Thư thách đấu");
		assertThat(rendered.html()).containsPattern(
				"<body[^>]*>\\s*<div aria-hidden=\"true\" style=\"display:none[^\"]*\">(?:&#847;&zwnj;&nbsp;){80,}</div>\\s*<table");
		assertThat(rendered.html()).contains("PHANTOM TROUPE", "19:00–21:00", "Court A",
				"href=\"https://example.com/rsvp#a=yes\"", "href=\"https://example.com/rsvp#a=no\"");
		assertThat(rendered.plainText()).startsWith("PHANTOM TROUPE").doesNotContain("&zwnj;", "&#847;", "&nbsp;");
	}

	@Test
	void eachContentIdInTheHtmlHasAnInlinePng() {
		var rendered = invitation();
		var ids = rendered.inlineImages().stream().map(BadmintonInvitationEmail.InlineImage::contentId).toList();

		assertThat(ids).containsExactlyInAnyOrder("an-tich", "mat-thu", "badminton-accept", "badminton-decline");
		assertThat(Pattern.compile("cid:([a-z-]+)").matcher(rendered.html()).results().map(MatchResult::group)
			.map((cid) -> cid.substring(4)).toList()).containsExactlyInAnyOrderElementsOf(ids);
		assertThat(rendered.inlineImages()).allSatisfy((image) -> assertThat(image.png()).startsWith((byte) 0x89,
				(byte) 'P', (byte) 'N', (byte) 'G'));
	}

	@Test
	void reminderShowsTheScheduleWithoutReplyActionsEvenWithImagesDisabled() {
		var mail = BadmintonInvitationEmail.reminder(LocalDate.of(2027, 1, 3), LocalTime.of(18, 0),
				LocalTime.of(20, 0), "Sân <A> & B", "5");
		assertThat(mail.subject()).isEqualTo("Thư xác nhận");
		assertThat(mail.html()).contains("Chủ Nhật · 03/01", "18:00–20:00", "Sân &lt;A&gt; &amp; B", ">5</strong>",
				"Chốt kèo", "display:none", "cid:loi-hen", "max-width:638px", "width=\"630\"")
			.doesNotContain(mail.subject(), "Ngày mai, y hẹn", "Sân <A>", "<a ", "<button", "/ledger/rsvp",
					"Phantom Troupe", "cid:mat-na", "#151515", "NGÀY ĐÁNH", "GIỜ LÊN SÂN", "ĐỊA ĐIỂM");
		assertThat(mail.plainText()).contains("Chốt kèo", "Chủ Nhật · 03/01", "18:00–20:00", "Sân <A> & B · Sân 5")
			.doesNotContain("http", "&nbsp;", "Vợt thì mai mang", "cớ thua", "Phantom Troupe");
		assertThat(mail.inlineImages()).hasSize(1).allSatisfy(image -> {
			assertThat(mail.html()).contains("cid:" + image.contentId());
			assertThat(image.png()).startsWith((byte) 0x89, (byte) 'P', (byte) 'N', (byte) 'G');
		});
	}

	@Test
	void accessingAnInlineImageCannotChangeTheCachedPoster() {
		var original = BadmintonInvitationArtwork.poster("Thứ Bảy");
		var image = new BadmintonInvitationEmail.InlineImage("an-tich", original);
		byte[] bytes = image.png();
		bytes[0] = 0;
		assertThat(BadmintonInvitationArtwork.poster("Thứ Bảy")).isSameAs(original);
		assertThat(image.png()[0]).isEqualTo((byte) 0x89);
	}

}
