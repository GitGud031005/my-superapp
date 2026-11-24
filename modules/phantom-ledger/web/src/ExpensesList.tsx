import { AwardToast, Button, Panel, Tabs, Tag, TextField } from '@superapp/p5r-ds';
import { useEffect, useId, useRef, useState } from 'react';
import { listExpenses, type Expense, type ExpenseFilters, type ExpenseStatus } from './api';
import { errorText } from './errors';
import { ExpenseStatusDialog } from './ExpenseStatusDialog';
import { FormError } from './FormParts';
import type { Strings } from './i18n';
import { useLang, useT } from './i18nContext';
import { formatDate, formatMoney } from './money';

const PAGE = 50;
const STATUSES = ['ALL', 'ACTIVE', 'REVERSED'] as const;

function summary(t: Strings, expense: Expense): string {
  const people = expense.participants.map((participant) => (participant.shares > 1 ? `${participant.name} ×${participant.shares}` : participant.name));
  if (expense.type !== 'GROUP') return `${people.join(', ')} · ${formatMoney(expense.shareAmount)}`;
  const owner = expense.ownerShares ? ` · ${t.expenses.you} ×${expense.ownerShares}` : '';
  return `${people.join(', ')}${owner} · ${t.expenses.each(formatMoney(expense.shareAmount))} · ${t.expenses.inAll(formatMoney(expense.total))}`;
}

interface ExpenseListProps {
  filters: ExpenseFilters;
  onEdit: (expense: Expense) => void;
  onChanged: () => void;
}

export function ExpensesList({ filters, onFilter, onEdit, onChanged }: ExpenseListProps & { onFilter: (filters: ExpenseFilters) => void }) {
  const t = useT();
  const panelRoot = useId();
  const [note, setNote] = useState(filters.note);
  const [date, setDate] = useState(filters.date);
  const tabs = STATUSES.map((id) => ({ id, label: t.expenses.status[id], panelId: `${panelRoot}-${id}` }));
  const filtered = filters.note !== '' || filters.date !== '';

  return (
    <div className="phantom-ledger__stack">
      <form className="phantom-ledger__expense-filters" role="search" aria-label={t.expenses.filters} onSubmit={(event) => {
        event.preventDefault();
        onFilter({ ...filters, note: note.trim(), date });
      }}>
        <TextField label={t.expenses.byNote} type="search" value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
        <TextField label={t.expenses.onDate} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        <div className="p5r-button-row">
          <Button variant="light" size="sm" type="submit">{t.expenses.search}</Button>
          {(note || date || filtered) && (
            <Button variant="light" size="sm" onClick={() => {
              setNote('');
              setDate('');
              onFilter({ ...filters, note: '', date: '' });
            }}>{t.expenses.clear}</Button>
          )}
        </div>
      </form>
      <Tabs label={t.expenses.filters} items={tabs} value={filters.status} onChange={(status) => onFilter({ ...filters, status: status as ExpenseStatus })} />
      {tabs.map(({ id, panelId }) => (
        <div key={id} id={panelId} role="tabpanel" aria-labelledby={`${panelId}-tab`} hidden={id !== filters.status}>
          {id === filters.status && (
            <ExpenseResults key={JSON.stringify([filters.note, filters.date])} filters={filters} onEdit={onEdit} onChanged={onChanged} />
          )}
        </div>
      ))}
    </div>
  );
}

function ExpenseResults({ filters, onEdit, onChanged }: ExpenseListProps) {
  const t = useT();
  const { lang } = useLang();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const { status: expenseStatus, note, date } = filters;
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [paging, setPaging] = useState(false);
  const pageRequest = useRef<symbol | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [failure, setFailure] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [statusTarget, setStatusTarget] = useState<Expense | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ title: string; note: string } | null>(null);

  useEffect(() => {
    let ignore = false;
    listExpenses(PAGE + 1, 0, { status: expenseStatus, note, date })
      .then((first) => {
        if (ignore) return;
        setExpenses(first.slice(0, PAGE));
        setOffset(Math.min(first.length, PAGE));
        setHasMore(first.length > PAGE);
        setStatus('ready');
      })
      .catch((reason: unknown) => {
        if (ignore) return;
        setFailure(reason);
        setStatus('error');
      });
    return () => {
      ignore = true;
      pageRequest.current = null;
    };
  }, [attempt, expenseStatus, note, date]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function showMore() {
    if (pageRequest.current) return;
    const request = Symbol();
    pageRequest.current = request;
    setPaging(true);
    setError('');
    try {
      const more = await listExpenses(PAGE + 1, offset, filters);
      if (pageRequest.current !== request) return;
      const page = more.slice(0, PAGE);
      setExpenses((current) => {
        const ids = new Set(current.map((expense) => expense.id));
        return [...current, ...page.filter((expense) => !ids.has(expense.id))];
      });
      setOffset(offset + page.length);
      setHasMore(more.length > PAGE);
    } catch (reason) {
      if (pageRequest.current === request) setError(`${t.expenses.loadMoreFailed} ${errorText(t, reason)}`);
    } finally {
      if (pageRequest.current === request) {
        pageRequest.current = null;
        setPaging(false);
      }
    }
  }

  function updateExpenseStatus(expense: Expense) {
    if (expenseStatus === 'ALL') {
      setExpenses((current) => current.map((row) => (row.id === expense.id ? expense : row)));
    } else {
      setExpenses((current) => current.filter((row) => row.id !== expense.id));
      pageRequest.current = null;
      setPaging(false);
      setHasMore(false);
      setAttempt((count) => count + 1);
    }
    setNotice({ title: expense.reversedAt ? t.expenses.reversedNotice : t.expenses.restoredNotice, note: expense.note });
    setStatusTarget(null);
    onChanged();
  }

  if (status === 'loading') {
    return (
      <p role="status" className="phantom-ledger__status">
        {t.loading}
      </p>
    );
  }
  if (status === 'error') {
    return (
      <Panel title={t.couldntLoad}>
        <div className="phantom-ledger__stack">
          <p>{errorText(t, failure)}</p>
          <div>
            <Button
              variant="primary"
              onClick={() => {
                setStatus('loading');
                setAttempt((count) => count + 1);
              }}
            >
              {t.tryAgain}
            </Button>
          </div>
        </div>
      </Panel>
    );
  }

  return (
    <div ref={results} tabIndex={-1} aria-label={t.expenses.title} className="phantom-ledger__stack">
      <FormError message={error} />
      {notice && <AwardToast title={notice.title}>{notice.note}</AwardToast>}
      {expenses.length === 0 ? (
        <p>{expenseStatus === 'ALL' && !note && !date ? t.expenses.empty : t.expenses.noResults}</p>
      ) : (
        <>
          <p className="phantom-ledger__row-sub">{t.expenses.newestFirst}</p>
          <ul className="phantom-ledger__list">
            {expenses.map((expense) => (
              <li key={expense.id} className="phantom-ledger__row">
                <div className="phantom-ledger__row-main">
                  <p className="phantom-ledger__row-title">
                    {expense.note} <span className="phantom-ledger__row-date">{formatDate(expense.date, lang)}</span>
                  </p>
                  <p className="phantom-ledger__row-sub">{summary(t, expense)}</p>
                  <Tag tone={expense.type === 'GROUP' ? 'red' : 'white'}>{expense.type === 'GROUP' ? t.expenses.group : t.expenses.personal}</Tag>
                </div>
                <div className="phantom-ledger__actions">
                  {expense.reversedAt ? (
                    <Tag tone="white">{t.expenses.reversed}</Tag>
                  ) : (
                    <Button variant="light" size="sm" aria-label={t.expenses.editAria(expense.note)} onClick={() => onEdit(expense)}>
                      {t.edit}
                    </Button>
                  )}
                  <Button variant="light" size="sm"
                    aria-label={(expense.reversedAt ? t.expenses.restore : t.expenses.reverse).aria(expense.note)}
                    onClick={() => setStatusTarget(expense)}>
                    {(expense.reversedAt ? t.expenses.restore : t.expenses.reverse).label}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {hasMore && (
        <div>
          <Button disabled={paging} onClick={() => void showMore()}>{paging ? t.loading : t.expenses.showMore}</Button>
        </div>
      )}
      <ExpenseStatusDialog expense={statusTarget} onCancel={() => setStatusTarget(null)} onChanged={updateExpenseStatus}
        onConfirmedClose={expenseStatus === 'ALL' ? undefined : () => results.current?.focus()} />
    </div>
  );
}
