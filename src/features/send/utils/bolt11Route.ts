/** Only use comparable, non-negative, integer satoshi quotes.
 * Preserve Lightning proof of payment on a tie; use Spark only when cheaper
 * (or the only quoted rail). Never invent a zero fee. */
export function chooseBolt11Route(lightningFeeSats: number | null | undefined, sparkTransferFeeSats: number | null | undefined): {fee: number; preferSpark: boolean} | null {
  const valid = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  if (valid(sparkTransferFeeSats) && (!valid(lightningFeeSats) || sparkTransferFeeSats < lightningFeeSats)) {
    return {fee: sparkTransferFeeSats, preferSpark: true};
  }
  return valid(lightningFeeSats) ? {fee: lightningFeeSats, preferSpark: false} : null;
}
