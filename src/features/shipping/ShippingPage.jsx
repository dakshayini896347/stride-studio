import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../components/PageHeader';
import { DataTable } from '../../components/DataTable';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorState, LoadingState } from '../../components/States';
import { StatusBadge } from '../../components/StatusBadge';
import { formatINR } from '../../utils/formatters';
import { recordAdminActivity } from '../../utils/activityLogger';

export function ShippingPage() {
  const { showToast } = useToast();
  const [zones, setZones] = useState([]);
  const [rates, setRates] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [zoneOpen, setZoneOpen] = useState(false);
  const [zoneForm, setZoneForm] = useState({ name: '', states: '', pin_prefixes: '', is_active: false });

  const [rateOpen, setRateOpen] = useState(false);
  const [rateForm, setRateForm] = useState({
    zone_id: '',
    name: '',
    flat_rate: '',
    free_shipping_threshold: '',
    cod_supported: false,
    cod_fee: '',
    estimated_days_min: '',
    estimated_days_max: '',
    is_active: false,
  });
  const [saving, setSaving] = useState(false);

  const loadShipping = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [zRes, rRes, sRes] = await Promise.all([
        supabase.from('shipping_zones').select('*').order('name'),
        supabase.from('shipping_rates').select('*, shipping_zones(name)').order('name'),
        supabase.from('store_settings').select('shipping_configured, cod_enabled').eq('id', 1).maybeSingle(),
      ]);
      const err = zRes.error || rRes.error || sRes.error;
      if (err) throw err;
      setZones(zRes.data || []);
      setRates(rRes.data || []);
      setSettings(sRes.data);
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load shipping settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShipping();
  }, [loadShipping]);

  async function saveZone(e) {
    e.preventDefault();
    if (!zoneForm.name.trim()) return showToast('Zone name is required.', 'error');
    setSaving(true);
    try {
      const statesArr = zoneForm.states
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const pinArr = zoneForm.pin_prefixes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const { data: inserted, error: iErr } = await supabase
        .from('shipping_zones')
        .insert({
          name: zoneForm.name.trim(),
          states: statesArr,
          pin_prefixes: pinArr,
          is_active: zoneForm.is_active,
        })
        .select('id')
        .single();
      if (iErr) throw iErr;
      await recordAdminActivity({
        action: 'create',
        entityType: 'shipping_zone',
        entityId: inserted?.id,
        summary: `Created shipping zone "${zoneForm.name.trim()}"`,
      });
      showToast('Shipping zone saved.', 'success');
      setZoneOpen(false);
      setZoneForm({ name: '', states: '', pin_prefixes: '', is_active: false });
      loadShipping();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save shipping zone.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveRate(e) {
    e.preventDefault();
    if (!rateForm.zone_id || !rateForm.name.trim()) {
      return showToast('Zone and rate name are required.', 'error');
    }
    setSaving(true);
    try {
      const { data: inserted, error: iErr } = await supabase
        .from('shipping_rates')
        .insert({
          zone_id: rateForm.zone_id,
          name: rateForm.name.trim(),
          flat_rate: rateForm.flat_rate !== '' ? Number(rateForm.flat_rate) : null,
          free_shipping_threshold:
            rateForm.free_shipping_threshold !== '' ? Number(rateForm.free_shipping_threshold) : null,
          cod_supported: rateForm.cod_supported,
          cod_fee: rateForm.cod_fee !== '' ? Number(rateForm.cod_fee) : null,
          estimated_days_min: rateForm.estimated_days_min ? Number(rateForm.estimated_days_min) : null,
          estimated_days_max: rateForm.estimated_days_max ? Number(rateForm.estimated_days_max) : null,
          is_active: rateForm.is_active,
        })
        .select('id')
        .single();
      if (iErr) throw iErr;
      await recordAdminActivity({
        action: 'create',
        entityType: 'shipping_rate',
        entityId: inserted?.id,
        summary: `Added shipping rate "${rateForm.name.trim()}"`,
      });
      showToast('Shipping rate saved.', 'success');
      setRateOpen(false);
      loadShipping();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save shipping rate.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Loading shipping settings..." />;
  if (error) return <ErrorState message={error} onRetry={loadShipping} />;

  return (
    <div>
      <PageHeader
        title="Shipping Settings"
        subtitle="Configure owner-approved shipping zones and rates. No courier API or live tracking is integrated in Phase 1."
        breadcrumbs={[{ label: 'Dashboard', to: '/admin' }, { label: 'Shipping Settings' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => setZoneOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
            >
              <Plus className="h-4 w-4" />
              Add Zone
            </button>
            <button
              type="button"
              onClick={() => {
                if (zones.length === 0) {
                  showToast('Create a shipping zone first.', 'warning');
                  return;
                }
                setRateForm((f) => ({ ...f, zone_id: zones[0].id }));
                setRateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover"
            >
              <Plus className="h-4 w-4" />
              Add Rate
            </button>
          </>
        }
      />

      {!settings?.shipping_configured && (
        <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <div>
            <p className="font-bold">Shipping is currently unconfigured</p>
            <p className="mt-0.5">
              Courier partners, serviceable PIN codes, shipping fees, and COD availability rules are undecided. Add values only once confirmed.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-6">
        <section>
          <h2 className="mb-3 font-display text-lg font-bold uppercase text-ink">
            Shipping Zones ({zones.length})
          </h2>
          <DataTable
            columns={[
              { key: 'name', label: 'Zone' },
              {
                key: 'states',
                label: 'States',
                render: (r) => (r.states?.length ? r.states.join(', ') : 'None'),
              },
              {
                key: 'pins',
                label: 'PIN Prefixes',
                render: (r) => (r.pin_prefixes?.length ? r.pin_prefixes.join(', ') : 'None'),
              },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
              },
            ]}
            rows={zones}
            emptyComponent={
              <EmptyState
                title="No shipping zones configured"
                description="No fictional zones or courier rules are seeded."
              />
            }
          />
        </section>

        <section>
          <h2 className="mb-3 font-display text-lg font-bold uppercase text-ink">
            Shipping Rates ({rates.length})
          </h2>
          <DataTable
            columns={[
              { key: 'name', label: 'Rate Name' },
              { key: 'zone', label: 'Zone', render: (r) => r.shipping_zones?.name || '—' },
              {
                key: 'flat_rate',
                label: 'Flat Rate',
                render: (r) => (r.flat_rate != null ? formatINR(r.flat_rate) : 'Unset'),
              },
              {
                key: 'free',
                label: 'Free Above',
                render: (r) =>
                  r.free_shipping_threshold != null ? formatINR(r.free_shipping_threshold) : 'Unset',
              },
              {
                key: 'cod',
                label: 'COD',
                render: (r) => (r.cod_supported ? `Yes (${formatINR(r.cod_fee || 0)})` : 'No'),
              },
              {
                key: 'status',
                label: 'Status',
                render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} />,
              },
            ]}
            rows={rates}
            emptyComponent={
              <EmptyState
                title="No shipping rates configured"
                description="Define flat rates and free-shipping thresholds only after courier pricing is confirmed."
              />
            }
          />
        </section>
      </div>

      <Modal open={zoneOpen} onClose={() => setZoneOpen(false)} size="md" title="Add Shipping Zone">
        <form onSubmit={saveZone} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Zone Name *</label>
            <input type="text" required value={zoneForm.name} onChange={(e) => setZoneForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">States (comma-separated)</label>
            <input type="text" value={zoneForm.states} onChange={(e) => setZoneForm((f) => ({ ...f, states: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">PIN Prefixes (comma-separated)</label>
            <input type="text" value={zoneForm.pin_prefixes} onChange={(e) => setZoneForm((f) => ({ ...f, pin_prefixes: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>
          <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={zoneForm.is_active} onChange={(e) => setZoneForm((f) => ({ ...f, is_active: e.target.checked }))} /> Active</label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setZoneOpen(false)} className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">Save</button>
          </div>
        </form>
      </Modal>

      <Modal open={rateOpen} onClose={() => setRateOpen(false)} size="md" title="Add Shipping Rate">
        <form onSubmit={saveRate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Zone *</label>
            <select value={rateForm.zone_id} onChange={(e) => setRateForm((f) => ({ ...f, zone_id: e.target.value }))} className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm">
              {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Rate Name *</label>
            <input type="text" required value={rateForm.name} onChange={(e) => setRateForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Flat Rate (INR)</label>
              <input type="number" step="0.01" min="0" value={rateForm.flat_rate} onChange={(e) => setRateForm((f) => ({ ...f, flat_rate: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">Free Threshold (INR)</label>
              <input type="number" step="0.01" min="0" value={rateForm.free_shipping_threshold} onChange={(e) => setRateForm((f) => ({ ...f, free_shipping_threshold: e.target.value }))} className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm" />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={rateForm.is_active} onChange={(e) => setRateForm((f) => ({ ...f, is_active: e.target.checked }))} /> Active</label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRateOpen(false)} className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
