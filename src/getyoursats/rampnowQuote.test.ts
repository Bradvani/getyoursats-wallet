import {describe, expect, it} from 'vitest';
import {rampnowQuote} from './rampnowQuote';

const key = 'pk_live_0123456789abcdef0123456789abcdef';
describe('hosted Bitcoin quote', () => {
  it('only sends public quote parameters to Rampnow', () => {
    const url = new URL(rampnowQuote('true', key, 'mainnet')!);
    expect(url.origin + url.pathname).toBe('https://app.rampnow.io/order/quote');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      apiKey:key, orderType:'buy', srcCurrency:'INR', srcAmount:'5000',
      srcChain:'fiat', dstChain:'bitcoin', dstCurrency:'BTC', paymentMode:'upi'
    });
  });
  it('fails closed without explicit enablement, mainnet and a public key', () => {
    for (const network of [undefined, 'signet', 'regtest', 'testnet']) expect(rampnowQuote('true',key,network)).toBeNull();
    for (const flag of [undefined,'false','1']) expect(rampnowQuote(flag,key,'mainnet')).toBeNull();
    for (const bad of [undefined,'',key + '&walletUid=other',key.replace('pk_', 'sk_')]) expect(rampnowQuote('true',bad,'mainnet')).toBeNull();
  });
});
