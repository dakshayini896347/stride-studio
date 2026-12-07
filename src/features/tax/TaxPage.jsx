import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, ReceiptIndianRupee } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate, formatINR } from '../../utils/formatters';
import { validateGstRates } from '../../utils/validators';
import { recordAdminActivity } from '../../utils/activityLogger';

export function TaxPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState(null);
  const [taxClasses, setTaxClasses] = useState([]);
  const [taxRates, setTaxRates] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [classModalOpen, setClassModalOpen] = useState(false);
  const [classForm, setClassForm] = useState({ name: '', hsn_code: '', description: '' });

  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [rateForm, setRateForm] = useState({
    tax_class_id: '',
    gst_rate: '',
    cgst_rate: '',
    sgst_rate: '',
    igst_rate: '',
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: '',
  });
  const [saving, setSaving] = useState(false);

  const loadTax = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [setRes, clsRes, rateRes, invRes] = await Promise.all([
        supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('tax_classes').select('*').order('name'),
        supabase.from('tax_rates').select('*, tax_classes(name, hsn_code)').order('effective_from', { ascending: false }),
        supabase.from('invoices').select('*').order('issue_date', { ascending: false }).limit(25),
      ]);
      const err = setRes.error || clsRes.error || rateRes.error || invRes.error;
      if (err) throw err;

      setSettings(setRes.data);
      setTaxClasses(clsRes.data || []);
      setTaxRates(rateRes.data || []);
      setInvoices(invRes.data || []);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load tax configuration.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTax();
  }, [loadTax]);

  async function saveClass(e) {
    e.preventDefault();
    if (!classForm.name.trim()) return showToast('Tax class name is required.', 'error');
    setSaving(true);
    try {
      const { data: inserted, error: iErr } = await supabase
        .from('tax_classes')
        .insert({
          name: classForm.name.trim(),
          hsn_code: classForm.hsn_code.trim() || null,
          description: classForm.description.trim() || null,
          is_verified: false,
          is_active: true,
        })
        .select('id')
        .single();
      if (iErr) throw iErr;
      await recordAdminActivity({
        action: 'create',
        entityType: 'tax_class',
        entityId: inserted?.id,
        summary: `Created tax class "${classForm.name.trim()}" (pending verification)`,
      });
      showToast('Tax class created (marked unverified until accountant review).', 'success');
      setClassModalOpen(false);
      setClassForm({ name: '', hsn_code: '', description: '' });
      loadTax();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save tax class.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveRate(e) {
    e.preventDefault();
    if (!rateForm.tax_class_id) return showToast('Select a tax class.', 'error');
    const gstErr = validateGstRates({
      gstRate: rateForm.gst_rate,
      cgstRate: rateForm.cgst_rate,
      sgstRate: rateForm.sgst_rate,
      igstRate: rateForm.igst_rate,
    });
    if (gstErr) return showToast(gstErr, 'error');

    setSaving(true);
    try {
      const { data: inserted, error: iErr } = await supabase
        .from('tax_rates')
        .insert({
          tax_class_id: rateForm.tax_class_id,
          gst_rate: Number(rateForm.gst_rate),
          cgst_rate: Number(rateForm.cgst_rate),
          sgst_rate: Number(rateForm.sgst_rate),
          igst_rate: Number(rateForm.igst_rate),
          effective_from: rateForm.effective_from,
          effective_to: rateForm.effective_to || null,
          is_verified: false,
          is_active: true,
        })
        .select('id')
        .single();
      if (iErr) throw iErr;
      await recordAdminActivity({
        action: 'create',
        entityType: 'tax_rate',
        entityId: inserted?.id,
        summary: `Added GST rate ${rateForm.gst_rate}% (CGST ${rateForm.cgst_rate}% / SGST ${rateForm.sgst_rate}% / IGST ${rateForm.igst_rate}%)`,
      });
      showToast('GST rate schedule saved.', 'success');
      setRateModalOpen(false);
      loadTax();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save tax rate.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Loading GST & invoice configuration..." />;
  if (error) return <ErrorState message={error} onRetry={loadTax} />;

  const taxIncomplete = !settings?.tax_configured || !settings?.gstin || !settings?.legal_entity_name;

  return (
    <div>
      <PageHeader
        title="Tax & GST Invoices"
        subtitle="Configure HSN classifications and CGST / SGST / IGST rules. Live invoice issuance remains disabled until verified."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Tax & Invoices' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => setClassModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
            >
              <Plus className="h-4 w-4" />
              Add Tax Class
            </button>
            <button
              type="button"
              onClick={() => {
                if (taxClasses.length === 0) {
                  showToast('Create a tax class first.', 'warning');
                  return;
                }
                setRateForm((r) => ({ ...r, tax_class_id: taxClasses[0].id }));
                setRateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
            >
              <Plus className="h-4 w-4" />
              Add GST Rate
            </button>
          </>
        }
      />

      {settings?.demo_tax_mode ? (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
          <div>
            <p className="font-bold uppercase tracking-wide">COLLEGE DEMO — NOT A GST TAX INVOICE</p>
            <p className="mt-1 text-xs text-amber-900">
              College Demo Tax Mode is active in Store Settings (0% tax applied at checkout without
              GSTIN or verified tax rates). Live GST tax invoices remain disabled until demo mode
              is turned off and verified GSTIN, seller legal identity, and GST rates are configured.
            </p>
          </div>
        </div>
      ) : (
        taxIncomplete && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
            <div>
              <p className="font-bold">Tax configuration incomplete</p>
              <p className="mt-1 text-xs text-amber-900">
                Seller legal identity, GSTIN, state code, and accountant-verified HSN/GST rates must be configured in Store Settings before GST invoices can be issued.
              </p>
            </div>
          </div>
        )
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 mb-6">
        <section className="rounded-lg border border-surface-border bg-surface p-5">
          <h2 className="mb-3 font-display text-lg font-bold uppercase text-ink">
            Seller Tax Identity (Snapshot Source)
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-ink-muted">Legal Entity</dt>
              <dd className="font-semibold text-ink">{settings?.legal_entity_name || 'Not configured'}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">GSTIN</dt>
              <dd className="font-mono font-semibold text-ink">{settings?.gstin || 'Not configured'}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Registered State / Code</dt>
              <dd className="font-semibold text-ink">
                {[settings?.registered_state, settings?.registered_state_code].filter(Boolean).join(' · ') || 'Not configured'}
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">Tax Status</dt>
              <dd className="mt-0.5">
                <StatusBadge
                  status={settings?.tax_configured && !settings?.demo_tax_mode ? 'verified' : 'warning'}
                  label={
                    settings?.demo_tax_mode
                      ? 'College Demo (0% Tax)'
                      : settings?.tax_configured
                      ? 'Verified'
                      : 'Incomplete'
                  }
                />
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-surface-border bg-surface p-5">
          <h2 className="mb-3 font-display text-lg font-bold uppercase text-ink">
            Tax Classes & HSN Codes ({taxClasses.length})
          </h2>
          {taxClasses.length === 0 ? (
            <EmptyState
              title="No tax classes configured"
              description="Add verified footwear HSN classifications when confirmed by your tax advisor."
            />
          ) : (
            <ul className="divide-y divide-surface-border text-sm">
              {taxClasses.map((tc) => (
                <li key={tc.id} className="flex items-center justify-between py-2">
                  <div>
                    <p className="font-semibold text-ink">{tc.name}</p>
                    <p className="text-xs text-ink-muted">HSN: {tc.hsn_code || 'Pending'}</p>
                  </div>
                  <StatusBadge
                    status={tc.is_verified ? 'verified' : 'warning'}
                    label={tc.is_verified ? 'Verified' : 'Unverified'}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mb-6">
        <h2 className="mb-3 font-display text-lg font-bold uppercase text-ink">
          GST Rate Schedules (Intra-State CGST/SGST & Inter-State IGST)
        </h2>
        <DataTable
          columns={[
            {
              key: 'class',
              label: 'Tax Class',
              render: (r) => (
                <div>
                  <p className="font-semibold text-ink">{r.tax_classes?.name}</p>
                  <p className="text-xs text-ink-muted">HSN: {r.tax_classes?.hsn_code || '—'}</p>
                </div>
              ),
            },
            { key: 'gst', label: 'GST %', render: (r) => `${r.gst_rate}%` },
            { key: 'cgst', label: 'CGST %', render: (r) => `${r.cgst_rate}%` },
            { key: 'sgst', label: 'SGST %', render: (r) => `${r.sgst_rate}%` },
            { key: 'igst', label: 'IGST %', render: (r) => `${r.igst_rate}%` },
            {
              key: 'effective',
              label: 'Effective Dates',
              render: (r) => `${formatDate(r.effective_from)} → ${r.effective_to ? formatDate(r.effective_to) : 'Ongoing'}`,
            },
            {
              key: 'verified',
              label: 'Verification',
              render: (r) => (
                <StatusBadge
                  status={r.is_verified ? 'verified' : 'warning'}
                  label={r.is_verified ? 'Verified' : 'Unverified'}
                />
              ),
            },
          ]}
          rows={taxRates}
          emptyComponent={
            <EmptyState
              title="No GST rates entered"
              description="No guessed GST slabs are seeded. Enter verified rates once confirmed."
            />
          }
        />
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold uppercase text-ink flex items-center gap-2">
          <ReceiptIndianRupee className="h-4 w-4 text-ink-muted" />
          GST Invoices ({invoices.length})
        </h2>
        <DataTable
          columns={[
            { key: 'invoice_number', label: 'Invoice #' },
            { key: 'buyer_name_snapshot', label: 'Buyer' },
            { key: 'issue_date', label: 'Issue Date', render: (r) => formatDate(r.issue_date) },
            { key: 'tax_total', label: 'Tax', render: (r) => formatINR(r.tax_total) },
            { key: 'grand_total', label: 'Total', render: (r) => formatINR(r.grand_total) },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          ]}
          rows={invoices}
          emptyComponent={
            <EmptyState
              title="No invoices issued"
              description="Invoices are generated only for eligible orders after verified tax configuration and customer checkout."
            />
          }
        />
      </section>

      <Modal open={classModalOpen} onClose={() => setClassModalOpen(false)} size="md" title="Add Tax Class">
        <form onSubmit={saveClass} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Name *</label>
            <input
              type="text"
              required
              value={classForm.name}
              onChange={(e) => setClassForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Footwear Class A"
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">HSN Code (optional)</label>
            <input
              type="text"
              value={classForm.hsn_code}
              onChange={(e) => setClassForm((f) => ({ ...f, hsn_code: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Description</label>
            <textarea
              rows={2}
              value={classForm.description}
              onChange={(e) => setClassForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClassModalOpen(false)} className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={rateModalOpen} onClose={() => setRateModalOpen(false)} size="md" title="Add GST Rate Schedule">
        <form onSubmit={saveRate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Tax Class *</label>
            <select
              value={rateForm.tax_class_id}
              onChange={(e) => setRateForm((f) => ({ ...f, tax_class_id: e.target.value }))}
              className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm"
            >
              {taxClasses.map((tc) => (
                <option key={tc.id} value={tc.id}>
                  {tc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Total GST %</label>
              <input
                type="number"
                step="0.01"
                required
                value={rateForm.gst_rate}
                onChange={(e) => {
                  const val = e.target.value;
                  const half = val !== '' && Number.isFinite(Number(val)) ? String(Number(val) / 2) : '';
                  setRateForm((f) => ({
                    ...f,
                    gst_rate: val,
                    cgst_rate: half,
                    sgst_rate: half,
                    igst_rate: val,
                  }));
                }}
                className="w-full rounded-lg border border-surface-border px-2.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">CGST %</label>
              <input type="number" step="0.01" required value={rateForm.cgst_rate} onChange={(e) => setRateForm((f) => ({ ...f, cgst_rate: e.target.value }))} className="w-full rounded-lg border border-surface-border px-2.5 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">SGST %</label>
              <input type="number" step="0.01" required value={rateForm.sgst_rate} onChange={(e) => setRateForm((f) => ({ ...f, sgst_rate: e.target.value }))} className="w-full rounded-lg border border-surface-border px-2.5 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">IGST %</label>
              <input type="number" step="0.01" required value={rateForm.igst_rate} onChange={(e) => setRateForm((f) => ({ ...f, igst_rate: e.target.value }))} className="w-full rounded-lg border border-surface-border px-2.5 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Effective From *</label>
              <input type="date" required value={rateForm.effective_from} onChange={(e) => setRateForm((f) => ({ ...f, effective_from: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Effective To</label>
              <input type="date" value={rateForm.effective_to} onChange={(e) => setRateForm((f) => ({ ...f, effective_to: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRateModalOpen(false)} className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">{saving ? 'Saving...' : 'Save Rate'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
