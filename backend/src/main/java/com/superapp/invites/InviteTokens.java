package com.superapp.invites;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

/** The shared secret: it lets the send script in, and it signs the personal link in each mail. */
@Component
class InviteTokens {

	/** Anyone holding one mail can guess a short secret offline, so a short one counts as not configured. */
	private static final int MIN_SECRET_LENGTH = 32;

	private static final String ALGORITHM = "HmacSHA256";

	private static final int PAYLOAD_BYTES = 3 * Long.BYTES;

	record Link(UUID memberId, LocalDate playDate) {

	}

	private final byte[] secret;

	InviteTokens(InvitesProperties properties) {
		this.secret = properties.secret().strip().getBytes(StandardCharsets.UTF_8);
	}

	boolean configured() {
		return secret.length >= MIN_SECRET_LENGTH;
	}

	boolean isKey(String presented) {
		return configured() && presented != null && MessageDigest.isEqual(secret, presented.getBytes(StandardCharsets.UTF_8));
	}

	String sign(Link link) {
		byte[] payload = ByteBuffer.allocate(PAYLOAD_BYTES)
			.putLong(link.memberId().getMostSignificantBits())
			.putLong(link.memberId().getLeastSignificantBits())
			.putLong(link.playDate().toEpochDay())
			.array();
		return encode(payload) + "." + encode(mac(payload));
	}

	Optional<Link> verify(String token) {
		if (!configured()) {
			return Optional.empty();
		}
		String[] parts = token.split("\\.", -1);
		if (parts.length != 2) {
			return Optional.empty();
		}
		byte[] payload;
		byte[] signature;
		try {
			payload = Base64.getUrlDecoder().decode(parts[0]);
			signature = Base64.getUrlDecoder().decode(parts[1]);
		}
		catch (IllegalArgumentException ex) {
			return Optional.empty();
		}
		if (payload.length != PAYLOAD_BYTES || !MessageDigest.isEqual(mac(payload), signature)) {
			return Optional.empty();
		}
		ByteBuffer buffer = ByteBuffer.wrap(payload);
		return Optional.of(new Link(new UUID(buffer.getLong(), buffer.getLong()), LocalDate.ofEpochDay(buffer.getLong())));
	}

	private byte[] mac(byte[] payload) {
		try {
			Mac mac = Mac.getInstance(ALGORITHM);
			mac.init(new SecretKeySpec(secret, ALGORITHM));
			return mac.doFinal(payload);
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException(ex);
		}
	}

	private static String encode(byte[] bytes) {
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

}
