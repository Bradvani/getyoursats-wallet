import {act, cleanup, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import PaymentFiatAmount from './PaymentFiatAmount';
import {FIAT_ESTIMATE_MAX_AGE_MS} from '../utils/formatFiat';

const quote = vi.hoisted(() => ({fetchedAt: 0}));
vi.mock('../contexts/FiatDataContext', () => ({
  useFiatData: () => ({fetchedAt: quote.fetchedAt, fiatRates: [{coin: 'INR', value: 9000000}]}),
}));
vi.mock('../services/settings', () => ({getDisplayFiatCurrency: () => 'INR'}));
vi.mock('../hooks/usePresentation', () => ({usePresentation: () => ({language: 'en'})}));

describe('payment preview expiry while the screen stays open', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    quote.fetchedAt = Date.now() - FIAT_ESTIMATE_MAX_AGE_MS + 500;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('removes the price immediately beyond the inclusive age limit', () => {
    render(<PaymentFiatAmount sats={900n}/>);
    advance(500);
    expect(screen.getByTestId('payment-fiat-amount').textContent).toContain('₹81.00');
    advance(1);
    expect(screen.getByTestId('payment-fiat-amount').textContent).toBe('INR · Rate unavailable');
  });

  it('expires a refreshed quote on its own deadline', () => {
    const view = render(<PaymentFiatAmount sats={900n}/>);
    advance(200);
    quote.fetchedAt = Date.now();
    view.rerender(<PaymentFiatAmount sats={900n}/>);
    advance(301);
    expect(screen.getByTestId('payment-fiat-amount').textContent).toContain('₹81.00');
    advance(FIAT_ESTIMATE_MAX_AGE_MS - 300);
    expect(screen.getByTestId('payment-fiat-amount').dataset.rateAvailable).toBe('false');
  });
});
