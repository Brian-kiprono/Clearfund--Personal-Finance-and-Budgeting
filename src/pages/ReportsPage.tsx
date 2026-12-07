import { useMemo, useState } from 'react';
import { BarChart3, Download, FileJson, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { calculateAccountBalanceMinor } from '@/src/engine/balances';
import { serializeWorkspaceBackup } from '@/src/engine/backup';
import { exportTransactionsToCsv } from '@/src/engine/csv';
import { addMonthsIso, getCurrentMonthKey, getMonthBounds, getTodayIso } from '@/src/engine/dates';
import { calculateGoalProgress } from '@/src/engine/goals';
import { convertMinorUnits, formatMoney, minorToDecimalNumber } from '@/src/engine/money';
import { localRepos } from '@/src/repositories';
import { useFinanceStore } from '@/src/store/useFinanceStore';

export function ReportsPage() {
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const savingsGoals = useFinanceStore((s) => s.savingsGoals);
  const savingsContributions = useFinanceStore((s) => s.savingsContributions);
  const exchangeRates = useFinanceStore((s) => s.exchangeRates);
  const settings = useFinanceStore((s) => s.settings);

  const today = getTodayIso();
  const defaultMonthBounds = getMonthBounds(getCurrentMonthKey(today));
  const [dateFrom, setDateFrom] = useState(addMonthsIso(defaultMonthBounds.startDate, -5));
  const [dateTo, setDateTo] = useState(defaultMonthBounds.endDate);
  const [accountFilter, setAccountFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const filteredTx = useMemo(() => {
    return transactions.filter((tx) => {
      if (tx.date < dateFrom || tx.date > dateTo) return false;
      if (
        accountFilter !== 'all' &&
        tx.accountId !== accountFilter &&
        tx.destinationAccountId !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      return true;
    });
  }, [transactions, dateFrom, dateTo, accountFilter, categoryFilter]);

  const summary = useMemo(() => {
    let incomeMinor = 0;
    let expenseMinor = 0;
    let refundMinor = 0;
    let transferMinor = 0;
    const byCategory = new Map<string, number>();
    const byMonth = new Map<string, { incomeMinor: number; expenseMinor: number }>();

    for (const tx of filteredTx) {
      let amt = tx.amountMinor;
      if (tx.currency !== settings.primaryCurrency) {
        const conv = convertMinorUnits(
          tx.amountMinor,
          tx.currency,
          settings.primaryCurrency,
          exchangeRates
        );
        if (conv === null) continue;
        amt = conv;
      }

      const month = tx.date.slice(0, 7);
      const mBucket = byMonth.get(month) ?? { incomeMinor: 0, expenseMinor: 0 };

      if (tx.type === 'income') {
        incomeMinor += amt;
        mBucket.incomeMinor += amt;
        if (tx.categoryId) {
          byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) + amt);
        }
      } else if (tx.type === 'expense') {
        expenseMinor += amt;
        mBucket.expenseMinor += amt;
        if (tx.categoryId) {
          byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) + amt);
        }
      } else if (tx.type === 'refund') {
        refundMinor += amt;
        mBucket.expenseMinor -= amt;
        if (tx.categoryId) {
          byCategory.set(tx.categoryId, (byCategory.get(tx.categoryId) ?? 0) - amt);
        }
      } else if (tx.type === 'transfer') {
        transferMinor += amt;
      }

      byMonth.set(month, mBucket);
    }

    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const categoryRows = Array.from(byCategory.entries())
      .map(([catId, totalMinor]) => ({
        category: categoryMap.get(catId),
        totalMinor,
      }))
      .filter((r) => r.category)
      .sort((a, b) => b.totalMinor - a.totalMinor);

    const monthlyRows = Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, vals]) => ({
        month,
        income: minorToDecimalNumber(vals.incomeMinor, settings.primaryCurrency),
        expense: minorToDecimalNumber(Math.max(0, vals.expenseMinor), settings.primaryCurrency),
        incomeMinor: vals.incomeMinor,
        expenseMinor: vals.expenseMinor,
      }));

    return {
      incomeMinor,
      netExpenseMinor: expenseMinor - refundMinor,
      transferMinor,
      netSavingsMinor: incomeMinor - (expenseMinor - refundMinor),
      categoryRows,
      monthlyRows,
    };
  }, [filteredTx, categories, settings.primaryCurrency, exchangeRates]);

  const fmt = (minor: number, curr = settings.primaryCurrency) =>
    formatMoney(minor, curr, settings.locale, settings.numberFormat);

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(filteredTx, accounts, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearfund-report-${dateFrom}-to-${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJsonBackup = async () => {
    const data = await localRepos.portability.exportAll();
    const json = serializeWorkspaceBackup(data);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearfund-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Financial Reports & Analytics
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Analyze income, expenses, accounts, savings goals, and recurring obligations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredTx.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void handleExportJsonBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
          >
            <FileJson className="w-3.5 h-3.5" />
            JSON Backup
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Account</label>
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="all">All Accounts (Including Archived)</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} {a.archived ? '(Archived)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {transactions.length === 0 && accounts.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title="No financial data to report"
          description="Record accounts and transactions to generate income, expense, category, and account reports."
        />
      ) : (
        <>
          {/* Headline KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Income</p>
              <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {fmt(summary.incomeMinor)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Net Expenses</p>
              <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                {fmt(summary.netExpenseMinor)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Net Surplus / Deficit</p>
              <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {fmt(summary.netSavingsMinor)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Transfer Volume</p>
              <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200">
                {fmt(summary.transferMinor)}
              </p>
            </div>
          </div>

          {/* Monthly Comparison Chart */}
          {summary.monthlyRows.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Monthly Comparison ({dateFrom} to {dateTo})
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.monthlyRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#64748b" />
                    <YAxis tick={{ fontSize: 11 }} stroke="#64748b" width={60} />
                    <Tooltip />
                    <Bar dataKey="income" name="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expense" name="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Category Breakdown + Account Report */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
                Category Breakdown
              </h3>
              {summary.categoryRows.length === 0 ? (
                <p className="text-xs text-slate-500">No categorized records in selected range.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {summary.categoryRows.map((row) => (
                    <div
                      key={row.category!.id}
                      className="py-2.5 flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm"
                          style={{ backgroundColor: row.category!.color }}
                        />
                        <span className="text-slate-800 dark:text-slate-200">
                          {row.category!.name}
                        </span>
                        <span className="text-xs text-slate-400 capitalize">
                          ({row.category!.kind})
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-medium">
                        {fmt(row.totalMinor)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-6">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
                  Account Report (Includes Archived History)
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {accounts.map((acc) => (
                    <div key={acc.id} className="py-2 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white">
                          {acc.name}
                        </span>
                        {acc.archived && (
                          <span className="ml-2 text-xs text-slate-400">(Archived)</span>
                        )}
                      </div>
                      <span className="font-mono tabular-nums font-semibold">
                        {fmt(calculateAccountBalanceMinor(acc, transactions), acc.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
                  Savings Goals & Recurring Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  {recurringRules.filter((r) => r.active).length} active recurring rule(s) ·{' '}
                  {savingsGoals.length} savings goal(s)
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {savingsGoals.map((g) => {
                    const prog = calculateGoalProgress(g, savingsContributions, today);
                    return (
                      <div key={g.id} className="py-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {g.name}
                        </span>
                        <span className="font-mono tabular-nums">
                          {fmt(prog.savedMinor, g.currency)} / {fmt(g.targetAmountMinor, g.currency)}{' '}
                          ({prog.progressPct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
