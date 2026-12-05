import { Link, Navigate, Outlet } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  STAFF_ROLES,
  canAccessStaffRoute,
  getDefaultRouteForRole,
  isAssignableStaffRole,
} from './staffPermissions';

export function ProtectedStaffRoute({ allowedRoles = STAFF_ROLES }) {
  const { loading, session, profile, isAdmin, isStaff, isPasswordRecovery, authError, signOut } =
    useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-surface-subtle">
        <Loader2 className="h-8 w-8 animate-spin text-brand-orange" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-ink-muted">Verifying staff session...</p>
      </div>
    );
  }

  if (isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (!session) {
    return <Navigate to="/staff/login" replace />;
  }

  // Keep Admin users in the Admin Panel rather than mixing Staff Panel views.
  if (isAdmin) {
    return <Navigate to="/admin" replace />;
  }

  // Reject customers and deactivated/invalid accounts from all /staff/* routes.
  if (!isStaff || !isAssignableStaffRole(profile?.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-subtle px-4">
        <div className="max-w-md w-full rounded-xl border border-red-200 bg-surface p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-700" aria-hidden="true" />
          <h1 className="mt-3 font-display text-2xl font-bold uppercase text-ink">
            Staff Access Required
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            {authError ||
              'Your account is either deactivated or does not have active staff permissions.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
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

  // Redirect active staff attempting to open another role's restricted route to their own dashboard.
  if (!canAccessStaffRoute(profile, allowedRoles)) {
    return <Navigate to={getDefaultRouteForRole(profile?.role)} replace />;
  }

  return <Outlet />;
}

export function StaffHomeRedirect() {
  const { profile } = useAuth();
  return <Navigate to={getDefaultRouteForRole(profile?.role)} replace />;
}
