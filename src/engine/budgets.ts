import { convertMinorUnits } from '@/src/engine/money';
import type {
  Account,
  BudgetAllocation,
  BudgetPeriod,
  Category,
  ExchangeRate,
  Transaction,
} from '@/src/types/finance';
import { calculateAccountBalanceMinor } from './balances';

export type EnvelopeStatus = 'healthy' | 'approaching' | 'overspent' | 'unallocated';

export interface CategoryBudgetSummary {
  category: Category;
  allocatedMinor: number;
  rolloverInMinor: number;
  spentMinor: number; // Net of refunds in this category & period
  availableMinor: number;
  overspentMinor: number;
  utilizationPct: number;
  status: EnvelopeStatus;
}

export interface PeriodBudgetSummary {
  period: BudgetPeriod;
  totalCashInBudgetAccountsMinor: number;
  totalAllocatedMinor: number;
  totalRolloverInMinor: number;
  totalSpentMinor: number;
  totalAvailableInEnvelopesMinor: number;
  totalOverspentMinor: number;
  readyToAssignMinor: number;
  unconvertedCurrencies: string[];
  categories: CategoryBudgetSummary[];
}

/**
 * Calculates net spending for a category within [startDate, endDate] in the period currency.
 * Expenses increase spent; refunds decrease spent. Transfers and adjustments are excluded.
 */
export function calculateCategoryNetSpentMinor(
  categoryId: string,
  transactions: readonly Transaction[],
  startDate: string,
  endDate: string,
  targetCurrency: string,
  rates: readonly ExchangeRate[]
): { spentMinor: number; unconvertedCurrencies: string[] } {
  let spentMinor = 0;
  const unconverted = new Set<string>();

  for (const tx of transactions) {
    if (tx.deletedAt) continue;
    if (tx.categoryId !== categoryId) continue;
    if (tx.date < startDate || tx.date > endDate) continue;
    if (tx.type !== 'expense' && tx.type !== 'refund') continue;

    let amountInTarget = tx.amountMinor;
    if (tx.currency !== targetCurrency) {
      const converted = convertMinorUnits(tx.amountMinor, tx.currency, targetCurrency, rates);
      if (converted === null) {
        unconverted.add(tx.currency);
        continue;
      }
      amountInTarget = converted;
    }

    if (tx.type === 'expense') {
      spentMinor += amountInTarget;
    } else if (tx.type === 'refund') {
      spentMinor -= amountInTarget;
    }
  }

  return { spentMinor, unconvertedCurrencies: Array.from(unconverted) };
}

/**
 * Computes rollover into a period from the immediately preceding period when rollover is enabled.
 * Rollover rules (documented for transparency):
 * - Positive remaining balance in an envelope carries forward as +rolloverInMinor.
 * - Negative (overspent) balance resets to 0 or carries forward only if negative rollover is desired;
 *   following YNAB's cash-budgeting discipline, positive balances roll over and overspending is
 *   absorbed by Ready-to-Assign rather than inflating future category debt, while clearly showing
 *   prior overspending.
 */
export function calculateRolloverFromPreviousPeriod(
  categoryId: string,
  prevPeriod: BudgetPeriod | null,
  prevAllocations: readonly BudgetAllocation[],
  transactions: readonly Transaction[],
  rates: readonly ExchangeRate[]
): number {
  if (!prevPeriod || !prevPeriod.rolloverEnabled) return 0;
  const prevAlloc = prevAllocations.find(
    (a) => !a.deletedAt && a.budgetPeriodId === prevPeriod.id && a.categoryId === categoryId
  );
  if (!prevAlloc) return 0;

  const { spentMinor } = calculateCategoryNetSpentMinor(
    categoryId,
    transactions,
    prevPeriod.startDate,
    prevPeriod.endDate,
    prevPeriod.currency,
    rates
  );
  const prevRemaining = prevAlloc.rolloverInMinor + prevAlloc.allocatedMinor - spentMinor;
  return Math.max(0, prevRemaining);
}

export function calculatePeriodBudgetSummary(params: {
  period: BudgetPeriod;
  previousPeriod: BudgetPeriod | null;
  categories: readonly Category[];
  allocations: readonly BudgetAllocation[];
  previousAllocations: readonly BudgetAllocation[];
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  rates: readonly ExchangeRate[];
  warningThresholdPct?: number;
}): PeriodBudgetSummary {
  const {
    period,
    previousPeriod,
    categories,
    allocations,
    previousAllocations,
    accounts,
    transactions,
    rates,
    warningThresholdPct = 80,
  } = params;

  const unconverted = new Set<string>();

  // 1. Sum cash held across active budget-eligible accounts
  let totalCashInBudgetAccountsMinor = 0;
  for (const acc of accounts) {
    if (acc.deletedAt || acc.archived || !acc.includeInBudget) continue;
    const bal = calculateAccountBalanceMinor(acc, transactions, period.endDate);
    if (acc.currency === period.currency) {
      totalCashInBudgetAccountsMinor += bal;
    } else {
      const converted = convertMinorUnits(bal, acc.currency, period.currency, rates);
      if (converted === null) {
        unconverted.add(acc.currency);
      } else {
        totalCashInBudgetAccountsMinor += converted;
      }
    }
  }

  // 2. Summarize each expense/savings category envelope
  const budgetCategories = categories
    .filter((c) => !c.deletedAt && !c.archived && c.kind !== 'income')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  let totalAllocatedMinor = 0;
  let totalRolloverInMinor = 0;
  let totalSpentMinor = 0;
  let totalAvailableInEnvelopesMinor = 0;
  let totalOverspentMinor = 0;

  const summaries: CategoryBudgetSummary[] = budgetCategories.map((cat) => {
    const alloc = allocations.find(
      (a) => !a.deletedAt && a.budgetPeriodId === period.id && a.categoryId === cat.id
    );
    const allocatedMinor = alloc?.allocatedMinor ?? 0;
    const rolloverInMinor =
      alloc?.rolloverInMinor && alloc.rolloverInMinor !== 0
        ? alloc.rolloverInMinor
        : calculateRolloverFromPreviousPeriod(
            cat.id,
            previousPeriod,
            previousAllocations,
            transactions,
            rates
          );

    const { spentMinor, unconvertedCurrencies } = calculateCategoryNetSpentMinor(
      cat.id,
      transactions,
      period.startDate,
      period.endDate,
      period.currency,
      rates
    );
    unconvertedCurrencies.forEach((c) => unconverted.add(c));

    const totalBudgeted = rolloverInMinor + allocatedMinor;
    const availableMinor = totalBudgeted - spentMinor;
    const overspentMinor = availableMinor < 0 ? Math.abs(availableMinor) : 0;

    let utilizationPct = 0;
    if (totalBudgeted > 0) {
      utilizationPct = Math.round((Math.max(0, spentMinor) / totalBudgeted) * 100);
    } else if (spentMinor > 0) {
      utilizationPct = 100;
    }

    let status: EnvelopeStatus = 'healthy';
    if (availableMinor < 0) {
      status = 'overspent';
    } else if (totalBudgeted === 0) {
      status = 'unallocated';
    } else if (utilizationPct >= warningThresholdPct) {
      status = 'approaching';
    }

    totalAllocatedMinor += allocatedMinor;
    totalRolloverInMinor += rolloverInMinor;
    totalSpentMinor += spentMinor;
    totalAvailableInEnvelopesMinor += Math.max(0, availableMinor);
    totalOverspentMinor += overspentMinor;

    return {
      category: cat,
      allocatedMinor,
      rolloverInMinor,
      spentMinor,
      availableMinor,
      overspentMinor,
      utilizationPct,
      status,
    };
  });

  // Ready to Assign = Budgeted Cash on hand minus (Allocated + Rollover)
  // Note: When money is spent from an account, both cash on hand and available envelope shrink together,
  // so Ready to Assign stays invariant to categorized spending, reflecting true unallocated money!
  const netEnvelopeRemainingPlusSpent = totalAllocatedMinor + totalRolloverInMinor;
  const readyToAssignMinor =
    totalCashInBudgetAccountsMinor - (netEnvelopeRemainingPlusSpent - totalSpentMinor);

  return {
    period,
    totalCashInBudgetAccountsMinor,
    totalAllocatedMinor,
    totalRolloverInMinor,
    totalSpentMinor,
    totalAvailableInEnvelopesMinor,
    totalOverspentMinor,
    readyToAssignMinor,
    unconvertedCurrencies: Array.from(unconverted),
    categories: summaries,
  };
}
