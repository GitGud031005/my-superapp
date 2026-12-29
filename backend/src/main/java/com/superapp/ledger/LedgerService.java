package com.superapp.ledger;

import java.text.Normalizer;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.superapp.identity.CurrentUser;
import com.superapp.ledger.LedgerApi.Expense;
import com.superapp.ledger.LedgerApi.ExpenseInput;
import com.superapp.ledger.LedgerApi.ExpenseStatus;
import com.superapp.ledger.LedgerApi.Line;
import com.superapp.ledger.LedgerApi.Member;
import com.superapp.ledger.LedgerApi.MemberHistory;
import com.superapp.ledger.LedgerApi.MemberInput;
import com.superapp.ledger.LedgerApi.Mine;
import com.superapp.ledger.LedgerApi.MyLedger;
import com.superapp.ledger.LedgerApi.ParticipantInput;
import com.superapp.ledger.LedgerApi.Payment;
import com.superapp.ledger.LedgerApi.PaymentDirection;
import com.superapp.ledger.LedgerApi.PaymentInput;
import com.superapp.ledger.LedgerRepository.Entry;
import com.superapp.ledger.LedgerRepository.ExpenseData;

@Service
@Transactional
class LedgerService {

	private static final long ROUNDING = 1000;

	private static final String DEFAULT_PAYMENT_NOTE = "Paid";

	private final LedgerRepository repository;

	private final LedgerAccess access;

	LedgerService(LedgerRepository repository, LedgerAccess access) {
		this.repository = repository;
		this.access = access;
	}

	/** Split the magnitude, round up to the next 1,000đ, then apply the original sign. */
	static long shareFromTotal(long total, int totalShares) {
		long evenSplit = Math.ceilDiv(Math.abs(total), totalShares);
		return Math.ceilDiv(evenSplit, ROUNDING) * ROUNDING * Long.signum(total);
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	MyLedger myLedger(CurrentUser user) {
		Mine mine = user.emailVerified() ? repository.memberByEmail(user.email())
			.map((member) -> new Mine(member.name(), member.balance(), lines(member.id(), false).stream().map(Line::withoutId).toList()))
			.orElse(null) : null;
		return new MyLedger(access.isAdmin(user), mine);
	}

	@Transactional(readOnly = true)
	List<Member> members() {
		return repository.members();
	}

	Member createMember(MemberInput input) {
		try {
			return repository.insertMember(name(input.name()), email(input.email()));
		}
		catch (DuplicateKeyException ex) {
			throw duplicateMember();
		}
	}

	Member updateMember(UUID id, MemberInput input) {
		try {
			if (!repository.updateMember(id, name(input.name()), email(input.email()))) {
				throw notFound("member");
			}
		}
		catch (DuplicateKeyException ex) {
			throw duplicateMember();
		}
		return repository.member(id).orElseThrow();
	}

	void deleteMember(UUID id) {
		if (repository.memberHasEntries(id)) {
			throw new LedgerException(HttpStatus.CONFLICT, "Only members with no expenses or payments can be deleted.");
		}
		if (!repository.deleteMember(id)) {
			throw notFound("member");
		}
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	MemberHistory history(UUID memberId) {
		Member member = repository.member(memberId).orElseThrow(() -> notFound("member"));
		return new MemberHistory(member, lines(memberId, true));
	}

	@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
	List<Expense> expenses(int limit, int offset, ExpenseStatus status, String note, LocalDate date) {
		Boolean reversed = status == ExpenseStatus.ALL ? null : status == ExpenseStatus.REVERSED;
		return repository.expenses(Math.clamp(limit, 1, 200), Math.max(offset, 0), reversed, note.strip(), date);
	}

	Expense createExpense(ExpenseInput input) {
		if (input.badmintonDate() != null && (!input.badmintonDate().equals(input.date()) || input.type() != ExpenseType.GROUP
				|| input.total() == null || input.total() <= 0)) {
			throw new LedgerException(HttpStatus.BAD_REQUEST, "A badminton split requires the session date and a positive group total.");
		}
		return repository.expense(repository.insertExpense(expenseData(input), input.badmintonDate())).orElseThrow();
	}

	Expense updateExpense(UUID id, ExpenseInput input) {
		if (!repository.updateExpense(id, expenseData(input))) {
			throw expenseUnavailable(id);
		}
		return repository.expense(id).orElseThrow();
	}

	void deleteExpense(UUID id) {
		if (!repository.deleteExpense(id)) {
			throw expenseUnavailable(id);
		}
	}

	Expense setExpenseReversed(UUID id, boolean reversed) {
		if (!repository.setExpenseReversed(id, reversed)) {
			throw notFound("expense");
		}
		return repository.expense(id).orElseThrow();
	}

	Payment createPayment(PaymentInput input, PaymentDirection direction) {
		requireMember(input.memberId());
		return repository.insertPayment(input.memberId(), input.date(), input.amount(), paymentNote(input.note()), direction);
	}

	Payment updatePayment(UUID id, PaymentInput input) {
		requireMember(input.memberId());
		return repository.updatePayment(id, input.memberId(), input.date(), input.amount(), paymentNote(input.note()))
			.orElseThrow(() -> repository.payment(id).isPresent()
				? new LedgerException(HttpStatus.CONFLICT, "This payment has been reversed.") : notFound("payment"));
	}

	Payment setPaymentReversed(UUID id, boolean reversed) {
		return repository.setPaymentReversed(id, reversed).orElseThrow(() -> notFound("payment"));
	}

	private List<Line> lines(UUID memberId, boolean includeReversed) {
		List<Entry> entries = new ArrayList<>(repository.entries(memberId));
		if (!includeReversed) entries.removeIf((entry) -> entry.reversedAt() != null);
		entries.sort(Comparator.comparing(Entry::date).thenComparing(Entry::createdAt).thenComparing(Entry::id));
		List<Line> lines = new ArrayList<>(entries.size());
		long balance = 0;
		for (Entry entry : entries) {
			if (entry.reversedAt() == null) {
				balance += entry.direction() == null ? entry.amount() : entry.direction().balanceChange(entry.amount());
			}
			lines.add(new Line(entry.id(), entry.kind(), entry.type(), entry.date(), entry.note(), entry.amount(), entry.shareAmount(),
					entry.shares(), entry.totalShares(), entry.direction(), entry.reversedAt(), balance));
		}
		Collections.reverse(lines);
		return lines;
	}

	private ExpenseData expenseData(ExpenseInput input) {
		if (Objects.equals(input.shareAmount(), 0L) || Objects.equals(input.total(), 0L)) {
			throw new LedgerException(HttpStatus.BAD_REQUEST, "The expense amount must be non-zero.");
		}
		Map<UUID, Integer> shares = new LinkedHashMap<>();
		for (ParticipantInput participant : input.participants()) {
			if (shares.put(participant.memberId(), participant.shares()) != null) {
				throw new LedgerException(HttpStatus.BAD_REQUEST, "A member is listed twice.");
			}
		}
		if (repository.existingMemberIds(shares.keySet()).size() != shares.size()) {
			throw new LedgerException(HttpStatus.BAD_REQUEST, "Unknown member.");
		}
		int ownerShares = input.ownerShares() == null ? 0 : input.ownerShares();
		String note = input.note().strip();

		if (input.type() == ExpenseType.PERSONAL) {
			if (shares.size() != 1 || shares.values().iterator().next() != 1 || ownerShares != 0 || input.total() != null
					|| input.shareAmount() == null) {
				throw new LedgerException(HttpStatus.BAD_REQUEST, "A personal expense is one member, one share and a price.");
			}
			return new ExpenseData(input.type(), input.date(), note, input.shareAmount(), 0, shares);
		}

		if ((input.shareAmount() == null) == (input.total() == null)) {
			throw new LedgerException(HttpStatus.BAD_REQUEST, "Give either a price per share or a total, not both.");
		}
		long shareAmount = input.shareAmount() != null ? input.shareAmount()
				: shareFromTotal(input.total(), shares.values().stream().mapToInt(Integer::intValue).sum() + ownerShares);
		if (Math.abs(shareAmount) > LedgerApi.MAX_AMOUNT) {
			throw new LedgerException(HttpStatus.BAD_REQUEST, "The price per share is too large.");
		}
		return new ExpenseData(input.type(), input.date(), note, shareAmount, ownerShares, shares);
	}

	private void requireMember(UUID id) {
		if (repository.member(id).isEmpty()) {
			throw new LedgerException(HttpStatus.BAD_REQUEST, "Unknown member.");
		}
	}

	private static String paymentNote(String note) {
		return note == null || note.isBlank() ? DEFAULT_PAYMENT_NOTE : note.strip();
	}

	private static String name(String text) {
		return Normalizer.normalize(text.strip(), Normalizer.Form.NFC);
	}

	private static String email(String text) {
		return text == null || text.isBlank() ? null : text.strip().toLowerCase(Locale.ROOT);
	}

	private LedgerException expenseUnavailable(UUID id) {
		return repository.expense(id).filter((expense) -> expense.reversedAt() != null).isPresent()
				? new LedgerException(HttpStatus.CONFLICT, "This expense has already been reversed.") : notFound("expense");
	}

	private static LedgerException notFound(String what) {
		return new LedgerException(HttpStatus.NOT_FOUND, "No such " + what + ".");
	}

	private static LedgerException duplicateMember() {
		return new LedgerException(HttpStatus.CONFLICT, "Another member already has this name or email.");
	}

}
