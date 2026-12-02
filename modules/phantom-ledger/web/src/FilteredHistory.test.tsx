import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { Line } from './api';
import { FilteredHistory } from './FilteredHistory';
import { renderIn } from './testUtils';

afterEach(() => localStorage.clear());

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
