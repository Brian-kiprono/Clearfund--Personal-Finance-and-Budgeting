import React, { useState } from 'react';
import { Cloud, CloudOff, Lock, RefreshCw, ShieldCheck, LogOut } from 'lucide-react';
import { Modal } from '@/src/components/ui/Modal';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signOutFirebase,
  signUpWithEmail,
} from '@/src/repositories/firebase/authService';
import { useFinanceStore } from '@/src/store/useFinanceStore';

export function AuthWorkspaceModal() {
  const open = useFinanceStore((s) => s.authModalOpen);
  const setOpen = useFinanceStore((s) => s.setAuthModalOpen);
  const firebaseConfigured = useFinanceStore((s) => s.firebaseConfigured);
  const authUser = useFinanceStore((s) => s.authUser);
  const syncing = useFinanceStore((s) => s.syncing);
  const lastSyncedAt = useFinanceStore((s) => s.lastSyncedAt);
  const syncWithCloud = useFinanceStore((s) => s.syncWithCloud);
  const pushToast = useFinanceStore((s) => s.pushToast);

  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        pushToast({ kind: 'success', message: 'Signed in with Firebase Authentication.' });
        setOpen(false);
      } else if (mode === 'signup') {
        await signUpWithEmail(email, password, displayName);
        pushToast({ kind: 'success', message: 'Account created and signed in.' });
        setOpen(false);
      } else {
        await requestPasswordReset(email);
        pushToast({ kind: 'info', message: 'Password reset email sent.' });
        setMode('signin');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Workspace & Cloud Authentication"
      subtitle={
        firebaseConfigured
          ? 'Firebase Authentication is configured'
          : 'Running in Local-Only Workspace Mode (IndexedDB)'
      }
      maxWidthClass="max-w-md"
    >
      {!firebaseConfigured ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-medium text-sm">
              <CloudOff className="w-4 h-4 text-slate-500" />
              <span>Local-Only Mode Active</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Your accounts, budgets, and transactions are persisted locally in your browser&apos;s
              IndexedDB storage. Local mode does not pretend to provide server-verified login or
              encrypted cloud sync.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-medium text-sm">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>How to Enable Firebase Auth & Sync</span>
            </div>
            <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>Create a Firebase project with Authentication and Cloud Firestore enabled.</li>
              <li>Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env</code> and populate <code className="font-mono">VITE_FIREBASE_*</code> keys.</li>
              <li>Deploy <code className="font-mono">firestore.rules</code> to restrict every record to <code className="font-mono">request.auth.uid</code>.</li>
              <li>Restart the dev server to activate sign-in and bidirectional cloud sync.</li>
            </ol>
          </div>
        </div>
      ) : authUser ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{authUser.displayName}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{authUser.email}</p>
            {lastSyncedAt && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last synced: {new Date(lastSyncedAt).toLocaleString()}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={syncing}
              onClick={syncWithCloud}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Now'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOutFirebase();
                pushToast({ kind: 'info', message: 'Signed out.' });
                setOpen(false);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['signin', 'signup', 'reset'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setErrorMsg(null);
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === tab
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {tab === 'signin' ? 'Sign In' : tab === 'signup' ? 'Create Account' : 'Reset'}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                placeholder="Your name"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              placeholder="you@example.com"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                placeholder="Minimum 6 characters"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            {busy
              ? 'Please wait...'
              : mode === 'signin'
              ? 'Sign In'
              : mode === 'signup'
              ? 'Create Account'
              : 'Send Reset Email'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErrorMsg(null);
              try {
                await signInWithGoogle();
                pushToast({ kind: 'success', message: 'Signed in with Google.' });
                setOpen(false);
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
              } finally {
                setBusy(false);
              }
            }}
            className="w-full px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Continue with Google
          </button>
        </form>
      )}
    </Modal>
  );
}
