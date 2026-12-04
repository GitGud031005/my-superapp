package com.superapp.invites;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.superapp.invites.InviteTokens.Link;
import com.superapp.invites.InvitesApi.Mail;
import com.superapp.invites.InvitesApi.Outbox;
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

	private static final Schedule UNSAVED = new Schedule(false, DayOfWeek.SATURDAY.getValue(), LocalTime.of(19, 0),
			LocalTime.of(21, 0), "", "", DayOfWeek.THURSDAY.getValue());

	private final InvitesRepository repository;

	private final MemberDirectory directory;

	private final InviteTokens tokens;

	private final InviteMail mail;

	private final Clock clock;

	InvitesService(InvitesRepository repository, MemberDirectory directory, InviteTokens tokens, InviteMail mail, Clock clock) {
		this.repository = repository;
		this.directory = directory;
		this.tokens = tokens;
		this.mail = mail;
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

	/** From the send day until the play day, whoever has not answered gets one mail a day. */
	@Transactional(readOnly = true)
	Outbox outbox() {
		Schedule schedule = schedule();
		LocalDate today = today();
		LocalDate playDate = nextPlayDate(schedule);
		LocalDate firstSend = playDate.with(TemporalAdjusters.previousOrSame(DayOfWeek.of(schedule.sendDay())));
		if (!schedule.enabled() || today.isBefore(firstSend)) {
			return new Outbox(playDate, List.of(), Map.of());
		}
		Set<UUID> recipients = repository.recipientIds();
		Map<UUID, Invitation> invitations = repository.invitations(playDate);
		List<Mail> mails = directory.contacts()
			.stream()
			.filter((contact) -> contact.email() != null && recipients.contains(contact.id()))
			.filter((contact) -> {
				Invitation invitation = invitations.get(contact.id());
				return invitation == null || (invitation.going() == null && !today.equals(invitation.lastSentOn()));
			})
			.map((contact) -> render(contact, schedule, playDate))
			.toList();
		return new Outbox(playDate, mails, mails.isEmpty() ? Map.of() : mail.images());
	}

	/**
	 * One mail for trying things out, never recorded as sent. If a member has this address the buttons work for them,
	 * otherwise they lead to the "link not valid" page.
	 */
	@Transactional(readOnly = true)
	Outbox preview(String email) {
		Schedule schedule = schedule();
		Contact contact = directory.contacts()
			.stream()
			.filter((candidate) -> email.strip().equalsIgnoreCase(candidate.email()))
			.findFirst()
			.orElseGet(() -> new Contact(new UUID(0, 0), "bạn", email.strip()));
		LocalDate playDate = nextPlayDate(schedule);
		return new Outbox(playDate, List.of(render(contact, schedule, playDate)), mail.images());
	}

	void markSent(UUID memberId, LocalDate playDate) {
		contact(memberId);
		repository.markSent(memberId, playDate, today());
	}

	@Transactional(readOnly = true)
	Rsvp lookup(Link link) {
		Contact contact = invited(link);
		Schedule schedule = schedule();
		// After the play day is moved, an answer for the old date would be saved where nobody looks.
		if (!link.playDate().equals(nextPlayDate(schedule))) {
			throw new InviteException(HttpStatus.GONE, "This session has passed or been moved.");
		}
		Invitation invitation = repository.invitations(link.playDate()).get(link.memberId());
		return new Rsvp(contact.name(), link.playDate(), schedule.startTime(), schedule.endTime(), schedule.venue(),
				schedule.mapUrl(), invitation == null ? null : invitation.going());
	}

	Rsvp answer(Link link, boolean going) {
		lookup(link);
		repository.answer(link.memberId(), link.playDate(), going);
		return lookup(link);
	}

	private Mail render(Contact contact, Schedule schedule, LocalDate playDate) {
		return mail.render(contact, schedule, playDate, tokens.sign(new Link(contact.id(), playDate)));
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
