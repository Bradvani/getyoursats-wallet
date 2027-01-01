// Local paper account only. Prices cross the public boundary in dollars, then
// settle in integer cents and sats. No wallet or venue dependency.
export type Side = 'Long' | 'Short';
export type Ticket = {
  id: string;
  side: Side;
  margin: number;
  leverage: number;
  limit?: number;
  stop?: number;
  target?: number;
  trail?: number;
};
export type Position = Ticket & {
  entry: number;
  opened: number;
  fees: number;
  funding: number;
  exposure: number;
  best: number;
};
type Receipt = {
  time: number;
  label: string;
  net: number;
  id: string;
  entry: number;
  exit: number;
  margin: number;
  exposure: number;
  fees: number;
  funding: number;
};
export type Book = {
  version: 1;
  balance: number;
  positions: Position[];
  orders: Ticket[];
  history: Receipt[];
  time: number;
  used: string[];
  mark: number;
};
export const fundingInterval = 8 * 3600000;
const start = 100000;
const maxSats = 1_000_000_000_000;
const maxPrice = 100000000;
const maxTickets = 2000;
export function initial(): Book {
  return { version: 1, balance: start, positions: [], orders: [], history: [], time: 0, used: [], mark: 0 };
}
function check(value: unknown, message = 'Invalid practice account'): asserts value {
  if (!value) throw new Error(message);
}
function integer(n: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}
function checked(n: number) {
  check(integer(n, -Number.MAX_SAFE_INTEGER), 'Amount outside simulation range');
  return n;
}
function cents(price: number) {
  check(Number.isFinite(price) && price >= 1 && price <= maxPrice, 'Price outside simulation range');
  return Math.round(price * 100);
}
function direction(t: Ticket) {
  return t.side === 'Long' ? 1 : -1;
}
// Floor signed P&L. Round charges and adverse slippage against the trader.
function floorRatio(top: bigint, bottom: bigint) {
  return checked(Number(top < 0n ? (top - bottom + 1n) / bottom : top / bottom));
}
function ceilRatio(top: bigint, bottom: bigint) {
  return -floorRatio(-top, bottom);
}
function share(amount: number, percent: number) {
  return floorRatio(BigInt(amount) * BigInt(percent), 100n);
}
function priceAfterSlip(price: number, sign: number) {
  const c = cents(price);
  const slipped = c + sign * Math.ceil(c / 5000);
  return Math.max(100, Math.min(maxPrice * 100, slipped)) / 100;
}
function entryFee(t: Ticket) {
  return Math.ceil((t.margin * t.leverage) / 1000);
}
function reserved(t: Ticket) {
  return t.margin + entryFee(t);
}
function validId(id: string) {
  return typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,100}$/.test(id);
}
function ticket(t: Ticket, open = false) {
  check(t && validId(t.id) && (t.side === 'Long' || t.side === 'Short'), 'Invalid ticket');
  check(integer(t.margin, open ? 1 : 1000, maxSats), 'Use at least 1,000 whole sats');
  check(integer(t.leverage, 1, 100), 'Choose whole leverage from 1× to 100×');
  for (const x of [t.limit, t.stop, t.target, t.trail]) {
    if (x !== undefined)
      check(
        Number.isFinite(x) && x >= 0.01 && x <= maxPrice && Math.round(x * 100) / 100 === x,
        'Use positive prices with up to two decimals',
      );
  }
  for (const x of [t.limit, t.stop, t.target]) if (x !== undefined) cents(x);
}
function bracket(t: Ticket, entry: number) {
  check(t.stop === undefined || direction(t) * (entry - t.stop) > 0, 'Stop must be on the loss side');
  check(t.target === undefined || direction(t) * (t.target - entry) > 0, 'Target must be on the profit side');
  check(t.trail === undefined || t.trail < entry, 'Trailing distance must be below entry');
}
function opened(t: Ticket, price: number, time: number): Position {
  const entry = t.limit ?? priceAfterSlip(price, direction(t));
  bracket(t, entry);
  return {
    ...t,
    entry,
    best: entry,
    opened: time,
    fees: entryFee(t),
    exposure: t.margin * t.leverage,
    funding: 0,
  };
}
// Maintenance is 50 bps of current inverse notional plus 10 bps exit
// reserve. A fully collateralised short may have no finite threshold.
export function liquidation(p: Position) {
  const d = BigInt(direction(p));
  const n = BigInt(p.exposure);
  const denominator = BigInt(p.margin) - BigInt(p.funding) + d * n;
  if (d * denominator <= 0n) return d > 0n ? maxPrice : 0;
  const numerator = (d * 10000n + 60n) * n * BigInt(cents(p.entry));
  if (d === 1n && numerator >= denominator * 10000n * BigInt(maxPrice * 100)) return maxPrice;
  if (d === -1n && -numerator > -denominator * 10000n * BigInt(maxPrice * 100)) return 0;
  return (
    (d > 0n ? floorRatio(numerator, denominator * 10000n) : ceilRatio(-numerator, -denominator * 10000n)) /
    100
  );
}
function settlement(p: Position, price: number) {
  const exit = priceAfterSlip(price, -direction(p));
  const x = BigInt(cents(exit));
  const e = BigInt(cents(p.entry));
  const n = BigInt(p.exposure);
  const gross = floorRatio(BigInt(direction(p)) * n * (x - e), x);
  const fees = p.fees + ceilRatio(n * e, 1000n * x);
  const net = Math.max(-p.margin - p.fees, checked(gross - fees - p.funding));
  return { exit, fees, net };
}
export function pnl(p: Position, price: number) {
  return settlement(p, price).net;
}
function previewFill(t: Ticket, mark: number, time: number) {
  const p = opened(t, mark, time);
  if (t.limit !== undefined && crossed(t, mark)) {
    const market = priceAfterSlip(mark, direction(t));
    if (direction(t) * (market - p.entry) < 0) p.entry = p.best = market;
    bracket(t, p.entry);
  }
  return p;
}
export function estimate(t: Ticket, price: number) {
  ticket(t);
  const mark = cents(price) / 100;
  const p = previewFill(t, mark, 0);
  const fees = settlement(p, t.limit !== undefined && !crossed(t, mark) ? t.limit : mark).fees;
  return { entry: p.entry, fees, liquidation: liquidation(p), exposure: p.exposure };
}
function settle(b: Book, p: Position, price: number, reason: string) {
  const result = settlement(p, price);
  b.balance = checked(b.balance + p.margin + p.fees + result.net);
  b.history.unshift({
    ...result,
    time: b.time,
    label: p.side + ' · ' + reason,
    id: p.id,
    entry: p.entry,
    margin: p.margin,
    exposure: p.exposure,
    funding: p.funding,
  });
}
function trigger(p: Position, price: number) {
  const d = direction(p);
  const threshold = liquidation(p);
  if (threshold && d * (price - threshold) <= 0) return 'Liquidation';
  if (p.stop !== undefined && d * (price - p.stop) <= 0) return 'Stop loss';
  if (p.trail !== undefined && d * (cents(p.best) - cents(price)) >= Math.round(p.trail * 100))
    return 'Trailing stop';
  if (p.target !== undefined && d * (price - p.target) >= 0) return 'Take profit';
  return '';
}
function crossed(t: Ticket, price: number) {
  return t.limit !== undefined && direction(t) * (price - t.limit) <= 0;
}
// Replay trusted samples chronologically. A limit fills at its specified
// price, even through gaps. Stops and liquidations settle at the next mark.
export function tick(book: Book, price: number, time: number): Book {
  check(integer(time, book.time), 'Out-of-order price');
  const mark = cents(price) / 100;
  check(!book.mark || time !== book.time || mark === book.mark, 'Conflicting prices for the same time');
  const b: Book = { ...book, time, mark, orders: [], positions: [], history: [...book.history] };
  const active = [...book.positions];
  for (const t of book.orders) {
    if (crossed(t, mark)) active.push(opened(t, mark, time));
    else b.orders.push(t);
  }
  for (const old of active) {
    const periods =
      Math.floor((time - old.opened) / fundingInterval) -
      Math.floor((Math.max(book.time, old.opened) - old.opened) / fundingInterval);
    const funding = checked(old.funding + direction(old) * periods * Math.ceil(old.exposure / 10000));
    const best = direction(old) * (mark - old.best) > 0 ? mark : old.best;
    const p = { ...old, best, funding };
    const reason = trigger(p, mark);
    if (reason) settle(b, p, mark, reason);
    else b.positions.push(p);
  }
  return b;
}
export function submit(book: Book, t: Ticket, price: number, time: number): Book {
  ticket(t);
  check(!book.used.includes(t.id), 'Order already submitted');
  check(book.used.length < maxTickets, 'Practice session full. Reset to continue.');
  const b = tick(book, price, time);
  check(b.orders.length + b.positions.length < 20, 'Maximum 20 open tickets');
  check(reserved(t) <= b.balance, 'Insufficient free sats including entry fee');
  const p = previewFill(t, b.mark, time);
  b.used = [...book.used, t.id];
  b.balance -= reserved(t);
  if (t.limit !== undefined && !crossed(t, b.mark)) b.orders.push({ ...t });
  else {
    check(!trigger(p, b.mark), 'Exit already triggered at this price');
    b.positions.push(p);
  }
  return b;
}
export function cancel(book: Book, id: string): Book {
  const t = book.orders.find((o) => o.id === id);
  check(t, 'Order no longer pending');
  return {
    ...book,
    balance: checked(book.balance + reserved(t)),
    orders: book.orders.filter((o) => o.id !== id),
  };
}
export function adjust(book: Book, id: string, delta: number): Book {
  const p = book.positions.find((o) => o.id === id);
  check(p, 'Position no longer open');
  check(integer(delta, -p.margin, book.balance) && delta !== 0, 'Invalid margin adjustment');
  const next = { ...p, margin: p.margin + delta };
  check(
    next.margin <= maxSats &&
      next.margin * 100 >= next.exposure &&
      !trigger(next, book.mark) &&
      next.margin + next.fees + pnl(next, book.mark) > 0,
    'Insufficient margin',
  );
  return {
    ...book,
    balance: book.balance - delta,
    positions: book.positions.map((o) => (o.id === id ? next : o)),
  };
}
export function close(book: Book, id: string, percent: number, price: number, time: number): Book {
  check(integer(percent, 1, 100), 'Use a whole percentage from 1 to 100');
  check(
    book.positions.some((o) => o.id === id),
    'Position no longer open',
  );
  const b = tick(book, price, time);
  const p = b.positions.find((o) => o.id === id);
  if (!p) return b; // A protective exit won the race.
  const exposure = share(p.exposure, percent);
  const allocate = (amount: number) => floorRatio(BigInt(amount) * BigInt(exposure), BigInt(p.exposure));
  const part = {
    ...p,
    margin: allocate(p.margin),
    exposure,
    fees: allocate(p.fees),
    funding: allocate(p.funding),
  };
  check(part.margin && part.exposure, 'Portion too small');
  b.positions = b.positions.filter((o) => o.id !== id);
  if (percent < 100) {
    const rest = {
      ...p,
      margin: p.margin - part.margin,
      exposure: p.exposure - part.exposure,
      fees: p.fees - part.fees,
      funding: p.funding - part.funding,
    };
    check(!trigger(rest, b.mark), 'Remaining margin too low');
    b.positions.push(rest);
  }
  settle(b, part, b.mark, percent === 100 ? 'Closed' : 'Closed ' + percent + '%');
  return b;
}

export function validateBook(value: unknown): Book {
  const b = value as Book;
  check(b && b.version === 1 && integer(b.balance) && integer(b.time));
  check(Array.isArray(b.positions) && Array.isArray(b.orders) && b.positions.length + b.orders.length <= 20);
  check(
    Array.isArray(b.history) &&
      Array.isArray(b.used) &&
      b.used.length <= maxTickets &&
      b.used.every(validId) &&
      new Set(b.used).size === b.used.length,
  );
  const ids = new Set(b.used);
  const active = new Set<string>();
  if (b.used.length || b.mark !== 0) check(cents(b.mark) / 100 === b.mark);
  let ledger = BigInt(b.balance);
  for (const t of [...b.orders, ...b.positions]) {
    check(t && ids.has(t.id) && !active.has(t.id));
    active.add(t.id);
  }
  for (const t of b.orders) {
    ticket(t);
    check(t.limit !== undefined && !crossed(t, b.mark));
    bracket(t, t.limit);
    ledger += BigInt(reserved(t));
  }
  for (const p of b.positions) {
    ticket(p, true);
    check(
      integer(p.opened, 0, b.time) &&
        integer(p.fees, 0, maxSats) &&
        integer(p.exposure, 1, maxSats * 100) &&
        integer(p.funding, -maxSats * 100, maxSats * 100) &&
        p.funding * direction(p) >= 0,
    );
    check(p.exposure <= p.margin * 100 && direction(p) * (p.best - b.mark) >= 0);
    check(
      cents(p.entry) / 100 === p.entry &&
        cents(p.best) / 100 === p.best &&
        direction(p) * (p.best - p.entry) >= 0,
    );
    bracket(p, p.entry);
    check(!trigger(p, b.mark));
    ledger += BigInt(p.margin + p.fees);
  }
  let previous = b.time;
  for (const r of b.history) {
    check(
      r &&
        ids.has(r.id) &&
        integer(r.time, 0, previous) &&
        integer(r.net, -Number.MAX_SAFE_INTEGER) &&
        integer(r.margin, 1, maxSats) &&
        integer(r.fees) &&
        integer(r.exposure, 1, maxSats * 100) &&
        integer(r.funding, -maxSats * 100, maxSats * 100) &&
        typeof r.label === 'string' &&
        /^(Long|Short) · (Closed( [1-9][0-9]?%)?|Liquidation|Stop loss|Trailing stop|Take profit)$/.test(
          r.label,
        ),
    );
    cents(r.entry);
    cents(r.exit);
    previous = r.time;
    ledger -= BigInt(r.net);
  }
  check(ledger === BigInt(start), 'Practice balance mismatch');
  return b;
}
