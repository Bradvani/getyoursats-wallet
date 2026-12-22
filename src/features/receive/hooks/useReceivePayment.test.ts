import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { toSats } from '../../../types/sats';
import { useReceivePayment } from './useReceivePayment';

const receivePayment = vi.hoisted(() => vi.fn());
vi.mock('../../../contexts/WalletContext', () => ({ useWallet: () => ({ receivePayment }) }));

it.each(['', 'Coffee ☕', 'a'.repeat(64)])('requests a BOLT11 text memo for "%s"', async memo => {
  receivePayment.mockResolvedValueOnce({ paymentRequest: 'mock-invoice', fee: 0n });
  const { result } = renderHook(useReceivePayment);
  act(() => {
    result.current.setDescription(memo);
    result.current.setAmountSats(toSats(1234));
  });
  await act(() => result.current.generateBolt11Invoice());
  expect(receivePayment).toHaveBeenLastCalledWith({
    paymentMethod: { type: 'bolt11Invoice', description: { type: 'memo', memo }, amountSats: 1234 },
  });
  expect(result.current.currentStep).toBe('qr');
  expect(result.current.paymentData).toBe('mock-invoice');
});
