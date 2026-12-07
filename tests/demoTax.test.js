import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { calculateCartTotals } from '../src/features/storefront/utils/pricing.js';
import { inrToPaise } from '../src/lib/razorpay/paymentHelpers.js';
import {
  COLLEGE_DEMO_TAX_NOTICE,
  buildOrderSummaryDocumentHtml,
  isDemoTaxOrder,
} from '../src/utils/orderDocument.js';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');

async function renderCheckoutMarkup({ storeConfig, items, addresses, paymentMethod = 'razorpay' }) {
  const entry = path.join(PROJECT_ROOT, 'src/features/storefront/checkout/CheckoutPage.jsx');
  const harnessId = `demo_checkout_${Math.random().toString(36).slice(2)}`;

  const addressesHook = addresses || [
    {
      id: 'addr-1',
      recipient_name: 'Student Demo',
      phone: '9876543210',
      line1: 'Hostel Block B',
      city: 'Bengaluru',
      state: 'Karnataka',
      postal_code: '560001',
    },
  ];

  // Provide controlled useState sequence inside CheckoutPage for clean SSR inspection
  let stateCallIndex = 0;
  const presetStates = [
    false, // loading = false (skip spinner)
    addressesHook, // addresses
    addressesHook[0]?.id || '', // selectedAddressId
    [], // offers
    {}, // verifiedTaxRatesByClass (empty — no tax rates verified!)
    '', // couponInput
    null, // couponResult
    false, // validatingCoupon
    paymentMethod, // paymentMethod
    '', // customerNotes
    false, // placingOrder
    null, // pendingOrder
    'idle', // paymentUiState
    '', // paymentMessage
    'idem-demo-1', // idempotencyKey
  ];

  globalThis[harnessId] = {
    react: React,
    useStateFixed: (init) => {
      const idx = stateCallIndex++;
      if (idx < presetStates.length) {
        return [presetStates[idx], () => {}];
      }
      return [typeof init === 'function' ? init() : init, () => {}];
    },
    storeConfig,
    items,
  };

  const plugin = {
    name: 'mock-checkout-deps',
    setup(build) {
      build.onResolve(
        {
          filter:
            /^(react|react-router-dom|lucide-react|\.\.\/\.\.\/\.\.\/lib\/supabase\/client|\.\.\/\.\.\/auth\/AuthContext|\.\.\/cart\/CartContext|\.\.\/components\/StoreConfigContext|\.\.\/\.\.\/\.\.\/hooks\/useToast)$/,
        },
        (args) => ({ path: args.path, namespace: 'checkout-mock-ns' })
      );
      build.onLoad({ filter: /.*/, namespace: 'checkout-mock-ns' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `
              const H = globalThis[${JSON.stringify(harnessId)}];
              const R = H.react;
              export const useCallback = (fn) => fn;
              export const useEffect = () => {};
              export const useMemo = (fn) => fn();
              export const useState = H.useStateFixed;
              export default R;
            `,
            loader: 'js',
          };
        }
        if (args.path === 'react-router-dom') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              export function Link({ to, children, ...rest }) {
                return R.createElement('a', { href: to, ...rest }, children);
              }
              export const useLocation = () => ({ state: null });
              export const useNavigate = () => () => {};
            `,
            loader: 'js',
          };
        }
        if (args.path === 'lucide-react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              const Icon = () => R.createElement('svg', null);
              export const AlertTriangle = Icon;
              export const CheckCircle2 = Icon;
              export const CreditCard = Icon;
              export const Inbox = Icon;
              export const Loader2 = Icon;
              export const Lock = Icon;
              export const Plus = Icon;
              export const RefreshCw = Icon;
              export const Tag = Icon;
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('client')) {
          return { contents: 'export const supabase = null;', loader: 'js' };
        }
        if (args.path.endsWith('AuthContext')) {
          return {
            contents:
              "export const useAuth = () => ({ user: { id: 'u1' }, profile: { full_name: 'Demo Student', email: 'student@college.edu' } });",
            loader: 'js',
          };
        }
        if (args.path.endsWith('CartContext')) {
          return {
            contents: `
              const H = globalThis[${JSON.stringify(harnessId)}];
              export const useCart = () => ({ items: H.items, refreshCartFromDb: async () => {}, clearCart: () => {} });
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('StoreConfigContext')) {
          return {
            contents: `
              const H = globalThis[${JSON.stringify(harnessId)}];
              export const useStoreConfig = () => ({ config: H.storeConfig, reloadConfig: async () => {} });
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('useToast')) {
          return { contents: 'export const useToast = () => ({ showToast: () => {} });', loader: 'js' };
        }
        return null;
      });
    },
  };

  try {
    const out = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      jsx: 'transform',
      banner: { js: `const React = globalThis[${JSON.stringify(harnessId)}].react;` },
      plugins: [plugin],
    });
    const codeUrl = `data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`;
    const mod = await import(codeUrl);
    return renderToStaticMarkup(React.createElement(mod.CheckoutPage));
  } finally {
    delete globalThis[harnessId];
  }
}

test('calculateCartTotals applies 0% tax in College Demo Tax Mode without GSTIN or verified tax rates', () => {
  const demoConfig = {
    shipping_configured: true,
    tax_configured: false,
    demo_tax_mode: true,
    razorpay_enabled: true,
    cod_enabled: false,
    registered_state: null,
    shipping_rates: [
      {
        states: ['Karnataka'],
        pin_prefixes: [],
        flat_rate: 99,
        free_shipping_threshold: 5000,
        cod_supported: false,
        cod_fee: 49,
      },
    ],
  };

  const result = calculateCartTotals({
    items: [{ sellingPrice: 2499, mrp: 3499, quantity: 1, taxClassId: null }],
    couponDiscount: 200,
    storeConfig: demoConfig,
    selectedAddress: { state: 'Karnataka', postal_code: '560001' },
    verifiedTaxRatesByClass: {},
  });

  assert.equal(result.demoTaxMode, true);
  assert.equal(result.taxReady, true);
  assert.equal(result.taxAmount, 0);
  assert.equal(result.cgstAmount, 0);
  assert.equal(result.sgstAmount, 0);
  assert.equal(result.igstAmount, 0);
  assert.equal(result.shippingAmount, 99);
  assert.equal(result.estimatedTotal, 2398);
  assert.equal(inrToPaise(result.estimatedTotal), 239800);
});

test('disabling demo_tax_mode keeps strict verified GST requirement and existing CGST/SGST/IGST math intact', () => {
  const incompleteConfig = {
    shipping_configured: true,
    tax_configured: false,
    demo_tax_mode: false,
    shipping_rates: [{ states: [], pin_prefixes: [], flat_rate: 100 }],
  };
  const blocked = calculateCartTotals({
    items: [{ sellingPrice: 1999, mrp: 2499, quantity: 1, taxClassId: null }],
    storeConfig: incompleteConfig,
    selectedAddress: { state: 'Maharashtra', postal_code: '400001' },
  });
  assert.equal(blocked.demoTaxMode, false);
  assert.equal(blocked.taxReady, false);
  assert.equal(blocked.taxAmount, null);

  const gstConfig = {
    shipping_configured: true,
    tax_configured: true,
    demo_tax_mode: false,
    registered_state: 'Karnataka',
    shipping_rates: [{ states: [], pin_prefixes: [], flat_rate: 100, free_shipping_threshold: 5000 }],
  };
  const gstResult = calculateCartTotals({
    items: [{ sellingPrice: 2000, mrp: 2500, quantity: 1, taxClassId: 'gst-12' }],
    storeConfig: gstConfig,
    selectedAddress: { state: 'Karnataka', postal_code: '560001' },
    verifiedTaxRatesByClass: { 'gst-12': { cgst_rate: 6, sgst_rate: 6, igst_rate: 12 } },
  });
  assert.equal(gstResult.demoTaxMode, false);
  assert.equal(gstResult.taxReady, true);
  assert.equal(gstResult.cgstAmount, 120);
  assert.equal(gstResult.sgstAmount, 120);
  assert.equal(gstResult.taxAmount, 240);
  assert.equal(gstResult.estimatedTotal, 2340);
});

test('CheckoutPage renders College Demo banner, 0% tax, and Razorpay Test Mode while keeping COD disabled', async () => {
  const demoHtml = await renderCheckoutMarkup({
    storeConfig: {
      shipping_configured: true,
      tax_configured: false,
      demo_tax_mode: true,
      razorpay_enabled: true,
      cod_enabled: false,
      shipping_rates: [
        { states: ['Karnataka'], pin_prefixes: [], flat_rate: 99, cod_supported: false, cod_fee: 49 },
      ],
    },
    items: [
      {
        variantId: 'var-1',
        productName: 'Velocity Runner',
        size: 'UK 9',
        color: 'Black',
        sellingPrice: 2499,
        mrp: 2999,
        quantity: 1,
        taxClassId: null,
        unavailable: false,
      },
    ],
    paymentMethod: 'razorpay',
  });

  assert.match(demoHtml, new RegExp(COLLEGE_DEMO_TAX_NOTICE));
  assert.match(demoHtml, /0% — College Demo/);
  assert.match(demoHtml, /Place Order &amp; Pay \(Razorpay Test Mode\)/);
  assert.doesNotMatch(demoHtml, /Verified GST\/tax configuration is incomplete/);

  // Selecting COD when COD is disabled must still block checkout even in demo_tax_mode
  const codBlockedHtml = await renderCheckoutMarkup({
    storeConfig: {
      shipping_configured: true,
      tax_configured: false,
      demo_tax_mode: true,
      razorpay_enabled: true,
      cod_enabled: false,
      shipping_rates: [
        { states: ['Karnataka'], pin_prefixes: [], flat_rate: 99, cod_supported: false, cod_fee: 49 },
      ],
    },
    items: [
      {
        variantId: 'var-1',
        productName: 'Velocity Runner',
        size: 'UK 9',
        color: 'Black',
        sellingPrice: 2499,
        mrp: 2999,
        quantity: 1,
        taxClassId: null,
        unavailable: false,
      },
    ],
    paymentMethod: 'cod',
  });
  assert.match(codBlockedHtml, /Cash on Delivery \(COD\) is currently disabled/);

  // Disabling demo_tax_mode with tax_configured = false must re-gate checkout
  const taxGatedHtml = await renderCheckoutMarkup({
    storeConfig: {
      shipping_configured: true,
      tax_configured: false,
      demo_tax_mode: false,
      razorpay_enabled: true,
      cod_enabled: false,
      shipping_rates: [{ states: ['Karnataka'], pin_prefixes: [], flat_rate: 99 }],
    },
    items: [
      {
        variantId: 'var-1',
        productName: 'Velocity Runner',
        size: 'UK 9',
        color: 'Black',
        sellingPrice: 2499,
        mrp: 2999,
        quantity: 1,
        taxClassId: null,
        unavailable: false,
      },
    ],
    paymentMethod: 'razorpay',
  });
  assert.match(taxGatedHtml, /Verified GST\/tax configuration is incomplete/);
});

test('Order summary generator clearly stamps College Demo orders, escapes HTML, and fabricates no GSTIN', () => {
  const demoOrder = {
    order_number: 'SS-20261207-DEMO01',
    is_demo_tax: true,
    payment_method: 'razorpay',
    payment_status: 'captured',
    fulfillment_status: 'confirmed',
    subtotal_amount: 2499,
    discount_amount: 0,
    shipping_amount: 99,
    tax_amount: 0,
    total_amount: 2598,
    shipping_address_snapshot: {
      recipient_name: 'Student <Test>',
      phone: '9876543210',
      line1: '12 College Rd',
      city: 'Bengaluru',
      state: 'Karnataka',
      postal_code: '560001',
    },
  };
  assert.equal(isDemoTaxOrder(demoOrder), true);

  const html = buildOrderSummaryDocumentHtml({
    order: demoOrder,
    items: [
      {
        product_name_snapshot: 'Trail Blazer',
        brand_name_snapshot: 'Stride',
        variant_description_snapshot: 'Size UK 9 · Grey',
        sku_snapshot: 'STR-9',
        quantity: 1,
        unit_price_snapshot: 2499,
        gst_rate_snapshot: 0,
        line_total: 2499,
      },
    ],
  });

  assert.match(html, new RegExp(COLLEGE_DEMO_TAX_NOTICE));
  assert.match(html, /Tax \(0% — College Demo\)/);
  assert.match(html, /INR 0\.00/);
  assert.match(html, /INR 2598\.00/);
  assert.match(html, /Student &lt;Test&gt;/);
  assert.doesNotMatch(html, /29ABCDE/);
});

test('phase5b_college_demo_tax_mode_migration.sql enforces Admin-only defaults, preserves COD/Razorpay gates, and keeps real GST intact', () => {
  const sql = fs.readFileSync(
    path.join(PROJECT_ROOT, 'phase5b_college_demo_tax_mode_migration.sql'),
    'utf8'
  );

  assert.match(sql, /ADD COLUMN IF NOT EXISTS demo_tax_mode boolean NOT NULL DEFAULT false/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS is_demo_tax boolean NOT NULL DEFAULT false/);
  assert.match(sql, /'demo_tax_mode', ss\.demo_tax_mode/);
  assert.match(sql, /IF NOT v_is_demo_tax AND NOT v_settings\.tax_configured THEN/);
  assert.match(sql, /IF p_payment_method = 'razorpay'::public\.payment_method_type AND NOT v_settings\.razorpay_enabled THEN/);
  assert.match(sql, /IF p_payment_method = 'cod'::public\.payment_method_type AND NOT v_settings\.cod_enabled THEN/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.create_customer_order[\s\S]*?FROM PUBLIC, anon;/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.create_customer_order[\s\S]*?TO authenticated, service_role;/);
});
