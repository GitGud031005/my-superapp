import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Line } from './api';
import { AdminLedger } from './AdminLedger';
import { FilteredHistory } from './FilteredHistory';
import { respond, stubApi } from './testApi';
import { renderIn } from './testUtils';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

it('searches names without accents and preserves ranks and totals alongside hide settled', async () => {
  stubApi({ 'GET /api/ledger/admin/members': respond(200, [
    { id: '1', name: 'Ánh', email: null, balance: 50000 },
    { id: '2', name: 'Đức', email: null, balance: 20000 },
    { id: '3', name: 'Dũng', email: null, balance: 0 },
  ]) });
  renderIn(<AdminLedger mine={null} refreshMine={() => {}} />);
  await screen.findByRole('rowheader', { name: 'Đức' });
  const total = screen.getByText('70.000đ');
  const search = screen.getByRole('searchbox', { name: 'Find a member' });
  fireEvent.change(search, { target: { value: '  DUC  ' } });
  expect(screen.getByRole('rowheader', { name: 'Đức' })).toBeInTheDocument();
  expect(screen.getByText('Top 2')).toBeInTheDocument();
  expect(total).toBeInTheDocument();
  fireEvent.change(search, { target: { value: 'dung' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Hide settled' }));
  expect(screen.getByText('No members match your search.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(search).toHaveFocus();
  expect(screen.getByRole('rowheader', { name: 'Ánh' })).toBeInTheDocument();
  expect(screen.queryByRole('rowheader', { name: 'Dũng' })).not.toBeInTheDocument();
});

it('filters inclusive dates and payment direction while preserving server balances', () => {
  const lines: Line[] = [
    { kind: 'PAYMENT', date: '2024-01-03', note: 'sent', amount: 10, balance: 100, direction: 'SENT', reversedAt: '2024-01-04' },
    { kind: 'PAYMENT', date: '2024-01-02', note: 'legacy', amount: 10, balance: 90 },
    { kind: 'EXPENSE', type: 'PERSONAL', date: '2024-01-01', note: 'expense', amount: -10, balance: 80 },
  ];
  renderIn(<FilteredHistory lines={lines} />);
  fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-01-02' } });
  fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2024-01-03' } });
  expect(screen.queryByText('expense')).not.toBeInTheDocument();
  expect(screen.getByText('sent')).toBeInTheDocument();
  expect(screen.getByText('legacy')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Transaction type'), { target: { value: 'RECEIVED' } });
  expect(screen.queryByText('sent')).not.toBeInTheDocument();
  expect(within(screen.getByText('legacy').closest('li')!).getByText('Balance 90đ')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2024-01-04' } });
  expect(screen.getByText(/The start date must not be after/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getByLabelText('Transaction type')).toHaveFocus();
  expect(screen.getByText('expense')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Transaction type'), { target: { value: 'SENT' } });
  expect(screen.getByText('sent')).toBeInTheDocument();
  expect(screen.queryByText('legacy')).not.toBeInTheDocument();
});
