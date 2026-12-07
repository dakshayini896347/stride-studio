import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { ErrorState, LoadingState } from '../../components/States';
import { recordAdminActivity } from '../../utils/activityLogger';

export function SettingsPage() {
  const { profile, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingStore, setSavingStore] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [storeForm, setStoreForm] = useState({
    store_name: 'STRIDE STUDIO',
    tagline: 'Step in Style',
    support_email: '',
    support_phone: '',
    announcement_text: '',
    legal_entity_name: '',
    gstin: '',
    registered_address: '',
    registered_state: '',
    registered_state_code: '',
    invoice_prefix: '',
    tax_configured: false,
    demo_tax_mode: false,
    shipping_configured: false,
    cod_enabled: false,
    razorpay_enabled: false,
  });

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: qErr } = await supabase
        .from('store_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();
      if (qErr) throw qErr;
      if (data) {
        setStoreForm({
          store_name: data.store_name || 'STRIDE STUDIO',
          tagline: data.tagline || '',
          support_email: data.support_email || '',
          support_phone: data.support_phone || '',
          announcement_text: data.announcement_text || '',
          legal_entity_name: data.legal_entity_name || '',
          gstin: data.gstin || '',
          registered_address: data.registered_address || '',
          registered_state: data.registered_state || '',
          registered_state_code: data.registered_state_code || '',
          invoice_prefix: data.invoice_prefix || '',
          tax_configured: Boolean(data.tax_configured),
          demo_tax_mode: Boolean(data.demo_tax_mode),
          shipping_configured: Boolean(data.shipping_configured),
          cod_enabled: Boolean(data.cod_enabled),
          razorpay_enabled: Boolean(data.razorpay_enabled),
        });
      }
      setProfileForm({
        full_name: profile?.full_name || '',
        phone: profile?.phone || '',
      });
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load store settings.'));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function saveStoreSettings(e) {
    e.preventDefault();
    if (storeForm.demo_tax_mode && storeForm.tax_configured) {
      return showToast(
        'Disable College Demo Tax Mode before marking verified GST configuration complete.',
        'error'
      );
    }
    if (storeForm.tax_configured && (!storeForm.gstin.trim() || !storeForm.legal_entity_name.trim())) {
      return showToast(
        'Legal entity name and GSTIN are required before marking tax configuration complete.',
        'error'
      );
    }

    setSavingStore(true);
    try {
      const payload = {
        store_name: storeForm.store_name.trim() || 'STRIDE STUDIO',
        tagline: storeForm.tagline.trim() || null,
        support_email: storeForm.support_email.trim() || null,
        support_phone: storeForm.support_phone.trim() || null,
        announcement_text: storeForm.announcement_text.trim() || null,
        legal_entity_name: storeForm.legal_entity_name.trim() || null,
        gstin: storeForm.gstin.trim().toUpperCase() || null,
        registered_address: storeForm.registered_address.trim() || null,
        registered_state: storeForm.registered_state.trim() || null,
        registered_state_code: storeForm.registered_state_code.trim() || null,
        invoice_prefix: storeForm.invoice_prefix.trim().toUpperCase() || null,
        tax_configured: storeForm.tax_configured,
        demo_tax_mode: storeForm.demo_tax_mode,
        shipping_configured: storeForm.shipping_configured,
        cod_enabled: storeForm.cod_enabled,
        razorpay_enabled: storeForm.razorpay_enabled,
        updated_by: profile?.id || null,
      };
      const { error: uErr } = await supabase.from('store_settings').update(payload).eq('id', 1);
      if (uErr) throw uErr;
      await recordAdminActivity({
        action: 'update',
        entityType: 'store_settings',
        summary: 'Updated STRIDE STUDIO store settings',
      });
      showToast('Store settings saved.', 'success');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save store settings.'), 'error');
    } finally {
      setSavingStore(false);
    }
  }

  async function saveAdminProfile(e) {
    e.preventDefault();
    if (!profile?.id) return;
    setSavingProfile(true);
    try {
      const { error: uErr } = await supabase
        .from('profiles')
        .update({
          full_name: profileForm.full_name.trim() || null,
          phone: profileForm.phone.trim() || null,
        })
        .eq('id', profile.id);
      if (uErr) throw uErr;
      await refreshProfile();
      showToast('Administrator profile updated.', 'success');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to update profile.'), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  if (loading) return <LoadingState message="Loading settings..." />;
  if (error) return <ErrorState message={error} onRetry={loadSettings} />;

  return (
    <div>
      <PageHeader
        title="Store & Admin Settings"
        subtitle="Manage store identity, verified business/tax fields, and your administrator profile. Never enter API secrets here."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Store Settings' }]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={saveStoreSettings}
          className="lg:col-span-2 space-y-4 rounded-lg border border-surface-border bg-surface p-5"
        >
          <h2 className="font-display text-lg font-bold uppercase text-ink">
            Store & Business Configuration
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Store Name</label>
              <input type="text" required value={storeForm.store_name} onChange={(e) => setStoreForm((f) => ({ ...f, store_name: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Tagline</label>
              <input type="text" value={storeForm.tagline} onChange={(e) => setStoreForm((f) => ({ ...f, tagline: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Support Email</label>
              <input type="email" value={storeForm.support_email} onChange={(e) => setStoreForm((f) => ({ ...f, support_email: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Support Phone</label>
              <input type="text" value={storeForm.support_phone} onChange={(e) => setStoreForm((f) => ({ ...f, support_phone: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Announcement Bar Copy</label>
            <input type="text" value={storeForm.announcement_text} onChange={(e) => setStoreForm((f) => ({ ...f, announcement_text: e.target.value }))} placeholder="Only publish verified store announcements" className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>

          <div className="border-t border-surface-border pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">
              Legal & GST Identity (Leave empty until accountant-verified)
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Legal Entity Name</label>
                <input type="text" value={storeForm.legal_entity_name} onChange={(e) => setStoreForm((f) => ({ ...f, legal_entity_name: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">GSTIN</label>
                <input type="text" value={storeForm.gstin} onChange={(e) => setStoreForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm font-mono uppercase" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Registered State</label>
                <input type="text" value={storeForm.registered_state} onChange={(e) => setStoreForm((f) => ({ ...f, registered_state: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">State Code / Invoice Prefix</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" placeholder="State Code" value={storeForm.registered_state_code} onChange={(e) => setStoreForm((f) => ({ ...f, registered_state_code: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
                  <input type="text" placeholder="INV-" value={storeForm.invoice_prefix} onChange={(e) => setStoreForm((f) => ({ ...f, invoice_prefix: e.target.value.toUpperCase() }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm uppercase" />
                </div>
              </div>
            </div>
            <div className="mt-3">
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Registered Business Address</label>
              <textarea rows={2} value={storeForm.registered_address} onChange={(e) => setStoreForm((f) => ({ ...f, registered_address: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap gap-5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={storeForm.tax_configured}
                  onChange={(e) =>
                    setStoreForm((f) => ({
                      ...f,
                      tax_configured: e.target.checked,
                      ...(e.target.checked ? { demo_tax_mode: false } : {}),
                    }))
                  }
                />
                Tax configuration verified
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-900">
                <input
                  type="checkbox"
                  checked={storeForm.demo_tax_mode}
                  onChange={(e) =>
                    setStoreForm((f) => ({
                      ...f,
                      demo_tax_mode: e.target.checked,
                      ...(e.target.checked ? { tax_configured: false } : {}),
                    }))
                  }
                />
                College Demo Tax Mode (0% tax — not a GST invoice)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                <input type="checkbox" checked={storeForm.shipping_configured} onChange={(e) => setStoreForm((f) => ({ ...f, shipping_configured: e.target.checked }))} />
                Shipping rules verified
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                <input type="checkbox" checked={storeForm.cod_enabled} onChange={(e) => setStoreForm((f) => ({ ...f, cod_enabled: e.target.checked }))} />
                COD enabled
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink">
                <input type="checkbox" checked={storeForm.razorpay_enabled} onChange={(e) => setStoreForm((f) => ({ ...f, razorpay_enabled: e.target.checked }))} />
                Razorpay online payments enabled (Test Mode)
              </label>
            </div>
            {storeForm.demo_tax_mode && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <p className="font-bold uppercase tracking-wide">
                  COLLEGE DEMO — NOT A GST TAX INVOICE
                </p>
                <p className="mt-1">
                  Enables checkout with 0% tax without GSTIN or accountant verification for college
                  project testing. Real commercial sales must disable demo mode and complete GST
                  setup. Never alters Razorpay Test Mode or COD settings.
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end border-t border-surface-border pt-4">
            <button type="submit" disabled={savingStore} className="rounded-lg bg-brand-orange px-5 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover disabled:opacity-50">
              {savingStore ? 'Saving...' : 'Save Store Settings'}
            </button>
          </div>
        </form>

        <form
          onSubmit={saveAdminProfile}
          className="space-y-4 rounded-lg border border-surface-border bg-surface p-5 self-start"
        >
          <h2 className="font-display text-lg font-bold uppercase text-ink">Admin Profile</h2>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Email (Auth)</label>
            <input type="email" disabled value={profile?.email || ''} className="w-full rounded-lg border border-surface-border bg-surface-subtle px-3 py-2 text-sm text-ink-muted" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Full Name</label>
            <input type="text" value={profileForm.full_name} onChange={(e) => setProfileForm((f) => ({ ...f, full_name: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Phone</label>
            <input type="text" value={profileForm.phone} onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>
          <button type="submit" disabled={savingProfile} className="w-full rounded-lg bg-ink px-4 py-2 text-xs font-bold uppercase text-white hover:bg-ink-secondary disabled:opacity-50">
            {savingProfile ? 'Updating...' : 'Update Profile'}
          </button>
        </form>
      </div>
    </div>
  );
}
