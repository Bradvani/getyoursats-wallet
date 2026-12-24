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
