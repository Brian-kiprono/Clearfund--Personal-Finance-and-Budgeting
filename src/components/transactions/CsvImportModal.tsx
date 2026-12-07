import React, { useMemo, useState } from 'react';
import { Upload } from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import {
  parseCsvText,
  validateCsvImportRows,
  type CsvColumnMapping,
} from '@/src/engine/csv';
import { formatMoney } from '@/src/engine/money';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type { Transaction } from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
}

export function CsvImportModal({ open, onClose }: CsvImportModalProps) {
  const accounts = useFinanceStore((s) => s.accounts).filter((a) => !a.archived);
  const categories = useFinanceStore((s) => s.categories);
  const existingTransactions = useFinanceStore((s) => s.transactions);
  const settings = useFinanceStore((s) => s.settings);
  const bulkImportTransactions = useFinanceStore((s) => s.bulkImportTransactions);

  const [rows, setRows] = useState<string[][]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [targetAccountId, setTargetAccountId] = useState(accounts[0]?.id ?? '');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    dateCol: 0,
    descriptionCol: 1,
    amountCol: 2,
    typeCol: null,
    categoryCol: null,
    payeeCol: null,
    notesCol: null,
  });
  const [importing, setImporting] = useState(false);

  const targetAccount =
    accounts.find((a) => a.id === targetAccountId) ?? accounts[0] ?? null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    setRows(parsed);
    if (parsed[0]) {
      const hdr = parsed[0].map((c) => c.toLowerCase());
      const findCol = (keywords: string[]) => {
        const idx = hdr.findIndex((h) => keywords.some((k) => h.includes(k)));
        return idx >= 0 ? idx : null;
      };
      setMapping({
        dateCol: findCol(['date', 'time']) ?? 0,
        descriptionCol: findCol(['desc', 'memo', 'detail', 'narration']) ?? Math.min(1, hdr.length - 1),
        amountCol: findCol(['amount', 'value', 'sum']) ?? Math.min(2, hdr.length - 1),
        typeCol: findCol(['type', 'kind']),
        categoryCol: findCol(['category', 'cat']),
        payeeCol: findCol(['payee', 'merchant', 'vendor']),
        notesCol: findCol(['note']),
      });
    }
  };

  const previewRows = useMemo(() => {
    if (!targetAccount || rows.length === 0) return [];
    return validateCsvImportRows({
      rows,
      hasHeader,
      mapping,
      targetAccount,
      categories,
      existingTransactions,
    });
  }, [rows, hasHeader, mapping, targetAccount, categories, existingTransactions]);

  const readyToImport = useMemo(
    () =>
      previewRows.filter((r) => r.valid && r.parsed && (!skipDuplicates || !r.isDuplicate)),
    [previewRows, skipDuplicates]
  );

  const invalidCount = previewRows.filter((r) => !r.valid).length;
  const dupCount = previewRows.filter((r) => r.valid && r.isDuplicate).length;

  const columnOptions = (rows[0] ?? []).map((col, idx) => ({
    idx,
    label: hasHeader ? `${col || `Column ${idx + 1}`}` : `Column ${idx + 1}`,
  }));

  const handleConfirmImport = async () => {
    if (!targetAccount || readyToImport.length === 0) return;
    setImporting(true);
    try {
      const now = new Date().toISOString();
      const newTxs: Transaction[] = readyToImport.map((r) => ({
        id: createStableId('tx'),
        ownerId: 'local-workspace',
        type: r.parsed!.type,
        amountMinor: r.parsed!.amountMinor,
        currency: targetAccount.currency,
        accountId: targetAccount.id,
        destinationAccountId: null,
        destinationAmountMinor: null,
        destinationCurrency: null,
        exchangeRateUsed: null,
        adjustmentDirection: null,
        categoryId: r.parsed!.categoryId,
        date: r.parsed!.date,
        description: r.parsed!.description,
        payee: r.parsed!.payee,
        notes: r.parsed!.notes,
        tags: ['csv-import'],
        recurringRuleId: null,
        recurringInstanceDate: null,
        goalId: null,
        cleared: true,
        reconciled: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'local',
        version: 1,
      }));
      await bulkImportTransactions(newTxs);
      setRows([]);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import Transactions from CSV"
      subtitle="Map columns, review validation errors and duplicates, then confirm import."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Account
            </label>
            <select
              value={targetAccount?.id ?? ''}
              onChange={(e) => setTargetAccountId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Select CSV File
            </label>
            <label className="flex items-center justify-center gap-2 px-3 py-2 text-sm rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <Upload className="w-4 h-4 text-slate-500" />
              <span>{rows.length > 0 ? `${rows.length} rows loaded` : 'Choose .csv file'}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                />
                First row is header
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                />
                Skip detected duplicates ({dupCount})
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: 'dateCol', label: 'Date *', required: true },
                { key: 'descriptionCol', label: 'Description *', required: true },
                { key: 'amountCol', label: 'Amount *', required: true },
                { key: 'typeCol', label: 'Type (Optional)', required: false },
                { key: 'categoryCol', label: 'Category (Optional)', required: false },
                { key: 'payeeCol', label: 'Payee (Optional)', required: false },
                { key: 'notesCol', label: 'Notes (Optional)', required: false },
              ].map((field) => {
                const val = mapping[field.key as keyof CsvColumnMapping];
                return (
                  <div key={field.key}>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      {field.label}
                    </label>
                    <select
                      value={val === null ? '' : String(val)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: raw === '' ? null : Number(raw),
                        }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {!field.required && <option value="">None</option>}
                      {columnOptions.map((opt) => (
                        <option key={opt.idx} value={opt.idx}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            <div className="text-xs flex flex-wrap items-center gap-4 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Ready to import: {readyToImport.length}
              </span>
              <span className="text-amber-600 dark:text-amber-400">
                Duplicates: {dupCount}
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                Invalid rows (skipped): {invalidCount}
              </span>
            </div>

            <div className="max-h-60 overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left">Row</th>
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-left">Description</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {previewRows.slice(0, 25).map((r) => (
                    <tr key={r.rowIndex}>
                      <td className="px-3 py-2 font-mono">{r.rowIndex}</td>
                      <td className="px-3 py-2 font-mono">{r.parsed?.date ?? '-'}</td>
                      <td className="px-3 py-2 truncate max-w-[200px]">
                        {r.parsed?.description ?? '-'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.parsed && targetAccount
                          ? formatMoney(
                              r.parsed.amountMinor,
                              targetAccount.currency,
                              settings.locale,
                              settings.numberFormat
                            )
                          : '-'}
                      </td>
                      <td className="px-3 py-2">
                        {!r.valid ? (
                          <span className="text-rose-600 dark:text-rose-400">
                            {r.errors.join('; ')}
                          </span>
                        ) : r.isDuplicate ? (
                          <span className="text-amber-600 dark:text-amber-400">Duplicate</span>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400">Valid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || readyToImport.length === 0}
            onClick={handleConfirmImport}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 disabled:opacity-50"
          >
            {importing ? 'Importing...' : `Import ${readyToImport.length} Transaction(s)`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
