import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, MapPin, Package, ShieldCheck } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../../hooks/useToast';
import { validateIndianPhone } from '../utils/pricing';

export function AccountPage() {
  const { profile, isAdmin, refreshProfile, signOut } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || '');
    setPhone(profile?.phone || '');
  }, [profile]);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!profile?.id || !supabase) return;
    if (phone.trim()) {
      const phoneErr = validateIndianPhone(phone);
      if (phoneErr) {
        showToast(phoneErr, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
        })
        .eq('id', profile.id);
      if (error) throw error;
      await refreshProfile();
      showToast('Profile details updated.', 'success');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to update profile.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-surface-border pb-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase text-ink sm:text-4xl">
            My Account
          </h1>
          <p className="mt-1 text-xs text-ink-muted">{profile?.email}</p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-orange px-3.5 py-2 text-xs font-bold uppercase text-brand-orange-text hover:bg-brand-orange-soft"
            >
              <ShieldCheck className="h-4 w-4" /> Admin Panel
            </Link>
          )}
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3.5 py-2 text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3 mb-8">
        <Link
          to="/account/orders"
          className="rounded-xl border border-surface-border bg-surface p-5 hover:border-ink transition-colors"
        >
          <Package className="h-6 w-6 text-brand-orange-text mb-3" />
          <h2 className="font-display text-xl font-bold uppercase text-ink">Order History</h2>
          <p className="mt-1 text-xs text-ink-muted">
            View placed orders, payment/fulfillment status, and tracking updates.
          </p>
        </Link>

        <Link
          to="/account/addresses"
          className="rounded-xl border border-surface-border bg-surface p-5 hover:border-ink transition-colors"
        >
          <MapPin className="h-6 w-6 text-brand-orange-text mb-3" />
          <h2 className="font-display text-xl font-bold uppercase text-ink">Saved Addresses</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Add, edit, delete, and set your default Indian delivery address.
          </p>
        </Link>

        <Link
          to="/reset-password"
          className="rounded-xl border border-surface-border bg-surface p-5 hover:border-ink transition-colors"
        >
          <ShieldCheck className="h-6 w-6 text-brand-orange-text mb-3" />
          <h2 className="font-display text-xl font-bold uppercase text-ink">Account Security</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Update your password securely via Supabase Authentication.
          </p>
        </Link>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="max-w-xl rounded-xl border border-surface-border bg-surface p-6 space-y-4"
      >
        <h2 className="font-display text-xl font-bold uppercase text-ink">Profile Details</h2>
        <div>
          <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Email</label>
          <input
            type="email"
            disabled
            value={profile?.email || ''}
            className="w-full rounded-lg border border-surface-border bg-surface-subtle px-3.5 py-2 text-sm text-ink-muted"
          />
        </div>
        <div>
          <label htmlFor="prof-name" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
            Full Name
          </label>
          <input
            id="prof-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="prof-phone" className="block text-xs font-semibold uppercase text-ink-muted mb-1">
            Mobile Number (India)
          </label>
          <input
            id="prof-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit mobile number"
            className="w-full rounded-lg border border-surface-border px-3.5 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand-orange px-5 py-2.5 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
