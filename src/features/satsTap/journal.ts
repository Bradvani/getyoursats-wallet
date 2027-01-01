import { cancel, tick, type Book } from './engine';
import type { Session, Sample } from './practice';
export function journal(history: Book['history']) {
  let total = 0,
    peak = 0,
    drawdown = 0,
    wins = 0,
    fees = 0,
    funding = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    total += h.net;
    peak = Math.max(peak, total);
    drawdown = Math.max(drawdown, peak - total);
    if (h.net > 0) wins++;
    fees += h.fees;
    funding += h.funding;
  }
  return { total, drawdown, fees, funding, winRate: history.length ? (100 * wins) / history.length : 0 };
}
export function losses(book: Book, now: number) {
  const day = Math.floor(now / 86400000);
  return book.history.reduce(
    (sum, h) => (Math.floor(h.time / 86400000) === day ? sum + Math.max(0, -h.net) : sum),
    0,
  );
}
export function enforce(s: Session, time: number) {
  if (!s.lossLimit || losses(s.book, time) < s.lossLimit) return s;
  return {
    ...s,
    paused: Math.max(s.paused, (Math.floor(time / 86400000) + 1) * 86400000),
    book: s.book.orders.reduce((b, t) => cancel(b, t.id), s.book),
  };
}
export function observe(s: Session, q: Sample) {
  const next = enforce(s, q.time);
  const crossed = !!s.alert && (s.alert.above ? q.price >= s.alert.price : q.price <= s.alert.price);
  return enforce(
    {
      ...next,
      alert: crossed ? undefined : s.alert,
      triggered: crossed ? s.alert?.price : s.triggered,
      book: tick(next.book, q.price, q.time),
      samples: [...s.samples.slice(-1499), q],
    },
    q.time,
  );
}
// Explicitly synthetic walk. Every step is a one-minute observation, never a venue quote.
export function exercisePoint(i: number): Sample {
  const price =
    Math.round((80000 + 520 * Math.sin(i / 12) + 155 * Math.cos(i / 3) + 85 * Math.sin(i * 1.7)) * 100) / 100;
  return { time: Date.UTC(2026, 0, 1) + 60000 * i, price, fiat: 0 };
}
export function exerciseStart(s: Session, end = exercisePoint(239).time) {
  const offset = (end - exercisePoint(239).time) / 60000;
  const samples = Array.from({ length: 240 }, (_, i) => exercisePoint(i + offset));
  const last = samples[samples.length - 1];
  return { ...s, samples, book: tick(s.book, last.price, last.time) };
}
