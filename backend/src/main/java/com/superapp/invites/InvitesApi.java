package com.superapp.invites;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.fasterxml.jackson.annotation.JsonFormat;

class InvitesApi {

	/** Days are ISO numbers: 1 is Monday, 7 is Sunday. */
	record Schedule(boolean enabled, @Min(1) @Max(7) int playDay, @NotNull @JsonFormat(pattern = "HH:mm") LocalTime startTime,
			@NotNull @JsonFormat(pattern = "HH:mm") LocalTime endTime, @NotNull @Size(max = 200) String venue,
			@NotNull @Size(max = 500) @Pattern(regexp = "|https://\\S+", message = "must start with https://") String mapUrl,
			@Min(1) @Max(7) int sendDay, @Size(max = 12) @Pattern(regexp = "[^\\p{Cc}]*") String courtNumber) {

	}

	record Person(UUID id, String name, String email, boolean receives, Boolean going, LocalDate lastSentOn) {

	}

	record Overview(boolean configured, Schedule schedule, LocalDate playDate, List<Person> members) {

	}

	record ReceivesInput(@NotNull Boolean receives) {

	}

	/** {@code inline} maps each content id used in {@code html} to a key of {@link Outbox#images}. */
	record Mail(UUID memberId, String to, String subject, String html, String text, Map<String, String> inline) {

	}

	record SplitReminder(LocalDate playDate, long sendAt) {

	}

	record SplitReview(LocalDate playDate, String venue, List<UUID> memberIds, boolean recorded) {

	}

	record PendingOutbox(LocalDate playDate, List<UUID> memberIds, SplitReminder splitReminder) {

	}

	/** {@code images} holds the single mail's inline pictures, base64 encoded. */
	record Outbox(LocalDate playDate, List<Mail> mails, Map<String, String> images) {

	}

	record SentInput(@NotNull UUID memberId, @NotNull LocalDate playDate) {

	}

	record PreviewInput(@NotBlank String email, Boolean reminder) {

	}

	record TokenInput(@NotNull @Size(max = 200) String token) {

	}

	record AnswerInput(@NotNull @Size(max = 200) String token, @NotNull Boolean going, Boolean onlyIfUnanswered) {

	}

	record Rsvp(String name, LocalDate playDate, @JsonFormat(pattern = "HH:mm") LocalTime startTime,
			@JsonFormat(pattern = "HH:mm") LocalTime endTime, String venue, String mapUrl, Boolean going) {

	}

}
