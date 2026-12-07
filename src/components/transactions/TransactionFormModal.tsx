import React, { useEffect, useState } from 'react';
import { Modal } from '@/src/components/ui/Modal';
import { getTodayIso } from '@/src/engine/dates';
import { minorToInputString, parseAmountToMinor } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { AdjustmentDirection, Transaction, TransactionType } from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import { transactionInputSchema } from '@/src/validation/schemas';

interface TransactionFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTransaction?: Transaction | null;
  defaultAccountId?: string;
}

export function TransactionFormModal({
  open,
  onClose,
  editingTransaction = null,
  defaultAccountId,
}: TransactionFormModalProps) {
  const accounts = useFinanceStore((s) => s.accounts).filter((a) => !a.archived);
  const categories = useFinanceStore((s) => s.categories).filter((c) => !c.archived);
  const saveTransaction = useFinanceStore((s) => s.saveTransaction);
  const setActiveView = useFinanceStore((s) => s.setActiveView);

  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [destAmountInput, setDestAmountInput] = useState('');
  const [adjustmentDirection, setAdjustmentDirection] = useState<AdjustmentDirection>('increase');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(getTodayIso());
  const [description, setDescription] = useState('');
  const [payee, setPayee] = useState('');
  const [notes, setNotes] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [cleared, setCleared] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAccountId(editingTransaction.accountId);
      setDestinationAccountId(editingTransaction.destinationAccountId ?? '');
      setAmountInput(minorToInputString(editingTransaction.amountMinor, editingTransaction.currency));
      setDestAmountInput(
        editingTransaction.destinationAmountMinor && editingTransaction.destinationCurrency
          ? minorToInputString(
              editingTransaction.destinationAmountMinor,
              editingTransaction.destinationCurrency
            )
          : ''
      );
      setAdjustmentDirection(editingTransaction.adjustmentDirection ?? 'increase');
      setCategoryId(editingTransaction.categoryId ?? '');
      setDate(editingTransaction.date);
      setDescription(editingTransaction.description);
      setPayee(editingTransaction.payee);
      setNotes(editingTransaction.notes);
      setTagsRaw(editingTransaction.tags.join(', '));
      setCleared(editingTransaction.cleared);
    } else {
      const initialAcc = defaultAccountId || accounts[0]?.id || '';
      setType('expense');
      setAccountId(initialAcc);
      setDestinationAccountId(accounts.find((a) => a.id !== initialAcc)?.id ?? '');
      setAmountInput('');
      setDestAmountInput('');
      setAdjustmentDirection('increase');
      setCategoryId(categories.find((c) => c.kind === 'expense')?.id ?? '');
      setDate(getTodayIso());
      setDescription('');
      setPayee('');
      setNotes('');
      setTagsRaw('');
      setCleared(true);
    }
  }, [open, editingTransaction, defaultAccountId, accounts.length]);

  const sourceAcc = accounts.find((a) => a.id === accountId);
  const destAcc = accounts.find((a) => a.id === destinationAccountId);
  const isCrossCurrencyTransfer =
    type === 'transfer' && sourceAcc && destAcc && sourceAcc.currency !== destAcc.currency;

  const filteredCategories = categories.filter((c) => {
    if (type === 'income') return c.kind === 'income';
    if (type === 'expense' || type === 'refund') return c.kind !== 'income';
    return true;
  });

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === 'income') {
      const firstIncome = categories.find((c) => c.kind === 'income');
      if (firstIncome) setCategoryId(firstIncome.id);
    } else if (nextType === 'expense' || nextType === 'refund') {
      const firstExpense = categories.find((c) => c.kind === 'expense');
      if (firstExpense) setCategoryId(firstExpense.id);
    } else {
      setCategoryId('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (!sourceAcc) {
      setErrorMsg('Create or select an account first.');
      return;
    }

    const amountMinor = parseAmountToMinor(amountInput, sourceAcc.currency);
    if (amountMinor === null || amountMinor <= 0) {
      setErrorMsg('Enter a valid amount greater than zero.');
      return;
    }

    let destinationAmountMinor: number | null = null;
    let destinationCurrency: string | null = null;
    let exchangeRateUsed: string | null = null;

    if (type === 'transfer') {
      if (!destAcc) {
        setErrorMsg('Select a destination account.');
        return;
      }
      destinationCurrency = destAcc.currency;
      if (isCrossCurrencyTransfer) {
        const parsedDest = parseAmountToMinor(destAmountInput, destAcc.currency);
        if (parsedDest === null || parsedDest <= 0) {
          setErrorMsg(
            `Enter the exact received amount in ${destAcc.currency} so currencies are not silently equated.`
          );
          return;
        }
        destinationAmountMinor = parsedDest;
        exchangeRateUsed = `${amountInput} ${sourceAcc.currency} -> ${destAmountInput} ${destAcc.currency}`;
      } else {
        destinationAmountMinor = amountMinor;
      }
    }

    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const candidate = {
      type,
      amountMinor,
      currency: sourceAcc.currency,
      accountId: sourceAcc.id,
      destinationAccountId: type === 'transfer' ? destinationAccountId : null,
      destinationAmountMinor,
      destinationCurrency,
      exchangeRateUsed,
      adjustmentDirection: type === 'adjustment' ? adjustmentDirection : null,
      categoryId: type === 'transfer' || type === 'adjustment' ? null : categoryId || null,
      date,
      description: description.trim(),
      payee: payee.trim(),
      notes: notes.trim(),
      tags,
      recurringRuleId: editingTransaction?.recurringRuleId ?? null,
      recurringInstanceDate: editingTransaction?.recurringInstanceDate ?? null,
      goalId: editingTransaction?.goalId ?? null,
      cleared,
    };

    const parsed = transactionInputSchema.safeParse(candidate);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Please review the form fields.');
      return;
    }

    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const record: Transaction = editingTransaction
        ? {
            ...editingTransaction,
            ...parsed.data,
            updatedAt: now,
            version: editingTransaction.version + 1,
          }
        : {
            id: createStableId('tx'),
            ownerId: 'local-workspace',
            ...parsed.data,
            reconciled: false,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
            syncStatus: 'local',
            version: 1,
          };

      await saveTransaction(record);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTransaction ? 'Edit Transaction' : 'Record Transaction'}
      subtitle="All figures are stored in integer minor units for exact accounting."
      maxWidthClass="max-w-xl"
    >
      {accounts.length === 0 ? (
        <div className="space-y-4 text-center py-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            You need at least one financial account (such as M-Pesa, Cash, or Checking) before
            recording a transaction.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              setActiveView('accounts');
            }}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
          >
            Go to My Accounts
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Type segmented selector */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Transaction Type
            </label>
            <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['expense', 'income', 'transfer', 'refund', 'adjustment'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                    type === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {type === 'transfer' ? 'Source Account' : 'Account'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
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
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Select destination...</option>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                </select>
              </div>
            ) : type === 'adjustment' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Adjustment Direction
                </label>
                <select
                  value={adjustmentDirection}
                  onChange={(e) => setAdjustmentDirection(e.target.value as AdjustmentDirection)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="increase">Increase Balance (+)</option>
                  <option value="decrease">Decrease Balance (-)</option>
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
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Select category...</option>
                  {filteredCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount ({sourceAcc?.currency ?? 'KES'})
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {isCrossCurrencyTransfer && destAcc && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 space-y-2">
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Cross-currency transfer ({sourceAcc?.currency} to {destAcc.currency}). Enter the
                exact received amount in {destAcc.currency}:
              </p>
              <input
                type="text"
                inputMode="decimal"
                required
                value={destAmountInput}
                onChange={(e) => setDestAmountInput(e.target.value)}
                placeholder={`Amount in ${destAcc.currency}`}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., Weekly groceries, Client invoice"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payee / Merchant (Optional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={payee}
                onChange={(e) => setPayee(e.target.value)}
                placeholder="e.g., Naivas, Safaricom"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tags (comma-separated)
              </label>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="e.g., household, mpesa"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cleared}
                  onChange={(e) => setCleared(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                Cleared transaction
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingTransaction ? 'Save Changes' : 'Save Transaction'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
