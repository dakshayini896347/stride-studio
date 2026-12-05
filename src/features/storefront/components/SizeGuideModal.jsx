import { Modal } from '../../../components/Modal';

const SIZE_TABLES = {
  Men: [
    { uk: 'UK 6', us: 'US 7', eu: 'EU 40', cm: '25.0' },
    { uk: 'UK 7', us: 'US 8', eu: 'EU 41', cm: '25.8' },
    { uk: 'UK 8', us: 'US 9', eu: 'EU 42', cm: '26.7' },
    { uk: 'UK 9', us: 'US 10', eu: 'EU 43', cm: '27.5' },
    { uk: 'UK 10', us: 'US 11', eu: 'EU 44', cm: '28.3' },
  ],
  Women: [
    { uk: 'UK 4', us: 'US 6', eu: 'EU 37', cm: '23.0' },
    { uk: 'UK 5', us: 'US 7', eu: 'EU 38', cm: '23.8' },
    { uk: 'UK 6', us: 'US 8', eu: 'EU 39', cm: '24.6' },
    { uk: 'UK 7', us: 'US 9', eu: 'EU 40', cm: '25.4' },
    { uk: 'UK 8', us: 'US 10', eu: 'EU 41', cm: '26.2' },
  ],
  Kids: [
    { uk: 'UK 1', us: 'US 2Y', eu: 'EU 33', cm: '20.8' },
    { uk: 'UK 2', us: 'US 3Y', eu: 'EU 34', cm: '21.6' },
    { uk: 'UK 3', us: 'US 4Y', eu: 'EU 35.5', cm: '22.4' },
    { uk: 'UK 4', us: 'US 5Y', eu: 'EU 36.5', cm: '23.2' },
    { uk: 'UK 5', us: 'US 6Y', eu: 'EU 38', cm: '24.0' },
  ],
};

export function SizeGuideModal({ open, onClose }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="STRIDE STUDIO Footwear Size Guide"
      subtitle="General UK / EU / Foot Length (cm) reference. Measure foot heel-to-toe while standing."
    >
      <div className="space-y-6 text-sm">
        <div className="rounded-lg border border-surface-border bg-surface-subtle p-3.5 text-xs text-ink-body">
          <strong>Fit tip:</strong> Measure both feet at the end of the day and pick the size matching your longer foot. Leave ~0.5 cm toe room for running/sports footwear.
        </div>

        {Object.entries(SIZE_TABLES).map(([group, rows]) => (
          <section key={group}>
            <h3 className="mb-2 font-display text-lg font-bold uppercase text-ink">{group} Sizes</h3>
            <div className="overflow-x-auto rounded-lg border border-surface-border">
              <table className="min-w-full divide-y divide-surface-border text-xs">
                <thead className="bg-surface-subtle font-semibold uppercase text-ink-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">UK (India)</th>
                    <th className="px-3 py-2 text-left">US</th>
                    <th className="px-3 py-2 text-left">EU</th>
                    <th className="px-3 py-2 text-left">Foot Length (cm)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {rows.map((r) => (
                    <tr key={r.uk}>
                      <td className="px-3 py-2 font-bold text-ink">{r.uk}</td>
                      <td className="px-3 py-2">{r.us}</td>
                      <td className="px-3 py-2">{r.eu}</td>
                      <td className="px-3 py-2 tabular-nums">{r.cm} cm</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </Modal>
  );
}
