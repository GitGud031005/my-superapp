package com.superapp.invites;

import java.net.URI;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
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
import com.superapp.invites.InvitesApi.SplitReminder;
import com.superapp.invites.InvitesApi.SplitReview;
import com.superapp.invites.InvitesRepository.Invitation;
import com.superapp.ledger.BadmintonCharges;
import com.superapp.ledger.MemberDirectory;
import com.superapp.ledger.MemberDirectory.Contact;

@Service
@Transactional
class InvitesService {

	static final String OTHER_ACCOUNT = "This invitation belongs to another Google account.";

	private static final Schedule UNSAVED = new Schedule(false, DayOfWeek.SATURDAY.getValue(), LocalTime.of(19, 0),
			LocalTime.of(21, 0), "", "", DayOfWeek.THURSDAY.getValue(), "");

	private final InvitesRepository repository;

	private final MemberDirectory directory;

	private final InviteTokens tokens;

	private final Clock clock;

	private final BadmintonCharges charges;

	InvitesService(InvitesRepository repository, MemberDirectory directory, InviteTokens tokens, Clock clock, BadmintonCharges charges) {
		this.repository = repository;
		this.directory = directory;
		this.tokens = tokens;
		this.clock = clock;
		this.charges = charges;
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
		// Older clients omit the field. An explicit empty string clears the court number.
		String courtNumber = schedule.courtNumber() == null ? schedule().courtNumber() : schedule.courtNumber().strip();
		Schedule cleaned = new Schedule(schedule.enabled(), schedule.playDay(), schedule.startTime(), schedule.endTime(),
				schedule.venue().strip(), schedule.mapUrl(), schedule.sendDay(), courtNumber);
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

	enum MailKind {
		INVITATION, REMINDER
	}

	record MailRequest(Contact contact, Schedule schedule, LocalDate playDate, MailKind kind) {

	}

	record PendingMail(LocalDate playDate, Optional<MailRequest> request) {

	}

	private record DueInvitations(LocalDate playDate, List<MailRequest> requests) {

	}

	@Transactional(readOnly = true)
	PendingOutbox outbox() {
		Schedule schedule = schedule();
		DueInvitations due = dueInvitations(schedule);
		return new PendingOutbox(due.playDate(), due.requests().stream().map(request -> request.contact().id()).toList(),
				splitReminder(schedule));
	}

	// The morning script schedules a single wake-up. Recheck the schedule and any earlier confirmation at send time.
	private SplitReminder splitReminder(Schedule schedule) {
		if (!schedule.enabled()) {
			return null;
		}
		LocalDate today = today();
		LocalDate date = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.of(schedule.playDay())));
		var sendAt = date.atTime(schedule.endTime()).atZone(clock.getZone()).plusHours(1);
		if ((!today.equals(date) && !today.equals(sendAt.toLocalDate())) || charges.recorded(date)) {
			return null;
		}
		return new SplitReminder(date, sendAt.toInstant().toEpochMilli());
	}

	/** Read RSVP answers for the requested session, even when the weekly calendar has rolled over. */
	@Transactional(readOnly = true)
	SplitReview splitReview(LocalDate requested, CurrentUser admin) {
		Schedule schedule = schedule();
		LocalDate today = today();
		LocalDate date = requested != null ? requested
				: today.with(TemporalAdjusters.previousOrSame(DayOfWeek.of(schedule.playDay())));
		if (date.isAfter(today) || (date.equals(today) && clock.instant().isBefore(date.atTime(schedule.endTime())
				.atZone(clock.getZone()).toInstant()))) {
			throw new InviteException(HttpStatus.CONFLICT, "This session has not finished yet.");
		}
		Map<UUID, Invitation> answers = repository.invitations(date);
		boolean recorded = charges.recorded(date);
		if (!recorded && (schedule.venue().isBlank() || (date.getDayOfWeek().getValue() != schedule.playDay() && answers.isEmpty()))) {
			throw new InviteException(HttpStatus.NOT_FOUND, "No such badminton session.");
		}
		List<UUID> going = directory.contacts().stream()
			.filter(contact -> !admin.email().equalsIgnoreCase(contact.email()))
			.filter(contact -> answers.containsKey(contact.id()) && Boolean.TRUE.equals(answers.get(contact.id()).going()))
			.map(Contact::id).toList();
		return new SplitReview(date, schedule.venue(), going, recorded);
	}

	@Transactional(readOnly = true)
	PendingMail outboxMail(UUID memberId) {
		DueInvitations due = dueInvitations(schedule());
		var request = due.requests().stream().filter(item -> item.contact().id().equals(memberId)).findFirst();
		return new PendingMail(due.playDate(), request);
	}

	/** Recheck the current reply when fetching each mail, in case someone withdrew after the list was fetched. */
	private DueInvitations dueInvitations(Schedule schedule) {
		LocalDate today = today();
		LocalDate playDate = today.with(TemporalAdjusters.nextOrSame(DayOfWeek.of(schedule.playDay())));
		LocalDate firstSend = playDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.of(schedule.sendDay())));
		boolean dayBefore = today.equals(playDate.minusDays(1));
		if (!schedule.enabled() || (!dayBefore && today.isBefore(firstSend))) {
			return new DueInvitations(playDate, List.of());
		}
		Set<UUID> recipients = repository.recipientIds();
		Map<UUID, Invitation> invitations = repository.invitations(playDate);
		List<MailRequest> requests = new ArrayList<>();
		for (Contact contact : directory.contacts()) {
			if (contact.email() == null || !recipients.contains(contact.id())) {
				continue;
			}
			Invitation invitation = invitations.get(contact.id());
			if (invitation != null && today.equals(invitation.lastSentOn())) {
				continue;
			}
			Boolean going = invitation == null ? null : invitation.going();
			if (dayBefore && Boolean.TRUE.equals(going)) {
				requests.add(new MailRequest(contact, schedule, playDate, MailKind.REMINDER));
			}
			else if (going == null && !today.isBefore(firstSend)) {
				requests.add(new MailRequest(contact, schedule, playDate, MailKind.INVITATION));
			}
		}
		return new DueInvitations(playDate, requests);
	}

	/**
	 * Preview either template without recording a send. Only invitations have reply buttons.
	 */
	@Transactional(readOnly = true)
	MailRequest preview(String email, MailKind kind) {
		Schedule schedule = schedule();
		if (schedule.venue().isBlank()) {
			throw new InviteException(HttpStatus.BAD_REQUEST, "Write where you play first.");
		}
		Contact contact = directory.contacts()
			.stream()
			.filter((candidate) -> email.strip().equalsIgnoreCase(candidate.email()))
			.findFirst()
			.orElseGet(() -> new Contact(new UUID(0, 0), "bạn", email.strip()));
		return new MailRequest(contact, schedule, nextPlayDate(schedule), kind);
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
