export interface CurrencyDefinition {
  code: string;
  name: string;
  minorUnits: number;
  defaultLocale: string;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyDefinition[] = [
  { code: 'KES', name: 'Kenyan Shilling', minorUnits: 2, defaultLocale: 'en-KE' },
  { code: 'USD', name: 'US Dollar', minorUnits: 2, defaultLocale: 'en-US' },
  { code: 'EUR', name: 'Euro', minorUnits: 2, defaultLocale: 'en-IE' },
  { code: 'GBP', name: 'British Pound', minorUnits: 2, defaultLocale: 'en-GB' },
  { code: 'UGX', name: 'Ugandan Shilling', minorUnits: 0, defaultLocale: 'en-UG' },
  { code: 'TZS', name: 'Tanzanian Shilling', minorUnits: 0, defaultLocale: 'en-TZ' },
  { code: 'ZAR', name: 'South African Rand', minorUnits: 2, defaultLocale: 'en-ZA' },
  { code: 'INR', name: 'Indian Rupee', minorUnits: 2, defaultLocale: 'en-IN' },
] as const;

export const DEFAULT_CURRENCY_CODE = 'KES';
export const DEFAULT_LOCALE = 'en-KE';

export function getCurrencyDefinition(code: string): CurrencyDefinition {
  const normalized = code.trim().toUpperCase();
  const found = SUPPORTED_CURRENCIES.find((c) => c.code === normalized);
  if (found) {
    return found;
  }
  return {
    code: normalized || DEFAULT_CURRENCY_CODE,
    name: normalized || DEFAULT_CURRENCY_CODE,
    minorUnits: 2,
    defaultLocale: DEFAULT_LOCALE,
  };
}
