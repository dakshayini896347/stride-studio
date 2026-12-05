import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, CheckCircle2, UserPlus } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { validateNewPassword } from '../../../utils/validators';

export function CustomerRegisterPage() {
  const location = useLocation();
  const { isAuthenticated, isPasswordRecovery, loading, isConfigured, signUpCustomer } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const from = location.state?.from || '/account';

  if (!loading && isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />;
  }

  if (!loading && isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    setSuccessMsg('');

    if (!fullName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    const pwdErr = validateNewPassword(password, confirmPassword);
    if (pwdErr) {
      setFormError(pwdErr);
      return;
    }

    setSubmitting(true);
    try {
      const data = await signUpCustomer({ email, password, fullName });
      if (data?.session) {
        setSuccessMsg('Account created! Redirecting to your account...');
      } else {
        setSuccessMsg(
          'Registration submitted! Please check your email inbox to confirm your address before signing in.'
        );
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setFormError(err.message || 'Unable to register account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-surface-border bg-surface p-6 sm:p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3 border-b border-surface-border pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink text-brand-orange">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold uppercase text-ink">
              Create Account
            </h1>
            <p className="text-xs text-ink-muted">
              Shop footwear, save delivery addresses, and track orders
            </p>
          </div>
        </div>

        {formError && (
          <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {successMsg && (
          <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Full Name *
            </label>
            <input
              id="reg-name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Email Address *
            </label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Password *
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Confirm Password *
            </label>
            <input
              id="reg-confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-surface-border px-3.5 py-2.5 text-sm focus:border-brand-orange focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-50"
          >
            {submitting ? 'Creating Account...' : 'Create Customer Account'}
          </button>
        </form>

        <p className="mt-6 border-t border-surface-border pt-4 text-center text-xs text-ink-muted">
          Already have an account?{' '}
          <Link to="/account/login" state={{ from }} className="font-bold text-brand-orange-text hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
