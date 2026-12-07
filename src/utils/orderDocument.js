export const COLLEGE_DEMO_TAX_NOTICE = 'COLLEGE DEMO — NOT A GST TAX INVOICE';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDocInr(value) {
  const num = Number(value ?? 0);
  return `INR ${Number.isFinite(num) ? num.toFixed(2) : '0.00'}`;
}

export function isDemoTaxOrder(order) {
  return Boolean(order?.is_demo_tax);
}

/**
 * Generates an explicit non-GST College Demo order summary HTML document.
 * Never fabricates GSTINs, legal tax registrations, or GST tax invoices.
 */
export function buildOrderSummaryDocumentHtml({ order, items = [], storeName = 'STRIDE STUDIO' }) {
  const isDemo = isDemoTaxOrder(order);
  const addr = order?.shipping_address_snapshot || {};
  const bannerText = isDemo
    ? COLLEGE_DEMO_TAX_NOTICE
    : 'ORDER SUMMARY — REFER TO OFFICIAL GST TAX INVOICE IF ISSUED';

  const rowsHtml = items
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${escapeHtml(item.product_name_snapshot)}</strong><br/>
          <small>${escapeHtml(item.brand_name_snapshot)} · ${escapeHtml(item.variant_description_snapshot)} · SKU: ${escapeHtml(item.sku_snapshot)}</small>
        </td>
        <td style="text-align:right;">${Number(item.quantity || 0)}</td>
        <td style="text-align:right;">${escapeHtml(formatDocInr(item.unit_price_snapshot))}</td>
        <td style="text-align:right;">${isDemo ? '0% (Demo)' : `${Number(item.gst_rate_snapshot || 0)}%`}</td>
        <td style="text-align:right;"><strong>${escapeHtml(formatDocInr(item.line_total))}</strong></td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(storeName)} — ${escapeHtml(order?.order_number || 'Order')} (${escapeHtml(bannerText)})</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; max-width: 780px; margin: 28px auto; padding: 0 16px; }
    .demo-banner { border: 2px solid #b45309; background: #fffbeb; color: #78350f; padding: 12px 16px; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th, td { border-bottom: 1px solid #e5e7eb; padding: 10px 8px; vertical-align: top; text-align: left; }
    th { background: #f9fafb; font-size: 11px; text-transform: uppercase; }
    .totals { margin-top: 16px; margin-left: auto; width: 320px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
    .totals .grand { border-top: 2px solid #111827; margin-top: 6px; padding-top: 8px; font-weight: 700; font-size: 15px; }
  </style>
</head>
<body>
  <div class="demo-banner">${escapeHtml(bannerText)}</div>
  <h1 style="margin:0;font-size:22px;">${escapeHtml(storeName)} — Order Summary</h1>
  <p style="margin:6px 0 16px;font-size:13px;color:#4b5563;">
    Order Number: <strong>${escapeHtml(order?.order_number)}</strong> ·
    Payment: <strong>${escapeHtml(String(order?.payment_method || '').toUpperCase())} (${escapeHtml(order?.payment_status)})</strong> ·
    Fulfillment: <strong>${escapeHtml(order?.fulfillment_status)}</strong>
  </p>
  <p style="font-size:13px;margin:0 0 16px;">
    <strong>Deliver To:</strong> ${escapeHtml(addr.recipient_name)} (${escapeHtml(addr.phone)})<br/>
    ${escapeHtml(addr.line1)}${addr.line2 ? `, ${escapeHtml(addr.line2)}` : ''}, ${escapeHtml(addr.city)}, ${escapeHtml(addr.state)} — ${escapeHtml(addr.postal_code)}
  </p>
  ${isDemo ? '<p style="font-size:12px;color:#78350f;"><strong>Notice:</strong> Placed under College Demo Tax Mode (0% tax). No GSTIN or GST tax registration is asserted by this receipt.</p>' : ''}
  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th style="text-align:right;">Qty</th>
        <th style="text-align:right;">Unit Price</th>
        <th style="text-align:right;">Tax Rate</th>
        <th style="text-align:right;">Line Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${escapeHtml(formatDocInr(order?.subtotal_amount))}</span></div>
    ${Number(order?.discount_amount) > 0 ? `<div><span>Discount</span><span>-${escapeHtml(formatDocInr(order?.discount_amount))}</span></div>` : ''}
    <div><span>Shipping</span><span>${escapeHtml(formatDocInr(order?.shipping_amount))}</span></div>
    <div><span>${isDemo ? 'Tax (0% — College Demo)' : 'GST / Tax'}</span><span>${escapeHtml(formatDocInr(order?.tax_amount))}</span></div>
    <div class="grand"><span>Total</span><span>${escapeHtml(formatDocInr(order?.total_amount))}</span></div>
  </div>
</body>
</html>`;
}

export function downloadOrderSummaryDocument({ order, items, storeName }) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !order) return;
  const html = buildOrderSummaryDocumentHtml({ order, items, storeName });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${order.order_number || 'order'}-college-demo-summary.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
