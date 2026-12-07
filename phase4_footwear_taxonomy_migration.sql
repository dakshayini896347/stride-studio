-- ============================================================================
-- STRIDE STUDIO — Phase 4 Additive Footwear Taxonomy & Query Index Migration
-- ============================================================================
-- PURPOSE:
--   1. Ensure Men, Women, and Kids audience root categories exist safely.
--   2. Add missing main footwear categories and all requested Level-3
--      subcategories mapped via `parent_id` and audience-prefixed slugs.
--   3. Preserve all existing `categories` IDs and `product_categories` links
--      (reusing `men-sports-shoes`, `women-sports-shoes`, `kids-sports-shoes`,
--      `women-heels`, `men-formal-shoes`, `kids-school-shoes`, etc. cleanly).
--   4. Add non-destructive composite indexes for fast category & catalog loading.
--
-- SAFETY:
--   - 100% additive and idempotent (`ON CONFLICT (slug) DO NOTHING`).
--   - Does NOT modify RLS policies, Edge Functions, users, or existing products.
--   - Requires explicit project-owner approval before running in Supabase SQL Editor.
-- ============================================================================

BEGIN;

-- Ensure root audience rows exist cleanly
INSERT INTO public.categories (parent_id, name, slug, kind, sort_order, is_active)
VALUES
  (NULL, 'Men', 'men', 'audience', 10, true),
  (NULL, 'Women', 'women', 'audience', 20, true),
  (NULL, 'Kids', 'kids', 'audience', 30, true)
ON CONFLICT (slug) DO NOTHING;

-- Insert main categories under their respective audience parents (no duplicates)
WITH aud AS (
  SELECT slug, id
  FROM public.categories
  WHERE slug IN ('men', 'women', 'kids') AND kind = 'audience'
),
main_defs(aud_slug, name, slug, sort_order) AS (
  VALUES
    -- Women (7 main categories)
    ('women', 'Heels', 'women-heels', 10),
    ('women', 'Flats', 'women-flats', 20),
    ('women', 'Sandals', 'women-sandals', 30),
    ('women', 'Sneakers', 'women-sneakers', 40),
    ('women', 'Boots', 'women-boots', 50),
    ('women', 'Slippers', 'women-slippers', 60),
    ('women', 'Ethnic Footwear', 'women-ethnic-footwear', 70),
    -- Men (7 main categories)
    ('men', 'Sneakers', 'men-sneakers', 10),
    ('men', 'Formal Shoes', 'men-formal-shoes', 20),
    ('men', 'Casual Shoes', 'men-casual-shoes', 30),
    ('men', 'Sandals', 'men-sandals', 40),
    ('men', 'Slippers', 'men-slippers', 50),
    ('men', 'Boots', 'men-boots', 60),
    ('men', 'Sports Footwear', 'men-sports-shoes', 70),
    -- Kids (8 main categories)
    ('kids', 'School Shoes', 'kids-school-shoes', 10),
    ('kids', 'Sneakers', 'kids-sneakers', 20),
    ('kids', 'Sandals', 'kids-sandals', 30),
    ('kids', 'Slippers', 'kids-slippers', 40),
    ('kids', 'Sports Shoes', 'kids-sports-shoes', 50),
    ('kids', 'Boots', 'kids-boots', 60),
    ('kids', 'Party Wear Footwear', 'kids-party-wear-footwear', 70),
    ('kids', 'Baby Footwear', 'kids-baby-footwear', 80)
)
INSERT INTO public.categories (parent_id, name, slug, kind, sort_order, is_active)
SELECT a.id, m.name, m.slug, 'footwear_type', m.sort_order, true
FROM main_defs m
JOIN aud a ON a.slug = m.aud_slug
ON CONFLICT (slug) DO NOTHING;

-- Repair missing parent_id on previously flat audience-prefixed main categories
-- only if parent_id is currently NULL, preserving all category UUIDs and links.
UPDATE public.categories c
SET parent_id = a.id
FROM public.categories a
WHERE c.parent_id IS NULL
  AND c.kind = 'footwear_type'
  AND (
    (a.slug = 'women' AND c.slug LIKE 'women-%')
    OR (a.slug = 'men' AND c.slug LIKE 'men-%')
    OR (a.slug = 'kids' AND c.slug LIKE 'kids-%')
  );

-- Insert all Level-3 subcategories under their main category parents
WITH parents AS (
  SELECT slug, id
  FROM public.categories
  WHERE kind = 'footwear_type'
),
sub_defs(parent_slug, name, slug, sort_order) AS (
  VALUES
    -- Women -> Heels
    ('women-heels', 'Stilettos', 'women-heels-stilettos', 101),
    ('women-heels', 'Block Heels', 'women-heels-block-heels', 102),
    ('women-heels', 'Kitten Heels', 'women-heels-kitten-heels', 103),
    ('women-heels', 'Wedges', 'women-heels-wedges', 104),
    ('women-heels', 'Platform Heels', 'women-heels-platform-heels', 105),
    -- Women -> Flats
    ('women-flats', 'Ballet Flats', 'women-flats-ballet-flats', 111),
    ('women-flats', 'Ballerinas', 'women-flats-ballerinas', 112),
    ('women-flats', 'Loafers', 'women-flats-loafers', 113),
    ('women-flats', 'Moccasins', 'women-flats-moccasins', 114),
    ('women-flats', 'Juttis', 'women-flats-juttis', 115),
    -- Women -> Sandals
    ('women-sandals', 'Flat Sandals', 'women-sandals-flat-sandals', 121),
    ('women-sandals', 'Strappy Sandals', 'women-sandals-strappy-sandals', 122),
    ('women-sandals', 'Gladiator Sandals', 'women-sandals-gladiator-sandals', 123),
    ('women-sandals', 'Slingback Sandals', 'women-sandals-slingback-sandals', 124),
    ('women-sandals', 'Slides', 'women-sandals-slides', 125),
    -- Women -> Sneakers
    ('women-sneakers', 'Casual Sneakers', 'women-sneakers-casual-sneakers', 131),
    ('women-sneakers', 'Chunky Sneakers', 'women-sneakers-chunky-sneakers', 132),
    ('women-sneakers', 'Platform Sneakers', 'women-sneakers-platform-sneakers', 133),
    ('women-sneakers', 'Sports Sneakers', 'women-sneakers-sports-sneakers', 134),
    ('women-sneakers', 'Slip-on Sneakers', 'women-sneakers-slip-on-sneakers', 135),
    -- Women -> Boots
    ('women-boots', 'Ankle Boots', 'women-boots-ankle-boots', 141),
    ('women-boots', 'Knee-high Boots', 'women-boots-knee-high-boots', 142),
    ('women-boots', 'Chelsea Boots', 'women-boots-chelsea-boots', 143),
    ('women-boots', 'Combat Boots', 'women-boots-combat-boots', 144),
    -- Women -> Slippers
    ('women-slippers', 'Flip-flops', 'women-slippers-flip-flops', 151),
    ('women-slippers', 'Indoor Slippers', 'women-slippers-indoor-slippers', 152),
    ('women-slippers', 'Casual Slides', 'women-slippers-casual-slides', 153),
    ('women-slippers', 'Comfort Slippers', 'women-slippers-comfort-slippers', 154),
    -- Women -> Ethnic Footwear
    ('women-ethnic-footwear', 'Punjabi Juttis', 'women-ethnic-footwear-punjabi-juttis', 161),
    ('women-ethnic-footwear', 'Mojaris', 'women-ethnic-footwear-mojaris', 162),
    ('women-ethnic-footwear', 'Kolhapuri Chappals', 'women-ethnic-footwear-kolhapuri-chappals', 163),
    ('women-ethnic-footwear', 'Embroidered Flats', 'women-ethnic-footwear-embroidered-flats', 164),

    -- Men -> Sneakers
    ('men-sneakers', 'Casual', 'men-sneakers-casual', 201),
    ('men-sneakers', 'Sports', 'men-sneakers-sports', 202),
    ('men-sneakers', 'High-top', 'men-sneakers-high-top', 203),
    ('men-sneakers', 'Low-top', 'men-sneakers-low-top', 204),
    ('men-sneakers', 'Slip-on', 'men-sneakers-slip-on', 205),
    ('men-sneakers', 'Chunky', 'men-sneakers-chunky', 206),
    -- Men -> Formal Shoes
    ('men-formal-shoes', 'Oxford', 'men-formal-shoes-oxford', 211),
    ('men-formal-shoes', 'Derby', 'men-formal-shoes-derby', 212),
    ('men-formal-shoes', 'Brogues', 'men-formal-shoes-brogues', 213),
    ('men-formal-shoes', 'Monk Strap', 'men-formal-shoes-monk-strap', 214),
    ('men-formal-shoes', 'Formal Loafers', 'men-formal-shoes-formal-loafers', 215),
    -- Men -> Casual Shoes
    ('men-casual-shoes', 'Casual Loafers', 'men-casual-shoes-casual-loafers', 221),
    ('men-casual-shoes', 'Moccasins', 'men-casual-shoes-moccasins', 222),
    ('men-casual-shoes', 'Boat Shoes', 'men-casual-shoes-boat-shoes', 223),
    ('men-casual-shoes', 'Canvas Shoes', 'men-casual-shoes-canvas-shoes', 224),
    ('men-casual-shoes', 'Slip-on Shoes', 'men-casual-shoes-slip-on-shoes', 225),
    -- Men -> Sandals
    ('men-sandals', 'Casual', 'men-sandals-casual', 231),
    ('men-sandals', 'Sports', 'men-sandals-sports', 232),
    ('men-sandals', 'Leather', 'men-sandals-leather', 233),
    ('men-sandals', 'Strap Sandals', 'men-sandals-strap-sandals', 234),
    ('men-sandals', 'Slides', 'men-sandals-slides', 235),
    -- Men -> Slippers
    ('men-slippers', 'Flip-flops', 'men-slippers-flip-flops', 241),
    ('men-slippers', 'Casual Slippers', 'men-slippers-casual-slippers', 242),
    ('men-slippers', 'Indoor Slippers', 'men-slippers-indoor-slippers', 243),
    ('men-slippers', 'Comfort Slides', 'men-slippers-comfort-slides', 244),
    -- Men -> Boots
    ('men-boots', 'Chelsea', 'men-boots-chelsea', 251),
    ('men-boots', 'Ankle', 'men-boots-ankle', 252),
    ('men-boots', 'Chukka', 'men-boots-chukka', 253),
    ('men-boots', 'Combat', 'men-boots-combat', 254),
    ('men-boots', 'Hiking', 'men-boots-hiking', 255),
    -- Men -> Sports Footwear
    ('men-sports-shoes', 'Running', 'men-sports-shoes-running', 261),
    ('men-sports-shoes', 'Walking', 'men-sports-shoes-walking', 262),
    ('men-sports-shoes', 'Training', 'men-sports-shoes-training', 263),
    ('men-sports-shoes', 'Gym', 'men-sports-shoes-gym', 264),
    ('men-sports-shoes', 'Football Shoes', 'men-sports-shoes-football-shoes', 265),

    -- Kids -> School Shoes
    ('kids-school-shoes', 'Black School Shoes', 'kids-school-shoes-black-school-shoes', 301),
    ('kids-school-shoes', 'Velcro', 'kids-school-shoes-velcro', 302),
    ('kids-school-shoes', 'Lace-up', 'kids-school-shoes-lace-up', 303),
    ('kids-school-shoes', 'Formal School Shoes', 'kids-school-shoes-formal-school-shoes', 304),
    -- Kids -> Sneakers
    ('kids-sneakers', 'Casual', 'kids-sneakers-casual', 311),
    ('kids-sneakers', 'Sports', 'kids-sneakers-sports', 312),
    ('kids-sneakers', 'Light-up', 'kids-sneakers-light-up', 313),
    ('kids-sneakers', 'High-top', 'kids-sneakers-high-top', 314),
    ('kids-sneakers', 'Slip-on', 'kids-sneakers-slip-on', 315),
    -- Kids -> Sandals
    ('kids-sandals', 'Casual', 'kids-sandals-casual', 321),
    ('kids-sandals', 'Velcro', 'kids-sandals-velcro', 322),
    ('kids-sandals', 'Sports', 'kids-sandals-sports', 323),
    ('kids-sandals', 'Strap Sandals', 'kids-sandals-strap-sandals', 324),
    -- Kids -> Slippers
    ('kids-slippers', 'Flip-flops', 'kids-slippers-flip-flops', 331),
    ('kids-slippers', 'Cartoon Slippers', 'kids-slippers-cartoon-slippers', 332),
    ('kids-slippers', 'Indoor Slippers', 'kids-slippers-indoor-slippers', 333),
    ('kids-slippers', 'Slides', 'kids-slippers-slides', 334),
    -- Kids -> Sports Shoes
    ('kids-sports-shoes', 'Running', 'kids-sports-shoes-running', 341),
    ('kids-sports-shoes', 'Walking', 'kids-sports-shoes-walking', 342),
    ('kids-sports-shoes', 'Training', 'kids-sports-shoes-training', 343),
    -- Kids -> Boots
    ('kids-boots', 'Ankle', 'kids-boots-ankle', 351),
    ('kids-boots', 'Rain', 'kids-boots-rain', 352),
    ('kids-boots', 'Winter Boots', 'kids-boots-winter-boots', 353),
    -- Kids -> Party Wear Footwear
    ('kids-party-wear-footwear', 'Fancy Shoes', 'kids-party-wear-footwear-fancy-shoes', 361),
    ('kids-party-wear-footwear', 'Party Wear Sandals', 'kids-party-wear-footwear-party-wear-sandals', 362),
    ('kids-party-wear-footwear', 'Ballet Flats', 'kids-party-wear-footwear-ballet-flats', 363),
    ('kids-party-wear-footwear', 'Dress Shoes', 'kids-party-wear-footwear-dress-shoes', 364),
    -- Kids -> Baby Footwear
    ('kids-baby-footwear', 'Baby Booties', 'kids-baby-footwear-baby-booties', 371),
    ('kids-baby-footwear', 'Soft Sole Shoes', 'kids-baby-footwear-soft-sole-shoes', 372),
    ('kids-baby-footwear', 'Pre-walker Shoes', 'kids-baby-footwear-pre-walker-shoes', 373),
    ('kids-baby-footwear', 'Baby Sandals', 'kids-baby-footwear-baby-sandals', 374)
)
INSERT INTO public.categories (parent_id, name, slug, kind, sort_order, is_active)
SELECT p.id, s.name, s.slug, 'footwear_type', s.sort_order, true
FROM sub_defs s
JOIN parents p ON p.slug = s.parent_slug
ON CONFLICT (slug) DO NOTHING;

-- Non-destructive performance indexes for scoped storefront queries
CREATE INDEX IF NOT EXISTS idx_categories_parent_active
  ON public.categories (parent_id, is_active, sort_order);

CREATE INDEX IF NOT EXISTS idx_products_status_created_at
  ON public.products (status, created_at DESC);

COMMIT;

-- ============================================================================
-- Post-Execution Verification Queries (Read-Only)
-- ============================================================================
-- 1. Check hierarchy counts by audience -> main -> subcategory:
-- SELECT a.slug AS audience,
--        COUNT(DISTINCT m.id) AS main_categories,
--        COUNT(DISTINCT s.id) AS subcategories
-- FROM public.categories a
-- LEFT JOIN public.categories m ON m.parent_id = a.id AND m.is_active = true
-- LEFT JOIN public.categories s ON s.parent_id = m.id AND s.is_active = true
-- WHERE a.kind = 'audience'
-- GROUP BY a.slug
-- ORDER BY a.slug;
