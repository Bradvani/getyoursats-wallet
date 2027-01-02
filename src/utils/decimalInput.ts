const westernGroups = /^\d{1,3}(?:,\d{3})+$/;
const indianGroups = /^\d{1,2}(?:,\d{2})*,\d{3}$/;
const groupedInteger = (value: string) => westernGroups.test(value) || indianGroups.test(value);

/** Keep invalid input visible. Never turn malformed text into a different payable amount. */
export function normalizeDecimalInput(raw: string): string {
  const value = raw.trim();
  if (/^\d*\.?\d*$/.test(value)) return value;
  // A grouped paste with an explicit decimal separator is unambiguous.
  const decimal = value.includes(',') && value.includes('.')
    ? (value.lastIndexOf(',') > value.lastIndexOf('.') ? ',' : '.') : null;
  if (decimal) {
    const index = value.lastIndexOf(decimal);
    // A decimal mark cannot also group digits in the integer part.
    if (value.indexOf(decimal) !== index) return raw;
    const integer = value.slice(0, index).replace(/\./g, ',');
    const fraction = value.slice(index + 1);
    if (groupedInteger(integer) && /^\d+$/.test(fraction)) return `${integer.replace(/,/g, '')}.${fraction}`;
    return raw;
  }
  // Mobile decimal keyboards may offer only comma. Three trailing digits can
  // also be a thousands group, so require a dot for that ambiguous case.
  if (/^\d*,\d*$/.test(value)) {
    const [integer, fraction] = value.split(',');
    if (fraction.length !== 3 || Number(integer) === 0) return `${integer}.${fraction}`;
  }
  if ((value.match(/,/g)?.length ?? 0) > 1 && groupedInteger(value)) return value.replace(/,/g, '');
  const spaced = value.match(/^(\d{1,3}(?:[ \u00a0\u202f]\d{2,3})+)([.,]\d+)?$/);
  // A final comma and three digits could be another thousands group.
  if (spaced?.[2]?.match(/^,\d{3}$/)) return raw;
  if (spaced) {
    const grouped = spaced[1].replace(/[ \u00a0\u202f]/g, ',');
    if (!groupedInteger(grouped)) return raw;
    return grouped.replace(/,/g, '') + (spaced[2]?.replace(',', '.') ?? '');
  }
  return raw;
}

export function normalizeIntegerInput(raw: string): string {
  const value = raw.trim();
  if (/^\d*$/.test(value)) return value;
  // Decimal mode reads 0,500 as half a unit. Never turn it into 500 sats.
  if (/^0+,\d{3}$/.test(value)) return raw;
  // A comma alongside space grouping may be a decimal mark, even in sats mode.
  if (value.includes(',') && /[ \u00a0\u202f]/.test(value)) return raw;
  const grouped = value.replace(/[ \u00a0\u202f]/g, ',');
  return groupedInteger(grouped) ? grouped.replace(/,/g, '') : raw;
}

export function validAmountInput(value: string, fractionSize: number): boolean {
  if (fractionSize === 0) return /^\d+$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0;
  return /^(?:\d+\.?\d*|\.\d+)$/.test(value) && (value.split('.')[1]?.length ?? 0) <= fractionSize
    && Number.isFinite(Number(value)) && Number(value) > 0;
}
