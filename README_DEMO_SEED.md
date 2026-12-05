# STRIDE STUDIO — Demo Catalogue Seed Guide

This guide explains how to upload the 20 generated demo footwear images to Supabase Storage and seed the 20 demo products, 85 SKU variants, inventory records, and initial stock movements into PostgreSQL without modifying your schema or overwriting existing data (including your manually added Adidas product).

---

## 1. Generated Files

| Artifact | Purpose |
| --- | --- |
| [demo_catalogue_seed.sql](file:///C:/project/demo_catalogue_seed.sql) | Idempotent transactional SQL script (`BEGIN; ... COMMIT;`) seeding 20 demo products, category/collection mappings, image metadata, 85 variants, inventory rows, and initial `stock_movements`. |
| [demo_catalogue_manifest.csv](file:///C:/project/demo_catalogue_manifest.csv) | Summary table of all 20 products (brand, categories, collection, slug, MRP, selling price, variant counts, stock totals, Storage paths). |
| [demo_image_upload_manifest.csv](file:///C:/project/demo_image_upload_manifest.csv) | Exact local-to-Storage upload map for every image (`catalog-media` bucket, `products/demo/<slug>.jpg`, `alt_text`, `is_primary`, `sort_order`). |
| `seed_assets/products/` | 20 unbranded `1024×1024` studio JPEG footwear images on `#F4F4F6` neutral backgrounds (`< 5 MB` each). |

> **Note on Demo Assets & Imagery:** All 20 products are explicitly labeled as `(Demo)` entries in both name and description and do not claim to be official manufacturer releases. Because the AI image-generation subagent quota was exhausted (`429`), the 20 images in `seed_assets/products/` were generated locally as clean, unbranded `1024×1024` studio footwear JPEG renders with zero brand logos or watermarks. You can replace any image anytime via the Admin Panel (**Products → Edit → Images**).

---

## 2. Correct Execution Order

Run these steps in order—do **not** skip Step 1 or run SQL assuming SQL uploads image files.

### Step 1 — Prerequisites
1. Confirm [database_setup.sql](file:///C:/project/database_setup.sql) has already been executed in your Supabase project.
2. Confirm the public Storage bucket `catalog-media` exists (**Storage → Buckets → `catalog-media`**).

### Step 2 — Upload Product Images to Supabase Storage (`catalog-media`)
Writing `storage_path` in PostgreSQL does **not** upload the binary JPEG file. Upload the 20 images first so the Admin Panel renders previews immediately after the SQL seed runs:

1. Open **Supabase Dashboard → Storage → `catalog-media`**.
2. Click **Create folder** and create `products`.
3. Open `products/`, click **Create folder**, and create `demo`.
4. Open `products/demo/`, click **Upload files**, and select all **20 `.jpg` files** from `C:\project\seed_assets\products\`.
5. Verify each uploaded object path matches [demo_image_upload_manifest.csv](file:///C:/project/demo_image_upload_manifest.csv):
   `products/demo/<product-slug>.jpg` (for example, `products/demo/nike-stride-urban-air-sneaker-demo.jpg`).

*(Optional alternative: if you prefer uploading via Admin UI or Supabase CLI with your own local credentials, ensure the final object key inside `catalog-media` is `products/demo/<filename>.jpg`.)*

### Step 3 — Execute `demo_catalogue_seed.sql`
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Open [demo_catalogue_seed.sql](file:///C:/project/demo_catalogue_seed.sql), copy the full contents, and paste into the editor.
3. Click **Run** once.
4. Confirm the transaction commits without errors.
   * **Safe to re-run:** Existing brands, categories, collections, and manually created products (including your existing Adidas product) are preserved via `WHERE NOT EXISTS` and `ON CONFLICT DO NOTHING` guards.
   * **Trigger-safe:** Demo products are inserted as `'draft'`, linked to their active variants/inventory, and then transitioned to `'active'` to satisfy `trg_products_require_active_variant`.

### Step 4 — Verify in SQL Editor & Admin Panel
Run these queries in **Supabase SQL Editor** (also included at the bottom of `demo_catalogue_seed.sql`):

```sql
-- 1. Confirm product counts (existing manual products + 20 demo products)
SELECT count(*) AS total_products,
       count(*) FILTER (WHERE status = 'active') AS active_products
FROM public.products;

-- 2. Inspect each seeded demo product, variant count, and total stock
SELECT p.slug,
       p.status,
       p.mrp,
       p.selling_price,
       count(DISTINCT pv.id) AS variants,
       COALESCE(sum(i.quantity), 0) AS total_stock
FROM public.products p
LEFT JOIN public.product_variants pv ON pv.product_id = p.id
LEFT JOIN public.inventory i ON i.variant_id = pv.id
WHERE p.slug LIKE '%-demo'
GROUP BY p.id, p.slug, p.status, p.mrp, p.selling_price
ORDER BY p.slug;

-- 3. Confirm every variant has an inventory row and initial stock movement
SELECT count(*) AS demo_variants,
       count(i.id) AS inventory_rows
FROM public.product_variants pv
LEFT JOIN public.inventory i ON i.variant_id = pv.id
WHERE pv.sku LIKE 'SS-DM-%';
```

Then open your local STRIDE STUDIO Admin Panel (`http://localhost:5173`), sign in, and check:
* **Dashboard:** Updated product, brand, category, and low-stock counts (4 demo variants intentionally start at 3–4 units to verify low-stock indicators).
* **Products:** All 20 demo items + your existing Adidas product visible with thumbnails, prices, and variants.
* **Inventory & Movements:** All 85 demo variant SKUs with initial `stock_movements` audit entries.
