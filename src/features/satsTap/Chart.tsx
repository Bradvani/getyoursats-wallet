import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ChartPointer } from 'react';
import './chart.css';
import { studies, type Study } from './studies';

type Sample = { time: number; price: number; volume?: number; open?: number; high?: number; low?: number };
type Bar = Study & {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  mean?: number;
};
type Props = {
  onLimit?: (price: number) => void;
  samples: Sample[];
  levels: { price: number; label: string }[];
};
const price = (n: number) => Number.isFinite(n) && n > 0;
const format = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

// Accept chronological observations or complete lower-interval bars. Never
// interpolate missing intervals or infer traded volume from observation count.
function aggregate(samples: Sample[], interval: number) {
  const bars: Bar[] = [];
  for (const s of samples) {
    if (!price(s.price) || !Number.isSafeInteger(s.time) || s.time < 0 || s.time > 8640000000000000) continue;
    const time = Math.floor(s.time / interval) * interval;
    const last = bars[bars.length - 1];
    const open = price(s.open ?? 0) ? s.open! : s.price;
    const high = Math.max(open, s.price, price(s.high ?? 0) ? s.high! : s.price);
    const low = Math.min(open, s.price, price(s.low ?? 0) ? s.low! : s.price);
    const volume =
      s.volume !== undefined && Number.isFinite(s.volume) && s.volume >= 0 ? s.volume : undefined;
    if (!last || time > last.time) bars.push({ time, open, high, low, close: s.price, volume });
    else if (last.time === time) {
      last.high = Math.max(last.high, high);
      last.low = Math.min(last.low, low);
      last.close = s.price;
      last.volume = volume === undefined || last.volume === undefined ? undefined : volume + last.volume;
    }
  }
  for (let i = 8; i < bars.length; i++) {
    if (bars[i].time - bars[i - 8].time === interval * 8) {
      bars[i].mean = bars.slice(i - 8, i + 1).reduce((sum, b) => sum + b.close, 0) / 9;
    }
  }
  const values = studies(bars, interval);
  return bars.map((b, i) => ({ ...b, ...values[i] }));
}

export default function Chart({ samples, levels, onLimit }: Props) {
  const [minutes, setMinutes] = useState(1);
  const [offset, setOffset] = useState(0);
  const [overlay, setOverlay] = useState('EMA 12');
  const [osc, setOsc] = useState('Off');
  const [pick, setPick] = useState(false);
  const [selected, setSelected] = useState<number>();
  const tap = useRef<{ x: number; y: number } | null>(null);
  const average = overlay === 'MA 9';
  const lines: (keyof Study)[] =
    overlay === 'EMA 12' ? ['ema'] : overlay === 'Bands 20' ? ['upper', 'middle', 'lower'] : [];
  const [full, setFull] = useState(false);
  const [size, setSize] = useState({ width: 340, height: 220 });
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const pointers = useRef(new Map<number, [number, number]>());
  const pinch = useRef({ distance: 0, zoom: 1 });
  useEffect(() => {
    const dialog = modal.current;
    if (full && dialog) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.open = true;
    }
    const el = frame.current;
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(([item]) => {
            if (item?.contentRect.width)
              setSize({ width: item.contentRect.width, height: item.contentRect.height });
          });
    if (el) observer?.observe(el);
    const tracked = pointers.current;
    return () => {
      observer?.disconnect();
      tracked.clear();
      dialog?.close?.();
    };
  }, [full]);

  const interval = minutes * 60000;
  const bars = useMemo(() => aggregate(samples, interval), [samples, interval]);
  const { width, height } = size;
  const plot = Math.max(width - 84, 60);
  const slots = Math.max(6, Math.floor(plot / (8 * zoom)));
  const stride = plot / slots;
  const lastIndex = Math.max(0, bars.length - 1 - offset);
  const latest = bars[lastIndex];
  const end = latest?.time ?? 0;
  const visible = bars
    .slice(Math.max(0, lastIndex + 1 - slots), lastIndex + 1)
    .filter((b) => end - b.time < slots * interval);
  const focus = visible.find((b) => b.time === cursor) ?? latest;
  const min = latest
    ? Math.min(
        ...visible.map((b) =>
          Math.min(b.low, ...lines.map((k) => b[k] ?? b.low), average ? (b.mean ?? b.low) : b.low),
        ),
      )
    : 0;
  const max = latest
    ? Math.max(
        ...visible.map((b) =>
          Math.max(b.high, ...lines.map((k) => b[k] ?? b.high), average ? (b.mean ?? b.high) : b.high),
        ),
      )
    : 1;
  const pad = Math.max((max - min) * 0.12, max * 0.00025, 0.01);
  const bottom = Math.max(0, min - pad);
  const top = max + pad;
  const volumeMax = Math.max(0, ...visible.map((b) => b.volume ?? 0));
  const floor = height - (volumeMax ? 58 : 27);
  const x = (t: number) => plot - (0.5 + (end - t) / interval) * stride;
  const y = (n: number) => 10 + ((top - n) / (top - bottom)) * (floor - 10);
  const changeZoom = (n: number) => {
    setCursor(null);
    setZoom(clamp(n, 0.45, 4));
  };
  function inspect(e: ChartPointer<SVGSVGElement>) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (!pinch.current.distance) pinch.current = { distance, zoom };
      else changeZoom((pinch.current.zoom * distance) / pinch.current.distance);
    } else if (visible.length) {
      const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
      setCursor(
        visible.reduce((best, b) => (Math.abs(x(b.time) - px) < Math.abs(x(best.time) - px) ? b : best)).time,
      );
    }
  }
  function release(e: ChartPointer<SVGSVGElement>) {
    pointers.current.delete(e.pointerId);
    pinch.current.distance = 0;
  }
  const oscillator: (keyof Study)[] = osc === 'RSI 14' ? ['rsi'] : osc === 'MACD' ? ['macd', 'signal'] : [];
  const values = visible.flatMap((b) => oscillator.flatMap((k) => (b[k] === undefined ? [] : [b[k]!])));
  const low = osc === 'RSI 14' ? 0 : Math.min(0, ...values);
  const high = osc === 'RSI 14' ? 100 : Math.max(0, ...values);
  const oy = (v: number) => 55 - (50 * (v - low)) / (high - low || 1);
  function path(k: keyof Study, scale: (n: number) => number) {
    return visible
      .map((b, i) =>
        b[k] === undefined
          ? ''
          : (i && visible[i - 1][k] !== undefined && b.time - visible[i - 1].time === interval ? 'L' : 'M') +
            x(b.time) +
            ' ' +
            scale(b[k]!),
      )
      .join(' ');
  }
  function finish(e: ChartPointer<SVGSVGElement>) {
    if (
      pick &&
      tap.current &&
      pointers.current.size === 1 &&
      Math.hypot(tap.current.x - e.clientX, tap.current.y - e.clientY) < 8
    ) {
      const rect = e.currentTarget.getBoundingClientRect(),
        py = e.clientY - rect.top,
        px = e.clientX - rect.left;
      if (px >= 0 && px <= plot && py >= 10 && py <= floor)
        setSelected(Math.round((top - ((py - 10) * (top - bottom)) / (floor - 10)) * 100) / 100);
    }
    tap.current = null;
    release(e);
  }
  const body = (
    <>
      <div className="stc-tools">
        {[1, 5, 15, 60].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={minutes === n}
            onClick={() => {
              setMinutes(n);
              setOffset(0);
              setCursor(null);
            }}
          >
            {n === 60 ? '1h' : n + 'm'}
          </button>
        ))}
        <button type="button" aria-label="Zoom out" onClick={() => changeZoom(zoom / 1.4)}>
          −
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => changeZoom(zoom * 1.4)}>
          +
        </button>
        <button
          type="button"
          aria-label={full ? 'Exit fullscreen' : 'Fullscreen chart'}
          onClick={() => setFull(!full)}
        >
          {full ? '×' : '⛶'}
        </button>
      </div>
      <div className="stc-actions">
        <select aria-label="Price overlay" value={overlay} onChange={(e) => setOverlay(e.target.value)}>
          {['Off', 'MA 9', 'EMA 12', 'Bands 20'].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select aria-label="Oscillator" value={osc} onChange={(e) => setOsc(e.target.value)}>
          {['Off', 'RSI 14', 'MACD'].map((n) => (
            <option key={n} value={n}>
              {n === 'Off' ? 'Study' : n}
            </option>
          ))}
        </select>
        {onLimit && latest && (
          <button
            type="button"
            aria-pressed={pick}
            onClick={() => {
              setPick(!pick);
              setSelected(undefined);
            }}
          >
            {pick ? 'Cancel' : 'Tap limit'}
          </button>
        )}
      </div>
      {bars.length > slots && (
        <div className="stc-readout">
          <button
            type="button"
            disabled={!lastIndex}
            onClick={() => {
              setCursor(null);
              setOffset(Math.min(bars.length - 1, offset + Math.max(1, visible.length - 1)));
            }}
          >
            Earlier
          </button>
          <button
            type="button"
            disabled={!offset}
            onClick={() => {
              setCursor(null);
              setOffset(Math.max(0, offset - slots + 1));
            }}
          >
            Later
          </button>
          {offset > 0 && (
            <button
              type="button"
              onClick={() => {
                setCursor(null);
                setOffset(0);
              }}
            >
              Most recent
            </button>
          )}
        </div>
      )}
      {pick && onLimit && (
        <div className="stc-readout" role="status">
          {selected ? (
            <button
              type="button"
              onClick={() => {
                onLimit(selected);
                setPick(false);
                setSelected(undefined);
                setFull(false);
              }}
            >
              Use ${format.format(selected)} in ticket
            </button>
          ) : (
            'Tap a price or use the arrows and Enter to select a close.'
          )}
        </div>
      )}
      <div className="stc-readout">
        {focus ? (
          <>
            <span>
              {new Date(focus.time).toISOString().slice(5, 10)} {stamp(focus.time)} UTC
            </span>
            {(
              [
                ['O', focus.open],
                ['H', focus.high],
                ['L', focus.low],
                ['C', focus.close],
              ] as const
            ).map(([k, v]) => (
              <span key={k}>
                {k} <b>{format.format(v)}</b>
              </span>
            ))}
            {lines.map((k) => (
              <span key={k}>
                {k} {focus[k] === undefined ? '…' : format.format(focus[k]!)}
              </span>
            ))}
            {average && focus.mean !== undefined && <span>MA {format.format(focus.mean)}</span>}
            {focus.volume !== undefined && (
              <span>
                {new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(focus.volume)} BTC
              </span>
            )}
          </>
        ) : (
          'Waiting for BTC/USD samples'
        )}
      </div>
      <div ref={frame} className="stc-frame">
        {latest && (
          // eslint-disable-next-line no-restricted-syntax -- Interactive price plot, not an icon.
          <svg
            width="100%"
            height="100%"
            tabIndex={0}
            role="img"
            aria-label={
              'BTC/USD · ' +
              minutes +
              ' minute chart. Use arrow keys to inspect bars. Last visible close ' +
              format.format(latest.close)
            }
            onKeyDown={(e) => {
              if (pick && e.key === 'Enter') {
                setSelected(focus.close);
                return;
              }
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                setCursor(
                  visible[
                    clamp(visible.indexOf(focus) + (e.key === 'ArrowLeft' ? -1 : 1), 0, visible.length - 1)
                  ].time,
                );
              } else if (e.key === 'End') setCursor(null);
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
              tap.current = pointers.current.size === 1 ? { x: e.clientX, y: e.clientY } : null;
              inspect(e);
            }}
            onPointerMove={inspect}
            onPointerUp={finish}
            onPointerCancel={release}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setCursor(null);
            }}
            onBlur={() => setCursor(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((f) => {
              const value = bottom + f * (top - bottom);
              return (
                <g key={f}>
                  <path d={'M0 ' + y(value) + 'H' + plot} stroke="var(--line,#35383c)" />
                  {Math.abs(y(value) - y(focus.close)) > 17 && (
                    <text x={width - 4} y={y(value) + 4} textAnchor="end">
                      {format.format(value)}
                    </text>
                  )}
                </g>
              );
            })}
            {Array.from({ length: Math.ceil(plot / 80) }, (_, i) => {
              const t = end - interval * Math.round((i * 80) / stride);
              return t >= 0 && x(t) > 20 ? (
                <text key={i} x={x(t)} y={height - 6} textAnchor="middle">
                  {stamp(t)}
                </text>
              ) : null;
            })}
            {visible.map((b, i) => {
              const color =
                b.close === b.open
                  ? 'var(--muted,#afb6c3)'
                  : b.close > b.open
                    ? 'var(--up,#3fc89c)'
                    : 'var(--down,#fa7778)';
              const w = Math.min(20, stride * 0.7);
              const prev = visible[i - 1];
              return (
                <g key={b.time} fill={color}>
                  <line x1={x(b.time)} x2={x(b.time)} y1={y(b.high)} y2={y(b.low)} stroke={color} />
                  <rect
                    x={x(b.time) - w / 2}
                    width={w}
                    y={y(Math.max(b.open, b.close))}
                    height={Math.max(2, Math.abs(y(b.open) - y(b.close)))}
                  />
                  {volumeMax > 0 && b.volume !== undefined && (
                    <rect
                      opacity=".5"
                      width={w}
                      x={x(b.time) - w / 2}
                      y={height - 23 - (30 * b.volume) / volumeMax}
                      height={(30 * b.volume) / volumeMax}
                    />
                  )}
                  {average && b.mean && prev?.mean && (
                    <line
                      x1={x(prev.time)}
                      y1={y(prev.mean)}
                      x2={x(b.time)}
                      y2={y(b.mean)}
                      stroke="var(--accent,#ff972b)"
                      strokeWidth="1.6"
                    />
                  )}
                </g>
              );
            })}
            {lines.map((k, i) => (
              <path
                key={k}
                d={path(k, y)}
                fill="none"
                stroke={i === 1 ? 'var(--muted)' : 'var(--accent)'}
                strokeWidth="1.5"
              />
            ))}
            {pick && selected && onLimit && (
              <line
                x1={0}
                x2={plot}
                y1={y(selected)}
                y2={y(selected)}
                stroke="var(--accent)"
                strokeWidth="2"
              />
            )}
            {levels
              .filter((l) => l.price >= bottom && l.price <= top)
              .map((l, i) => (
                <line
                  key={i}
                  x1={0}
                  x2={plot}
                  y1={y(l.price)}
                  y2={y(l.price)}
                  stroke="var(--accent,#ff972b)"
                  strokeDasharray="5 5"
                >
                  <title>
                    {l.label} {l.price}
                  </title>
                </line>
              ))}
            {cursor !== null && (
              <line
                x1={x(focus.time)}
                x2={x(focus.time)}
                y1={0}
                y2={height - 20}
                stroke="currentColor"
                strokeDasharray="3 3"
              />
            )}
            <line
              x1={0}
              x2={plot}
              y1={y(focus.close)}
              y2={y(focus.close)}
              stroke="currentColor"
              strokeDasharray="2 4"
            />
            <rect x={plot} width={84} y={y(focus.close) - 10} height={20} rx={4} fill="var(--ink,#fafafa)" />
            <text
              x={width - 4}
              y={y(focus.close) + 4}
              textAnchor="end"
              style={{ fill: 'var(--panel,#17181b)' }}
            >
              {format.format(focus.close)}
            </text>
          </svg>
        )}
      </div>
      <div className="stc-readout">
        {oscillator.length > 0 && focus && (
          <>
            <span>
              {osc === 'MACD' ? 'MACD 12/26/9' : 'RSI 14'} ·{' '}
              {oscillator.map((k) => focus[k]?.toFixed(2) ?? 'warming up').join(' / ')}
            </span>
            {/* eslint-disable-next-line no-restricted-syntax -- Indicator time series. */}
            <svg width="100%" height="60" aria-label={osc}>
              {(osc === 'RSI 14' ? [30, 70] : [0]).map((n) => (
                <line
                  key={n}
                  x1="0"
                  x2={plot}
                  y1={oy(n)}
                  y2={oy(n)}
                  stroke="var(--line)"
                  strokeDasharray="4 3"
                />
              ))}
              {oscillator.map((k, i) => (
                <path
                  key={k}
                  d={path(k, oy)}
                  fill="none"
                  stroke={i ? 'var(--up)' : 'var(--accent)'}
                  strokeWidth="1.5"
                />
              ))}
            </svg>
          </>
        )}
        {visible.length === 1 && <span>First bar · building history</span>}
        {latest && !volumeMax && <span>Sampled prices · no volume feed</span>}
        {levels
          .filter((l) => price(l.price))
          .map((l, i) => (
            <span key={i}>
              {l.price > top ? '↑' : l.price < bottom ? '↓' : '━'} {l.label} {format.format(l.price)}
            </span>
          ))}
        {cursor !== null && (
          <button type="button" onClick={() => setCursor(null)}>
            Latest
          </button>
        )}
      </div>
    </>
  );
  return full ? (
    <dialog
      ref={modal}
      aria-label="BTC/USD chart"
      className="stc"
      onCancel={(e) => {
        e.preventDefault();
        setFull(false);
      }}
    >
      {body}
    </dialog>
  ) : (
    <div className="stc">{body}</div>
  );
}
