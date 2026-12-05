import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';

export function ProtectedCustomerRoute() {
  const location = useLocation();
  const { loading, session, isAuthenticated, isPasswordRecovery, authError, signOut } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 flex flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-orange" aria-hidden="true" />
        <p className="mt-3 text-sm text-ink-muted">Loading your account...</p>
      </div>
    );
  }

  if (isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (!session) {
    return <Navigate to="/account/login" replace state={{ from: location.pathname }} />;
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-red-700" aria-hidden="true" />
        <h1 className="mt-3 font-display text-2xl font-bold uppercase text-ink">
          Account Unavailable
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          {authError || 'Your customer account is inactive.'}
        </p>
        <button
          type="button"
          onClick={signOut}
          className="mt-5 rounded-lg bg-ink px-4 py-2 text-xs font-bold uppercase text-white"
        >
          Sign Out
        </button>
      </div>
    );
  }

  return <Outlet />;
}
