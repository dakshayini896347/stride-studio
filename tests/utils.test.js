import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDiscountPercent, formatINR, slugify } from '../src/utils/formatters.js';
import {
  validateGstRates,
  validateNewPassword,
  validatePricePair,
  validateSku,
  validateSlug,
} from '../src/utils/validators.js';

test('slugify generates lowercase hyphenated slugs', () => {
  assert.equal(slugify('STRIDE Runner Pro 2026!'), 'stride-runner-pro-2026');
  assert.equal(slugify('  Sports & Performance '), 'sports-performance');
});

test('computeDiscountPercent derives accurate discount without floating drift', () => {
  assert.equal(computeDiscountPercent(2000, 1500), 25);
  assert.equal(computeDiscountPercent(1000, 1000), 0);
  assert.equal(computeDiscountPercent(0, 0), 0);
});

test('formatINR formats Indian rupee amounts', () => {
  assert.match(formatINR(1999), /1,999\.00/);
  assert.equal(formatINR('bad'), '—');
});

test('validatePricePair prevents selling price above MRP or negative values', () => {
  assert.equal(validatePricePair(2999, 2499), null);
  assert.equal(validatePricePair(2999, 2999), null);
  assert.ok(validatePricePair(2000, 2500));
  assert.ok(validatePricePair(-10, 0));
});

test('validateSlug and validateSku enforce format rules', () => {
  assert.equal(validateSlug('mens-running-shoes'), null);
  assert.ok(validateSlug('Invalid Slug!'));
  assert.equal(validateSku('SS-RUN-BLK-9'), null);
  assert.ok(validateSku('ab'));
  assert.ok(validateSku('bad sku'));
});

test('validateGstRates checks CGST + SGST = GST and IGST = GST', () => {
  assert.equal(validateGstRates({ gstRate: 12, cgstRate: 6, sgstRate: 6, igstRate: 12 }), null);
  assert.ok(validateGstRates({ gstRate: 12, cgstRate: 5, sgstRate: 6, igstRate: 12 }));
  assert.ok(validateGstRates({ gstRate: 12, cgstRate: 6, sgstRate: 6, igstRate: 18 }));
});

test('validateNewPassword enforces minimum length and confirmation match', () => {
  assert.equal(validateNewPassword('StrideStudio#2026', 'StrideStudio#2026'), null);
  assert.ok(validateNewPassword('short', 'short'));
  assert.ok(validateNewPassword('ValidPass123', 'Mismatch123'));
});
