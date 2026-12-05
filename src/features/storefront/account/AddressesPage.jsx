import { useCallback, useEffect, useState } from 'react';
import { Check, Edit2, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../../hooks/useToast';
import { Modal } from '../../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { validateIndianPhone, validateIndianPinCode } from '../utils/pricing';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab',
  'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const INITIAL_FORM = {
  recipient_name: '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: 'Maharashtra',
  postal_code: '',
  is_default: false,
};

export function AddressesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadAddresses = useCallback(async () => {
    if (!user || !supabase) return;
    setLoading(true);
    setError('');
    const { data, error: qErr } = await supabase
      .from('customer_addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });
    if (qErr) setError(normalizeSupabaseError(qErr, 'Unable to load addresses.'));
    else setRows(data || []);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  function openCreate() {
    setEditing(null);
    setForm({ ...INITIAL_FORM, is_default: rows.length === 0 });
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      recipient_name: row.recipient_name || '',
      phone: row.phone || '',
      line1: row.line1 || '',
      line2: row.line2 || '',
      city: row.city || '',
      state: row.state || 'Maharashtra',
      postal_code: row.postal_code || '',
      is_default: Boolean(row.is_default),
    });
    setModalOpen(true);
  }

  async function saveAddress(e) {
    e.preventDefault();
    if (!user || !supabase) return;
    if (!form.recipient_name.trim() || !form.line1.trim() || !form.city.trim() || !form.state.trim()) {
      return showToast('Recipient, street address, city, and state are required.', 'error');
    }
    const phoneErr = validateIndianPhone(form.phone);
    if (phoneErr) return showToast(phoneErr, 'error');
    const pinErr = validateIndianPinCode(form.postal_code);
    if (pinErr) return showToast(pinErr, 'error');

    setSaving(true);
    try {
      if (form.is_default) {
        await supabase
          .from('customer_addresses')
          .update({ is_default: false })
          .eq('user_id', user.id);
      }

      const payload = {
        user_id: user.id,
        recipient_name: form.recipient_name.trim(),
        phone: form.phone.trim(),
        line1: form.line1.trim(),
        line2: form.line2.trim() || null,
        city: form.city.trim(),
        state: form.state.trim(),
        postal_code: form.postal_code.trim(),
        country: 'IN',
        is_default: Boolean(form.is_default),
      };

      if (editing) {
        const { error: uErr } = await supabase
          .from('customer_addresses')
          .update(payload)
          .eq('id', editing.id)
          .eq('user_id', user.id);
        if (uErr) throw uErr;
        showToast('Address updated.', 'success');
      } else {
        const { error: iErr } = await supabase.from('customer_addresses').insert(payload);
        if (iErr) throw iErr;
        showToast('Address saved.', 'success');
      }
      setModalOpen(false);
      loadAddresses();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to save address.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function setDefault(row) {
    if (!user || !supabase) return;
    try {
      await supabase.from('customer_addresses').update({ is_default: false }).eq('user_id', user.id);
      await supabase
        .from('customer_addresses')
        .update({ is_default: true })
        .eq('id', row.id)
        .eq('user_id', user.id);
      showToast('Default delivery address updated.', 'success');
      loadAddresses();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to set default address.'), 'error');
    }
  }

  async function deleteAddress(row) {
    if (!user || !supabase) return;
    if (!window.confirm('Delete this saved address?')) return;
    try {
      const { error: dErr } = await supabase
        .from('customer_addresses')
        .delete()
        .eq('id', row.id)
        .eq('user_id', user.id);
      if (dErr) throw dErr;
      showToast('Address deleted.', 'info');
      loadAddresses();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to delete address.'), 'error');
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-surface-border pb-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase text-ink sm:text-4xl">
            Delivery Addresses
          </h1>
          <p className="mt-1 text-xs text-ink-muted">India delivery addresses saved to your private account.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
        >
          <Plus className="h-4 w-4" /> Add Address
        </button>
      </div>

      {loading ? (
        <LoadingState message="Loading saved addresses..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAddresses} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No saved addresses yet"
          description="Add an Indian delivery address for faster checkout."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink"
            >
              Add Delivery Address
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {rows.map((addr) => (
            <div
              key={addr.id}
              className={`rounded-xl border p-5 bg-surface ${
                addr.is_default ? 'border-brand-orange' : 'border-surface-border'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-ink">{addr.recipient_name}</p>
                  <p className="text-xs text-ink-muted">{addr.phone}</p>
                </div>
                {addr.is_default && (
                  <span className="rounded bg-brand-orange px-2 py-0.5 text-[10px] font-bold uppercase text-ink">
                    Default
                  </span>
                )}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-ink-body">
                {addr.line1}
                {addr.line2 ? `, ${addr.line2}` : ''}
                <br />
                {addr.city}, {addr.state} — {addr.postal_code}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-surface-border pt-3">
                {!addr.is_default && (
                  <button
                    type="button"
                    onClick={() => setDefault(addr)}
                    className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-semibold hover:bg-surface-subtle"
                  >
                    <Check className="h-3.5 w-3.5" /> Set Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(addr)}
                  className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => deleteAddress(addr)}
                  className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Delivery Address' : 'Add Delivery Address'}
      >
        <form onSubmit={saveAddress} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                Recipient Name *
              </label>
              <input
                type="text"
                required
                value={form.recipient_name}
                onChange={(e) => setForm((f) => ({ ...f, recipient_name: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                10-Digit Mobile *
              </label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="9876543210"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Address Line 1 *
            </label>
            <input
              type="text"
              required
              value={form.line1}
              onChange={(e) => setForm((f) => ({ ...f, line1: e.target.value }))}
              placeholder="House / Flat / Street"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
              Address Line 2 (Landmark / Area)
            </label>
            <input
              type="text"
              value={form.line2}
              onChange={(e) => setForm((f) => ({ ...f, line2: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">City *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">State *</label>
              <select
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                6-Digit PIN *
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={form.postal_code}
                onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))}
                placeholder="400001"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(e) => setForm((f) => ({ ...f, is_default: e.target.checked }))}
            />
            Set as default delivery address
          </label>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-5 py-2 text-xs font-bold uppercase text-ink"
            >
              {saving ? 'Saving...' : 'Save Address'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
