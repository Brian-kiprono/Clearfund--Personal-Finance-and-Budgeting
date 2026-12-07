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
  WorkspaceBackupPayload,
} from '@/src/types/finance';

export interface AccountRepository {
  getAll(): Promise<Account[]>;
  save(account: Account): Promise<void>;
  softDelete(id: string): Promise<void>;
}

export interface CategoryRepository {
  getAll(): Promise<Category[]>;
  save(category: Category): Promise<void>;
  softDelete(id: string): Promise<void>;
}

export interface TransactionRepository {
  getAll(): Promise<Transaction[]>;
  save(tx: Transaction): Promise<void>;
  bulkSave(txs: Transaction[]): Promise<void>;
  softDelete(id: string): Promise<void>;
}

export interface BudgetRepository {
  getPeriods(): Promise<BudgetPeriod[]>;
  savePeriod(period: BudgetPeriod): Promise<void>;
  getAllocations(): Promise<BudgetAllocation[]>;
  saveAllocation(allocation: BudgetAllocation): Promise<void>;
  bulkSaveAllocations(allocations: BudgetAllocation[]): Promise<void>;
}

export interface RecurringTransactionRepository {
  getAll(): Promise<RecurringRule[]>;
  save(rule: RecurringRule): Promise<void>;
  softDelete(id: string): Promise<void>;
}

export interface GoalRepository {
  getGoals(): Promise<SavingsGoal[]>;
  saveGoal(goal: SavingsGoal): Promise<void>;
  softDeleteGoal(id: string): Promise<void>;
  getContributions(): Promise<SavingsContribution[]>;
  saveContribution(contribution: SavingsContribution): Promise<void>;
  softDeleteContribution(id: string): Promise<void>;
}

export interface ExchangeRateRepository {
  getAll(): Promise<ExchangeRate[]>;
  save(rate: ExchangeRate): Promise<void>;
  softDelete(id: string): Promise<void>;
}

export interface NotificationRepository {
  getAll(): Promise<AppNotification[]>;
  save(notification: AppNotification): Promise<void>;
  markAllRead(): Promise<void>;
  clearAll(): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<UserSettings>;
  save(settings: UserSettings): Promise<void>;
}

export interface WorkspacePortabilityRepository {
  exportAll(): Promise<WorkspaceBackupPayload['data']>;
  restoreAll(data: WorkspaceBackupPayload['data']): Promise<void>;
  clearAllLocalData(): Promise<void>;
}

export interface WorkspaceRepositories {
  accounts: AccountRepository;
  categories: CategoryRepository;
  transactions: TransactionRepository;
  budgets: BudgetRepository;
  recurring: RecurringTransactionRepository;
  goals: GoalRepository;
  exchangeRates: ExchangeRateRepository;
  notifications: NotificationRepository;
  settings: SettingsRepository;
  portability: WorkspacePortabilityRepository;
}
