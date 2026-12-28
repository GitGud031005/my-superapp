import { describe, expect, it } from 'vitest';
import { blank, calendarDays, dateKey, localDate, nextMonth, plainText, monday, written } from './journal';

describe('local calendar', () => {
  it('uses local day keys, with Monday first and Sunday last', () => {
    expect(dateKey(localDate('2026-01-01'))).toBe('2026-01-01');
    expect(nextMonth('2026-01', -1)).toBe('2025-12');
    const dates = calendarDays('2024-02');
    expect(dates[0]).toBe('2024-01-29');
    expect(dates).toContain('2024-02-29');
    expect(dates.at(-1)).toBe('2024-03-03');
    expect(calendarDays('2021-02')).toHaveLength(28);
    expect(calendarDays('2026-11')).toHaveLength(42);
  });

  it('keeps the same week when crossing into a new year', () => {
    expect(monday('2026-01-01')).toBe('2025-12-29');
    expect(monday('2026-01-04')).toBe('2025-12-29');
    expect(monday('2026-01-05')).toBe('2026-01-05');
  });

  it('ignores whitespace, bookmarks and moods but counts formatted text', () => {
    const content = { type: 'doc', content: [
      { type: 'paragraph', content: [{ text: 'Hôm ' }, { text: 'nay', marks: [{ type: 'bold' }] }] },
      { type: 'paragraph', content: [{ text: 'Trời đẹp' }] },
    ] };
    expect(plainText(content)).toBe('Hôm nay\nTrời đẹp');
    expect(written({ ...blank, content })).toBe(true);
    expect(written({ title: ' ', bookmarked: true, mood: 0 })).toBe(false);
  });
});
