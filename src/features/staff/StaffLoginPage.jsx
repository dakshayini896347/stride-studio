import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { getDefaultRouteForRole } from './staffPermissions';

export function StaffLoginPage() {
  const location = useLocation();
  const {
    isInternalUser,
    isPasswordRecovery,
    profile,
    session,
    loading,
    authError,
    isConfigured,
    signIn,
    requestPasswordReset,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [resetSentMessage, setResetSentMessage] = useState('');

  const passwordUpdated = Boolean(location.state?.passwordUpdated);

  if (!loading && isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (!loading && isInternalUser) {
    return <Navigate to={getDefaultRouteForRole(profile?.role)} replace />;
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!email.trim() || !password) {
      setFormError('Enter your staff email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password, { requireInternal: true });
    } catch (err) {
      setFormError(err.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    setFormError('');
    setResetSentMessage('');
    if (!email.trim()) {
      setFormError('Enter your staff email address.');
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setResetSentMessage(
        'If an internal staff account matches that email, a password recovery link has been sent.'
      );
    } catch (err) {
      setFormError(err.message || 'Unable to send recovery email.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-ink flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link to="/" aria-label="Return to STRIDE STUDIO storefront">
            <img
              src="/logo.webp"
              alt="STRIDE STUDIO"
              className="h-24 w-auto object-contain mb-3"
            />
          </Link>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-orange">
            Staff Operations Portal
          </p>
        </div>

        <div className="rounded-xl border border-ink-secondary bg-surface p-6 sm:p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-2.5 border-b border-surface-border pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-brand-orange">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-ink">
                {mode === 'login' ? 'Staff Sign In' : 'Reset Staff Password'}
              </h1>
              <p className="text-xs text-ink-muted">
                {mode === 'login'
                  ? 'Managers, Inventory Staff, and Order Staff'
                  : 'Send a recovery link to your STRIDE STUDIO work email'}
              </p>
            </div>
          </div>

          {!isConfigured && (
            <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              Supabase environment variables are missing. Set <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in your local <code>.env</code> file.
            </div>
          )}

          {passwordUpdated && mode === 'login' && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
              <span>Your password has been updated. Sign in with your new password.</span>
            </div>
          )}

          {resetSentMessage && mode === 'forgot' && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
              <span>{resetSentMessage}</span>
            </div>
          )}

          {(formError || authError) && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError || authError}</span>
            </div>
          )}

          {session && !isInternalUser && !loading && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Signed in as <strong>{session.user.email}</strong>, which does not have active staff
              permissions.
              <button
                type="button"
                onClick={signOut}
                className="ml-2 font-semibold underline hover:text-amber-950"
              >
                Sign out
              </button>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="staff-email"
                  className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1.5"
                >
                  Work Email Address
                </label>
                <input
                  id="staff-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@stridestudio.in"
                  className="w-full rounded-lg border border-surface-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="staff-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError('');
                      setResetSentMessage('');
                      setMode('forgot');
                    }}
                    className="text-xs font-semibold text-brand-orange-text hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="staff-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-lg border border-surface-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand-orange focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !isConfigured}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover disabled:opacity-50 transition-colors"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Verifying Access...' : 'Sign In to Staff Portal'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="staff-recovery-email"
                  className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1.5"
                >
                  Work Email Address
                </label>
                <input
                  id="staff-recovery-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@stridestudio.in"
                  className="w-full rounded-lg border border-surface-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand-orange focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !isConfigured}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover disabled:opacity-50 transition-colors"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Sending Recovery Link...' : 'Send Recovery Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormError('');
                  setResetSentMessage('');
                  setMode('login');
                }}
                className="w-full rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                Back to Sign In
              </button>
            </form>
          )}

          <div className="mt-5 flex items-center justify-between text-[11px] text-ink-muted">
            <Link to="/admin/login" className="hover:text-ink hover:underline">
              Admin Sign In
            </Link>
            <Link to="/" className="font-semibold text-ink hover:underline">
              Storefront →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
