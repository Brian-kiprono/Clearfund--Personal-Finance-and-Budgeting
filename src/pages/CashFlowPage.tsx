import { useMemo, useState } from 'react';
import { Info, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { calculateCashFlowReport } from '@/src/engine/cashflow';
import { getTodayIso } from '@/src/engine/dates';
import { formatMoney, minorToDecimalNumber } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';

export function CashFlowPage() {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const exchangeRates = useFinanceStore((s) => s.exchangeRates);
  const settings = useFinanceStore((s) => s.settings);
  const setQuickAddModalOpen = useFinanceStore((s) => s.setQuickAddModalOpen);

  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>(
    'monthly'
  );

  const report = useMemo(
    () =>
      calculateCashFlowReport({
        accounts,
        transactions,
        recurringRules,
        rates: exchangeRates,
        primaryCurrency: settings.primaryCurrency,
        granularity,
        periodsBack: granularity === 'daily' ? 14 : granularity === 'weekly' ? 8 : 6,
        projectedMonthsAhead: 3,
        todayIso: getTodayIso(),
      }),
    [accounts, transactions, recurringRules, exchangeRates, settings.primaryCurrency, granularity]
  );

  const fmt = (minor: number) =>
    formatMoney(minor, settings.primaryCurrency, settings.locale, settings.numberFormat);

  const chartData = [
    ...report.historicalBuckets.map((b) => ({
      label: b.label,
      ActualClosing: minorToDecimalNumber(b.closingBalanceMinor, settings.primaryCurrency),
      ProjectedClosing: null as number | null,
    })),
    ...report.projectedBuckets.map((b) => ({
      label: `${b.label} (Est.)`,
      ActualClosing: null as number | null,
      ProjectedClosing: minorToDecimalNumber(b.closingBalanceMinor, settings.primaryCurrency),
    })),
  ];

  const hasRecords = accounts.length > 0 || transactions.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Cash Flow & Projections
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track opening balances, inflows, outflows, transfers, and recurring-based projections.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto">
          {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGranularity(g)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                granularity === g
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {report.unconvertedCurrencies.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
          Currencies without manual exchange rates ({report.unconvertedCurrencies.join(', ')}) are
          excluded from {settings.primaryCurrency} totals. Add rates in Settings if needed.
        </div>
      )}

      {!hasRecords ? (
        <EmptyState
          icon={<TrendingUp className="w-5 h-5" />}
          title="No cash-flow history yet"
          description="Create an account and record transactions or recurring schedules to inspect historical cash movement and projected balances."
          actionLabel="Record Transaction"
          onAction={() => setQuickAddModalOpen(true)}
        />
      ) : (
        <>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Balance Trajectory (Actual vs Projected)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Historical closing balances are solid; future months are non-guaranteed estimates
                derived solely from active recurring rules.
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis tick={{ fontSize: 11 }} stroke="#64748b" width={64} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="ActualClosing"
                    name="Actual Balance"
                    stroke="#059669"
                    fill="#059669"
                    fillOpacity={0.15}
                  />
                  <Area
                    type="monotone"
                    dataKey="ProjectedClosing"
                    name="Estimated Future Balance"
                    stroke="#0284c7"
                    strokeDasharray="4 4"
                    fill="#0284c7"
                    fillOpacity={0.1}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Historical Cash Flow Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Historical Actual Cash Flow ({granularity})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-left">Period</th>
                    <th className="px-4 py-3 text-right">Opening</th>
                    <th className="px-4 py-3 text-right">Income</th>
                    <th className="px-4 py-3 text-right">Expenses</th>
                    <th className="px-4 py-3 text-right">Transfers</th>
                    <th className="px-4 py-3 text-right">Net Flow</th>
                    <th className="px-4 py-3 text-right">Closing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.historicalBuckets.map((b) => (
                    <tr key={b.key}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {b.label}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {fmt(b.openingBalanceMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{fmt(b.incomeMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        -{fmt(b.expenseMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {fmt(b.transferVolumeMinor)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${
                          b.netCashFlowMinor >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {fmt(b.netCashFlowMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {fmt(b.closingBalanceMinor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Projected Cash Flow Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Projected Cash Flow (Next 3 Months — Estimate Only)
              </h3>
              <span className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400">
                <Info className="w-3.5 h-3.5" />
                Based on active recurring rules
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 text-left">Projected Month</th>
                    <th className="px-4 py-3 text-right">Est. Opening</th>
                    <th className="px-4 py-3 text-right">Scheduled Income</th>
                    <th className="px-4 py-3 text-right">Scheduled Bills</th>
                    <th className="px-4 py-3 text-right">Est. Net</th>
                    <th className="px-4 py-3 text-right">Est. Closing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.projectedBuckets.map((b) => (
                    <tr key={b.key}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {b.label}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {fmt(b.openingBalanceMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{fmt(b.incomeMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        -{fmt(b.expenseMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {fmt(b.netCashFlowMinor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {fmt(b.closingBalanceMinor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
