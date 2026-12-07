import { computeDiscountPercent } from '../../../utils/formatters.js';

export function getEffectiveVariantPrices(product, variant) {
  const mrp = Number(variant?.mrp_override ?? product?.mrp ?? 0);
  const sellingPrice = Number(variant?.selling_price_override ?? product?.selling_price ?? 0);
  const discountAmount = Math.max(0, mrp - sellingPrice);
  const discountPercent = computeDiscountPercent(mrp, sellingPrice);
  return { mrp, sellingPrice, discountAmount, discountPercent };
}

export function calculateCartTotals({
  items = [],
  couponDiscount = 0,
  storeConfig = null,
  selectedAddress = null,
  verifiedTaxRatesByClass = {},
}) {
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.sellingPrice || 0) * Number(item.quantity || 0),
    0
  );
  const totalMrp = items.reduce(
    (sum, item) => sum + Number(item.mrp || 0) * Number(item.quantity || 0),
    0
  );
  const catalogSavings = Math.max(0, totalMrp - subtotal);
  const appliedDiscount = Math.min(Math.max(0, Number(couponDiscount || 0)), subtotal);
  const discountedSubtotal = Math.max(0, subtotal - appliedDiscount);

  let shippingAmount = null;
  let matchingRate = null;
  if (storeConfig?.shipping_configured && Array.isArray(storeConfig.shipping_rates)) {
    const state = (selectedAddress?.state || '').trim().toLowerCase();
    const pin = (selectedAddress?.postal_code || '').trim();
    matchingRate =
      storeConfig.shipping_rates.find((r) => {
        const states = (r.states || []).map((s) => s.toLowerCase());
        const prefixes = r.pin_prefixes || [];
        if (states.length === 0 && prefixes.length === 0) return true;
        if (state && states.includes(state)) return true;
        if (pin && prefixes.some((pref) => pin.startsWith(pref))) return true;
        return false;
      }) || null;

    if (matchingRate) {
      if (
        matchingRate.free_shipping_threshold != null &&
        discountedSubtotal >= Number(matchingRate.free_shipping_threshold)
      ) {
        shippingAmount = 0;
      } else {
        shippingAmount = Number(matchingRate.flat_rate || 0);
      }
    }
  }

  let taxAmount = null;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;
  let taxReady = false;
  const demoTaxMode = Boolean(storeConfig?.demo_tax_mode);

  if (demoTaxMode) {
    // College Demo Tax Mode applies 0% tax without requiring GSTIN or verified tax rates.
    taxReady = items.length > 0;
    taxAmount = 0;
  } else if (storeConfig?.tax_configured) {
    let allItemsHaveVerifiedRate = items.length > 0;
    let totalTax = 0;
    const isIntra =
      storeConfig.registered_state &&
      selectedAddress?.state &&
      storeConfig.registered_state.trim().toLowerCase() ===
        selectedAddress.state.trim().toLowerCase();

    for (const item of items) {
      const rate = item.taxClassId ? verifiedTaxRatesByClass[item.taxClassId] : null;
      if (!rate) {
        allItemsHaveVerifiedRate = false;
        break;
      }
      const lineGross = Number(item.sellingPrice || 0) * Number(item.quantity || 0);
      const lineDisc = subtotal > 0 ? Math.min(lineGross, appliedDiscount * (lineGross / subtotal)) : 0;
      const taxable = Math.max(0, lineGross - lineDisc);
      if (isIntra) {
        const c = Math.round(taxable * (Number(rate.cgst_rate) / 100) * 100) / 100;
        const s = Math.round(taxable * (Number(rate.sgst_rate) / 100) * 100) / 100;
        cgstAmount += c;
        sgstAmount += s;
        totalTax += c + s;
      } else {
        const ig = Math.round(taxable * (Number(rate.igst_rate) / 100) * 100) / 100;
        igstAmount += ig;
        totalTax += ig;
      }
    }

    if (allItemsHaveVerifiedRate) {
      taxReady = true;
      taxAmount = Math.round(totalTax * 100) / 100;
    }
  }

  const estimatedTotal =
    discountedSubtotal + (shippingAmount ?? 0) + (taxReady ? taxAmount : 0);

  return {
    totalMrp: Math.round(totalMrp * 100) / 100,
    subtotal: Math.round(subtotal * 100) / 100,
    catalogSavings: Math.round(catalogSavings * 100) / 100,
    couponDiscount: Math.round(appliedDiscount * 100) / 100,
    shippingAmount,
    matchingRate,
    demoTaxMode,
    taxReady,
    taxAmount,
    cgstAmount: Math.round(cgstAmount * 100) / 100,
    sgstAmount: Math.round(sgstAmount * 100) / 100,
    igstAmount: Math.round(igstAmount * 100) / 100,
    estimatedTotal: Math.round(estimatedTotal * 100) / 100,
  };
}

export function validateIndianPhone(phone) {
  const digits = String(phone || '').replace(/[\s+-]/g, '');
  const normalized = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(normalized)) {
    return 'Enter a valid 10-digit Indian mobile number.';
  }
  return null;
}

export function validateIndianPinCode(pin) {
  if (!/^[1-9]\d{5}$/.test(String(pin || '').trim())) {
    return 'Enter a valid 6-digit Indian PIN code.';
  }
  return null;
}
