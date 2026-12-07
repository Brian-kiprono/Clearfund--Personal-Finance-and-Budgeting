import React, { useState } from 'react';
import {
  Cloud,
  Download,
  FileJson,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { SUPPORTED_CURRENCIES } from '@/src/config/currencies';
import { parseAndValidateWorkspaceBackup, serializeWorkspaceBackup } from '@/src/engine/backup';
import { exportTransactionsToCsv } from '@/src/engine/csv';
import { getTodayIso } from '@/src/engine/dates';
import { localRepos } from '@/src/repositories';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import type {
  DateFormatOption,
  ExchangeRate,
  NumberFormatOption,
  ThemePreference,
  WorkspaceBackupPayload,
} from '@/src/types/finance';
import { createStableId } from '@/src/utils/id';
import { exchangeRateInputSchema } from '@/src/validation/schemas';

export function SettingsPage() {
  const settings = useFinanceStore((s) => s.settings);
  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const exchangeRates = useFinanceStore((s) => s.exchangeRates);
  const firebaseConfigured = useFinanceStore((s) => s.firebaseConfigured);
  const authUser = useFinanceStore((s) => s.authUser);

  const updateSettings = useFinanceStore((s) => s.updateSettings);
  const saveExchangeRate = useFinanceStore((s) => s.saveExchangeRate);
  const deleteExchangeRate = useFinanceStore((s) => s.deleteExchangeRate);
  const restoreBackup = useFinanceStore((s) => s.restoreBackup);
  const clearAllWorkspaceData = useFinanceStore((s) => s.clearAllWorkspaceData);
  const loadExampleDataset = useFinanceStore((s) => s.loadExampleDataset);
  const setAuthModalOpen = useFinanceStore((s) => s.setAuthModalOpen);
  const pushToast = useFinanceStore((s) => s.pushToast);

  const [displayName, setDisplayName] = useState(settings.displayName);
  const [baseCurrency, setBaseCurrency] = useState('USD');
  const [quoteCurrency, setQuoteCurrency] = useState(settings.primaryCurrency);
  const [rateInput, setRateInput] = useState('');
  const [rateError, setRateError] = useState<string | null>(null);

  const [pendingRestore, setPendingRestore] = useState<WorkspaceBackupPayload | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({ displayName: displayName.trim() || 'Local Workspace' });
  };

  const handleAddRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateError(null);
    const rateNum = Number(rateInput);
    const parsed = exchangeRateInputSchema.safeParse({
      baseCurrency,
      quoteCurrency,
      rate: rateNum,
      effectiveDate: getTodayIso(),
    });
    if (!parsed.success) {
      setRateError(parsed.error.issues[0]?.message ?? 'Invalid exchange rate.');
      return;
    }

    const now = new Date().toISOString();
    const record: ExchangeRate = {
      id: createStableId('fx'),
      ownerId: authUser?.uid ?? 'local-workspace',
      ...parsed.data,
      source: 'manual',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'local',
      version: 1,
    };
    await saveExchangeRate(record);
    setRateInput('');
  };

  const handleDownloadJsonBackup = async () => {
    const data = await localRepos.portability.exportAll();
    const json = serializeWorkspaceBackup(data);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearfund-backup-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const csv = exportTransactionsToCsv(transactions, accounts, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearfund-all-transactions-${getTodayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const raw = await file.text();
    const res = parseAndValidateWorkspaceBackup(raw);
    if (!res.ok) {
      pushToast({ kind: 'error', message: res.error });
      return;
    }
    setPendingRestore(res.payload);
  };

  const handleRequestBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') {
      pushToast({
        kind: 'info',
        message: 'Browser notifications are unavailable in this environment. In-app alerts remain active.',
      });
      return;
    }
    const perm = await Notification.requestPermission();
    await updateSettings({ browserNotificationsPermitted: perm === 'granted' });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
          Settings & Data Control
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Configure currency defaults, theme, exchange rates, backups, and privacy preferences.
        </p>
      </div>

      {/* Profile & Currency Preferences */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Workspace Profile & Formatting
        </h3>

        <form onSubmit={handleSaveProfile} className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Workspace Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 whitespace-nowrap"
          >
            Save Name
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Primary Currency
            </label>
            <select
              value={settings.primaryCurrency}
              onChange={(e) => {
                const code = e.target.value;
                const def = SUPPORTED_CURRENCIES.find((c) => c.code === code);
                void updateSettings({
                  primaryCurrency: code,
                  locale: def?.defaultLocale ?? settings.locale,
                });
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Date Format
            </label>
            <select
              value={settings.dateFormat}
              onChange={(e) =>
                void updateSettings({ dateFormat: e.target.value as DateFormatOption })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="DD MMM YYYY">DD MMM YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Number Format
            </label>
            <select
              value={settings.numberFormat}
              onChange={(e) =>
                void updateSettings({ numberFormat: e.target.value as NumberFormatOption })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="standard">Standard (KES 12,450.00)</option>
              <option value="compact">Compact (KES 12.5K)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Appearance Theme
            </label>
            <select
              value={settings.theme}
              onChange={(e) => void updateSettings({ theme: e.target.value as ThemePreference })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System Default</option>
            </select>
          </div>
        </div>
      </section>

      {/* Budget & Notification Preferences */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Budget & Reminder Preferences
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Budget Warning Threshold (%)
            </label>
            <input
              type="number"
              min={50}
              max={100}
              value={settings.budgetWarningThresholdPct}
              onChange={(e) =>
                void updateSettings({
                  budgetWarningThresholdPct: Math.min(100, Math.max(50, Number(e.target.value) || 80)),
                })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Upcoming Bill Alert Window (Days)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={settings.upcomingBillDaysAhead}
              onChange={(e) =>
                void updateSettings({
                  upcomingBillDaysAhead: Math.min(30, Math.max(1, Number(e.target.value) || 7)),
                })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.budgetRolloverDefault}
              onChange={(e) => void updateSettings({ budgetRolloverDefault: e.target.checked })}
            />
            Enable rollover by default for new budget periods
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) => void updateSettings({ notificationsEnabled: e.target.checked })}
            />
            Enable in-app reminders
          </label>
          <button
            type="button"
            onClick={() => void handleRequestBrowserNotifications()}
            className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline"
          >
            {settings.browserNotificationsPermitted
              ? 'Browser permission granted'
              : 'Request optional browser alert permission'}
          </button>
        </div>
      </section>

      {/* Manual Exchange Rates */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Manual Exchange Rates
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clearfund never fabricates live market rates. Add explicit rates here if you hold
            accounts in multiple currencies.
          </p>
        </div>

        <form onSubmit={handleAddRate} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Base (1 unit)
            </label>
            <select
              value={baseCurrency}
              onChange={(e) => setBaseCurrency(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Quote Currency
            </label>
            <select
              value={quoteCurrency}
              onChange={(e) => setQuoteCurrency(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Rate (1 {baseCurrency} = ? {quoteCurrency})
            </label>
            <input
              type="number"
              step="any"
              required
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
              placeholder="e.g., 129.50"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
          >
            <Plus className="w-4 h-4" />
            Save Rate
          </button>
        </form>

        {rateError && <p className="text-xs text-rose-600">{rateError}</p>}

        {exchangeRates.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {exchangeRates.map((r) => (
              <div key={r.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono">
                  1 {r.baseCurrency} = {r.rate} {r.quoteCurrency} (effective {r.effectiveDate})
                </span>
                <button
                  type="button"
                  onClick={() => void deleteExchangeRate(r.id)}
                  className="text-rose-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Data Portability & Backup */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Backup, Portability & Workspace Data
        </h3>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDownloadJsonBackup()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileJson className="w-4 h-4" />
            Export Full JSON Backup
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            <Upload className="w-4 h-4" />
            Restore JSON Backup
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleBackupFileSelected}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={transactions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            Export All Transactions CSV
          </button>

          <button
            type="button"
            onClick={() => void loadExampleDataset()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Sparkles className="w-4 h-4" />
            Load Example Dataset (KES)
          </button>

          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="w-4 h-4" />
            Clear Local Data
          </button>
        </div>
      </section>

      {/* Cloud Sync & Privacy Notice */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Cloud Synchronization & Authentication
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
          >
            {firebaseConfigured
              ? authUser
                ? 'Manage Sync'
                : 'Sign In'
              : 'View Setup Guide'}
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {firebaseConfigured
            ? authUser
              ? `Connected as ${authUser.email}. Cloud sync uses user-isolated /users/${authUser.uid} Firestore collections.`
              : 'Firebase environment keys are detected. Sign in to activate cross-device Firestore synchronization.'
            : 'Running in offline-first Local Workspace Mode. No external analytics, tracking scripts, or cloud connections are active.'}
        </p>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Privacy & Local Data Security Notice</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Local data is stored in your browser&apos;s IndexedDB database for offline persistence.
            Browser IndexedDB is sandboxed per origin by your browser, but it is not
            hardware-encrypted; protect your device account and export regular JSON backups.
            Clearfund contains zero ad trackers and never transmits your financial records to
            third-party analytics or AI endpoints.
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        onConfirm={async () => {
          if (pendingRestore) await restoreBackup(pendingRestore.data);
        }}
        title="Restore JSON Backup?"
        description={`This will replace all current local accounts, transactions, budgets, and goals with the backup exported on ${pendingRestore?.exportedAt.slice(0, 10) ?? ''} (${pendingRestore?.data.transactions.length ?? 0} transactions, ${pendingRestore?.data.accounts.length ?? 0} accounts).`}
        confirmLabel="Replace & Restore"
        destructive
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={async () => {
          await clearAllWorkspaceData();
        }}
        title="Clear All Local Financial Data?"
        description="This permanently deletes all accounts, transactions, budgets, recurring rules, and savings goals stored in this browser's IndexedDB. Export a JSON backup first if you want to keep a copy."
        confirmLabel="Clear Everything"
        destructive
      />
    </div>
  );
}
