import {formatWithSpaces} from '../../utils/formatNumber';
import {useEffect, useRef, useState} from 'react';
import {useFiatData} from '../../contexts/FiatDataContext';
import {fresh, preview, type Position} from './practice';
import './practice.css';

const sats = (n: number) => formatWithSpaces(n) + ' sats';
const usd = (n: number) => new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'}).format(n);

export default function SatsTap({onClose}: {onClose: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const {fiatRates, fetchedAt = 0, refreshFiatData} = useFiatData();
  const price = fiatRates.find(r => r.coin === 'USD')?.value ?? 0;
  const [clock, setClock] = useState(Date.now);
  const [margin, setMargin] = useState('10000');
  const [leverage, setLeverage] = useState(2);
  const [balance, setBalance] = useState(100000);
  const [position, setPosition] = useState<Position | null>(null);
  const [receipt, setReceipt] = useState('');
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => {clearInterval(timer); modal.close();};
  }, []);
  const available = fresh(price, fetchedAt, clock);
  const draft = {entry:price, margin:/^[0-9]{1,6}$/.test(margin) ? Number(margin) : 0, leverage};
  const quote = available ? preview(position ?? {...draft, side:'Long'}, price) : null;
  const stress = !position && quote ? (['Long','Short'] as const).map(side =>
    preview({...draft, side}, price * (side === 'Long' ? 0.99 : 1.01))) : null;
  const ready = !!quote && draft.margin <= balance;
  const exhausted = !!position && quote?.exhausted;
  if (position && exhausted) {
      setBalance(b => b - position.margin);
      setReceipt('Margin exhausted at the sampled price. Lost ' + sats(position.margin) + '.');
      setPosition(null);
  }
  function open(side: Position['side']) {
    if (!position && ready && fresh(price,fetchedAt)) {
      setPosition({...draft,side});
      setReceipt('');
    }
  }
  function close() {
    if (!position || !quote || exhausted || !fresh(price,fetchedAt)) return;
    setBalance(balance + quote.net);
    setReceipt(position.side + ' closed at ' + usd(price) + ' · Net ' + sats(quote.net));
    setPosition(null);
  }
  return <dialog className="tap-lab" ref={dialog} onCancel={onClose} aria-label="Sats Tap practice">
    <header><strong>Sats Tap</strong><small>Practice</small><button type="button" onClick={onClose} aria-label="Exit practice">×</button></header>
    <p>Virtual sats only. Exiting resets this session.</p>
    <section>BTC / USD <h2>{available ? usd(price) : 'Price unavailable'}</h2>
      <button type="button" onClick={() => void refreshFiatData()}>Refresh price</button>
      <p>{available && 'Sampled ' + new Date(fetchedAt).toLocaleTimeString() + ' · '}Indicative spot price</p>
    </section>
    <div>Free balance <b>{sats(balance - (position?.margin ?? 0))}</b></div>
    {position ? <>
      <div>{position.side} · {position.leverage}× <b>{sats(position.margin)}</b></div>
      <div>Entry <b>{usd(position.entry)}</b></div>
      <div>Net if closed <b>{quote ? sats(quote.net) : 'Unavailable'}</b></div>
    </> : <>
      <label>Margin in sats<input value={margin} inputMode="numeric" onChange={e => setMargin(e.target.value)} /></label>
      <label>Leverage<select value={leverage} onChange={e => setLeverage(Number(e.target.value))}>
        {[1,2,5,10,25,50,100].map(x => <option key={x} value={x}>{x}×</option>)}
      </select></label>
      {!ready && available && <p>Use 1 000 to 100 000 sats within your free balance.</p>}
    </>}
    <div>Entry exposure <b>{quote ? sats(quote.exposure) : '—'}</b></div>
    <div>Open + close fees <b>{quote ? sats(quote.fees) : '—'}</b></div>
    {stress && <section aria-label="Practice downside">
      <strong>1% against you</strong>
      {stress.map((result, i) => <div key={i}>
        {i === 0 ? 'Long · BTC falls' : 'Short · BTC rises'}
        <b>{result ? (result.exhausted ? 'Full margin lost' : sats(result.net)) : 'Unavailable'}</b>
      </div>)}
      <p>Simulated net loss including both fees. This is a scenario, not a liquidation price.</p>
    </section>}
    <p>Illustrative fees of 0.1% per side. No funding or slippage. You can lose the entire margin. This model checks only sampled prices and can miss moves between updates.</p>
    {position ? <button type="button" disabled={!quote || exhausted} onClick={close}>Close practice position</button>
      : <footer>{(['Long','Short'] as const).map(side =>
        <button type="button" key={side} disabled={!ready} onClick={() => open(side)}>Practice {side}</button>)}</footer>}
    <output>{receipt}</output>
  </dialog>;
}
