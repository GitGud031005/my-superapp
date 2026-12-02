import { describe, expect, it } from 'vitest';
import type { Member } from './api';
import { ledgerStats, searchName, sortByActivity, sortByDebt, startsAWord } from './view';

const member = (name: string, balance: number, lastActivity: string | null = null): Member => ({
  id: name,
  name,
  email: null,
  balance,
  lastActivity,
});

describe('sortByDebt', () => {
  it('puts the biggest debt first, breaks ties by name, then settled, then ahead', () => {
    const sorted = sortByDebt([
      member('Fay', 0),
      member('Ben', -5000),
      member('Eli', 30000),
      member('Cara', 120000),
      member('Dan', 0),
      member('Anna', 30000),
    ]);
    expect(sorted.map((entry) => entry.name)).toEqual(['Cara', 'Anna', 'Eli', 'Dan', 'Fay', 'Ben']);
  });

  it('does not mutate its input', () => {
    const input = [member('B', 1), member('A', 2)];
    sortByDebt(input);
    expect(input.map((entry) => entry.name)).toEqual(['B', 'A']);
  });
});

describe('sortByActivity', () => {
  it('puts the latest activity first, breaks ties by name and leaves inactive members last, without mutating', () => {
    const input = [member('Fay', 0), member('Eli', 0, '2024-02-01'), member('Ben', 0, '2024-03-01'), member('Dan', 0), member('Cara', 0, '2024-02-01')];
    expect(sortByActivity(input).map((entry) => entry.name)).toEqual(['Ben', 'Cara', 'Eli', 'Dan', 'Fay']);
    expect(input[0].name).toBe('Fay');
  });
});

describe('startsAWord', () => {
  it('matches the start of any word, ignoring case and Vietnamese marks, but not the middle of a word', () => {
    expect(startsAWord('Mai Ánh', searchName('anh'))).toBe(true);
    expect(startsAWord('Đạt Vũ', searchName('dat v'))).toBe(true);
    expect(startsAWord('Bao Tran', searchName('an'))).toBe(false);
  });
});

describe('ledgerStats', () => {
  it('sums only what is owed and counts who owes, who is settled and who is ahead', () => {
    expect(ledgerStats([member('A', 30000), member('B', 120000), member('C', -5000), member('D', 0), member('E', 0)])).toEqual({
      totalOwed: 150000,
      totalPayable: 5000,
      owing: 2,
      settled: 2,
      ahead: 1,
    });
  });
});
