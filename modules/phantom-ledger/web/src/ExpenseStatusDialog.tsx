import { Button, Dialog } from '@superapp/p5r-ds';
import { useState } from 'react';
import { restoreExpense, reverseExpense, type Expense } from './api';
import { errorText } from './errors';
import { FormError } from './FormParts';
import { useLang, useT } from './i18nContext';
import { formatDate } from './money';

export type ExpenseStatusTarget = Pick<Expense, 'id' | 'note' | 'date' | 'reversedAt'>;

export function ExpenseStatusDialog({
  expense,
  onCancel,
  onChanged,
}: {
  expense: ExpenseStatusTarget | null;
  onCancel: () => void;
  onChanged: (expense: Expense) => void;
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

  async function confirm() {
    if (!expense || busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await (restoring ? restoreExpense(expense.id) : reverseExpense(expense.id));
      onChanged(updated);
    } catch (reason) {
      setError(`${labels.failed} ${errorText(t, reason)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={expense !== null}
      closeLabel={t.close}
      title={labels.title}
      onClose={cancel}
      actions={
        <>
          <Button onClick={cancel} disabled={busy}>{t.cancel}</Button>
          <Button variant="primary" disabled={busy} onClick={() => void confirm()}>{labels.confirm}</Button>
        </>
      }
    >
      {expense && (
        <div className="phantom-ledger__stack">
          <p>{labels.description(expense.note, formatDate(expense.date, lang))}</p>
          <FormError message={error} />
        </div>
      )}
    </Dialog>
  );
}
