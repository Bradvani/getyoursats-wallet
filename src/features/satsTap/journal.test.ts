import { describe, it, expect } from 'vitest';
import { studies, parseHistory } from './studies';
import { enforce, exercisePoint, exerciseStart, journal, observe } from './journal';
import { start, read, key } from './practice';
import { submit, close, validateBook } from './engine';

describe('training and controls', () => {
  it('seeds EMA, bands, Wilder RSI and MACD only with consecutive bars', () => {
    const bars = Array.from({ length: 34 }, (_, i) => ({ time: i * 60, close: i + 1 }));
    const points = studies([...bars, { time: 40 * 60, close: 100 }], 60);
    expect(points[10].ema).toBeUndefined();
    expect(points[11].ema).toBe(6.5);
    expect(points[14].rsi).toBe(100);
    expect(points[19].middle).toBe(10.5);
    expect(points[19].upper).toBeCloseTo(10.5 + 2 * Math.sqrt(33.25));
    expect(points[33].signal).toBeCloseTo(7);
    expect(points[34].ema).toBeUndefined();
    expect(points[34].macd).toBeUndefined();
    expect(
      studies(
        bars.map((b) => ({ ...b, close: 42 })),
        60,
      )[33].rsi,
    ).toBe(50);
  });
  it('persists scenario separately and fires a threshold once', () => {
    const s = exerciseStart(start());
    const q = exercisePoint(240);
    const next = observe({ ...s, alert: { price: q.price, above: q.price > s.book.mark } }, q);
    expect(next.alert).toBeUndefined();
    expect(next.triggered).toBe(q.price);
    localStorage.setItem(key + '.exercise', JSON.stringify(next));
    expect(read(key + '.exercise')).toEqual(next);
    expect(read().samples).toHaveLength(0);
    localStorage.removeItem(key + '.exercise');
  });
  it('releases pending margin and keeps a loss pause until UTC midnight', () => {
    const s = exerciseStart(start());
    const t = { id: 'trade', side: 'Long' as const, margin: 10000, leverage: 2 };
    const b = submit(s.book, t, s.book.mark, s.book.time);
    const closed = close(b, t.id, 100, b.mark * 0.9, b.time + 60000);
    const pending = submit(
      closed,
      { ...t, id: 'pending', limit: closed.mark - 100 },
      closed.mark,
      closed.time,
    );
    const guarded = enforce({ ...s, book: pending, lossLimit: 1000 }, pending.time);
    expect(guarded.book.orders).toHaveLength(0);
    expect(guarded.book.balance).toBe(closed.balance);
    expect(guarded.paused).toBe(Date.UTC(2026, 0, 2));
    expect(validateBook(guarded.book)).toEqual(guarded.book);
    expect(enforce({ ...guarded, lossLimit: 0 }, pending.time).paused).toBe(guarded.paused);
    const row = closed.history[0];
    expect(journal([30, -50, 100].map((net) => ({ ...row, net })))).toMatchObject({
      drawdown: 50,
      total: 80,
    });
  });
});
it('accepts ordered local OHLC and rejects crossed, future or duplicated candles', () => {
  const a = 'time,open,high,low,close\n1704067200000,40,42,39,41\n';
  const b = '1704067260000,41,43,40,42';
  expect(parseHistory(a + b)[1].price).toBe(42);
  for (const row of [
    b.replace('43', '40'),
    b.replace('726', '720'),
    b.replace('170', '970'),
    b.replace('41', '=40+1'),
  ])
    expect(() => parseHistory(a + row)).toThrow();
});
