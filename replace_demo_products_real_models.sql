-- ============================================================================
-- STRIDE STUDIO — REPLACE 20 DEMO PRODUCTS WITH VERIFIED REAL FOOTWEAR MODELS
-- File: replace_demo_products_real_models.sql
-- ============================================================================
--
-- SAFETY & PRESERVATION GUARANTEES:
--   - Pre-execution guard aborts with RAISE EXCEPTION unless all 20 target
--     demo product UUIDs exist (excluding manual Adidas Grand Court 2.0).
--   - Matches the 20 seeded demo products strictly by existing UUIDs (idempotent
--     across re-runs even after slugs change).
--   - Preserves products.id, brand_id, mrp, selling_price, hsn_code, currency,
--     tax_class_id, status, and all product_collections mappings.
--   - Preserves ALL product_variants.id, sku, size, mrp_override,
--     selling_price_override, inventory rows, and stock_movements history.
--   - Preserves manually created products (including Adidas Grand Court 2.0
--     Shoes, id = '7b6df3b5-02b5-43c1-a65b-5ba32f51103e') untouched.
--   - Keeps all 5 existing Nike Air Max SC images on product #01.
--   - Removes all 'products/demo/%' rows from public.product_images on #02-#20
--     while preserving any custom non-demo images and NEVER touching Storage.
--   - Fixes the 8 Women/Kids product_categories rows previously linked to
--     men-* footwear-type categories to their matching women-*/kids-* types.
--   - Uses pre-aggregated CTEs in Validation Query B to avoid join inflation.
--
-- EXECUTION ORDER:
--   1. Run scripts/upload_real_footwear_images.mjs first so all 73 images exist
--      in bucket 'catalog-media' under 'products/real/'.
--   2. Execute this SQL script in Supabase Dashboard -> SQL Editor.
--   3. Review Validation Queries A–E at the bottom of this script.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 0. PRE-EXECUTION GUARD — VERIFY EXACTLY ALL 20 TARGET PRODUCT UUIDs EXIST
-- ============================================================================
DO $$
DECLARE
  v_found_count integer;
BEGIN
  SELECT count(*) INTO v_found_count
  FROM public.products
  WHERE id IN (
    'bd557788-6ca6-4e8b-8fb3-09f8b159e6f9'::uuid,
    '4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid,
    '4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid,
    'ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid,
    'e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid,
    '41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid,
    '056ad13d-e070-405e-bc99-77839ccedaf1'::uuid,
    '0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid,
    '78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid,
    'a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid,
    '5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid,
    'cec8da07-0746-408f-b393-e78ff6c4e921'::uuid,
    '8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid,
    'b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid,
    'e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid,
    'db26dd9a-33a1-48b2-80f1-b6c03e85af37'::uuid,
    'eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid,
    '3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid,
    'a199cb97-e85e-46d2-9405-4942841a9e37'::uuid,
    '7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid
  )
    AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

  IF v_found_count <> 20 THEN
    RAISE EXCEPTION 'Pre-execution guard failed: expected 20 target product UUIDs, found %.', v_found_count;
  END IF;
END $$;

-- ============================================================================
-- 1. UPDATE 20 PRODUCTS IN PLACE (NO DELETE/RECREATE, PRICES PRESERVED)
-- ============================================================================

-- #01 Nike Air Max SC Men's Shoes (CW4555-002)
UPDATE public.products
SET
  name = 'Nike Air Max SC Men''s Shoes (CW4555-002)',
  slug = 'nike-air-max-sc-cw4555-002',
  short_description = 'Men''s leather, textile, and mesh sneaker with visible Max Air cushioning.',
  description = 'The Nike Air Max SC pairs classic track-inspired lines with everyday comfort. Built with a layered mix of leather, textile, and breathable mesh on a foam midsole with a visible Max Air heel unit and durable rubber flex-groove outsole.',
  materials_care = 'Upper: genuine/synthetic leather, textile, and mesh. Outsole: rubber. Wipe clean with a soft damp cloth; air dry away from direct heat.'
WHERE id = 'bd557788-6ca6-4e8b-8fb3-09f8b159e6f9'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #02 Adidas Duramo SL M Running Shoes (IE9694)
UPDATE public.products
SET
  name = 'Adidas Duramo SL M Running Shoes (IE9694)',
  slug = 'adidas-duramo-sl-m-ie9694',
  short_description = 'Men''s lightweight navy blue mesh running shoe built for daily road mileage and gym training.',
  description = 'The Adidas Duramo SL M combines an airy engineered mono-mesh upper with lightweight midsole cushioning for responsive everyday training and road runs, finished with a grippy rubber outsole.',
  materials_care = 'Upper: breathable textile/engineered mesh with synthetic overlays. Outsole: rubber. Brush off dry dirt and spot clean with mild soap and cold water.'
WHERE id = '4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #03 PUMA Rebound Sneakers (392326_01)
UPDATE public.products
SET
  name = 'PUMA Rebound Sneakers (392326_01)',
  slug = 'puma-rebound-sneakers-392326-01',
  short_description = 'Men''s 1980s basketball-inspired mid-top sneaker with perforated vamp and padded collar.',
  description = 'Drawing inspiration from 1980s court heritage, the PUMA Rebound mid-top sneaker features a textured synthetic leather upper in Black and White, perforated forefoot detailing, signature PUMA Formstrip, padded ankle collar, and a rubber cupsole.',
  materials_care = 'Upper: synthetic leather with perforated forefoot. Midsole & outsole: rubber. Clean gently with a damp microfiber cloth.'
WHERE id = '4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #04 Campus OG-05 Men's Olive Sneakers
UPDATE public.products
SET
  name = 'Campus OG-05 Men''s Olive Sneakers',
  slug = 'campus-og-05-olive-sneakers',
  short_description = 'Men''s low-top olive casual sneaker with Bubble Yoga Max insole and contrast outsole.',
  description = 'Campus OG-05 is an everyday low-top casual sneaker styled in olive green with subtle contrast paneling, a cushioned Bubble Yoga Max footbed, and a textured white outsole.',
  materials_care = 'Upper: synthetic/mesh blend with padded collar. Insole: cushioned textile footbed. Wipe surface gently with a damp cloth; do not machine wash.'
WHERE id = 'ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #05 Bata Black Leather Derby Formal Shoes (8546527)
UPDATE public.products
SET
  name = 'Bata Black Leather Derby Formal Shoes (8546527)',
  slug = 'bata-black-leather-derby-8546527',
  short_description = 'Men''s classic black genuine leather lace-up Derby formal shoe on a TPR outsole.',
  description = 'Tailored for office and formal occasions, the Bata 8546527 Derby features a smooth genuine leather upper, rounded toe silhouette, classic open-lacing Derby construction, and a traction TPR sole.',
  materials_care = 'Upper: genuine leather. Outsole: TPR (Thermoplastic Rubber). Wipe dust with a dry cloth, apply black shoe cream or polish, and store in a dry place.'
WHERE id = 'e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #06 Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)
UPDATE public.products
SET
  name = 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)',
  slug = 'woodland-camel-ankle-boots-fgc0v70r7981z',
  short_description = 'Men''s camel high-ankle nubuck leather lace-up boot built on a lugged traction sole.',
  description = 'Engineered from camel nubuck leather, this Woodland FGC0V70R7981Z high-ankle boot delivers rugged durability with metal lace eyelets, padded collar support, and a heavy-duty lugged outsole for confident outdoor grip.',
  materials_care = 'Upper: nubuck leather. Outsole: rugged TPR/rubber lug sole. Brush gently with a suede/nubuck brush; avoid soaking in water.'
WHERE id = '41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #07 Hush Puppies by Bata Dark Brown Leather Loafers (8554924)
UPDATE public.products
SET
  name = 'Hush Puppies by Bata Dark Brown Leather Loafers (8554924)',
  slug = 'hush-puppies-bata-dark-brown-loafers-8554924',
  short_description = 'Men''s dark brown genuine leather slip-on formal loafer with rubber outsole.',
  description = 'Crafted for effortless smart-formal dressing under Bata''s Hush Puppies collection, article 8554924 features a pebbled dark brown genuine leather upper, easy slip-on moccasin silhouette, and cushioned rubber outsole.',
  materials_care = 'Upper: genuine leather. Outsole: rubber. Clean with a soft dry cloth and condition regularly with neutral or brown leather cream.'
WHERE id = '056ad13d-e070-405e-bc99-77839ccedaf1'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #08 Skechers GO WALK Arch Fit 2.0 Casual Sliders (229392-BBK)
UPDATE public.products
SET
  name = 'Skechers GO WALK Arch Fit 2.0 Casual Sliders (229392-BBK)',
  slug = 'skechers-go-walk-arch-fit-sliders-229392',
  short_description = 'Men''s matte black slip-on recovery slide featuring contoured Arch Fit footbed.',
  description = 'Designed for easy everyday comfort, the Skechers GO WALK Arch Fit 2.0 Slider (229392-BBK) combines a smooth black single-band upper with a contoured Arch Fit footbed and dual-density outsole.',
  materials_care = 'Upper & contoured footbed: synthetic/EVA foam. Rinse with mild soap and cold water; air dry in shade.'
WHERE id = '0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #09 Nike Revolution 7 Women's Road Running Shoes (FB2208-101)
UPDATE public.products
SET
  name = 'Nike Revolution 7 Women''s Road Running Shoes (FB2208-101)',
  slug = 'nike-revolution-7-women-fb2208-101',
  short_description = 'Women''s white and black road running shoe with plush foam cushioning and breathable mesh.',
  description = 'Nike Revolution 7 (FB2208-101) delivers soft, supportive cushioning for everyday runs and walks. Built with an airy white mesh upper, black Swoosh branding, padded heel collar, and responsive foam midsole.',
  materials_care = 'Upper: breathable textile mesh and synthetic overlays. Outsole: rubber. Wipe clean with a damp cloth; air dry naturally.'
WHERE id = '78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #10 Reebok Women's Flexagon Energy TR 4 Training Shoes
UPDATE public.products
SET
  name = 'Reebok Women''s Flexagon Energy TR 4 Training Shoes',
  slug = 'reebok-women-flexagon-energy-tr-4',
  short_description = 'Women''s lightweight training shoe with breathable mesh upper and forefoot flex grooves.',
  description = 'Built for gym classes, circuit training, and agile movement, the Reebok Women''s Flexagon Energy TR 4 features a breathable charcoal-black mesh upper with supportive overlays, FuelFoam cushioning, and origami-inspired flex grooves.',
  materials_care = 'Upper: textile mesh and synthetic. Midsole: EVA/FuelFoam. Spot clean with mild detergent and cool water; air dry.'
WHERE id = 'a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #11 PUMA Mayze Leather Women's Sneakers (381983_02)
UPDATE public.products
SET
  name = 'PUMA Mayze Leather Women''s Sneakers (381983_02)',
  slug = 'puma-mayze-leather-women-381983-02',
  short_description = 'Women''s stacked-sole leather platform sneaker in Puma White and Peyote suede.',
  description = 'A street-ready platform icon, the PUMA Mayze Leather (381983_02) pairs a crisp white leather upper and suede Peyote Formstrip with a bold stacked rubber midsole featuring layered textured tooling.',
  materials_care = 'Upper: leather with suede Formstrip & synthetic lining. Midsole/outsole: rubber. Wipe leather with damp cloth; brush suede gently when dry.'
WHERE id = '5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #12 Skechers GO WALK Joy Ecstatic Charcoal Walking Shoes (124094-CHAR)
UPDATE public.products
SET
  name = 'Skechers GO WALK Joy Ecstatic Charcoal Walking Shoes (124094-CHAR)',
  slug = 'skechers-go-walk-joy-ecstatic-124094',
  short_description = 'Women''s charcoal athletic mesh walking shoe with 5GEN cushioning and Air-Cooled Goga Mat.',
  description = 'Skechers GO WALK Joy - Ecstatic (124094-CHAR) features an athletic charcoal mesh upper paired with responsive 5GEN midsole cushioning, a breathable Air-Cooled Goga Mat insole, and a flexible traction outsole for all-day walking.',
  materials_care = 'Upper: athletic knit mesh textile. Insole: Air-Cooled Goga Mat. Wipe clean or gentle cold wash as directed; air dry.'
WHERE id = 'cec8da07-0746-408f-b393-e78ff6c4e921'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #13 Bata Comfit Beige Ballerinas For Women (5518154)
UPDATE public.products
SET
  name = 'Bata Comfit Beige Ballerinas For Women (5518154)',
  slug = 'bata-comfit-beige-ballerinas-5518154',
  short_description = 'Women''s everyday beige perforated PU ballerina flat on a flexible TPR sole.',
  description = 'Designed under Bata''s Comfit range for daily work and casual comfort, article 5518154 presents a slip-on round-toe silhouette with a finely perforated beige PU synthetic upper and flexible TPR outsole.',
  materials_care = 'Upper: perforated PU synthetic. Outsole: TPR. Wipe clean with a damp soft cloth and allow to air dry.'
WHERE id = '8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #14 Bata Red Label Gold Embellished Block Heel Sandals (6698512)
UPDATE public.products
SET
  name = 'Bata Red Label Gold Embellished Block Heel Sandals (6698512)',
  slug = 'bata-red-label-gold-heels-6698512',
  short_description = 'Women''s festive gold embellished ankle-strap sandal with metallic sculpted block heel.',
  description = 'Crafted for festive and occasion dressing, the Bata Red Label 6698512 heel sandal pairs a scalloped stone-embellished gold strap upper with a secure ankle buckle and stable low block heel.',
  materials_care = 'Upper: embellished synthetic/metallic finish. Outsole: resin/synthetic. Gently dab with a dry soft cloth; store in dust bag to protect embellishments.'
WHERE id = 'b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #15 Woodland Cognac Leather Sandals For Women (FLC0220AU242A)
UPDATE public.products
SET
  name = 'Woodland Cognac Leather Sandals For Women (FLC0220AU242A)',
  slug = 'woodland-cognac-women-sandals-flc0220au242a',
  short_description = 'Women''s cognac brown leather-finish comfort sandal with cushioned insole and PU wedge sole.',
  description = 'Woodland''s FLC0220AU242A ladies'' sandal blends everyday practicality with warm cognac leather styling, an adjustable ankle strap buckle, soft padded leather insole, and lightweight PU wedge sole.',
  materials_care = 'Upper & insole: leather finish. Outsole: PU. Wipe with a dry cloth and condition periodically with leather balm.'
WHERE id = 'e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #16 Adidas Tensaur Sport 2.0 CF Kids Shoes (JL3194)
UPDATE public.products
SET
  name = 'Adidas Tensaur Sport 2.0 CF Kids Shoes (JL3194)',
  slug = 'adidas-tensaur-sport-2-0-cf-kids-jl3194',
  short_description = 'Kids'' Royal Blue and Cloud White court sneaker with dual hook-and-loop Velcro straps.',
  description = 'Built for school playgrounds and daily adventures, the Adidas Tensaur Sport 2.0 CF Kids shoe (JL3194) pairs a durable Royal Blue synthetic upper and Cloud White 3-Stripes with easy dual hook-and-loop straps and a non-marking rubber outsole.',
  materials_care = 'Upper: coated synthetic leather with textile lining. Outsole: non-marking rubber. Wipe clean with a damp cloth; fasten straps before cleaning.'
WHERE id = 'db26dd9a-33a1-48b2-80f1-b6c03e85af37'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #17 Nike Star Runner 4 NN Kids Running Shoes (DX7615-001)
UPDATE public.products
SET
  name = 'Nike Star Runner 4 NN Kids Running Shoes (DX7615-001)',
  slug = 'nike-star-runner-4-nn-kids-dx7615-001',
  short_description = 'Kids'' black and white running shoe with breathable mesh, springy foam cushioning, and reinforced toe.',
  description = 'Designed for active kids on the move, the Nike Star Runner 4 NN (DX7615-001) pairs vertical mesh breathability with a rubber-wrapped toe for durability, springy midsole cushioning, and textured heel lip for easy kick-off.',
  materials_care = 'Upper: vertical textile mesh and synthetic overlays. Outsole: durable rubber. Brush away mud when dry and wipe with damp cloth.'
WHERE id = 'eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #18 Campus SAGE K Blue Kids Walking Shoes
UPDATE public.products
SET
  name = 'Campus SAGE K Blue Kids Walking Shoes',
  slug = 'campus-sage-k-blue-kids-walking-shoes',
  short_description = 'Kids'' laceless blue and lime knitted slip-on shoe with thick cushioned EVA sole.',
  description = 'Campus SAGE K kids'' slip-on walking shoes feature a soft, breathable knitted upper in Blue Haven with Sun Lime accents, Memory Tech cushioned insole, and a thick lightweight EVA outsole built for all-day play.',
  materials_care = 'Upper: breathable knitted textile. Outsole: lightweight EVA. Spot clean gently with cold water and mild soap; air dry.'
WHERE id = '3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #19 Campus CS-26101V Black Kids Velcro School Shoes
UPDATE public.products
SET
  name = 'Campus CS-26101V Black Kids Velcro School Shoes',
  slug = 'campus-cs-26101v-black-kids-school-shoes',
  short_description = 'Kids'' solid black dual-Velcro school shoe with Memory Tech insole and anti-slip outsole.',
  description = 'Crafted for daily school wear, Campus CS-26101V features a wipe-clean black PVC synthetic upper, convenient dual hook-and-loop Velcro straps, cushioned Memory Tech insole, and steady anti-slip sole.',
  materials_care = 'Upper: durable black PVC synthetic. Outsole: anti-slip synthetic sole. Wipe clean with a damp cloth and mild polish.'
WHERE id = 'a199cb97-e85e-46d2-9405-4942841a9e37'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- #20 Reebok Wave Glider III Kids Navy Sandals
UPDATE public.products
SET
  name = 'Reebok Wave Glider III Kids Navy Sandals',
  slug = 'reebok-wave-glider-iii-kids-navy-sandals',
  short_description = 'Kids'' navy outdoor sandal with dual Velcro straps and non-slip cushioned EVA sole.',
  description = 'Designed for warm-weather play and outdoor activity, the Reebok Wave Glider III kids'' sandal pairs a quick-securing Velcro synthetic upper in Navy and Sky Blue with a lightweight non-slip rubber/EVA sole.',
  materials_care = 'Upper: synthetic webbing straps with Velcro closure. Outsole: non-slip EVA/rubber. Rinse clean with fresh water and air dry.'
WHERE id = '7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid
  AND id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;


-- ============================================================================
-- 2. UPDATE VARIANT COLOUR LABELS ONLY (IDs, SKUs, SIZES & INVENTORY INTACT)
-- ============================================================================

UPDATE public.product_variants SET color = 'Black/White', color_hex = '#18181B'
WHERE product_id = 'bd557788-6ca6-4e8b-8fb3-09f8b159e6f9'::uuid AND color = 'Black/Orange';

UPDATE public.product_variants SET color = 'Navy Blue', color_hex = '#1D3557'
WHERE product_id = '4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid AND color = 'Midnight Navy';

UPDATE public.product_variants SET color = 'Puma Black/White', color_hex = '#1C1C1E'
WHERE product_id = '4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid AND color = 'Charcoal/Black';

UPDATE public.product_variants SET color = 'Dark Brown', color_hex = '#4A2C1D'
WHERE product_id = '056ad13d-e070-405e-bc99-77839ccedaf1'::uuid AND color = 'Cognac Brown';

UPDATE public.product_variants SET color = 'Black', color_hex = '#18181B'
WHERE product_id = '0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid AND color = 'Matte Black';

UPDATE public.product_variants SET color = 'White/Black', color_hex = '#F4F4F5'
WHERE product_id = '78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid AND color = 'Pearl White/Coral';

UPDATE public.product_variants SET color = 'Charcoal Black/Soft Pink', color_hex = '#27272A'
WHERE product_id = 'a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid AND color = 'Stone Grey';

UPDATE public.product_variants SET color = 'Puma White/Peyote', color_hex = '#EFECE6'
WHERE product_id = '5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid AND color = 'Cream/Sand';

UPDATE public.product_variants SET color = 'Charcoal', color_hex = '#3F434A'
WHERE product_id = 'cec8da07-0746-408f-b393-e78ff6c4e921'::uuid AND color = 'Charcoal Knit';

UPDATE public.product_variants SET color = 'Beige', color_hex = '#D8B9A3'
WHERE product_id = '8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid AND color = 'Nude Beige';

UPDATE public.product_variants SET color = 'Gold', color_hex = '#C9A25B'
WHERE product_id = 'b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid AND color = 'Champagne Gold';

UPDATE public.product_variants SET color = 'Cognac Brown', color_hex = '#9C5A34'
WHERE product_id = 'e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid AND color = 'Earth Brown';

UPDATE public.product_variants SET color = 'Royal Blue/Cloud White', color_hex = '#1D4ED8'
WHERE product_id = 'db26dd9a-33a1-48b2-80f1-b6c03e85af37'::uuid AND color = 'Cloud White/Cobalt';

UPDATE public.product_variants SET color = 'Black/Anthracite/White', color_hex = '#18181B'
WHERE product_id = 'eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid AND color = 'Slate/Orange';

UPDATE public.product_variants SET color = 'Blue/Lime', color_hex = '#2563EB'
WHERE product_id = '3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid AND color = 'Royal Blue';

UPDATE public.product_variants SET color = 'Black', color_hex = '#16161A'
WHERE product_id = 'a199cb97-e85e-46d2-9405-4942841a9e37'::uuid AND color = 'Solid Black';

UPDATE public.product_variants SET color = 'Navy/Sky Blue', color_hex = '#1E3A8A'
WHERE product_id = '7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid AND color = 'Teal/Navy';


-- ============================================================================
-- 3. CORRECT WOMEN & KIDS FOOTWEAR-TYPE CATEGORIES (KEEPING AUDIENCE LINKS)
-- ============================================================================

WITH category_fixes(product_id, old_slug, new_slug) AS (
  VALUES
    ('a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid, 'men-sports-shoes', 'women-sports-shoes'),
    ('5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid, 'men-sneakers',     'women-sneakers'),
    ('cec8da07-0746-408f-b393-e78ff6c4e921'::uuid, 'men-casual-shoes', 'women-casual-shoes'),
    ('e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid, 'men-sandals',      'women-sandals'),
    ('db26dd9a-33a1-48b2-80f1-b6c03e85af37'::uuid, 'men-sneakers',     'kids-sneakers'),
    ('eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid, 'men-sports-shoes', 'kids-sports-shoes'),
    ('3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid, 'men-casual-shoes', 'kids-casual-shoes'),
    ('7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid, 'men-sandals',      'kids-sandals')
),
deleted_wrong AS (
  DELETE FROM public.product_categories pc
  USING category_fixes cf
  JOIN public.categories c_old ON c_old.slug = cf.old_slug
  WHERE pc.product_id = cf.product_id
    AND pc.category_id = c_old.id
    AND pc.product_id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid
)
INSERT INTO public.product_categories (product_id, category_id)
SELECT cf.product_id, c_new.id
FROM category_fixes cf
JOIN public.categories c_new ON c_new.slug = cf.new_slug
ON CONFLICT (product_id, category_id) DO NOTHING;


-- ============================================================================
-- 4. SYNC PRODUCT_IMAGES (PRESERVE #01 5 IMAGES, REMOVE LEFTOVER DEMO ROWS,
--    INSERT/UPDATE 73 VERIFIED MULTI-ANGLE IMAGES FOR #02-#20)
-- ============================================================================

-- #01 Nike Air Max SC: preserve all 5 existing images; normalize colour label only
UPDATE public.product_images
SET color = 'Black/White'
WHERE product_id = 'bd557788-6ca6-4e8b-8fb3-09f8b159e6f9'::uuid
  AND (color IS NULL OR color IN ('Black/Orange', 'Black/White'));

-- #02-#20: remove any leftover DB rows pointing to 'products/demo/%' (does NOT touch Storage objects
-- and preserves any legitimate non-demo manually added rows)
DELETE FROM public.product_images
WHERE product_id IN (
  '4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid,
  '4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid,
  'ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid,
  'e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid,
  '41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid,
  '056ad13d-e070-405e-bc99-77839ccedaf1'::uuid,
  '0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid,
  '78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid,
  'a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid,
  '5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid,
  'cec8da07-0746-408f-b393-e78ff6c4e921'::uuid,
  '8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid,
  'b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid,
  'e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid,
  'db26dd9a-33a1-48b2-80f1-b6c03e85af37'::uuid,
  'eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid,
  '3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid,
  'a199cb97-e85e-46d2-9405-4942841a9e37'::uuid,
  '7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid
)
  AND storage_path LIKE 'products/demo/%';

-- Idempotent upsert of the 73 verified gallery images (#02-#15 & #17-#20 = 4 views each; #16 = 1 view)
DO $$
DECLARE
  rec record;
  v_img_id uuid;
  v_has_custom_primary boolean;
  v_effective_primary boolean;
BEGIN
  FOR rec IN
    SELECT * FROM (
      VALUES
        -- #02 Adidas Duramo SL M Running Shoes (IE9694)
        ('4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid, 'products/real/adidas-duramo-sl-m-ie9694-1.jpg', 'Adidas Duramo SL M Men''s Navy Blue Running Shoes (IE9694) - pair three-quarter view', 'Navy Blue', 0, true),
        ('4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid, 'products/real/adidas-duramo-sl-m-ie9694-2.jpg', 'Adidas Duramo SL M Men''s Navy Blue Running Shoes (IE9694) - lateral profile',         'Navy Blue', 1, false),
        ('4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid, 'products/real/adidas-duramo-sl-m-ie9694-3.jpg', 'Adidas Duramo SL M Men''s Navy Blue Running Shoes (IE9694) - top-down view',           'Navy Blue', 2, false),
        ('4306f33a-277b-4fc6-978b-951d4b41fdf9'::uuid, 'products/real/adidas-duramo-sl-m-ie9694-4.jpg', 'Adidas Duramo SL M Men''s Navy Blue Running Shoes (IE9694) - outsole traction view',   'Navy Blue', 3, false),

        -- #03 PUMA Rebound Sneakers (392326_01)
        ('4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid, 'products/real/puma-rebound-sneakers-392326-01-1.jpg', 'PUMA Rebound Sneakers (392326_01) Black/White - lateral side view',   'Puma Black/White', 0, true),
        ('4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid, 'products/real/puma-rebound-sneakers-392326-01-2.jpg', 'PUMA Rebound Sneakers (392326_01) Black/White - pair front angle',    'Puma Black/White', 1, false),
        ('4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid, 'products/real/puma-rebound-sneakers-392326-01-3.jpg', 'PUMA Rebound Sneakers (392326_01) Black/White - rear heel view',      'Puma Black/White', 2, false),
        ('4d7d8e5c-17d3-417e-8413-0690290fe510'::uuid, 'products/real/puma-rebound-sneakers-392326-01-4.jpg', 'PUMA Rebound Sneakers (392326_01) Black/White - top and sole view',   'Puma Black/White', 3, false),

        -- #04 Campus OG-05 Men's Olive Sneakers
        ('ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid, 'products/real/campus-og-05-olive-sneakers-1.jpg', 'Campus OG-05 Men''s Olive Sneakers - pair hero angle', 'Olive Green', 0, true),
        ('ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid, 'products/real/campus-og-05-olive-sneakers-2.jpg', 'Campus OG-05 Men''s Olive Sneakers - pair three-quarter studio view', 'Olive Green', 1, false),
        ('ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid, 'products/real/campus-og-05-olive-sneakers-3.jpg', 'Campus OG-05 Men''s Olive Sneakers - lateral profile', 'Olive Green', 2, false),
        ('ae180816-beb8-446d-9c0a-505e354cd6ec'::uuid, 'products/real/campus-og-05-olive-sneakers-4.jpg', 'Campus OG-05 Men''s Olive Sneakers - rear heel pair view', 'Olive Green', 3, false),

        -- #05 Bata Black Leather Derby Formal Shoes (8546527)
        ('e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid, 'products/real/bata-black-leather-derby-8546527-1.jpg', 'Bata Black Leather Derby Formal Shoes (8546527) - side profile',        'Classic Black', 0, true),
        ('e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid, 'products/real/bata-black-leather-derby-8546527-2.jpg', 'Bata Black Leather Derby Formal Shoes (8546527) - three-quarter view', 'Classic Black', 1, false),
        ('e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid, 'products/real/bata-black-leather-derby-8546527-3.jpg', 'Bata Black Leather Derby Formal Shoes (8546527) - front toe view',     'Classic Black', 2, false),
        ('e8fc62dd-0db0-4b72-8b0d-7e345a017e70'::uuid, 'products/real/bata-black-leather-derby-8546527-4.jpg', 'Bata Black Leather Derby Formal Shoes (8546527) - rear heel view',     'Classic Black', 3, false),

        -- #06 Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z)
        ('41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid, 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-1.webp', 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z) - side profile',          'Camel Tan', 0, true),
        ('41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid, 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-2.webp', 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z) - pair three-quarter',    'Camel Tan', 1, false),
        ('41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid, 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-3.webp', 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z) - top-down pair view',    'Camel Tan', 2, false),
        ('41c97d11-9c06-40cb-8863-1ceac18e9abd'::uuid, 'products/real/woodland-camel-ankle-boots-fgc0v70r7981z-4.webp', 'Woodland Camel Nubuck Ankle Boots (FGC0V70R7981Z) - rear heel angle',       'Camel Tan', 3, false),

        -- #07 Hush Puppies by Bata Dark Brown Leather Loafers (8554924)
        ('056ad13d-e070-405e-bc99-77839ccedaf1'::uuid, 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-1.jpg', 'Hush Puppies by Bata Dark Brown Loafers (8554924) - side profile',        'Dark Brown', 0, true),
        ('056ad13d-e070-405e-bc99-77839ccedaf1'::uuid, 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-2.jpg', 'Hush Puppies by Bata Dark Brown Loafers (8554924) - three-quarter view',  'Dark Brown', 1, false),
        ('056ad13d-e070-405e-bc99-77839ccedaf1'::uuid, 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-3.jpg', 'Hush Puppies by Bata Dark Brown Loafers (8554924) - front view',          'Dark Brown', 2, false),
        ('056ad13d-e070-405e-bc99-77839ccedaf1'::uuid, 'products/real/hush-puppies-bata-dark-brown-loafers-8554924-4.jpg', 'Hush Puppies by Bata Dark Brown Loafers (8554924) - rear heel view',      'Dark Brown', 3, false),

        -- #08 Skechers GO WALK Arch Fit 2.0 Casual Sliders (229392-BBK)
        ('0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid, 'products/real/skechers-go-walk-arch-fit-sliders-229392-1.jpg', 'Skechers GO WALK Arch Fit 2.0 Black Sliders (229392-BBK) - three-quarter view', 'Black', 0, true),
        ('0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid, 'products/real/skechers-go-walk-arch-fit-sliders-229392-2.jpg', 'Skechers GO WALK Arch Fit 2.0 Black Sliders (229392-BBK) - top footbed view',   'Black', 1, false),
        ('0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid, 'products/real/skechers-go-walk-arch-fit-sliders-229392-3.jpg', 'Skechers GO WALK Arch Fit 2.0 Black Sliders (229392-BBK) - outsole view',       'Black', 2, false),
        ('0b327087-e8f6-4b1f-bd4f-1ee093a381bd'::uuid, 'products/real/skechers-go-walk-arch-fit-sliders-229392-4.jpg', 'Skechers GO WALK Arch Fit 2.0 Black Sliders (229392-BBK) - side profile',       'Black', 3, false),

        -- #09 Nike Revolution 7 Women's Road Running Shoes (FB2208-101)
        ('78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid, 'products/real/nike-revolution-7-women-fb2208-101-1.jpg', 'Nike Revolution 7 Women''s White/Black (FB2208-101) - pair three-quarter view', 'White/Black', 0, true),
        ('78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid, 'products/real/nike-revolution-7-women-fb2208-101-2.jpg', 'Nike Revolution 7 Women''s White/Black (FB2208-101) - side profile',            'White/Black', 1, false),
        ('78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid, 'products/real/nike-revolution-7-women-fb2208-101-3.jpg', 'Nike Revolution 7 Women''s White/Black (FB2208-101) - rear heel pair view',     'White/Black', 2, false),
        ('78ebbdc6-c088-4547-8c83-dbceb6b55c77'::uuid, 'products/real/nike-revolution-7-women-fb2208-101-4.jpg', 'Nike Revolution 7 Women''s White/Black (FB2208-101) - top-down pair view',      'White/Black', 3, false),

        -- #10 Reebok Women's Flexagon Energy TR 4 Training Shoes
        ('a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid, 'products/real/reebok-women-flexagon-energy-tr-4-1.jpg', 'Reebok Women''s Flexagon Energy TR 4 - lateral profile',            'Charcoal Black/Soft Pink', 0, true),
        ('a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid, 'products/real/reebok-women-flexagon-energy-tr-4-2.jpg', 'Reebok Women''s Flexagon Energy TR 4 - heel three-quarter view',    'Charcoal Black/Soft Pink', 1, false),
        ('a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid, 'products/real/reebok-women-flexagon-energy-tr-4-3.jpg', 'Reebok Women''s Flexagon Energy TR 4 - front three-quarter view',   'Charcoal Black/Soft Pink', 2, false),
        ('a276772f-fd33-4bb5-bd4b-4d791ac7f6f5'::uuid, 'products/real/reebok-women-flexagon-energy-tr-4-4.jpg', 'Reebok Women''s Flexagon Energy TR 4 - top and outsole view',       'Charcoal Black/Soft Pink', 3, false),

        -- #11 PUMA Mayze Leather Women's Sneakers (381983_02)
        ('5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid, 'products/real/puma-mayze-leather-women-381983-02-1.jpg', 'PUMA Mayze Leather Women''s White/Peyote (381983_02) - side profile',        'Puma White/Peyote', 0, true),
        ('5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid, 'products/real/puma-mayze-leather-women-381983-02-2.jpg', 'PUMA Mayze Leather Women''s White/Peyote (381983_02) - pair front angle',    'Puma White/Peyote', 1, false),
        ('5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid, 'products/real/puma-mayze-leather-women-381983-02-3.jpg', 'PUMA Mayze Leather Women''s White/Peyote (381983_02) - rear heel pair view', 'Puma White/Peyote', 2, false),
        ('5fffea91-47c6-4d57-ada3-0e0dead7190b'::uuid, 'products/real/puma-mayze-leather-women-381983-02-4.jpg', 'PUMA Mayze Leather Women''s White/Peyote (381983_02) - outsole view',        'Puma White/Peyote', 3, false),

        -- #12 Skechers GO WALK Joy Ecstatic Charcoal Walking Shoes (124094-CHAR)
        ('cec8da07-0746-408f-b393-e78ff6c4e921'::uuid, 'products/real/skechers-go-walk-joy-ecstatic-124094-1.jpg', 'Skechers GO WALK Joy Ecstatic Charcoal (124094-CHAR) - three-quarter view', 'Charcoal', 0, true),
        ('cec8da07-0746-408f-b393-e78ff6c4e921'::uuid, 'products/real/skechers-go-walk-joy-ecstatic-124094-2.jpg', 'Skechers GO WALK Joy Ecstatic Charcoal (124094-CHAR) - top-down view',      'Charcoal', 1, false),
        ('cec8da07-0746-408f-b393-e78ff6c4e921'::uuid, 'products/real/skechers-go-walk-joy-ecstatic-124094-3.jpg', 'Skechers GO WALK Joy Ecstatic Charcoal (124094-CHAR) - outsole view',       'Charcoal', 2, false),
        ('cec8da07-0746-408f-b393-e78ff6c4e921'::uuid, 'products/real/skechers-go-walk-joy-ecstatic-124094-4.jpg', 'Skechers GO WALK Joy Ecstatic Charcoal (124094-CHAR) - medial side view',   'Charcoal', 3, false),

        -- #13 Bata Comfit Beige Ballerinas For Women (5518154)
        ('8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid, 'products/real/bata-comfit-beige-ballerinas-5518154-1.jpg', 'Bata Comfit Beige Ballerinas For Women (5518154) - side profile',        'Beige', 0, true),
        ('8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid, 'products/real/bata-comfit-beige-ballerinas-5518154-2.jpg', 'Bata Comfit Beige Ballerinas For Women (5518154) - three-quarter view',  'Beige', 1, false),
        ('8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid, 'products/real/bata-comfit-beige-ballerinas-5518154-3.jpg', 'Bata Comfit Beige Ballerinas For Women (5518154) - front toe view',      'Beige', 2, false),
        ('8ca357bb-03b8-4463-a307-dcdd4075b885'::uuid, 'products/real/bata-comfit-beige-ballerinas-5518154-4.jpg', 'Bata Comfit Beige Ballerinas For Women (5518154) - rear heel view',      'Beige', 3, false),

        -- #14 Bata Red Label Gold Embellished Block Heel Sandals (6698512)
        ('b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid, 'products/real/bata-red-label-gold-heels-6698512-1.jpg', 'Bata Red Label Gold Block Heel Sandals (6698512) - side profile',        'Gold', 0, true),
        ('b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid, 'products/real/bata-red-label-gold-heels-6698512-2.jpg', 'Bata Red Label Gold Block Heel Sandals (6698512) - three-quarter view',  'Gold', 1, false),
        ('b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid, 'products/real/bata-red-label-gold-heels-6698512-3.jpg', 'Bata Red Label Gold Block Heel Sandals (6698512) - front strap view',    'Gold', 2, false),
        ('b1cbec9d-c0f7-488e-8754-27fa8c495059'::uuid, 'products/real/bata-red-label-gold-heels-6698512-4.jpg', 'Bata Red Label Gold Block Heel Sandals (6698512) - rear heel view',      'Gold', 3, false),

        -- #15 Woodland Cognac Leather Sandals For Women (FLC0220AU242A)
        ('e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid, 'products/real/woodland-cognac-women-sandals-flc0220au242a-1.webp', 'Woodland Cognac Sandals For Women (FLC0220AU242A) - side profile',       'Cognac Brown', 0, true),
        ('e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid, 'products/real/woodland-cognac-women-sandals-flc0220au242a-2.webp', 'Woodland Cognac Sandals For Women (FLC0220AU242A) - pair front angle',   'Cognac Brown', 1, false),
        ('e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid, 'products/real/woodland-cognac-women-sandals-flc0220au242a-3.webp', 'Woodland Cognac Sandals For Women (FLC0220AU242A) - sole & heel pair',   'Cognac Brown', 2, false),
        ('e6912f44-0bb5-4b4a-8987-098fc2b914c0'::uuid, 'products/real/woodland-cognac-women-sandals-flc0220au242a-4.webp', 'Woodland Cognac Sandals For Women (FLC0220AU242A) - top-down pair view', 'Cognac Brown', 3, false),

        -- #16 Adidas Tensaur Sport 2.0 CF Kids Shoes (JL3194) — 1 verified image
        ('db26dd9a-33a1-48b2-80f1-b6c03e85af37'::uuid, 'products/real/adidas-tensaur-sport-2-0-cf-kids-jl3194-1.jpg', 'Adidas Tensaur Sport 2.0 CF Kids Royal Blue/White (JL3194) - lateral profile', 'Royal Blue/Cloud White', 0, true),

        -- #17 Nike Star Runner 4 NN Kids Running Shoes (DX7615-001)
        ('eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid, 'products/real/nike-star-runner-4-nn-kids-dx7615-001-1.jpg', 'Nike Star Runner 4 NN Kids Black (DX7615-001) - pair three-quarter view', 'Black/Anthracite/White', 0, true),
        ('eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid, 'products/real/nike-star-runner-4-nn-kids-dx7615-001-2.jpg', 'Nike Star Runner 4 NN Kids Black (DX7615-001) - lateral profile',         'Black/Anthracite/White', 1, false),
        ('eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid, 'products/real/nike-star-runner-4-nn-kids-dx7615-001-3.jpg', 'Nike Star Runner 4 NN Kids Black (DX7615-001) - medial profile',          'Black/Anthracite/White', 2, false),
        ('eff8142f-0dbb-433a-ac95-78d8e85555d9'::uuid, 'products/real/nike-star-runner-4-nn-kids-dx7615-001-4.jpg', 'Nike Star Runner 4 NN Kids Black (DX7615-001) - rear heel pair view',     'Black/Anthracite/White', 3, false),

        -- #18 Campus SAGE K Blue Kids Walking Shoes
        ('3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid, 'products/real/campus-sage-k-blue-kids-walking-shoes-1.jpg', 'Campus SAGE K Blue Kids Walking Shoes - pair hero angle',    'Blue/Lime', 0, true),
        ('3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid, 'products/real/campus-sage-k-blue-kids-walking-shoes-2.jpg', 'Campus SAGE K Blue Kids Walking Shoes - side profile',       'Blue/Lime', 1, false),
        ('3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid, 'products/real/campus-sage-k-blue-kids-walking-shoes-3.jpg', 'Campus SAGE K Blue Kids Walking Shoes - raised angle',       'Blue/Lime', 2, false),
        ('3aa831ff-e03a-43c8-905d-597038ca4be5'::uuid, 'products/real/campus-sage-k-blue-kids-walking-shoes-4.jpg', 'Campus SAGE K Blue Kids Walking Shoes - outsole sole view',  'Blue/Lime', 3, false),

        -- #19 Campus CS-26101V Black Kids Velcro School Shoes
        ('a199cb97-e85e-46d2-9405-4942841a9e37'::uuid, 'products/real/campus-cs-26101v-black-kids-school-shoes-1.jpg', 'Campus CS-26101V Black Kids School Shoes - pair hero angle',   'Black', 0, true),
        ('a199cb97-e85e-46d2-9405-4942841a9e37'::uuid, 'products/real/campus-cs-26101v-black-kids-school-shoes-2.jpg', 'Campus CS-26101V Black Kids School Shoes - side profile',      'Black', 1, false),
        ('a199cb97-e85e-46d2-9405-4942841a9e37'::uuid, 'products/real/campus-cs-26101v-black-kids-school-shoes-3.jpg', 'Campus CS-26101V Black Kids School Shoes - top Velcro strap view', 'Black', 2, false),
        ('a199cb97-e85e-46d2-9405-4942841a9e37'::uuid, 'products/real/campus-cs-26101v-black-kids-school-shoes-4.jpg', 'Campus CS-26101V Black Kids School Shoes - outsole traction view', 'Black', 3, false),

        -- #20 Reebok Wave Glider III Kids Navy Sandals
        ('7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid, 'products/real/reebok-wave-glider-iii-kids-navy-sandals-1.jpg', 'Reebok Wave Glider III Kids Navy Sandals - pair top & side view', 'Navy/Sky Blue', 0, true),
        ('7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid, 'products/real/reebok-wave-glider-iii-kids-navy-sandals-2.jpg', 'Reebok Wave Glider III Kids Navy Sandals - lateral profile',      'Navy/Sky Blue', 1, false),
        ('7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid, 'products/real/reebok-wave-glider-iii-kids-navy-sandals-3.jpg', 'Reebok Wave Glider III Kids Navy Sandals - outsole view',         'Navy/Sky Blue', 2, false),
        ('7fe77ee7-10ca-4a74-81bd-83fb33bf3e7d'::uuid, 'products/real/reebok-wave-glider-iii-kids-navy-sandals-4.jpg', 'Reebok Wave Glider III Kids Navy Sandals - heel strap close-up',  'Navy/Sky Blue', 3, false)
    ) AS t(pid, new_path, new_alt, new_color, new_sort, want_primary)
  LOOP
    -- Preserve any legitimate custom primary image that is neither products/demo/ nor products/real/
    SELECT EXISTS (
      SELECT 1 FROM public.product_images pi_ext
      WHERE pi_ext.product_id = rec.pid
        AND pi_ext.is_primary = true
        AND pi_ext.storage_path NOT LIKE 'products/demo/%'
        AND pi_ext.storage_path NOT LIKE 'products/real/%'
    ) INTO v_has_custom_primary;

    v_effective_primary := rec.want_primary AND NOT v_has_custom_primary;

    SELECT id INTO v_img_id
    FROM public.product_images
    WHERE product_id = rec.pid AND storage_path = rec.new_path
    LIMIT 1;

    IF v_img_id IS NOT NULL THEN
      UPDATE public.product_images
      SET alt_text   = rec.new_alt,
          color      = rec.new_color,
          sort_order = rec.new_sort,
          is_primary = v_effective_primary
      WHERE id = v_img_id;
    ELSE
      INSERT INTO public.product_images (product_id, storage_path, alt_text, color, sort_order, is_primary)
      VALUES (rec.pid, rec.new_path, rec.new_alt, rec.new_color, rec.new_sort, v_effective_primary);
    END IF;
  END LOOP;
END $$;

COMMIT;


-- ============================================================================
-- 5. POST-EXECUTION VALIDATION QUERIES (READ-ONLY, JOIN-SAFE CTEs)
-- ============================================================================

-- A. Confirm total products = 21, 0 remaining '*-demo' slugs, and Adidas Grand Court 2.0 is intact
SELECT count(*) AS total_products,
       count(*) FILTER (WHERE slug LIKE '%-demo') AS remaining_demo_slugs,
       count(*) FILTER (WHERE id = '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid AND slug = 'adidas-grand-court-2-0-id4468') AS manual_product_intact
FROM public.products;

-- B. Join-safe CTE report of all 20 replaced products, exact image counts, variant counts & exact total stock
WITH cat_agg AS (
  SELECT pc.product_id,
         string_agg(DISTINCT c.slug, ', ' ORDER BY c.slug) AS categories
  FROM public.product_categories pc
  JOIN public.categories c ON c.id = pc.category_id
  GROUP BY pc.product_id
),
img_agg AS (
  SELECT pi.product_id,
         count(*) AS image_count,
         count(*) FILTER (WHERE pi.storage_path LIKE 'products/demo/%') AS leftover_demo_images,
         max(pi.storage_path) FILTER (WHERE pi.is_primary) AS primary_image_path
  FROM public.product_images pi
  GROUP BY pi.product_id
),
var_agg AS (
  SELECT pv.product_id,
         count(DISTINCT pv.id) AS variant_count,
         COALESCE(sum(i.quantity), 0) AS total_stock
  FROM public.product_variants pv
  LEFT JOIN public.inventory i ON i.variant_id = pv.id
  GROUP BY pv.product_id
)
SELECT p.id,
       b.name AS brand,
       p.name,
       p.slug,
       p.status,
       p.mrp,
       p.selling_price,
       COALESCE(ca.categories, '') AS categories,
       COALESCE(ia.image_count, 0) AS image_count,
       COALESCE(ia.leftover_demo_images, 0) AS leftover_demo_images,
       ia.primary_image_path,
       COALESCE(va.variant_count, 0) AS variant_count,
       COALESCE(va.total_stock, 0) AS total_stock
FROM public.products p
JOIN public.brands b ON b.id = p.brand_id
LEFT JOIN cat_agg ca ON ca.product_id = p.id
LEFT JOIN img_agg ia ON ia.product_id = p.id
LEFT JOIN var_agg va ON va.product_id = p.id
WHERE p.id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid
ORDER BY b.name, p.name;

-- C. Confirm ZERO remaining Women/Kids products have men-* category links
SELECT p.slug, c_aud.slug AS audience, c_type.slug AS type_category
FROM public.products p
JOIN public.product_categories pc1 ON pc1.product_id = p.id
JOIN public.categories c_aud ON c_aud.id = pc1.category_id AND c_aud.slug IN ('women', 'kids')
JOIN public.product_categories pc2 ON pc2.product_id = p.id
JOIN public.categories c_type ON c_type.id = pc2.category_id AND c_type.slug LIKE 'men-%';

-- D. Confirm all 85 replaced variants retain SKUs and inventory rows (0 orphans)
SELECT count(*) AS non_manual_variants,
       count(i.id) AS inventory_rows,
       COALESCE(sum(i.quantity), 0) AS total_units
FROM public.product_variants pv
LEFT JOIN public.inventory i ON i.variant_id = pv.id
WHERE pv.product_id <> '7b6df3b5-02b5-43c1-a65b-5ba32f51103e'::uuid;

-- E. Confirm ZERO leftover 'products/demo/%' rows remain in public.product_images across the catalog
SELECT count(*) AS leftover_demo_image_rows
FROM public.product_images
WHERE storage_path LIKE 'products/demo/%';
