import { getMonthBounds, getPreviousMonthKey } from '@/src/engine/dates';
import { formatMoney } from '@/src/engine/money';
import type { NavSection } from '@/src/config/navigation';
import type {
  Category,
  ExchangeRate,
  RecurringRule,
  SavingsContribution,
  SavingsGoal,
  Transaction,
  UserSettings,
} from '@/src/types/finance';
import { calculateCategoryNetSpentMinor, type PeriodBudgetSummary } from './budgets';
import { calculateGoalProgress } from './goals';
import { getUpcomingRecurringOccurrences } from './recurring';

export interface FinancialInsight {
  id: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  title: string;
  description: string;
  dataNote: string | null;
  actionView: NavSection;
}

export function generateFinancialInsights(params: {
  monthKey: string;
  budgetSummary: PeriodBudgetSummary | null;
  categories: readonly Category[];
  transactions: readonly Transaction[];
  recurringRules: readonly RecurringRule[];
  goals: readonly SavingsGoal[];
  contributions: readonly SavingsContribution[];
  rates: readonly ExchangeRate[];
  settings: UserSettings;
  todayIso: string;
}): FinancialInsight[] {
  const {
    monthKey,
    budgetSummary,
    categories,
    transactions,
    recurringRules,
    goals,
    contributions,
    rates,
    settings,
    todayIso,
  } = params;

  const insights: FinancialInsight[] = [];
  const activeTx = transactions.filter((t) => !t.deletedAt);

  if (activeTx.length === 0) {
    return [
      {
        id: 'empty-ledger',
        severity: 'info',
        title: 'No recorded transactions yet',
        description:
          'Add your first account and record an income or expense transaction to unlock live spending comparisons, budget pacing, and cash-flow trends.',
        dataNote: 'Derived from 0 recorded transactions.',
        actionView: 'transactions',
      },
    ];
  }

  // 1. Overspent or approaching budget categories
  if (budgetSummary) {
    const overspent = budgetSummary.categories.filter((c) => c.status === 'overspent');
    for (const item of overspent.slice(0, 2)) {
      insights.push({
        id: `overspent-${item.category.id}`,
        severity: 'danger',
        title: `${item.category.name} is overspent`,
        description: `Spending exceeded your envelope by ${formatMoney(
          item.overspentMinor,
          budgetSummary.period.currency,
          settings.locale,
          settings.numberFormat
        )}. Move funds from another envelope or adjust the allocation.`,
        dataNote: null,
        actionView: 'budgets',
      });
    }

    const approaching = budgetSummary.categories.filter((c) => c.status === 'approaching');
    for (const item of approaching.slice(0, 2)) {
      insights.push({
        id: `approaching-${item.category.id}`,
        severity: 'warning',
        title: `${item.category.name} at ${item.utilizationPct}% of budget`,
        description: `${formatMoney(
          item.availableMinor,
          budgetSummary.period.currency,
          settings.locale,
          settings.numberFormat
        )} remains for the rest of ${budgetSummary.period.label}.`,
        dataNote: null,
        actionView: 'budgets',
      });
    }
  }

  // 2. Month-over-month category comparison (strictly when previous month has actual records)
  const curBounds = getMonthBounds(monthKey);
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const prevBounds = getMonthBounds(prevMonthKey);

  const prevMonthTxCount = activeTx.filter(
    (t) => t.date >= prevBounds.startDate && t.date <= prevBounds.endDate && t.type === 'expense'
  ).length;

  if (prevMonthTxCount === 0) {
    insights.push({
      id: 'incomplete-prev-month',
      severity: 'info',
      title: 'Month-over-month comparison pending',
      description: `No expense records exist for ${prevBounds.label}, so historical month-over-month changes cannot be computed yet.`,
      dataNote: 'Based on incomplete prior-period history.',
      actionView: 'reports',
    });
  } else {
    let topIncrease: { cat: Category; deltaMinor: number; pct: number } | null = null;
    for (const cat of categories.filter((c) => !c.deletedAt && c.kind === 'expense')) {
      const curSpent = calculateCategoryNetSpentMinor(
        cat.id,
        activeTx,
        curBounds.startDate,
        curBounds.endDate,
        settings.primaryCurrency,
        rates
      ).spentMinor;
      const prevSpent = calculateCategoryNetSpentMinor(
        cat.id,
        activeTx,
        prevBounds.startDate,
        prevBounds.endDate,
        settings.primaryCurrency,
        rates
      ).spentMinor;

      if (prevSpent > 0 && curSpent > prevSpent) {
        const deltaMinor = curSpent - prevSpent;
        const pct = Math.round((deltaMinor / prevSpent) * 100);
        if (!topIncrease || deltaMinor > topIncrease.deltaMinor) {
          topIncrease = { cat, deltaMinor, pct };
        }
      }
    }

    if (topIncrease) {
      insights.push({
        id: `mom-increase-${topIncrease.cat.id}`,
        severity: 'warning',
        title: `Higher ${topIncrease.cat.name} spending vs last month`,
        description: `You have spent ${formatMoney(
          topIncrease.deltaMinor,
          settings.primaryCurrency,
          settings.locale,
          settings.numberFormat
        )} (+${topIncrease.pct}%) more on ${topIncrease.cat.name} than in ${prevBounds.label}.`,
        dataNote: `Compared against ${prevBounds.label}.`,
        actionView: 'reports',
      });
    }
  }

  // 3. Upcoming recurring payments
  const upcoming = getUpcomingRecurringOccurrences(
    recurringRules,
    activeTx,
    settings.upcomingBillDaysAhead,
    todayIso
  );
  if (upcoming.length > 0) {
    const next = upcoming[0];
    const whenText =
      next.daysUntilDue < 0
        ? `${Math.abs(next.daysUntilDue)} day(s) overdue`
        : next.daysUntilDue === 0
        ? 'due today'
        : `due in ${next.daysUntilDue} day(s)`;
    insights.push({
      id: `upcoming-bill-${next.rule.id}`,
      severity: next.isOverdue ? 'danger' : 'info',
      title: `Upcoming: ${next.rule.title}`,
      description: `${formatMoney(
        next.rule.amountMinor,
        next.rule.currency,
        settings.locale,
        settings.numberFormat
      )} is ${whenText} (${next.dueDate}).`,
      dataNote: null,
      actionView: 'recurring',
    });
  }

  // 4. Savings goal progress
  const activeGoals = goals.filter((g) => !g.deletedAt && g.status === 'active');
  if (activeGoals.length > 0) {
    const progresses = activeGoals
      .map((g) => calculateGoalProgress(g, contributions, todayIso))
      .sort((a, b) => b.progressPct - a.progressPct);
    const topGoal = progresses[0];
    if (topGoal && topGoal.savedMinor > 0) {
      insights.push({
        id: `goal-progress-${topGoal.goal.id}`,
        severity: 'success',
        title: `${topGoal.goal.name}: ${topGoal.progressPct}% funded`,
        description: `You have saved ${formatMoney(
          topGoal.savedMinor,
          topGoal.goal.currency,
          settings.locale,
          settings.numberFormat
        )} toward your ${formatMoney(
          topGoal.goal.targetAmountMinor,
          topGoal.goal.currency,
          settings.locale,
          settings.numberFormat
        )} target.`,
        dataNote: null,
        actionView: 'goals',
      });
    }
  }

  return insights;
}
