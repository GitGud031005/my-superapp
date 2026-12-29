package com.superapp.ledger;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Request and response shapes of {@code /api/ledger}. Money is whole đồng, never fractional. */
final class LedgerApi {

	static final long MAX_AMOUNT = 1_000_000_000L;

	private LedgerApi() {
	}

	record MemberInput(@NotBlank @Size(max = 60) String name, @Email @Size(max = 254) String email) {

	}

	record ParticipantInput(@NotNull UUID memberId, @NotNull @Min(1) @Max(1000) Integer shares) {

	}

	record ExpenseInput(@NotNull ExpenseType type, @NotNull LocalDate date, @NotBlank @Size(max = 200) String note,
			@NotEmpty @Size(max = 200) List<@Valid @NotNull ParticipantInput> participants, @Min(0) @Max(1000) Integer ownerShares,
			@Min(-MAX_AMOUNT) @Max(MAX_AMOUNT) Long shareAmount, @Min(-MAX_AMOUNT * 100) @Max(MAX_AMOUNT * 100) Long total,
			LocalDate badmintonDate) {

	}

	record PaymentInput(@NotNull UUID memberId, @NotNull LocalDate date, @NotNull @Positive @Max(MAX_AMOUNT * 100) Long amount,
			@Size(max = 200) String note) {

	}

	enum PaymentDirection {
		RECEIVED, SENT;

		long balanceChange(long amount) {
			return this == SENT ? amount : -amount;
		}
	}

	record Member(UUID id, String name, String email, long balance, LocalDate lastActivity) {

	}

	/** One line of a member's history; {@code id} is only filled for the admin. */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record Line(UUID id, Kind kind, ExpenseType type, LocalDate date, String note, long amount, Long shareAmount, Integer shares,
			Integer totalShares, PaymentDirection direction, OffsetDateTime reversedAt, long balance) {

		enum Kind {
			EXPENSE, PAYMENT
		}

		Line withoutId() {
			return new Line(null, kind, type, date, note, amount, shareAmount, shares, totalShares, direction, reversedAt, balance);
		}

	}

	record MemberHistory(Member member, List<Line> history) {

	}

	record Mine(String name, long balance, List<Line> history) {

	}

	record MyLedger(boolean admin, Mine member) {

	}

	record Participant(UUID memberId, String name, int shares) {

	}

	enum ExpenseStatus {
		ALL, ACTIVE, REVERSED
	}

	record Expense(UUID id, ExpenseType type, LocalDate date, String note, long shareAmount, int ownerShares, int totalShares, long total,
			List<Participant> participants, @JsonInclude(JsonInclude.Include.NON_NULL) OffsetDateTime reversedAt) {

	}

	record Payment(UUID id, UUID memberId, LocalDate date, long amount, String note, PaymentDirection direction, @JsonInclude(JsonInclude.Include.NON_NULL) OffsetDateTime reversedAt) {

	}

}
