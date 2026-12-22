import {getTokenAmountFromPayment} from '../utils/tokenFormatting';
import type {Payment} from '@breeztech/breez-sdk-spark';
import {paymentRecipient} from '../services/paymentCounterparty';
import {paymentMethodLabel} from '../utils/paymentDescription';

export type HistoryDirection = 'all' | 'send' | 'receive';
export type HistoryStatus = 'all' | 'pending' | 'completed' | 'failed';

// SDK timestamps are seconds. Reserve zero for missing dates and keep them last.
const MAX_DATE_SECONDS = 8_640_000_000_000;
function historyTime(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0 && seconds <= MAX_DATE_SECONDS ? seconds : 0;
}

/** Search only fields we can derive locally from the connected wallet SDK. */
export function selectHistory(
  records: Payment[],
  query: string,
  direction: HistoryDirection,
  status: HistoryStatus,
  identity?: string,
): Payment[] {
  const normalized = query.trim().toLowerCase();
  return records
    .filter(tx =>
      (direction === 'all' || tx.paymentType === direction) &&
      (status === 'all' || tx.status === status) &&
      (!normalized || [tx.id, tx.paymentType, tx.method, tx.status, paymentRecipient(tx,identity), paymentMethodLabel(tx,identity)]
        .some(value => String(value ?? '').toLowerCase().includes(normalized)))
    )
    .sort((a, b) => historyTime(b.timestamp) - historyTime(a.timestamp));
}

/** Escape Excel-style formula injection and CSV delimiters before downloading. */
function csvCell(value: string): string {
  const guarded = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function historyToCsv(records: Payment[]): string {
  const columns = ['Date UTC', 'Payment ID', 'Direction', 'Network', 'Status', 'Amount base units', 'Fee base units', 'Asset', 'Decimals'];
  const rows = records.map(tx => {
    const seconds = historyTime(tx.timestamp);
    const timestamp = seconds ? new Date(seconds * 1000).toISOString() : '';
    const token=getTokenAmountFromPayment(tx);
    return [
      timestamp,
      tx.id,
      tx.paymentType,
      tx.method,
      tx.status,
      String(token?.amount??tx.amount),
      String(token?.fee??tx.fees),
      token?.metadata.ticker??'sats',
      String(token?.metadata.decimals??0),
    ].map(value => csvCell(String(value ?? ''))).join(',');
  });
  return [columns.join(','), ...rows].join('\r\n') + '\r\n';
}
