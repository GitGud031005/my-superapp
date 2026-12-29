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
  badmintonDate?: string;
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

/** Days are ISO numbers: 1 is Monday, 7 is Sunday. */
export interface InviteSchedule {
  enabled: boolean;
  playDay: number;
  startTime: string;
  endTime: string;
  venue: string;
  courtNumber: string;
  mapUrl: string;
  sendDay: number;
}

export interface InvitePerson {
  id: string;
  name: string;
  email: string | null;
  receives: boolean;
  going: boolean | null;
  lastSentOn: string | null;
}

export interface Invites {
  configured: boolean;
  schedule: InviteSchedule;
  playDate: string;
  members: InvitePerson[];
}

export interface Rsvp {
  name: string;
  playDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  mapUrl: string;
  going: boolean | null;
}

const BADMINTON = `${ADMIN}/badminton`;

export interface SplitReview {
  playDate: string;
  venue: string;
  memberIds: string[];
  recorded: boolean;
}

export const getSplitReview = (date?: string) =>
  request<SplitReview>('GET', `${BADMINTON}/split${date ? '?date=' + encodeURIComponent(date) : ''}`);

export const getInvites = () => request<Invites>('GET', BADMINTON);
export const saveInviteSchedule = (schedule: InviteSchedule) => request<Invites>('PUT', `${BADMINTON}/schedule`, null, schedule);
export const setReceivesInvites = (id: string, receives: boolean) =>
  request<Invites>('PUT', `${BADMINTON}/members/${id}`, null, { receives });
export const lookupRsvp = (token: string) => request<Rsvp>('POST', '/api/invites/rsvp/lookup', null, { token });
export const answerRsvp = (token: string, going: boolean, onlyIfUnanswered: boolean) =>
  request<Rsvp>('POST', '/api/invites/rsvp', null, { token, going, onlyIfUnanswered });
