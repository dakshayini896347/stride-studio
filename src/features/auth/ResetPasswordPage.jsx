import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { useAuth } from './AuthContext';
import { validateNewPassword } from '../../utils/validators';
import { isAssignableStaffRole } from '../staff/staffPermissions';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const {
    session,
    profile,
    loading,
    isConfigured,
    authCallbackType,
    callbackError,
    authError,
    updatePassword,
    signOut,
  } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isInviteFlow = authCallbackType === 'invite';

  let loginPath = isInviteFlow ? '/staff/login' : '/account/login';
  if (profile?.role === 'admin') {
    loginPath = '/admin/login';
  } else if (isAssignableStaffRole(profile?.role)) {
    loginPath = '/staff/login';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    const validationErr = validateNewPassword(newPassword, confirmPassword);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setSubmitting(true);
    try {
      const targetLogin = await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      navigate(targetLogin, { replace: true, state: { passwordUpdated: true } });
    } catch (err) {
      setFormError(err.message || 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelRecovery() {
    const dest = loginPath;
    await signOut();
    navigate(dest, { replace: true });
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
            Account Security
          </p>
        </div>

        <div className="rounded-xl border border-ink-secondary bg-surface p-6 sm:p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-2.5 border-b border-surface-border pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink text-brand-orange">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-ink">
                {isInviteFlow ? 'Set Staff Password' : 'Set New Password'}
              </h1>
              <p className="text-xs text-ink-muted">
                {isInviteFlow
                  ? 'Complete your STRIDE STUDIO staff invitation setup'
                  : 'Complete password recovery for your STRIDE STUDIO account'}
              </p>
            </div>
          </div>

          {!isConfigured ? (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              Supabase environment variables are missing. Check your local <code>.env</code> file.
            </div>
          ) : loading ? (
            <div className="py-8 flex flex-col items-center text-center">
              <Loader2 className="h-7 w-7 animate-spin text-brand-orange" aria-hidden="true" />
              <p className="mt-3 text-sm text-ink-muted">
                {isInviteFlow ? 'Verifying invitation link...' : 'Verifying recovery session...'}
              </p>
            </div>
          ) : callbackError || !session || (profile && !profile.is_active) ? (
            <div className="space-y-4">
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <span>
                  {callbackError ||
                    (profile && !profile.is_active ? authError : '') ||
                    (isInviteFlow
                      ? 'This staff invitation link is invalid, expired, or was already used. Ask your administrator to send a new password reset link from Staff Management.'
                      : 'This password recovery link is invalid or has expired. Request a new recovery email from the Sign In page.')}
                </span>
              </div>
              <Link
                to={isInviteFlow ? '/staff/login' : '/account/login'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {isInviteFlow ? 'Go to Staff Sign In' : 'Back to Customer Sign In'}
              </Link>
              <Link
                to={isInviteFlow ? '/account/login' : '/staff/login'}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted hover:bg-surface-subtle"
              >
                {isInviteFlow ? 'Customer Sign In' : 'Staff Sign In'}
              </Link>
              <Link
                to="/admin/login"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted hover:bg-surface-subtle"
              >
                Administrator Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="new-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1.5"
                >
                  New Password
                </label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-lg border border-surface-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1.5"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-lg border border-surface-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:border-brand-orange focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-ink hover:bg-brand-orange-hover disabled:opacity-50 transition-colors"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? isInviteFlow
                      ? 'Saving Password...'
                      : 'Updating Password...'
                    : isInviteFlow
                      ? 'Activate Account & Save Password'
                      : 'Update Password'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCancelRecovery}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted hover:bg-surface-subtle hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel and return to Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
