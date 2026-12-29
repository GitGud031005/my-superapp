import { Button, Tabs, TextField } from '@superapp/p5r-ds';
import { useId, useState, type FormEvent } from 'react';
import { ApiError, createExpense, updateExpense, type Expense, type ExpenseInput, type Member, type SplitReview } from './api';
import { errorText, focusInvalidField } from './errors';
import { BalanceChanges, FormError, MemberPicker, Stepper } from './FormParts';
import { useLang, useT } from './i18nContext';
import { formatDate, formatMoney, parseAmount, splitPreview, todayIso, type Pricing } from './money';
import { expenseBalanceChanges } from './view';

type Errors = { note?: string; participants?: string; amount?: string; server?: string };

export function GroupDebtForm({
  members,
  expense,
  split,
  onSaved,
  onCancel,
}: {
  members: Member[];
  expense?: Expense;
  split?: SplitReview;
  onSaved: (detail: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const pricingPanel = useId();
  const [date, setDate] = useState(split?.playDate ?? expense?.date ?? todayIso());
  const [note, setNote] = useState(split ? `${t.split.note} · ${split.venue}`.slice(0, 200) : expense?.note ?? '');
  const [shares, setShares] = useState<Record<string, number>>(() =>
    split ? Object.fromEntries(split.memberIds.map((id) => [id, 1]))
      : Object.fromEntries((expense?.participants ?? []).map((participant) => [participant.memberId, participant.shares])),
  );
  const [ownerShares, setOwnerShares] = useState(split ? 1 : expense?.ownerShares ?? 0);
  const [pricing, setPricing] = useState<Pricing>(split ? 'total' : 'share');
  const [court, setCourt] = useState('240k');
  const [unit, setUnit] = useState('25k');
  const [count, setCount] = useState(6);
  const [amountText, setAmountText] = useState(expense ? String(expense.shareAmount) : '');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const prices = [
    { id: 'share', label: t.group.perShare, panelId: `${pricingPanel}-share` },
    { id: 'total', label: t.group.total, panelId: `${pricingPanel}-total` },
  ];

  const picked = members.filter((member) => shares[member.id]);
  const courtCost = parseAmount(court);
  const price = count === 0 ? 0 : parseAmount(unit);
  const cost = courtCost !== null && courtCost >= 0 && price !== null && price >= 0 ? courtCost + count * price : null;
  const amount = split ? cost : parseAmount(amountText);
  const preview = splitPreview(
    picked.map((member) => ({ id: member.id, shares: shares[member.id] })),
    ownerShares,
    pricing,
    amount,
  );

  function toggle(member: Member) {
    setShares((current) =>
      current[member.id] ? Object.fromEntries(Object.entries(current).filter(([id]) => id !== member.id)) : { ...current, [member.id]: 1 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: Errors = {};
    if (!note.trim()) next.note = t.noteRequired;
    if (picked.length === 0) next.participants = `${t.fieldErrorLabel}: ${t.group.whoRequired}`;
    if (amount === null || amount === 0) next.amount = split ? t.split.invalid : t.debtAmountInvalid;
    setErrors(next);
    if (Object.keys(next).length > 0 || amount === null) {
      focusInvalidField(event.currentTarget);
      return;
    }

    const input: ExpenseInput = {
      type: 'GROUP',
      ...(split && { badmintonDate: split.playDate }),
      date,
      note: note.trim(),
      participants: picked.map((member) => ({ memberId: member.id, shares: shares[member.id] })),
      ownerShares,
      ...(pricing === 'total' ? { total: amount } : { shareAmount: amount }),
    };
    setBusy(true);
    try {
      const saved = await (expense ? updateExpense(expense.id, input) : createExpense(input));
      onSaved(`${saved.note} · ${formatMoney(saved.total)}`);
    } catch (failure) {
      setErrors({ server: split && failure instanceof ApiError && failure.status === 409
        ? t.split.recorded : `${t.fieldErrorLabel}: ${errorText(t, failure)}` });
      setBusy(false);
    }
  }

  return (
    <form className="phantom-ledger__stack" onSubmit={(event) => void submit(event)} noValidate>
      {split ? (
        <h3 className="phantom-ledger__legend">{formatDate(date, lang)} · {split.venue}</h3>
      ) : (
        <TextField label={t.date} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      )}
      <TextField
        label={t.note}
        hint={split ? undefined : t.personal.noteHint}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={errors.note}
        errorPrefix={`${t.fieldErrorLabel}:`}
        maxLength={200}
      />

      {split && (
        <>
          <div className="phantom-ledger__schedule">
            <TextField label={t.split.court} value={court} onChange={(event) => setCourt(event.target.value)} />
            <TextField label={t.split.unit} value={unit} onChange={(event) => setUnit(event.target.value)} />
          </div>
          <div className="phantom-ledger__row">
            <span className="phantom-ledger__row-title">{t.split.count}</span>
            <Stepper label={t.split.count} fewer={t.group.fewer(t.split.count)} more={t.group.more(t.split.count)}
              value={count} min={0} onChange={setCount} />
          </div>
          <div className="phantom-ledger__preview" aria-live="polite">
            {amount !== null && <p className="phantom-ledger__preview-price">{formatMoney(amount)}</p>}
            {preview && <p>{t.group.shareCount(preview.totalShares)} · {t.group.perShareLine(formatMoney(preview.sharePrice))}</p>}
            <p>{t.split.hint}</p>
            <FormError message={amount ? undefined : errors.amount} />
          </div>
        </>
      )}
      <MemberPicker legend={t.group.who} members={members} picked={(id) => Boolean(shares[id])} error={errors.participants} onToggle={toggle} />

      {picked.length > 0 && (
        <ul className="phantom-ledger__list">
          {picked.map((member) => (
            <li key={member.id} className="phantom-ledger__row">
              <span className="phantom-ledger__row-title">{member.name}</span>
              <Stepper
                label={t.group.sharesFor(member.name)}
                fewer={t.group.fewer(t.group.sharesFor(member.name))}
                more={t.group.more(t.group.sharesFor(member.name))}
                value={shares[member.id]}
                min={1}
                onChange={(next) => setShares((current) => ({ ...current, [member.id]: next }))}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="phantom-ledger__row">
        <div className="phantom-ledger__row-main">
          <span className="phantom-ledger__row-title">{t.group.ownerShares}</span>
          <span className="phantom-ledger__row-sub">{t.group.ownerHint}</span>
        </div>
        <Stepper
          label={t.group.ownerSharesLabel}
          fewer={t.group.fewer(t.group.ownerSharesLabel)}
          more={t.group.more(t.group.ownerSharesLabel)}
          value={ownerShares}
          min={0}
          onChange={setOwnerShares}
        />
      </div>

      {!split && <Tabs
        label={t.group.pricing}
        items={prices}
        value={pricing}
        onChange={(next) => setPricing(next as Pricing)}
      />}
      {!split && prices.map(({ id, label, panelId }) => (
        <section key={id} id={panelId} role="tabpanel" aria-labelledby={`${panelId}-tab`} hidden={pricing !== id}>
          {pricing === id && (
            <TextField
              label={label}
              hint={t.debtAmountHint}
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
              error={errors.amount}
              errorPrefix={`${t.fieldErrorLabel}:`}
              autoComplete="off"
            />
          )}
        </section>
      ))}

      {preview && amount !== null && (
        <section className="phantom-ledger__preview" aria-label={t.group.preview} aria-live="polite">
          <p className="phantom-ledger__preview-price">
            {t.group.perShareLine(formatMoney(preview.sharePrice))} · {t.group.shareCount(preview.totalShares)}
          </p>
          {pricing === 'total' && (
            <p>
              {(amount < 0 ? t.group.roundedCredit : t.group.rounded)(formatMoney(amount), preview.totalShares, formatMoney(preview.sharePrice))}{' '}
              {preview.over > 0 ? (amount < 0 ? t.group.creditDifference : t.group.over)(formatMoney(preview.over)) : t.group.exact}
            </p>
          )}
          <BalanceChanges changes={expenseBalanceChanges(members, preview.perPerson, expense)} shares={shares} />
          {ownerShares > 0 && <p>{t.group.ownerLine(ownerShares)} ({t.group.noDebt})</p>}
          <p className="phantom-ledger__preview-total">{t.group.totalLine(formatMoney(preview.total))}</p>
        </section>
      )}

      <FormError message={errors.server} />
      <div className="p5r-button-row phantom-ledger__form-actions">
        <Button type="submit" variant="primary" disabled={busy}>
          {split ? t.split.confirm : expense ? t.group.saveChanges : t.group.save}
        </Button>
        <Button variant="light" onClick={onCancel} disabled={busy}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
