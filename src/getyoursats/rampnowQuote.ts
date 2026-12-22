/** Public INR quote only. Never attach a wallet ID, customer data or partner fee. */
export function rampnowQuote(enabled: string | undefined, key: string | undefined, network: string | undefined): string | null {
  if (enabled !== 'true' || network !== 'mainnet' || !key || !/^pk_live_[A-Za-z0-9]{16,128}$/.test(key)) return null;
  const url = new URL('https://app.rampnow.io/order/quote');
  url.search = new URLSearchParams({
    apiKey: key, orderType: 'buy', srcAmount: '5000', srcCurrency: 'INR',
    srcChain: 'fiat', dstCurrency: 'BTC', dstChain: 'bitcoin', paymentMode: 'upi'
  }).toString();
  return url.href;
}
