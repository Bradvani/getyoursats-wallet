import { initial, validateBook, type Book } from './engine';
export type Sample = { price: number; time: number; fiat: number };
export type Snapshot = { rates: { coin: string; value: number }[]; fetchedAt: number };
export const key = 'gys.tap.practice.v2';
export const fresh = (time: number, now = Date.now()) =>
  Number.isSafeInteger(time) && time > 0 && time <= now && now - time < 120000;
export function sample(data: Snapshot, currency: string): Sample {
  const price = data.rates.find((r) => r.coin === 'USD')?.value;
  const fiat = data.rates.find((r) => r.coin === currency)?.value;
  if (
    !fresh(data.fetchedAt) ||
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price < 1 ||
    price > 1e8
  )
    throw Error('Invalid or expired quote');
  return {
    price: Math.round(price * 100) / 100,
    time: data.fetchedAt,
    fiat: typeof fiat === 'number' && Number.isFinite(fiat) && fiat > 0 ? fiat : 0,
  };
}
export type Session = { book: Book; samples: Sample[]; paused: number; cap: number };
export function start(): Session {
  return { book: initial(), samples: [], paused: 0, cap: 100 };
}
export function read(): Session {
  const raw = localStorage.getItem(key);
  if (raw === null) return start();
  const s = JSON.parse(raw);
  if (
    !Array.isArray(s.samples) ||
    s.samples.length > 1500 ||
    !s.samples.every(
      (q: Sample, i: number) =>
        Number.isSafeInteger(q.time) &&
        q.price >= 1 &&
        q.price <= 1e8 &&
        Math.round(q.price * 100) / 100 === q.price &&
        Number.isFinite(q.price) &&
        Number.isFinite(q.fiat) &&
        (!i || q.time > s.samples[i - 1].time),
    ) ||
    !Number.isSafeInteger(s.paused) ||
    !Number.isSafeInteger(s.cap) ||
    s.cap < 1 ||
    s.cap > 100
  )
    throw Error('Invalid session');
  const book = validateBook(s.book);
  const end = s.samples[s.samples.length - 1];
  if ((end && (end.price !== book.mark || end.time !== book.time)) || (!end && book.time))
    throw Error('Price history mismatch');
  return { ...s, book };
}
export function decimal(value: string) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value) || Number(value) <= 0)
    throw Error('Enter a positive price with up to two decimals.');
  return Number(value);
}
