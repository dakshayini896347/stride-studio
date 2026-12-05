import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  getEffectiveVariantPrices,
  validateIndianPhone,
  validateIndianPinCode,
} from '../src/features/storefront/utils/pricing.js';

test('getEffectiveVariantPrices resolves variant overrides over base product pricing', () => {
  const product = { mrp: 5999, selling_price: 4499 };
  const base = getEffectiveVariantPrices(product, { mrp_override: null, selling_price_override: null });
  assert.equal(base.mrp, 5999);
  assert.equal(base.sellingPrice, 4499);
  assert.equal(base.discountAmount, 1500);
  assert.equal(base.discountPercent, 25);

  const overridden = getEffectiveVariantPrices(product, {
    mrp_override: 6499,
    selling_price_override: 5199,
  });
  assert.equal(overridden.mrp, 6499);
  assert.equal(overridden.sellingPrice, 5199);
  assert.equal(overridden.discountAmount, 1300);
  assert.equal(overridden.discountPercent, 20);
});

test('calculateCartTotals leaves shipping and tax unset when backend config is incomplete', () => {
  const result = calculateCartTotals({
    items: [{ sellingPrice: 2999, mrp: 3999, quantity: 2, taxClassId: 'tax-1' }],
    couponDiscount: 500,
    storeConfig: { shipping_configured: false, tax_configured: false },
  });

  assert.equal(result.totalMrp, 7998);
  assert.equal(result.subtotal, 5998);
  assert.equal(result.catalogSavings, 2000);
  assert.equal(result.couponDiscount, 500);
  assert.equal(result.shippingAmount, null);
  assert.equal(result.taxReady, false);
  assert.equal(result.taxAmount, null);
  assert.equal(result.estimatedTotal, 5498);
});

test('calculateCartTotals computes intra-state CGST/SGST and free shipping when configured', () => {
  const storeConfig = {
    shipping_configured: true,
    tax_configured: true,
    registered_state: 'Karnataka',
    shipping_rates: [
      {
        states: ['Karnataka'],
        pin_prefixes: [],
        flat_rate: 149,
        free_shipping_threshold: 3000,
      },
    ],
  };
  const taxRates = {
    'tax-12': { cgst_rate: 6, sgst_rate: 6, igst_rate: 12 },
  };

  const freeResult = calculateCartTotals({
    items: [{ sellingPrice: 2000, mrp: 2500, quantity: 2, taxClassId: 'tax-12' }],
    couponDiscount: 0,
    storeConfig,
    selectedAddress: { state: 'Karnataka', postal_code: '560001' },
    verifiedTaxRatesByClass: taxRates,
  });

  assert.equal(freeResult.shippingAmount, 0);
  assert.equal(freeResult.taxReady, true);
  assert.equal(freeResult.cgstAmount, 240);
  assert.equal(freeResult.sgstAmount, 240);
  assert.equal(freeResult.igstAmount, 0);
  assert.equal(freeResult.taxAmount, 480);
  assert.equal(freeResult.estimatedTotal, 4480);
});

test('calculateCartTotals computes inter-state IGST, flat shipping, and guards missing tax class', () => {
  const storeConfig = {
    shipping_configured: true,
    tax_configured: true,
    registered_state: 'Karnataka',
    shipping_rates: [
      {
        states: [],
        pin_prefixes: [],
        flat_rate: 199,
        free_shipping_threshold: 5000,
      },
    ],
  };
  const taxRates = {
    'tax-12': { cgst_rate: 6, sgst_rate: 6, igst_rate: 12 },
  };

  const interState = calculateCartTotals({
    items: [{ sellingPrice: 2500, mrp: 3000, quantity: 1, taxClassId: 'tax-12' }],
    couponDiscount: 500,
    storeConfig,
    selectedAddress: { state: 'Maharashtra', postal_code: '400001' },
    verifiedTaxRatesByClass: taxRates,
  });

  assert.equal(interState.shippingAmount, 199);
  assert.equal(interState.taxReady, true);
  assert.equal(interState.cgstAmount, 0);
  assert.equal(interState.sgstAmount, 0);
  assert.equal(interState.igstAmount, 240);
  assert.equal(interState.estimatedTotal, 2439);

  const missingTax = calculateCartTotals({
    items: [{ sellingPrice: 2500, mrp: 3000, quantity: 1, taxClassId: null }],
    storeConfig,
    selectedAddress: { state: 'Maharashtra', postal_code: '400001' },
    verifiedTaxRatesByClass: taxRates,
  });
  assert.equal(missingTax.taxReady, false);
  assert.equal(missingTax.taxAmount, null);
});

test('validateIndianPhone and validateIndianPinCode validate Indian contact formats', () => {
  assert.equal(validateIndianPhone('9876543210'), null);
  assert.equal(validateIndianPhone('+91 98765-43210'), null);
  assert.ok(validateIndianPhone('1234567890'));
  assert.ok(validateIndianPhone('98765'));

  assert.equal(validateIndianPinCode('560001'), null);
  assert.ok(validateIndianPinCode('060001'));
  assert.ok(validateIndianPinCode('56001'));
});
