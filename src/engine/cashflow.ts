import { addDaysIso, getMonthBounds, getTodayIso } from '@/src/engine/dates';
import { convertMinorUnits } from '@/src/engine/money';
import type {
  Account,
  ExchangeRate,
  RecurringRule,
  Transaction,
} from '@/src/types/finance';
import { calculateAccountBalanceMinor } from './balances';
import { getUpcomingRecurringOccurrences } from './recurring';

export interface CashFlowBucket {
  key: string;
  label: string;
  startDate: string;
  endDate: string;
  openingBalanceMinor: number;
  incomeMinor: number;
  expenseMinor: number;
  transferVolumeMinor: number;
  netCashFlowMinor: number;
  closingBalanceMinor: number;
  isProjected: boolean;
}

export interface CashFlowSummary {
  currency: string;
  historicalBuckets: CashFlowBucket[];
  projectedBuckets: CashFlowBucket[];
  unconvertedCurrencies: string[];
}

function txAmountInTargetCurrency(
  tx: Transaction,
  targetCurrency: string,
  rates: readonly ExchangeRate[]
): number | null {
  if (tx.currency === targetCurrency) return tx.amountMinor;
  return convertMinorUnits(tx.amountMinor, tx.currency, targetCurrency, rates);
}

export function calculateCashFlowReport(params: {
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  recurringRules: readonly RecurringRule[];
  rates: readonly ExchangeRate[];
  primaryCurrency: string;
  granularity: 'daily' | 'weekly' | 'monthly' | 'yearly';
  periodsBack?: number;
  projectedMonthsAhead?: number;
  todayIso?: string;
}): CashFlowSummary {
  const {
    accounts,
    transactions,
    recurringRules,
    rates,
    primaryCurrency,
    granularity,
    periodsBack = 6,
    projectedMonthsAhead = 3,
    todayIso = getTodayIso(),
  } = params;

  const unconverted = new Set<string>();

  // Build historical bucket ranges ending at todayIso
  const ranges: Array<{ key: string; label: string; startDate: string; endDate: string }> = [];
  if (granularity === 'daily') {
    for (let i = periodsBack - 1; i >= 0; i--) {
      const d = addDaysIso(todayIso, -i);
      ranges.push({ key: d, label: d.slice(5), startDate: d, endDate: d });
    }
  } else if (granularity === 'weekly') {
    for (let i = periodsBack - 1; i >= 0; i--) {
      const end = addDaysIso(todayIso, -i * 7);
      const start = addDaysIso(end, -6);
      ranges.push({ key: start, label: `${start.slice(5)}`, startDate: start, endDate: end });
    }
  } else if (granularity === 'monthly') {
    const [y, m] = todayIso.split('-').map(Number);
    for (let i = periodsBack - 1; i >= 0; i--) {
      const dt = new Date(Date.UTC(y, m - 1 - i, 1));
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const bounds = getMonthBounds(key);
      ranges.push({ key, label: bounds.label.slice(0, 3) + ' ' + key.slice(2, 4), startDate: bounds.startDate, endDate: bounds.endDate });
    }
  } else {
    const year = Number(todayIso.slice(0, 4));
    for (let i = Math.min(periodsBack, 5) - 1; i >= 0; i--) {
      const yStr = String(year - i);
      ranges.push({
        key: yStr,
        label: yStr,
        startDate: `${yStr}-01-01`,
        endDate: `${yStr}-12-31`,
      });
    }
  }

  const getNetBalanceAsOf = (asOfDate: string): number => {
    let total = 0;
    for (const acc of accounts) {
      if (acc.deletedAt) continue;
      if (acc.openingBalanceDate > asOfDate) continue;
      const bal = calculateAccountBalanceMinor(acc, transactions, asOfDate);
      if (acc.currency === primaryCurrency) {
        total += bal;
      } else {
        const conv = convertMinorUnits(bal, acc.currency, primaryCurrency, rates);
        if (conv === null) unconverted.add(acc.currency);
        else total += conv;
      }
    }
    return total;
  };

  const historicalBuckets: CashFlowBucket[] = ranges.map((r) => {
    const dayBefore = addDaysIso(r.startDate, -1);
    const openingBalanceMinor = getNetBalanceAsOf(dayBefore);
    let incomeMinor = 0;
    let expenseMinor = 0;
    let transferVolumeMinor = 0;

    for (const tx of transactions) {
      if (tx.deletedAt) continue;
      if (tx.date < r.startDate || tx.date > r.endDate) continue;
      const amt = txAmountInTargetCurrency(tx, primaryCurrency, rates);
      if (amt === null) {
        unconverted.add(tx.currency);
        continue;
      }

      if (tx.type === 'income') incomeMinor += amt;
      else if (tx.type === 'expense') expenseMinor += amt;
      else if (tx.type === 'refund') expenseMinor -= amt;
      else if (tx.type === 'transfer') transferVolumeMinor += amt;
    }

    const netCashFlowMinor = incomeMinor - expenseMinor;
    const closingBalanceMinor = getNetBalanceAsOf(r.endDate);

    return {
      key: r.key,
      label: r.label,
      startDate: r.startDate,
      endDate: r.endDate,
      openingBalanceMinor,
      incomeMinor,
      expenseMinor,
      transferVolumeMinor,
      netCashFlowMinor,
      closingBalanceMinor,
      isProjected: false,
    };
  });

  // Projected buckets derived strictly from active RecurringRules
  const horizonDays = projectedMonthsAhead * 31;
  const upcoming = getUpcomingRecurringOccurrences(
    recurringRules,
    transactions,
    horizonDays,
    addDaysIso(todayIso, 1)
  );

  const projectedBuckets: CashFlowBucket[] = [];
  let runningOpening = getNetBalanceAsOf(todayIso);
  const [curY, curM] = todayIso.split('-').map(Number);

  for (let i = 1; i <= projectedMonthsAhead; i++) {
    const dt = new Date(Date.UTC(curY, curM - 1 + i, 1));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const bounds = getMonthBounds(key);

    let incomeMinor = 0;
    let expenseMinor = 0;
    let transferVolumeMinor = 0;

    for (const occ of upcoming) {
      if (occ.dueDate < bounds.startDate || occ.dueDate > bounds.endDate) continue;
      let amt = occ.rule.amountMinor;
      if (occ.rule.currency !== primaryCurrency) {
        const conv = convertMinorUnits(occ.rule.amountMinor, occ.rule.currency, primaryCurrency, rates);
        if (conv === null) {
          unconverted.add(occ.rule.currency);
          continue;
        }
        amt = conv;
      }
      if (occ.rule.type === 'income') incomeMinor += amt;
      else if (occ.rule.type === 'expense') expenseMinor += amt;
      else transferVolumeMinor += amt;
    }

    const netCashFlowMinor = incomeMinor - expenseMinor;
    const closingBalanceMinor = runningOpening + netCashFlowMinor;

    projectedBuckets.push({
      key,
      label: bounds.label.slice(0, 3) + ' ' + key.slice(2, 4),
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      openingBalanceMinor: runningOpening,
      incomeMinor,
      expenseMinor,
      transferVolumeMinor,
      netCashFlowMinor,
      closingBalanceMinor,
      isProjected: true,
    });

    runningOpening = closingBalanceMinor;
  }

  return {
    currency: primaryCurrency,
    historicalBuckets,
    projectedBuckets,
    unconvertedCurrencies: Array.from(unconverted),
  };
}
