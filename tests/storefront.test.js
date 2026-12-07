import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  calculateCartTotals,
  getEffectiveVariantPrices,
  validateIndianPhone,
  validateIndianPinCode,
} from '../src/features/storefront/utils/pricing.js';
import {
  FOOTWEAR_TAXONOMY,
  buildCategoryBrowseUrl,
  getMainCategoriesForAudience,
  getSubcategoriesForSelection,
  resolveCategoryFilter,
} from '../src/features/storefront/catalog/footwearTaxonomy.js';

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

async function renderHeroShowcaseHtml(props) {
  const projectRoot = path.resolve(import.meta.dirname, '..');
  const entryPath = path.join(projectRoot, 'src/features/storefront/home/HeroFootwearShowcase.jsx');
  const harnessId = `hero_harness_${Math.random().toString(36).slice(2)}`;
  globalThis[harnessId] = { react: React };

  const plugin = {
    name: 'mock-hero-deps',
    setup(build) {
      build.onResolve({ filter: /^(react|react-router-dom|lucide-react)$/ }, (args) => ({
        path: args.path,
        namespace: 'hero-mock-ns',
      }));
      build.onLoad({ filter: /.*/, namespace: 'hero-mock-ns' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              export const useCallback = R.useCallback;
              export const useEffect = R.useEffect;
              export const useRef = R.useRef;
              export const useState = R.useState;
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
            `,
            loader: 'js',
          };
        }
        if (args.path === 'lucide-react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              const Icon = () => R.createElement('svg', null);
              export const ArrowDown = Icon;
              export const ArrowRight = Icon;
              export const ChevronLeft = Icon;
              export const ChevronRight = Icon;
              export const Pause = Icon;
              export const Play = Icon;
            `,
            loader: 'js',
          };
        }
        return null;
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'transform',
    banner: {
      js: `const React = globalThis[${JSON.stringify(harnessId)}].react;`,
    },
    plugins: [plugin],
  });

  const codeUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`;
  const mod = await import(codeUrl);
  const html = renderToStaticMarkup(React.createElement(mod.HeroFootwearShowcase, props));
  delete globalThis[harnessId];
  return html;
}

test('HeroFootwearShowcase renders cinematic campaign scenes, promotional badge, and Admin banner override', async () => {
  const defaultHtml = await renderHeroShowcaseHtml({});
  assert.match(defaultHtml, /Promotional Campaign Visual/);
  assert.match(defaultHtml, /Engineered For Every Stride/);
  assert.match(defaultHtml, /href="\/shop"/);
  assert.match(defaultHtml, /Running/);
  assert.match(defaultHtml, /Heels/);
  assert.match(defaultHtml, /Formal/);
  assert.match(defaultHtml, /Sneakers/);
  assert.match(defaultHtml, /Boots/);
  assert.match(defaultHtml, /Sandals/);
  assert.match(defaultHtml, /hero-campaign-runner\.jpg/);

  const bannerHtml = await renderHeroShowcaseHtml({
    heroBanner: {
      title: 'Monsoon Drop 2026',
      subtitle: 'Limited weatherproof performance arrivals',
      cta_label: 'Explore Drop',
      cta_url: '/shop?collection=running',
    },
  });
  assert.match(bannerHtml, /Featured Campaign/);
  assert.match(bannerHtml, /Monsoon Drop 2026/);
  assert.match(bannerHtml, /Explore Drop/);
  assert.match(bannerHtml, /href="\/shop\?collection=running"/);
});

const SAMPLE_CATEGORIES = [
  { id: 'aud-men', parent_id: null, slug: 'men', name: 'Men', kind: 'audience' },
  { id: 'aud-women', parent_id: null, slug: 'women', name: 'Women', kind: 'audience' },
  { id: 'aud-kids', parent_id: null, slug: 'kids', name: 'Kids', kind: 'audience' },
  { id: 'cat-w-heels', parent_id: 'aud-women', slug: 'women-heels', name: 'Heels', kind: 'footwear_type' },
  { id: 'sub-w-stilettos', parent_id: 'cat-w-heels', slug: 'women-heels-stilettos', name: 'Stilettos', kind: 'footwear_type' },
  { id: 'cat-w-sandals', parent_id: 'aud-women', slug: 'women-sandals', name: 'Sandals', kind: 'footwear_type' },
  { id: 'cat-w-boots', parent_id: 'aud-women', slug: 'women-boots', name: 'Boots', kind: 'footwear_type' },
  { id: 'cat-m-formal', parent_id: 'aud-men', slug: 'men-formal-shoes', name: 'Formal Shoes', kind: 'footwear_type' },
  { id: 'sub-m-oxford', parent_id: 'cat-m-formal', slug: 'men-formal-shoes-oxford', name: 'Oxford', kind: 'footwear_type' },
  { id: 'cat-m-boots', parent_id: 'aud-men', slug: 'men-boots', name: 'Boots', kind: 'footwear_type' },
  { id: 'cat-m-loafers', parent_id: 'aud-men', slug: 'men-loafers', name: 'Loafers', kind: 'footwear_type' },
  { id: 'cat-m-casual', parent_id: 'aud-men', slug: 'men-casual-shoes', name: 'Casual Shoes', kind: 'footwear_type' },
  { id: 'cat-k-school', parent_id: 'aud-kids', slug: 'kids-school-shoes', name: 'School Shoes', kind: 'footwear_type' },
  { id: 'cat-k-sneakers', parent_id: 'aud-kids', slug: 'kids-sneakers', name: 'Sneakers', kind: 'footwear_type' },
  { id: 'cat-k-sandals', parent_id: 'aud-kids', slug: 'kids-sandals', name: 'Sandals', kind: 'footwear_type' },
];

test('FOOTWEAR_TAXONOMY defines complete non-duplicate Men, Women, and Kids category hierarchies', () => {
  assert.equal(FOOTWEAR_TAXONOMY.women.length, 7);
  assert.equal(FOOTWEAR_TAXONOMY.men.length, 7);
  assert.equal(FOOTWEAR_TAXONOMY.kids.length, 8);

  const womenSubs = FOOTWEAR_TAXONOMY.women.reduce((acc, c) => acc + c.subcategories.length, 0);
  const menSubs = FOOTWEAR_TAXONOMY.men.reduce((acc, c) => acc + c.subcategories.length, 0);
  const kidsSubs = FOOTWEAR_TAXONOMY.kids.reduce((acc, c) => acc + c.subcategories.length, 0);
  assert.equal(womenSubs, 32);
  assert.equal(menSubs, 35);
  assert.equal(kidsSubs, 31);

  const allSlugs = new Set();
  for (const aud of ['women', 'men', 'kids']) {
    for (const main of FOOTWEAR_TAXONOMY[aud]) {
      assert.ok(!allSlugs.has(main.slug), `Duplicate main slug: ${main.slug}`);
      allSlugs.add(main.slug);
      for (const sub of main.subcategories) {
        assert.ok(!allSlugs.has(sub.slug), `Duplicate sub slug: ${sub.slug}`);
        allSlugs.add(sub.slug);
      }
    }
  }
});

test('resolveCategoryFilter scopes Women Heels, Stilettos, Boots, Sandals, Men Formal Oxford, and Kids School Shoes accurately', () => {
  // Women -> Heels includes heels + descendant Stilettos
  const womenHeels = resolveCategoryFilter({
    audience: 'women',
    typeSlug: 'women-heels',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(womenHeels.effectiveAudience, 'women');
  assert.equal(womenHeels.unmatchedFilter, false);
  assert.deepEqual(womenHeels.audienceCategoryIds, ['aud-women']);
  assert.deepEqual(womenHeels.categoryMatchIds.sort(), ['cat-w-heels', 'sub-w-stilettos']);

  // Women -> Heels -> Stilettos must ONLY match Stilettos (never include parent Heels)
  const stilettosOnly = resolveCategoryFilter({
    audience: 'women',
    typeSlug: 'women-heels',
    subSlug: 'women-heels-stilettos',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(stilettosOnly.unmatchedFilter, false);
  assert.deepEqual(stilettosOnly.categoryMatchIds, ['sub-w-stilettos']);
  assert.equal(stilettosOnly.mainLabel, 'Heels');
  assert.equal(stilettosOnly.subLabel, 'Stilettos');

  // Men -> Formal Shoes -> Oxford resolves both full and short alias
  const menOxford = resolveCategoryFilter({
    audience: 'men',
    typeSlug: 'formal-shoes',
    subSlug: 'oxford',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(menOxford.unmatchedFilter, false);
  assert.equal(menOxford.resolvedMainSlug, 'men-formal-shoes');
  assert.equal(menOxford.resolvedSubSlug, 'men-formal-shoes-oxford');
  assert.deepEqual(menOxford.categoryMatchIds, ['sub-m-oxford']);

  // Unprefixed shared slugs (e.g. from Hero CTA) still match exact categories instead of ignoring filter
  const allBoots = resolveCategoryFilter({
    audience: 'all',
    typeSlug: 'boots',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(allBoots.unmatchedFilter, false);
  assert.deepEqual(allBoots.categoryMatchIds.sort(), ['cat-m-boots', 'cat-w-boots']);

  const allSandals = resolveCategoryFilter({
    audience: 'all',
    typeSlug: 'sandals',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(allSandals.unmatchedFilter, false);
  assert.deepEqual(allSandals.categoryMatchIds.sort(), ['cat-k-sandals', 'cat-w-sandals']);

  // Kids -> School Shoes
  const kidsSchool = resolveCategoryFilter({
    audience: 'kids',
    typeSlug: 'school-shoes',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(kidsSchool.unmatchedFilter, false);
  assert.deepEqual(kidsSchool.categoryMatchIds, ['cat-k-school']);
});

test('resolveCategoryFilter never falls back to parent audience products when a subcategory does not exist in DB', () => {
  // Light-up sneakers are not in SAMPLE_CATEGORIES: must signal unmatchedFilter=true and [] match IDs
  const kidsLightUp = resolveCategoryFilter({
    audience: 'kids',
    typeSlug: 'kids-sneakers',
    subSlug: 'kids-sneakers-light-up',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(kidsLightUp.effectiveAudience, 'kids');
  assert.equal(kidsLightUp.unmatchedFilter, true);
  assert.deepEqual(kidsLightUp.categoryMatchIds, []);
  assert.equal(kidsLightUp.mainLabel, 'Sneakers');
  assert.equal(kidsLightUp.subLabel, 'Light-up');

  // Unseeded Kids Boots must return unmatchedFilter=true (not all kids products)
  const kidsBoots = resolveCategoryFilter({
    audience: 'kids',
    typeSlug: 'kids-boots',
    categories: SAMPLE_CATEGORIES,
  });
  assert.equal(kidsBoots.unmatchedFilter, true);
  assert.deepEqual(kidsBoots.categoryMatchIds, []);
});

test('buildCategoryBrowseUrl and taxonomy lookup helpers produce deterministic audience/category URLs', () => {
  assert.equal(buildCategoryBrowseUrl({}), '/shop');
  assert.equal(buildCategoryBrowseUrl({ audience: 'women' }), '/women');
  assert.equal(
    buildCategoryBrowseUrl({ audience: 'women', type: 'women-heels' }),
    '/women?type=women-heels'
  );
  assert.equal(
    buildCategoryBrowseUrl({
      audience: 'women',
      type: 'women-heels',
      sub: 'women-heels-stilettos',
    }),
    '/women?type=women-heels&sub=women-heels-stilettos'
  );
  assert.equal(
    buildCategoryBrowseUrl({ audience: 'all', type: 'boots' }),
    '/shop?type=boots'
  );

  assert.equal(getMainCategoriesForAudience('women').length, 7);
  assert.equal(getMainCategoriesForAudience('all').length, 22);
  assert.equal(getSubcategoriesForSelection('women', 'women-heels').length, 5);
  assert.equal(getSubcategoriesForSelection('men', 'formal-shoes').length, 5);
});

test('StorefrontHeader renders clickable /logo.webp brand logo and visible Home navigation on desktop and mobile', async () => {
  const projectRoot = path.resolve(import.meta.dirname, '..');
  const entryPath = path.join(projectRoot, 'src/features/storefront/components/StorefrontHeader.jsx');
  const harnessId = `hdr_harness_${Math.random().toString(36).slice(2)}`;
  globalThis[harnessId] = { react: React };

  const plugin = {
    name: 'mock-header-deps',
    setup(build) {
      build.onResolve(
        {
          filter: /^(react|react-router-dom|lucide-react|.*\/supabase\/client|.*\/supabase\/storage|.*\/AuthContext|.*\/CartContext|.*\/WishlistContext|.*\/StoreConfigContext)$/,
        },
        (args) => ({
          path: args.path,
          namespace: 'hdr-mock-ns',
        })
      );
      build.onLoad({ filter: /.*/, namespace: 'hdr-mock-ns' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              export const useEffect = R.useEffect;
              export const useRef = R.useRef;
              export const useState = R.useState;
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
              export function NavLink({ to, children, className, ...rest }) {
                const cls = typeof className === 'function' ? className({ isActive: to === '/' }) : className;
                return R.createElement('a', { href: to, className: cls, ...rest }, children);
              }
              export function useLocation() { return { pathname: '/women', search: '' }; }
              export function useNavigate() { return () => {}; }
            `,
            loader: 'js',
          };
        }
        if (args.path === 'lucide-react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              const Icon = () => R.createElement('svg', null);
              export const ChevronDown = Icon;
              export const Heart = Icon;
              export const Home = Icon;
              export const Menu = Icon;
              export const Search = Icon;
              export const ShoppingBag = Icon;
              export const ShieldCheck = Icon;
              export const User = Icon;
              export const X = Icon;
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('/client')) {
          return { contents: 'export const supabase = null;', loader: 'js' };
        }
        if (args.path.endsWith('/storage')) {
          return { contents: 'export function getCatalogMediaUrl(p) { return p || ""; }', loader: 'js' };
        }
        if (args.path.endsWith('/AuthContext')) {
          return {
            contents: 'export function useAuth() { return { isAuthenticated: false, isAdmin: false, profile: null }; }',
            loader: 'js',
          };
        }
        if (args.path.endsWith('/CartContext')) {
          return {
            contents: 'export function useCart() { return { totalCount: 0, setDrawerOpen: () => {} }; }',
            loader: 'js',
          };
        }
        if (args.path.endsWith('/WishlistContext')) {
          return {
            contents: 'export function useWishlist() { return { wishlistCount: 0 }; }',
            loader: 'js',
          };
        }
        if (args.path.endsWith('/StoreConfigContext')) {
          return {
            contents: 'export function useStoreConfig() { return { config: { announcement_text: "" } }; }',
            loader: 'js',
          };
        }
        return null;
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'transform',
    banner: {
      js: `const React = globalThis[${JSON.stringify(harnessId)}].react;`,
    },
    plugins: [plugin],
  });

  const codeUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`;
  const mod = await import(codeUrl);
  const html = renderToStaticMarkup(React.createElement(mod.StorefrontHeader));
  delete globalThis[harnessId];

  assert.match(html, /aria-label="STRIDE STUDIO Home"/);
  assert.match(html, /src="\/logo\.webp"/);
  assert.match(html, /alt="STRIDE STUDIO"/);
  assert.match(html, /<a[^>]*href="\/"[^>]*>.*?Home.*?<\/a>/s);
  assert.match(html, /href="\/women"/);
  assert.match(html, /href="\/men"/);
  assert.match(html, /href="\/kids"/);
});

test('CatalogPage converges without infinite availability loops, renders accurate breadcrumbs, and supports Back/Forward history navigation', async () => {
  const projectRoot = path.resolve(import.meta.dirname, '..');
  const entryPath = path.join(projectRoot, 'src/features/storefront/catalog/CatalogPage.jsx');
  const harnessId = `cat_harness_${Math.random().toString(36).slice(2)}`;

  const sampleProducts = [
    {
      id: 'prod-1',
      name: 'Nocturne Block Heel',
      slug: 'nocturne-block-heel',
      mrp: 4999,
      selling_price: 3999,
      is_featured: true,
      created_at: '2026-01-02T00:00:00Z',
      brands: { id: 'b-1', name: 'Stride', slug: 'stride' },
      product_categories: [{ category_id: 'aud-women' }, { category_id: 'cat-w-heels' }],
      product_variants: [{ id: 'var-1', size: '6', color: 'Black', is_active: true }],
      product_images: [],
    },
    {
      id: 'prod-2',
      name: 'Crimson Stiletto Pump',
      slug: 'crimson-stiletto-pump',
      mrp: 5999,
      selling_price: 4599,
      is_featured: false,
      created_at: '2026-01-03T00:00:00Z',
      brands: { id: 'b-1', name: 'Stride', slug: 'stride' },
      product_categories: [
        { category_id: 'aud-women' },
        { category_id: 'cat-w-heels' },
        { category_id: 'sub-w-stilettos' },
      ],
      product_variants: [{ id: 'var-2', size: '5', color: 'Red', is_active: true }],
      product_images: [],
    },
  ];

  // Deterministic React hook + router history simulator
  const hookStates = [];
  const hookRefs = [];
  const memoStates = [];
  const prevEffects = [];
  let hookIdx = 0;
  let refIdx = 0;
  let memoIdx = 0;
  let effectIdx = 0;
  let pendingEffects = [];
  let dirty = false;
  let renderCount = 0;

  const calls = {
    taxonomy: 0,
    catalog: 0,
    availability: 0,
    historyMutations: [],
  };

  const historyStack = [{ pathname: '/', search: '' }];
  let historyPos = 0;

  function pushUrl(urlStr, replace = false) {
    const parsed = new URL(urlStr, 'http://localhost');
    const entry = { pathname: parsed.pathname, search: parsed.search };
    calls.historyMutations.push({ entry, replace });
    if (replace) {
      historyStack[historyPos] = entry;
    } else {
      historyStack.splice(historyPos + 1);
      historyStack.push(entry);
      historyPos = historyStack.length - 1;
    }
    dirty = true;
  }

  const hookReact = {
    createElement: React.createElement,
    Fragment: React.Fragment,
    useState(initial) {
      const idx = hookIdx++;
      if (!(idx in hookStates)) {
        hookStates[idx] = typeof initial === 'function' ? initial() : initial;
      }
      const setState = (updater) => {
        const nextVal = typeof updater === 'function' ? updater(hookStates[idx]) : updater;
        if (!Object.is(hookStates[idx], nextVal)) {
          hookStates[idx] = nextVal;
          dirty = true;
        }
      };
      return [hookStates[idx], setState];
    },
    useRef(initial) {
      const idx = refIdx++;
      if (!(idx in hookRefs)) hookRefs[idx] = { current: initial };
      return hookRefs[idx];
    },
    useMemo(fn, deps) {
      const idx = memoIdx++;
      const prev = memoStates[idx];
      if (prev && deps && prev.deps.length === deps.length && deps.every((d, i) => Object.is(d, prev.deps[i]))) {
        return prev.value;
      }
      const value = fn();
      memoStates[idx] = { deps: deps || [], value };
      return value;
    },
    useCallback(fn, deps) {
      return hookReact.useMemo(() => fn, deps);
    },
    useEffect(fn, deps) {
      const idx = effectIdx++;
      const prev = prevEffects[idx];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        prev.deps.length !== deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        pendingEffects.push({ idx, fn, deps });
      }
    },
  };

  function collectTextAndLinks(node, out = { text: [], links: [], activeLeaf: null }) {
    if (!node || typeof node === 'boolean') return out;
    if (typeof node === 'string' || typeof node === 'number') {
      out.text.push(String(node));
      return out;
    }
    if (Array.isArray(node)) {
      node.forEach((n) => collectTextAndLinks(n, out));
      return out;
    }
    if (node.props) {
      if (node.type === 'a' || (typeof node.type === 'function' && node.type.name === 'Link')) {
        const label = [];
        collectTextAndLinks(node.props.children, { text: label, links: [], activeLeaf: null });
        if (node.props.to || node.props.href) {
          out.links.push({ to: node.props.to || node.props.href, label: label.join('').trim() });
        }
      }
      if (node.props['aria-current'] === 'page') {
        const leafLabel = [];
        collectTextAndLinks(node.props.children, { text: leafLabel, links: [], activeLeaf: null });
        out.activeLeaf = leafLabel.join('').trim();
      }
      collectTextAndLinks(node.props.children, out);
    }
    return out;
  }

  function findBreadcrumbNav(node) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const child of node) {
        const hit = findBreadcrumbNav(child);
        if (hit) return hit;
      }
      return null;
    }
    if (node.props?.['aria-label'] === 'Category breadcrumb') return node;
    return findBreadcrumbNav(node.props?.children);
  }

  globalThis[harnessId] = {
    react: hookReact,
    getLocation: () => historyStack[historyPos],
    navigate: (to, opts = {}) => pushUrl(String(to), Boolean(opts.replace)),
    setSearchParams: (nextInit, opts = {}) => {
      const sp = nextInit instanceof URLSearchParams ? nextInit : new URLSearchParams(nextInit);
      const qs = sp.toString();
      const loc = historyStack[historyPos];
      pushUrl(qs ? `${loc.pathname}?${qs}` : loc.pathname, Boolean(opts.replace));
    },
    catalogApi: {
      async getStoreTaxonomy() {
        calls.taxonomy += 1;
        return { brands: [], categories: SAMPLE_CATEGORIES, collections: [] };
      },
      getCatalogQueryCacheKey(args) {
        return JSON.stringify(args);
      },
      getCachedCatalogResult() {
        return null;
      },
      async fetchScopedCatalogProducts({ subSlug }) {
        calls.catalog += 1;
        const products =
          subSlug && subSlug !== 'all'
            ? sampleProducts.filter((p) =>
                p.product_categories.some((c) => c.category_id === 'sub-w-stilettos')
              )
            : sampleProducts;
        return { products, resolved: {} };
      },
      async fetchVariantAvailability(ids) {
        calls.availability += 1;
        const map = {};
        for (const id of ids) {
          map[id] = { variant_id: id, in_stock: true, max_orderable_qty: 5, stock_status: 'in_stock' };
        }
        return map;
      },
    },
  };

  const plugin = {
    name: 'mock-catalog-deps',
    setup(build) {
      build.onResolve(
        {
          filter: /^(react|react-router-dom|lucide-react|.*\/catalogApi|.*\/errors|.*\/useDebounce|.*\/Pagination|.*\/States|.*\/ProductCard|.*\/ProductCardSkeleton|.*\/QuickViewModal)$/,
        },
        (args) => ({
          path: args.path,
          namespace: 'cat-mock-ns',
        })
      );
      build.onLoad({ filter: /.*/, namespace: 'cat-mock-ns' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              export const useState = R.useState;
              export const useRef = R.useRef;
              export const useMemo = R.useMemo;
              export const useCallback = R.useCallback;
              export const useEffect = R.useEffect;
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
              export function useParams() { return {}; }
              export function useLocation() { return globalThis[${JSON.stringify(harnessId)}].getLocation(); }
              export function useNavigate() { return globalThis[${JSON.stringify(harnessId)}].navigate; }
              export function useSearchParams() {
                const loc = globalThis[${JSON.stringify(harnessId)}].getLocation();
                return [new URLSearchParams(loc.search), globalThis[${JSON.stringify(harnessId)}].setSearchParams];
              }
            `,
            loader: 'js',
          };
        }
        if (args.path === 'lucide-react') {
          return {
            contents: `
              const R = globalThis[${JSON.stringify(harnessId)}].react;
              const Icon = () => R.createElement('svg', null);
              export const ChevronRight = Icon;
              export const Filter = Icon;
              export const Search = Icon;
              export const X = Icon;
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('/catalogApi')) {
          return {
            contents: `
              const api = globalThis[${JSON.stringify(harnessId)}].catalogApi;
              export const fetchScopedCatalogProducts = api.fetchScopedCatalogProducts;
              export const fetchVariantAvailability = api.fetchVariantAvailability;
              export const getCachedCatalogResult = api.getCachedCatalogResult;
              export const getCatalogQueryCacheKey = api.getCatalogQueryCacheKey;
              export const getStoreTaxonomy = api.getStoreTaxonomy;
            `,
            loader: 'js',
          };
        }
        if (args.path.endsWith('/errors')) {
          return { contents: 'export function normalizeSupabaseError(_e, m) { return m; }', loader: 'js' };
        }
        if (args.path.endsWith('/useDebounce')) {
          return { contents: 'export function useDebounce(v) { return v; }', loader: 'js' };
        }
        return {
          contents: `
            const R = globalThis[${JSON.stringify(harnessId)}].react;
            export function Pagination() { return null; }
            export function EmptyState({ title }) { return R.createElement('div', null, title); }
            export function ErrorState({ message }) { return R.createElement('div', null, message); }
            export function ProductCard({ product }) { return R.createElement('article', null, product.name); }
            export function ProductCardSkeleton() { return R.createElement('div', null, 'skeleton'); }
            export function QuickViewModal() { return null; }
          `,
          loader: 'js',
        };
      });
    },
  };

  const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'transform',
    banner: {
      js: `const React = globalThis[${JSON.stringify(harnessId)}].react;`,
    },
    plugins: [plugin],
  });

  const codeUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`;
  const mod = await import(codeUrl);

  async function renderAndDrain(props = { fixedAudience: 'women' }) {
    let vdom = null;
    dirty = true;
    let guard = 0;
    while (dirty) {
      guard += 1;
      assert.ok(guard <= 15, `Detected excessive re-render loop (${guard} passes)`);
      dirty = false;
      hookIdx = 0;
      refIdx = 0;
      memoIdx = 0;
      effectIdx = 0;
      pendingEffects = [];
      renderCount += 1;
      vdom = mod.CatalogPage(props);

      for (const eff of pendingEffects) {
        if (prevEffects[eff.idx]?.cleanup) prevEffects[eff.idx].cleanup();
        const cleanup = eff.fn();
        prevEffects[eff.idx] = { deps: eff.deps, cleanup: typeof cleanup === 'function' ? cleanup : null };
      }
      await Promise.resolve();
      await Promise.resolve();
    }
    return vdom;
  }

  // Step 1: Home -> Women
  pushUrl('/women');
  renderCount = 0;
  let tree = await renderAndDrain();
  assert.ok(renderCount <= 6, `Women render count should stay bounded, got ${renderCount}`);
  assert.equal(calls.availability, 1, 'Variant availability must be fetched at most once');
  let bc = collectTextAndLinks(findBreadcrumbNav(tree));
  assert.deepEqual(bc.links, [{ to: '/', label: 'Home' }]);
  assert.equal(bc.activeLeaf, 'Women');

  // Step 2: Women -> Heels
  pushUrl('/women?type=women-heels');
  renderCount = 0;
  tree = await renderAndDrain();
  assert.ok(renderCount <= 6, `Heels render count should stay bounded, got ${renderCount}`);
  assert.equal(calls.availability, 1, 'Already cached variant IDs must not re-fetch availability');
  bc = collectTextAndLinks(findBreadcrumbNav(tree));
  assert.deepEqual(bc.links, [
    { to: '/', label: 'Home' },
    { to: '/women', label: 'Women' },
  ]);
  assert.equal(bc.activeLeaf, 'Heels');

  // Step 3: Heels -> Stilettos
  pushUrl('/women?type=women-heels&sub=women-heels-stilettos');
  tree = await renderAndDrain();
  bc = collectTextAndLinks(findBreadcrumbNav(tree));
  assert.deepEqual(bc.links, [
    { to: '/', label: 'Home' },
    { to: '/women', label: 'Women' },
    { to: '/women?type=women-heels', label: 'Heels' },
  ]);
  assert.equal(bc.activeLeaf, 'Stilettos');

  // Step 4: Verify Back/Forward stack order: / -> /women -> Heels -> Stilettos
  assert.deepEqual(
    historyStack.map((e) => `${e.pathname}${e.search}`),
    [
      '/',
      '/women',
      '/women?type=women-heels',
      '/women?type=women-heels&sub=women-heels-stilettos',
    ]
  );

  // Simulate Browser Back -> Heels
  historyPos -= 1;
  tree = await renderAndDrain();
  bc = collectTextAndLinks(findBreadcrumbNav(tree));
  assert.equal(bc.activeLeaf, 'Heels');

  // Simulate Browser Back -> Women
  historyPos -= 1;
  tree = await renderAndDrain();
  bc = collectTextAndLinks(findBreadcrumbNav(tree));
  assert.equal(bc.activeLeaf, 'Women');

  // Simulate Browser Forward -> Heels -> Stilettos
  historyPos += 1;
  tree = await renderAndDrain();
  assert.equal(collectTextAndLinks(findBreadcrumbNav(tree)).activeLeaf, 'Heels');
  historyPos += 1;
  tree = await renderAndDrain();
  assert.equal(collectTextAndLinks(findBreadcrumbNav(tree)).activeLeaf, 'Stilettos');

  delete globalThis[harnessId];
});
