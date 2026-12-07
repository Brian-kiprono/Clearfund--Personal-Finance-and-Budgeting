import Dexie, { type Table } from 'dexie';
import type {
  Account,
  AppNotification,
  BudgetAllocation,
  BudgetPeriod,
  Category,
  ExchangeRate,
  RecurringRule,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  UserSettings,
} from '@/src/types/finance';

export class ClearfundDatabase extends Dexie {
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  budgetPeriods!: Table<BudgetPeriod, string>;
  budgetAllocations!: Table<BudgetAllocation, string>;
  recurringRules!: Table<RecurringRule, string>;
  savingsGoals!: Table<SavingsGoal, string>;
  savingsContributions!: Table<SavingsContribution, string>;
  exchangeRates!: Table<ExchangeRate, string>;
  notifications!: Table<AppNotification, string>;
  settings!: Table<UserSettings, string>;

  constructor(name = 'clearfund_local_db') {
    super(name);
    this.version(1).stores({
      accounts: 'id, ownerId, type, currency, archived, deletedAt, updatedAt',
      categories: 'id, ownerId, kind, group, archived, sortOrder, deletedAt',
      transactions:
        'id, ownerId, date, type, accountId, destinationAccountId, categoryId, [recurringRuleId+recurringInstanceDate], deletedAt, updatedAt',
      budgetPeriods: 'id, ownerId, periodKey, periodType, startDate, deletedAt',
      budgetAllocations:
        'id, ownerId, budgetPeriodId, categoryId, [budgetPeriodId+categoryId], deletedAt',
      recurringRules: 'id, ownerId, nextDueDate, active, accountId, deletedAt',
      savingsGoals: 'id, ownerId, status, targetDate, deletedAt',
      savingsContributions: 'id, ownerId, goalId, accountId, date, deletedAt',
      exchangeRates: 'id, ownerId, [baseCurrency+quoteCurrency], effectiveDate, deletedAt',
      notifications: 'id, read, createdAt, kind',
      settings: 'id',
    });
  }
}

export const db = new ClearfundDatabase();
