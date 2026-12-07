import React, { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Edit3, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Modal } from '@/src/components/ui/Modal';
import { formatDisplayDate, getTodayIso } from '@/src/engine/dates';
import { formatMoney, minorToInputString, parseAmountToMinor } from '@/src/engine/money';
import { getUpcomingRecurringOccurrences } from '@/src/engine/recurring';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { RecurrenceFrequency, RecurringRule } from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import { recurringRuleInputSchema } from '@/src/validation/schemas';

export function RecurringPage() {
  const accounts = useFinanceStore((s) => s.accounts).filter((a) => !a.archived);
  const categories = useFinanceStore((s) => s.categories).filter((c) => !c.archived);
  const transactions = useFinanceStore((s) => s.transactions);
  const recurringRules = useFinanceStore((s) => s.recurringRules);
  const settings = useFinanceStore((s) => s.settings);

  const saveRecurringRule = useFinanceStore((s) => s.saveRecurringRule);
  const deleteRecurringRule = useFinanceStore((s) => s.deleteRecurringRule);
  const markRecurringPaid = useFinanceStore((s) => s.markRecurringPaid);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringRule | null>(null);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [intervalDays, setIntervalDays] = useState('30');
  const [nextDueDate, setNextDueDate] = useState(getTodayIso());
  const [reminderDaysBefore, setReminderDaysBefore] = useState('3');
  const [payee, setPayee] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const upcoming = useMemo(
    () => getUpcomingRecurringOccurrences(recurringRules, transactions, 45, getTodayIso()),
    [recurringRules, transactions]
  );

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setType('expense');
    setAmountInput('');
    setAccountId(accounts[0]?.id ?? '');
    setDestinationAccountId(accounts[1]?.id ?? '');
    setCategoryId(categories.find((c) => c.kind === 'expense')?.id ?? '');
    setFrequency('monthly');
    setIntervalDays('30');
    setNextDueDate(getTodayIso());
    setReminderDaysBefore('3');
    setPayee('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (rule: RecurringRule) => {
    setEditing(rule);
    setTitle(rule.title);
    setType(rule.type);
    setAmountInput(minorToInputString(rule.amountMinor, rule.currency));
    setAccountId(rule.accountId);
    setDestinationAccountId(rule.destinationAccountId ?? '');
    setCategoryId(rule.categoryId ?? '');
    setFrequency(rule.frequency);
    setIntervalDays(String(rule.intervalDays ?? 30));
    setNextDueDate(rule.nextDueDate);
    setReminderDaysBefore(String(rule.reminderDaysBefore));
    setPayee(rule.payee);
    setNotes(rule.notes);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) {
      setFormError('Create an account first before adding a recurring payment.');
      return;
    }
    const amountMinor = parseAmountToMinor(amountInput, acc.currency);
    if (!amountMinor || amountMinor <= 0) {
      setFormError('Enter a valid amount greater than zero.');
      return;
    }

    const parsed = recurringRuleInputSchema.safeParse({
      title,
      type,
      amountMinor,
      currency: acc.currency,
      accountId: acc.id,
      destinationAccountId: type === 'transfer' ? destinationAccountId || null : null,
      categoryId: type === 'transfer' ? null : categoryId || null,
      frequency,
      intervalDays: frequency === 'custom' ? Number(intervalDays) || 30 : null,
      startDate: editing?.startDate ?? nextDueDate,
      nextDueDate,
      endDate: editing?.endDate ?? null,
      reminderDaysBefore: Number(reminderDaysBefore) || 3,
      active: editing?.active ?? true,
      payee,
      notes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid recurring schedule.');
      return;
    }

    const now = new Date().toISOString();
    const record: RecurringRule = editing
      ? { ...editing, ...parsed.data, updatedAt: now, version: editing.version + 1 }
      : {
          id: createStableId('rec'),
          ownerId: 'local-workspace',
          ...parsed.data,
          lastPaidDate: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };

    await saveRecurringRule(record);
    setModalOpen(false);
  };

  const fmt = (minor: number, currency: string) =>
    formatMoney(minor, currency, settings.locale, settings.numberFormat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Recurring Payments & Income
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Schedule rent, utilities, subscriptions, loan repayments, and recurring income.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Recurring Rule
        </button>
      </div>

      {/* Upcoming Calendar / Queue */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Upcoming Schedule (Next 45 Days)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bills require explicit confirmation via &ldquo;Record Payment&rdquo; so your ledger never
            fabricates unverified payments.
          </p>
        </div>

        {upcoming.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
            No upcoming recurring items scheduled in the next 45 days.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcoming.map((occ) => {
              const acc = accountMap.get(occ.rule.accountId);
              const cat = occ.rule.categoryId ? categoryMap.get(occ.rule.categoryId) : undefined;
              return (
                <div
                  key={`${occ.rule.id}-${occ.dueDate}`}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {occ.rule.title}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          occ.isOverdue
                            ? 'text-rose-600 dark:text-rose-400'
                            : occ.daysUntilDue <= 3
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {occ.isOverdue
                          ? `Overdue by ${Math.abs(occ.daysUntilDue)}d`
                          : occ.daysUntilDue === 0
                          ? 'Due today'
                          : `In ${occ.daysUntilDue}d`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDisplayDate(occ.dueDate, settings.dateFormat)} · {occ.rule.frequency} ·{' '}
                      {acc?.name ?? 'Account'} {cat ? `· ${cat.name}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums font-semibold text-sm text-slate-900 dark:text-white">
                      {occ.rule.type === 'income' ? '+' : '-'}
                      {fmt(occ.rule.amountMinor, occ.rule.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void markRecurringPaid(occ.rule, occ.dueDate)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {occ.rule.type === 'income' ? 'Record Received' : 'Mark Paid'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* All Recurring Rules */}
      {recurringRules.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="w-5 h-5" />}
          title="No recurring schedules yet"
          description="Set up recurring rent, utilities, subscriptions, or salary inflows to track upcoming obligations and cash-flow projections."
          actionLabel="Create Recurring Rule"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-medium text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 text-left">Schedule</th>
                  <th className="px-4 py-3 text-left">Frequency</th>
                  <th className="px-4 py-3 text-left">Next Due</th>
                  <th className="px-4 py-3 text-left">Account</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recurringRules.map((rule) => {
                  const acc = accountMap.get(rule.accountId);
                  return (
                    <tr key={rule.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{rule.title}</p>
                        {rule.payee && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">{rule.payee}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600 dark:text-slate-300">
                        {rule.frequency === 'custom'
                          ? `Every ${rule.intervalDays ?? 30} days`
                          : rule.frequency}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                        {formatDisplayDate(rule.nextDueDate, settings.dateFormat)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {acc?.name ?? 'Account'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {fmt(rule.amountMinor, rule.currency)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={
                            rule.active
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {rule.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void saveRecurringRule({
                                ...rule,
                                active: !rule.active,
                                updatedAt: new Date().toISOString(),
                                version: rule.version + 1,
                              })
                            }
                            aria-label={rule.active ? 'Pause schedule' : 'Resume schedule'}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {rule.active ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(rule)}
                            aria-label={`Edit ${rule.title}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rule)}
                            aria-label={`Delete ${rule.title}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Recurring Rule' : 'New Recurring Payment / Income'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Apartment Rent, Fiber Internet, Monthly Salary"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'expense' | 'income' | 'transfer')}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="expense">Recurring Expense / Bill</option>
                <option value="income">Recurring Income</option>
                <option value="transfer">Recurring Transfer</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Account
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>

            {type === 'transfer' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Destination Account
                </label>
                <select
                  value={destinationAccountId}
                  onChange={(e) => setDestinationAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {categories
                    .filter((c) => (type === 'income' ? c.kind === 'income' : c.kind !== 'income'))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annually">Annually</option>
                <option value="custom">Custom Days</option>
              </select>
            </div>
            {frequency === 'custom' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Every N Days
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                required
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Remind Days Prior
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={reminderDaysBefore}
                onChange={(e) => setReminderDaysBefore(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Payee / Payer (Optional)
            </label>
            <input
              type="text"
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
            >
              {editing ? 'Save Changes' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await deleteRecurringRule(deleteTarget.id);
        }}
        title="Delete Recurring Rule"
        description={`Remove "${deleteTarget?.title ?? ''}"? Previously recorded transactions will remain in your ledger.`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
