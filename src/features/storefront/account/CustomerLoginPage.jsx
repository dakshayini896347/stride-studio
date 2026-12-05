import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock, Mail, User } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';

export function CustomerLoginPage({ initialMode = 'login' } = {}) {
  const location = useLocation();
  const {
    isAuthenticated,
    isPasswordRecovery,
    loading,
    authError,
    isConfigured,
    signIn,
    requestPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState(initialMode); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [resetSentMessage, setResetSentMessage] = useState('');

  const from = location.state?.from || '/account';
  const passwordUpdated = Boolean(location.state?.passwordUpdated);

  if (!loading && isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (!loading && isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!email.trim() || !password) {
      setFormError('Enter your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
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
      setFormError('Enter your registered email address.');
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setResetSentMessage(
        'If an account exists for that email, a password recovery link has been sent. Open it to set a new password.'
      );
    } catch (err) {
      setFormError(err.message || 'Unable to send recovery email.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-surface-border bg-surface p-6 sm:p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3 border-b border-surface-border pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink text-brand-orange">
            <User className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold uppercase text-ink">
              {mode === 'login' ? 'Customer Sign In' : 'Recover Password'}
            </h1>
            <p className="text-xs text-ink-muted">
              {mode === 'login'
                ? 'Access your orders, addresses, and wishlist'
                : 'Reset your STRIDE STUDIO password via email'}
            </p>
          </div>
        </div>

        {passwordUpdated && mode === 'login' && (
          <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
            <span>Your password has been updated. Sign in with your new password.</span>
          </div>
        )}

        {resetSentMessage && mode === 'forgot' && (
          <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
            <span>{resetSentMessage}</span>
          </div>
        )}

        {(formError || authError) && (
          <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError || authError}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="cust-email" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                Email Address
              </label>
              <input
                id="cust-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="cust-password" className="block text-xs font-semibold uppercase text-ink-muted">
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
                id="cust-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label htmlFor="cust-reset-email" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                Email Address
              </label>
              <input
                id="cust-reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              <span>{submitting ? 'Sending...' : 'Send Recovery Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink-muted hover:bg-surface-subtle"
            >
              Back to Sign In
            </button>
          </form>
        )}

        <p className="mt-6 border-t border-surface-border pt-4 text-center text-xs text-ink-muted">
          New to STRIDE STUDIO?{' '}
          <Link to="/account/register" state={{ from }} className="font-bold text-brand-orange-text hover:underline">
            Create Customer Account
          </Link>
        </p>
      </div>
    </div>
  );
}
