-- ============================================================================
-- STRIDE STUDIO — DEMO CATALOGUE SEED SCRIPT (20 PRODUCTS + VARIANTS + STOCK)
-- File: demo_catalogue_seed.sql
-- ============================================================================
--
-- SAFETY & IDEMPOTENCY GUARANTEES:
--   - Reuses existing brands, categories, and collections by slug (or exact
--     case-insensitive name fallback) without overwriting or deleting records.
--   - Preserves any manually created products (including existing Adidas items).
--   - Inserts products as 'draft' first, creates variants + inventory + initial
--     stock_movements, and activates ONLY newly seeded draft demo products
--     to satisfy trigger trg_products_require_active_variant.
--   - Safe to re-run: uses ON CONFLICT DO NOTHING / NOT EXISTS guards.
--   - Does NOT create fake customers, orders, payments, invoices, reviews,
--     or suppliers, and does NOT disable RLS or modify schema/roles.
--
-- PREREQUISITES:
--   1. database_setup.sql must already be executed in Supabase.
--   2. Upload the 20 images from seed_assets/products/ into the 'catalog-media'
--      Storage bucket under folder 'products/demo/' (see README_DEMO_SEED.md).
-- ============================================================================

BEGIN;

-- 1. Ensure expected brands exist without overwriting existing admin records
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Nike', 'nike', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'nike' OR lower(name) = lower('Nike'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Adidas', 'adidas', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'adidas' OR lower(name) = lower('Adidas'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'PUMA', 'puma', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'puma' OR lower(name) = lower('PUMA'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Bata', 'bata', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'bata' OR lower(name) = lower('Bata'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Campus', 'campus', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'campus' OR lower(name) = lower('Campus'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Skechers', 'skechers', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'skechers' OR lower(name) = lower('Skechers'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Reebok', 'reebok', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'reebok' OR lower(name) = lower('Reebok'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.brands (name, slug, is_active, is_archived)
SELECT 'Woodland', 'woodland', true, false
WHERE NOT EXISTS (SELECT 1 FROM public.brands WHERE slug = 'woodland' OR lower(name) = lower('Woodland'))
ON CONFLICT (slug) DO NOTHING;

-- 2. Ensure base audience & footwear-type categories exist without overwriting existing records
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Men', 'men', 'audience'::public.category_kind, 1, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Women', 'women', 'audience'::public.category_kind, 2, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Kids', 'kids', 'audience'::public.category_kind, 3, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'kids' OR lower(name) = lower('Kids'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Sneakers', 'sneakers', 'footwear_type'::public.category_kind, 10, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'sneakers' OR lower(name) = lower('Sneakers'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Running Shoes', 'running-shoes', 'footwear_type'::public.category_kind, 11, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'running-shoes' OR lower(name) = lower('Running Shoes'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Sports Shoes', 'sports-shoes', 'footwear_type'::public.category_kind, 12, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'sports-shoes' OR lower(name) = lower('Sports Shoes'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Casual Shoes', 'casual-shoes', 'footwear_type'::public.category_kind, 13, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'casual-shoes' OR lower(name) = lower('Casual Shoes'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Formal Shoes', 'formal-shoes', 'footwear_type'::public.category_kind, 14, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'formal-shoes' OR lower(name) = lower('Formal Shoes'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Sandals', 'sandals', 'footwear_type'::public.category_kind, 15, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'sandals' OR lower(name) = lower('Sandals'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Slippers', 'slippers', 'footwear_type'::public.category_kind, 16, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'slippers' OR lower(name) = lower('Slippers'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Flats', 'flats', 'footwear_type'::public.category_kind, 17, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'flats' OR lower(name) = lower('Flats'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Heels', 'heels', 'footwear_type'::public.category_kind, 18, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'heels' OR lower(name) = lower('Heels'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Boots', 'boots', 'footwear_type'::public.category_kind, 19, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'boots' OR lower(name) = lower('Boots'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'School Shoes', 'school-shoes', 'footwear_type'::public.category_kind, 20, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'school-shoes' OR lower(name) = lower('School Shoes'))
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.categories (name, slug, kind, sort_order, is_active)
SELECT 'Loafers', 'loafers', 'footwear_type'::public.category_kind, 21, true
WHERE NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'loafers' OR lower(name) = lower('Loafers'))
ON CONFLICT (slug) DO NOTHING;

-- 3. Seed 20 demo footwear products, taxonomy links, image metadata, variants, inventory & initial stock movements
DO $$
DECLARE
  v_brand_id uuid;
  v_aud_cat_id uuid;
  v_type_cat_id uuid;
  v_col_id uuid;
  v_product_id uuid;
  v_variant_id uuid;
BEGIN
  -- ------------------------------------------------------------------
  -- Product 01: Nike Stride Urban Air Sneaker (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'nike' OR lower(name) = lower('Nike') ORDER BY (slug = 'nike') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Nike'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sneakers' OR lower(name) = lower('Sneakers') ORDER BY (slug = 'sneakers') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'lifestyle-sneakers' OR lower(name) = lower('Lifestyle Sneakers') ORDER BY (slug = 'lifestyle-sneakers') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Nike Stride Urban Air Sneaker (Demo)',
    'nike-stride-urban-air-sneaker-demo',
    'Demo catalogue entry: Men''s low-top urban lifestyle sneaker with cushioned midsole.',
    'Demo catalogue entry for STRIDE STUDIO. Designed to represent a modern men''s low-top lifestyle sneaker featuring layered synthetic leather panels, padded ankle collar, and shock-absorbing foam midsole.',
    'Synthetic leather and breathable mesh upper; rubber traction outsole. Wipe clean with a damp cloth; air dry away from direct heat.',
    'INR',
    7499.00,
    6299.00,
    'draft'::public.product_status,
    true,
    true,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'nike-stride-urban-air-sneaker-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/nike-stride-urban-air-sneaker-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/nike-stride-urban-air-sneaker-demo.jpg', 'Demo product photo of black and orange low-top lifestyle sneaker', 'Black/Orange', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-01-BLA-UK7', 'UK 7', 'Black/Orange', '#1E1E24', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Black/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-01-BLA-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-01-BLA-UK8', 'UK 8', 'Black/Orange', '#1E1E24', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Black/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-01-BLA-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-01-BLA-UK9', 'UK 9', 'Black/Orange', '#1E1E24', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Black/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-01-BLA-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-01-BLA-UK10', 'UK 10', 'Black/Orange', '#1E1E24', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Black/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-01-BLA-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 4, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 4, 0, 4, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-01-CHA-UK8', 'UK 8', 'Chalk White', '#F2F2F0', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Chalk White')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-01-CHA-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 12, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 12, 0, 12, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-01-CHA-UK9', 'UK 9', 'Chalk White', '#F2F2F0', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Chalk White')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-01-CHA-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 15, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 15, 0, 15, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 02: Adidas AeroPace Runner (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'adidas' OR lower(name) = lower('Adidas') ORDER BY (slug = 'adidas') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Adidas'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'running-shoes' OR lower(name) = lower('Running Shoes') ORDER BY (slug = 'running-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'running' OR lower(name) = lower('Running') ORDER BY (slug = 'running') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Adidas AeroPace Runner (Demo)',
    'adidas-aeropace-runner-demo',
    'Demo catalogue entry: Men''s lightweight breathable knit road-running shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a men''s daily road-running trainer built with engineered knit upper, responsive EVA heel cushioning, and flex-groove rubber outsole.',
    'Engineered textile mesh upper; dual-density EVA midsole; durable rubber outsole. Spot clean with mild soap and cold water.',
    'INR',
    6999.00,
    5599.00,
    'draft'::public.product_status,
    true,
    true,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'adidas-aeropace-runner-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/adidas-aeropace-runner-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/adidas-aeropace-runner-demo.jpg', 'Demo product photo of midnight navy and slate grey running shoe', 'Midnight Navy', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-02-MID-UK7', 'UK 7', 'Midnight Navy', '#1C2E4A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Midnight Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-02-MID-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-02-MID-UK8', 'UK 8', 'Midnight Navy', '#1C2E4A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Midnight Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-02-MID-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 24, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 24, 0, 24, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-02-MID-UK9', 'UK 9', 'Midnight Navy', '#1C2E4A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Midnight Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-02-MID-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-02-MID-UK10', 'UK 10', 'Midnight Navy', '#1C2E4A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Midnight Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-02-MID-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 11, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 11, 0, 11, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-02-SLA-UK8', 'UK 8', 'Slate Grey', '#64748B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Slate Grey')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-02-SLA-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 03: PUMA CourtStrike High-Top (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'puma' OR lower(name) = lower('PUMA') ORDER BY (slug = 'puma') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'PUMA'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sports-shoes' OR lower(name) = lower('Sports Shoes') ORDER BY (slug = 'sports-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'basketball' OR lower(name) = lower('Basketball') ORDER BY (slug = 'basketball') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'PUMA CourtStrike High-Top (Demo)',
    'puma-courtstrike-high-top-demo',
    'Demo catalogue entry: Men''s mid-high ankle-support basketball court shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a supportive court sports shoe with sculpted sidewall stability, padded high collar, and multidirectional herringbone grip.',
    'Synthetic leather overlays with perforated vamp; non-marking rubber court sole. Brush off dust and wipe with soft cloth.',
    'INR',
    6499.00,
    5199.00,
    'draft'::public.product_status,
    true,
    false,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'puma-courtstrike-high-top-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/puma-courtstrike-high-top-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/puma-courtstrike-high-top-demo.jpg', 'Demo product photo of charcoal and black high-top basketball shoe', 'Charcoal/Black', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-03-CHA-UK7', 'UK 7', 'Charcoal/Black', '#2D3036', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Charcoal/Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-03-CHA-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 12, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 12, 0, 12, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-03-CHA-UK8', 'UK 8', 'Charcoal/Black', '#2D3036', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Charcoal/Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-03-CHA-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 19, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 19, 0, 19, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-03-CHA-UK9', 'UK 9', 'Charcoal/Black', '#2D3036', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Charcoal/Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-03-CHA-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-03-CHA-UK10', 'UK 10', 'Charcoal/Black', '#2D3036', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Charcoal/Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-03-CHA-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 9, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 9, 0, 9, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 04: Campus MetroWalk Canvas Low (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'campus' OR lower(name) = lower('Campus') ORDER BY (slug = 'campus') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Campus'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'casual-shoes' OR lower(name) = lower('Casual Shoes') ORDER BY (slug = 'casual-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'casual-collection' OR lower(name) = lower('Casual Collection') ORDER BY (slug = 'casual-collection') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Campus MetroWalk Canvas Low (Demo)',
    'campus-metrowalk-canvas-low-demo',
    'Demo catalogue entry: Men''s everyday olive canvas low-top casual shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents an affordable everyday canvas casual shoe with cushioned insole and vulcanized gum-rubber outsole for college and weekend wear.',
    'Heavyweight cotton canvas upper; vulcanized rubber sole. Gently brush dry dirt; avoid machine washing.',
    'INR',
    1899.00,
    1499.00,
    'draft'::public.product_status,
    false,
    true,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'campus-metrowalk-canvas-low-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/campus-metrowalk-canvas-low-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/campus-metrowalk-canvas-low-demo.jpg', 'Demo product photo of olive green canvas low-top casual shoe', 'Olive Green', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-04-OLI-UK6', 'UK 6', 'Olive Green', '#4A5D3F', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Olive Green')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-04-OLI-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-04-OLI-UK7', 'UK 7', 'Olive Green', '#4A5D3F', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Olive Green')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-04-OLI-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 28, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 28, 0, 28, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-04-OLI-UK8', 'UK 8', 'Olive Green', '#4A5D3F', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Olive Green')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-04-OLI-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 32, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 32, 0, 32, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-04-OLI-UK9', 'UK 9', 'Olive Green', '#4A5D3F', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Olive Green')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-04-OLI-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 24, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 24, 0, 24, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-04-OLI-UK10', 'UK 10', 'Olive Green', '#4A5D3F', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Olive Green')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-04-OLI-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 05: Bata Executive Derby Leather (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'bata' OR lower(name) = lower('Bata') ORDER BY (slug = 'bata') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Bata'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'formal-shoes' OR lower(name) = lower('Formal Shoes') ORDER BY (slug = 'formal-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'premium-collection' OR lower(name) = lower('Premium Collection') ORDER BY (slug = 'premium-collection') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Bata Executive Derby Leather (Demo)',
    'bata-executive-derby-leather-demo',
    'Demo catalogue entry: Men''s classic black formal lace-up derby shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents an office-ready formal derby shoe featuring smooth dark upper finish, cushioned footbed, and low stacked formal heel.',
    'Smooth leather-finish upper; breathable lining; TPR formal outsole. Polish with black cream wax and store with shoe trees.',
    'INR',
    3499.00,
    2999.00,
    'draft'::public.product_status,
    false,
    false,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'bata-executive-derby-leather-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/bata-executive-derby-leather-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/bata-executive-derby-leather-demo.jpg', 'Demo product photo of polished black formal leather derby shoe', 'Classic Black', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-05-CLA-UK7', 'UK 7', 'Classic Black', '#1A1A1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Classic Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-05-CLA-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 15, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 15, 0, 15, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-05-CLA-UK8', 'UK 8', 'Classic Black', '#1A1A1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Classic Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-05-CLA-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 25, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 25, 0, 25, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-05-CLA-UK9', 'UK 9', 'Classic Black', '#1A1A1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Classic Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-05-CLA-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-05-CLA-UK10', 'UK 10', 'Classic Black', '#1A1A1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Classic Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-05-CLA-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 10, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 10, 0, 10, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 06: Woodland RidgeTrail Nubuck Boot (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'woodland' OR lower(name) = lower('Woodland') ORDER BY (slug = 'woodland') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Woodland'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'boots' OR lower(name) = lower('Boots') ORDER BY (slug = 'boots') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'casual-collection' OR lower(name) = lower('Casual Collection') ORDER BY (slug = 'casual-collection') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Woodland RidgeTrail Nubuck Boot (Demo)',
    'woodland-ridgetrail-nubuck-boot-demo',
    'Demo catalogue entry: Men''s rugged camel-tan ankle boot with lugged sole.',
    'Demo catalogue entry for STRIDE STUDIO. Represents an outdoor-inspired men''s ankle boot built with padded collar, metal lace eyelets, and deep-lugged high-grip outsole.',
    'Nubuck-finish upper; padded textile collar; heavy-duty lugged rubber outsole. Clean with a soft suede/nubuck brush.',
    'INR',
    5499.00,
    4699.00,
    'draft'::public.product_status,
    true,
    false,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'woodland-ridgetrail-nubuck-boot-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/woodland-ridgetrail-nubuck-boot-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/woodland-ridgetrail-nubuck-boot-demo.jpg', 'Demo product photo of camel tan rugged ankle boot', 'Camel Tan', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-06-CAM-UK7', 'UK 7', 'Camel Tan', '#A66A38', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Camel Tan')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-06-CAM-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 10, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 10, 0, 10, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-06-CAM-UK8', 'UK 8', 'Camel Tan', '#A66A38', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Camel Tan')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-06-CAM-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-06-CAM-UK9', 'UK 9', 'Camel Tan', '#A66A38', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Camel Tan')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-06-CAM-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-06-CAM-UK10', 'UK 10', 'Camel Tan', '#A66A38', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Camel Tan')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-06-CAM-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 3, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 3, 0, 3, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 07: Bata Sovereign Penny Loafer (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'bata' OR lower(name) = lower('Bata') ORDER BY (slug = 'bata') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Bata'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'loafers' OR lower(name) = lower('Loafers') ORDER BY (slug = 'loafers') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'everyday-footwear' OR lower(name) = lower('Everyday Footwear') ORDER BY (slug = 'everyday-footwear') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Bata Sovereign Penny Loafer (Demo)',
    'bata-sovereign-penny-loafer-demo',
    'Demo catalogue entry: Men''s cognac brown slip-on smart-casual penny loafer.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a versatile smart-casual slip-on penny loafer suitable for office Fridays, dinners, and everyday city wear.',
    'Supple synthetic/leather-finish upper; moccasin apron stitch; flexible TPR sole. Wipe with a dry soft cloth.',
    'INR',
    2999.00,
    2499.00,
    'draft'::public.product_status,
    false,
    false,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'bata-sovereign-penny-loafer-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/bata-sovereign-penny-loafer-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/bata-sovereign-penny-loafer-demo.jpg', 'Demo product photo of cognac brown slip-on penny loafer', 'Cognac Brown', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-07-COG-UK7', 'UK 7', 'Cognac Brown', '#7C3F1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Cognac Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-07-COG-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-07-COG-UK8', 'UK 8', 'Cognac Brown', '#7C3F1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Cognac Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-07-COG-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-07-COG-UK9', 'UK 9', 'Cognac Brown', '#7C3F1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Cognac Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-07-COG-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-07-COG-UK10', 'UK 10', 'Cognac Brown', '#7C3F1D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Cognac Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-07-COG-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 11, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 11, 0, 11, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 08: Skechers CloudFoam Slide (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'skechers' OR lower(name) = lower('Skechers') ORDER BY (slug = 'skechers') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Skechers'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'men' OR lower(name) = lower('Men') ORDER BY (slug = 'men') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'slippers' OR lower(name) = lower('Slippers') ORDER BY (slug = 'slippers') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'everyday-footwear' OR lower(name) = lower('Everyday Footwear') ORDER BY (slug = 'everyday-footwear') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Skechers CloudFoam Slide (Demo)',
    'skechers-cloudfoam-slide-demo',
    'Demo catalogue entry: Men''s cushioned matte black recovery slide slipper.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a lightweight contoured slide slipper with plush foam footbed and wide padded upper strap for post-workout and home comfort.',
    'Contoured EVA foam footbed; synthetic padded strap. Rinse with cool water and air dry.',
    'INR',
    1999.00,
    1599.00,
    'draft'::public.product_status,
    false,
    true,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'skechers-cloudfoam-slide-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/skechers-cloudfoam-slide-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/skechers-cloudfoam-slide-demo.jpg', 'Demo product photo of matte black cushioned slide slipper', 'Matte Black', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-08-MAT-UK7', 'UK 7', 'Matte Black', '#18181B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Matte Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-08-MAT-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-08-MAT-UK8', 'UK 8', 'Matte Black', '#18181B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 8' AND color = 'Matte Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-08-MAT-UK8';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 30, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 30, 0, 30, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-08-MAT-UK9', 'UK 9', 'Matte Black', '#18181B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 9' AND color = 'Matte Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-08-MAT-UK9';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 26, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 26, 0, 26, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-08-MAT-UK10', 'UK 10', 'Matte Black', '#18181B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 10' AND color = 'Matte Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-08-MAT-UK10';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 09: Nike SwiftStride Tempo (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'nike' OR lower(name) = lower('Nike') ORDER BY (slug = 'nike') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Nike'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'running-shoes' OR lower(name) = lower('Running Shoes') ORDER BY (slug = 'running-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'running' OR lower(name) = lower('Running') ORDER BY (slug = 'running') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Nike SwiftStride Tempo (Demo)',
    'nike-swiftstride-tempo-demo',
    'Demo catalogue entry: Women''s responsive pearl-white and coral running shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a lightweight women''s tempo running shoe featuring breathable mesh upper, heel bevel cushioning, and road-grip outsole.',
    'Breathable engineered mesh upper; lightweight EVA midsole; carbon rubber heel strike pad. Hand clean with damp cloth.',
    'INR',
    7999.00,
    6799.00,
    'draft'::public.product_status,
    true,
    true,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'nike-swiftstride-tempo-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/nike-swiftstride-tempo-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/nike-swiftstride-tempo-demo.jpg', 'Demo product photo of pearl white and coral women''s running shoe', 'Pearl White/Coral', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-09-PEA-UK4', 'UK 4', 'Pearl White/Coral', '#F3F1ED', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Pearl White/Coral')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-09-PEA-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-09-PEA-UK5', 'UK 5', 'Pearl White/Coral', '#F3F1ED', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Pearl White/Coral')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-09-PEA-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-09-PEA-UK6', 'UK 6', 'Pearl White/Coral', '#F3F1ED', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Pearl White/Coral')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-09-PEA-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-09-PEA-UK7', 'UK 7', 'Pearl White/Coral', '#F3F1ED', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Pearl White/Coral')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-09-PEA-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 12, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 12, 0, 12, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 10: Reebok FlexCore Studio Trainer (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'reebok' OR lower(name) = lower('Reebok') ORDER BY (slug = 'reebok') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Reebok'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sports-shoes' OR lower(name) = lower('Sports Shoes') ORDER BY (slug = 'sports-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'training' OR lower(name) = lower('Training') ORDER BY (slug = 'training') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Reebok FlexCore Studio Trainer (Demo)',
    'reebok-flexcore-studio-trainer-demo',
    'Demo catalogue entry: Women''s lateral-support gym and HIIT training shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a women''s cross-training fitness sneaker with breathable stone-grey mesh, stable heel platform, and flexible forefoot grooves.',
    'Ripstop textile and synthetic cage upper; supportive EVA midsole; multi-surface rubber outsole. Wipe clean after studio sessions.',
    'INR',
    4999.00,
    3999.00,
    'draft'::public.product_status,
    false,
    true,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'reebok-flexcore-studio-trainer-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/reebok-flexcore-studio-trainer-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/reebok-flexcore-studio-trainer-demo.jpg', 'Demo product photo of stone grey women''s gym training shoe', 'Stone Grey', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-10-STO-UK4', 'UK 4', 'Stone Grey', '#8E9299', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Stone Grey')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-10-STO-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 15, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 15, 0, 15, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-10-STO-UK5', 'UK 5', 'Stone Grey', '#8E9299', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Stone Grey')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-10-STO-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-10-STO-UK6', 'UK 6', 'Stone Grey', '#8E9299', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Stone Grey')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-10-STO-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 21, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 21, 0, 21, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-10-STO-UK7', 'UK 7', 'Stone Grey', '#8E9299', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Stone Grey')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-10-STO-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 9, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 9, 0, 9, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 11: PUMA VelvetCourt Platform Sneaker (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'puma' OR lower(name) = lower('PUMA') ORDER BY (slug = 'puma') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'PUMA'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sneakers' OR lower(name) = lower('Sneakers') ORDER BY (slug = 'sneakers') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'lifestyle-sneakers' OR lower(name) = lower('Lifestyle Sneakers') ORDER BY (slug = 'lifestyle-sneakers') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'PUMA VelvetCourt Platform Sneaker (Demo)',
    'puma-velvetcourt-platform-sneaker-demo',
    'Demo catalogue entry: Women''s cream/sand elevated platform lifestyle sneaker.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a clean women''s court-inspired platform sneaker in warm neutral tones for everyday denim and smart-casual outfits.',
    'Smooth synthetic leather upper; textured elevated rubber platform sole. Wipe with a soft damp cloth.',
    'INR',
    5299.00,
    4299.00,
    'draft'::public.product_status,
    true,
    true,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'puma-velvetcourt-platform-sneaker-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/puma-velvetcourt-platform-sneaker-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/puma-velvetcourt-platform-sneaker-demo.jpg', 'Demo product photo of cream and sand platform lifestyle sneaker', 'Cream/Sand', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-11-CRE-UK4', 'UK 4', 'Cream/Sand', '#EAE3D5', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Cream/Sand')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-11-CRE-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-11-CRE-UK5', 'UK 5', 'Cream/Sand', '#EAE3D5', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Cream/Sand')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-11-CRE-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 24, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 24, 0, 24, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-11-CRE-UK6', 'UK 6', 'Cream/Sand', '#EAE3D5', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Cream/Sand')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-11-CRE-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-PUM-11-CRE-UK7', 'UK 7', 'Cream/Sand', '#EAE3D5', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Cream/Sand')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-PUM-11-CRE-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 4, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 4, 0, 4, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 12: Skechers BreezeKnit Slip-On (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'skechers' OR lower(name) = lower('Skechers') ORDER BY (slug = 'skechers') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Skechers'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'casual-shoes' OR lower(name) = lower('Casual Shoes') ORDER BY (slug = 'casual-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'walking' OR lower(name) = lower('Walking') ORDER BY (slug = 'walking') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Skechers BreezeKnit Slip-On (Demo)',
    'skechers-breezeknit-slip-on-demo',
    'Demo catalogue entry: Women''s laceless charcoal knit walking slip-on shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents an ultra-light laceless walking sneaker with stretch-knit collar and cushioned insole for long commutes and daily walks.',
    'Stretchable engineered knit upper; memory-cushion insole; lightweight foam outsole. Gentle cold hand wash; air dry.',
    'INR',
    4299.00,
    3599.00,
    'draft'::public.product_status,
    false,
    false,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'skechers-breezeknit-slip-on-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/skechers-breezeknit-slip-on-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/skechers-breezeknit-slip-on-demo.jpg', 'Demo product photo of charcoal knit laceless walking slip-on shoe', 'Charcoal Knit', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-12-CHA-UK4', 'UK 4', 'Charcoal Knit', '#3F434A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Charcoal Knit')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-12-CHA-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-12-CHA-UK5', 'UK 5', 'Charcoal Knit', '#3F434A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Charcoal Knit')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-12-CHA-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-12-CHA-UK6', 'UK 6', 'Charcoal Knit', '#3F434A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Charcoal Knit')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-12-CHA-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 19, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 19, 0, 19, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-SKE-12-CHA-UK7', 'UK 7', 'Charcoal Knit', '#3F434A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Charcoal Knit')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-SKE-12-CHA-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 13, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 13, 0, 13, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 13: Bata GracePoint Knit Ballerina (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'bata' OR lower(name) = lower('Bata') ORDER BY (slug = 'bata') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Bata'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'flats' OR lower(name) = lower('Flats') ORDER BY (slug = 'flats') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'everyday-footwear' OR lower(name) = lower('Everyday Footwear') ORDER BY (slug = 'everyday-footwear') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Bata GracePoint Knit Ballerina (Demo)',
    'bata-gracepoint-knit-ballerina-demo',
    'Demo catalogue entry: Women''s minimalist nude-beige everyday ballerina flat.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a versatile pointed-toe ballerina flat with cushioned heel pad and flexible flat sole for office and daily wear.',
    'Soft textile/synthetic upper; cushioned footbed; flexible TPR flat sole. Wipe clean with soft dry cloth.',
    'INR',
    1499.00,
    1199.00,
    'draft'::public.product_status,
    false,
    false,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'bata-gracepoint-knit-ballerina-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/bata-gracepoint-knit-ballerina-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/bata-gracepoint-knit-ballerina-demo.jpg', 'Demo product photo of nude beige pointed-toe ballerina flat', 'Nude Beige', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-13-NUD-UK4', 'UK 4', 'Nude Beige', '#D8B9A3', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Nude Beige')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-13-NUD-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-13-NUD-UK5', 'UK 5', 'Nude Beige', '#D8B9A3', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Nude Beige')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-13-NUD-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 25, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 25, 0, 25, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-13-NUD-UK6', 'UK 6', 'Nude Beige', '#D8B9A3', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Nude Beige')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-13-NUD-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-13-NUD-UK7', 'UK 7', 'Nude Beige', '#D8B9A3', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Nude Beige')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-13-NUD-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 15, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 15, 0, 15, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 14: Bata Lumina Block Heel Sandal (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'bata' OR lower(name) = lower('Bata') ORDER BY (slug = 'bata') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Bata'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'heels' OR lower(name) = lower('Heels') ORDER BY (slug = 'heels') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'premium-collection' OR lower(name) = lower('Premium Collection') ORDER BY (slug = 'premium-collection') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Bata Lumina Block Heel Sandal (Demo)',
    'bata-lumina-block-heel-sandal-demo',
    'Demo catalogue entry: Women''s champagne-gold ankle-strap low block heel.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a stable low block-heel sandal with adjustable ankle buckle and cushioned insole for festive occasions and evening events.',
    'Metallic-finish synthetic straps; cushioned footbed; resin sheet outsole. Store in dust bag; wipe gently with microfiber cloth.',
    'INR',
    2499.00,
    1999.00,
    'draft'::public.product_status,
    true,
    false,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'bata-lumina-block-heel-sandal-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/bata-lumina-block-heel-sandal-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/bata-lumina-block-heel-sandal-demo.jpg', 'Demo product photo of champagne gold low block heel sandal', 'Champagne Gold', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-14-CHA-UK4', 'UK 4', 'Champagne Gold', '#C9A25B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Champagne Gold')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-14-CHA-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 11, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 11, 0, 11, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-14-CHA-UK5', 'UK 5', 'Champagne Gold', '#C9A25B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Champagne Gold')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-14-CHA-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-14-CHA-UK6', 'UK 6', 'Champagne Gold', '#C9A25B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Champagne Gold')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-14-CHA-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-BAT-14-CHA-UK7', 'UK 7', 'Champagne Gold', '#C9A25B', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Champagne Gold')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-BAT-14-CHA-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 8, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 8, 0, 8, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 15: Woodland TerraStrap Comfort Sandal (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'woodland' OR lower(name) = lower('Woodland') ORDER BY (slug = 'woodland') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Woodland'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'women' OR lower(name) = lower('Women') ORDER BY (slug = 'women') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sandals' OR lower(name) = lower('Sandals') ORDER BY (slug = 'sandals') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'casual-collection' OR lower(name) = lower('Casual Collection') ORDER BY (slug = 'casual-collection') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Woodland TerraStrap Comfort Sandal (Demo)',
    'woodland-terrastrap-comfort-sandal-demo',
    'Demo catalogue entry: Women''s earth-brown dual-buckle contoured flat sandal.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a supportive women''s double-strap buckle sandal with anatomically contoured footbed for travel and warm-weather comfort.',
    'Synthetic/leather-finish dual straps; contoured cushioned footbed; textured rubber outsole. Wipe with damp cloth.',
    'INR',
    2699.00,
    2199.00,
    'draft'::public.product_status,
    false,
    false,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'woodland-terrastrap-comfort-sandal-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/woodland-terrastrap-comfort-sandal-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/woodland-terrastrap-comfort-sandal-demo.jpg', 'Demo product photo of earth brown double-strap flat sandal', 'Earth Brown', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-15-EAR-UK4', 'UK 4', 'Earth Brown', '#6F4E37', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Earth Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-15-EAR-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 13, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 13, 0, 13, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-15-EAR-UK5', 'UK 5', 'Earth Brown', '#6F4E37', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Earth Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-15-EAR-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-15-EAR-UK6', 'UK 6', 'Earth Brown', '#6F4E37', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 6' AND color = 'Earth Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-15-EAR-UK6';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 17, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 17, 0, 17, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-WOO-15-EAR-UK7', 'UK 7', 'Earth Brown', '#6F4E37', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 7' AND color = 'Earth Brown')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-WOO-15-EAR-UK7';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 10, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 10, 0, 10, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 16: Adidas Junior PlayCourt Sneaker (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'adidas' OR lower(name) = lower('Adidas') ORDER BY (slug = 'adidas') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Adidas'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'kids' OR lower(name) = lower('Kids') ORDER BY (slug = 'kids') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sneakers' OR lower(name) = lower('Sneakers') ORDER BY (slug = 'sneakers') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'lifestyle-sneakers' OR lower(name) = lower('Lifestyle Sneakers') ORDER BY (slug = 'lifestyle-sneakers') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Adidas Junior PlayCourt Sneaker (Demo)',
    'adidas-junior-playcourt-sneaker-demo',
    'Demo catalogue entry: Kids'' white and cobalt hook-and-loop court sneaker.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a durable kids'' court sneaker with easy dual hook-and-loop straps, padded collar, and non-marking cupsole.',
    'Synthetic leather upper; hook-and-loop closures; non-marking rubber sole. Wipe clean with damp cloth.',
    'INR',
    3299.00,
    2699.00,
    'draft'::public.product_status,
    true,
    true,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'adidas-junior-playcourt-sneaker-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/adidas-junior-playcourt-sneaker-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/adidas-junior-playcourt-sneaker-demo.jpg', 'Demo product photo of white and cobalt kids velcro court sneaker', 'Cloud White/Cobalt', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-16-CLO-UK1', 'UK 1', 'Cloud White/Cobalt', '#F4F5F7', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 1' AND color = 'Cloud White/Cobalt')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-16-CLO-UK1';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-16-CLO-UK2', 'UK 2', 'Cloud White/Cobalt', '#F4F5F7', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 2' AND color = 'Cloud White/Cobalt')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-16-CLO-UK2';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-16-CLO-UK3', 'UK 3', 'Cloud White/Cobalt', '#F4F5F7', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 3' AND color = 'Cloud White/Cobalt')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-16-CLO-UK3';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-ADI-16-CLO-UK4', 'UK 4', 'Cloud White/Cobalt', '#F4F5F7', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Cloud White/Cobalt')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-ADI-16-CLO-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 12, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 12, 0, 12, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 17: Nike KidZoom Sprint Runner (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'nike' OR lower(name) = lower('Nike') ORDER BY (slug = 'nike') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Nike'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'kids' OR lower(name) = lower('Kids') ORDER BY (slug = 'kids') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sports-shoes' OR lower(name) = lower('Sports Shoes') ORDER BY (slug = 'sports-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'running' OR lower(name) = lower('Running') ORDER BY (slug = 'running') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Nike KidZoom Sprint Runner (Demo)',
    'nike-kidzoom-sprint-runner-demo',
    'Demo catalogue entry: Kids'' dark slate & orange athletic running shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents an energetic kids'' athletic running shoe combining elastic laces, a single lockdown strap, and cushioned foam midsole.',
    'Breathable mesh and synthetic overlays; soft EVA midsole; flexible rubber outsole. Spot clean with mild soap.',
    'INR',
    3799.00,
    3199.00,
    'draft'::public.product_status,
    true,
    true,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'nike-kidzoom-sprint-runner-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/nike-kidzoom-sprint-runner-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/nike-kidzoom-sprint-runner-demo.jpg', 'Demo product photo of slate black and orange kids sprint running shoe', 'Slate/Orange', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-17-SLA-UK1', 'UK 1', 'Slate/Orange', '#1F242D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 1' AND color = 'Slate/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-17-SLA-UK1';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 14, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 14, 0, 14, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-17-SLA-UK2', 'UK 2', 'Slate/Orange', '#1F242D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 2' AND color = 'Slate/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-17-SLA-UK2';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 19, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 19, 0, 19, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-17-SLA-UK3', 'UK 3', 'Slate/Orange', '#1F242D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 3' AND color = 'Slate/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-17-SLA-UK3';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 22, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 22, 0, 22, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-NIK-17-SLA-UK4', 'UK 4', 'Slate/Orange', '#1F242D', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Slate/Orange')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-NIK-17-SLA-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 11, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 11, 0, 11, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 18: Campus Junior HopLite Slip-On (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'campus' OR lower(name) = lower('Campus') ORDER BY (slug = 'campus') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Campus'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'kids' OR lower(name) = lower('Kids') ORDER BY (slug = 'kids') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'casual-shoes' OR lower(name) = lower('Casual Shoes') ORDER BY (slug = 'casual-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'everyday-footwear' OR lower(name) = lower('Everyday Footwear') ORDER BY (slug = 'everyday-footwear') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Campus Junior HopLite Slip-On (Demo)',
    'campus-junior-hoplite-slip-on-demo',
    'Demo catalogue entry: Kids'' royal blue lightweight pull-on knit sneaker.',
    'Demo catalogue entry for STRIDE STUDIO. Represents an easy-on kids'' slip-on casual shoe with flexible knit upper and cushioned sole for playground and daily wear.',
    'Breathable knitted textile upper; soft EVA sole. Hand wash gently and air dry.',
    'INR',
    1299.00,
    999.00,
    'draft'::public.product_status,
    false,
    false,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'campus-junior-hoplite-slip-on-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/campus-junior-hoplite-slip-on-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/campus-junior-hoplite-slip-on-demo.jpg', 'Demo product photo of royal blue kids knit slip-on casual shoe', 'Royal Blue', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-18-ROY-UK1', 'UK 1', 'Royal Blue', '#1D4ED8', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 1' AND color = 'Royal Blue')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-18-ROY-UK1';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-18-ROY-UK2', 'UK 2', 'Royal Blue', '#1D4ED8', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 2' AND color = 'Royal Blue')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-18-ROY-UK2';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 25, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 25, 0, 25, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-18-ROY-UK3', 'UK 3', 'Royal Blue', '#1D4ED8', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 3' AND color = 'Royal Blue')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-18-ROY-UK3';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 24, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 24, 0, 24, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-18-ROY-UK4', 'UK 4', 'Royal Blue', '#1D4ED8', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Royal Blue')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-18-ROY-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 16, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 16, 0, 16, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 19: Campus ScholarGuard Velcro Shoe (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'campus' OR lower(name) = lower('Campus') ORDER BY (slug = 'campus') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Campus'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'kids' OR lower(name) = lower('Kids') ORDER BY (slug = 'kids') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'school-shoes' OR lower(name) = lower('School Shoes') ORDER BY (slug = 'school-shoes') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'everyday-footwear' OR lower(name) = lower('Everyday Footwear') ORDER BY (slug = 'everyday-footwear') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Campus ScholarGuard Velcro Shoe (Demo)',
    'campus-scholarguard-velcro-shoe-demo',
    'Demo catalogue entry: Kids'' solid black dual-velcro uniform school shoe.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a sturdy all-black kids'' school uniform shoe with dual hook-and-loop straps, reinforced toe, and cushioned collar.',
    'Easy-wipe synthetic upper; cushioned textile insole; durable non-marking PVC/TPR sole. Wipe with damp cloth and polish.',
    'INR',
    1199.00,
    949.00,
    'draft'::public.product_status,
    false,
    false,
    true
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'campus-scholarguard-velcro-shoe-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/campus-scholarguard-velcro-shoe-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/campus-scholarguard-velcro-shoe-demo.jpg', 'Demo product photo of solid black dual-velcro kids school shoe', 'Solid Black', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-19-SOL-UK1', 'UK 1', 'Solid Black', '#16161A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 1' AND color = 'Solid Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-19-SOL-UK1';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 24, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 24, 0, 24, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-19-SOL-UK2', 'UK 2', 'Solid Black', '#16161A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 2' AND color = 'Solid Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-19-SOL-UK2';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 30, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 30, 0, 30, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-19-SOL-UK3', 'UK 3', 'Solid Black', '#16161A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 3' AND color = 'Solid Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-19-SOL-UK3';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 35, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 35, 0, 35, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-19-SOL-UK4', 'UK 4', 'Solid Black', '#16161A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Solid Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-19-SOL-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 28, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 28, 0, 28, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-CAM-19-SOL-UK5', 'UK 5', 'Solid Black', '#16161A', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 5' AND color = 'Solid Black')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-CAM-19-SOL-UK5';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

  -- ------------------------------------------------------------------
  -- Product 20: Reebok SplashTrek Kids Sandal (Demo)
  -- ------------------------------------------------------------------
  SELECT id INTO v_brand_id FROM public.brands WHERE slug = 'reebok' OR lower(name) = lower('Reebok') ORDER BY (slug = 'reebok') DESC LIMIT 1;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'Missing brand for %', 'Reebok'; END IF;

  SELECT id INTO v_aud_cat_id FROM public.categories WHERE slug = 'kids' OR lower(name) = lower('Kids') ORDER BY (slug = 'kids') DESC LIMIT 1;
  SELECT id INTO v_type_cat_id FROM public.categories WHERE slug = 'sandals' OR lower(name) = lower('Sandals') ORDER BY (slug = 'sandals') DESC LIMIT 1;
  SELECT id INTO v_col_id FROM public.collections WHERE slug = 'casual-collection' OR lower(name) = lower('Casual Collection') ORDER BY (slug = 'casual-collection') DESC LIMIT 1;

  INSERT INTO public.products (brand_id, name, slug, short_description, description, materials_care, currency, mrp, selling_price, status, is_featured, is_trending, is_best_seller)
  VALUES (
    v_brand_id,
    'Reebok SplashTrek Kids Sandal (Demo)',
    'reebok-splashtrek-kids-sandal-demo',
    'Demo catalogue entry: Kids'' closed-toe teal and navy quick-dry outdoor sandal.',
    'Demo catalogue entry for STRIDE STUDIO. Represents a protective kids'' outdoor sport sandal with covered toe bumper, adjustable velcro straps, and textured wet/dry outsole.',
    'Quick-dry webbing and synthetic upper; molded EVA footbed; rugged TPR outsole. Rinse clean after outdoor play.',
    'INR',
    1599.00,
    1299.00,
    'draft'::public.product_status,
    false,
    false,
    false
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_product_id FROM public.products WHERE slug = 'reebok-splashtrek-kids-sandal-demo';

  IF v_aud_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_aud_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_type_cat_id IS NOT NULL THEN
    INSERT INTO public.product_categories (product_id, category_id) VALUES (v_product_id, v_type_cat_id) ON CONFLICT (product_id, category_id) DO NOTHING;
  END IF;
  IF v_col_id IS NOT NULL THEN
    INSERT INTO public.product_collections (product_id, collection_id) VALUES (v_product_id, v_col_id) ON CONFLICT (product_id, collection_id) DO NOTHING;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.product_images WHERE product_id = v_product_id AND (storage_path = 'products/demo/reebok-splashtrek-kids-sandal-demo.jpg' OR is_primary = true)) THEN
    INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
    VALUES (v_product_id, 'products/demo/reebok-splashtrek-kids-sandal-demo.jpg', 'Demo product photo of teal and navy closed-toe kids outdoor sandal', 'Teal/Navy', 0, true);
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-20-TEA-UK1', 'UK 1', 'Teal/Navy', '#0F766E', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 1' AND color = 'Teal/Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-20-TEA-UK1';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 15, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 15, 0, 15, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-20-TEA-UK2', 'UK 2', 'Teal/Navy', '#0F766E', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 2' AND color = 'Teal/Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-20-TEA-UK2';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 20, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 20, 0, 20, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-20-TEA-UK3', 'UK 3', 'Teal/Navy', '#0F766E', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 3' AND color = 'Teal/Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-20-TEA-UK3';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 18, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 18, 0, 18, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, is_active)
  SELECT v_product_id, 'SS-DM-REE-20-TEA-UK4', 'UK 4', 'Teal/Navy', '#0F766E', true
  WHERE NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND size = 'UK 4' AND color = 'Teal/Navy')
  ON CONFLICT (sku) DO NOTHING;
  SELECT id INTO v_variant_id FROM public.product_variants WHERE sku = 'SS-DM-REE-20-TEA-UK4';
  IF v_variant_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.inventory WHERE variant_id = v_variant_id) THEN
    INSERT INTO public.inventory (variant_id, quantity, low_stock_threshold) VALUES (v_variant_id, 4, 5);
    INSERT INTO public.stock_movements (variant_id, movement_type, quantity_delta, quantity_before, quantity_after, reason, source)
    VALUES (v_variant_id, 'initial'::public.stock_movement_type, 4, 0, 4, 'Demo catalogue initial stock seed', 'demo_catalogue_seed');
  END IF;
  UPDATE public.products SET status = 'active'::public.product_status
  WHERE id = v_product_id AND status = 'draft'::public.product_status
    AND EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = v_product_id AND pv.is_active = true);

END $$;

COMMIT;

-- ============================================================================
-- VERIFICATION QUERIES (RUN AFTER COMMIT)
-- ============================================================================
SELECT count(*) AS total_products, count(*) FILTER (WHERE status = 'active') AS active_products FROM public.products;
SELECT p.slug, p.status, p.mrp, p.selling_price, count(DISTINCT pv.id) AS variants, COALESCE(sum(i.quantity), 0) AS total_stock
FROM public.products p
LEFT JOIN public.product_variants pv ON pv.product_id = p.id
LEFT JOIN public.inventory i ON i.variant_id = pv.id
WHERE p.slug LIKE '%-demo'
GROUP BY p.id, p.slug, p.status, p.mrp, p.selling_price
ORDER BY p.slug;
