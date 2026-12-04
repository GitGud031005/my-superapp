package com.superapp.invites;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.superapp.invites.InviteTokens.Link;

class InviteTokensTests {

	private static final String SECRET = "test-secret-0123456789-0123456789";

	private final InviteTokens tokens = tokens(SECRET);

	private final Link link = new Link(UUID.randomUUID(), LocalDate.of(2026, 12, 5));

	private static InviteTokens tokens(String secret) {
		return new InviteTokens(new InvitesProperties(secret, "http://localhost"));
	}

	@Test
	void readsBackWhatItSigned() {
		assertThat(tokens.verify(tokens.sign(link))).contains(link);
	}

	@Test
	void rejectsTamperedForeignAndMalformedTokens() {
		String token = tokens.sign(link);
		String other = tokens.sign(new Link(UUID.randomUUID(), link.playDate()));

		assertThat(tokens.verify(other.split("\\.")[0] + "." + token.split("\\.")[1])).isEmpty();
		assertThat(tokens("another-secret-0123456789-012345").verify(token)).isEmpty();
		assertThat(tokens.verify("")).isEmpty();
		assertThat(tokens.verify("a.b.c")).isEmpty();
		assertThat(tokens.verify("!!.??")).isEmpty();
	}

	@Test
	void treatsAShortSecretAsNotConfigured() {
		InviteTokens weak = tokens("short");

		assertThat(weak.configured()).isFalse();
		assertThat(weak.isKey("short")).isFalse();
		assertThat(weak.verify(tokens.sign(link))).isEmpty();
	}

	@Test
	void acceptsOnlyTheExactKey() {
		assertThat(tokens.isKey(SECRET)).isTrue();
		assertThat(tokens.isKey(SECRET + "x")).isFalse();
		assertThat(tokens.isKey(null)).isFalse();
	}

}
