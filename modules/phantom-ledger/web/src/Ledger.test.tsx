import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Expense, Line, Member } from './api';
import { Ledger } from './Ledger';
import { rememberSplitLink } from './splitLink';
import { respond, stubApi } from './testApi';
import { renderIn, stubResizeObserver } from './testUtils';

beforeEach(stubResizeObserver);

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

const history: Line[] = [
  { id: 'p-1', kind: 'PAYMENT', date: '2024-01-11', note: 'Paid', amount: 25000, balance: 30000 },
  { kind: 'EXPENSE', type: 'PERSONAL', date: '2024-01-10', note: 'Shuttlecocks', amount: 15000, shareAmount: 15000, shares: 1, balance: 55000 },
  {
    kind: 'EXPENSE',
    type: 'GROUP',
    date: '2024-01-09',
    note: 'Court',
    amount: 40000,
    shareAmount: 20000,
    shares: 2,
    totalShares: 4,
    balance: 40000,
  },
];

const members: Member[] = [
  { id: 'm-anna', name: 'Anna', email: 'anna@example.com', balance: 30000, lastActivity: null },
  { id: 'm-ben', name: 'Ben', email: null, balance: -5000, lastActivity: null },
  { id: 'm-cara', name: 'Cara', email: null, balance: 120000, lastActivity: null },
  { id: 'm-dan', name: 'Dan', email: 'dan@example.com', balance: 0, lastActivity: null },
  { id: 'm-eli', name: 'Eli', email: null, balance: 30000, lastActivity: null },
  { id: 'm-fay', name: 'Fay', email: null, balance: 0, lastActivity: null },
];

const expense: Expense = {
  id: 'e-1',
  type: 'GROUP',
  date: '2024-01-09',
  note: 'Court',
  shareAmount: 20000,
  ownerShares: 1,
  totalShares: 4,
  total: 80000,
  participants: [
    { memberId: 'm-anna', name: 'Anna', shares: 2 },
    { memberId: 'm-ben', name: 'Ben', shares: 1 },
  ],
};
const reversedExpense = { ...expense, reversedAt: '2024-01-12T10:00:00Z' };

function adminRoutes(extra: Parameters<typeof stubApi>[0] = {}) {
  return { 'GET /api/ledger/me': respond(200, { admin: true, member: null }), 'GET /api/ledger/admin/members': respond(200, members), ...extra };
}

function bodyOf(fetchMock: ReturnType<typeof stubApi>, url: string) {
  const init = fetchMock.mock.calls.find(([called, options]) => called === url && options?.body !== undefined)?.[1] as RequestInit;
  return { init, body: JSON.parse(init.body as string) as Record<string, unknown> };
}

const rowNames = () => screen.getAllByRole('rowheader').map((header) => header.textContent);

describe('badminton split review', () => {
  const link = '/ledger?split=2027-01-03';
  const draft = { playDate: '2027-01-03', venue: 'Court A', memberIds: ['m-anna', 'm-ben'], recorded: false };
  const route = 'GET /api/ledger/admin/badminton/split';

  afterEach(() => {
    window.history.replaceState(null, '', '/');
    sessionStorage.clear();
  });

  it('only posts after confirmation and uses the edited attendees, costs and owner share', async () => {
    window.history.replaceState(null, '', link);
    const api = stubApi(adminRoutes({
      [route]: respond(200, draft),
      'POST /api/ledger/admin/expenses': respond(201, expense),
    }));
    renderIn(<Ledger email="boss@example.com" />);
    expect(await screen.findByText('390.000đ', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(api.mock.calls.some(([url]) => url.endsWith('/split?date=2027-01-03'))).toBe(true);
    expect(screen.getByText('3 shares · 130.000đ per share')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anna', pressed: true })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ben', pressed: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Cara', pressed: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Fewer Shuttles used' }));
    fireEvent.change(screen.getByDisplayValue('240k'), { target: { value: '250k' } });
    expect(screen.getByText('3 shares · 125.000đ per share')).toBeInTheDocument();
    expect(api.mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and record debts' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyOf(api, '/api/ledger/admin/expenses').body).toEqual({
      type: 'GROUP', date: draft.playDate, badmintonDate: draft.playDate, note: 'Badminton · Court A',
      total: 375000, ownerShares: 1,
      participants: [{ memberId: 'm-anna', shares: 1 }, { memberId: 'm-cara', shares: 1 }],
    });
  });

  it('restores a link after Google login and does not offer to charge again', async () => {
    window.history.replaceState(null, '', link);
    rememberSplitLink();
    window.history.replaceState(null, '', '/ledger');
    const api = stubApi(adminRoutes({ [route]: respond(200, { ...draft, recorded: true }) }));
    renderIn(<Ledger email="boss@example.com" />);
    expect(await screen.findByText(/Already recorded/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(api.mock.calls.some(([url]) => url.endsWith('/split?date=2027-01-03'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Confirm and record debts' })).not.toBeInTheDocument();
  });

  it('allows manual selection when nobody replied, rejects negative costs and cancels without writing', async () => {
    window.history.replaceState(null, '', link);
    const api = stubApi(adminRoutes({ [route]: respond(200, { ...draft, memberIds: [] }) }));
    renderIn(<Ledger email="boss@example.com" />);
    expect(await screen.findByText('1 share · 390.000đ per share', {}, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Anna', pressed: false }));
    fireEvent.change(screen.getByDisplayValue('25k'), { target: { value: '-25k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and record debts' }));
    expect(await screen.findByText(/Enter non-negative costs/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true);
  });
});

describe('friend view', () => {
  it('shows the balance big, then the history newest first with the share detail', async () => {
    stubApi({ 'GET /api/ledger/me': respond(200, { admin: false, member: { name: 'Anna', balance: 30000, history } }) });
    renderIn(<Ledger email="anna@example.com" />);

    expect(await screen.findByText('You owe')).toBeInTheDocument();
    expect(screen.getAllByText('30.000đ')[0]).toHaveClass('phantom-ledger__balance');
    const lines = screen.getAllByRole('listitem');
    expect(lines).toHaveLength(3);
    expect(within(lines[0]).getByText('−25.000đ')).toBeInTheDocument();
    expect(within(lines[1]).getByText('Shuttlecocks')).toBeInTheDocument();
    expect(within(lines[2]).getByText('×2 shares of 4 · 20.000đ each')).toBeInTheDocument();
    expect(within(lines[2]).getByText('40.000đ')).toBeInTheDocument();
    expect(within(lines[2]).getByRole('group', { name: 'Tue, 1/9, 2024' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Group debt' })).not.toBeInTheDocument();
  });

  it('reads in Vietnamese by default, with day before month on the date sticker', async () => {
    stubApi({ 'GET /api/ledger/me': respond(200, { admin: false, member: { name: 'Anna', balance: 30000, history } }) });
    renderIn(<Ledger email="anna@example.com" />, 'vi');

    expect(await screen.findByText('Bạn nợ')).toBeInTheDocument();
    expect(screen.getByText('×2 phần trên 4 · 20.000đ mỗi phần')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Th 3, 9/1, 2024' })).toBeInTheDocument();
  });

  it('says so when the account is ahead', async () => {
    stubApi({ 'GET /api/ledger/me': respond(200, { admin: false, member: { name: 'Anna', balance: -5000, history: [] } }) });
    renderIn(<Ledger email="anna@example.com" />);

    expect(await screen.findByText('You are owed')).toBeInTheDocument();
    expect(screen.getByText('Nothing has been recorded for you yet.')).toBeInTheDocument();
  });

  it('explains an unlinked account without showing any admin controls', async () => {
    stubApi({ 'GET /api/ledger/me': respond(200, { admin: false, member: null }) });
    renderIn(<Ledger email="stranger@example.com" />);

    expect(await screen.findByText(/No ledger is linked to this account/)).toHaveTextContent('stranger@example.com');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('offers a retry when the ledger cannot be loaded', async () => {
    let attempts = 0;
    stubApi({
      'GET /api/ledger/me': () =>
        attempts++ === 0 ? respond(500) : respond(200, { admin: false, member: { name: 'Anna', balance: 0, history: [] } }),
    });
    renderIn(<Ledger email="anna@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('All settled')).toBeInTheDocument();
  });
});

describe('admin debt table', () => {
  it('sorts the biggest debt first, ties by name, with settled and ahead rows at the bottom', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    await screen.findByRole('table');
    expect(rowNames()).toEqual(['Cara', 'Anna', 'Eli', 'Dan', 'Fay', 'Ben']);
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[0]).getByRole('cell', { name: 'Top 1' })).toBeInTheDocument();
    expect(within(rows[2]).getByRole('cell', { name: 'Top 3' })).toBeInTheDocument();
    expect(within(rows[3]).getByRole('cell', { name: '–' })).toBeInTheDocument();
    expect(within(rows[0]).getByText('120.000đ')).toBeInTheDocument();
    expect(within(rows[5]).getByText('-5.000đ')).toBeInTheDocument();
    expect(within(rows[5]).getByText('You owe')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Settled')).toBeInTheDocument();
  });

  it('scales each bar to the largest debt', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    await screen.findByRole('table');
    const bars = document.querySelectorAll('[role="meter"]');
    expect(bars).toHaveLength(3);
    expect(bars[0]).toHaveAttribute('aria-valuenow', '120000');
    expect(bars[0]).toHaveAttribute('aria-valuemax', '120000');
    expect(bars[1]).toHaveAttribute('aria-valuenow', '30000');
  });

  it('totals what is owed in the header', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    const stats = await screen.findByRole('region', { name: 'Totals' });
    expect(within(stats).getByText('Owed to you').nextElementSibling).toHaveTextContent(/180\.000đ.*3 people/);
    expect(within(stats).getByText('You owe').nextElementSibling).toHaveTextContent(/5\.000đ.*1 person/);
  });

  it('puts the full member table directly after the dashboard actions', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    const table = await screen.findByRole('table');
    expect(rowNames()).toEqual(['Cara', 'Anna', 'Eli', 'Dan', 'Fay', 'Ben']);
    expect(within(table).getAllByText('0đ')).toHaveLength(2);
    expect(screen.queryByRole('searchbox', { name: 'Find a member' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Hide settled' })).not.toBeInTheDocument();
  });

  it('shows the Gmail link as text, never colour alone', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    await screen.findByRole('table');
    const rows = screen.getAllByRole('row').slice(1);
    expect(within(rows[1]).getByText('Linked')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Not linked')).toBeInTheDocument();
  });

  it('offers exactly one primary action and the four debt and member actions', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    await screen.findByRole('table');
    const bar = screen.getByRole('group', { name: 'Actions' });
    expect(within(bar).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Group debt',
      'Personal debt',
      'Add member',
      'Expense history',
    ]);
    expect(document.querySelectorAll('.p5r-btn--primary')).toHaveLength(1);
    expect(within(bar).getByRole('button', { name: 'Group debt' })).toHaveClass('p5r-btn--primary');
  });

  it('invites the admin to add the first member when the ledger is empty', async () => {
    stubApi(adminRoutes({ 'GET /api/ledger/admin/members': respond(200, []) }));
    renderIn(<Ledger email="boss@example.com" />);

    expect(await screen.findByText('Add the first member to start the ledger.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('adds a "My ledger" action when the admin is also a member', async () => {
    stubApi(
      adminRoutes({ 'GET /api/ledger/me': respond(200, { admin: true, member: { name: 'Boss', balance: 0, history: [] } }) }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'My ledger' }));

    expect(await screen.findByText('All settled')).toBeInTheDocument();
  });
});

describe('admin dialogs', () => {
  it('records a payment typed as 56k from a row, with the CSRF header', async () => {
    document.cookie = 'XSRF-TOKEN=token-1';
    const fetchMock = stubApi(adminRoutes({ 'POST /api/ledger/admin/payments': respond(201, { id: 'p-9' }) }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Record money received from Anna' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '56k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/payments', expect.objectContaining({ method: 'POST' })));
    const { init, body } = bodyOf(fetchMock, '/api/ledger/admin/payments');
    expect(body).toMatchObject({ memberId: 'm-anna', amount: 56000, note: 'Paid' });
    expect(init.headers).toMatchObject({ 'X-XSRF-TOKEN': 'token-1' });
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Saved: Anna · 56.000đ');
  });

  it('records money sent for a negative balance and previews the amount still owed', async () => {
    const ben = { ...members[1], balance: -120000 };
    const fetchMock = stubApi(adminRoutes({
      'GET /api/ledger/admin/members': respond(200, [ben]),
      'POST /api/ledger/admin/payments/sent': respond(201, { id: 'sent-1', direction: 'SENT' }),
    }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Record money sent to Ben' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record money sent' });
    fireEvent.change(within(dialog).getByLabelText('Amount'), { target: { value: '50k' } });
    expect(within(dialog).getByText('Estimated balance').nextElementSibling).toHaveTextContent('-70.000đ');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save money sent' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/ledger/admin/payments/sent').body).toMatchObject({ memberId: 'm-ben', amount: 50000 });
  });

  it('shows money sent in history and preserves its direction during edits and deletion', async () => {
    const ben = { ...members[1], balance: -70000 };
    const sent: Line = { id: 'sent-1', kind: 'PAYMENT', direction: 'SENT', date: '2024-01-11', note: 'Settled part', amount: 50000, balance: -70000 };
    const fetchMock = stubApi(adminRoutes({
      'GET /api/ledger/admin/members/m-ben/history': respond(200, { member: ben, history: [sent] }),
      'PUT /api/ledger/admin/payments/sent-1': respond(200, { id: 'sent-1', direction: 'SENT' }),
      'POST /api/ledger/admin/payments/sent-1/reverse': respond(200, { id: 'sent-1' }),
    }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'History of Ben' }));
    expect(await screen.findByText('Paid by the ledger owner')).toBeInTheDocument();
    expect(screen.getByText('+50.000đ')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/ }));
    const edit = await screen.findByRole('dialog', { name: 'Edit money sent' });
    fireEvent.change(within(edit).getByLabelText('Amount'), { target: { value: '80k' } });
    expect(within(edit).getByText('Estimated balance').nextElementSibling).toHaveTextContent('-40.000đ');
    fireEvent.click(within(edit).getByRole('button', { name: 'Save money sent' }));
    await screen.findByText('Paid by the ledger owner');
    expect(bodyOf(fetchMock, '/api/ledger/admin/payments/sent-1').body).toMatchObject({ amount: 80000 });

    fireEvent.click(screen.getByRole('button', { name: 'Reverse payment' }));
    expect(await screen.findByText(/−50\.000đ/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Reverse this payment?' })).getByRole('button', { name: 'Reverse payment' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/payments/sent-1/reverse', expect.objectContaining({ method: 'POST' })));
  });

  it('restores reversed payments and reports failed mutations', async () => {
    const reversed: Line = { id: 'p-reversed', kind: 'PAYMENT', direction: 'RECEIVED', date: '2024-01-11', note: 'Cash', amount: 5000, balance: 0, reversedAt: '2024-01-12T00:00:00Z' };
    const fetchMock = stubApi(adminRoutes({
      'GET /api/ledger/admin/members/m-anna/history': respond(200, { member: members[0], history: [reversed] }),
      'POST /api/ledger/admin/payments/p-reversed/restore': respond(409, { error: 'Changed elsewhere' }),
    }));
    renderIn(<Ledger email="boss@example.com" />);
    fireEvent.click(await screen.findByRole('button', { name: 'History of Anna' }));
    expect(await screen.findByText(/Payment · Reversed/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restore this payment?' });
    expect(within(dialog).getByText(/−5\.000đ/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore payment' }));
    expect(await screen.findByText(/Changed elsewhere/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/payments/p-reversed/restore', expect.objectContaining({ method: 'POST' }));
  });

  it('rejects an unreadable payment amount', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Record money received from Anna' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: 'lots' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(await screen.findByText(/Write an amount like 56k/)).toBeInTheDocument();
  });

  it('shows a localized generic message plus the server detail when saving fails', async () => {
    stubApi(adminRoutes({ 'POST /api/ledger/admin/payments': respond(400, { error: 'The amount is too large' }) }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Record money received from Anna' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '56k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: Something went wrong: The amount is too large');
  });

  it('shows one member history with the balance, and edits and deletes a payment', async () => {
    const fetchMock = stubApi(
      adminRoutes({
        'GET /api/ledger/admin/members/m-anna/history': respond(200, { member: members[0], history }),
        'POST /api/ledger/admin/payments/p-1/reverse': respond(200, { id: 'p-1' }),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'History of Anna' }));

    expect(await screen.findByText('Owes')).toBeInTheDocument();
    expect(screen.getAllByText('30.000đ').length).toBeGreaterThan(0);
    expect(screen.getByText('Shuttlecocks')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit member' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByLabelText('Amount')).toHaveValue('25000');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Shuttlecocks')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reverse payment' }));
    fireEvent.click(await screen.findByRole('dialog', { name: 'Reverse this payment?' }).then((dialog) => within(dialog).getByRole('button', { name: 'Reverse payment' })));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/payments/p-1/reverse', expect.objectContaining({ method: 'POST' })));
  });

  it('previews how a total is split and rounded before saving a group debt', async () => {
    const fetchMock = stubApi(
      adminRoutes({ 'POST /api/ledger/admin/expenses': respond(201, { ...expense, shareAmount: 34000, totalShares: 3, total: 102000 }) }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Group debt' }));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Court' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ben' }));
    fireEvent.click(screen.getByRole('button', { name: 'More your own shares' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Total' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Total' }), { target: { value: '100k' } });

    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).getByText('34.000đ per share · 3 shares')).toBeInTheDocument();
    expect(within(preview).getByText('100.000đ over 3 shares rounds up to 34.000đ each. 2.000đ over the total')).toBeInTheDocument();
    expect(within(preview).getByText('Anna ×1').nextElementSibling).toHaveTextContent('34.000đ');
    expect(within(preview).getByText('Ben ×1').nextElementSibling).toHaveTextContent('34.000đ');
    expect(within(preview).getByText('You ×1 (no debt)')).toBeInTheDocument();
    expect(within(preview).getByText('102.000đ in all')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save debt' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    const { body } = bodyOf(fetchMock, '/api/ledger/admin/expenses');
    expect(body).toMatchObject({
      type: 'GROUP',
      note: 'Court',
      ownerShares: 1,
      total: 100000,
      participants: [
        { memberId: 'm-anna', shares: 1 },
        { memberId: 'm-ben', shares: 1 },
      ],
    });
    expect(body).not.toHaveProperty('shareAmount');
  });

  it('steps shares per person and prices per share', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Group debt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'More shares for Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'More shares for Anna' }));
    expect(screen.getByRole('button', { name: 'Anna' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Fewer shares for Anna' })).toBeEnabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Price per share' }), { target: { value: '23.000' } });

    const preview = screen.getByRole('region', { name: 'Preview' });
    expect(within(preview).getByText('23.000đ per share · 3 shares')).toBeInTheDocument();
    expect(within(preview).getByText('Anna ×3').nextElementSibling).toHaveTextContent('69.000đ');
    expect(within(preview).getByText('69.000đ in all')).toBeInTheDocument();
    expect(within(preview).queryByText(/rounds up/)).not.toBeInTheDocument();
  });

  it('says there is no rounding difference when a total divides evenly', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Group debt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ben' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Total' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Total' }), { target: { value: '100k' } });

    expect(screen.getByText('100.000đ over 2 shares rounds up to 50.000đ each. No rounding difference.')).toBeInTheDocument();
  });

  it('asks for a note, a participant and an amount before saving a group debt', async () => {
    const fetchMock = stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Group debt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save debt' }));

    expect(await screen.findByText('Error: Pick at least one member')).toBeInTheDocument();
    expect(screen.getByText('Error: Enter a non-zero amount like 56k or -56k.')).toBeInTheDocument();
    expect(screen.getByText(/Write what this was for/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/ledger/admin/expenses')).toBe(false);
  });

  it('saves a personal debt for one member with a required note', async () => {
    const fetchMock = stubApi(
      adminRoutes({ 'POST /api/ledger/admin/expenses': respond(201, { ...expense, type: 'PERSONAL', note: 'Shuttlecocks', total: 15000 }) }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Personal debt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save debt' }));
    expect(await screen.findByText('Error: Pick a member')).toBeInTheDocument();
    expect(screen.getByText(/Write what this was for/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ben' }));
    expect(screen.getByRole('button', { name: 'Anna' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '15k' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Shuttlecocks' } });
    expect(screen.getByText("15.000đ will be added to Ben's balance.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save debt' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/ledger/admin/expenses').body).toMatchObject({
      type: 'PERSONAL',
      note: 'Shuttlecocks',
      shareAmount: 15000,
      ownerShares: 0,
      participants: [{ memberId: 'm-ben', shares: 1 }],
    });
  });

  describe('member picker', () => {
    const activity: Record<string, string> = { 'm-ben': '2024-03-01', 'm-eli': '2024-02-01', 'm-cara': '2024-02-01', 'm-anna': '2024-01-01' };
    const active = members.map((member) => ({ ...member, lastActivity: activity[member.id] ?? null }));

    async function openPicker(dialogButton: 'Group debt' | 'Personal debt') {
      const fetchMock = stubApi(adminRoutes({ 'GET /api/ledger/admin/members': respond(200, active) }));
      renderIn(<Ledger email="boss@example.com" />);
      fireEvent.click(await screen.findByRole('button', { name: dialogButton }));
      const search = screen.getByRole('searchbox', { name: 'Find a member' });
      search.focus();
      return { fetchMock, search };
    }

    const toggle = (name: string) => screen.getByRole('button', { name });
    const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
    const pressEnter = (field: HTMLElement) => fireEvent.keyDown(field, { key: 'Enter' });

    it('lists members by most recent activity, then name, with inactive ones last, and keeps picked ones in place', async () => {
      await openPicker('Group debt');
      const order = () =>
        [...document.querySelectorAll('.phantom-ledger__toggle')].map((button) => button.textContent?.replace('✓ ', ''));

      expect(order()).toEqual(['Ben', 'Cara', 'Eli', 'Anna', 'Dan', 'Fay']);
      fireEvent.click(toggle('Anna'));
      expect(order()).toEqual(['Ben', 'Cara', 'Eli', 'Anna', 'Dan', 'Fay']);
    });

    it('picks the first unpicked match on Enter, preferring a name that starts with the query, clears the field and keeps focus without submitting', async () => {
      const { fetchMock, search } = await openPicker('Group debt');

      type(search, 'a');
      expect(pressEnter(search)).toBe(false);
      expect(toggle('Anna')).toHaveAttribute('aria-pressed', 'true');
      expect(toggle('Cara')).toHaveAttribute('aria-pressed', 'false');
      expect(search).toHaveValue('');
      expect(search).toHaveFocus();
      expect(screen.getByText('Selected Anna')).toHaveAttribute('role', 'status');

      type(search, 'a');
      expect(screen.queryByText('Selected Anna')).not.toBeInTheDocument();
      pressEnter(search);
      expect(toggle('Cara')).toHaveAttribute('aria-pressed', 'true');
      expect(toggle('Anna')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.queryByText('Error: Pick at least one member')).not.toBeInTheDocument();
      expect(fetchMock.mock.calls.some(([url]) => url === '/api/ledger/admin/expenses')).toBe(false);
    });

    it('leaves the text and the picks alone when Enter has nothing to select', async () => {
      const { search } = await openPicker('Group debt');

      expect(pressEnter(search)).toBe(false);
      type(search, 'zzz');
      expect(pressEnter(search)).toBe(false);

      expect(search).toHaveValue('zzz');
      expect(screen.getByText('No members match your search.')).toBeInTheDocument();
      expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
    });

    it('replaces the single pick on Enter and never un-picks it', async () => {
      const { search } = await openPicker('Personal debt');

      type(search, 'anna');
      pressEnter(search);
      type(search, 'anna');
      pressEnter(search);
      expect(toggle('Anna')).toHaveAttribute('aria-pressed', 'true');
      expect(search).toHaveValue('anna');

      type(search, 'ben');
      pressEnter(search);
      expect(toggle('Ben')).toHaveAttribute('aria-pressed', 'true');
      expect(toggle('Anna')).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it('closes a dialog with its close button', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }));
    expect(document.querySelector('dialog[open]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(document.querySelector('dialog[open]')).toBeNull());
  });

  it('returns keyboard focus to the button that opened the dialog', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />);

    const trigger = await screen.findByRole('button', { name: 'Group debt' });
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Group debt' });
    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('previews and saves a negative expense as money the admin owes a member', async () => {
    const fetchMock = stubApi(adminRoutes({
      'POST /api/ledger/admin/expenses': respond(201, { ...expense, type: 'PERSONAL', note: 'Refund', total: -50000 }),
    }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Personal debt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '-50k' } });
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Refund' } });
    expect(screen.getByText('You owe Anna 50.000đ for this. Their balance will decrease by 50.000đ.')).toBeInTheDocument();
    expect(screen.getByText('Estimated balance').nextElementSibling).toHaveTextContent('-20.000đ');
    fireEvent.click(screen.getByRole('button', { name: 'Save debt' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/ledger/admin/expenses').body).toMatchObject({ type: 'PERSONAL', shareAmount: -50000 });
  });

  it('labels the close button in the chosen language', async () => {
    stubApi(adminRoutes());
    renderIn(<Ledger email="boss@example.com" />, 'vi');

    fireEvent.click(await screen.findByRole('button', { name: 'Thêm thành viên' }));

    expect(screen.getByRole('button', { name: 'Đóng' })).toBeInTheDocument();
  });

  it('adds a member', async () => {
    const fetchMock = stubApi(adminRoutes({ 'POST /api/ledger/admin/members': respond(201, { ...members[0], id: 'm-new', name: 'Dara' }) }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save member' }));
    expect(await screen.findByText(/Write a name/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' Dara ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save member' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/api/ledger/admin/members').body).toEqual({ name: 'Dara', email: '' });
  });

  it('keeps a reversed group expense in history after confirming', async () => {
    const fetchMock = stubApi(
      adminRoutes({
        'GET /api/ledger/admin/expenses': respond(200, [expense]),
        'POST /api/ledger/admin/expenses/e-1/reverse': respond(200, reversedExpense),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expense history' }));
    expect(await screen.findByText(/Anna ×2, Ben · you ×1/)).toBeInTheDocument();
    expect(screen.getByText('Newest first')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reverse Court' }));
    expect(await screen.findByText(/every participant’s balance/)).toBeInTheDocument();
    expect(screen.getByText('2 participants affected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reverse expense' }));

    expect(await within(screen.getByRole('tabpanel', { name: 'All' })).findByText('Reversed')).toBeInTheDocument();
    expect(screen.getByText(/Anna ×2, Ben · you ×1/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Court' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reverse Court' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/expenses/e-1/reverse', expect.objectContaining({ method: 'POST' }));
  });

  it('applies expense filters on the API and ignores a page that finishes after the filter changes', async () => {
    let finishPage: (value: Response) => void = () => {};
    const initial = Array.from({ length: 51 }, (_, index) => ({ ...expense, id: `old-${index}`, note: `Initial expense ${index}` }));
    const fetchMock = stubApi(adminRoutes({
      'GET /api/ledger/admin/expenses': (_init, url) => {
        const params = new URLSearchParams(url.split('?')[1]);
        if (params.get('note')) return respond(200, [reversedExpense]);
        if (params.get('status') === 'REVERSED') return respond(200, []);
        if (params.get('offset') === '0') return respond(200, initial);
        return new Promise<Response>((resolve) => { finishPage = resolve; });
      },
    }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expense history' }));
    const more = await screen.findByRole('button', { name: 'Show more' });
    fireEvent.click(more);
    fireEvent.click(more);
    expect(more).toBeDisabled();
    expect(fetchMock.mock.calls.filter(([url]) => url.includes('offset=50'))).toHaveLength(1);

    fireEvent.click(screen.getByRole('tab', { name: 'Reversed' }));
    expect(await screen.findByText('No expenses match these filters.')).toBeInTheDocument();
    finishPage(respond(200, [{ ...expense, note: 'Late result' }]));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search notes' }), { target: { value: 'Court' } });
    fireEvent.change(screen.getByLabelText('Expense date'), { target: { value: '2024-01-09' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/ }));

    expect(await screen.findByRole('button', { name: 'Restore Court' })).toBeInTheDocument();
    expect(screen.queryByText('Late result')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => url.includes('status=REVERSED&note=Court&date=2024-01-09'))).toBe(true);
  });

  it('restores a reversed expense from expense history and refreshes the balances', async () => {
    let restored = false;
    const fetchMock = stubApi(adminRoutes({
      'GET /api/ledger/admin/expenses': respond(200, [reversedExpense]),
      'GET /api/ledger/admin/members': () => respond(200, restored ? [{ ...members[0], balance: 70000 }] : [members[0]]),
      'POST /api/ledger/admin/expenses/e-1/restore': () => {
        restored = true;
        return respond(200, expense);
      },
    }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expense history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Court' }));
    expect(await screen.findByText(/count toward every participant’s balance again/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore expense' }));

    expect(await screen.findByRole('button', { name: 'Reverse Court' })).toBeInTheDocument();
    expect(within(screen.getByRole('tabpanel', { name: 'All' })).queryByText('Reversed')).not.toBeInTheDocument();
    expect(await within(screen.getByRole('table')).findByText('70.000đ')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/expenses/e-1/restore', expect.objectContaining({ method: 'POST' }));
  });

  it('reverses the whole expense from a participant’s history and reloads their balance', async () => {
    const before = [...history.slice(0, 2), { ...history[2], id: expense.id }];
    let reversed = false;
    stubApi(adminRoutes({
      'GET /api/ledger/admin/members/m-anna/history': () => reversed
        ? respond(200, { member: { ...members[0], balance: -10000 }, history: before.slice(0, 2) })
        : respond(200, { member: members[0], history: before }),
      'POST /api/ledger/admin/expenses/e-1/reverse': () => {
        reversed = true;
        return respond(200, reversedExpense);
      },
    }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'History of Anna' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse Court' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse expense' }));

    expect(await screen.findByText('10.000đ')).toBeInTheDocument();
    expect(screen.queryByText('Court', { selector: '.phantom-ledger__line-note' })).not.toBeInTheDocument();
    expect(screen.getByText('Shuttlecocks')).toBeInTheDocument();
  });

  it('edits an expense from the list and returns to it', async () => {
    const fetchMock = stubApi(
      adminRoutes({
        'GET /api/ledger/admin/expenses': respond(200, [expense]),
        'PUT /api/ledger/admin/expenses/e-1': respond(200, expense),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expense history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Court' }));

    expect(await screen.findByLabelText('Note')).toHaveValue('Court');
    expect(screen.getByRole('button', { name: 'Anna' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText(/Anna ×2, Ben · you ×1/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/ledger/admin/expenses/e-1', expect.objectContaining({ method: 'PUT' }));
  });

  it('does not reopen a dialog when Escape closed it while the save was still running', async () => {
    let finish: (response: Response) => void = () => {};
    stubApi(
      adminRoutes({
        'GET /api/ledger/admin/members/m-anna/history': respond(200, { member: members[0], history }),
        'POST /api/ledger/admin/payments': () => new Promise<Response>((resolve) => (finish = resolve)),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'History of Anna' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Record money received' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '56k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    fireEvent(document.querySelector('dialog[open]') as HTMLDialogElement, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(document.querySelector('dialog[open]')).toBeNull());

    finish(respond(201, { id: 'p-9' }));

    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(document.querySelector('dialog[open]')).toBeNull();
  });

  it('moves focus to the new heading when the dialog content changes', async () => {
    stubApi(adminRoutes({ 'GET /api/ledger/admin/members/m-anna/history': respond(200, { member: members[0], history }) }));
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'History of Anna' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Record money received' }));

    await waitFor(() => expect(document.activeElement).toHaveTextContent('Record money received'));
    expect(document.activeElement?.tagName).toBe('H2');
  });

  it('sends one reversal when the confirm button is pressed twice', async () => {
    let finish: (response: Response) => void = () => {};
    const fetchMock = stubApi(
      adminRoutes({
        'GET /api/ledger/admin/expenses': respond(200, [expense]),
        'POST /api/ledger/admin/expenses/e-1/reverse': () => new Promise<Response>((resolve) => (finish = resolve)),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expense history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse Court' }));
    const confirm = await screen.findByRole('button', { name: 'Reverse expense' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(confirm).toBeDisabled();
    finish(respond(200, reversedExpense));
    expect(await within(screen.getByRole('tabpanel', { name: 'All' })).findByText('Reversed')).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  });

  it('lets the admin retry a failed reversal', async () => {
    let attempts = 0;
    stubApi(
      adminRoutes({
        'GET /api/ledger/admin/expenses': respond(200, [expense]),
        'POST /api/ledger/admin/expenses/e-1/reverse': () => (attempts++ === 0 ? respond(500) : respond(200, reversedExpense)),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expense history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse Court' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse expense' }));

    expect(await screen.findByText(/Could not reverse that expense/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reverse expense' }));
    expect(await within(screen.getByRole('tabpanel', { name: 'All' })).findByText('Reversed')).toBeInTheDocument();
  });

  it('warns that balances may be stale when the refresh after a save fails, and retries', async () => {
    let loaded = 0;
    stubApi(
      adminRoutes({
        'GET /api/ledger/admin/members': () => (loaded++ === 1 ? respond(500) : respond(200, members)),
        'POST /api/ledger/admin/payments': respond(201, { id: 'p-9' }),
      }),
    );
    renderIn(<Ledger email="boss@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Record money received from Anna' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '56k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(await screen.findByText(/Couldn't refresh the balances/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText(/Couldn't refresh the balances/)).not.toBeInTheDocument());
  });
});
