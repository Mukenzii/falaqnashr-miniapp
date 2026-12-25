import { apiLang } from './telegram';
import type { Book, Localized } from './types';

/** A localized field: the API may return a string or `{uz, ru, en}`. */
export function tx(value: Localized): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[apiLang()] ?? value.uz ?? Object.values(value)[0] ?? '';
}

export const som = (n: number) => `${n.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;

export function priceLabel(book: Book): string {
  if (book.accessType === 'FREE') return 'Free';
  if (book.accessType === 'SUBSCRIPTION') return 'Subscription';
  const prices = [book.ebookPrice, book.audioPrice, book.price].filter(
    (p): p is number => typeof p === 'number',
  );
  return prices.length ? som(Math.min(...prices)) : '';
}

export const authorsLine = (book: Book) => book.authors.map((a) => tx(a.name)).join(', ');

/** A list response may be paginated (`{items}`) or a plain array. */
export function items<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const list = (data as { items?: unknown } | null)?.items;
  return Array.isArray(list) ? (list as T[]) : [];
}

export function duration(seconds: number | null): string {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}
