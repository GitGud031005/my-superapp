import type { JSONContent } from '@tiptap/react';
import { colors, shift, written, type Entries } from './journal';

export const memoryTitles = {
  memories: 'Ngày này năm xưa',
  year: 'Bảng màu',
  lines: 'Lưu bút',
};

export function anniversaries(entries: Entries, day: string) {
  const lastWeek = shift(day, -7);
  const priority = (key: string) => key.slice(5) === day.slice(5) ? 0 : key === lastWeek ? 2 : 1;
  return Object.keys(entries).filter(key => key < day &&
    (key.slice(8) === day.slice(8) || key === lastWeek) && written(entries[key]))
    .sort((a, b) => priority(a) - priority(b) || b.localeCompare(a));
}

export function monthDays(year: number, month: number) {
  const count = new Date(year, month, 0).getDate();
  const prefix = year + '-' + String(month).padStart(2, '0') + '-';
  return Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(2, '0'));
}

export interface Line {
  text: string;
  color: string;
  day: string;
}

export function highlights(entries: Entries) {
  const lines: Line[] = [];
  for (const day of Object.keys(entries).sort().reverse()) {
    function visit(node?: JSONContent) {
      if (!node?.content) return;
      if (node.type !== 'paragraph') {
        node.content.forEach(visit);
        return;
      }
      // A change in bold or italic splits a single highlight into several text nodes.
      let last: Line | undefined;
      for (const child of node.content) {
        const mark = child.marks?.find(m => m.type === 'highlight');
        if (!mark || !child.text) {
          last = undefined;
          continue;
        }
        const color = colors.includes(mark.attrs?.color) ? mark.attrs!.color as string : colors[0];
        if (last && last.color === color) last.text += child.text;
        else {
          last = { day, color, text: child.text };
          lines.push(last);
        }
      }
    }
    visit(entries[day].content);
  }
  return lines.filter(line => line.text.trim());
}
