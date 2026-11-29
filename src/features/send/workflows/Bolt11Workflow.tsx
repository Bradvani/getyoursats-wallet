import React from 'react';
import type { SendPaymentMethod, ConversionEstimate } from '@breeztech/breez-sdk-spark';
import ConfirmStep from '../steps/ConfirmStep';
import { getSendDestination } from '../utils';
import { chooseBolt11Route } from '../utils/bolt11Route';

interface Bolt11WorkflowProps {
  method: Extract<SendPaymentMethod, { type: 'bolt11Invoice' }>;
  amountSats: bigint;
  feesIncluded?: boolean;
  conversionEstimate?: ConversionEstimate | null;
  balanceSats?: number;
  tokenBalance?: bigint;
  onBack: () => void;
  onSend: (options: { type: 'bolt11Invoice'; preferSpark: boolean }) => Promise<void>;
}

const Bolt11Workflow: React.FC<Bolt11WorkflowProps> = ({ method, amountSats, feesIncluded, conversionEstimate, balanceSats, tokenBalance, onBack, onSend }) => {
  const route = chooseBolt11Route(method.lightningFeeSats, method.sparkTransferFeeSats);
  const handleSend = () => {
    if (!route) return;
    return onSend({ type: 'bolt11Invoice', preferSpark: route.preferSpark });
  };

  return <ConfirmStep amountSats={amountSats} feesSat={route?.fee ?? null} feesIncluded={feesIncluded} conversionEstimate={conversionEstimate} balanceSats={balanceSats} tokenBalance={tokenBalance} destination={getSendDestination(method)} error={route ? null : 'Couldn’t get a quote'} disableConfirm={!route} isLoading={false} onBack={onBack} onConfirm={handleSend} />;
};

export default Bolt11Workflow;
