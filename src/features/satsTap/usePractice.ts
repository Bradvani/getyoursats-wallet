import { useCallback, useEffect, useRef, useState } from 'react';
import { enforce, observe, exercisePoint, exerciseStart } from './journal';
import { fresh, key, read, sample, start, type Session, type Snapshot } from './practice';

export function usePractice(currency: string, fallback?: Snapshot, exercise = false) {
  const storageKey = exercise ? key + '.exercise' : key;
  const [session, setSession] = useState(start);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState('Loading local account…');
  const [clock, setClock] = useState(Date.now);
  const [offline, setOffline] = useState(false);
  const current = useRef(session);
  const owner = useRef(false);
  const last = useRef(fallback);
  useEffect(() => {
    last.current = fallback;
  }, [fallback]);
  const commit = useCallback(
    (action: (s: Session) => Session) => {
      if (!owner.current) return false;
      try {
        const changed = action(current.current);
        const next = enforce(changed, changed.book.time);
        if (next === current.current) return true;
        localStorage.setItem(storageKey, JSON.stringify(next));
        current.current = next;
        setSession(next);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save this change.');
        return false;
      }
    },
    [storageKey],
  );
  const refresh = useCallback(async () => {
    if (exercise || !owner.current || document.hidden) return;
    let quote;
    try {
      const r = await fetch('/api/market-rates', {
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(9500),
      });
      if (!r.ok) throw Error();
      const d = await r.json();
      if (d.source !== 'coinbase' || d.base !== 'BTC') throw Error();
      quote = sample(d, currency);
    } catch {
      try {
        if (!last.current) throw Error();
        quote = sample(last.current, currency);
      } catch {
        setOffline(true);
        return;
      }
    }
    if (!owner.current) return;
    setOffline(false);
    const q = quote;
    commit((s) => {
      if (q.time <= (s.samples[s.samples.length - 1]?.time ?? 0) || q.time <= s.book.time) return s;
      return observe(s, q);
    });
    setClock(Date.now());
  }, [commit, currency, exercise]);
  useEffect(() => {
    let active = true;
    let release = () => {};
    const shut = () => {
      active = false;
      owner.current = false;
      release();
    };
    function wake() {
      setClock(Date.now());
      void refresh();
    }
    async function open() {
      if (!navigator.locks) {
        setLocked('Practice needs a browser with Web Locks.');
        return;
      }
      await navigator.locks.request(storageKey, { ifAvailable: true }, async (lock) => {
        if (!active) return;
        if (!lock) {
          setLocked('Practice is open in another tab. Close it and reopen here.');
          return;
        }
        try {
          current.current = read(storageKey);
          if (exercise && !current.current.samples.length) current.current = exerciseStart(current.current);
        } catch {
          setLocked('Cannot read this device’s practice account. Saved data was left untouched.');
          return;
        }
        owner.current = true;
        setSession(current.current);
        setLocked('');
        wake();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      });
    }
    void open().catch(() => {
      if (active) setLocked('Local account unavailable. Check browser storage permissions.');
    });
    const timer = setInterval(() => setClock(Date.now()), 1000);
    const poll = setInterval(() => void refresh(), 30000);
    document.addEventListener('visibilitychange', wake);
    function leave() {
      shut();
      setLocked('Session suspended. Reopen practice to resume.');
    }
    window.addEventListener('pagehide', leave);
    return () => {
      shut();
      clearInterval(timer);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pagehide', leave);
    };
  }, [refresh, storageKey, exercise]);
  const quote = session.samples[session.samples.length - 1];
  const price = quote && !offline && (exercise || fresh(quote.time, clock)) && !locked ? quote.price : 0;
  const advance = () =>
    exercise && commit((s) => observe(s, exercisePoint(1 + (s.book.time - exercisePoint(0).time) / 60000)));
  return {
    session,
    commit,
    clock: exercise ? session.book.time : clock,
    advance,
    error,
    setError,
    price,
    quote,
    offline,
    locked,
    refresh,
  };
}
