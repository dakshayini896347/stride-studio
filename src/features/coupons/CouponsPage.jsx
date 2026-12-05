import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime, formatINR } from '../../utils/formatters';
import { recordAdminActivity } from '../../utils/activityLogger';

const INITIAL_FORM = {
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: '',
  min_order_amount: '0',
  max_discount_amount: '',
  usage_limit: '',
  per_user_limit: '',
  starts_at: '',
  ends_at: '',
  is_stackable: false,
  is_active: true,
};

export function CouponsPage() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: qErr } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false });
      if (qErr) throw qErr;
      setRows(data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load coupons.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  function openCreate() {
    setEditing(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      code: row.code || '',
      description: row.description || '',
      discount_type: row.discount_type || 'percentage',
      discount_value: String(row.discount_value ?? ''),
      min_order_amount: String(row.min_order_amount ?? 0),
      max_discount_amount: row.max_discount_amount != null ? String(row.max_discount_amount) : '',
      usage_limit: row.usage_limit != null ? String(row.usage_limit) : '',
      per_user_limit: row.per_user_limit != null ? String(row.per_user_limit) : '',
      starts_at: row.starts_at ? row.starts_at.slice(0, 16) : '',
      ends_at: row.ends_at ? row.ends_at.slice(0, 16) : '',
      is_stackable: Boolean(row.is_stackable),
      is_active: Boolean(row.is_active),
    });
    setModalOpen(true);
  }

  async function saveCoupon(e) {
    e.preventDefault();
    const cleanCode = form.code.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode) return showToast('Coupon code is required.', 'error');
    const val = Number(form.discount_value);
    if (!Number.isFinite(val) || val <= 0) {
      return showToast('Discount value must be greater than 0.', 'error');
    }
    if (form.discount_type === 'percentage' && val > 100) {
      return showToast('Percentage discount cannot exceed 100%.', 'error');
    }

    setSaving(true);
    try {
      const payload = {
        code: cleanCode,
        description: form.description.trim() || null,
        discount_type: form.discount_type,
        discount_value: val,
        min_order_amount: Number(form.min_order_amount || 0),
        max_discount_amount:
          form.max_discount_amount !== '' ? Number(form.max_discount_amount) : null,
        usage_limit: form.usage_limit !== '' ? Number(form.usage_limit) : null,
        per_user_limit: form.per_user_limit !== '' ? Number(form.per_user_limit) : null,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        is_stackable: Boolean(form.is_stackable),
        is_active: Boolean(form.is_active),
      };

      if (editing) {
        const { error: uErr } = await supabase.from('coupons').update(payload).eq('id', editing.id);
        if (uErr) throw uErr;
        await recordAdminActivity({
          action: 'update',
          entityType: 'coupon',
          entityId: editing.id,
          summary: `Updated coupon ${cleanCode}`,
        });
        showToast('Coupon updated.', 'success');
      } else {
        const { data: inserted, error: iErr } = await supabase
          .from('coupons')
          .insert(payload)
          .select('id')
          .single();
        if (iErr) throw iErr;
        await recordAdminActivity({
          action: 'create',
          entityType: 'coupon',
          entityId: inserted?.id,
          summary: `Created coupon ${cleanCode}`,
        });
        showToast('Coupon created.', 'success');
      }
      setModalOpen(false);
      loadCoupons();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save coupon.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    {
      key: 'code',
      label: 'Code',
      render: (r) => (
        <div>
          <p className="font-mono font-bold text-ink">{r.code}</p>
          <p className="text-xs text-ink-muted">{r.description || '—'}</p>
        </div>
      ),
    },
    {
      key: 'discount',
      label: 'Discount',
      render: (r) =>
        r.discount_type === 'percentage'
          ? `${r.discount_value}%${r.max_discount_amount ? ` (up to ${formatINR(r.max_discount_amount)})` : ''}`
          : `${formatINR(r.discount_value)} off`,
    },
    {
      key: 'rules',
      label: 'Limits',
      render: (r) => (
        <div className="text-xs text-ink-muted">
          <p>Min order: {formatINR(r.min_order_amount)}</p>
          <p>
            Used: {r.usage_count}
            {r.usage_limit ? ` / ${r.usage_limit}` : ' (unlimited)'}
          </p>
        </div>
      ),
    },
    {
      key: 'window',
      label: 'Validity',
      render: (r) => (
        <div className="text-xs text-ink-muted">
          <p>Start: {r.starts_at ? formatDateTime(r.starts_at) : 'Immediate'}</p>
          <p>End: {r.ends_at ? formatDateTime(r.ends_at) : 'No expiry'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => openEdit(r)}
          className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-medium hover:bg-surface-subtle"
        >
          <Edit2 className="h-3.5 w-3.5" />
          Edit
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Coupons & Promotions"
        subtitle="Manage discount codes, minimum order amounts, and usage limits. Default rule: coupons are non-stackable unless explicitly enabled."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Coupons' }]}
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
          >
            <Plus className="h-4 w-4" />
            Add Coupon
          </button>
        }
      />

      {loading ? (
        <LoadingState message="Loading coupons..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadCoupons} />
      ) : (
        <DataTable
          columns={columns}
          rows={rows}
          emptyComponent={
            <EmptyState
              title="No coupons created yet"
              description="No fake promotions are seeded. Create a coupon only for approved promotional offers."
            />
          }
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Coupon: ${editing.code}` : 'Create Coupon'}>
        <form onSubmit={saveCoupon} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Code *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="e.g. WELCOME10"
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Type</label>
              <select
                value={form.discount_type}
                onChange={(e) => setForm((f) => ({ ...f, discount_type: e.target.value }))}
                className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (INR)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Value *</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.discount_value}
                onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Min Order (INR)</label>
              <input
                type="number"
                step="0.01"
                value={form.min_order_amount}
                onChange={(e) => setForm((f) => ({ ...f, min_order_amount: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Max Discount (INR)</label>
              <input
                type="number"
                step="0.01"
                value={form.max_discount_amount}
                onChange={(e) => setForm((f) => ({ ...f, max_discount_amount: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Total Usage Limit</label>
              <input
                type="number"
                min="1"
                value={form.usage_limit}
                onChange={(e) => setForm((f) => ({ ...f, usage_limit: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Per-User Limit</label>
              <input
                type="number"
                min="1"
                value={form.per_user_limit}
                onChange={(e) => setForm((f) => ({ ...f, per_user_limit: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Starts At</label>
              <input
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Ends At</label>
              <input
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))}
                className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Coupon active
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={form.is_stackable}
                onChange={(e) => setForm((f) => ({ ...f, is_stackable: e.target.checked }))}
              />
              Allow stacking (provisional default is off)
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">{saving ? 'Saving...' : 'Save Coupon'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
