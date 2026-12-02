import type { Expense, Member } from './api';

const byName = (a: Member, b: Member) => a.name.localeCompare(b.name, 'vi');

export function sortByDebt(members: Member[]): Member[] {
  return [...members].sort((a, b) => b.balance - a.balance || byName(a, b));
}

export function sortByActivity(members: Member[]): Member[] {
  return [...members].sort((a, b) => (b.lastActivity ?? '').localeCompare(a.lastActivity ?? '') || byName(a, b));
}

export function searchName(text: string) {
  return text.trim().toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
}

export function startsAWord(name: string, query: string) {
  const normalized = searchName(name);
  return normalized.startsWith(query) || normalized.includes(` ${query}`);
}

export function ledgerStats(members: Member[]) {
  return {
    totalOwed: members.reduce((sum, member) => sum + Math.max(member.balance, 0), 0),
    totalPayable: members.reduce((sum, member) => sum + Math.max(-member.balance, 0), 0),
    owing: members.filter((member) => member.balance > 0).length,
    settled: members.filter((member) => member.balance === 0).length,
    ahead: members.filter((member) => member.balance < 0).length,
  };
}

export interface BalanceChange {
  id: string;
  name: string;
  before: number;
  change: number;
  after: number;
}

export function expenseBalanceChanges(members: Member[], amounts: { id: string; amount: number }[], expense?: Expense): BalanceChange[] {
  const before = new Map(expense?.participants.map(({ memberId, shares }) => [memberId, shares * expense.shareAmount]));
  const after = new Map(amounts.map(({ id, amount }) => [id, amount]));
  return members.filter(({ id }) => before.has(id) || after.has(id)).map((member) => {
    const change = (after.get(member.id) ?? 0) - (before.get(member.id) ?? 0);
    return { id: member.id, name: member.name, before: member.balance, change, after: member.balance + change };
  });
}
