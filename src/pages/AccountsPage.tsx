import React, { useMemo, useState } from 'react';
import { Archive, CheckCircle2, Edit3, Info, Landmark, Plus, RotateCcw } from 'lucide-react';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Modal } from '@/src/components/ui/Modal';
import { SUPPORTED_CURRENCIES } from '@/src/config/currencies';
import { calculateAccountBalanceMinor, calculateBalancesByCurrency } from '@/src/engine/balances';
import { formatDisplayDate, getTodayIso } from '@/src/engine/dates';
import { formatMoney, minorToInputString, parseAmountToMinor } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { Account, AccountType, Transaction } from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import { accountInputSchema } from '@/src/validation/schemas';

const ACCOUNT_TYPES: Array<{ value: AccountType; label: string }> = [
  { value: 'mobile_money', label: 'Mobile Money (e.g. M-Pesa, Airtel Money)' },
  { value: 'checking', label: 'Checking / Current Account' },
  { value: 'savings', label: 'Savings / Reserve Account' },
  { value: 'cash', label: 'Cash on Hand' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'other', label: 'Other Financial Account' },
];

export function AccountsPage() {
  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const settings = useFinanceStore((s) => s.settings);
  const saveAccount = useFinanceStore((s) => s.saveAccount);
  const saveTransaction = useFinanceStore((s) => s.saveTransaction);
  const setActiveView = useFinanceStore((s) => s.setActiveView);

  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<Account | null>(null);
  const [reconcileInput, setReconcileInput] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('mobile_money');
  const [provider, setProvider] = useState('M-Pesa (Manual)');
  const [currency, setCurrency] = useState(settings.primaryCurrency);
  const [openingInput, setOpeningInput] = useState('0');
  const [openingDate, setOpeningDate] = useState(getTodayIso());
  const [includeInBudget, setIncludeInBudget] = useState(true);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('mobile_money');
    setProvider('M-Pesa (Manual)');
    setCurrency(settings.primaryCurrency);
    setOpeningInput('0');
    setOpeningDate(getTodayIso());
    setIncludeInBudget(true);
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setProvider(acc.provider);
    setCurrency(acc.currency);
    setOpeningInput(minorToInputString(acc.openingBalanceMinor, acc.currency));
    setOpeningDate(acc.openingBalanceDate);
    setIncludeInBudget(acc.includeInBudget);
    setNotes(acc.notes);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const openingBalanceMinor = parseAmountToMinor(openingInput || '0', currency);
    if (openingBalanceMinor === null) {
      setFormError('Enter a valid opening balance amount.');
      return;
    }

    const parsed = accountInputSchema.safeParse({
      name,
      type,
      provider,
      currency,
      openingBalanceMinor,
      openingBalanceDate: openingDate,
      includeInBudget,
      notes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid account details.');
      return;
    }

    const now = new Date().toISOString();
    const record: Account = editing
      ? {
          ...editing,
          ...parsed.data,
          updatedAt: now,
          version: editing.version + 1,
        }
      : {
          id: createStableId('acc'),
          ownerId: 'local-workspace',
          ...parsed.data,
          archived: false,
          reconciledAt: null,
          reconciledBalanceMinor: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };

    await saveAccount(record);
    setModalOpen(false);
  };

  const handleReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    const actualMinor = parseAmountToMinor(reconcileInput, reconcileTarget.currency);
    if (actualMinor === null) return;

    const currentBal = calculateAccountBalanceMinor(reconcileTarget, transactions);
    const diff = actualMinor - currentBal;
    const now = new Date().toISOString();

    if (diff !== 0) {
      const adjTx: Transaction = {
        id: createStableId('tx'),
        ownerId: reconcileTarget.ownerId,
        type: 'adjustment',
        amountMinor: Math.abs(diff),
        currency: reconcileTarget.currency,
        accountId: reconcileTarget.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: diff > 0 ? 'increase' : 'decrease',
        categoryId: null,
        date: getTodayIso(),
        description: `Balance reconciliation (${reconcileTarget.name})`,
        payee: '',
        notes: 'Automatic reconciliation adjustment to match actual statement balance.',
        tags: ['reconciliation'],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'local',
        version: 1,
      };
      await saveTransaction(adjTx);
    }

    await saveAccount({
      ...reconcileTarget,
      reconciledAt: now,
      reconciledBalanceMinor: actualMinor,
      updatedAt: now,
      version: reconcileTarget.version + 1,
    });
    setReconcileTarget(null);
  };

  const visibleAccounts = useMemo(
    () => accounts.filter((a) => (showArchived ? true : !a.archived)),
    [accounts, showArchived]
  );

  const currencyTotals = useMemo(
    () => calculateBalancesByCurrency(accounts, transactions, { includeArchived: false }),
    [accounts, transactions]
  );

  const fmt = (minor: number, curr: string) =>
    formatMoney(minor, curr, settings.locale, settings.numberFormat);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Financial Accounts
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track cash, bank checking, savings, credit cards, and manually managed M-Pesa wallets.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Show archived
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Account
          </button>
        </div>
      </div>

      {/* Honest M-Pesa / Integration Boundary Notice */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-slate-100">
            Manual Mobile Money & Bank Tracking:
          </strong>{' '}
          M-Pesa and bank accounts are manually managed in this local-first release. Clearfund never
          requests M-Pesa PINs or banking passwords and does not claim live bank feeds until an
          authorized server-side API (such as Safaricom Daraja) is explicitly connected.
        </p>
      </div>

      {/* Currency Totals Summary */}
      {currencyTotals.length > 0 && (
        <div className="flex flex-wrap gap-4">
          {currencyTotals.map((grp) => (
            <div
              key={grp.currency}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Active {grp.currency} Total ({grp.accountCount} account{grp.accountCount === 1 ? '' : 's'})
              </p>
              <p className="text-lg font-display font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {fmt(grp.balanceMinor, grp.currency)}
              </p>
            </div>
          ))}
        </div>
      )}

      {visibleAccounts.length === 0 ? (
        <EmptyState
          icon={<Landmark className="w-5 h-5" />}
          title="No accounts yet"
          description="Add your M-Pesa wallet, bank checking account, cash, or savings account to start tracking balances."
          actionLabel="Create First Account"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleAccounts.map((acc) => {
            const balanceMinor = calculateAccountBalanceMinor(acc, transactions);
            const txCount = transactions.filter(
              (t) => t.accountId === acc.id || t.destinationAccountId === acc.id
            ).length;

            return (
              <div
                key={acc.id}
                className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 ${
                  acc.archived ? 'opacity-65' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                        {acc.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {acc.type.replace('_', ' ')}
                        {acc.provider ? ` · ${acc.provider}` : ''}
                        {acc.archived ? ' · Archived' : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                      {acc.currency}
                    </span>
                  </div>

                  <p
                    className={`mt-4 text-2xl font-display font-bold font-mono tabular-nums ${
                      balanceMinor < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {fmt(balanceMinor, acc.currency)}
                  </p>

                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {txCount} transaction(s) ·{' '}
                    {acc.includeInBudget ? 'On-budget' : 'Tracking / Off-budget'}
                  </p>
                  {acc.reconciledAt && (
                    <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                      Reconciled {formatDisplayDate(acc.reconciledAt.slice(0, 10), settings.dateFormat)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveView('transactions', acc.id)}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    View Ledger
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReconcileTarget(acc);
                      setReconcileInput(minorToInputString(balanceMinor, acc.currency));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Reconcile
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(acc)}
                    aria-label={`Edit ${acc.name}`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void saveAccount({
                        ...acc,
                        archived: !acc.archived,
                        updatedAt: new Date().toISOString(),
                        version: acc.version + 1,
                      })
                    }
                    aria-label={acc.archived ? `Restore ${acc.name}` : `Archive ${acc.name}`}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {acc.archived ? (
                      <RotateCcw className="w-3.5 h-3.5" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Account Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Account' : 'Create Financial Account'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Account Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Personal M-Pesa, Equity Checking"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Account Type
              </label>
              <select
                value={type}
                onChange={(e) => {
                  const val = e.target.value as AccountType;
                  setType(val);
                  if (val === 'mobile_money' && !provider) setProvider('M-Pesa (Manual)');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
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
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Opening Balance ({currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Opening Date
              </label>
              <input
                type="date"
                required
                value={openingDate}
                onChange={(e) => setOpeningDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Institution / Provider (Optional)
            </label>
            <input
              type="text"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              placeholder="e.g., Safaricom M-Pesa, KCB Bank"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeInBudget}
              onChange={(e) => setIncludeInBudget(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            Include balance in envelope budgeting (Ready to Assign)
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
            >
              {editing ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reconcile Modal */}
      <Modal
        open={Boolean(reconcileTarget)}
        onClose={() => setReconcileTarget(null)}
        title={`Reconcile ${reconcileTarget?.name ?? ''}`}
        subtitle="Compare your actual statement or M-Pesa balance against your Clearfund ledger."
        maxWidthClass="max-w-md"
      >
        {reconcileTarget && (
          <form onSubmit={handleReconcile} className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Current Clearfund balance:{' '}
              <strong className="font-mono">
                {fmt(
                  calculateAccountBalanceMinor(reconcileTarget, transactions),
                  reconcileTarget.currency
                )}
              </strong>
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Actual Statement Balance ({reconcileTarget.currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={reconcileInput}
                onChange={(e) => setReconcileInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                If the entered balance differs, an adjustment transaction will be recorded
                automatically.
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReconcileTarget(null)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
              >
                Confirm Reconciliation
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
