import { Button } from '@superapp/p5r-ds';
import { useState, type MouseEvent } from 'react';
import { restoreExpense, reverseExpense, type Expense } from './api';
import { errorText } from './errors';
import { ConfirmationDialog, FormError } from './FormParts';
import { useLang, useT } from './i18nContext';
import { formatDate } from './money';

export type ExpenseStatusTarget = Pick<Expense, 'id' | 'note' | 'date' | 'reversedAt'> & Partial<Pick<Expense, 'participants'>>;

export function ExpenseStatusDialog({
  expense,
  onCancel,
  onChanged,
  onConfirmedClose,
}: {
  expense: ExpenseStatusTarget | null;
  onCancel: () => void;
  onChanged: (expense: Expense) => void;
  onConfirmedClose?: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const restoring = Boolean(expense?.reversedAt);
  const labels = restoring ? t.expenses.restore : t.expenses.reverse;

  function cancel() {
    if (busy) return;
    setError('');
    onCancel();
  }

  async function confirm(event: MouseEvent<HTMLButtonElement>) {
    if (!expense || busy) return;
    const dialog = event.currentTarget.closest('dialog');
    setBusy(true);
    setError('');
    try {
      const updated = await (restoring ? restoreExpense(expense.id) : reverseExpense(expense.id));
      if (onConfirmedClose) dialog?.addEventListener('close', onConfirmedClose, { once: true });
      onChanged(updated);
    } catch (reason) {
      setError(`${labels.failed} ${errorText(t, reason)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmationDialog
      open={expense !== null}
      closeLabel={t.close}
      title={labels.title}
      onClose={cancel}
      actions={
        <>
          <Button onClick={cancel} disabled={busy}>{t.cancel}</Button>
          <Button variant="primary" disabled={busy} onClick={(event) => void confirm(event)}>{labels.confirm}</Button>
        </>
      }
    >
      {expense && (
        <div className="phantom-ledger__stack">
          <p>{labels.description(expense.note, formatDate(expense.date, lang))}</p>
          {expense.participants && <p className="phantom-ledger__row-sub">{t.expenses.affected(expense.participants.length)}</p>}
          <FormError message={error} />
        </div>
      )}
    </ConfirmationDialog>
  );
}
