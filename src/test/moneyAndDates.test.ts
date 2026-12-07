import { describe, expect, it } from 'vitest';
import {
  addMonthsIso,
  advanceRecurrenceDate,
  diffDaysIso,
  getMonthBounds,
  isLeapYear,
} from '@/src/engine/dates';
import {
  convertMinorUnits,
  formatMoney,
  minorToInputString,
  parseAmountToMinor,
} from '@/src/engine/money';
import type { ExchangeRate } from '@/src/types/finance';

describe('Money arithmetic & multi-currency formatting', () => {
  it('avoids floating-point precision loss for decimal inputs', () => {
    const a = parseAmountToMinor('0.1', 'KES');
    const b = parseAmountToMinor('0.2', 'KES');
    expect(a).toBe(10);
    expect(b).toBe(20);
    expect((a ?? 0) + (b ?? 0)).toBe(30);
    expect(minorToInputString((a ?? 0) + (b ?? 0), 'KES')).toBe('0.30');
  });

  it('parses formatted strings with commas and handles large values', () => {
    expect(parseAmountToMinor('1,250,000.75', 'KES')).toBe(125000075);
    expect(parseAmountToMinor('-450.5', 'USD')).toBe(-45050);
    expect(parseAmountToMinor('abc', 'KES')).toBeNull();
  });

  it('handles zero-decimal currencies such as UGX and TZS', () => {
    expect(parseAmountToMinor('5000', 'UGX')).toBe(5000);
    expect(minorToInputString(5000, 'UGX')).toBe('5000');
  });

  it('formats KES and USD using Intl without hardcoded symbols', () => {
    const kesFormatted = formatMoney(150050, 'KES', 'en-KE');
    expect(kesFormatted).toContain('1,500.50');
    const usdFormatted = formatMoney(25000, 'USD', 'en-US');
    expect(usdFormatted).toContain('$250.00');
  });

  it('never silently converts currencies when no explicit exchange rate exists', () => {
    const rates: ExchangeRate[] = [
      {
        id: 'fx_1',
        ownerId: 'local',
        baseCurrency: 'USD',
        quoteCurrency: 'KES',
        rate: 129.5,
        source: 'manual',
        effectiveDate: '2026-12-01',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
        deletedAt: null,
        syncStatus: 'local',
        version: 1,
      },
    ];

    expect(convertMinorUnits(10000, 'USD', 'KES', rates)).toBe(1295000);
    expect(convertMinorUnits(129500, 'KES', 'USD', rates)).toBe(1000);
    expect(convertMinorUnits(10000, 'EUR', 'KES', rates)).toBeNull();
  });
});

describe('Date math, month boundaries, and leap years', () => {
  it('handles leap years and end-of-month clamping accurately', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2025)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);

    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsIso('2024-01-31', 1)).toBe('2024-02-29');
    expect(advanceRecurrenceDate('2024-02-29', 'annually')).toBe('2025-02-28');
  });

  it('computes month bounds and day differences cleanly', () => {
    const febLeap = getMonthBounds('2024-02');
    expect(febLeap.startDate).toBe('2024-02-01');
    expect(febLeap.endDate).toBe('2024-02-29');

    expect(diffDaysIso('2026-12-01', '2026-12-08')).toBe(7);
  });
});
