import { AwardToast, Button, Dialog, Panel, TextField } from '@superapp/p5r-ds';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { listMembers, type Expense, type ExpenseFilters, type Line, type Member, type Mine, type PaymentDirection } from './api';
import { DebtTable, type DebtRow } from './DebtTable';
import { ExpensesList } from './ExpensesList';
import { GroupDebtForm } from './GroupDebtForm';
import { useLoad } from './hooks';
import { useT } from './i18nContext';
import { Loaded } from './Loaded';
import { MemberForm } from './MemberForm';
import { MemberHistory } from './MemberHistory';
import { MyLedger } from './MyLedger';
import { formatMoney } from './money';
import { PaymentForm } from './PaymentForm';
import { PersonalDebtForm } from './PersonalDebtForm';
import { ledgerStats, searchName, sortByDebt } from './view';

type Modal =
  | { kind: 'group'; expense?: Expense; returnTo?: Modal }
  | { kind: 'personal'; expense?: Expense; returnTo?: Modal }
  | { kind: 'member'; member?: Member; returnTo?: Modal }
  | { kind: 'payment'; member: Member; direction: PaymentDirection; payment?: Line; returnTo?: Modal }
  | { kind: 'history'; memberId: string }
  | { kind: 'expenses' }
  | { kind: 'mine' };

function modalKey(modal: Modal | null): string | null {
  if (!modal) return null;
  switch (modal.kind) {
    case 'group':
    case 'personal':
      return `${modal.kind}:${modal.expense?.id ?? ''}`;
    case 'member':
      return `member:${modal.member?.id ?? ''}`;
    case 'payment':
      return `payment:${modal.member.id}:${modal.direction}:${modal.payment?.id ?? ''}`;
    case 'history':
      return `history:${modal.memberId}`;
    default:
      return modal.kind;
  }
}

function Stat({ label, index, children }: { label: string; index: number; children: ReactNode }) {
  return (
    <div className="phantom-ledger__stat" style={{ '--i': index } as CSSProperties}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function AdminLedger({ mine, refreshMine }: { mine: Mine | null; refreshMine: () => void }) {
  const t = useT();
  const { load, stale, reload, refresh } = useLoad(listMembers);
  const [modal, setModalState] = useState<Modal | null>(null);
  const [hideSettled, setHideSettled] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [expenseFilters, setExpenseFilters] = useState<ExpenseFilters>({ status: 'ALL', note: '', date: '' });
  const current = useRef<Modal | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const shownKey = useRef<string | null>(null);
  const openedBy = useRef<HTMLElement | null>(null);
  const memberSearch = useRef<HTMLDivElement>(null);

  const sorted = useMemo(() => (load.status === 'ready' ? sortByDebt(load.data) : []), [load]);
  const members = load.status === 'ready' ? load.data : [];

  function setModal(next: Modal | null) {
    current.current = next;
    setModalState(next);
  }

  function open(next: Modal, trigger: HTMLElement) {
    openedBy.current = trigger;
    setNotice(null);
    setModal(next);
  }

  function close() {
    setModal(null);
  }

  // A request can finish after Escape closed its dialog; it must not reopen anything then.
  function leave(from: Modal) {
    if (current.current !== from) return;
    setModal('returnTo' in from ? (from.returnTo ?? null) : null);
  }

  function refreshBalances() {
    refresh();
    if (mine) refreshMine();
  }

  function saved(from: Modal, detail: string) {
    refreshBalances();
    setNotice(detail);
    leave(from);
  }

  useEffect(() => {
    const element = body.current?.closest('dialog');
    function returnFocus() {
      const trigger = openedBy.current;
      openedBy.current = null;
      if (trigger?.isConnected) trigger.focus();
      else document.getElementById('ledger-content')?.focus();
    }
    element?.addEventListener('close', returnFocus);
    return () => element?.removeEventListener('close', returnFocus);
  }, []);

  const key = modalKey(modal);
  useEffect(() => {
    const swapped = shownKey.current !== null && key !== null && key !== shownKey.current;
    shownKey.current = key;
    if (!swapped) return;
    const heading = body.current?.closest('dialog')?.querySelector('h2');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  }, [key]);

  const dialog = modal && modalContent(modal);

  function modalContent(from: Modal): { title: string; body: ReactNode } {
    switch (from.kind) {
      case 'group':
        return {
          title: from.expense ? t.group.editTitle : t.group.title,
          body: (
            <GroupDebtForm members={members} expense={from.expense} onSaved={(detail) => saved(from, detail)} onCancel={() => leave(from)} />
          ),
        };
      case 'personal':
        return {
          title: from.expense ? t.personal.editTitle : t.personal.title,
          body: (
            <PersonalDebtForm
              members={members}
              expense={from.expense}
              onSaved={(detail) => saved(from, detail)}
              onCancel={() => leave(from)}
            />
          ),
        };
      case 'member':
        return {
          title: from.member ? t.member.editTitle : t.member.addTitle,
          body: (
            <MemberForm
              key={from.member?.id ?? 'new'}
              member={from.member}
              onSaved={(detail) => saved(from, detail)}
              onDeleted={() => {
                refresh();
                if (current.current === from) close();
              }}
              onCancel={() => leave(from)}
            />
          ),
        };
      case 'payment': {
        const labels = from.direction === 'SENT' ? t.payment.sent : t.payment;
        return {
          title: from.payment ? labels.editTitle : labels.recordTitle,
          body: (
            <PaymentForm member={from.member} direction={from.direction} payment={from.payment}
              onSaved={(detail) => saved(from, detail)} onCancel={() => leave(from)} />
          ),
        };
      }
      case 'history':
        return {
          title: members.find((member) => member.id === from.memberId)?.name ?? t.history.heading,
          body: (
            <MemberHistory
              memberId={from.memberId}
              onChanged={refreshBalances}
              onRecordPayment={(member, direction) => setModal({ kind: 'payment', member, direction, returnTo: from })}
              onEditPayment={(member, payment) => setModal({ kind: 'payment', member, direction: payment.direction ?? 'RECEIVED', payment, returnTo: from })}
              onEditMember={(member) => setModal({ kind: 'member', member, returnTo: from })}
            />
          ),
        };
      case 'expenses':
        return {
          title: t.expenses.title,
          body: (
            <ExpensesList
              filters={expenseFilters}
              onFilter={setExpenseFilters}
              onChanged={refreshBalances}
              onEdit={(expense) => setModal({ kind: expense.type === 'GROUP' ? 'group' : 'personal', expense, returnTo: from })}
            />
          ),
        };
      case 'mine':
        return { title: t.friend.myLedger, body: mine && <MyLedger mine={mine} /> };
    }
  }

  return (
    <div className="phantom-ledger__stack">
      <Loaded load={load} onRetry={reload}>
        {(list) => {
          const stats = ledgerStats(list);
          const query = searchName(search);
          const rows: DebtRow[] = sorted
            .map((member, index) => ({ member, rank: member.balance > 0 ? index + 1 : null }))
            .filter(({ member }) => !(hideSettled && member.balance === 0))
            .filter(({ member }) => !query || searchName(member.name).includes(query));
          const largest = Math.max(0, ...list.map((member) => member.balance));

          return (
            <>
              <section aria-label={t.stats.label}>
                <dl className="phantom-ledger__stats">
                  <Stat label={t.stats.totalOwed} index={0}>
                    <strong className="phantom-ledger__stat-value">{formatMoney(stats.totalOwed)}</strong>
                    <span>{stats.owing} {t.stats.people(stats.owing)}</span>
                  </Stat>
                  <Stat label={t.stats.totalPayable} index={1}>
                    <strong className="phantom-ledger__stat-value">{formatMoney(stats.totalPayable)}</strong>
                    <span>{stats.ahead} {t.stats.people(stats.ahead)}</span>
                  </Stat>
                </dl>
              </section>

              <div className="phantom-ledger__menu" role="group" aria-label={t.actions.label}>
                <div className="phantom-ledger__entries">
                  <div className="phantom-ledger__entry">
                    <Button variant="primary" className="phantom-ledger__entry-button" onClick={(event) => open({ kind: 'group' }, event.currentTarget)}>
                      <span aria-hidden="true" className="phantom-ledger__arrow" />
                      {t.actions.groupDebt}
                    </Button>
                  </div>
                  <div className="phantom-ledger__entry">
                    <Button variant="light" className="phantom-ledger__entry-button" onClick={(event) => open({ kind: 'personal' }, event.currentTarget)}>
                      <span aria-hidden="true" className="phantom-ledger__arrow" />
                      {t.actions.personalDebt}
                    </Button>
                  </div>
                </div>
                <div className="p5r-button-row phantom-ledger__secondary">
                  <Button variant="light" size="sm" onClick={(event) => open({ kind: 'member' }, event.currentTarget)}>
                    {t.actions.addMember}
                  </Button>
                  <Button variant="light" size="sm" onClick={(event) => open({ kind: 'expenses' }, event.currentTarget)}>
                    {t.expenses.title}
                  </Button>
                  {mine && (
                    <Button variant="light" size="sm" onClick={(event) => open({ kind: 'mine' }, event.currentTarget)}>
                      {t.friend.myLedger}
                    </Button>
                  )}
                </div>
              </div>

              <div role="status" className="p5r-sr-only">
                {notice ? `${t.saved}: ${notice}` : ''}
              </div>
              {notice && (
                <div aria-hidden="true">
                  <AwardToast title={t.saved}>{notice}</AwardToast>
                </div>
              )}
              {stale && (
                <div role="alert" className="phantom-ledger__stale">
                  <p>{t.refreshFailed}</p>
                  <Button variant="light" size="sm" onClick={refresh}>
                    {t.tryAgain}
                  </Button>
                </div>
              )}

              {list.length === 0 ? (
                <Panel title={t.table.noMembers}>
                  <p>{t.table.noMembersText}</p>
                </Panel>
              ) : (
                <>
                  <div ref={memberSearch} className="phantom-ledger__member-search">
                    <TextField label={t.memberSearch} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
                    {search && <Button variant="light" size="sm" onClick={() => { setSearch(''); memberSearch.current?.querySelector('input')?.focus(); }}>{t.table.clearSearch}</Button>}
                  </div>
                  <div className="phantom-ledger__board-tools">
                    <label className="phantom-ledger__check">
                      <input type="checkbox" checked={hideSettled} onChange={(event) => setHideSettled(event.target.checked)} />
                      {t.table.hideSettled}
                    </label>
                    <p className="phantom-ledger__settled">{t.stats.settled} <strong>{stats.settled} {t.stats.people(stats.settled)}</strong></p>
                  </div>
                  {rows.length === 0 ? (
                    <p role="status">{query ? t.noMatchingMembers : t.table.allHidden}</p>
                  ) : (
                    <DebtTable
                      rows={rows}
                      largest={largest}
                      renderActions={(member) => {
                        const sending = member.balance < 0;
                        return (
                          <>
                            <Button variant="light" size="sm" aria-label={t.table.historyOf(member.name)} onClick={(event) => open({ kind: 'history', memberId: member.id }, event.currentTarget)}>
                              {t.table.history}
                            </Button>
                            <Button variant="light" size="sm"
                              aria-label={(sending ? t.table.recordSentFor : t.table.recordPaymentFor)(member.name)}
                              onClick={(event) => open({ kind: 'payment', member, direction: sending ? 'SENT' : 'RECEIVED' }, event.currentTarget)}>
                              {sending ? t.table.recordSent : t.table.recordPayment}
                            </Button>
                          </>
                        );
                      }}
                    />
                  )}
                </>
              )}
            </>
          );
        }}
      </Loaded>

      <Dialog open={modal !== null} title={dialog?.title ?? ''} onClose={close} closeLabel={t.close}>
        <div ref={body}>{dialog?.body}</div>
      </Dialog>
    </div>
  );
}
