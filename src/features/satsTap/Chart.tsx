import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ChartPointer } from 'react';
import './chart.css';

type Sample = { time: number; price: number; volume?: number; open?: number; high?: number; low?: number };
type Bar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  mean?: number;
};
type Props = { samples: Sample[]; levels: { price: number; label: string }[] };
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
  return bars;
}

export default function Chart({ samples, levels }: Props) {
  const [minutes, setMinutes] = useState(5);
  const [average, setAverage] = useState(true);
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
    if (full) dialog?.showModal();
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
      dialog?.close();
    };
  }, [full]);

  const interval = minutes * 60000;
  const bars = useMemo(() => aggregate(samples, interval), [samples, interval]);
  const { width, height } = size;
  const plot = Math.max(width - 84, 60);
  const slots = Math.max(6, Math.floor(plot / (8 * zoom)));
  const stride = plot / slots;
  const latest = bars[bars.length - 1];
  const end = latest?.time ?? 0;
  const visible = bars.slice(-slots).filter((b) => end - b.time < slots * interval);
  const focus = visible.find((b) => b.time === cursor) ?? latest;
  const min = latest
    ? Math.min(...visible.map((b) => Math.min(b.low, average ? (b.mean ?? b.low) : b.low)))
    : 0;
  const max = latest
    ? Math.max(...visible.map((b) => Math.max(b.high, average ? (b.mean ?? b.high) : b.high)))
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
              setCursor(null);
            }}
          >
            {n === 60 ? '1h' : n + 'm'}
          </button>
        ))}
        <button
          type="button"
          title="9-bar simple moving average"
          aria-pressed={average}
          onClick={() => setAverage(!average)}
        >
          MA 9
        </button>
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
              ' minute chart. Use arrow keys to inspect bars. Last close ' +
              format.format(latest.close)
            }
            onKeyDown={(e) => {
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
              inspect(e);
            }}
            onPointerMove={inspect}
            onPointerUp={release}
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
