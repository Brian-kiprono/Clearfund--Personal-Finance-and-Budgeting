import { getCurrencyDefinition } from '@/src/config/currencies';
import type { ExchangeRate, NumberFormatOption } from '@/src/types/finance';

/**
 * Parses a decimal string or number (e.g. "1250.50" or "1,250.50") into integer minor units
 * using exact string splitting rather than floating-point multiplication.
 * Prevents IEEE-754 representation errors such as 0.1 + 0.2 = 0.30000000000000004.
 */
export function parseAmountToMinor(raw: string | number, currencyCode: string): number | null {
  const { minorUnits } = getCurrencyDefinition(currencyCode);
  const cleaned = String(raw).trim().replace(/,/g, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;

  const sign = match[1] === '-' ? -1 : 1;
  const wholePart = match[2];
  const fracPart = match[3] ?? '';

  if (minorUnits === 0) {
    if (fracPart.length > 0 && Number(fracPart) !== 0) {
      // Round to nearest whole unit cleanly when zero-decimal currency receives decimals
      const firstDigit = Number(fracPart[0] ?? '0');
      const base = Number(wholePart);
      if (!Number.isSafeInteger(base)) return null;
      return sign * (firstDigit >= 5 ? base + 1 : base);
    }
    const val = Number(wholePart);
    return Number.isSafeInteger(val) ? sign * val : null;
  }

  const padded = (fracPart + '0'.repeat(minorUnits)).slice(0, minorUnits);
  const remainderDigit = fracPart.length > minorUnits ? Number(fracPart[minorUnits]) : 0;

  let combined = Number(wholePart) * 10 ** minorUnits + Number(padded);
  if (remainderDigit >= 5) {
    combined += 1;
  }

  if (!Number.isSafeInteger(combined)) return null;
  return sign * combined;
}

export function minorToDecimalNumber(minor: number, currencyCode: string): number {
  const { minorUnits } = getCurrencyDefinition(currencyCode);
  return minor / 10 ** minorUnits;
}

export function minorToInputString(minor: number, currencyCode: string): string {
  const { minorUnits } = getCurrencyDefinition(currencyCode);
  if (minorUnits === 0) {
    return String(Math.trunc(minor));
  }
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(minor));
  const factor = 10 ** minorUnits;
  const whole = Math.floor(abs / factor);
  const frac = String(abs % factor).padStart(minorUnits, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatMoney(
  minor: number,
  currencyCode: string,
  locale = 'en-KE',
  numberFormat: NumberFormatOption = 'standard'
): string {
  const { code, minorUnits } = getCurrencyDefinition(currencyCode);
  const value = minorToDecimalNumber(minor, code);

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: numberFormat === 'compact' ? 0 : minorUnits,
      maximumFractionDigits: numberFormat === 'compact' ? 1 : minorUnits,
      notation: numberFormat === 'compact' ? 'compact' : 'standard',
    }).format(value);
  } catch {
    return `${code} ${minorToInputString(minor, code)}`;
  }
}

export function findExchangeRate(
  fromCurrency: string,
  toCurrency: string,
  rates: readonly ExchangeRate[]
): number | null {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return 1;

  const active = rates
    .filter((r) => !r.deletedAt)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  const direct = active.find((r) => r.baseCurrency === from && r.quoteCurrency === to);
  if (direct && direct.rate > 0) return direct.rate;

  const inverse = active.find((r) => r.baseCurrency === to && r.quoteCurrency === from);
  if (inverse && inverse.rate > 0) return 1 / inverse.rate;

  return null;
}

/**
 * Converts an amount in minor units from one currency to another using ONLY explicit
 * user-defined ExchangeRate records. Returns null if no explicit rate is available.
 */
export function convertMinorUnits(
  amountMinor: number,
  fromCurrency: string,
  toCurrency: string,
  rates: readonly ExchangeRate[]
): number | null {
  const rate = findExchangeRate(fromCurrency, toCurrency, rates);
  if (rate === null) return null;

  const fromDef = getCurrencyDefinition(fromCurrency);
  const toDef = getCurrencyDefinition(toCurrency);
  const majorAmount = amountMinor / 10 ** fromDef.minorUnits;
  const convertedMajor = majorAmount * rate;
  return Math.round(convertedMajor * 10 ** toDef.minorUnits);
}
