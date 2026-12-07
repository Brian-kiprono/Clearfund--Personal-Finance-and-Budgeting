import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Info, Plus } from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import { calculatePeriodBudgetSummary } from '@/src/engine/budgets';
import {
  getCurrentMonthKey,
  getMonthBounds,
  getNextMonthKey,
  getPreviousMonthKey,
  getTodayIso,
  getWeekBounds,
} from '@/src/engine/dates';
import { formatMoney, minorToInputString, parseAmountToMinor } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { BudgetPeriod } from '@/src/types/finance';

export function BudgetsPage() {
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const budgetPeriods = useFinanceStore((s) => s.budgetPeriods);
  const budgetAllocations = useFinanceStore((s) => s.budgetAllocations);
  const exchangeRates = useFinanceStore((s) => s.exchangeRates);
  const settings = useFinanceStore((s) => s.settings);

  const ensureBudgetPeriod = useFinanceStore((s) => s.ensureBudgetPeriod);
  const saveBudgetPeriod = useFinanceStore((s) => s.saveBudgetPeriod);
  const setCategoryAllocation = useFinanceStore((s) => s.setCategoryAllocation);
  const moveBudgetMoney = useFinanceStore((s) => s.moveBudgetMoney);

  const [periodMode, setPeriodMode] = useState<'monthly' | 'weekly' | 'custom'>('monthly');
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [customStart, setCustomStart] = useState(getTodayIso());
  const [customEnd, setCustomEnd] = useState(getTodayIso());
  const [customLabel, setCustomLabel] = useState('Custom Period');
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [allocDraft, setAllocDraft] = useState('');

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveFromCat, setMoveFromCat] = useState('');
  const [moveToCat, setMoveToCat] = useState('');
  const [moveAmountInput, setMoveAmountInput] = useState('');

  const [showRolloverDocs, setShowRolloverDocs] = useState(false);

  const activePeriodKey = useMemo(() => {
    if (periodMode === 'monthly') return monthKey;
    if (periodMode === 'weekly') return getWeekBounds(getTodayIso()).periodKey;
    const customPeriods = budgetPeriods.filter((p) => p.periodType === 'custom');
    return customPeriods[0]?.periodKey ?? monthKey;
  }, [periodMode, monthKey, budgetPeriods]);

  useEffect(() => {
    if (periodMode === 'monthly') {
      const bounds = getMonthBounds(monthKey);
      void ensureBudgetPeriod(monthKey, 'monthly', bounds.label, bounds.startDate, bounds.endDate);
    } else if (periodMode === 'weekly') {
      const w = getWeekBounds(getTodayIso());
      void ensureBudgetPeriod(w.periodKey, 'weekly', w.label, w.startDate, w.endDate);
    }
  }, [periodMode, monthKey, ensureBudgetPeriod]);

  const activePeriod: BudgetPeriod | null = useMemo(
    () => budgetPeriods.find((p) => p.periodKey === activePeriodKey) ?? null,
    [budgetPeriods, activePeriodKey]
  );

  const previousPeriod: BudgetPeriod | null = useMemo(() => {
    if (!activePeriod || activePeriod.periodType !== 'monthly') return null;
    const prevKey = getPreviousMonthKey(activePeriod.periodKey);
    return budgetPeriods.find((p) => p.periodKey === prevKey) ?? null;
  }, [activePeriod, budgetPeriods]);

  const summary = useMemo(() => {
    if (!activePeriod) return null;
    return calculatePeriodBudgetSummary({
      period: activePeriod,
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
    activePeriod,
    previousPeriod,
    categories,
    budgetAllocations,
    accounts,
    transactions,
    exchangeRates,
    settings.budgetWarningThresholdPct,
  ]);

  const fmt = (minor: number) =>
    formatMoney(
      minor,
      activePeriod?.currency ?? settings.primaryCurrency,
      settings.locale,
      settings.numberFormat
    );

  const handleSaveInlineAllocation = async (categoryId: string) => {
    if (!activePeriod) return;
    const minor = parseAmountToMinor(allocDraft || '0', activePeriod.currency);
    if (minor !== null && minor >= 0) {
      await setCategoryAllocation(activePeriod.id, categoryId, minor);
    }
    setEditingCatId(null);
  };

  const handleCreateCustomPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabel.trim() || customEnd < customStart) return;
    const key = `custom-${customStart}-${customEnd}`;
    await ensureBudgetPeriod(key, 'custom', customLabel.trim(), customStart, customEnd);
    setPeriodMode('custom');
    setCustomModalOpen(false);
  };

  const handleMoveMoney = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeriod) return;
    const amt = parseAmountToMinor(moveAmountInput, activePeriod.currency);
    if (!amt || amt <= 0 || !moveFromCat || !moveToCat) return;
    await moveBudgetMoney(activePeriod.id, moveFromCat, moveToCat, amt);
    setMoveOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Period Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Envelope Budget Planner
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Assign available money intentionally to each category before you spend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['monthly', 'weekly', 'custom'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (m === 'custom' && !budgetPeriods.some((p) => p.periodType === 'custom')) {
                    setCustomModalOpen(true);
                  } else {
                    setPeriodMode(m);
                  }
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  periodMode === m
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {periodMode === 'monthly' && (
            <div className="inline-flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1">
              <button
                type="button"
                onClick={() => setMonthKey((k) => getPreviousMonthKey(k))}
                aria-label="Previous month"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium min-w-[130px] text-center">
                {getMonthBounds(monthKey).label}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey((k) => getNextMonthKey(k))}
                aria-label="Next month"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {periodMode === 'custom' && (
            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
              New Custom Period
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const expenseCats = categories.filter((c) => !c.archived && c.kind !== 'income');
              setMoveFromCat(expenseCats[0]?.id ?? '');
              setMoveToCat(expenseCats[1]?.id ?? '');
              setMoveAmountInput('');
              setMoveOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 whitespace-nowrap"
          >
            <ArrowLeftRight className="w-4 h-4" />
            Move Money
          </button>
        </div>
      </div>

      {/* Budget Math Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Ready to Assign</p>
            <p
              className={`mt-1 text-xl font-display font-bold font-mono tabular-nums ${
                summary.readyToAssignMinor < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {fmt(summary.readyToAssignMinor)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Unassigned on-budget cash</p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Allocated This Period</p>
            <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {fmt(summary.totalAllocatedMinor)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Rollover in: {fmt(summary.totalRolloverInMinor)}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Spent (Net Refunds)</p>
            <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {fmt(summary.totalSpentMinor)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {activePeriod?.startDate} to {activePeriod?.endDate}
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Remaining in Envelopes</p>
            <p className="mt-1 text-xl font-display font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {fmt(summary.totalAvailableInEnvelopesMinor)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Available to spend</p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Overspent</p>
            <p
              className={`mt-1 text-xl font-display font-bold font-mono tabular-nums ${
                summary.totalOverspentMinor > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {fmt(summary.totalOverspentMinor)}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {summary.totalOverspentMinor > 0 ? 'Cover from another envelope' : 'No overspending'}
            </p>
          </div>
        </div>
      )}

      {/* Rollover Setting & Explanation */}
      {activePeriod && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={activePeriod.rolloverEnabled}
              onChange={(e) =>
                void saveBudgetPeriod({
                  ...activePeriod,
                  rolloverEnabled: e.target.checked,
                  updatedAt: new Date().toISOString(),
                  version: activePeriod.version + 1,
                })
              }
              className="rounded border-slate-300 text-emerald-600"
            />
            <span>Enable positive envelope rollover from previous period</span>
          </label>
          <button
            type="button"
            onClick={() => setShowRolloverDocs((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
          >
            <Info className="w-3.5 h-3.5" />
            {showRolloverDocs ? 'Hide rollover rules' : 'How rollover calculations work'}
          </button>
        </div>
      )}

      {showRolloverDocs && (
        <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-1">
          <p className="font-semibold text-slate-900 dark:text-white">
            Rollover & Ready-to-Assign Rules
          </p>
          <p>
            1. Positive unspent category balances from the previous month carry forward into{' '}
            <code className="font-mono">Rollover In</code> when rollover is enabled.
          </p>
          <p>
            2. Overspent envelopes do not carry negative category debt forward; they reduce your
            cash pool immediately so Ready to Assign stays honest.
          </p>
          <p>
            3. Click any category&apos;s Allocated figure to edit it inline, or use Move Money to
            shift funds between categories.
          </p>
        </div>
      )}

      {/* Envelope Table */}
      {summary && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 text-left">Category Envelope</th>
                  <th className="px-4 py-3 text-right">Rollover</th>
                  <th className="px-4 py-3 text-right">Allocated</th>
                  <th className="px-4 py-3 text-right">Spent</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3 text-left min-w-[160px]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summary.categories.map((row) => {
                  const isEditing = editingCatId === row.category.id;
                  const barColor =
                    row.status === 'overspent'
                      ? 'bg-rose-600'
                      : row.status === 'approaching'
                      ? 'bg-amber-500'
                      : 'bg-emerald-600';

                  return (
                    <tr
                      key={row.category.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: row.category.color }}
                          />
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {row.category.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                              {row.category.group}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                        {fmt(row.rolloverInMinor)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        {isEditing && activePeriod ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              autoFocus
                              value={allocDraft}
                              onChange={(e) => setAllocDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  void handleSaveInlineAllocation(row.category.id);
                                } else if (e.key === 'Escape') {
                                  setEditingCatId(null);
                                }
                              }}
                              onBlur={() => void handleSaveInlineAllocation(row.category.id)}
                              className="w-28 px-2 py-1 text-right text-sm font-mono tabular-nums rounded border border-emerald-600 bg-white dark:bg-slate-950"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!activePeriod) return;
                              setEditingCatId(row.category.id);
                              setAllocDraft(
                                minorToInputString(row.allocatedMinor, activePeriod.currency)
                              );
                            }}
                            className="px-2 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 font-mono tabular-nums font-medium text-slate-900 dark:text-white"
                            title="Click to edit allocation"
                          >
                            {fmt(row.allocatedMinor)}
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {fmt(row.spentMinor)}
                      </td>

                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          row.availableMinor < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : row.availableMinor > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {fmt(row.availableMinor)}
                      </td>

                      <td className="px-4 py-3">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={`font-medium ${
                                row.status === 'overspent'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : row.status === 'approaching'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : row.status === 'unallocated'
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {row.status === 'overspent'
                                ? 'Overspent'
                                : row.status === 'approaching'
                                ? 'Near limit'
                                : row.status === 'unallocated'
                                ? 'Unallocated'
                                : 'On track'}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {Math.min(999, row.utilizationPct)}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(100, Math.max(0, row.utilizationPct))}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Move Money Modal */}
      <Modal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title="Move Money Between Envelopes"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleMoveMoney} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              From Category
            </label>
            <select
              value={moveFromCat}
              onChange={(e) => setMoveFromCat(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {categories
                .filter((c) => !c.archived && c.kind !== 'income')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              To Category
            </label>
            <select
              value={moveToCat}
              onChange={(e) => setMoveToCat(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {categories
                .filter((c) => !c.archived && c.kind !== 'income' && c.id !== moveFromCat)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Amount ({activePeriod?.currency ?? settings.primaryCurrency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={moveAmountInput}
              onChange={(e) => setMoveAmountInput(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setMoveOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
            >
              Move Funds
            </button>
          </div>
        </form>
      </Modal>

      {/* Custom Budget Period Modal */}
      <Modal
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        title="Create Custom Budget Period"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateCustomPeriod} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Period Name
            </label>
            <input
              type="text"
              required
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="e.g., Holiday Travel Budget"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                End Date
              </label>
              <input
                type="date"
                required
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setCustomModalOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
            >
              Create Period
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
