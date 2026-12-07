import { useMemo, useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import { formatDisplayDate } from '@/src/engine/dates';
import { formatMoney } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';

export function GlobalSearchModal() {
  const open = useFinanceStore((s) => s.globalSearchOpen);
  const setOpen = useFinanceStore((s) => s.setGlobalSearchOpen);
  const setActiveView = useFinanceStore((s) => s.setActiveView);

  const accounts = useFinanceStore((s) => s.accounts);
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const goals = useFinanceStore((s) => s.savingsGoals);
  const recurring = useFinanceStore((s) => s.recurringRules);
  const settings = useFinanceStore((s) => s.settings);

  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;

    const matchedTx = transactions
      .filter(
        (t) =>
          t.description.toLowerCase().includes(q) ||
          t.payee.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q))
      )
      .slice(0, 6);

    const matchedAccounts = accounts
      .filter((a) => a.name.toLowerCase().includes(q) || a.provider.toLowerCase().includes(q))
      .slice(0, 4);

    const matchedCategories = categories
      .filter((c) => c.name.toLowerCase().includes(q))
      .slice(0, 4);

    const matchedGoals = goals
      .filter((g) => g.name.toLowerCase().includes(q) || g.description.toLowerCase().includes(q))
      .slice(0, 4);

    const matchedRecurring = recurring
      .filter((r) => r.title.toLowerCase().includes(q) || r.payee.toLowerCase().includes(q))
      .slice(0, 4);

    return {
      matchedTx,
      matchedAccounts,
      matchedCategories,
      matchedGoals,
      matchedRecurring,
    };
  }, [query, transactions, accounts, categories, goals, recurring]);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Search Workspace"
      subtitle="Search transactions, accounts, categories, recurring bills, and savings goals"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a description, payee, tag, account, or category..."
            className="w-full pl-9 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          />
        </div>

        {!results ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Start typing to search across all financial records in your workspace.
          </p>
        ) : results.matchedTx.length === 0 &&
          results.matchedAccounts.length === 0 &&
          results.matchedCategories.length === 0 &&
          results.matchedGoals.length === 0 &&
          results.matchedRecurring.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            No matching records found for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-1">
            {results.matchedTx.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Transactions
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {results.matchedTx.map((tx) => (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => {
                        setActiveView('transactions');
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDisplayDate(tx.date, settings.dateFormat)} · {tx.type}
                        </p>
                      </div>
                      <span className="text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                        {formatMoney(tx.amountMinor, tx.currency, settings.locale, settings.numberFormat)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.matchedAccounts.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Accounts
                </h4>
                <div className="space-y-1">
                  {results.matchedAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => {
                        setActiveView('transactions', acc.id);
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-sm"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {acc.name} · {acc.currency}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.matchedCategories.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Categories
                </h4>
                <div className="space-y-1">
                  {results.matchedCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setActiveView('categories');
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-sm"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {cat.name} · {cat.kind}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.matchedRecurring.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Recurring Payments
                </h4>
                <div className="space-y-1">
                  {results.matchedRecurring.map((rule) => (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => {
                        setActiveView('recurring');
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-sm"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {rule.title} · Next {rule.nextDueDate}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {results.matchedGoals.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Savings Goals
                </h4>
                <div className="space-y-1">
                  {results.matchedGoals.map((goal) => (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => {
                        setActiveView('goals');
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-sm"
                    >
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {goal.name}
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
