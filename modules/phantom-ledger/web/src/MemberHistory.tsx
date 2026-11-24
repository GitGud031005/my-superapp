import { AwardToast, Button } from '@superapp/p5r-ds';
import { useCallback, useEffect, useRef, useState } from 'react';
import { reversePayment, restorePayment, getMemberHistory, type Line, type Member, type PaymentDirection } from './api';
import { errorText } from './errors';
import { ExpenseStatusDialog, type ExpenseStatusTarget } from './ExpenseStatusDialog';
import { FilteredHistory } from './FilteredHistory';
import { ConfirmationDialog, FormError } from './FormParts';
import { useLoad } from './hooks';
import { useLang, useT } from './i18nContext';
import { Loaded } from './Loaded';
import { formatDate, formatMoney } from './money';

export function MemberHistory({
  memberId,
  onRecordPayment,
  onEditPayment,
  onEditMember,
  onChanged,
}: {
  memberId: string;
  onRecordPayment: (member: Member, direction: PaymentDirection) => void;
  onEditPayment: (member: Member, payment: Line) => void;
  onEditMember: (member: Member) => void;
  onChanged: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const loader = useCallback(() => getMemberHistory(memberId), [memberId]);
  const { load, reload, refresh, stale } = useLoad(loader);
  const summary = useRef<HTMLDivElement>(null);
  const submitting = useRef(false);
  const [removing, setRemoving] = useState<Line | null>(null);
  const [reversing, setReversing] = useState<ExpenseStatusTarget | null>(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<{ title: string; note: string } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function removePayment() {
    if (!removing?.id || submitting.current || stale) return;
    submitting.current = true;
    setDeleting(true);
    try {
      await (removing.reversedAt ? restorePayment(removing.id) : reversePayment(removing.id));
      setRemoving(null);
      setError('');
      setNotice({ title: removing.reversedAt ? t.history.paymentRestored : t.history.paymentReversed, note: removing.note });
      refresh();
      onChanged();
      summary.current?.focus();
    } catch (failure) {
      setRemoving(null);
      setError(`${t.fieldErrorLabel}: ${errorText(t, failure)}`);
      refresh();
      onChanged();
      summary.current?.focus();
    } finally {
      submitting.current = false;
      setDeleting(false);
    }
  }

  return (
    <Loaded load={load} onRetry={reload}>
      {({ member, history }) => (
        <div className="phantom-ledger__stack">
          <div ref={summary} tabIndex={-1}>
            <p className="phantom-ledger__balance-label">
              {member.balance > 0 ? t.history.owes : member.balance < 0 ? t.history.ahead : t.history.settled}
            </p>
            {member.balance !== 0 && <p className="phantom-ledger__balance phantom-ledger__balance--sm">{formatMoney(Math.abs(member.balance))}</p>}
            <p className="phantom-ledger__row-sub">{t.table.gmail} · {member.email ? t.table.gmailLinked : t.table.gmailNotLinked}</p>
          </div>
          <div className="phantom-ledger__actions">
            <Button variant="light" onClick={() => onRecordPayment(member, 'RECEIVED')}>
              {t.table.recordPayment}
            </Button>
            <Button variant="light" onClick={() => onRecordPayment(member, 'SENT')}>
              {t.table.recordSent}
            </Button>
            <Button variant="light" onClick={() => onEditMember(member)}>
              {t.history.editMember}
            </Button>
          </div>
          <FormError message={error} />
          {notice && <AwardToast title={notice.title}>{notice.note}</AwardToast>}
          {stale && (
            <div className="phantom-ledger__stale">
              <p role="alert">{t.refreshFailed}</p>
              <Button variant="light" size="sm" onClick={refresh}>{t.tryAgain}</Button>
            </div>
          )}
          <FilteredHistory
            lines={history}
            actions={(line) => {
              if (!line.id) return null;
              const { id, note, date } = line;
              if (line.kind === 'EXPENSE') {
                return (
                  <Button variant="light" size="sm" aria-label={t.expenses.reverse.aria(note)} onClick={() => setReversing({ id, note, date })}>
                    {t.expenses.reverse.label}
                  </Button>
                );
              }
              return (
                <div className="phantom-ledger__actions">
                  {!line.reversedAt && <Button variant="light" size="sm" disabled={stale} onClick={() => onEditPayment(member, line)}>
                    {t.edit}
                  </Button>}
                  <Button variant="light" size="sm" disabled={stale} onClick={() => setRemoving(line)}>
                    {line.reversedAt ? t.history.restorePayment : t.history.reversePayment}
                  </Button>
                </div>
              );
            }}
          />
          <ExpenseStatusDialog
            expense={reversing}
            onCancel={() => setReversing(null)}
            onChanged={(expense) => {
              setReversing(null);
              setNotice({ title: expense.reversedAt ? t.expenses.reversedNotice : t.expenses.restoredNotice, note: expense.note });
              refresh();
              onChanged();
            }}
            onConfirmedClose={() => summary.current?.focus()}
          />
          <ConfirmationDialog
            open={removing !== null}
            closeLabel={t.close}
            title={removing?.reversedAt ? t.history.restoreTitle : t.history.reverseTitle}
            onClose={() => { if (!deleting) setRemoving(null); }}
            actions={
              <>
                <Button disabled={deleting} onClick={() => setRemoving(null)}>{t.cancel}</Button>
                <Button variant="primary" disabled={deleting} onClick={() => void removePayment()}>
                  {removing?.reversedAt ? t.history.restorePayment : t.history.reversePayment}
                </Button>
              </>
            }
          >
            {removing && t.history.paymentImpact(
              formatMoney(removing.amount), formatDate(removing.date, lang), member.name,
              `${(removing.direction === 'SENT') === Boolean(removing.reversedAt) ? '+' : '−'}${formatMoney(removing.amount)}`,
            )}
          </ConfirmationDialog>
        </div>
      )}
    </Loaded>
  );
}
