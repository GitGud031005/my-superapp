import { csrfToken } from './auth';

export type ExpenseType = 'PERSONAL' | 'GROUP';
export type PaymentDirection = 'RECEIVED' | 'SENT';
export type ExpenseStatus = 'ALL' | 'ACTIVE' | 'REVERSED';

export interface ExpenseFilters {
  status: ExpenseStatus;
  note: string;
  date: string;
}

export interface Line {
  id?: string;
  kind: 'EXPENSE' | 'PAYMENT';
  type?: ExpenseType;
  date: string;
  note: string;
  amount: number;
  shareAmount?: number;
  shares?: number;
  totalShares?: number;
  direction?: PaymentDirection;
  reversedAt?: string;
  balance: number;
}

export interface Mine {
  name: string;
  balance: number;
  history: Line[];
}

export interface MyLedger {
  admin: boolean;
  member: Mine | null;
}

export interface Member {
  id: string;
  name: string;
  email: string | null;
  balance: number;
  lastActivity: string | null;
}

export interface MemberHistory {
  member: Member;
  history: Line[];
}

export interface Participant {
  memberId: string;
  name: string;
  shares: number;
}

export interface Expense {
  id: string;
  type: ExpenseType;
  date: string;
  note: string;
  shareAmount: number;
  ownerShares: number;
  totalShares: number;
  total: number;
  participants: Participant[];
  reversedAt?: string;
}

export interface ExpenseInput {
  type: ExpenseType;
  date: string;
  note: string;
  participants: { memberId: string; shares: number }[];
  ownerShares: number;
  shareAmount?: number;
  total?: number;
}

export interface Payment {
  id: string;
  memberId: string;
  date: string;
  amount: number;
  note: string;
  direction: PaymentDirection;
  reversedAt?: string;
}

export interface PaymentInput {
  memberId: string;
  date: string;
  amount: number;
  note: string;
}

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(method: string, url: string, body?: BodyInit | null, json?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-XSRF-TOKEN'] = csrfToken();
  if (json !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    method,
    headers,
    body: json !== undefined ? JSON.stringify(json) : body,
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(response.status, detail?.error ?? `${method} ${url} failed with ${response.status}`);
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

const ADMIN = '/api/ledger/admin';

export const getMyLedger = () => request<MyLedger>('GET', '/api/ledger/me');
export const listMembers = () => request<Member[]>('GET', `${ADMIN}/members`);
export const createMember = (input: { name: string; email: string }) => request<Member>('POST', `${ADMIN}/members`, null, input);
export const updateMember = (id: string, input: { name: string; email: string }) =>
  request<Member>('PUT', `${ADMIN}/members/${id}`, null, input);
export const deleteMember = (id: string) => request<void>('DELETE', `${ADMIN}/members/${id}`);
export const getMemberHistory = (id: string) => request<MemberHistory>('GET', `${ADMIN}/members/${id}/history`);
export function listExpenses(limit: number, offset: number, filters: ExpenseFilters) {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (filters.status !== 'ALL') query.set('status', filters.status);
  if (filters.note) query.set('note', filters.note);
  if (filters.date) query.set('date', filters.date);
  return request<Expense[]>('GET', `${ADMIN}/expenses?${query}`);
}
export const createExpense = (input: ExpenseInput) => request<Expense>('POST', `${ADMIN}/expenses`, null, input);
export const updateExpense = (id: string, input: ExpenseInput) => request<Expense>('PUT', `${ADMIN}/expenses/${id}`, null, input);
export const reverseExpense = (id: string) => request<Expense>('POST', `${ADMIN}/expenses/${id}/reverse`);
export const restoreExpense = (id: string) => request<Expense>('POST', `${ADMIN}/expenses/${id}/restore`);
export function createPayment(input: PaymentInput, direction: PaymentDirection) {
  const path = direction === 'SENT' ? `${ADMIN}/payments/sent` : `${ADMIN}/payments`;
  return request<Payment>('POST', path, null, input);
}
export const updatePayment = (id: string, input: PaymentInput) => request<Payment>('PUT', `${ADMIN}/payments/${id}`, null, input);

export const reversePayment = (id: string) => request<Payment>('POST', `${ADMIN}/payments/${id}/reverse`);
export const restorePayment = (id: string) => request<Payment>('POST', `${ADMIN}/payments/${id}/restore`);
