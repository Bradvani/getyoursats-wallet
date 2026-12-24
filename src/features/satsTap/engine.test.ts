import { describe, expect, it } from 'vitest';
import {
  adjust,
  cancel,
  close,
  estimate,
  fundingInterval,
  initial,
  liquidation,
  pnl,
  submit,
  tick,
  validateBook,
  type Book,
  type Ticket,
} from './engine';

const t: Ticket = { id: 'one', margin: 10000, side: 'Long', leverage: 2 };
const open = (patch: Partial<Ticket> = {}) => submit(initial(), { ...t, ...patch }, 100000, 100);
const restore = (b: Book) => validateBook(JSON.parse(JSON.stringify(b)));

describe('Sats Tap paper ledger', () => {
  it('reserves entry fees once and settles the slipped inverse contract in sats', () => {
    const before = initial();
    const b = submit(before, t, 100000, 100);
    expect(before).toEqual(initial());
    expect(b.balance).toBe(89980);
    expect(b.positions[0]).toMatchObject({ entry: 100020, fees: 20, exposure: 20000 });
    expect(estimate(t, 100000)).toMatchObject({ entry: 100020, fees: 21 + 20, exposure: 20000 });
    const after = close(b, t.id, 100, 100000, 101);
    expect(after.history[0]).toMatchObject({ exit: 99980, net: -50, fees: 41 });
    expect(restore(after).balance).toBe(99950);
    expect(b.positions).toHaveLength(1);
    expect(b.history).toHaveLength(0);
  });
  it('rejects repeated submissions and closes, including after reload', () => {
    const b = restore(close(open(), t.id, 100, 110000, 200));
    expect(() => submit(b, t, 100000, 300)).toThrow(/already/);
    expect(() => close(b, t.id, 100, 100000, 301)).toThrow(/no longer/);
  });
  it('rejects unaffordable orders including fees', () => {
    expect(() => open({ margin: 100000 })).toThrow(/Insufficient/);
    expect(() => open({ margin: 100000, limit: 90000 })).toThrow(/Insufficient/);
  });
  it.each([
    { margin: 999 },
    { margin: 1000.5 },
    { leverage: 0 },
    { leverage: 1.5 },
    { leverage: 101 },
    { stop: 110000 },
    { target: 99000 },
    { trail: 0 },
    { limit: 90000.001 },
    { limit: Infinity },
    { id: '' },
  ])('rejects invalid ticket %o', (patch) => {
    expect(() => open(patch)).toThrow();
  });
  it('rejects bad quotes, non-integer time and temporal regression', () => {
    const b = open();
    for (const price of [NaN, 0, Infinity, -1]) expect(() => tick(b, price, 200)).toThrow();
    expect(() => tick(b, 99999, 99)).toThrow();
    expect(() => tick(b, 99999, 100.1)).toThrow();
  });
  it('reserves a limit, then releases exactly once when cancelled', () => {
    const b = restore(open({ limit: 99000 }));
    expect(b.orders.length).toBe(1);
    expect(b.balance).toEqual(89980);
    expect(b.positions).toEqual([]);
    const released = restore(cancel(b, t.id));
    expect(released.balance).toBe(100000);
    expect(() => cancel(released, t.id)).toThrow();
    expect(() => submit(released, t, 100000, 103)).toThrow();
  });
  it('fills a pending limit through a gap and applies the protective stop immediately', () => {
    const b = restore(tick(open({ limit: 99000, stop: 97000 }), 96000, 200));
    expect(b.orders).toEqual([]);
    expect(b.positions).toEqual([]);
    expect(b.history[0]).toMatchObject({ entry: 99000, label: 'Long · Stop loss' });
    expect(b.history[0].exit).toBeLessThan(96000);
  });
  it('never violates price protection on a marketable limit', () => {
    for (const limit of [100001, 100020, 100050]) {
      const b = open({ limit });
      expect(b.positions[0].entry).toBeLessThanOrEqual(limit);
      expect(estimate({ ...t, limit }, 100000).entry).toBe(b.positions[0].entry);
    }
  });
  it('accrues whole funding periods just once and in opposite directions', () => {
    const b = submit(open(), { ...t, id: 'two', side: 'Short' }, 100000, 100);
    const edge = 100 + fundingInterval;
    const before = tick(b, 100000, edge - 1);
    expect(before.positions.map((p) => p.funding)).toEqual([0, 0]);
    const at = restore(tick(before, 100000, edge));
    expect(at.positions.map((p) => p.funding)).toEqual([2, -2]);
    expect(tick(at, 100000, edge)).toEqual(at);
    expect(tick(at, 100000, edge + 2 * fundingInterval).positions.map((p) => p.funding)).toEqual([6, -6]);
  });
  it('starts funding on fill rather than order creation', () => {
    const b = open({ limit: 99000 });
    const at = tick(b, 99000, 100 + 2 * fundingInterval);
    expect(at.positions[0].funding).toBe(0);
  });
  it('preserves isolated exposure across deposits and rejects excessive margin removal', () => {
    const b = open({ leverage: 50 });
    const added = restore(adjust(b, t.id, 2000));
    expect(added.balance).toBe(b.balance - 2000);
    expect(added.positions[0].exposure).toBe(b.positions[0].exposure);
    expect(liquidation(added.positions[0])).toBeLessThan(liquidation(b.positions[0]));
    expect(adjust(added, t.id, -2000)).toEqual(b);
    expect(() => adjust(b, t.id, -5001)).toThrow();
    expect(() => adjust(b, t.id, 100000)).toThrow();
  });
  it('closes only requested notional and allocates costs across parts', () => {
    const b = tick(open(), 101000, 100 + fundingInterval);
    const half = restore(close(b, t.id, 50, 101000, b.time));
    expect(half.positions[0]).toMatchObject({ margin: 5000, exposure: 10000, fees: 10, funding: 1 });
    const after = restore(close(half, t.id, 100, 101000, b.time));
    expect(after.history).toHaveLength(2);
    expect(after.balance).toBe(100000 + after.history.reduce((sum, r) => sum + r.net, 0));
    for (const n of [0, 2.5, 101]) expect(() => close(b, t.id, n, 101000, b.time)).toThrow();
  });
  it('liquidates at the displayed threshold before a manual close can execute', () => {
    for (const side of ['Long', 'Short'] as const) {
      const b = open({ side, leverage: 100 });
      const price = liquidation(b.positions[0]);
      expect(tick(b, price + (side === 'Long' ? 0.01 : -0.01), 101).positions).toHaveLength(1);
      const after = restore(close(b, t.id, 50, price, 101));
      expect(after.history).toHaveLength(1);
      expect(after.history[0].label).toContain('Liquidation');
      expect(after.positions).toHaveLength(0);
    }
    expect(liquidation(open({ side: 'Short', leverage: 1 }).positions[0])).toBe(0);
  });
  it('caps losses after a gap and leaves unrelated margin intact', () => {
    const b = submit(open({ leverage: 100 }), { ...t, id: 'two', side: 'Short' }, 100000, 101);
    const after = restore(tick(b, 50000, 200));
    expect(after.history[0].net).toBe(-11000);
    expect(after.balance).toBe(b.balance);
    expect(after.positions[0].id).toBe('two');
    expect(pnl(after.positions[0], 50000)).toBeGreaterThan(0);
  });
  it('trails favorable marks and supports targets', () => {
    const b = restore(tick(open({ trail: 150 }), 101000, 102));
    expect(tick(b, 100850, 103).history[0].label).toContain('Trailing');
    expect(tick(open({ side: 'Short', target: 98000 }), 97000, 103).history[0].label).toContain(
      'Take profit',
    );
  });
  it('rejects corrupted snapshots without mutating original data', () => {
    const b = open();
    for (const bad of [
      null,
      {},
      { ...b, balance: 100000 },
      { ...b, version: 2 },
      { ...b, used: [] },
      { ...b, positions: [{ ...b.positions[0], entry: -1 }] },
      { ...b, history: [{}] },
      { ...b, used: [t.id, t.id] },
      { ...b, positions: [...b.positions, ...b.positions] },
    ]) {
      expect(() => validateBook(bad)).toThrow();
    }
    expect(restore(b)).toEqual(b);
  });
});

describe('Deterministic replay', () => {
  it('treats a duplicate snapshot as a no-op and rejects conflicting samples', () => {
    const b = open();
    expect(tick(b, 100000, 100)).toEqual(b);
    expect(() => tick(b, 99999, 100)).toThrow(/Conflicting/);
  });
  it('resumes partial fills without changing effective leverage or losing sats to ledger drift', () => {
    let b = open({ margin: 12345, leverage: 29 });
    for (let i = 1; i <= 12; i++) {
      b = restore(close(b, t.id, 17, 100000 + i, i * fundingInterval + 100));
      expect(b.positions[0].margin * 100).toBeGreaterThanOrEqual(b.positions[0].exposure);
    }
    const after = restore(close(b, t.id, 100, 100000, 13 * fundingInterval + 100));
    expect(after.history.reduce((total, r) => total + r.exposure, 0)).toBe(12345 * 29);
    expect(after.history.reduce((total, r) => total + r.margin, 0)).toBe(12345);
  });
  it('keeps each leverage in bounds across a severe adverse tick', () => {
    for (const side of ['Long', 'Short'] as const) {
      for (let leverage = 1; leverage <= 100; leverage++) {
        const b = open({ leverage, side });
        const next = restore(tick(b, side === 'Long' ? 1000 : 1000000, 200));
        expect(next.balance).toBeGreaterThanOrEqual(b.balance);
      }
    }
  });
});
