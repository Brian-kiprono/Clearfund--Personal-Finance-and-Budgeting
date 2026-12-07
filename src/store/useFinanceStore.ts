import { create } from 'zustand';
import type { NavSection } from '@/src/config/navigation';
import { db } from '@/src/db/dexieDb';
import {
  buildDefaultSettings,
  ensureWorkspaceInitialized,
  LOCAL_OWNER_ID,
  seedOptionalExampleDataset,
} from '@/src/db/seedDefaults';
import { calculatePeriodBudgetSummary } from '@/src/engine/budgets';
import {
  advanceRecurrenceDate,
  getCurrentMonthKey,
  getMonthBounds,
  getPreviousMonthKey,
  getTodayIso,
} from '@/src/engine/dates';
import { calculateGoalProgress } from '@/src/engine/goals';
import { formatMoney } from '@/src/engine/money';
import { getUpcomingRecurringOccurrences } from '@/src/engine/recurring';
import { localRepos } from '@/src/repositories';
import { isFirebaseConfigured } from '@/src/repositories/firebase/config';
import { syncWorkspaceWithFirestore } from '@/src/repositories/firebase/firestoreRepositories';
import type {
  Account,
  AppNotification,
  AuthUserSummary,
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
import { createStableId } from '@/src/utils/id';
import { applyThemePreference } from '@/src/utils/theme';

export interface ToastMessage {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
  undoLabel?: string;
  onUndo?: () => Promise<void>;
}

interface FinanceState {
  initialized: boolean;
  loading: boolean;
  initError: string | null;
  activeView: NavSection;
  selectedAccountFilterId: string | null;
  quickAddModalOpen: boolean;
  globalSearchOpen: boolean;
  authModalOpen: boolean;

  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgetPeriods: BudgetPeriod[];
  budgetAllocations: BudgetAllocation[];
  recurringRules: RecurringRule[];
  savingsGoals: SavingsGoal[];
  savingsContributions: SavingsContribution[];
  exchangeRates: ExchangeRate[];
  notifications: AppNotification[];
  settings: UserSettings;

  firebaseConfigured: boolean;
  authUser: AuthUserSummary | null;
  syncing: boolean;
  lastSyncedAt: string | null;
  toasts: ToastMessage[];

  initialize: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  setActiveView: (view: NavSection, accountFilterId?: string | null) => void;
  setQuickAddModalOpen: (open: boolean) => void;
  setGlobalSearchOpen: (open: boolean) => void;
  setAuthModalOpen: (open: boolean) => void;
  setAuthUser: (user: AuthUserSummary | null) => void;

  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  saveAccount: (account: Account) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;

  saveCategory: (category: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  saveTransaction: (tx: Transaction) => Promise<void>;
  bulkImportTransactions: (txs: Transaction[]) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  ensureBudgetPeriod: (
    periodKey: string,
    periodType: BudgetPeriod['periodType'],
    label: string,
    startDate: string,
    endDate: string
  ) => Promise<BudgetPeriod>;
  saveBudgetPeriod: (period: BudgetPeriod) => Promise<void>;
  setCategoryAllocation: (
    budgetPeriodId: string,
    categoryId: string,
    allocatedMinor: number
  ) => Promise<void>;
  moveBudgetMoney: (
    budgetPeriodId: string,
    fromCategoryId: string,
    toCategoryId: string,
    amountMinor: number
  ) => Promise<void>;

  saveRecurringRule: (rule: RecurringRule) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;
  markRecurringPaid: (rule: RecurringRule, dueDate: string) => Promise<void>;

  saveGoal: (goal: SavingsGoal) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  recordGoalContribution: (contribution: SavingsContribution) => Promise<void>;

  saveExchangeRate: (rate: ExchangeRate) => Promise<void>;
  deleteExchangeRate: (id: string) => Promise<void>;

  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearNotifications: () => Promise<void>;
  evaluateSystemNotifications: () => Promise<void>;

  restoreBackup: (data: WorkspaceBackupPayload['data']) => Promise<void>;
  clearAllWorkspaceData: () => Promise<void>;
  loadExampleDataset: () => Promise<void>;
  syncWithCloud: () => Promise<void>;
}

function getOwnerId(authUser: AuthUserSummary | null): string {
  return authUser?.uid ?? LOCAL_OWNER_ID;
}

export const useFinanceStore = create<FinanceState>((set, get) => ({
  initialized: false,
  loading: true,
  initError: null,
  activeView: 'overview',
  selectedAccountFilterId: null,
  quickAddModalOpen: false,
  globalSearchOpen: false,
  authModalOpen: false,

  accounts: [],
  categories: [],
  transactions: [],
  budgetPeriods: [],
  budgetAllocations: [],
  recurringRules: [],
  savingsGoals: [],
  savingsContributions: [],
  exchangeRates: [],
  notifications: [],
  settings: buildDefaultSettings(),

  firebaseConfigured: isFirebaseConfigured(),
  authUser: null,
  syncing: false,
  lastSyncedAt: null,
  toasts: [],

  pushToast(toast) {
    const id = createStableId('toast');
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 5500);
  },

  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  setActiveView(view, accountFilterId = null) {
    set({ activeView: view, selectedAccountFilterId: accountFilterId });
  },

  setQuickAddModalOpen(open) {
    set({ quickAddModalOpen: open });
  },

  setGlobalSearchOpen(open) {
    set({ globalSearchOpen: open });
  },

  setAuthModalOpen(open) {
    set({ authModalOpen: open });
  },

  setAuthUser(user) {
    set({ authUser: user });
  },

  async initialize() {
    set({ loading: true, initError: null });
    try {
      await ensureWorkspaceInitialized(db);
      await get().refreshWorkspace();
      applyThemePreference(get().settings.theme);
      await get().evaluateSystemNotifications();
      set({ initialized: true, loading: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to open local financial database.';
      set({ loading: false, initError: msg });
    }
  },

  async refreshWorkspace() {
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
      notifications,
      settings,
    ] = await Promise.all([
      localRepos.accounts.getAll(),
      localRepos.categories.getAll(),
      localRepos.transactions.getAll(),
      localRepos.budgets.getPeriods(),
      localRepos.budgets.getAllocations(),
      localRepos.recurring.getAll(),
      localRepos.goals.getGoals(),
      localRepos.goals.getContributions(),
      localRepos.exchangeRates.getAll(),
      localRepos.notifications.getAll(),
      localRepos.settings.get(),
    ]);

    set({
      accounts,
      categories,
      transactions,
      budgetPeriods,
      budgetAllocations,
      recurringRules,
      savingsGoals,
      savingsContributions,
      exchangeRates,
      notifications,
      settings,
    });
  },

  async saveAccount(account) {
    try {
      const ownerId = getOwnerId(get().authUser);
      const record: Account = { ...account, ownerId };
      await localRepos.accounts.save(record);
      await get().refreshWorkspace();
      get().pushToast({ kind: 'success', message: `Saved account "${record.name}".` });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to save account.',
      });
      throw err;
    }
  },

  async deleteAccount(id) {
    try {
      await localRepos.accounts.softDelete(id);
      await get().refreshWorkspace();
      get().pushToast({ kind: 'info', message: 'Account removed from active view.' });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to remove account.',
      });
    }
  },

  async saveCategory(category) {
    try {
      const ownerId = getOwnerId(get().authUser);
      await localRepos.categories.save({ ...category, ownerId });
      await get().refreshWorkspace();
      get().pushToast({ kind: 'success', message: `Saved category "${category.name}".` });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to save category.',
      });
      throw err;
    }
  },

  async deleteCategory(id) {
    try {
      await localRepos.categories.softDelete(id);
      await get().refreshWorkspace();
      get().pushToast({ kind: 'info', message: 'Category removed.' });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to delete category.',
      });
    }
  },

  async saveTransaction(tx) {
    try {
      const ownerId = getOwnerId(get().authUser);
      await localRepos.transactions.save({ ...tx, ownerId });
      await get().refreshWorkspace();
      await get().evaluateSystemNotifications();
      get().pushToast({ kind: 'success', message: 'Transaction saved.' });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to save transaction.',
      });
      throw err;
    }
  },

  async bulkImportTransactions(txs) {
    try {
      const ownerId = getOwnerId(get().authUser);
      const stamped = txs.map((t) => ({ ...t, ownerId }));
      await localRepos.transactions.bulkSave(stamped);
      await get().refreshWorkspace();
      await get().evaluateSystemNotifications();
      get().pushToast({
        kind: 'success',
        message: `Imported ${stamped.length} transaction(s).`,
      });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to import transactions.',
      });
      throw err;
    }
  },

  async deleteTransaction(id) {
    const existing = get().transactions.find((t) => t.id === id);
    try {
      await localRepos.transactions.softDelete(id);
      await get().refreshWorkspace();
      await get().evaluateSystemNotifications();
      get().pushToast({
        kind: 'info',
        message: 'Transaction deleted.',
        undoLabel: existing ? 'Undo' : undefined,
        onUndo: existing
          ? async () => {
              await localRepos.transactions.save({
                ...existing,
                deletedAt: null,
                updatedAt: new Date().toISOString(),
                version: existing.version + 2,
              });
              await get().refreshWorkspace();
            }
          : undefined,
      });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to delete transaction.',
      });
    }
  },

  async ensureBudgetPeriod(periodKey, periodType, label, startDate, endDate) {
    const existing = get().budgetPeriods.find((p) => p.periodKey === periodKey);
    if (existing) return existing;

    const now = new Date().toISOString();
    const period: BudgetPeriod = {
      id: `bp_${periodKey}`,
      ownerId: getOwnerId(get().authUser),
      periodType,
      periodKey,
      label,
      startDate,
      endDate,
      currency: get().settings.primaryCurrency,
      rolloverEnabled: get().settings.budgetRolloverDefault,
      notes: '',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };
    await localRepos.budgets.savePeriod(period);
    await get().refreshWorkspace();
    return period;
  },

  async saveBudgetPeriod(period) {
    await localRepos.budgets.savePeriod(period);
    await get().refreshWorkspace();
  },

  async setCategoryAllocation(budgetPeriodId, categoryId, allocatedMinor) {
    try {
      const now = new Date().toISOString();
      const existing = get().budgetAllocations.find(
        (a) => a.budgetPeriodId === budgetPeriodId && a.categoryId === categoryId
      );
      const record: BudgetAllocation = existing
        ? {
            ...existing,
            allocatedMinor: Math.max(0, Math.round(allocatedMinor)),
            updatedAt: now,
            version: existing.version + 1,
          }
        : {
            id: `ba_${budgetPeriodId}_${categoryId}`,
            ownerId: getOwnerId(get().authUser),
            budgetPeriodId,
            categoryId,
            allocatedMinor: Math.max(0, Math.round(allocatedMinor)),
            rolloverInMinor: 0,
            notes: '',
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            syncStatus: 'local',
            version: 1,
          };

      await localRepos.budgets.saveAllocation(record);
      await get().refreshWorkspace();
      await get().evaluateSystemNotifications();
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to update allocation.',
      });
      throw err;
    }
  },

  async moveBudgetMoney(budgetPeriodId, fromCategoryId, toCategoryId, amountMinor) {
    if (fromCategoryId === toCategoryId || amountMinor <= 0) return;
    const now = new Date().toISOString();
    const allocs = get().budgetAllocations;
    const fromExisting = allocs.find(
      (a) => a.budgetPeriodId === budgetPeriodId && a.categoryId === fromCategoryId
    );
    const toExisting = allocs.find(
      (a) => a.budgetPeriodId === budgetPeriodId && a.categoryId === toCategoryId
    );

    const fromCurrent = fromExisting?.allocatedMinor ?? 0;
    const transferAmt = Math.min(fromCurrent, amountMinor);
    if (transferAmt <= 0) {
      get().pushToast({ kind: 'error', message: 'Source envelope has no allocated funds to move.' });
      return;
    }

    const updatedFrom: BudgetAllocation = fromExisting
      ? {
          ...fromExisting,
          allocatedMinor: fromCurrent - transferAmt,
          updatedAt: now,
          version: fromExisting.version + 1,
        }
      : {
          id: `ba_${budgetPeriodId}_${fromCategoryId}`,
          ownerId: getOwnerId(get().authUser),
          budgetPeriodId,
          categoryId: fromCategoryId,
          allocatedMinor: 0,
          rolloverInMinor: 0,
          notes: '',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };

    const updatedTo: BudgetAllocation = toExisting
      ? {
          ...toExisting,
          allocatedMinor: toExisting.allocatedMinor + transferAmt,
          updatedAt: now,
          version: toExisting.version + 1,
        }
      : {
          id: `ba_${budgetPeriodId}_${toCategoryId}`,
          ownerId: getOwnerId(get().authUser),
          budgetPeriodId,
          categoryId: toCategoryId,
          allocatedMinor: transferAmt,
          rolloverInMinor: 0,
          notes: '',
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };

    await localRepos.budgets.bulkSaveAllocations([updatedFrom, updatedTo]);
    await get().refreshWorkspace();
    get().pushToast({ kind: 'success', message: 'Moved funds between envelopes.' });
  },

  async saveRecurringRule(rule) {
    try {
      await localRepos.recurring.save({ ...rule, ownerId: getOwnerId(get().authUser) });
      await get().refreshWorkspace();
      await get().evaluateSystemNotifications();
      get().pushToast({ kind: 'success', message: `Saved recurring schedule "${rule.title}".` });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to save recurring payment.',
      });
      throw err;
    }
  },

  async deleteRecurringRule(id) {
    await localRepos.recurring.softDelete(id);
    await get().refreshWorkspace();
    get().pushToast({ kind: 'info', message: 'Recurring schedule removed.' });
  },

  async markRecurringPaid(rule, dueDate) {
    const duplicate = get().transactions.find(
      (t) => !t.deletedAt && t.recurringRuleId === rule.id && t.recurringInstanceDate === dueDate
    );
    if (duplicate) {
      get().pushToast({ kind: 'info', message: 'This scheduled instance has already been recorded.' });
      return;
    }

    const now = new Date().toISOString();
    const ownerId = getOwnerId(get().authUser);
    const tx: Transaction = {
      id: createStableId('tx'),
      ownerId,
      type: rule.type,
      amountMinor: rule.amountMinor,
      currency: rule.currency,
      accountId: rule.accountId,
      destinationAccountId: rule.destinationAccountId,
      destinationAmountMinor: rule.type === 'transfer' ? rule.amountMinor : null,
      destinationCurrency: rule.type === 'transfer' ? rule.currency : null,
      exchangeRateUsed: null,
      adjustmentDirection: null,
      categoryId: rule.categoryId,
      date: getTodayIso(),
      description: rule.title,
      payee: rule.payee,
      notes: rule.notes ? `${rule.notes} (Scheduled ${dueDate})` : `Scheduled due ${dueDate}`,
      tags: ['recurring'],
      recurringRuleId: rule.id,
      recurringInstanceDate: dueDate,
      goalId: null,
      cleared: true,
      reconciled: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };

    const nextDue = advanceRecurrenceDate(dueDate, rule.frequency, rule.intervalDays);
    const updatedRule: RecurringRule = {
      ...rule,
      lastPaidDate: getTodayIso(),
      nextDueDate: nextDue,
      updatedAt: now,
      version: rule.version + 1,
    };

    await localRepos.transactions.save(tx);
    await localRepos.recurring.save(updatedRule);
    await get().refreshWorkspace();
    await get().evaluateSystemNotifications();
    get().pushToast({ kind: 'success', message: `Recorded "${rule.title}" and advanced next due date.` });
  },

  async saveGoal(goal) {
    try {
      await localRepos.goals.saveGoal({ ...goal, ownerId: getOwnerId(get().authUser) });
      await get().refreshWorkspace();
      get().pushToast({ kind: 'success', message: `Saved goal "${goal.name}".` });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to save goal.',
      });
      throw err;
    }
  },

  async deleteGoal(id) {
    await localRepos.goals.softDeleteGoal(id);
    await get().refreshWorkspace();
    get().pushToast({ kind: 'info', message: 'Savings goal removed.' });
  },

  async recordGoalContribution(contribution) {
    try {
      await localRepos.goals.saveContribution({
        ...contribution,
        ownerId: getOwnerId(get().authUser),
      });
      await get().refreshWorkspace();
      await get().evaluateSystemNotifications();
      get().pushToast({
        kind: 'success',
        message:
          contribution.kind === 'deposit'
            ? 'Contribution added to savings goal.'
            : 'Withdrawal recorded from savings goal.',
      });
    } catch (err) {
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Failed to update goal contribution.',
      });
      throw err;
    }
  },

  async saveExchangeRate(rate) {
    await localRepos.exchangeRates.save({ ...rate, ownerId: getOwnerId(get().authUser) });
    await get().refreshWorkspace();
    get().pushToast({
      kind: 'success',
      message: `Saved rate: 1 ${rate.baseCurrency} = ${rate.rate} ${rate.quoteCurrency}.`,
    });
  },

  async deleteExchangeRate(id) {
    await localRepos.exchangeRates.softDelete(id);
    await get().refreshWorkspace();
    get().pushToast({ kind: 'info', message: 'Exchange rate removed.' });
  },

  async updateSettings(patch) {
    const next: UserSettings = {
      ...get().settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await localRepos.settings.save(next);
    applyThemePreference(next.theme);
    await get().refreshWorkspace();
    get().pushToast({ kind: 'success', message: 'Preferences updated.' });
  },

  async markAllNotificationsRead() {
    await localRepos.notifications.markAllRead();
    await get().refreshWorkspace();
  },

  async clearNotifications() {
    await localRepos.notifications.clearAll();
    await get().refreshWorkspace();
  },

  async evaluateSystemNotifications() {
    const state = get();
    if (!state.settings.notificationsEnabled) return;

    const existingIds = new Set(state.notifications.map((n) => n.id));
    const today = getTodayIso();
    const monthKey = getCurrentMonthKey(today);
    const bounds = getMonthBounds(monthKey);
    const created: AppNotification[] = [];

    // 1. Upcoming bills within threshold
    const upcoming = getUpcomingRecurringOccurrences(
      state.recurringRules,
      state.transactions,
      state.settings.upcomingBillDaysAhead,
      today
    );
    for (const occ of upcoming.slice(0, 5)) {
      const notifId = `notif_bill_${occ.rule.id}_${occ.dueDate}`;
      if (!existingIds.has(notifId)) {
        created.push({
          id: notifId,
          kind: 'upcoming_bill',
          title: occ.isOverdue ? `Overdue: ${occ.rule.title}` : `Upcoming: ${occ.rule.title}`,
          message: `${formatMoney(
            occ.rule.amountMinor,
            occ.rule.currency,
            state.settings.locale,
            state.settings.numberFormat
          )} due ${occ.dueDate}`,
          severity: occ.isOverdue ? 'danger' : 'warning',
          read: false,
          actionView: 'recurring',
          relatedId: occ.rule.id,
          createdAt: new Date().toISOString(),
        });
      }
    }

    // 2. Budget threshold & overspending alerts for current month
    const curPeriod = state.budgetPeriods.find((p) => p.periodKey === monthKey);
    if (curPeriod) {
      const prevKey = getPreviousMonthKey(monthKey);
      const prevPeriod = state.budgetPeriods.find((p) => p.periodKey === prevKey) ?? null;
      const summary = calculatePeriodBudgetSummary({
        period: curPeriod,
        previousPeriod: prevPeriod,
        categories: state.categories,
        allocations: state.budgetAllocations,
        previousAllocations: state.budgetAllocations,
        accounts: state.accounts,
        transactions: state.transactions,
        rates: state.exchangeRates,
        warningThresholdPct: state.settings.budgetWarningThresholdPct,
      });

      for (const catSum of summary.categories) {
        if (catSum.status === 'overspent') {
          const id = `notif_over_${monthKey}_${catSum.category.id}`;
          if (!existingIds.has(id)) {
            created.push({
              id,
              kind: 'overspending',
              title: `Overspent: ${catSum.category.name}`,
              message: `Exceeded ${bounds.label} envelope by ${formatMoney(
                catSum.overspentMinor,
                curPeriod.currency,
                state.settings.locale,
                state.settings.numberFormat
              )}.`,
              severity: 'danger',
              read: false,
              actionView: 'budgets',
              relatedId: catSum.category.id,
              createdAt: new Date().toISOString(),
            });
          }
        } else if (catSum.status === 'approaching') {
          const id = `notif_warn_${monthKey}_${catSum.category.id}`;
          if (!existingIds.has(id)) {
            created.push({
              id,
              kind: 'budget_threshold',
              title: `Budget threshold: ${catSum.category.name}`,
              message: `${catSum.utilizationPct}% used in ${bounds.label}.`,
              severity: 'warning',
              read: false,
              actionView: 'budgets',
              relatedId: catSum.category.id,
              createdAt: new Date().toISOString(),
            });
          }
        }
      }
    }

    // 3. Savings milestones (50% and 100%)
    for (const goal of state.savingsGoals) {
      const prog = calculateGoalProgress(goal, state.savingsContributions, today);
      if (prog.progressPct >= 100) {
        const id = `notif_goal_100_${goal.id}`;
        if (!existingIds.has(id)) {
          created.push({
            id,
            kind: 'savings_milestone',
            title: `Goal reached: ${goal.name}`,
            message: `You reached 100% of your ${formatMoney(
              goal.targetAmountMinor,
              goal.currency,
              state.settings.locale,
              state.settings.numberFormat
            )} savings target.`,
            severity: 'success',
            read: false,
            actionView: 'goals',
            relatedId: goal.id,
            createdAt: new Date().toISOString(),
          });
        }
      } else if (prog.progressPct >= 50) {
        const id = `notif_goal_50_${goal.id}`;
        if (!existingIds.has(id)) {
          created.push({
            id,
            kind: 'savings_milestone',
            title: `Halfway there: ${goal.name}`,
            message: `${prog.progressPct}% funded toward your target.`,
            severity: 'info',
            read: false,
            actionView: 'goals',
            relatedId: goal.id,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    if (created.length > 0) {
      await Promise.all(created.map((n) => localRepos.notifications.save(n)));
      const notifications = await localRepos.notifications.getAll();
      set({ notifications });
    }
  },

  async restoreBackup(data) {
    await localRepos.portability.restoreAll(data);
    await get().refreshWorkspace();
    applyThemePreference(get().settings.theme);
    await get().evaluateSystemNotifications();
    get().pushToast({ kind: 'success', message: 'Workspace backup restored successfully.' });
  },

  async clearAllWorkspaceData() {
    await localRepos.portability.clearAllLocalData();
    await get().refreshWorkspace();
    applyThemePreference(get().settings.theme);
    get().pushToast({ kind: 'info', message: 'All local workspace data cleared.' });
  },

  async loadExampleDataset() {
    await seedOptionalExampleDataset(db);
    await localRepos.settings.save({
      ...get().settings,
      hasCompletedOnboarding: true,
      updatedAt: new Date().toISOString(),
    });
    await get().refreshWorkspace();
    await get().evaluateSystemNotifications();
    get().pushToast({
      kind: 'success',
      message: 'Loaded example household dataset. You can edit or clear it anytime.',
    });
  },

  async syncWithCloud() {
    const user = get().authUser;
    if (!user || user.mode !== 'firebase') {
      get().pushToast({
        kind: 'info',
        message: 'Sign in with Firebase to synchronize records to the cloud.',
      });
      return;
    }
    set({ syncing: true });
    try {
      const report = await syncWorkspaceWithFirestore(user.uid, localRepos);
      await get().refreshWorkspace();
      set({ syncing: false, lastSyncedAt: report.syncedAt });
      get().pushToast({
        kind: 'success',
        message: `Cloud sync complete (${report.pushedCount} pushed, ${report.pulledCount} remote checked).`,
      });
    } catch (err) {
      set({ syncing: false });
      get().pushToast({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Cloud synchronization failed.',
      });
    }
  },
}));
