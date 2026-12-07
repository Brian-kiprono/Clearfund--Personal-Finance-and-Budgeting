import { useMemo } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Landmark,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/src/components/ui/EmptyState';
import {
  calculateAccountBalanceMinor,
  calculateBalancesByCurrency,
  convertCurrencyGroupsToPrimary,
} from '@/src/engine/balances';
import { calculateCategoryNetSpentMinor, calculatePeriodBudgetSummary } from '@/src/engine/budgets';
import { calculateCashFlowReport } from '@/src/engine/cashflow';
import {
  formatDisplayDate,
  getCurrentMonthKey,
  getMonthBounds,
  getPreviousMonthKey,
  getTodayIso,
} from '@/src/engine/dates';
import { calculateGoalProgress } from '@/src/engine/goals';
import { generateFinancialInsights } from '@/src/engine/insights';
import { convertMinorUnits, formatMoney, minorToDecimalNumber } from '@/src/engine/money';
import { getUpcomingRecurringOccurrences } from '@/src/engine/recurring';
import { useFinanceStore } from '@/src/store/useFinanceStore';

export function OverviewPage() {
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgetPeriods = useFinanceStore((s) => s.budgetPeriods);
  const budgetAllocations = useFinanceStore((s) => s.budgetAllocations);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const savingsGoals = useFinanceStore((s) => s.savingsGoals);
  const savingsContributions = useFinanceStore((s) => s.savingsContributions);
  const exchangeRates = useFinanceStore((s) => s.exchangeRates);
  const settings = useFinanceStore((s) => s.settings);

  const setActiveView = useFinanceStore((s) => s.setActiveView);
  const setQuickAddModalOpen = useFinanceStore((s) => s.setQuickAddModalOpen);
  const loadExampleDataset = useFinanceStore((s) => s.loadExampleDataset);

  const todayIso = getTodayIso();
  const monthKey = getCurrentMonthKey(todayIso);
  const monthBounds = getMonthBounds(monthKey);
  const prevMonthKey = getPreviousMonthKey(monthKey);

  const currencyGroups = useMemo(
    () => calculateBalancesByCurrency(accounts, transactions, { includeArchived: false }),
    [accounts, transactions]
  );

  const primaryBalanceConversion = useMemo(
    () => convertCurrencyGroupsToPrimary(currencyGroups, settings.primaryCurrency, exchangeRates),
    [currencyGroups, settings.primaryCurrency, exchangeRates]
  );

  const currentPeriod = useMemo(
    () => budgetPeriods.find((p) => p.periodKey === monthKey) ?? null,
    [budgetPeriods, monthKey]
  );

  const previousPeriod = useMemo(
    () => budgetPeriods.find((p) => p.periodKey === prevMonthKey) ?? null,
    [budgetPeriods, prevMonthKey]
  );

  const budgetSummary = useMemo(() => {
    if (!currentPeriod) return null;
    return calculatePeriodBudgetSummary({
      period: currentPeriod,
      previousPeriod,
      categories,
      allocations: budgetAllocations,
      previousAllocations: budgetAllocations,
      accounts,
      transactions,
      rates: exchangeRates,
      warningThresholdPct: settings.budgetWarningThresholdPct,
    });
  }, [
    currentPeriod,
    previousPeriod,
    categories,
    budgetAllocations,
    accounts,
    transactions,
    exchangeRates,
    settings.budgetWarningThresholdPct,
  ]);

  const monthlyTotals = useMemo(() => {
    let incomeMinor = 0;
    let expenseMinor = 0;
    const unconverted = new Set<string>();

    for (const tx of transactions) {
      if (tx.date < monthBounds.startDate || tx.date > monthBounds.endDate) continue;
      if (tx.type !== 'income' && tx.type !== 'expense' && tx.type !== 'refund') continue;

      let amt = tx.amountMinor;
      if (tx.currency !== settings.primaryCurrency) {
        const conv = convertMinorUnits(
          tx.amountMinor,
          tx.currency,
          settings.primaryCurrency,
          exchangeRates
        );
        if (conv === null) {
          unconverted.add(tx.currency);
          continue;
        }
        amt = conv;
      }

      if (tx.type === 'income') incomeMinor += amt;
      else if (tx.type === 'expense') expenseMinor += amt;
      else if (tx.type === 'refund') expenseMinor -= amt;
    }

    return { incomeMinor, expenseMinor, unconverted: Array.from(unconverted) };
  }, [transactions, monthBounds, settings.primaryCurrency, exchangeRates]);

  const cashFlowSummary = useMemo(
    () =>
      calculateCashFlowReport({
        accounts,
        transactions,
        recurringRules,
        rates: exchangeRates,
        primaryCurrency: settings.primaryCurrency,
        granularity: 'monthly',
        periodsBack: 6,
        projectedMonthsAhead: 0,
        todayIso,
      }),
    [accounts, transactions, recurringRules, exchangeRates, settings.primaryCurrency, todayIso]
  );

  const spendingByCategory = useMemo(() => {
    const items: Array<{ name: string; value: number; color: string; minor: number }> = [];
    for (const cat of categories) {
      if (cat.archived || cat.kind === 'income') continue;
      const { spentMinor } = calculateCategoryNetSpentMinor(
        cat.id,
        transactions,
        monthBounds.startDate,
        monthBounds.endDate,
        settings.primaryCurrency,
        exchangeRates
      );
      if (spentMinor > 0) {
        items.push({
          name: cat.name,
          minor: spentMinor,
          value: minorToDecimalNumber(spentMinor, settings.primaryCurrency),
          color: cat.color,
        });
      }
    }
    return items.sort((a, b) => b.minor - a.minor);
  }, [categories, transactions, monthBounds, settings.primaryCurrency, exchangeRates]);

  const upcomingBills = useMemo(
    () => getUpcomingRecurringOccurrences(recurringRules, transactions, 30, todayIso).slice(0, 5),
    [recurringRules, transactions, todayIso]
  );

  const totalSavingsGoalsMinor = useMemo(() => {
    let total = 0;
    for (const goal of savingsGoals) {
      if (goal.currency !== settings.primaryCurrency) continue;
      total += calculateGoalProgress(goal, savingsContributions, todayIso).savedMinor;
    }
    return total;
  }, [savingsGoals, savingsContributions, settings.primaryCurrency, todayIso]);

  const insights = useMemo(
    () =>
      generateFinancialInsights({
        monthKey,
        budgetSummary,
        categories,
        transactions,
        recurringRules,
        goals: savingsGoals,
        contributions: savingsContributions,
        rates: exchangeRates,
        settings,
        todayIso,
      }),
    [
      monthKey,
      budgetSummary,
      categories,
      transactions,
      recurringRules,
      savingsGoals,
      savingsContributions,
      exchangeRates,
      settings,
      todayIso,
    ]
  );

  const recentTransactions = useMemo(
    () => [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    [transactions]
  );

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const fmt = (minor: number, currency = settings.primaryCurrency) =>
    formatMoney(minor, currency, settings.locale, settings.numberFormat);

  const hasAnyAccountsOrTx = accounts.length > 0 || transactions.length > 0;

  if (!hasAnyAccountsOrTx) {
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white text-balance">
              Welcome to your personal finance workspace
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Clearfund starts honestly with zero fabricated figures. Every balance, envelope, and
              chart is calculated strictly from your recorded accounts and transactions stored locally
              in IndexedDB.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveView('accounts')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700"
              >
                <Landmark className="w-4 h-4" />
                Create First Account
              </button>
              <button
                type="button"
                onClick={() => setQuickAddOpenOrNavigate()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-4 h-4" />
                Record Transaction
              </button>
              <button
                type="button"
                onClick={() => void loadExampleDataset()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Sparkles className="w-4 h-4" />
                Load Example Dataset (KES)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  function setQuickAddOpenOrNavigate() {
    if (accounts.length === 0) {
      setActiveView('accounts');
    } else {
      setQuickAddModalOpen(true);
    }
  }

  const cashFlowChartData = cashFlowSummary.historicalBuckets.map((b) => ({
    name: b.label,
    Income: minorToDecimalNumber(b.incomeMinor, settings.primaryCurrency),
    Expenses: minorToDecimalNumber(b.expenseMinor, settings.primaryCurrency),
  }));

  const hasCashFlowData = cashFlowChartData.some((d) => d.Income > 0 || d.Expenses > 0);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Account Balances</span>
            <Landmark className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {fmt(primaryBalanceConversion.totalMinor)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {currencyGroups.length <= 1
              ? `Across ${accounts.filter((a) => !a.archived).length} active account(s)`
              : primaryBalanceConversion.missingRateCurrencies.length > 0
              ? `Unconverted: ${primaryBalanceConversion.missingRateCurrencies.join(', ')}`
              : `Includes ${currencyGroups.length} currencies via manual rates`}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Ready to Assign ({monthBounds.label})</span>
            <Wallet className="w-4 h-4" />
          </div>
          <p
            className={`mt-2 text-2xl font-display font-bold font-mono tabular-nums ${
              (budgetSummary?.readyToAssignMinor ?? 0) < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {fmt(budgetSummary?.readyToAssignMinor ?? 0)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Remaining in envelopes: {fmt(budgetSummary?.totalAvailableInEnvelopesMinor ?? 0)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Monthly Income / Expenses</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-lg font-display font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              +{fmt(monthlyTotals.incomeMinor)}
            </span>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-lg font-display font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
              -{fmt(monthlyTotals.expenseMinor)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Net this month:{' '}
            <span className="font-mono tabular-nums">
              {fmt(monthlyTotals.incomeMinor - monthlyTotals.expenseMinor)}
            </span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Savings Goals & Upcoming Bills</span>
            <CalendarClock className="w-4 h-4" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {fmt(totalSavingsGoalsMinor)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {upcomingBills.length} bill(s) due in next 30 days
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Income vs Expenses (Last 6 Months)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Actual recorded cash inflows and outflows in {settings.primaryCurrency}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('cashflow')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              Cash Flow <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {!hasCashFlowData ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 text-center px-4">
              Record income or expense transactions to visualize monthly cash flow.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashFlowChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#64748b" width={60} />
                  <Tooltip />
                  <Bar dataKey="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Spending by Category
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{monthBounds.label}</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('reports')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              Full Report <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {spendingByCategory.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 text-center px-4">
              No categorized expenses recorded in {monthBounds.label}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={spendingByCategory.slice(0, 6)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={2}
                    >
                      {spendingByCategory.slice(0, 6).map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {spendingByCategory.slice(0, 5).map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-200 truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                      {fmt(item.minor)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Insights, Accounts, Upcoming Obligations, Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Transactions */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => setActiveView('transactions')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <EmptyState
              icon={<TrendingDown className="w-5 h-5" />}
              title="No transactions recorded"
              description="Log your first expense, income, or transfer to populate your ledger."
              actionLabel="Add Transaction"
              onAction={() => setQuickAddModalOpen(true)}
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.map((tx) => {
                const acc = accountMap.get(tx.accountId);
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const isPositive =
                  tx.type === 'income' ||
                  tx.type === 'refund' ||
                  (tx.type === 'adjustment' && tx.adjustmentDirection === 'increase');
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {formatDisplayDate(tx.date, settings.dateFormat)}
                        {' · '}
                        {tx.type === 'transfer' ? 'Transfer' : cat?.name ?? 'Uncategorized'}
                        {' · '}
                        {acc?.name ?? 'Account'}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-medium shrink-0 ${
                        tx.type === 'transfer'
                          ? 'text-slate-700 dark:text-slate-300'
                          : isPositive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'transfer' ? '' : isPositive ? '+' : '-'}
                      {fmt(tx.amountMinor, tx.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Insights & Upcoming Bills */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Financial Insights
            </h2>
            <div className="space-y-2.5">
              {insights.slice(0, 4).map((ins) => (
                <button
                  key={ins.id}
                  type="button"
                  onClick={() => setActiveView(ins.actionView)}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <p
                    className={`text-xs font-semibold ${
                      ins.severity === 'danger'
                        ? 'text-rose-600 dark:text-rose-400'
                        : ins.severity === 'warning'
                        ? 'text-amber-600 dark:text-amber-400'
                        : ins.severity === 'success'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {ins.title}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {ins.description}
                  </p>
                  {ins.dataNote && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      {ins.dataNote}
                    </p>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Account Snapshot
              </h2>
              <button
                type="button"
                onClick={() => setActiveView('accounts')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Manage
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {accounts
                .filter((a) => !a.archived)
                .slice(0, 4)
                .map((acc) => {
                  const bal = calculateAccountBalanceMinor(acc, transactions);
                  return (
                    <div key={acc.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {acc.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {acc.provider || acc.type.replace('_', ' ')}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {fmt(bal, acc.currency)}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
