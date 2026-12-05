import { Link, Navigate, Outlet } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from './AuthContext';
import { getDefaultRouteForRole } from '../staff/staffPermissions';

export function ProtectedAdminRoute() {
  const { loading, session, profile, isAdmin, isStaff, isPasswordRecovery, authError, signOut } =
    useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-surface-subtle">
        <Loader2 className="h-8 w-8 animate-spin text-brand-orange" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-ink-muted">Verifying administrator session...</p>
      </div>
    );
  }

  if (isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (!session) {
    return <Navigate to="/admin/login" replace />;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-subtle px-4">
        <div className="max-w-md w-full rounded-xl border border-red-200 bg-surface p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-700" aria-hidden="true" />
          <h1 className="mt-3 font-display text-2xl font-bold uppercase text-ink">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            {authError || 'Your account does not have active administrator permissions.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {isStaff && (
              <Link
                to={getDefaultRouteForRole(profile?.role)}
                className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
              >
                Go to Staff Panel
              </Link>
            )}
            <Link
              to="/"
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle"
            >
              Return to Store
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="rounded-lg bg-ink px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white hover:bg-ink-secondary"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
