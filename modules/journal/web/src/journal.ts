import type { JSONContent } from '@tiptap/react';

export const moods = ['Rất vui', 'Vui', 'Bình thường', 'Buồn', 'Giận'] as const;
export const colors = ['#ffe299', '#bde8cb', '#d8ccf7', '#bcdffc', '#ffbdb4'];

export interface Entry {
  title: string;
  content?: JSONContent;
  mood?: number;
  bookmarked: boolean;
}

export type Entries = Record<string, Entry>;
export const blank: Entry = { title: '', bookmarked: false };

export function plainText(node?: JSONContent): string {
  if (!node) return '';
  if (node.type === 'hardBreak') return '\n';
  return node.text ?? node.content?.map(plainText).join(node.type === 'paragraph' ? '' : '\n') ?? '';
}

export function written(entry: Entry) {
  return Boolean(entry.title.trim() || plainText(entry.content).trim() || hasPhoto(entry.content));
}

export function hasPhoto(node?: JSONContent): boolean {
  return node?.type === 'photo' || !!node?.content?.some(hasPhoto);
}

export function dateKey(date: Date) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function localDate(key: string) {
  return new Date(key + 'T12:00:00');
}

export function shift(key: string, days: number) {
  const date = localDate(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

export function monday(key: string) {
  return shift(key, -((localDate(key).getDay() + 6) % 7));
}

export function calendarDays(month: string) {
  const start = monday(month + '-01');
  const end = nextMonth(month, 1) + '-01';
  const days: string[] = [];
  for (let key = start; key < end || days.length % 7; key = shift(key, 1)) days.push(key);
  return days;
}

export function nextMonth(month: string, offset: number) {
  const date = localDate(month + '-01');
  date.setMonth(date.getMonth() + offset);
  return dateKey(date).slice(0, 7);
}
