import {afterEach, expect, it, vi} from 'vitest';
import {crossChainFeeCopy} from './crossChainFees';

afterEach(() => vi.unstubAllEnvs());
it('only discloses 25 bps for an explicitly confirmed setting', () => {
  for (const value of ['', '0', '250', 'true', '25']) {
    vi.stubEnv('VITE_CONFIRMED_BREEZ_FEE_BPS', value);
    for (const language of ['en','es','hi','pt','ja','th','vi','ta','ar','zh-CN'] as const)
      expect(crossChainFeeCopy(language).included.includes('0.25%')).toBe(value === '25');
  }
});

it('distinguishes eligible routes from routes without a partner fee', () => {
  vi.stubEnv('VITE_CONFIRMED_BREEZ_FEE_BPS', '25');
  expect(crossChainFeeCopy('en').included).toContain('Other routes have no GetYourSats fee');
});
