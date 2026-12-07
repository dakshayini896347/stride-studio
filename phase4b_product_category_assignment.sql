-- ============================================================================
-- STRIDE STUDIO — Phase 4B Additive Product-to-Category Reassignment Migration
-- ============================================================================
-- PURPOSE:
--   1. Assign the 20 seeded products to their exact Phase 4 main categories and
--      Level-3 subcategories in `public.product_categories`.
--   2. Reclassify the 2 misassigned main categories (`Campus OG-05`, `PUMA Rebound`)
--      and 4 legacy/0-subcategory links (`men-loafers`, `women-casual-shoes`,
--      `women-sports-shoes`, `kids-casual-shoes`).
--   3. Keep audience roots (`men`, `women`, `kids`) and valid unprefixed
--      `running-shoes` links intact.
--   4. Keep the manually added `Adidas Grand Court 2.0 Shoes`
--      (`adidas-grand-court-2-0-id4468`) 100% untouched.
--
-- SAFETY:
--   - Modifies ONLY `public.product_categories`.
--   - Does NOT touch `products`, IDs, names, descriptions, brands, prices,
--     images, variants, inventory, stock, orders, profiles, or staff records.
--   - Atomic (`BEGIN; ... COMMIT;`), validates all slugs before writing, and
--     uses `ON CONFLICT (product_id, category_id) DO NOTHING` so it is
--     safe to rerun.
--   - Do NOT execute without explicit project-owner approval in Supabase SQL Editor.
-- ============================================================================

-- ============================================================================
-- OPTIONAL PRE-EXECUTION INSPECTION QUERIES (Read-Only)
-- ============================================================================
-- 1. Preview current assignments for all 21 active products:
-- SELECT p.slug AS product_slug,
--        p.name AS product_name,
--        COALESCE(string_agg(c.slug, ', ' ORDER BY c.kind, c.slug), '(none)') AS current_categories
-- FROM public.products p
-- LEFT JOIN public.product_categories pc ON pc.product_id = p.id
-- LEFT JOIN public.categories c ON c.id = pc.category_id
-- GROUP BY p.id, p.slug, p.name
-- ORDER BY p.name;

BEGIN;

-- 1. Pre-execution validation: abort cleanly if any target product or category slug is missing
DO $$
DECLARE
  v_missing_products text[];
  v_missing_categories text[];
BEGIN
  SELECT array_agg(req.slug ORDER BY req.slug)
  INTO v_missing_products
  FROM (
    VALUES
      ('nike-air-max-sc-cw4555-002'),
      ('campus-og-05-olive-sneakers'),
      ('puma-rebound-sneakers-392326-01'),
      ('bata-black-leather-derby-8546527'),
      ('hush-puppies-bata-dark-brown-loafers-8554924'),
      ('woodland-camel-ankle-boots-fgc0v70r7981z'),
      ('skechers-go-walk-arch-fit-sliders-229392'),
      ('adidas-duramo-sl-m-ie9694'),
      ('bata-red-label-gold-heels-6698512'),
      ('bata-comfit-beige-ballerinas-5518154'),
      ('woodland-cognac-women-sandals-flc0220au242a'),
      ('puma-mayze-leather-women-381983-02'),
      ('skechers-go-walk-joy-ecstatic-124094'),
      ('reebok-women-flexagon-energy-tr-4'),
      ('nike-revolution-7-women-fb2208-101'),
      ('campus-cs-26101v-black-kids-school-shoes'),
      ('adidas-tensaur-sport-2-0-cf-kids-jl3194'),
      ('campus-sage-k-blue-kids-walking-shoes'),
      ('reebok-wave-glider-iii-kids-navy-sandals'),
      ('nike-star-runner-4-nn-kids-dx7615-001')
  ) AS req(slug)
  LEFT JOIN public.products p ON p.slug = req.slug
  WHERE p.id IS NULL;

  IF v_missing_products IS NOT NULL THEN
    RAISE EXCEPTION 'Pre-check failed — missing products: %', array_to_string(v_missing_products, ', ');
  END IF;

  SELECT array_agg(req.slug ORDER BY req.slug)
  INTO v_missing_categories
  FROM (
    VALUES
      -- Target main categories & subcategories
      ('men-sneakers'),
      ('men-sneakers-casual'),
      ('men-sneakers-high-top'),
      ('men-formal-shoes'),
      ('men-formal-shoes-derby'),
      ('men-formal-shoes-formal-loafers'),
      ('men-boots-ankle'),
      ('men-slippers-comfort-slides'),
      ('men-sports-shoes'),
      ('men-sports-shoes-running'),
      ('women-heels-block-heels'),
      ('women-flats-ballerinas'),
      ('women-sandals-strappy-sandals'),
      ('women-sneakers'),
      ('women-sneakers-platform-sneakers'),
      ('women-sneakers-casual-sneakers'),
      ('women-sneakers-sports-sneakers'),
      ('kids-school-shoes-black-school-shoes'),
      ('kids-school-shoes-velcro'),
      ('kids-sneakers-casual'),
      ('kids-sports-shoes'),
      ('kids-sports-shoes-running'),
      ('kids-sports-shoes-walking'),
      ('kids-sandals-velcro'),
      -- Old categories targeted for cleanup
      ('men-casual-shoes'),
      ('men-loafers'),
      ('women-casual-shoes'),
      ('women-sports-shoes'),
      ('kids-casual-shoes')
  ) AS req(slug)
  LEFT JOIN public.categories c ON c.slug = req.slug AND c.is_active = true
  WHERE c.id IS NULL;

  IF v_missing_categories IS NOT NULL THEN
    RAISE EXCEPTION 'Pre-check failed — missing or inactive categories: %', array_to_string(v_missing_categories, ', ');
  END IF;
END $$;

-- 2. Add exact main category and Level-3 subcategory links (29 additive links)
-- Note: `adidas-grand-court-2-0-id4468` (Adidas Grand Court 2.0 Shoes) is intentionally omitted.
WITH desired_links(product_slug, category_slug) AS (
  VALUES
    -- Men
    ('nike-air-max-sc-cw4555-002', 'men-sneakers-casual'),
    ('campus-og-05-olive-sneakers', 'men-sneakers'),
    ('campus-og-05-olive-sneakers', 'men-sneakers-casual'),
    ('puma-rebound-sneakers-392326-01', 'men-sneakers'),
    ('puma-rebound-sneakers-392326-01', 'men-sneakers-high-top'),
    ('bata-black-leather-derby-8546527', 'men-formal-shoes-derby'),
    ('hush-puppies-bata-dark-brown-loafers-8554924', 'men-formal-shoes'),
    ('hush-puppies-bata-dark-brown-loafers-8554924', 'men-formal-shoes-formal-loafers'),
    ('woodland-camel-ankle-boots-fgc0v70r7981z', 'men-boots-ankle'),
    ('skechers-go-walk-arch-fit-sliders-229392', 'men-slippers-comfort-slides'),
    ('adidas-duramo-sl-m-ie9694', 'men-sports-shoes'),
    ('adidas-duramo-sl-m-ie9694', 'men-sports-shoes-running'),

    -- Women
    ('bata-red-label-gold-heels-6698512', 'women-heels-block-heels'),
    ('bata-comfit-beige-ballerinas-5518154', 'women-flats-ballerinas'),
    ('woodland-cognac-women-sandals-flc0220au242a', 'women-sandals-strappy-sandals'),
    ('puma-mayze-leather-women-381983-02', 'women-sneakers-platform-sneakers'),
    ('skechers-go-walk-joy-ecstatic-124094', 'women-sneakers'),
    ('skechers-go-walk-joy-ecstatic-124094', 'women-sneakers-casual-sneakers'),
    ('reebok-women-flexagon-energy-tr-4', 'women-sneakers'),
    ('reebok-women-flexagon-energy-tr-4', 'women-sneakers-sports-sneakers'),
    ('nike-revolution-7-women-fb2208-101', 'women-sneakers'),
    ('nike-revolution-7-women-fb2208-101', 'women-sneakers-sports-sneakers'),

    -- Kids
    ('campus-cs-26101v-black-kids-school-shoes', 'kids-school-shoes-black-school-shoes'),
    ('campus-cs-26101v-black-kids-school-shoes', 'kids-school-shoes-velcro'),
    ('adidas-tensaur-sport-2-0-cf-kids-jl3194', 'kids-sneakers-casual'),
    ('campus-sage-k-blue-kids-walking-shoes', 'kids-sports-shoes'),
    ('campus-sage-k-blue-kids-walking-shoes', 'kids-sports-shoes-walking'),
    ('reebok-wave-glider-iii-kids-navy-sandals', 'kids-sandals-velcro'),
    ('nike-star-runner-4-nn-kids-dx7615-001', 'kids-sports-shoes-running')
)
INSERT INTO public.product_categories (product_id, category_id)
SELECT p.id, c.id
FROM desired_links dl
JOIN public.products p ON p.slug = dl.product_slug
JOIN public.categories c ON c.slug = dl.category_slug
ON CONFLICT (product_id, category_id) DO NOTHING;

-- 3. Remove only the 6 misassigned or legacy (0-subcategory) product-category links
-- Audience roots (`men`, `women`, `kids`) and valid `running-shoes` links are preserved.
WITH obsolete_links(product_slug, category_slug) AS (
  VALUES
    ('campus-og-05-olive-sneakers', 'men-casual-shoes'),
    ('puma-rebound-sneakers-392326-01', 'men-sports-shoes'),
    ('hush-puppies-bata-dark-brown-loafers-8554924', 'men-loafers'),
    ('skechers-go-walk-joy-ecstatic-124094', 'women-casual-shoes'),
    ('reebok-women-flexagon-energy-tr-4', 'women-sports-shoes'),
    ('campus-sage-k-blue-kids-walking-shoes', 'kids-casual-shoes')
)
DELETE FROM public.product_categories pc
USING obsolete_links ol, public.products p, public.categories c
WHERE p.slug = ol.product_slug
  AND c.slug = ol.category_slug
  AND pc.product_id = p.id
  AND pc.category_id = c.id;

COMMIT;

-- ============================================================================
-- POST-EXECUTION VERIFICATION QUERIES (Read-Only)
-- ============================================================================
-- 1. Confirm all 21 products' final categories (check Adidas Grand Court 2.0 is unchanged):
-- SELECT p.name,
--        p.slug AS product_slug,
--        string_agg(c.slug, ', ' ORDER BY c.kind, c.slug) AS assigned_categories
-- FROM public.products p
-- LEFT JOIN public.product_categories pc ON pc.product_id = p.id
-- LEFT JOIN public.categories c ON c.id = pc.category_id
-- GROUP BY p.id, p.name, p.slug
-- ORDER BY p.name;
--
-- 2. Confirm every product still retains at least one audience root (`men`, `women`, or `kids`):
-- SELECT p.slug, p.name
-- FROM public.products p
-- WHERE NOT EXISTS (
--   SELECT 1
--   FROM public.product_categories pc
--   JOIN public.categories c ON c.id = pc.category_id
--   WHERE pc.product_id = p.id AND c.kind = 'audience'
-- );
