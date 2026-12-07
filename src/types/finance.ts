import type { NavSection } from '@/src/config/navigation';

export type SyncStatus = 'local' | 'pending' | 'synced' | 'conflict';

export interface SyncMetadata {
  ownerId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
  version: number;
}

export type AccountType =
  | 'cash'
  | 'checking'
  | 'savings'
  | 'mobile_money'
  | 'credit_card'
  | 'other';

export interface Account extends SyncMetadata {
  id: string;
  name: string;
  type: AccountType;
  provider: string;
  currency: string;
  openingBalanceMinor: number;
  openingBalanceDate: string; // YYYY-MM-DD
  archived: boolean;
  includeInBudget: boolean;
  notes: string;
  reconciledAt: string | null;
  reconciledBalanceMinor: number | null;
}

export type CategoryKind = 'expense' | 'income' | 'savings';

export type CategoryGroup =
  | 'essentials'
  | 'lifestyle'
  | 'obligations'
  | 'savings'
  | 'income'
  | 'other';

export interface Category extends SyncMetadata {
  id: string;
  name: string;
  kind: CategoryKind;
  group: CategoryGroup;
  color: string;
  isSystem: boolean;
  archived: boolean;
  sortOrder: number;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'refund'
  | 'adjustment';

export type AdjustmentDirection = 'increase' | 'decrease';

export interface Transaction extends SyncMetadata {
  id: string;
  type: TransactionType;
  amountMinor: number; // Always non-negative integer in minor units of `currency`
  currency: string;
  accountId: string;
  destinationAccountId: string | null;
  destinationAmountMinor: number | null;
  destinationCurrency: string | null;
  exchangeRateUsed: string | null;
  adjustmentDirection: AdjustmentDirection | null;
  categoryId: string | null;
  date: string; // YYYY-MM-DD
  description: string;
  payee: string;
  notes: string;
  tags: string[];
  recurringRuleId: string | null;
  recurringInstanceDate: string | null; // YYYY-MM-DD for duplicate prevention
  goalId: string | null;
  cleared: boolean;
  reconciled: boolean;
}

export type BudgetPeriodType = 'monthly' | 'weekly' | 'custom';

export interface BudgetPeriod extends SyncMetadata {
  id: string;
  periodType: BudgetPeriodType;
  periodKey: string; // e.g., '2026-12' or '2026-W49' or 'custom-...'
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  currency: string;
  rolloverEnabled: boolean;
  notes: string;
}

export interface BudgetAllocation extends SyncMetadata {
  id: string;
  budgetPeriodId: string;
  categoryId: string;
  allocatedMinor: number;
  rolloverInMinor: number;
  notes: string;
}

export type RecurrenceFrequency =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'annually'
  | 'custom';

export interface RecurringRule extends SyncMetadata {
  id: string;
  title: string;
  type: 'expense' | 'income' | 'transfer';
  amountMinor: number;
  currency: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  frequency: RecurrenceFrequency;
  intervalDays: number | null;
  startDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  endDate: string | null;
  reminderDaysBefore: number;
  active: boolean;
  payee: string;
  notes: string;
  lastPaidDate: string | null;
}

export type GoalStatus = 'active' | 'completed' | 'paused';

export interface SavingsGoal extends SyncMetadata {
  id: string;
  name: string;
  targetAmountMinor: number;
  currency: string;
  targetDate: string | null;
  fundingAccountId: string | null;
  description: string;
  status: GoalStatus;
}

export interface SavingsContribution extends SyncMetadata {
  id: string;
  goalId: string;
  accountId: string;
  kind: 'deposit' | 'withdrawal';
  amountMinor: number;
  currency: string;
  date: string; // YYYY-MM-DD
  notes: string;
}

export interface ExchangeRate extends SyncMetadata {
  id: string;
  baseCurrency: string;
  quoteCurrency: string;
  rate: number; // 1 unit of baseCurrency = rate units of quoteCurrency
  source: 'manual';
  effectiveDate: string; // YYYY-MM-DD
}

export type NotificationKind =
  | 'upcoming_bill'
  | 'budget_threshold'
  | 'overspending'
  | 'savings_milestone'
  | 'system';

export type NotificationSeverity = 'info' | 'warning' | 'danger' | 'success';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  severity: NotificationSeverity;
  read: boolean;
  actionView: NavSection | null;
  relatedId: string | null;
  createdAt: string;
}

export type DateFormatOption =
  | 'YYYY-MM-DD'
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'DD MMM YYYY';

export type NumberFormatOption = 'standard' | 'compact';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserSettings {
  id: string; // 'default' locally or firebase uid
  ownerId: string;
  displayName: string;
  email: string;
  primaryCurrency: string;
  locale: string;
  dateFormat: DateFormatOption;
  numberFormat: NumberFormatOption;
  theme: ThemePreference;
  budgetDefaultPeriod: 'monthly' | 'weekly';
  budgetRolloverDefault: boolean;
  budgetWarningThresholdPct: number;
  notificationsEnabled: boolean;
  upcomingBillDaysAhead: number;
  browserNotificationsPermitted: boolean;
  hasCompletedOnboarding: boolean;
  updatedAt: string;
}

export interface AuthUserSummary {
  mode: 'local-only' | 'firebase';
  uid: string;
  email: string | null;
  displayName: string;
  emailVerified: boolean;
}

export interface WorkspaceBackupPayload {
  schemaVersion: number;
  exportedAt: string;
  app: string;
  data: {
    accounts: Account[];
    categories: Category[];
    transactions: Transaction[];
    budgetPeriods: BudgetPeriod[];
    budgetAllocations: BudgetAllocation[];
    recurringRules: RecurringRule[];
    savingsGoals: SavingsGoal[];
    savingsContributions: SavingsContribution[];
    exchangeRates: ExchangeRate[];
    settings: UserSettings;
  };
}
