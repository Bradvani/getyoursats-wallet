import { useCallback, useEffect, useRef, useState } from 'react';
import { enforce, observe, exercisePoint, exerciseStart } from './journal';
import { fresh, key, read, sample, start, type Session, type Snapshot } from './practice';

const refreshMs = 10_000;

export function usePractice(currency: string, fallback?: Snapshot, exercise = false) {
  const storageKey = exercise ? key + '.exercise' : key;
  const [session, setSession] = useState(() => (exercise ? exerciseStart(start()) : start()));
  const [automatic, setAutomatic] = useState(true);
  const [temporary, setTemporary] = useState(false);
  const memory = useRef(false);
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
        if (!memory.current) localStorage.setItem(storageKey, JSON.stringify(next));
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
    function unavailable() {
      if (!active) return;
      if (!exercise) {
        setLocked('Local account unavailable. Check browser storage permissions.');
        return;
      }
      // Only synthetic sessions may run without a lock. Never write to a shared account.
      memory.current = true;
      owner.current = true;
      setTemporary(true);
      setLocked('');
    }
    async function open() {
      if (!navigator.locks) {
        unavailable();
        return;
      }
      await navigator.locks.request(storageKey, { ifAvailable: true }, async (lock) => {
        if (!active) return;
        if (!lock) {
          setLocked('Practice is open in another tab. Close it and reopen here.');
          return;
        }
        try {
          if (exercise) {
            // Some embedded viewers expose storage but reject access or writes.
            const probe = storageKey + '.probe';
            localStorage.setItem(probe, '1');
            localStorage.removeItem(probe);
          }
        } catch {
          unavailable();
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
    void open().catch(unavailable);
    const timer = setInterval(() => setClock(Date.now()), 1000);
    const poll = exercise ? undefined : setInterval(() => void refresh(), refreshMs);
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
  const advance = useCallback(
    () =>
      exercise && commit((s) => observe(s, exercisePoint(1 + (s.book.time - exercisePoint(0).time) / 60000))),
    [exercise, commit],
  );
  useEffect(() => {
    if (!exercise || locked || !automatic) return;
    const id = setInterval(() => {
      if (!document.hidden) advance();
    }, refreshMs);
    return () => clearInterval(id);
  }, [advance, exercise, locked, automatic, session.book.time]);
  return {
    session,
    commit,
    clock: exercise ? session.book.time : clock,
    advance,
    automatic,
    setAutomatic,
    temporary,
    error,
    setError,
    price,
    quote,
    offline,
    locked,
    refresh,
  };
}
