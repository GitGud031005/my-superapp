package com.superapp.badminton;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

class BadmintonInvitationEmailTests {

	@Test
	void aSeedAlwaysPicksTheSameLetter() {
		assertThat(BadmintonInvitationEmail.challengeFor(415L)).isEqualTo(BadmintonInvitationEmail.challengeFor(415L));
	}

	@Test
	void eachContentIdInTheHtmlHasAnInlinePng() {
		var details = new BadmintonInvitationEmail.Details("An", LocalDate.of(2026, 12, 5),
				LocalTime.of(19, 0), LocalTime.of(21, 0), "Court A", URI.create("https://example.com/court"),
				URI.create("https://example.com/rsvp#a=yes"), URI.create("https://example.com/rsvp#a=no"));
		var rendered = BadmintonInvitationEmail.render(details, BadmintonInvitationEmail.challengeFor(415L));
		var ids = rendered.inlineImages().stream().map(BadmintonInvitationEmail.InlineImage::contentId).toList();

		assertThat(ids).containsExactlyInAnyOrder("badminton-poster", "badminton-challenge", "badminton-accept",
				"badminton-decline");
		assertThat(Pattern.compile("cid:([a-z-]+)").matcher(rendered.html()).results().map(MatchResult::group)
			.map((cid) -> cid.substring(4)).toList()).containsExactlyInAnyOrderElementsOf(ids);
		assertThat(rendered.inlineImages()).allSatisfy((image) -> assertThat(image.png()).startsWith((byte) 0x89,
				(byte) 'P', (byte) 'N', (byte) 'G'));
	}

	@Test
	void accessingAnInlineImageCannotChangeTheCachedPoster() {
		var original = BadmintonInvitationArtwork.poster("Thứ Bảy");
		var image = new BadmintonInvitationEmail.InlineImage("badminton-poster", original);
		byte[] bytes = image.png();
		bytes[0] = 0;
		assertThat(BadmintonInvitationArtwork.poster("Thứ Bảy")).isSameAs(original);
		assertThat(image.png()[0]).isEqualTo((byte) 0x89);
	}

}
