import { Button, TextField } from '@superapp/p5r-ds';
import { useState, type FormEvent } from 'react';
import { createPayment, updatePayment, type Line, type Member, type PaymentDirection } from './api';
import { errorText, focusInvalidField } from './errors';
import { BalanceChanges, FormError } from './FormParts';
import { useT } from './i18nContext';
import { formatMoney, parseAmount, todayIso } from './money';

export function PaymentForm({
  member,
  direction,
  payment,
  onSaved,
  onCancel,
}: {
  member: Member;
  direction: PaymentDirection;
  payment?: Line;
  onSaved: (detail: string) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const sending = direction === 'SENT';
  const labels = sending ? t.payment.sent : t.payment;
  const [amount, setAmount] = useState(payment ? String(payment.amount) : '');
  const [date, setDate] = useState(payment?.date ?? todayIso());
  const [note, setNote] = useState(payment?.note ?? labels.defaultNote);
  const [amountError, setAmountError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const parsed = parseAmount(amount);
  const change = parsed === null ? 0 : (sending ? 1 : -1) * (parsed - (payment?.amount ?? 0));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (parsed === null || parsed <= 0) {
      setAmountError(t.amountInvalid);
      focusInvalidField(event.currentTarget);
      return;
    }
    setAmountError('');
    setError('');
    setBusy(true);
    try {
      const input = { memberId: member.id, date, amount: parsed, note: note.trim() };
      await (payment?.id ? updatePayment(payment.id, input) : createPayment(input, direction));
      onSaved(`${member.name} · ${formatMoney(parsed)}`);
    } catch (failure) {
      setError(`${t.fieldErrorLabel}: ${errorText(t, failure)}`);
      setBusy(false);
    }
  }

  return (
    <form className="phantom-ledger__stack" onSubmit={(event) => void submit(event)} noValidate>
      <p>{labels.direction(member.name)}</p>
      <TextField
        label={t.payment.amount}
        hint={t.amountHint}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        error={amountError || undefined}
        errorPrefix={`${t.fieldErrorLabel}:`}
        autoComplete="off"
        inputMode="numeric"
      />
      <TextField label={t.date} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      <TextField label={t.note} value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
      {parsed !== null && parsed > 0 && (
        <section className="phantom-ledger__preview" aria-label={t.group.preview} aria-live="polite">
          <BalanceChanges changes={[{ id: member.id, name: member.name, before: member.balance, change, after: member.balance + change }]} />
        </section>
      )}
      <FormError message={error} />
      <div className="p5r-button-row phantom-ledger__form-actions">
        <Button type="submit" variant="primary" disabled={busy}>
          {labels.save}
        </Button>
        <Button variant="light" onClick={onCancel} disabled={busy}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
