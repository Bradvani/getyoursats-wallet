import type {ReactNode} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import FiatCurrenciesPage from './FiatCurrenciesPage';
import {saveFiatSettings, setDisplayFiatCurrency} from '../services/settings';

const locale = vi.hoisted(() => ({language: 'es'}));
vi.mock('../hooks/usePresentation', () => ({usePresentation: () => locale}));
vi.mock('../contexts/FiatDataContext', () => ({useFiatData: () => ({fiatCurrencies: []})}));
vi.mock('../services/settings', () => ({
  getFiatSettings: () => ({selectedCurrencies: ['USD']}),
  getDisplayFiatCurrency: () => 'USD',
  saveFiatSettings: vi.fn(),
  setDisplayFiatCurrency: vi.fn(),
}));
vi.mock('../components/layout/SlideInPage', () => ({default: ({children}: {children: ReactNode}) => children}));
vi.mock('../components/Icons', () => ({ChevronUpIcon: () => null, ChevronDownIcon: () => null, CheckIcon: () => null}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('currency search', () => {
  it.each([
    ['es', ' DOLAR ', 'USD'],
    ['pt', 'dolar', 'USD'],
    ['es', 'do\u0301lar', 'USD'],
    ['vi', 'dong', 'VND'],
    ['ar', 'دُولَار', 'USD'],
    ['ar', 'دِرْهَم', 'AED'],
    ['ar', 'ريـال', 'SAR'],
    ['ar', 'امريكي', 'USD'],
    ['ar', 'إماراتي', 'AED'],
    ['ar', 'اماراتي', 'AED'],
    ['hi', 'रुपया', 'INR'],
    ['ja', 'どる', 'USD'],
    ['ja', 'ゆーろ', 'EUR'],
    ['ja', 'ぽんど', 'GBP'],
    ['ja', 'ﾄﾞﾙ', 'USD'],
    ['ja', 'ＵＳＤ', 'USD'],
    ['ja', 'ｉｎｒ', 'INR'],
    ['en', 'inr', 'INR'],
    ['en', '₹', 'INR'],
  ])('finds %s / %s without saving a preference', (language, query, code) => {
    locale.language = language;
    render(<FiatCurrenciesPage onBack={() => {}} />);
    const field = screen.getByTestId('currency-search');
    fireEvent.change(field, {target: {value: query}});
    expect(screen.queryByTestId(`currency-${code}`)).toBeTruthy();
    expect(screen.queryByTestId('currency-JPY')).toBeNull();
    expect((field as HTMLInputElement).value).toBe(query);
    expect(saveFiatSettings).not.toHaveBeenCalled();
    expect(setDisplayFiatCurrency).not.toHaveBeenCalled();
  });
});
