package com.superapp.invites;

import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.superapp.invites.InvitesApi.Schedule;

@Repository
class InvitesRepository {

	record Invitation(UUID memberId, LocalDate lastSentOn, Boolean going) {

	}

	private final JdbcClient jdbc;

	InvitesRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Optional<Schedule> schedule() {
		return jdbc.sql("SELECT enabled, play_day, start_time, end_time, venue, map_url, send_day, court_number FROM invites.schedule")
			.query(Schedule.class)
			.optional();
	}

	void saveSchedule(Schedule schedule) {
		jdbc.sql("""
				INSERT INTO invites.schedule (id, enabled, play_day, start_time, end_time, venue, map_url, send_day, court_number)
				VALUES (1, :enabled, :playDay, :startTime, :endTime, :venue, :mapUrl, :sendDay, :courtNumber)
				ON CONFLICT (id) DO UPDATE SET enabled = :enabled, play_day = :playDay, start_time = :startTime,
					end_time = :endTime, venue = :venue, map_url = :mapUrl, send_day = :sendDay, court_number = :courtNumber
				""")
			.param("enabled", schedule.enabled())
			.param("playDay", schedule.playDay())
			.param("startTime", schedule.startTime())
			.param("endTime", schedule.endTime())
			.param("venue", schedule.venue())
			.param("mapUrl", schedule.mapUrl())
			.param("sendDay", schedule.sendDay())
			.param("courtNumber", schedule.courtNumber())
			.update();
	}

	Set<UUID> recipientIds() {
		return jdbc.sql("SELECT member_id FROM invites.recipient").query(UUID.class).set();
	}

	void addRecipient(UUID memberId) {
		jdbc.sql("INSERT INTO invites.recipient (member_id) VALUES (:id) ON CONFLICT DO NOTHING").param("id", memberId).update();
	}

	void removeRecipient(UUID memberId) {
		jdbc.sql("DELETE FROM invites.recipient WHERE member_id = :id").param("id", memberId).update();
	}

	Map<UUID, Invitation> invitations(LocalDate playDate) {
		return jdbc.sql("SELECT member_id, last_sent_on, going FROM invites.invitation WHERE play_date = :date")
			.param("date", playDate)
			.query(Invitation.class)
			.list()
			.stream()
			.collect(Collectors.toMap(Invitation::memberId, Function.identity()));
	}

	void markSent(UUID memberId, LocalDate playDate, LocalDate sentOn) {
		jdbc.sql("""
				INSERT INTO invites.invitation (member_id, play_date, last_sent_on) VALUES (:id, :date, :sentOn)
				ON CONFLICT (member_id, play_date) DO UPDATE SET last_sent_on = :sentOn
				""").param("id", memberId).param("date", playDate).param("sentOn", sentOn).update();
	}

	void answer(UUID memberId, LocalDate playDate, boolean going, boolean onlyIfUnanswered) {
		// A reminder can already have created the row. Check the reply under the upsert lock.
		jdbc.sql("""
				INSERT INTO invites.invitation AS current_invite (member_id, play_date, going, answered_at)
				VALUES (:id, :date, :going, now())
				ON CONFLICT (member_id, play_date) DO UPDATE SET going = :going, answered_at = now()
				WHERE NOT :onlyIfUnanswered OR current_invite.going IS NULL
				""").param("id", memberId)
			.param("date", playDate)
			.param("going", going)
			.param("onlyIfUnanswered", onlyIfUnanswered)
			.update();
	}

}
