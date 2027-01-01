import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { fresh, read, decimal, sample, key, start } from './practice';
import Terminal from './Terminal';
const quote = { rates: [{ coin: 'USD', value: 100000 }], source: 'coinbase', base: 'BTC' };
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ ...quote, fetchedAt: Date.now() - 100 }) })),
  );
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: (_: string, _opts: unknown, fn: (lock: object) => Promise<void>) => fn({}) },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  Reflect.deleteProperty(navigator, 'locks');
});
describe('practice isolation', () => {
  it('expires quotes after two minutes and rejects future prices', () => {
    expect(fresh(5000, 125000)).toBe(false);
    expect(fresh(10, 9)).toBe(false);
    expect(() => sample({ ...quote, fetchedAt: 1 }, 'USD')).toThrow();
  });
  it('does not coerce hidden precision, exponents or signs', () => {
    for (const x of ['.', '1.001', '-10', '1e5', '10,000', ' 10']) expect(() => decimal(x)).toThrow();
    expect(decimal('10.01')).toBe(10.01);
  });
  it('retains unreadable data', () => {
    localStorage.setItem(key, 'broken');
    expect(() => read()).toThrow();
    expect(localStorage.getItem(key)).toBe('broken');
  });
  it('requires review and saves the accepted order once', async () => {
    const view = render(<Terminal onClose={vi.fn()} currency="USD" />);
    await screen.findByRole('img', { name: /BTC\/USD/ });
    fireEvent.click(screen.getByText('Review long order'));
    expect(read().book.positions).toHaveLength(0);
    fireEvent.click(screen.getByText('Confirm practice'));
    expect(read().book.balance).toBe(89980);
    view.unmount();
    render(<Terminal onClose={vi.fn()} currency="USD" />);
    expect(await screen.findByText('89 980 sats')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Close 100%'));
    expect(read().book.history).toHaveLength(1);
  });
  it('requires acknowledgement before a high leverage entry', async () => {
    render(<Terminal onClose={vi.fn()} currency="USD" />);
    await screen.findByRole('img', { name: /BTC\/USD/ });
    fireEvent.change(screen.getByLabelText('Leverage'), { target: { value: '100' } });
    fireEvent.click(screen.getByText('Review long order'));
    expect(screen.getByText('Confirm practice')).toBeDisabled();
  });
  it('keeps the cooldown on reset', async () => {
    localStorage.setItem(key, JSON.stringify({ ...start(), paused: Date.now() + 3600000 }));
    render(<Terminal onClose={vi.fn()} currency="USD" />);
    await screen.findByRole('img', { name: /BTC\/USD/ });
    fireEvent.click(screen.getByText('Controls'));
    fireEvent.click(screen.getByText('Reset practice account'));
    fireEvent.click(screen.getByText('Confirm erase positions and history'));
    expect(read().paused).toBeGreaterThan(Date.now());
  });
});
it('steps an isolated scenario, invalidates stale reviews and resumes the spot account', async () => {
  render(<Terminal onClose={vi.fn()} currency="USD" />);
  await screen.findByRole('img', { name: /BTC\/USD/ });
  fireEvent.click(screen.getByText('Try scenario'));
  await screen.findByRole('img', { name: /BTC\/USD/ });
  fireEvent.click(screen.getByText('Review long order'));
  fireEvent.click(screen.getByText('Next minute'));
  expect(screen.getByText('Confirm practice')).toBeDisabled();
  fireEvent.click(screen.getByText('Edit'));
  fireEvent.click(screen.getByText('Review long order'));
  fireEvent.click(screen.getByText('Confirm practice'));
  expect(read(key + '.exercise').book.positions).toHaveLength(1);
  fireEvent.click(screen.getByText('Return to spot'));
  await screen.findByRole('img', { name: /BTC\/USD/ });
  expect(read().book.positions).toHaveLength(0);
});
