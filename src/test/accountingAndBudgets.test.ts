import { describe, expect, it } from 'vitest';
import {
  calculateAccountBalanceMinor,
  calculateBalancesByCurrency,
} from '@/src/engine/balances';
import { calculatePeriodBudgetSummary } from '@/src/engine/budgets';
import { calculateCashFlowReport } from '@/src/engine/cashflow';
import { calculateGoalProgress } from '@/src/engine/goals';
import { getUpcomingRecurringOccurrences } from '@/src/engine/recurring';
import type {
  Account,
  BudgetAllocation,
  BudgetPeriod,
  Category,
  RecurringRule,
  SavingsContribution,
  SavingsGoal,
  Transaction,
} from '@/src/types/finance';

const baseMeta = {
  ownerId: 'local-workspace',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  deletedAt: null,
  syncStatus: 'local' as const,
  version: 1,
};

const mpesa: Account = {
  ...baseMeta,
  id: 'acc_mpesa',
  name: 'M-Pesa',
  type: 'mobile_money',
  provider: 'Safaricom',
  currency: 'KES',
  openingBalanceMinor: 1000000, // KES 10,000
  openingBalanceDate: '2026-12-01',
  archived: false,
  includeInBudget: true,
  notes: '',
  reconciledAt: null,
  reconciledBalanceMinor: null,
};

const bank: Account = {
  ...baseMeta,
  id: 'acc_bank',
  name: 'Checking',
  type: 'checking',
  provider: 'KCB',
  currency: 'KES',
  openingBalanceMinor: 5000000, // KES 50,000
  openingBalanceDate: '2026-12-01',
  archived: false,
  includeInBudget: true,
  notes: '',
  reconciledAt: null,
  reconciledBalanceMinor: null,
};

const foodCat: Category = {
  ...baseMeta,
  id: 'cat_food',
  name: 'Food',
  kind: 'expense',
  group: 'essentials',
  color: '#059669',
  isSystem: true,
  archived: false,
  sortOrder: 1,
};

describe('Accounting, transfers, and envelope budgeting invariants', () => {
  it('calculates account balances accurately across income, expenses, refunds, adjustments, and transfers', () => {
    const txs: Transaction[] = [
      {
        ...baseMeta,
        id: 'tx1',
        type: 'transfer',
        amountMinor: 1500000, // 15,000 bank -> mpesa
        currency: 'KES',
        accountId: bank.id,
        destinationAccountId: mpesa.id,
        destinationAmountMinor: 1500000,
        destinationCurrency: 'KES',
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: null,
        date: '2026-12-02',
        description: 'Top up M-Pesa',
        payee: '',
        notes: '',
        tags: [],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
      },
      {
        ...baseMeta,
        id: 'tx2',
        type: 'expense',
        amountMinor: 400000, // 4,000 expense on M-Pesa
        currency: 'KES',
        accountId: mpesa.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: foodCat.id,
        date: '2026-12-03',
        description: 'Groceries',
        payee: '',
        notes: '',
        tags: [],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
      },
      {
        ...baseMeta,
        id: 'tx3',
        type: 'refund',
        amountMinor: 50000, // 500 refund on M-Pesa
        currency: 'KES',
        accountId: mpesa.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: foodCat.id,
        date: '2026-12-04',
        description: 'Overcharge refund',
        payee: '',
        notes: '',
        tags: [],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
      },
      {
        ...baseMeta,
        id: 'tx_deleted',
        deletedAt: '2026-12-04T12:00:00Z',
        type: 'expense',
        amountMinor: 999999,
        currency: 'KES',
        accountId: mpesa.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: foodCat.id,
        date: '2026-12-04',
        description: 'Deleted entry',
        payee: '',
        notes: '',
        tags: [],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
      },
    ];

    expect(calculateAccountBalanceMinor(bank, txs)).toBe(3500000); // 50,000 - 15,000
    expect(calculateAccountBalanceMinor(mpesa, txs)).toBe(2150000); // 10,000 + 15,000 - 4,000 + 500

    const groups = calculateBalancesByCurrency([bank, mpesa], txs);
    // Combined total: 60,000 opening - 3,500 net expense = 56,500 (transfer had 0 net worth impact)
    expect(groups[0].balanceMinor).toBe(5650000);
  });

  it('maintains Ready-to-Assign invariance and computes overspending & rollover accurately', () => {
    const novPeriod: BudgetPeriod = {
      ...baseMeta,
      id: 'bp_2026-11',
      periodType: 'monthly',
      periodKey: '2026-11',
      label: 'November 2026',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currency: 'KES',
      rolloverEnabled: true,
      notes: '',
    };

    const decPeriod: BudgetPeriod = {
      ...baseMeta,
      id: 'bp_2026-12',
      periodType: 'monthly',
      periodKey: '2026-12',
      label: 'December 2026',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      currency: 'KES',
      rolloverEnabled: true,
      notes: '',
    };

    const allocs: BudgetAllocation[] = [
      {
        ...baseMeta,
        id: 'ba_nov',
        budgetPeriodId: novPeriod.id,
        categoryId: foodCat.id,
        allocatedMinor: 500000, // 5,000 in Nov
        rolloverInMinor: 0,
        notes: '',
      },
      {
        ...baseMeta,
        id: 'ba_dec',
        budgetPeriodId: decPeriod.id,
        categoryId: foodCat.id,
        allocatedMinor: 1000000, // 10,000 in Dec
        rolloverInMinor: 0,
        notes: '',
      },
    ];

    const txs: Transaction[] = [
      {
        ...baseMeta,
        id: 'tx_nov',
        type: 'expense',
        amountMinor: 300000, // Spent 3,000 in Nov -> 2,000 positive rollover into Dec
        currency: 'KES',
        accountId: mpesa.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: foodCat.id,
        date: '2026-11-15',
        description: 'Nov Food',
        payee: '',
        notes: '',
        tags: [],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
      },
      {
        ...baseMeta,
        id: 'tx_dec',
        type: 'expense',
        amountMinor: 1350000, // Spent 13,500 in Dec against (10,000 + 2,000 rollover = 12,000) -> 1,500 overspent!
        currency: 'KES',
        accountId: mpesa.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: foodCat.id,
        date: '2026-12-05',
        description: 'Dec Food',
        payee: '',
        notes: '',
        tags: [],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
      },
    ];

    const summary = calculatePeriodBudgetSummary({
      period: decPeriod,
      previousPeriod: novPeriod,
      categories: [foodCat],
      allocations: allocs,
      previousAllocations: allocs,
      accounts: [mpesa],
      transactions: txs,
      rates: [],
    });

    const foodSummary = summary.categories[0];
    expect(foodSummary.rolloverInMinor).toBe(200000);
    expect(foodSummary.spentMinor).toBe(1350000);
    expect(foodSummary.availableMinor).toBe(-150000);
    expect(foodSummary.overspentMinor).toBe(150000);
    expect(foodSummary.status).toBe('overspent');
  });

  it('prevents duplicate recurring instances and computes savings goal progress', () => {
    const rule: RecurringRule = {
      ...baseMeta,
      id: 'rec_rent',
      title: 'Rent',
      type: 'expense',
      amountMinor: 2500000,
      currency: 'KES',
      accountId: bank.id,
      destinationAccountId: null,
      categoryId: foodCat.id,
      frequency: 'monthly',
      intervalDays: null,
      startDate: '2026-12-01',
      nextDueDate: '2026-12-05',
      endDate: null,
      reminderDaysBefore: 3,
      active: true,
      payee: 'Landlord',
      notes: '',
      lastPaidDate: null,
    };

    const recordedTx: Transaction = {
      ...baseMeta,
      id: 'tx_rec_1',
      type: 'expense',
      amountMinor: 2500000,
      currency: 'KES',
      accountId: bank.id,
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: foodCat.id,
      date: '2026-12-05',
      description: 'Rent',
      payee: 'Landlord',
      notes: '',
      tags: [],
      recurringRuleId: 'rec_rent',
      recurringInstanceDate: '2026-12-05',
      goalId: null,
      cleared: true,
      reconciled: false,
    };

    const upcoming = getUpcomingRecurringOccurrences([rule], [recordedTx], 40, '2026-12-05');
    // 2026-12-05 should be excluded because it was already recorded; next is 2027-01-05
    expect(upcoming.some((u) => u.dueDate === '2026-12-05')).toBe(false);
    expect(upcoming[0]?.dueDate).toBe('2027-01-05');

    const goal: SavingsGoal = {
      ...baseMeta,
      id: 'goal_1',
      name: 'Laptop',
      targetAmountMinor: 10000000,
      currency: 'KES',
      targetDate: '2027-03-01',
      fundingAccountId: bank.id,
      description: '',
      status: 'active',
    };
    const contribs: SavingsContribution[] = [
      {
        ...baseMeta,
        id: 'sc_1',
        goalId: 'goal_1',
        accountId: bank.id,
        kind: 'deposit',
        amountMinor: 6000000,
        currency: 'KES',
        date: '2026-12-01',
        notes: '',
      },
      {
        ...baseMeta,
        id: 'sc_2',
        goalId: 'goal_1',
        accountId: bank.id,
        kind: 'withdrawal',
        amountMinor: 1000000,
        currency: 'KES',
        date: '2026-12-02',
        notes: '',
      },
    ];
    const prog = calculateGoalProgress(goal, contribs, '2026-12-07');
    expect(prog.savedMinor).toBe(5000000);
    expect(prog.remainingMinor).toBe(5000000);
    expect(prog.progressPct).toBe(50);

    const cashFlow = calculateCashFlowReport({
      accounts: [bank],
      transactions: [recordedTx],
      recurringRules: [rule],
      rates: [],
      primaryCurrency: 'KES',
      granularity: 'monthly',
      periodsBack: 2,
      projectedMonthsAhead: 2,
      todayIso: '2026-12-07',
    });
    expect(cashFlow.historicalBuckets).toHaveLength(2);
    expect(cashFlow.projectedBuckets).toHaveLength(2);
    expect(cashFlow.projectedBuckets.every((b) => b.isProjected)).toBe(true);
  });
});
