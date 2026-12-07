import React, { useMemo, useState } from 'react';
import { Archive, Edit3, Plus, RotateCcw, Tags } from 'lucide-react';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { Modal } from '@/src/components/ui/Modal';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { Category, CategoryGroup, CategoryKind } from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import { categoryInputSchema } from '@/src/validation/schemas';

const PRESET_COLORS = [
  '#2563EB',
  '#059669',
  '#0284C7',
  '#0D9488',
  '#DC2626',
  '#4F46E5',
  '#B45309',
  '#7C3AED',
  '#DB2777',
  '#64748B',
];

export function CategoriesPage() {
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const saveCategory = useFinanceStore((s) => s.saveCategory);

  const [kindFilter, setKindFilter] = useState<'all' | CategoryKind>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [group, setGroup] = useState<CategoryGroup>('essentials');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const txCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (!tx.categoryId) continue;
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + 1);
    }
    return map;
  }, [transactions]);

  const visible = useMemo(
    () =>
      categories.filter((c) => {
        if (!showArchived && c.archived) return false;
        if (kindFilter !== 'all' && c.kind !== kindFilter) return false;
        return true;
      }),
    [categories, showArchived, kindFilter]
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setKind('expense');
    setGroup('essentials');
    setColor(PRESET_COLORS[0]);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setKind(cat.kind);
    setGroup(cat.group);
    setColor(cat.color);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = categoryInputSchema.safeParse({ name, kind, group, color });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid category fields.');
      return;
    }

    const now = new Date().toISOString();
    const record: Category = editing
      ? {
          ...editing,
          ...parsed.data,
          updatedAt: now,
          version: editing.version + 1,
        }
      : {
          id: createStableId('cat'),
          ownerId: 'local-workspace',
          ...parsed.data,
          isSystem: false,
          archived: false,
          sortOrder: categories.length + 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          syncStatus: 'local',
          version: 1,
        };

    await saveCategory(record);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            Categories
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organize expense envelopes, income sources, and savings classifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['all', 'expense', 'income', 'savings'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                  kindFilter === k
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Show archived
          </label>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Category
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Tags className="w-5 h-5" />}
          title="No categories found"
          description="Create custom categories for your envelopes and income tracking."
          actionLabel="Create Category"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((cat) => (
            <div
              key={cat.id}
              className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3 ${
                cat.archived ? 'opacity-60' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-3.5 h-3.5 rounded shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {cat.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    {cat.kind} · {cat.group} · {txCountByCategory.get(cat.id) ?? 0} tx
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  aria-label={`Edit ${cat.name}`}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void saveCategory({
                      ...cat,
                      archived: !cat.archived,
                      updatedAt: new Date().toISOString(),
                      version: cat.version + 1,
                    })
                  }
                  aria-label={cat.archived ? `Restore ${cat.name}` : `Archive ${cat.name}`}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {cat.archived ? (
                    <RotateCcw className="w-3.5 h-3.5" />
                  ) : (
                    <Archive className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Create Category'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Category Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Childcare, Fuel, Consulting"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kind
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as CategoryKind)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
                <option value="savings">Savings</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Group
              </label>
              <select
                value={group}
                onChange={(e) => setGroup(e.target.value as CategoryGroup)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="essentials">Essentials</option>
                <option value="obligations">Obligations</option>
                <option value="lifestyle">Lifestyle</option>
                <option value="savings">Savings</option>
                <option value="income">Income</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Color Marker
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`w-7 h-7 rounded-lg transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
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
              {editing ? 'Save Changes' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
