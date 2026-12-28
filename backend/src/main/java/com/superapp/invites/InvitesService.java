package com.superapp.invites;

import java.net.URI;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.superapp.identity.CurrentUser;
import com.superapp.invites.InviteTokens.Link;
import com.superapp.invites.InvitesApi.PendingOutbox;
import com.superapp.invites.InvitesApi.Overview;
import com.superapp.invites.InvitesApi.Person;
import com.superapp.invites.InvitesApi.Rsvp;
import com.superapp.invites.InvitesApi.Schedule;
import com.superapp.invites.InvitesRepository.Invitation;
import com.superapp.ledger.MemberDirectory;
import com.superapp.ledger.MemberDirectory.Contact;

@Service
@Transactional
class InvitesService {

	static final String OTHER_ACCOUNT = "This invitation belongs to another Google account.";

	private static final Schedule UNSAVED = new Schedule(false, DayOfWeek.SATURDAY.getValue(), LocalTime.of(19, 0),
			LocalTime.of(21, 0), "", "", DayOfWeek.THURSDAY.getValue());

	private final InvitesRepository repository;

	private final MemberDirectory directory;

	private final InviteTokens tokens;

	private final Clock clock;

	InvitesService(InvitesRepository repository, MemberDirectory directory, InviteTokens tokens, Clock clock) {
		this.repository = repository;
		this.directory = directory;
		this.tokens = tokens;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	Overview overview() {
		Schedule schedule = schedule();
		LocalDate playDate = nextPlayDate(schedule);
		Set<UUID> recipients = repository.recipientIds();
		Map<UUID, Invitation> invitations = repository.invitations(playDate);
		List<Person> people = directory.contacts().stream().map((contact) -> {
			Invitation invitation = invitations.get(contact.id());
			return new Person(contact.id(), contact.name(), contact.email(),
					contact.email() != null && recipients.contains(contact.id()),
					invitation == null ? null : invitation.going(), invitation == null ? null : invitation.lastSentOn());
		}).toList();
		return new Overview(tokens.configured(), schedule, playDate, people);
	}

	Overview save(Schedule schedule) {
		if (schedule.venue().codePoints().anyMatch(Character::isISOControl)) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "The venue must not contain control characters.");
		}
		if (!schedule.mapUrl().isEmpty()) {
			validateMapUrl(schedule.mapUrl());
		}
		Schedule cleaned = new Schedule(schedule.enabled(), schedule.playDay(), schedule.startTime(), schedule.endTime(),
				schedule.venue().strip(), schedule.mapUrl(), schedule.sendDay());
		if (cleaned.enabled() && cleaned.venue().isEmpty()) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "Write where you play before turning invitations on.");
		}
		if (!cleaned.endTime().isAfter(cleaned.startTime())) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "The end time must be after the start time.");
		}
		repository.saveSchedule(cleaned);
		return overview();
	}

	Overview setReceives(UUID memberId, boolean receives) {
		Contact contact = contact(memberId);
		if (!receives) {
			repository.removeRecipient(memberId);
		}
		else if (contact.email() == null) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "Add an email for this member first.");
		}
		else {
			repository.addRecipient(memberId);
		}
		return overview();
	}

	record MailRequest(Contact contact, Schedule schedule, LocalDate playDate) {

	}

	record PendingMail(LocalDate playDate, Optional<MailRequest> request) {

	}

	private record DueInvitations(Schedule schedule, LocalDate playDate, List<Contact> contacts) {

	}

	@Transactional(readOnly = true)
	PendingOutbox outbox() {
		DueInvitations due = dueInvitations();
		return new PendingOutbox(due.playDate(), due.contacts().stream().map(Contact::id).toList());
	}

	@Transactional(readOnly = true)
	PendingMail outboxMail(UUID memberId) {
		DueInvitations due = dueInvitations();
		var request = due.contacts().stream()
			.filter((contact) -> contact.id().equals(memberId))
			.findFirst()
			.map((contact) -> new MailRequest(contact, due.schedule(), due.playDate()));
		return new PendingMail(due.playDate(), request);
	}

	/** From the send day until the play day, whoever has not answered gets one mail a day. */
	private DueInvitations dueInvitations() {
		Schedule schedule = schedule();
		LocalDate today = today();
		LocalDate playDate = today.with(TemporalAdjusters.nextOrSame(DayOfWeek.of(schedule.playDay())));
		LocalDate firstSend = playDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.of(schedule.sendDay())));
		if (!schedule.enabled() || today.isBefore(firstSend)) {
			return new DueInvitations(schedule, playDate, List.of());
		}
		Set<UUID> recipients = repository.recipientIds();
		Map<UUID, Invitation> invitations = repository.invitations(playDate);
		var contacts = directory.contacts().stream()
			.filter((contact) -> contact.email() != null && recipients.contains(contact.id()))
			.filter((contact) -> {
				Invitation invitation = invitations.get(contact.id());
				return invitation == null || (invitation.going() == null && !today.equals(invitation.lastSentOn()));
			})
			.toList();
		return new DueInvitations(schedule, playDate, contacts);
	}

	/**
	 * One mail for trying things out, never recorded as sent. If a member has this address the buttons work for them,
	 * otherwise they lead to the "link not valid" page.
	 */
	@Transactional(readOnly = true)
	MailRequest preview(String email) {
		Schedule schedule = schedule();
		if (schedule.venue().isBlank()) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "Write where you play first.");
		}
		Contact contact = directory.contacts()
			.stream()
			.filter((candidate) -> email.strip().equalsIgnoreCase(candidate.email()))
			.findFirst()
			.orElseGet(() -> new Contact(new UUID(0, 0), "bạn", email.strip()));
		return new MailRequest(contact, schedule, nextPlayDate(schedule));
	}

	void markSent(UUID memberId, LocalDate playDate) {
		contact(memberId);
		repository.markSent(memberId, playDate, today());
	}

	@Transactional(readOnly = true)
	Rsvp lookup(Link link, CurrentUser user) {
		Contact contact = invited(link);
		if (!user.emailVerified() || contact.email() == null || !contact.email().strip().equalsIgnoreCase(user.email())) {
			throw new InviteException(HttpStatus.FORBIDDEN, OTHER_ACCOUNT);
		}
		Schedule schedule = schedule();
		// After the play day is moved, an answer for the old date would be saved where nobody looks.
		if (!link.playDate().equals(nextPlayDate(schedule))) {
			throw new InviteException(HttpStatus.GONE, "This session has passed or been moved.");
		}
		Invitation invitation = repository.invitations(link.playDate()).get(link.memberId());
		return new Rsvp(contact.name(), link.playDate(), schedule.startTime(), schedule.endTime(), schedule.venue(),
				schedule.mapUrl(), invitation == null ? null : invitation.going());
	}

	Rsvp answer(Link link, boolean going, boolean onlyIfUnanswered, CurrentUser user) {
		lookup(link, user);
		repository.answer(link.memberId(), link.playDate(), going, onlyIfUnanswered);
		return lookup(link, user);
	}

	private static void validateMapUrl(String mapUrl) {
		URI uri;
		try {
			uri = URI.create(mapUrl);
		}
		catch (IllegalArgumentException ex) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "Write a valid HTTPS map link.");
		}
		if (!"https".equals(uri.getScheme()) || uri.getHost() == null) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "Write a valid HTTPS map link.");
		}
	}

	private Contact contact(UUID memberId) {
		return directory.contacts()
			.stream()
			.filter((contact) -> contact.id().equals(memberId))
			.findFirst()
			.orElseThrow(() -> new InviteException(HttpStatus.NOT_FOUND, "This member does not exist."));
	}

	private Contact invited(Link link) {
		return directory.contacts()
			.stream()
			.filter((contact) -> contact.id().equals(link.memberId()))
			.findFirst()
			.orElseThrow(() -> new InviteException(HttpStatus.NOT_FOUND, "This invitation link is not valid."));
	}

	private Schedule schedule() {
		return repository.schedule().orElse(UNSAVED);
	}

	private LocalDate today() {
		return LocalDate.now(clock);
	}

	private LocalDate nextPlayDate(Schedule schedule) {
		return today().with(TemporalAdjusters.nextOrSame(DayOfWeek.of(schedule.playDay())));
	}

}
