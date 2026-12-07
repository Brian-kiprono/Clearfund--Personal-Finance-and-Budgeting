import React, { Suspense, lazy, useEffect } from 'react';
import { AppShell } from '@/src/components/layout/AppShell';
import { ErrorBoundary } from '@/src/components/ui/ErrorBoundary';
import { subscribeToAuthState } from '@/src/repositories/firebase/authService';
import { useFinanceStore } from '@/src/store/useFinanceStore';
import { applyThemePreference } from '@/src/utils/theme';

const OverviewPage = lazy(() =>
  import('@/src/pages/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const AccountsPage = lazy(() =>
  import('@/src/pages/AccountsPage').then((m) => ({ default: m.AccountsPage }))
);
const TransactionsPage = lazy(() =>
  import('@/src/pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage }))
);
const BudgetsPage = lazy(() =>
  import('@/src/pages/BudgetsPage').then((m) => ({ default: m.BudgetsPage }))
);
const CategoriesPage = lazy(() =>
  import('@/src/pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const RecurringPage = lazy(() =>
  import('@/src/pages/RecurringPage').then((m) => ({ default: m.RecurringPage }))
);
const GoalsPage = lazy(() =>
  import('@/src/pages/GoalsPage').then((m) => ({ default: m.GoalsPage }))
);
const CashFlowPage = lazy(() =>
  import('@/src/pages/CashFlowPage').then((m) => ({ default: m.CashFlowPage }))
);
const ReportsPage = lazy(() =>
  import('@/src/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const SettingsPage = lazy(() =>
  import('@/src/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function SectionSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          />
        ))}
      </div>
    </div>
  );
}

function ActiveWorkspaceView() {
  const activeView = useFinanceStore((s) => s.activeView);

  switch (activeView) {
    case 'overview':
      return <OverviewPage />;
    case 'accounts':
      return <AccountsPage />;
    case 'transactions':
      return <TransactionsPage />;
    case 'budgets':
      return <BudgetsPage />;
    case 'categories':
      return <CategoriesPage />;
    case 'recurring':
      return <RecurringPage />;
    case 'goals':
      return <GoalsPage />;
    case 'cashflow':
      return <CashFlowPage />;
    case 'reports':
      return <ReportsPage />;
    case 'settings':
      return <SettingsPage />;
  }
}

export default function App() {
  const initialize = useFinanceStore((s) => s.initialize);
  const initialized = useFinanceStore((s) => s.initialized);
  const loading = useFinanceStore((s) => s.loading);
  const initError = useFinanceStore((s) => s.initError);
  const theme = useFinanceStore((s) => s.settings.theme);
  const setAuthUser = useFinanceStore((s) => s.setAuthUser);

  useEffect(() => {
    void initialize();
    const unsubAuth = subscribeToAuthState((user) => {
      setAuthUser(user);
    });
    return () => unsubAuth();
  }, [initialize, setAuthUser]);

  useEffect(() => {
    applyThemePreference(theme);
    if (theme !== 'system' || typeof window === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => applyThemePreference('system');
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [theme]);

  if (initError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            Database Initialization Error
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{initError}</p>
          <button
            type="button"
            onClick={() => void initialize()}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600"
          >
            Retry Initialization
          </button>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <AppShell>
        {loading && !initialized ? (
          <SectionSkeleton />
        ) : (
          <Suspense fallback={<SectionSkeleton />}>
            <ActiveWorkspaceView />
          </Suspense>
        )}
      </AppShell>
    </ErrorBoundary>
  );
}
