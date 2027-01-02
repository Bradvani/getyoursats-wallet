import {describe, it, expect} from 'vitest';
import {normalizeDecimalInput, normalizeIntegerInput, validAmountInput} from './decimalInput';
import {parseAmountToSats} from './tokenFormatting';

describe('amount entry preserves monetary intent', () => {
  it.each([['5,25','5.25'],['1.5','1.5'],['',''],['5,','5.'],['0,001','0.001']])('normalizes decimal keyboard input %s', (raw, expected) => {
    expect(normalizeDecimalInput(raw)).toBe(expected);
  });
  it.each([['1,234.56','1234.56'],['12,34,567.89','1234567.89'],['1.234.567,89','1234567.89'],['1\u202f234,56','1234.56'],['12,34,567','1234567']])('preserves an unambiguous grouped paste %s', (raw, expected) => {
    const normalized = normalizeDecimalInput(raw);
    expect(normalized).toBe(expected);
    expect(parseAmountToSats(normalized, true, 100000)).toBe(BigInt(Math.round(Number(expected) * 1000)));
  });
  it.each(['5.2,5','5,2.5','1a2','-12','1e3','0x10','1,234','12,34.56','1.234,567.89','1,234.567,89','12,34.567,89'])('keeps malformed or ambiguous %s visible and nonpayable', raw => {
    const normalized = normalizeDecimalInput(raw);
    expect(normalized).toBe(raw);
    expect(validAmountInput(normalized, 2)).toBe(false);
    expect(parseAmountToSats(normalized, true, 100000)).toBeNull();
  });
  it.each([['1 234,567', '1234.567'], ['1\u00a0234,567', '1234.567'], ['1\u202f234\u202f567,890', '1234567.890']])(
    'requires a decimal point for ambiguous space-grouped input %s', (raw, expected) => {
      const normalized = normalizeDecimalInput(raw);
      expect(normalized).toBe(raw);
      expect(validAmountInput(normalized, 3)).toBe(false);
      expect(parseAmountToSats(normalized, true, 100000)).toBeNull();
      expect(normalizeDecimalInput(raw.replace(',', '.'))).toBe(expected);
    },
  );
  it('does not turn fractional sats into a larger whole amount', () => {
    expect(normalizeIntegerInput('1.5')).toBe('1.5');
    expect(parseAmountToSats(normalizeIntegerInput('1.5'), false, 0)).toBeNull();
    expect(normalizeIntegerInput('12,34,567')).toBe('1234567');
    expect(normalizeIntegerInput('1 234')).toBe('1234');
  });
  it.each(['1,234 567', '12 34,567', '1\u202f234,567', '1,234\u00a0567'])(
    'keeps mixed comma and space grouping nonpayable in sats: %s', raw => {
      const normalized = normalizeIntegerInput(raw);
      expect(normalized).toBe(raw);
      expect(validAmountInput(normalized, 0)).toBe(false);
      expect(parseAmountToSats(normalized, false, 0)).toBeNull();
    },
  );
  it.each(['1,234,567', '1 234 567', '12\u202f34\u202f567', '1\u00a0234\u00a0567'])(
    'preserves consistent sats grouping: %s', raw => {
      expect(parseAmountToSats(normalizeIntegerInput(raw), false, 0)).toBe(1234567n);
    },
  );
  it.each(['12 34 567.89', '12\u00a034\u00a0567,89', '12\u202f34\u202f567.89'])(
    'accepts Indian space grouping with a clear decimal separator: %s', raw => {
      const normalized = normalizeDecimalInput(raw);
      expect(normalized).toBe('1234567.89');
      expect(parseAmountToSats(normalized, true, 100000)).toBe(1234567890n);
    },
  );
  it.each(['12 34 567,890', '123 45 678.90', '1 23 45.67', '1  23 456.78', '1,23 456.78'])(
    'keeps ambiguous or malformed Indian grouping nonpayable: %s', raw => {
      const normalized = normalizeDecimalInput(raw);
      expect(normalized).toBe(raw);
      expect(parseAmountToSats(normalized, true, 100000)).toBeNull();
    },
  );
  it.each(['0,500', '00,123', '000,001'])('keeps a decimal comma after zero nonpayable in sats: %s', raw => {
    const normalized = normalizeIntegerInput(raw);
    expect(normalized).toBe(raw);
    expect(validAmountInput(normalized, 0)).toBe(false);
    expect(parseAmountToSats(normalized, false, 0)).toBeNull();
    expect(normalizeDecimalInput(raw)).toBe(raw.replace(',', '.'));
  });
  it('still accepts a nonzero thousands group in sats', () => {
    expect(parseAmountToSats(normalizeIntegerInput('1,234'), false, 0)).toBe(1234n);
  });
  it('enforces the selected currency precision', () => {
    expect(validAmountInput('1.23', 0)).toBe(false);
    expect(validAmountInput('1.234', 2)).toBe(false);
    expect(validAmountInput('1.234', 3)).toBe(true);
  });
});
