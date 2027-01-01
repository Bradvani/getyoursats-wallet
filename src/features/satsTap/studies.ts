export type Study = {
  ema?: number;
  upper?: number;
  lower?: number;
  middle?: number;
  rsi?: number;
  macd?: number;
  signal?: number;
};
function exponential(length: number) {
  let count = 0,
    sum = 0,
    value = 0;
  return (n: number) => {
    count++;
    if (count <= length) {
      sum += n;
      if (count < length) return;
      value = sum / length;
    } else value += ((n - value) * 2) / (length + 1);
    return value;
  };
}
function series() {
  const fast = exponential(12),
    slow = exponential(26),
    signal = exponential(9);
  const window: number[] = [];
  let previous: number | undefined,
    up = 0,
    down = 0,
    count = 0;
  return (n: number) => {
    const result: Study = { ema: fast(n) };
    const long = slow(n);
    if (long !== undefined && result.ema !== undefined) {
      result.macd = result.ema - long;
      result.signal = signal(result.macd);
    }
    window.push(n);
    if (window.length > 20) window.shift();
    if (window.length === 20) {
      const avg = window.reduce((s, v) => s + v, 0) / 20;
      const spread = 2 * Math.sqrt(window.reduce((s, v) => s + (v - avg) ** 2, 0) / 20);
      result.middle = avg;
      result.lower = avg - spread;
      result.upper = avg + spread;
    }
    if (previous !== undefined) {
      const diff = n - previous;
      count++;
      up = up * (count <= 14 ? 1 : 13 / 14) + Math.max(diff, 0);
      down = down * (count <= 14 ? 1 : 13 / 14) + Math.max(-diff, 0);
      if (count >= 14) result.rsi = up + down === 0 ? 50 : (100 * up) / (up + down);
    }
    previous = n;
    return result;
  };
}
export function studies(bars: { time: number; close: number }[], interval: number) {
  let next = series();
  return bars.map((bar, i) => {
    if (i && bar.time - bars[i - 1].time !== interval) next = series();
    return next(bar.close);
  });
}

export function parseHistory(csv: string) {
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  if (head !== 'time,open,high,low,close' || lines.length < 2 || lines.length > 10000)
    throw Error('Invalid candle file');
  let last = 0;
  return lines.map((line) => {
    const fields = line.split(',');
    if (
      fields.length !== 5 ||
      !/^\d{13}$/.test(fields[0]) ||
      !fields.slice(1).every((v) => /^\d{1,9}(\.\d{1,8})?$/.test(v))
    )
      throw Error('Malformed candle');
    const [time, open, high, low, price] = fields.map(Number);
    if (
      time % 60000 ||
      time <= last ||
      time > Date.now() ||
      low <= 0 ||
      high > 1e8 ||
      low > Math.min(open, price) ||
      high < Math.max(open, price)
    )
      throw Error('Invalid candle');
    last = time;
    return { time, open, high, low, price };
  });
}
