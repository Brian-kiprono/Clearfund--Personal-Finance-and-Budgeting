import { db, type ClearfundDatabase } from '@/src/db/dexieDb';
import { buildDefaultSettings, ensureWorkspaceInitialized } from '@/src/db/seedDefaults';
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
import type { WorkspaceRepositories } from '@/src/repositories/interfaces';

export function createLocalRepositories(database: ClearfundDatabase = db): WorkspaceRepositories {
  const nowIso = () => new Date().toISOString();

  return {
    accounts: {
      async getAll() {
        return database.accounts.filter((r) => !r.deletedAt).toArray();
      },
      async save(account: Account) {
        await database.accounts.put(account);
      },
      async softDelete(id: string) {
        const existing = await database.accounts.get(id);
        if (existing) {
          await database.accounts.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
    },

    categories: {
      async getAll() {
        return database.categories.filter((r) => !r.deletedAt).sortBy('sortOrder');
      },
      async save(category: Category) {
        await database.categories.put(category);
      },
      async softDelete(id: string) {
        const existing = await database.categories.get(id);
        if (existing) {
          await database.categories.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
    },

    transactions: {
      async getAll() {
        return database.transactions.filter((r) => !r.deletedAt).toArray();
      },
      async save(tx: Transaction) {
        await database.transactions.put(tx);
      },
      async bulkSave(txs: Transaction[]) {
        await database.transactions.bulkPut(txs);
      },
      async softDelete(id: string) {
        const existing = await database.transactions.get(id);
        if (existing) {
          await database.transactions.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
    },

    budgets: {
      async getPeriods() {
        return database.budgetPeriods.filter((r) => !r.deletedAt).toArray();
      },
      async savePeriod(period: BudgetPeriod) {
        await database.budgetPeriods.put(period);
      },
      async getAllocations() {
        return database.budgetAllocations.filter((r) => !r.deletedAt).toArray();
      },
      async saveAllocation(allocation: BudgetAllocation) {
        await database.budgetAllocations.put(allocation);
      },
      async bulkSaveAllocations(allocations: BudgetAllocation[]) {
        await database.budgetAllocations.bulkPut(allocations);
      },
    },

    recurring: {
      async getAll() {
        return database.recurringRules.filter((r) => !r.deletedAt).toArray();
      },
      async save(rule: RecurringRule) {
        await database.recurringRules.put(rule);
      },
      async softDelete(id: string) {
        const existing = await database.recurringRules.get(id);
        if (existing) {
          await database.recurringRules.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
    },

    goals: {
      async getGoals() {
        return database.savingsGoals.filter((r) => !r.deletedAt).toArray();
      },
      async saveGoal(goal: SavingsGoal) {
        await database.savingsGoals.put(goal);
      },
      async softDeleteGoal(id: string) {
        const existing = await database.savingsGoals.get(id);
        if (existing) {
          await database.savingsGoals.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
      async getContributions() {
        return database.savingsContributions.filter((r) => !r.deletedAt).toArray();
      },
      async saveContribution(contribution: SavingsContribution) {
        await database.savingsContributions.put(contribution);
      },
      async softDeleteContribution(id: string) {
        const existing = await database.savingsContributions.get(id);
        if (existing) {
          await database.savingsContributions.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
    },

    exchangeRates: {
      async getAll() {
        return database.exchangeRates.filter((r) => !r.deletedAt).toArray();
      },
      async save(rate: ExchangeRate) {
        await database.exchangeRates.put(rate);
      },
      async softDelete(id: string) {
        const existing = await database.exchangeRates.get(id);
        if (existing) {
          await database.exchangeRates.put({
            ...existing,
            deletedAt: nowIso(),
            updatedAt: nowIso(),
            version: existing.version + 1,
          });
        }
      },
    },

    notifications: {
      async getAll() {
        return database.notifications.orderBy('createdAt').reverse().toArray();
      },
      async save(notification: AppNotification) {
        await database.notifications.put(notification);
      },
      async markAllRead() {
        const all = await database.notifications.toArray();
        await database.notifications.bulkPut(all.map((n) => ({ ...n, read: true })));
      },
      async clearAll() {
        await database.notifications.clear();
      },
    },

    settings: {
      async get() {
        const found = await database.settings.get('default');
        return found ?? buildDefaultSettings();
      },
      async save(settings: UserSettings) {
        await database.settings.put(settings);
      },
    },

    portability: {
      async exportAll() {
        const [
          accounts,
          categories,
          transactions,
          budgetPeriods,
          budgetAllocations,
          recurringRules,
          savingsGoals,
          savingsContributions,
          exchangeRates,
          settingsRow,
        ] = await Promise.all([
          database.accounts.toArray(),
          database.categories.toArray(),
          database.transactions.toArray(),
          database.budgetPeriods.toArray(),
          database.budgetAllocations.toArray(),
          database.recurringRules.toArray(),
          database.savingsGoals.toArray(),
          database.savingsContributions.toArray(),
          database.exchangeRates.toArray(),
          database.settings.get('default'),
        ]);

        return {
          accounts,
          categories,
          transactions,
          budgetPeriods,
          budgetAllocations,
          recurringRules,
          savingsGoals,
          savingsContributions,
          exchangeRates,
          settings: settingsRow ?? buildDefaultSettings(),
        };
      },

      async restoreAll(data: WorkspaceBackupPayload['data']) {
        await database.transaction(
          'rw',
          [
            database.accounts,
            database.categories,
            database.transactions,
            database.budgetPeriods,
            database.budgetAllocations,
            database.recurringRules,
            database.savingsGoals,
            database.savingsContributions,
            database.exchangeRates,
            database.settings,
          ],
          async () => {
            await Promise.all([
              database.accounts.clear(),
              database.categories.clear(),
              database.transactions.clear(),
              database.budgetPeriods.clear(),
              database.budgetAllocations.clear(),
              database.recurringRules.clear(),
              database.savingsGoals.clear(),
              database.savingsContributions.clear(),
              database.exchangeRates.clear(),
              database.settings.clear(),
            ]);

            if (data.accounts.length) await database.accounts.bulkPut(data.accounts);
            if (data.categories.length) await database.categories.bulkPut(data.categories);
            if (data.transactions.length) await database.transactions.bulkPut(data.transactions);
            if (data.budgetPeriods.length) await database.budgetPeriods.bulkPut(data.budgetPeriods);
            if (data.budgetAllocations.length)
              await database.budgetAllocations.bulkPut(data.budgetAllocations);
            if (data.recurringRules.length) await database.recurringRules.bulkPut(data.recurringRules);
            if (data.savingsGoals.length) await database.savingsGoals.bulkPut(data.savingsGoals);
            if (data.savingsContributions.length)
              await database.savingsContributions.bulkPut(data.savingsContributions);
            if (data.exchangeRates.length) await database.exchangeRates.bulkPut(data.exchangeRates);
            await database.settings.put({ ...data.settings, id: 'default' });
          }
        );
      },

      async clearAllLocalData() {
        await database.transaction(
          'rw',
          [
            database.accounts,
            database.categories,
            database.transactions,
            database.budgetPeriods,
            database.budgetAllocations,
            database.recurringRules,
            database.savingsGoals,
            database.savingsContributions,
            database.exchangeRates,
            database.notifications,
            database.settings,
          ],
          async () => {
            await Promise.all([
              database.accounts.clear(),
              database.categories.clear(),
              database.transactions.clear(),
              database.budgetPeriods.clear(),
              database.budgetAllocations.clear(),
              database.recurringRules.clear(),
              database.savingsGoals.clear(),
              database.savingsContributions.clear(),
              database.exchangeRates.clear(),
              database.notifications.clear(),
              database.settings.clear(),
            ]);
          }
        );
        await ensureWorkspaceInitialized(database);
      },
    },
  };
}
