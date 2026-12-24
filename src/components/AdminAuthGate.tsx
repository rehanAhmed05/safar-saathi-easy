import { useState } from 'react';
import { Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import type { AdminStatus } from '../types';

interface AdminAuthGateProps {
  status: AdminStatus;
  onAuthenticated: (token: string) => void;
  onRefreshStatus: () => void;
}

export default function AdminAuthGate({
  status,
  onAuthenticated,
  onRefreshStatus,
}: AdminAuthGateProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = status.needsSetup;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetup) {
      if (password.length < 6) {
        setError('Please choose a password of at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = isSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center py-10">
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F1F3D] text-amber-400">
              {isSetup ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#0F1F3D]">
                {isSetup ? 'Set Admin Password' : 'Management Sign-In'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSetup
                  ? 'Create a password to protect routes, fleet, and reports.'
                  : status.configuredViaEnv
                    ? 'Enter your ADMIN_PASSCODE from Settings > Secrets.'
                    : 'Enter the admin password for this workspace.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshStatus}
            title="Refresh login status"
            aria-label="Refresh login status"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F1F3D]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block text-xs font-medium text-slate-700"
            >
              {isSetup ? 'Create admin password' : 'Admin password'}
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSetup ? 'Minimum 6 characters' : 'Enter password'}
              className="h-11 w-full rounded-md border border-slate-300 bg-white px-3.5 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
            />
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="admin-password-confirm"
                className="mb-1.5 block text-xs font-medium text-slate-700"
              >
                Confirm admin password
              </label>
              <input
                id="admin-password-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="h-11 w-full rounded-md border border-slate-300 bg-white px-3.5 text-sm text-[#0F1F3D] focus:border-[#D97706] focus:outline-none focus:ring-2 focus:ring-[#D97706]/20"
              />
            </div>
          )}

          {error && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-md bg-[#0F1F3D] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#182E54] disabled:opacity-60"
          >
            {loading
              ? isSetup
                ? 'Saving...'
                : 'Checking...'
              : isSetup
                ? 'Save Password'
                : 'Sign In'}
          </button>
        </form>

        <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500">
          {status.configuredViaEnv && (
            <p>
              To set a new password here instead, remove <span className="font-mono text-slate-700">ADMIN_PASSCODE</span> in <strong>Settings &gt; Secrets</strong> and hit refresh.
            </p>
          )}
          <p>
            Commuters can search routes, view the map, ask in Urdu, and submit reports without logging in.
          </p>
        </div>
      </div>
    </div>
  );
}
