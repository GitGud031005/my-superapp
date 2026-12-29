package com.superapp.invites;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.superapp.identity.CurrentUser;
import com.superapp.invites.InviteTokens.Link;
import com.superapp.invites.InvitesApi.AnswerInput;
import com.superapp.invites.InvitesApi.Outbox;
import com.superapp.invites.InvitesApi.PendingOutbox;
import com.superapp.invites.InvitesApi.PreviewInput;
import com.superapp.invites.InvitesApi.Rsvp;
import com.superapp.invites.InvitesApi.SentInput;
import com.superapp.invites.InvitesApi.TokenInput;
import com.superapp.invites.InvitesService.MailKind;

/**
 * Open to anyone at the security layer. Every method checks the key or the token before it calls the service, because the
 * service opens a transaction and strangers must not reach the database.
 */
@RestController
@RequestMapping("/api/invites")
class InviteController {

	private static final String KEY_HEADER = "X-Invite-Key";

	private final InvitesService service;

	private final InviteTokens tokens;

	private final InviteMail mail;

	private final Clock clock;

	InviteController(InvitesService service, InviteTokens tokens, InviteMail mail, Clock clock) {
		this.service = service;
		this.tokens = tokens;
		this.mail = mail;
		this.clock = clock;
	}

	@GetMapping("/outbox")
	PendingOutbox outbox(@RequestHeader(name = KEY_HEADER, required = false) String key) {
		requireKey(key);
		return service.outbox();
	}

	@GetMapping("/outbox/{memberId}")
	Outbox outboxMail(@RequestHeader(name = KEY_HEADER, required = false) String key, @PathVariable UUID memberId) {
		requireKey(key);
		var pending = service.outboxMail(memberId);
		return pending.request().map(mail::render)
			.orElseGet(() -> new Outbox(pending.playDate(), List.of(), Map.of()));
	}

	@PostMapping("/outbox/sent")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void sent(@RequestHeader(name = KEY_HEADER, required = false) String key, @Valid @RequestBody SentInput input) {
		requireKey(key);
		service.markSent(input.memberId(), input.playDate());
	}

	@PostMapping("/preview")
	Outbox preview(@RequestHeader(name = KEY_HEADER, required = false) String key, @Valid @RequestBody PreviewInput input) {
		requireKey(key);
		var kind = Boolean.TRUE.equals(input.reminder()) ? MailKind.REMINDER : MailKind.INVITATION;
		return mail.render(service.preview(input.email(), kind));
	}

	// POST, so the token stays out of access logs.
	@PostMapping("/rsvp/lookup")
	Rsvp lookup(@Valid @RequestBody TokenInput input, Authentication authentication) {
		return service.lookup(link(input.token()), guest(authentication));
	}

	@PostMapping("/rsvp")
	Rsvp answer(@Valid @RequestBody AnswerInput input, Authentication authentication) {
		return service.answer(link(input.token()), input.going(), Boolean.TRUE.equals(input.onlyIfUnanswered()), guest(authentication));
	}

	private static CurrentUser guest(Authentication authentication) {
		return CurrentUser.from(authentication)
			.orElseThrow(() -> new InviteException(HttpStatus.FORBIDDEN, InvitesService.OTHER_ACCOUNT));
	}

	private void requireKey(String key) {
		if (!tokens.isKey(key)) {
			throw new InviteException(HttpStatus.UNAUTHORIZED, "The invitation key is missing or wrong.");
		}
	}

	private Link link(String token) {
		Link link = tokens.verify(token)
			.orElseThrow(() -> new InviteException(HttpStatus.NOT_FOUND, "This invitation link is not valid."));
		if (link.playDate().isBefore(LocalDate.now(clock))) {
			throw new InviteException(HttpStatus.GONE, "This session has already passed.");
		}
		return link;
	}

}
