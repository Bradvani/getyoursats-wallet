import { saveCard } from './card';
import { useEffect, useRef, useState } from 'react';
import Chart from './Chart';
import {
  adjust,
  cancel,
  close,
  estimate,
  fundingInterval,
  liquidation,
  pnl,
  submit,
  type Side,
  type Ticket,
} from './engine';
import { decimal, fresh, start, type Session, type Snapshot } from './practice';
import { usePractice } from './usePractice';
import { formatWithSpaces as fmt } from '../../utils/formatNumber';
import './practice.css';

const usd = (n: number) =>
  n ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n) : '—';
const sats = (n: number) => fmt(n) + ' sats';
const tone = (n: number) => (n > 0 ? 'st-gain' : n < 0 ? 'st-loss' : '');
const pct = (n: number) => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const date = (ms: number) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ms);
const tabs = ['Positions', 'Orders', 'History', 'Controls'] as const;
const fields = ['stop', 'target', 'trail'] as const;
const labels = { stop: 'Stop loss', target: 'Take profit', trail: 'Trailing distance' };
function download(text: string, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export default function Terminal({
  currency,
  onClose,
  fallback,
}: {
  currency: string;
  onClose: () => void;
  fallback?: Snapshot;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { session, commit, clock, error, setError, price, quote, offline, locked, refresh } = usePractice(
    currency,
    fallback,
  );
  const { book, samples, cap, paused } = session;
  const [side, setSide] = useState<Side>('Long');
  const [margin, setMargin] = useState('10000');
  const [leverage, setLeverage] = useState(2);
  const [limit, setLimit] = useState<string | null>(null);
  const [exits, setExits] = useState({ stop: '', target: '', trail: '' });
  const [tab, setTab] = useState<(typeof tabs)[number]>('Positions');
  const [review, setReview] = useState<{ ticket: Ticket; time: number } | null>(null);
  const [ack, setAck] = useState(false);
  const [reset, setReset] = useState(false);
  const [light, setLight] = useState(() => document.documentElement.dataset.gysTheme === 'orange');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(id);
  }, [notice]);
  const [delta, setDelta] = useState('1000');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const first = samples[0]?.price;
  const change = first && price ? 100 * (price / first - 1) : 0;
  const realized = book.history.reduce((n, h) => n + h.net, 0);
  const wins = book.history.filter((h) => h.net > 0).length;
  const levels = book.positions
    .flatMap((p) => [
      { label: 'Entry', price: p.entry },
      { label: 'Liq', price: liquidation(p) },
      { label: 'SL', price: p.stop ?? 0 },
      { label: 'TP', price: p.target ?? 0 },
    ])
    .concat(book.orders.map((o) => ({ label: 'Limit', price: o.limit ?? 0 })));
  function draft(): Ticket {
    if (!/^\d{1,12}$/.test(margin)) throw Error('Enter whole sats.');
    return {
      id: 'preview',
      side,
      margin: Number(margin),
      leverage,
      limit: limit === null ? undefined : decimal(limit),
      stop: exits.stop ? decimal(exits.stop) : undefined,
      target: exits.target ? decimal(exits.target) : undefined,
      trail: exits.trail ? decimal(exits.trail) : undefined,
    };
  }
  let reason = '',
    plan: ReturnType<typeof estimate> | undefined;
  try {
    if (locked || !price) throw Error(locked || 'Waiting for a fresh spot price.');
    if (paused > clock) throw Error('New orders paused until ' + date(paused));
    if (leverage > cap) throw Error('Above your leverage limit.');
    const d = draft();
    if (d.limit !== undefined && (side === 'Long' ? d.limit >= price : d.limit <= price))
      throw Error('Choose a resting limit below spot for longs or above spot for shorts.');
    submit(book, d, price, book.time);
    plan = estimate(d, price);
  } catch (e) {
    reason = (e as Error).message;
  }
  const expiring = review && review.time !== quote?.time;
  function act(change: (s: Session) => Session, message: string, needsPrice = true) {
    setNotice('');
    setError('');
    const ok = commit((s) => {
      if (needsPrice && (!price || !fresh(quote?.time ?? 0) || s !== session || document.hidden))
        throw Error('Price or account changed. Review again.');
      return change(s);
    });
    if (ok) setNotice(message);
    return ok;
  }
  function confirm() {
    if (!review || !plan || expiring || (leverage >= 25 && !ack)) return;
    if (
      act(
        (s) => ({ ...s, book: submit(s.book, review.ticket, price, s.book.time) }),
        limit === null ? 'Practice position opened.' : 'Limit order reserved.',
      )
    ) {
      setTab(limit === null ? 'Positions' : 'Orders');
      setReview(null);
      setAck(false);
    }
  }
  const fiat =
    quote?.fiat && price
      ? new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(
          (book.balance * quote.fiat) / 1e8,
        )
      : '';
  return (
    <dialog
      className="st-shell"
      data-light={light}
      ref={dialog}
      onCancel={onClose}
      aria-label="Sats Tap practice"
    >
      <div className="st-body">
        <header className="st-row st-head">
          <div className="st-inline">
            <strong>Sats Tap</strong>
            <span className="st-chip">Practice</span>
          </div>
          <div className="st-inline">
            <button onClick={() => setLight(!light)} aria-label="Switch theme">
              {light ? 'Dark' : 'Light'}
            </button>
            <button aria-label="Exit practice" onClick={onClose}>
              ✕
            </button>
          </div>
        </header>
        <div className="st-grid">
          <main className="st-market">
            <div className="st-row">
              <div>
                <b>BTC / USD</b> · Inverse perpetual
              </div>
              <button onClick={() => void refresh()}>↻ Refresh</button>
            </div>
            <div className="st-inline">
              <strong className="st-price">{usd(price)}</strong>
              {samples.length > 1 && !!price && (
                <span className={tone(change)}>
                  {pct(change)} since {date(samples[0].time)}
                </span>
              )}
            </div>
            <small>
              {price && quote
                ? 'Indicative spot · ' + new Date(quote.time).toLocaleTimeString()
                : 'Price unavailable'}{' '}
              {offline ? '· Feed interrupted' : ''}
            </small>
            <Chart samples={samples} levels={levels} />
            <small>Sampled spot only. Price gaps can miss triggers. Virtual sats cannot be withdrawn.</small>
          </main>
          <aside className="st-ticket">
            <div className="st-row">
              <b>Free practice balance</b>
              <strong>{sats(book.balance)}</strong>
            </div>
            <div className="st-row">
              <small>Isolated margin</small>
              <small>{fiat}</small>
            </div>
            <fieldset disabled={!!review} className="st-fields">
              <div className="st-split">
                {(['Long', 'Short'] as const).map((x) => (
                  <button key={x} aria-pressed={side === x} data-side={x} onClick={() => setSide(x)}>
                    {x}
                  </button>
                ))}
              </div>
              <div className="st-split">
                <button aria-pressed={limit === null} onClick={() => setLimit(null)}>
                  Market
                </button>
                <button aria-pressed={limit !== null} onClick={() => setLimit('')}>
                  Limit
                </button>
              </div>
              {limit !== null && (
                <label>
                  Limit · USD
                  <input inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
                </label>
              )}
              <label>
                Margin · sats
                <input value={margin} inputMode="numeric" onChange={(e) => setMargin(e.target.value)} />
              </label>
              <label>
                Leverage
                <select value={leverage} onChange={(e) => setLeverage(+e.target.value)}>
                  {[1, 2, 3, 5, 10, 20, 25, 50, 75, 100].map((x) => (
                    <option key={x} value={x}>
                      {x}×
                    </option>
                  ))}
                </select>
              </label>
              <details>
                <summary>Protective exits · USD</summary>
                {fields.map((k) => (
                  <label key={k}>
                    {labels[k]}
                    <input
                      placeholder="Optional"
                      inputMode="decimal"
                      value={exits[k]}
                      onChange={(e) => setExits({ ...exits, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </details>
            </fieldset>
            {review && (
              <h3>
                Review {side} · {leverage}× · {sats(+margin)}
              </h3>
            )}
            {plan && (
              <div className="st-summary">
                <div>
                  Exposure <b>{sats(plan.exposure)}</b>
                </div>
                <div>
                  Est. entry <b>{usd(plan.entry)}</b>
                </div>
                <div>
                  Est. liquidation <b>{usd(plan.liquidation)}</b>
                </div>
                <div>
                  Open + est. close fees <b>{sats(plan.fees)}</b>
                </div>
                {review &&
                  fields.map(
                    (k) =>
                      exits[k] && (
                        <div key={k}>
                          {labels[k]}
                          <b>{usd(+exits[k])}</b>
                        </div>
                      ),
                  )}
              </div>
            )}
            <small>
              0.10% per side · 0.02% market slippage · 0.01% funding every 8h from entry, longs pay shorts.
              All costs simulated.
            </small>
            <p role="status">{expiring ? 'Quote changed. Edit and review again.' : reason}</p>
            {review ? (
              <>
                {leverage >= 25 && (
                  <label className="st-ack">
                    <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />I
                    understand a small move can wipe out my margin.
                  </label>
                )}
                <div className="st-split">
                  <button onClick={() => setReview(null)}>Edit</button>
                  <button
                    className="st-primary"
                    disabled={!plan || !!expiring || (leverage >= 25 && !ack)}
                    onClick={confirm}
                  >
                    Confirm practice
                  </button>
                </div>
              </>
            ) : (
              <button
                className="st-primary"
                disabled={!plan}
                onClick={() => {
                  setAck(false);
                  setReview({ ticket: { ...draft(), id: crypto.randomUUID() }, time: quote!.time });
                }}
              >
                Review {side.toLowerCase()} order
              </button>
            )}
            <small>Live trading unavailable · No wallet access</small>
          </aside>
          <section className="st-ledger">
            <nav>
              {tabs.map((x, i) => (
                <button
                  key={x}
                  aria-pressed={tab === x}
                  onClick={() => {
                    setTab(x);
                    setReset(false);
                  }}
                >
                  {x}
                  {i < 2 ? ' ' + (i ? book.orders.length : book.positions.length) : ''}
                </button>
              ))}
            </nav>
            {tab === 'Positions' &&
              (!book.positions.length ? (
                <p>No open positions. Review a practice order to begin.</p>
              ) : (
                book.positions.map((p) => {
                  const net = price ? pnl(p, price) : 0;
                  const remaining = Math.ceil(
                    (fundingInterval - ((clock - p.opened) % fundingInterval)) / 60000,
                  );
                  return (
                    <article key={p.id}>
                      <div className="st-row">
                        <b>
                          {p.side} · {(p.exposure / p.margin).toFixed(2)}×
                        </b>
                        <b className={tone(net)}>
                          {price ? sats(net) + ' · ' + pct((100 * net) / p.margin) : 'Awaiting price'}
                        </b>
                      </div>
                      <p>
                        Entry {usd(p.entry)} · Liq {usd(liquidation(p))} · Margin {sats(p.margin)}
                      </p>
                      <p>
                        Entry fee {sats(p.fees)} · Funding cost {sats(p.funding)} · Next in {remaining}m
                      </p>
                      <div className="st-inline">
                        {[25, 50, 100].map((n) => (
                          <button
                            key={n}
                            disabled={!price}
                            onClick={() =>
                              act(
                                (s) => ({ ...s, book: close(s.book, p.id, n, price, s.book.time) }),
                                'Practice close recorded.',
                              )
                            }
                          >
                            Close {n}%
                          </button>
                        ))}
                      </div>
                      <details>
                        <summary>Adjust isolated margin</summary>
                        <label>
                          Amount · sats
                          <input
                            inputMode="numeric"
                            value={delta}
                            onChange={(e) => setDelta(e.target.value)}
                          />
                        </label>
                        <div className="st-split">
                          {[1, -1].map((d) => (
                            <button
                              key={d}
                              disabled={
                                !price ||
                                !/^\d{1,10}$/.test(delta) ||
                                (d < 0 && p.exposure > (p.margin - Number(delta)) * Math.min(24, cap))
                              }
                              onClick={() =>
                                act(
                                  (s) => ({ ...s, book: adjust(s.book, p.id, d * Number(delta)) }),
                                  'Margin adjusted.',
                                )
                              }
                            >
                              {d === 1 ? 'Add' : 'Remove'}
                            </button>
                          ))}
                        </div>
                      </details>
                    </article>
                  );
                })
              ))}
            {tab === 'Orders' &&
              (!book.orders.length ? (
                <p>No resting orders.</p>
              ) : (
                book.orders.map((o) => (
                  <div className="st-row" key={o.id}>
                    <span>
                      {o.side} {o.leverage}× · {sats(o.margin)} at {usd(o.limit!)}
                    </span>
                    <button
                      onClick={() =>
                        act((s) => ({ ...s, book: cancel(s.book, o.id) }), 'Reservation released.', false)
                      }
                    >
                      Cancel
                    </button>
                  </div>
                ))
              ))}
            {tab === 'History' && (
              <>
                <div className="st-row">
                  <b>Realised {sats(realized)}</b>
                  <span>
                    {wins} profitable / {book.history.length} exits
                  </span>
                </div>
                <button
                  disabled={!book.history.length}
                  onClick={() => download(JSON.stringify(book.history, null, 2), 'sats-tap-practice.json')}
                >
                  Export practice history
                </button>
                <button
                  disabled={!book.history.length}
                  onClick={() => saveCard(realized, book.history.length, wins)}
                >
                  Save practice card
                </button>
                {book.history.map((h, i) => (
                  <article key={i}>
                    <div className="st-row">
                      {h.label} · {date(h.time)}
                      <b className={tone(h.net)}>{sats(h.net)}</b>
                    </div>
                    <small>
                      {usd(h.entry)} → {usd(h.exit)} · Fees {sats(h.fees)} · Funding {sats(h.funding)}
                    </small>
                  </article>
                ))}
              </>
            )}
            {tab === 'Controls' && (
              <>
                <p>
                  Virtual account shared by this browser profile. Price sampling stops on exit. Orders resume
                  at the next available sample.
                </p>
                <label>
                  New order cap
                  <select
                    value={cap}
                    onChange={(e) => {
                      const n = +e.target.value;
                      setReview(null);
                      act(
                        (s) => ({
                          ...s,
                          cap: n,
                          book: s.book.orders
                            .filter((o) => o.leverage > n)
                            .reduce((b, o) => cancel(b, o.id), s.book),
                        }),
                        'Limit updated.',
                        false,
                      );
                    }}
                  >
                    {[2, 5, 10, 25, 50, 100].map((n) => (
                      <option key={n} value={n}>
                        {n}×
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  Lowering your cap cancels orders above it. Pausing cancels resting entries. Existing
                  positions can still close.
                </p>
                <div className="st-inline">
                  {[1, 24, 720].map((hours) => (
                    <button
                      key={hours}
                      disabled={paused > clock}
                      onClick={() => {
                        setReview(null);
                        act(
                          (s) => ({
                            ...s,
                            paused: Date.now() + hours * 3600000,
                            book: s.book.orders.reduce((b, o) => cancel(b, o.id), s.book),
                          }),
                          'New entries paused.',
                          false,
                        );
                      }}
                    >
                      Pause {hours === 720 ? '30d' : hours + 'h'}
                    </button>
                  ))}
                </div>
                <button
                  disabled={!!locked}
                  onClick={() => {
                    if (reset) {
                      setReview(null);
                      act(
                        (s) => ({ ...start(), paused: s.paused, cap: s.cap }),
                        'Practice account reset.',
                        false,
                      );
                      void refresh();
                    }
                    setReset(!reset);
                  }}
                >
                  {reset ? 'Confirm erase positions and history' : 'Reset practice account'}
                </button>
              </>
            )}
          </section>
        </div>
        {(error || notice) && (
          <button
            role="status"
            className="st-toast"
            onClick={() => {
              setNotice('');
              setError('');
            }}
          >
            {error || notice} ×
          </button>
        )}
      </div>
    </dialog>
  );
}
