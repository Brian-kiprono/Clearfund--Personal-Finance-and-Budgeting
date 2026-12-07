import { DEFAULT_CURRENCY_CODE, DEFAULT_LOCALE } from '@/src/config/currencies';
import { getCurrentMonthKey, getMonthBounds } from '@/src/engine/dates';
import type {
  Account,
  BudgetAllocation,
  BudgetPeriod,
  Category,
  RecurringRule,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  UserSettings,
} from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import type { ClearfundDatabase } from './dexieDb';

export const LOCAL_OWNER_ID = 'local-workspace';

export function buildDefaultSettings(ownerId = LOCAL_OWNER_ID): UserSettings {
  return {
    id: 'default',
    ownerId,
    displayName: 'Local Workspace',
    email: '',
    primaryCurrency: DEFAULT_CURRENCY_CODE,
    locale: DEFAULT_LOCALE,
    dateFormat: 'DD MMM YYYY',
    numberFormat: 'standard',
    theme: 'system',
    budgetDefaultPeriod: 'monthly',
    budgetRolloverDefault: true,
    budgetWarningThresholdPct: 80,
    notificationsEnabled: true,
    upcomingBillDaysAhead: 7,
    browserNotificationsPermitted: false,
    hasCompletedOnboarding: false,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDefaultCategories(ownerId = LOCAL_OWNER_ID): Category[] {
  const now = new Date().toISOString();
  const base = {
    ownerId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local' as const,
    version: 1,
    isSystem: true,
    archived: false,
  };

  const defs: Array<{
    id: string;
    name: string;
    kind: Category['kind'];
    group: Category['group'];
    color: string;
  }> = [
    { id: 'cat_housing', name: 'Housing & Rent', kind: 'expense', group: 'essentials', color: '#2563EB' },
    { id: 'cat_food', name: 'Food & Groceries', kind: 'expense', group: 'essentials', color: '#059669' },
    { id: 'cat_transport', name: 'Transportation', kind: 'expense', group: 'essentials', color: '#0284C7' },
    { id: 'cat_utilities', name: 'Utilities & Internet', kind: 'expense', group: 'essentials', color: '#0D9488' },
    { id: 'cat_healthcare', name: 'Healthcare', kind: 'expense', group: 'essentials', color: '#DC2626' },
    { id: 'cat_education', name: 'Education', kind: 'expense', group: 'obligations', color: '#4F46E5' },
    { id: 'cat_debt', name: 'Debt Repayment', kind: 'expense', group: 'obligations', color: '#B45309' },
    { id: 'cat_entertainment', name: 'Entertainment', kind: 'expense', group: 'lifestyle', color: '#7C3AED' },
    { id: 'cat_shopping', name: 'Shopping', kind: 'expense', group: 'lifestyle', color: '#DB2777' },
    { id: 'cat_personal', name: 'Personal Care', kind: 'expense', group: 'lifestyle', color: '#9333EA' },
    { id: 'cat_other_expense', name: 'Other Expenses', kind: 'expense', group: 'other', color: '#64748B' },
    { id: 'cat_emergency', name: 'Emergency Fund', kind: 'savings', group: 'savings', color: '#16A34A' },
    { id: 'cat_savings', name: 'General Savings', kind: 'savings', group: 'savings', color: '#0F766E' },
    { id: 'cat_salary', name: 'Salary & Wages', kind: 'income', group: 'income', color: '#15803D' },
    { id: 'cat_freelance', name: 'Freelance & Business', kind: 'income', group: 'income', color: '#047857' },
    { id: 'cat_other_income', name: 'Gifts & Other Income', kind: 'income', group: 'income', color: '#0D9488' },
  ];

  return defs.map((d, index) => ({
    ...base,
    ...d,
    sortOrder: index + 1,
  }));
}

export async function ensureWorkspaceInitialized(database: ClearfundDatabase): Promise<void> {
  await database.transaction(
    'rw',
    [database.settings, database.categories, database.budgetPeriods],
    async () => {
      const existingSettings = await database.settings.get('default');
      if (!existingSettings) {
        await database.settings.put(buildDefaultSettings());
      }

      const categoryCount = await database.categories.count();
      if (categoryCount === 0) {
        await database.categories.bulkPut(buildDefaultCategories());
      }

      const monthKey = getCurrentMonthKey();
      const existingPeriod = await database.budgetPeriods
        .where('periodKey')
        .equals(monthKey)
        .first();
      if (!existingPeriod) {
        const bounds = getMonthBounds(monthKey);
        const now = new Date().toISOString();
        const period: BudgetPeriod = {
          id: `bp_${monthKey}`,
          ownerId: LOCAL_OWNER_ID,
          periodType: 'monthly',
          periodKey: monthKey,
          label: bounds.label,
          startDate: bounds.startDate,
          endDate: bounds.endDate,
          currency: existingSettings?.primaryCurrency ?? DEFAULT_CURRENCY_CODE,
          rolloverEnabled: existingSettings?.budgetRolloverDefault ?? true,
          notes: '',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };
        await database.budgetPeriods.put(period);
      }
    }
  );
}

/**
 * Optional, explicitly triggered sample dataset for exploration.
 * Never seeded automatically on first launch.
 */
export async function seedOptionalExampleDataset(database: ClearfundDatabase): Promise<void> {
  const now = new Date().toISOString();
  const monthKey = getCurrentMonthKey();
  const bounds = getMonthBounds(monthKey);
  const yearMonth = monthKey;

  const meta = {
    ownerId: LOCAL_OWNER_ID,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local' as const,
    version: 1,
  };

  const mpesaAcc: Account = {
    ...meta,
    id: createStableId('acc'),
    name: 'M-Pesa Wallet (Example)',
    type: 'mobile_money',
    provider: 'Safaricom M-Pesa (Manual)',
    currency: 'KES',
    openingBalanceMinor: 1850000, // KES 18,500.00
    openingBalanceDate: `${yearMonth}-01`,
    archived: false,
    includeInBudget: true,
    notes: 'Example mobile money account — tracked manually.',
    reconciledAt: null,
    reconciledBalanceMinor: null,
  };

  const bankAcc: Account = {
    ...meta,
    id: createStableId('acc'),
    name: 'KCB Checking (Example)',
    type: 'checking',
    provider: 'KCB Bank',
    currency: 'KES',
    openingBalanceMinor: 9200000, // KES 92,000.00
    openingBalanceDate: `${yearMonth}-01`,
    archived: false,
    includeInBudget: true,
    notes: 'Example primary checking account.',
    reconciledAt: null,
    reconciledBalanceMinor: null,
  };

  const savingsAcc: Account = {
    ...meta,
    id: createStableId('acc'),
    name: 'Emergency Reserve (Example)',
    type: 'savings',
    provider: 'Money Market Fund',
    currency: 'KES',
    openingBalanceMinor: 15000000, // KES 150,000.00
    openingBalanceDate: `${yearMonth}-01`,
    archived: false,
    includeInBudget: false,
    notes: 'Example off-budget reserve.',
    reconciledAt: null,
    reconciledBalanceMinor: null,
  };

  const txs: Transaction[] = [
    {
      ...meta,
      id: createStableId('tx'),
      type: 'income',
      amountMinor: 11500000,
      currency: 'KES',
      accountId: bankAcc.id,
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: 'cat_salary',
      date: `${yearMonth}-01`,
      description: 'Monthly Net Salary (Example)',
      payee: 'Employer Ltd',
      notes: 'Sample income entry',
      tags: ['example', 'salary'],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
    },
    {
      ...meta,
      id: createStableId('tx'),
      type: 'expense',
      amountMinor: 3500000,
      currency: 'KES',
      accountId: bankAcc.id,
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: 'cat_housing',
      date: `${yearMonth}-03`,
      description: 'Apartment Rent (Example)',
      payee: 'Kilimani Residences',
      notes: '',
      tags: ['example', 'rent'],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
    },
    {
      ...meta,
      id: createStableId('tx'),
      type: 'transfer',
      amountMinor: 2500000,
      currency: 'KES',
      accountId: bankAcc.id,
      destinationAccountId: mpesaAcc.id,
      destinationAmountMinor: 2500000,
      destinationCurrency: 'KES',
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: null,
      date: `${yearMonth}-04`,
      description: 'Top up M-Pesa for daily spend (Example)',
      payee: 'Self Transfer',
      notes: '',
      tags: ['example'],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
    },
    {
      ...meta,
      id: createStableId('tx'),
      type: 'expense',
      amountMinor: 645000,
      currency: 'KES',
      accountId: mpesaAcc.id,
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: 'cat_food',
      date: `${yearMonth}-05`,
      description: 'Weekly Groceries (Example)',
      payee: 'Naivas Supermarket',
      notes: '',
      tags: ['example', 'groceries'],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
    },
    {
      ...meta,
      id: createStableId('tx'),
      type: 'expense',
      amountMinor: 420000,
      currency: 'KES',
      accountId: mpesaAcc.id,
      destinationAccountId: null,
      destinationAmountMinor: null,
      destinationCurrency: null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: 'cat_utilities',
      date: `${yearMonth}-06`,
      description: 'Fiber Internet & Power Tokens (Example)',
      payee: 'Safaricom Home / KPLC',
      notes: '',
      tags: ['example'],
      recurringRuleId: null,
      recurringInstanceDate: null,
      goalId: null,
      cleared: true,
      reconciled: false,
    },
  ];

  const period: BudgetPeriod = {
    ...meta,
    id: `bp_${monthKey}`,
    periodType: 'monthly',
    periodKey: monthKey,
    label: bounds.label,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    currency: 'KES',
    rolloverEnabled: true,
    notes: '',
  };

  const allocations: BudgetAllocation[] = [
    { ...meta, id: `ba_${period.id}_cat_housing`, budgetPeriodId: period.id, categoryId: 'cat_housing', allocatedMinor: 3500000, rolloverInMinor: 0, notes: '' },
    { ...meta, id: `ba_${period.id}_cat_food`, budgetPeriodId: period.id, categoryId: 'cat_food', allocatedMinor: 2200000, rolloverInMinor: 0, notes: '' },
    { ...meta, id: `ba_${period.id}_cat_transport`, budgetPeriodId: period.id, categoryId: 'cat_transport', allocatedMinor: 1200000, rolloverInMinor: 0, notes: '' },
    { ...meta, id: `ba_${period.id}_cat_utilities`, budgetPeriodId: period.id, categoryId: 'cat_utilities', allocatedMinor: 850000, rolloverInMinor: 0, notes: '' },
    { ...meta, id: `ba_${period.id}_cat_emergency`, budgetPeriodId: period.id, categoryId: 'cat_emergency', allocatedMinor: 1500000, rolloverInMinor: 0, notes: '' },
  ];

  const recurring: RecurringRule = {
    ...meta,
    id: createStableId('rec'),
    title: 'Home Fiber Internet (Example)',
    type: 'expense',
    amountMinor: 300000,
    currency: 'KES',
    accountId: mpesaAcc.id,
    destinationAccountId: null,
    categoryId: 'cat_utilities',
    frequency: 'monthly',
    intervalDays: null,
    startDate: `${yearMonth}-01`,
    nextDueDate: `${yearMonth}-25`,
    endDate: null,
    reminderDaysBefore: 5,
    active: true,
    payee: 'Safaricom Fiber',
    notes: 'Example recurring bill',
    lastPaidDate: null,
  };

  const goal: SavingsGoal = {
    ...meta,
    id: createStableId('goal'),
    name: '6-Month Emergency Fund (Example)',
    targetAmountMinor: 30000000,
    currency: 'KES',
    targetDate: null,
    fundingAccountId: savingsAcc.id,
    description: 'Example savings target for household resilience.',
    status: 'active',
  };

  const contrib: SavingsContribution = {
    ...meta,
    id: createStableId('sc'),
    goalId: goal.id,
    accountId: savingsAcc.id,
    kind: 'deposit',
    amountMinor: 15000000,
    currency: 'KES',
    date: `${yearMonth}-02`,
    notes: 'Initial reserve allocation (Example)',
  };

  await database.transaction(
    'rw',
    [
      database.accounts,
      database.transactions,
      database.budgetPeriods,
      database.budgetAllocations,
      database.recurringRules,
      database.savingsGoals,
      database.savingsContributions,
    ],
    async () => {
      await database.accounts.bulkPut([mpesaAcc, bankAcc, savingsAcc]);
      await database.transactions.bulkPut(txs);
      await database.budgetPeriods.put(period);
      await database.budgetAllocations.bulkPut(allocations);
      await database.recurringRules.put(recurring);
      await database.savingsGoals.put(goal);
      await database.savingsContributions.put(contrib);
    }
  );
}
