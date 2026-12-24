// Illustrative inverse BTC/USD contract. All balances are virtual integer sats.
export type Position = {entry: number; margin: number; leverage: number; side: 'Long' | 'Short'};
export function fresh(price: number, fetchedAt: number, now = Date.now()) {
  return Number.isFinite(price) && price > 0 && Number.isSafeInteger(fetchedAt)
    && now >= fetchedAt && now - fetchedAt < 120000;
}

export function preview(position: Position, mark: number) {
  const {entry, margin, leverage, side} = position;
  if (![entry, mark].every(p => Number.isFinite(p) && p > 0)
    || !Number.isSafeInteger(margin) || margin < 1000 || margin > 100000
    || ![1,2,5,10,25,50,100].includes(leverage)) return null;
  const exposure = margin * leverage;
  const ratio = entry / mark;
  const gross = Math.round((side === 'Long' ? 1 : -1) * exposure * (1 - ratio));
  const fees = Math.ceil(exposure / 1000) + Math.ceil(exposure * ratio / 1000);
  if (!Number.isSafeInteger(gross) || !Number.isSafeInteger(fees)) return null;
  const net = Math.max(-margin, gross - fees);
  return {exposure, fees, net, exhausted: net === -margin};
}
