import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Edit3, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Modal } from '@/src/components/ui/Modal';
import { SUPPORTED_CURRENCIES } from '@/src/config/currencies';
import { formatDisplayDate, getTodayIso } from '@/src/engine/dates';
import { calculateGoalProgress } from '@/src/engine/goals';
import { formatMoney, minorToInputString, parseAmountToMinor } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { GoalStatus, SavingsContribution, SavingsGoal } from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import { savingsContributionInputSchema, savingsGoalInputSchema } from '@/src/validation/schemas';

export function GoalsPage() {
  const accounts = useFinanceStore((s) => s.accounts).filter((a) => !a.archived);
  const goals = useFinanceStore((s) => s.savingsGoals);
  const contributions = useFinanceStore((s) => s.savingsContributions);
  const settings = useFinanceStore((s) => s.settings);

  const saveGoal = useFinanceStore((s) => s.saveGoal);
  const deleteGoal = useFinanceStore((s) => s.deleteGoal);
  const recordGoalContribution = useFinanceStore((s) => s.recordGoalContribution);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null);

  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribKind, setContribKind] = useState<'deposit' | 'withdrawal'>('deposit');
  const [contribAccountId, setContribAccountId] = useState('');
  const [contribAmountInput, setContribAmountInput] = useState('');
  const [contribDate, setContribDate] = useState(getTodayIso());
  const [contribNotes, setContribNotes] = useState('');
  const [contribError, setContribError] = useState<string | null>(null);

  // Goal form state
  const [name, setName] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [currency, setCurrency] = useState(settings.primaryCurrency);
  const [targetDate, setTargetDate] = useState('');
  const [fundingAccountId, setFundingAccountId] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<GoalStatus>('active');
  const [goalError, setGoalError] = useState<string | null>(null);

  const progresses = useMemo(
    () => goals.map((g) => calculateGoalProgress(g, contributions, getTodayIso())),
    [goals, contributions]
  );

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const openCreateGoal = () => {
    setEditingGoal(null);
    setName('');
    setTargetInput('');
    setCurrency(settings.primaryCurrency);
    setTargetDate('');
    setFundingAccountId(accounts[0]?.id ?? '');
    setDescription('');
    setStatus('active');
    setGoalError(null);
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setName(g.name);
    setTargetInput(minorToInputString(g.targetAmountMinor, g.currency));
    setCurrency(g.currency);
    setTargetDate(g.targetDate ?? '');
    setFundingAccountId(g.fundingAccountId ?? '');
    setDescription(g.description);
    setStatus(g.status);
    setGoalError(null);
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setGoalError(null);
    const targetAmountMinor = parseAmountToMinor(targetInput, currency);
    if (!targetAmountMinor || targetAmountMinor <= 0) {
      setGoalError('Enter a valid target amount greater than zero.');
      return;
    }

    const parsed = savingsGoalInputSchema.safeParse({
      name,
      targetAmountMinor,
      currency,
      targetDate: targetDate || null,
      fundingAccountId: fundingAccountId || null,
      description,
      status,
    });

    if (!parsed.success) {
      setGoalError(parsed.error.issues[0]?.message ?? 'Invalid goal fields.');
      return;
    }

    const now = new Date().toISOString();
    const record: SavingsGoal = editingGoal
      ? { ...editingGoal, ...parsed.data, updatedAt: now, version: editingGoal.version + 1 }
      : {
          id: createStableId('goal'),
          ownerId: 'local-workspace',
          ...parsed.data,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };

    await saveGoal(record);
    setGoalModalOpen(false);
  };

  const openContributionModal = (goal: SavingsGoal, kind: 'deposit' | 'withdrawal') => {
    setContribGoal(goal);
    setContribKind(kind);
    setContribAccountId(goal.fundingAccountId || accounts[0]?.id || 'manual-reserve');
    setContribAmountInput('');
    setContribDate(getTodayIso());
    setContribNotes('');
    setContribError(null);
  };

  const handleSaveContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    setContribError(null);
    const amountMinor = parseAmountToMinor(contribAmountInput, contribGoal.currency);
    if (!amountMinor || amountMinor <= 0) {
      setContribError('Enter a valid amount greater than zero.');
      return;
    }

    const parsed = savingsContributionInputSchema.safeParse({
      goalId: contribGoal.id,
      accountId: contribAccountId || 'manual-reserve',
      kind: contribKind,
      amountMinor,
      currency: contribGoal.currency,
      date: contribDate,
      notes: contribNotes,
    });

    if (!parsed.success) {
      setContribError(parsed.error.issues[0]?.message ?? 'Invalid contribution.');
      return;
    }

    const now = new Date().toISOString();
    const record: SavingsContribution = {
      id: createStableId('sc'),
      ownerId: 'local-workspace',
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };

    await recordGoalContribution(record);
    setContribGoal(null);
  };

  const fmt = (minor: number, curr: string) =>
    formatMoney(minor, curr, settings.locale, settings.numberFormat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Savings Goals
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track dedicated savings targets separately from account balances without double-counting
            income or expenses.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateGoal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Savings Goal
        </button>
      </div>

      {progresses.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="w-5 h-5" />}
          title="No savings goals created"
          description="Set targets for an emergency fund, new laptop, education, travel, or home purchase and track every contribution."
          actionLabel="Create First Goal"
          onAction={openCreateGoal}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {progresses.map(({ goal, savedMinor, remainingMinor, progressPct, estimatedMonthlyRequiredMinor }) => {
            const fundingAcc = goal.fundingAccountId
              ? accountMap.get(goal.fundingAccountId)
              : undefined;

            return (
              <div
                key={goal.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                        {goal.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                        {goal.status}
                        {fundingAcc ? ` · ${fundingAcc.name}` : ''}
                        {goal.targetDate
                          ? ` · Target ${formatDisplayDate(goal.targetDate, settings.dateFormat)}`
                          : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {progressPct}%
                    </span>
                  </div>

                  {goal.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {goal.description}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {fmt(savedMinor, goal.currency)} saved
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        of {fmt(goal.targetAmountMinor, goal.currency)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Remaining: <span className="font-mono">{fmt(remainingMinor, goal.currency)}</span>
                      {estimatedMonthlyRequiredMinor !== null && remainingMinor > 0 && (
                        <> · ~{fmt(estimatedMonthlyRequiredMinor, goal.currency)}/mo pace</>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openContributionModal(goal, 'deposit')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      Contribute
                    </button>
                    <button
                      type="button"
                      disabled={savedMinor === 0}
                      onClick={() => openContributionModal(goal, 'withdrawal')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Withdraw
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditGoal(goal)}
                      aria-label={`Edit ${goal.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(goal)}
                      aria-label={`Delete ${goal.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Goal Create / Edit Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={editingGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          {goalError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
              {goalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Goal Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Emergency Fund, New Laptop, Land Deposit"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Amount ({currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Date (Optional)
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Funding Account (Optional)
              </label>
              <select
                value={fundingAccountId}
                onChange={(e) => setFundingAccountId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">Any / Unlinked</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
            >
              {editingGoal ? 'Save Changes' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contribution / Withdrawal Modal */}
      <Modal
        open={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        title={
          contribKind === 'deposit'
            ? `Contribute to ${contribGoal?.name ?? ''}`
            : `Withdraw from ${contribGoal?.name ?? ''}`
        }
        subtitle="Tracked as goal allocation so your income and expense totals are never double-counted."
        maxWidthClass="max-w-md"
      >
        {contribGoal && (
          <form onSubmit={handleSaveContribution} className="space-y-4">
            {contribError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
                {contribError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount ({contribGoal.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={contribAmountInput}
                onChange={(e) => setContribAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {accounts.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Associated Account
                </label>
                <select
                  value={contribAccountId}
                  onChange={(e) => setContribAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={contribDate}
                onChange={(e) => setContribDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={contribNotes}
                onChange={(e) => setContribNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
              >
                {contribKind === 'deposit' ? 'Record Contribution' : 'Record Withdrawal'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await deleteGoal(deleteTarget.id);
        }}
        title="Delete Savings Goal"
        description={`Remove "${deleteTarget?.name ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
