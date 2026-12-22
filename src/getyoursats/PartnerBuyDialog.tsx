import {useState} from 'react';
import type {Network} from '@breeztech/breez-sdk-spark';
import {openExternalUrl} from '../utils/externalLink';
import {getDisplayFiatCurrency} from '../services/settings';
import {onramperAvailable,onramperBuyUrl} from './onramperCheckout';

interface Props {
  onClose: () => void;
  network?: Network;
  rampnowUrl?: string | null;
}

/** Honest third-party checkout disclosure: no misleading direct-to-wallet claim. */
export default function PartnerBuyDialog({onClose,network,rampnowUrl}:Props) {
  const [acknowledged,setAcknowledged] = useState(false);
  const key = import.meta.env.VITE_ONRAMPER_API_KEY;
  const onramperReady = onramperAvailable(import.meta.env.VITE_GETYOURSATS_ONRAMPER_ENABLED,key,network);
  const checkout = rampnowUrl ?? (onramperReady ? onramperBuyUrl(key) : null);
  const ready = Boolean(checkout);
  return <div role="dialog" aria-modal="true" aria-label="Buy Bitcoin through partner"
    className="gys-partner-buy-overlay">
    <section className="gys-partner-buy">
      <header className="gys-partner-buy__header">
        <div>
          <small>GETYOURSATS · EXTERNAL CHECKOUT</small>
          <h2>Buy Bitcoin</h2>
        </div>
        <button type="button" aria-label="Close buy Bitcoin" onClick={onClose}>✕</button>
      </header>
      <p className="gys-partner-buy__lead">
        {rampnowUrl ? 'Rampnow opens with an editable ₹5,000 Bitcoin quote. Select UPI if prompted. Rampnow and its providers handle identity verification, location checks and payment.' : <>
        Purchases are handled by an independent payment provider, not by GetYourSats.
        Your preferred display currency is {getDisplayFiatCurrency()}. Availability, identity checks,
        payment methods, purchase fees and delivery terms are set by the provider.</>}
      </p>
      {ready ? <>
        <div className="gys-partner-buy__safety">
          <strong>Check the destination before paying.</strong>
          <p>
            Use a current <b>Bitcoin mainnet address</b> you control. Lightning addresses and invoices won’t work.
            Check your wallet’s deposit minimum and fees. Match the full address at checkout before paying.
          </p>
        </div>
        <p className="gys-partner-buy__disclaimer">
          You will leave GetYourSats for {rampnowUrl ? 'app.rampnow.io' : 'buy.onramper.com'}.
          Review its identity checks, terms and fees before paying.
        </p>
        <label className="gys-partner-buy__check">
          <input type="checkbox" checked={acknowledged}
            onChange={e=>setAcknowledged(e.target.checked)}/>
          <span>I understand this is external checkout, and GetYourSats will not automatically fill or validate my destination.</span>
        </label>
        <button type="button" className="gys-partner-buy__primary" disabled={!acknowledged}
          onClick={() => { if(checkout) void openExternalUrl(checkout); }}>
          {rampnowUrl ? 'Continue to Rampnow ↗' : 'Open external checkout ↗'}
        </button>
      </> : <div className="gys-partner-buy__safety">
        <strong>Partner checkout isn't active yet.</strong>
        <p>
          We are evaluating approved payment partners and compatible Bitcoin
          delivery methods before enabling purchases. Existing Lightning payments
          remain available.
        </p>
      </div>}
      <p className="gys-partner-buy__disclaimer">
        No purchase is completed or recorded as paid in GetYourSats from opening this window.
        Payment methods and availability vary by country and provider.
      </p>
    </section>
  </div>;
}
