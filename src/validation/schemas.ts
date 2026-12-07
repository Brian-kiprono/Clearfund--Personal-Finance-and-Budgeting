import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const isoDateSchema = z
  .string()
  .regex(isoDateRegex, 'Date must be in YYYY-MM-DD format')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }, 'Invalid calendar date');

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(3)
  .max(3);

export const accountTypeSchema = z.enum([
  'cash',
  'checking',
  'savings',
  'mobile_money',
  'credit_card',
  'other',
]);

export const accountInputSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(80),
  type: accountTypeSchema,
  provider: z.string().trim().max(80).default(''),
  currency: currencyCodeSchema,
  openingBalanceMinor: z.number().int().min(-1_000_000_000_000).max(1_000_000_000_000),
  openingBalanceDate: isoDateSchema,
  includeInBudget: z.boolean().default(true),
  notes: z.string().trim().max(500).default(''),
});

export const categoryKindSchema = z.enum(['expense', 'income', 'savings']);
export const categoryGroupSchema = z.enum([
  'essentials',
  'lifestyle',
  'obligations',
  'savings',
  'income',
  'other',
]);

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  kind: categoryKindSchema,
  group: categoryGroupSchema,
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color'),
});

export const transactionTypeSchema = z.enum([
  'income',
  'expense',
  'transfer',
  'refund',
  'adjustment',
]);

export const transactionInputSchema = z
  .object({
    type: transactionTypeSchema,
    amountMinor: z
      .number()
      .int('Amount must be an integer minor unit')
      .positive('Amount must be greater than zero')
      .max(1_000_000_000_000),
    currency: currencyCodeSchema,
    accountId: z.string().min(1, 'Account is required'),
    destinationAccountId: z.string().nullable().default(null),
    destinationAmountMinor: z.number().int().positive().nullable().default(null),
    destinationCurrency: currencyCodeSchema.nullable().default(null),
    exchangeRateUsed: z.string().nullable().default(null),
    adjustmentDirection: z.enum(['increase', 'decrease']).nullable().default(null),
    categoryId: z.string().nullable().default(null),
    date: isoDateSchema,
    description: z.string().trim().min(1, 'Description is required').max(140),
    payee: z.string().trim().max(100).default(''),
    notes: z.string().trim().max(500).default(''),
    tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
    recurringRuleId: z.string().nullable().default(null),
    recurringInstanceDate: isoDateSchema.nullable().default(null),
    goalId: z.string().nullable().default(null),
    cleared: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'transfer') {
      if (!data.destinationAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destinationAccountId'],
          message: 'Destination account is required for transfers',
        });
      }
      if (data.destinationAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['destinationAccountId'],
          message: 'Source and destination accounts must be different',
        });
      }
    }
    if (data.type === 'adjustment' && !data.adjustmentDirection) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['adjustmentDirection'],
        message: 'Adjustment direction is required',
      });
    }
    if ((data.type === 'expense' || data.type === 'income' || data.type === 'refund') && !data.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'Please select a category',
      });
    }
  });

export const recurringRuleInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(100),
  type: z.enum(['expense', 'income', 'transfer']),
  amountMinor: z.number().int().positive('Amount must be greater than zero'),
  currency: currencyCodeSchema,
  accountId: z.string().min(1, 'Account is required'),
  destinationAccountId: z.string().nullable().default(null),
  categoryId: z.string().nullable().default(null),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'annually', 'custom']),
  intervalDays: z.number().int().min(1).max(3650).nullable().default(null),
  startDate: isoDateSchema,
  nextDueDate: isoDateSchema,
  endDate: isoDateSchema.nullable().default(null),
  reminderDaysBefore: z.number().int().min(0).max(60).default(3),
  active: z.boolean().default(true),
  payee: z.string().trim().max(100).default(''),
  notes: z.string().trim().max(500).default(''),
});

export const savingsGoalInputSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required').max(80),
  targetAmountMinor: z.number().int().positive('Target amount must be greater than zero'),
  currency: currencyCodeSchema,
  targetDate: isoDateSchema.nullable().default(null),
  fundingAccountId: z.string().nullable().default(null),
  description: z.string().trim().max(400).default(''),
  status: z.enum(['active', 'completed', 'paused']).default('active'),
});

export const savingsContributionInputSchema = z.object({
  goalId: z.string().min(1),
  accountId: z.string().min(1, 'Select an account'),
  kind: z.enum(['deposit', 'withdrawal']),
  amountMinor: z.number().int().positive('Amount must be greater than zero'),
  currency: currencyCodeSchema,
  date: isoDateSchema,
  notes: z.string().trim().max(300).default(''),
});

export const exchangeRateInputSchema = z
  .object({
    baseCurrency: currencyCodeSchema,
    quoteCurrency: currencyCodeSchema,
    rate: z.number().positive('Exchange rate must be positive').max(1_000_000),
    effectiveDate: isoDateSchema,
  })
  .refine((d) => d.baseCurrency !== d.quoteCurrency, {
    message: 'Base and quote currencies must differ',
    path: ['quoteCurrency'],
  });

const syncFieldsShape = {
  ownerId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
  syncStatus: z.enum(['local', 'pending', 'synced', 'conflict']),
  version: z.number().int().nonnegative(),
};

export const workspaceBackupSchema = z.object({
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string(),
  app: z.string(),
  data: z.object({
    accounts: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        type: accountTypeSchema,
        provider: z.string(),
        currency: currencyCodeSchema,
        openingBalanceMinor: z.number().int(),
        openingBalanceDate: isoDateSchema,
        archived: z.boolean(),
        includeInBudget: z.boolean(),
        notes: z.string(),
        reconciledAt: z.string().nullable(),
        reconciledBalanceMinor: z.number().int().nullable(),
        ...syncFieldsShape,
      })
    ),
    categories: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        kind: categoryKindSchema,
        group: categoryGroupSchema,
        color: z.string(),
        isSystem: z.boolean(),
        archived: z.boolean(),
        sortOrder: z.number().int(),
        ...syncFieldsShape,
      })
    ),
    transactions: z.array(
      z.object({
        id: z.string(),
        type: transactionTypeSchema,
        amountMinor: z.number().int().nonnegative(),
        currency: currencyCodeSchema,
        accountId: z.string(),
        destinationAccountId: z.string().nullable(),
        destinationAmountMinor: z.number().int().nullable(),
        destinationCurrency: currencyCodeSchema.nullable(),
        exchangeRateUsed: z.string().nullable(),
        adjustmentDirection: z.enum(['increase', 'decrease']).nullable(),
        categoryId: z.string().nullable(),
        date: isoDateSchema,
        description: z.string(),
        payee: z.string(),
        notes: z.string(),
        tags: z.array(z.string()),
        recurringRuleId: z.string().nullable(),
        recurringInstanceDate: isoDateSchema.nullable(),
        goalId: z.string().nullable(),
        cleared: z.boolean(),
        reconciled: z.boolean(),
        ...syncFieldsShape,
      })
    ),
    budgetPeriods: z.array(
      z.object({
        id: z.string(),
        periodType: z.enum(['monthly', 'weekly', 'custom']),
        periodKey: z.string(),
        label: z.string(),
        startDate: isoDateSchema,
        endDate: isoDateSchema,
        currency: currencyCodeSchema,
        rolloverEnabled: z.boolean(),
        notes: z.string(),
        ...syncFieldsShape,
      })
    ),
    budgetAllocations: z.array(
      z.object({
        id: z.string(),
        budgetPeriodId: z.string(),
        categoryId: z.string(),
        allocatedMinor: z.number().int().nonnegative(),
        rolloverInMinor: z.number().int(),
        notes: z.string(),
        ...syncFieldsShape,
      })
    ),
    recurringRules: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        type: z.enum(['expense', 'income', 'transfer']),
        amountMinor: z.number().int().positive(),
        currency: currencyCodeSchema,
        accountId: z.string(),
        destinationAccountId: z.string().nullable(),
        categoryId: z.string().nullable(),
        frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'annually', 'custom']),
        intervalDays: z.number().int().nullable(),
        startDate: isoDateSchema,
        nextDueDate: isoDateSchema,
        endDate: isoDateSchema.nullable(),
        reminderDaysBefore: z.number().int().nonnegative(),
        active: z.boolean(),
        payee: z.string(),
        notes: z.string(),
        lastPaidDate: isoDateSchema.nullable(),
        ...syncFieldsShape,
      })
    ),
    savingsGoals: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        targetAmountMinor: z.number().int().positive(),
        currency: currencyCodeSchema,
        targetDate: isoDateSchema.nullable(),
        fundingAccountId: z.string().nullable(),
        description: z.string(),
        status: z.enum(['active', 'completed', 'paused']),
        ...syncFieldsShape,
      })
    ),
    savingsContributions: z.array(
      z.object({
        id: z.string(),
        goalId: z.string(),
        accountId: z.string(),
        kind: z.enum(['deposit', 'withdrawal']),
        amountMinor: z.number().int().positive(),
        currency: currencyCodeSchema,
        date: isoDateSchema,
        notes: z.string(),
        ...syncFieldsShape,
      })
    ),
    exchangeRates: z.array(
      z.object({
        id: z.string(),
        baseCurrency: currencyCodeSchema,
        quoteCurrency: currencyCodeSchema,
        rate: z.number().positive(),
        source: z.literal('manual'),
        effectiveDate: isoDateSchema,
        ...syncFieldsShape,
      })
    ),
    settings: z.object({
      id: z.string(),
      ownerId: z.string(),
      displayName: z.string(),
      email: z.string(),
      primaryCurrency: currencyCodeSchema,
      locale: z.string(),
      dateFormat: z.enum(['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD MMM YYYY']),
      numberFormat: z.enum(['standard', 'compact']),
      theme: z.enum(['light', 'dark', 'system']),
      budgetDefaultPeriod: z.enum(['monthly', 'weekly']),
      budgetRolloverDefault: z.boolean(),
      budgetWarningThresholdPct: z.number().min(10).max(100),
      notificationsEnabled: z.boolean(),
      upcomingBillDaysAhead: z.number().int().min(1).max(60),
      browserNotificationsPermitted: z.boolean(),
      hasCompletedOnboarding: z.boolean(),
      updatedAt: z.string(),
    }),
  }),
});
