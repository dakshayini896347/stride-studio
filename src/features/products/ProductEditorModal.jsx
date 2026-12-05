import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Star, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { normalizeSupabaseError } from '../../lib/supabase/errors';
import {
  deleteCatalogImage,
  getCatalogMediaUrl,
  uploadCatalogImage,
  validateImageFile,
} from '../../lib/supabase/storage';
import { useToast } from '../../hooks/useToast';
import { Modal } from '../../components/Modal';
import { slugify } from '../../utils/formatters';
import { validatePricePair, validateSku, validateSlug } from '../../utils/validators';
import { recordAdminActivity } from '../../utils/activityLogger';

const EMPTY_FORM = {
  name: '',
  slug: '',
  brand_id: '',
  short_description: '',
  description: '',
  materials_care: '',
  mrp: '',
  selling_price: '',
  hsn_code: '',
  tax_class_id: '',
  status: 'draft',
  is_featured: false,
  is_trending: false,
  is_best_seller: false,
};

export function ProductEditorModal({
  open,
  onClose,
  productId,
  brands,
  categories,
  collections,
  suppliers,
  taxClasses,
  onSaved,
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('details'); // details | taxonomy | images | variants
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState([]);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState([]);
  const [supplierLinks, setSupplierLinks] = useState([]);

  // Images state (for existing product or staged files for new product)
  const [images, setImages] = useState([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  // Variants state
  const [variants, setVariants] = useState([]);
  const [newVariant, setNewVariant] = useState({
    sku: '',
    size: '',
    color: '',
    color_hex: '#0C0C0E',
    barcode: '',
    mrp_override: '',
    selling_price_override: '',
    initial_stock: '0',
    is_active: true,
  });

  useEffect(() => {
    if (!open) return;
    setActiveTab('details');

    if (!productId) {
      setForm({
        ...EMPTY_FORM,
        brand_id: brands[0]?.id || '',
      });
      setSelectedCategoryIds([]);
      setSelectedCollectionIds([]);
      setSupplierLinks([]);
      setImages([]);
      setVariants([]);
      return;
    }

    let active = true;
    async function loadProduct() {
      setLoading(true);
      try {
        const [prodRes, catRes, colRes, supRes, imgRes, varRes] = await Promise.all([
          supabase.from('products').select('*').eq('id', productId).single(),
          supabase.from('product_categories').select('category_id').eq('product_id', productId),
          supabase.from('product_collections').select('collection_id').eq('product_id', productId),
          supabase.from('product_suppliers').select('*').eq('product_id', productId),
          supabase
            .from('product_images')
            .select('*')
            .eq('product_id', productId)
            .order('sort_order', { ascending: true }),
          supabase
            .from('product_variants')
            .select('*, inventory(quantity, low_stock_threshold)')
            .eq('product_id', productId)
            .order('created_at', { ascending: true }),
        ]);

        if (!active) return;
        const firstErr =
          prodRes.error ||
          catRes.error ||
          colRes.error ||
          supRes.error ||
          imgRes.error ||
          varRes.error;
        if (firstErr) throw firstErr;

        const p = prodRes.data;
        setForm({
          name: p.name || '',
          slug: p.slug || '',
          brand_id: p.brand_id || '',
          short_description: p.short_description || '',
          description: p.description || '',
          materials_care: p.materials_care || '',
          mrp: String(p.mrp ?? ''),
          selling_price: String(p.selling_price ?? ''),
          hsn_code: p.hsn_code || '',
          tax_class_id: p.tax_class_id || '',
          status: p.status || 'draft',
          is_featured: Boolean(p.is_featured),
          is_trending: Boolean(p.is_trending),
          is_best_seller: Boolean(p.is_best_seller),
        });
        setSelectedCategoryIds((catRes.data || []).map((r) => r.category_id));
        setSelectedCollectionIds((colRes.data || []).map((r) => r.collection_id));
        setSupplierLinks(supRes.data || []);
        setImages(imgRes.data || []);
        setVariants(varRes.data || []);
      } catch (err) {
        showToast(normalizeSupabaseError(err, 'Failed to load product details.'), 'error');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProduct();
    return () => {
      active = false;
    };
  }, [open, productId, brands, showToast]);

  function toggleSelection(list, setList, id) {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  function addSupplierRow() {
    if (suppliers.length === 0) {
      showToast('Add an internal supplier in Suppliers first.', 'warning');
      return;
    }
    const unused = suppliers.find((s) => !supplierLinks.some((l) => l.supplier_id === s.id));
    if (!unused) {
      showToast('All active suppliers are already linked.', 'info');
      return;
    }
    setSupplierLinks((prev) => [
      ...prev,
      {
        supplier_id: unused.id,
        supplier_product_code: '',
        cost_price: '',
        is_primary: prev.length === 0,
      },
    ]);
  }

  async function handleImageUpload(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    for (const f of files) {
      const err = validateImageFile(f);
      if (err) {
        showToast(`${f.name}: ${err}`, 'error');
        return;
      }
    }

    setUploadingImages(true);
    try {
      const folder = productId ? `products/${productId}` : 'products/temp';
      const nextImages = [...images];
      for (const file of files) {
        const storagePath = await uploadCatalogImage(file, folder);
        const isFirst = nextImages.length === 0;
        if (productId) {
          const { data: inserted, error: iErr } = await supabase
            .from('product_images')
            .insert({
              product_id: productId,
              storage_path: storagePath,
              alt_text: form.name || file.name,
              sort_order: nextImages.length,
              is_primary: isFirst,
            })
            .select('*')
            .single();
          if (iErr) throw iErr;
          nextImages.push(inserted);
        } else {
          nextImages.push({
            id: `temp-${Date.now()}-${Math.random()}`,
            storage_path: storagePath,
            alt_text: form.name || file.name,
            color: '',
            sort_order: nextImages.length,
            is_primary: isFirst,
            _isTemp: true,
          });
        }
      }
      setImages(nextImages);
      showToast(`${files.length} image(s) uploaded.`, 'success');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Image upload failed.'), 'error');
    } finally {
      setUploadingImages(false);
    }
  }

  async function setPrimaryImage(targetIndex) {
    const updated = images.map((img, idx) => ({ ...img, is_primary: idx === targetIndex }));
    setImages(updated);
    if (productId) {
      try {
        await supabase
          .from('product_images')
          .update({ is_primary: false })
          .eq('product_id', productId);
        const target = updated[targetIndex];
        if (target?.id) {
          await supabase
            .from('product_images')
            .update({ is_primary: true })
            .eq('id', target.id);
        }
        showToast('Primary image updated.', 'success');
      } catch (err) {
        showToast(normalizeSupabaseError(err, 'Failed to update primary image.'), 'error');
      }
    }
  }

  async function moveImage(index, direction) {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= images.length) return;
    const copy = [...images];
    const temp = copy[index];
    copy[index] = copy[swapIdx];
    copy[swapIdx] = temp;
    const reindexed = copy.map((img, i) => ({ ...img, sort_order: i }));
    setImages(reindexed);

    if (productId) {
      try {
        await Promise.all(
          reindexed.map((img) =>
            supabase.from('product_images').update({ sort_order: img.sort_order }).eq('id', img.id)
          )
        );
      } catch (err) {
        showToast(normalizeSupabaseError(err, 'Failed to reorder images.'), 'error');
      }
    }
  }

  async function removeImage(index) {
    const img = images[index];
    if (!img) return;
    try {
      if (productId && !img._isTemp) {
        const { error: dErr } = await supabase.from('product_images').delete().eq('id', img.id);
        if (dErr) throw dErr;
      }
      await deleteCatalogImage(img.storage_path);
      const remaining = images
        .filter((_, idx) => idx !== index)
        .map((item, i) => ({ ...item, sort_order: i }));
      if (img.is_primary && remaining.length > 0) {
        remaining[0].is_primary = true;
        if (productId && !remaining[0]._isTemp) {
          await supabase
            .from('product_images')
            .update({ is_primary: true })
            .eq('id', remaining[0].id);
        }
      }
      setImages(remaining);
      showToast('Image deleted.', 'info');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to remove image.'), 'error');
    }
  }

  async function handleAddVariant() {
    const skuErr = validateSku(newVariant.sku);
    if (skuErr) return showToast(skuErr, 'error');
    if (!newVariant.size.trim() || !newVariant.color.trim()) {
      return showToast('Variant size and color are required.', 'error');
    }

    const effectiveMrp = newVariant.mrp_override !== '' ? newVariant.mrp_override : form.mrp;
    const effectiveSell =
      newVariant.selling_price_override !== ''
        ? newVariant.selling_price_override
        : form.selling_price;
    if (effectiveMrp !== '' && effectiveSell !== '') {
      const priceErr = validatePricePair(effectiveMrp, effectiveSell);
      if (priceErr) return showToast(priceErr, 'error');
    }

    const initStock = Number(newVariant.initial_stock || 0);
    if (!Number.isInteger(initStock) || initStock < 0) {
      return showToast('Initial stock must be a whole number >= 0.', 'error');
    }

    const cleanSku = newVariant.sku.trim().toUpperCase();
    const dupLocal = variants.some(
      (v) =>
        v.sku.toUpperCase() === cleanSku ||
        (v.size.toLowerCase() === newVariant.size.trim().toLowerCase() &&
          v.color.toLowerCase() === newVariant.color.trim().toLowerCase())
    );
    if (dupLocal) {
      return showToast('Duplicate SKU or size/color combination.', 'error');
    }

    if (productId) {
      try {
        const { data: inserted, error: vErr } = await supabase
          .from('product_variants')
          .insert({
            product_id: productId,
            sku: cleanSku,
            size: newVariant.size.trim(),
            color: newVariant.color.trim(),
            color_hex: newVariant.color_hex || null,
            barcode: newVariant.barcode.trim() || null,
            mrp_override: newVariant.mrp_override !== '' ? Number(newVariant.mrp_override) : null,
            selling_price_override:
              newVariant.selling_price_override !== ''
                ? Number(newVariant.selling_price_override)
                : null,
            is_active: newVariant.is_active,
          })
          .select('*')
          .single();
        if (vErr) throw vErr;

        if (initStock > 0) {
          const { error: sErr } = await supabase.rpc('adjust_variant_stock', {
            p_variant_id: inserted.id,
            p_quantity_delta: initStock,
            p_movement_type: 'initial',
            p_reason: 'Initial stock on variant creation',
            p_source: 'product_editor',
          });
          if (sErr) throw sErr;
        } else {
          await supabase.from('inventory').insert({ variant_id: inserted.id, quantity: 0 });
        }

        setVariants((prev) => [
          ...prev,
          { ...inserted, inventory: { quantity: initStock, low_stock_threshold: 5 } },
        ]);
        showToast(`Variant ${cleanSku} added.`, 'success');
      } catch (err) {
        showToast(normalizeSupabaseError(err, 'Failed to create variant.'), 'error');
        return;
      }
    } else {
      setVariants((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}-${Math.random()}`,
          sku: cleanSku,
          size: newVariant.size.trim(),
          color: newVariant.color.trim(),
          color_hex: newVariant.color_hex || null,
          barcode: newVariant.barcode.trim() || null,
          mrp_override: newVariant.mrp_override !== '' ? Number(newVariant.mrp_override) : null,
          selling_price_override:
            newVariant.selling_price_override !== ''
              ? Number(newVariant.selling_price_override)
              : null,
          is_active: newVariant.is_active,
          initial_stock: initStock,
          _isTemp: true,
        },
      ]);
    }

    setNewVariant({
      sku: '',
      size: '',
      color: '',
      color_hex: '#0C0C0E',
      barcode: '',
      mrp_override: '',
      selling_price_override: '',
      initial_stock: '0',
      is_active: true,
    });
  }

  async function toggleVariantActive(variant) {
    if (variant._isTemp) {
      setVariants((prev) =>
        prev.map((v) => (v.id === variant.id ? { ...v, is_active: !v.is_active } : v))
      );
      return;
    }
    try {
      const { error: uErr } = await supabase
        .from('product_variants')
        .update({ is_active: !variant.is_active })
        .eq('id', variant.id);
      if (uErr) throw uErr;
      setVariants((prev) =>
        prev.map((v) => (v.id === variant.id ? { ...v, is_active: !v.is_active } : v))
      );
      showToast('Variant status updated.', 'success');
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to update variant.'), 'error');
    }
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (!form.name.trim()) return showToast('Product name is required.', 'error');
    if (!form.brand_id) return showToast('Brand selection is required.', 'error');

    const cleanSlug = slugify(form.slug || form.name);
    const slugErr = validateSlug(cleanSlug);
    if (slugErr) return showToast(slugErr, 'error');

    const priceErr = validatePricePair(form.mrp, form.selling_price);
    if (priceErr) return showToast(priceErr, 'error');

    const activeVariantCount = variants.filter((v) => v.is_active).length;
    if (form.status === 'active' && activeVariantCount === 0) {
      setActiveTab('variants');
      return showToast(
        'An active product requires at least one active size/color variant. Add a variant or save as Draft.',
        'error'
      );
    }

    setSaving(true);
    try {
      const basePayload = {
        brand_id: form.brand_id,
        name: form.name.trim(),
        slug: cleanSlug,
        short_description: form.short_description.trim() || null,
        description: form.description.trim() || null,
        materials_care: form.materials_care.trim() || null,
        currency: 'INR',
        mrp: Number(form.mrp),
        selling_price: Number(form.selling_price),
        hsn_code: form.hsn_code.trim() || null,
        tax_class_id: form.tax_class_id || null,
        is_featured: form.is_featured,
        is_trending: form.is_trending,
        is_best_seller: form.is_best_seller,
      };

      let targetId = productId;
      if (productId) {
        const { error: uErr } = await supabase
          .from('products')
          .update({ ...basePayload, status: form.status })
          .eq('id', productId);
        if (uErr) throw uErr;
      } else {
        // Insert as draft first so variants can be inserted before activating
        const { data: inserted, error: iErr } = await supabase
          .from('products')
          .insert({ ...basePayload, status: 'draft' })
          .select('id')
          .single();
        if (iErr) throw iErr;
        targetId = inserted.id;

        // Insert staged images
        if (images.length > 0) {
          const imgPayloads = images.map((img, i) => ({
            product_id: targetId,
            storage_path: img.storage_path,
            alt_text: img.alt_text || basePayload.name,
            sort_order: i,
            is_primary: Boolean(img.is_primary),
          }));
          const { error: imgErr } = await supabase.from('product_images').insert(imgPayloads);
          if (imgErr) throw imgErr;
        }

        // Insert staged variants & initial inventory
        for (const v of variants) {
          const { data: vInserted, error: vErr } = await supabase
            .from('product_variants')
            .insert({
              product_id: targetId,
              sku: v.sku,
              size: v.size,
              color: v.color,
              color_hex: v.color_hex,
              barcode: v.barcode,
              mrp_override: v.mrp_override,
              selling_price_override: v.selling_price_override,
              is_active: v.is_active,
            })
            .select('id')
            .single();
          if (vErr) throw vErr;

          if (Number(v.initial_stock) > 0) {
            const { error: sErr } = await supabase.rpc('adjust_variant_stock', {
              p_variant_id: vInserted.id,
              p_quantity_delta: Number(v.initial_stock),
              p_movement_type: 'initial',
              p_reason: 'Initial stock on product creation',
              p_source: 'product_editor',
            });
            if (sErr) throw sErr;
          } else {
            await supabase.from('inventory').insert({ variant_id: vInserted.id, quantity: 0 });
          }
        }

        if (form.status !== 'draft') {
          const { error: statusErr } = await supabase
            .from('products')
            .update({ status: form.status })
            .eq('id', targetId);
          if (statusErr) throw statusErr;
        }
      }

      // Sync categories, collections, and suppliers cleanly
      await Promise.all([
        supabase.from('product_categories').delete().eq('product_id', targetId),
        supabase.from('product_collections').delete().eq('product_id', targetId),
        supabase.from('product_suppliers').delete().eq('product_id', targetId),
      ]);

      if (selectedCategoryIds.length > 0) {
        const { error: pcErr } = await supabase
          .from('product_categories')
          .insert(selectedCategoryIds.map((cid) => ({ product_id: targetId, category_id: cid })));
        if (pcErr) throw pcErr;
      }

      if (selectedCollectionIds.length > 0) {
        const { error: colErr } = await supabase
          .from('product_collections')
          .insert(
            selectedCollectionIds.map((colId) => ({ product_id: targetId, collection_id: colId }))
          );
        if (colErr) throw colErr;
      }

      if (supplierLinks.length > 0) {
        const { error: supErr } = await supabase.from('product_suppliers').insert(
          supplierLinks.map((l) => ({
            product_id: targetId,
            supplier_id: l.supplier_id,
            supplier_product_code: l.supplier_product_code?.trim() || null,
            cost_price: l.cost_price !== '' && l.cost_price != null ? Number(l.cost_price) : null,
            is_primary: Boolean(l.is_primary),
          }))
        );
        if (supErr) throw supErr;
      }

      await recordAdminActivity({
        action: productId ? 'update' : 'create',
        entityType: 'product',
        entityId: targetId,
        summary: `${productId ? 'Updated' : 'Created'} product "${basePayload.name}" (${form.status})`,
      });

      showToast(productId ? 'Product saved.' : 'Product created.', 'success');
      onSaved?.();
      onClose?.();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Failed to save product.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={productId ? `Edit Product: ${form.name || 'Loading...'}` : 'New Product'}
      subtitle="Manage footwear details, overlapping category/collection assignments, images, and SKU variants."
    >
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-brand-orange" />
        </div>
      ) : (
        <form onSubmit={handleSaveProduct}>
          <div className="mb-5 flex flex-wrap gap-2 border-b border-surface-border">
            {[
              { id: 'details', label: '1. Details & Pricing' },
              { id: 'taxonomy', label: '2. Categories, Collections & Suppliers' },
              { id: 'images', label: `3. Images (${images.length})` },
              { id: 'variants', label: `4. Variants & SKUs (${variants.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-2 text-xs font-bold uppercase tracking-wide border-b-2 ${
                  activeTab === t.id
                    ? 'border-brand-orange text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setForm((f) => ({ ...f, name, slug: productId ? f.slug : slugify(name) }));
                    }}
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Slug *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Brand *
                  </label>
                  <select
                    required
                    value={form.brand_id}
                    onChange={(e) => setForm((f) => ({ ...f, brand_id: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  >
                    <option value="">Select brand...</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    MRP (INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.mrp}
                    onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm tabular-nums focus:border-brand-orange focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Selling Price (INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.selling_price}
                    onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm tabular-nums focus:border-brand-orange focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Product Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active (requires at least 1 active variant)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    HSN Code (optional / when verified)
                  </label>
                  <input
                    type="text"
                    value={form.hsn_code}
                    onChange={(e) => setForm((f) => ({ ...f, hsn_code: e.target.value }))}
                    placeholder="Pending tax verification"
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Tax Class (optional)
                  </label>
                  <select
                    value={form.tax_class_id}
                    onChange={(e) => setForm((f) => ({ ...f, tax_class_id: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {taxClasses.map((tc) => (
                      <option key={tc.id} value={tc.id}>
                        {tc.name} {tc.hsn_code ? `(${tc.hsn_code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                  Short Description
                </label>
                <input
                  type="text"
                  value={form.short_description}
                  onChange={(e) => setForm((f) => ({ ...f, short_description: e.target.value }))}
                  className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Full Description
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-ink-muted mb-1">
                    Materials & Care
                  </label>
                  <textarea
                    rows={3}
                    value={form.materials_care}
                    onChange={(e) => setForm((f) => ({ ...f, materials_care: e.target.value }))}
                    className="w-full rounded-lg border border-surface-border px-3 py-2 text-sm focus:border-brand-orange focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={form.is_featured}
                    onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                  />
                  Featured
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={form.is_trending}
                    onChange={(e) => setForm((f) => ({ ...f, is_trending: e.target.checked }))}
                  />
                  Trending
                </label>
                <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={form.is_best_seller}
                    onChange={(e) => setForm((f) => ({ ...f, is_best_seller: e.target.checked }))}
                  />
                  Best Seller
                </label>
              </div>
            </div>
          )}

          {activeTab === 'taxonomy' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                  Audience & Footwear Categories (multi-select)
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 rounded-lg border border-surface-border p-3 max-h-48 overflow-y-auto">
                  {categories.map((cat) => (
                    <label key={cat.id} className="inline-flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={selectedCategoryIds.includes(cat.id)}
                        onChange={() =>
                          toggleSelection(selectedCategoryIds, setSelectedCategoryIds, cat.id)
                        }
                      />
                      <span>{cat.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                  Sports & Lifestyle Collections (multi-select)
                </h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 rounded-lg border border-surface-border p-3 max-h-48 overflow-y-auto">
                  {collections.map((col) => (
                    <label key={col.id} className="inline-flex items-center gap-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        checked={selectedCollectionIds.includes(col.id)}
                        onChange={() =>
                          toggleSelection(selectedCollectionIds, setSelectedCollectionIds, col.id)
                        }
                      />
                      <span>
                        {col.name}{' '}
                        <span className="text-[11px] text-ink-muted">({col.group_name})</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Internal Supplier Links (Admin Only)
                  </h3>
                  <button
                    type="button"
                    onClick={addSupplierRow}
                    className="inline-flex items-center gap-1 rounded border border-surface-border px-2.5 py-1 text-xs font-semibold hover:bg-surface-subtle"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Link Supplier
                  </button>
                </div>
                {supplierLinks.length === 0 ? (
                  <p className="text-xs text-ink-muted">No supplier linked yet.</p>
                ) : (
                  <div className="space-y-2">
                    {supplierLinks.map((link, idx) => (
                      <div
                        key={`${link.supplier_id}-${idx}`}
                        className="grid grid-cols-1 gap-2 sm:grid-cols-4 rounded-lg border border-surface-border p-2.5 items-center"
                      >
                        <select
                          value={link.supplier_id}
                          onChange={(e) =>
                            setSupplierLinks((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, supplier_id: e.target.value } : row
                              )
                            )
                          }
                          className="rounded border border-surface-border px-2 py-1.5 text-xs"
                        >
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder="Supplier code"
                          value={link.supplier_product_code || ''}
                          onChange={(e) =>
                            setSupplierLinks((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, supplier_product_code: e.target.value } : row
                              )
                            )
                          }
                          className="rounded border border-surface-border px-2 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Cost price (INR)"
                          value={link.cost_price ?? ''}
                          onChange={(e) =>
                            setSupplierLinks((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, cost_price: e.target.value } : row
                              )
                            )
                          }
                          className="rounded border border-surface-border px-2 py-1.5 text-xs"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1 text-xs">
                            <input
                              type="checkbox"
                              checked={Boolean(link.is_primary)}
                              onChange={(e) =>
                                setSupplierLinks((prev) =>
                                  prev.map((row, i) => ({
                                    ...row,
                                    is_primary: i === idx ? e.target.checked : false,
                                  }))
                                )
                              }
                            />
                            Primary
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setSupplierLinks((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs text-red-700 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'images' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-surface-border bg-surface-subtle p-4">
                <div>
                  <p className="text-sm font-semibold text-ink">Upload Product Gallery Images</p>
                  <p className="text-xs text-ink-muted">
                    Stored in <code>catalog-media</code> · JPEG, PNG, WebP or AVIF · Max 5 MB each
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover">
                  {uploadingImages ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  <span>{uploadingImages ? 'Uploading...' : 'Select Images'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={uploadingImages}
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {images.length === 0 ? (
                <p className="text-sm text-ink-muted text-center py-6">
                  No product images uploaded yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {images.map((img, idx) => (
                    <div
                      key={img.id}
                      className={`rounded-lg border p-3 bg-surface ${
                        img.is_primary ? 'border-brand-orange' : 'border-surface-border'
                      }`}
                    >
                      <div className="relative h-36 w-full rounded bg-surface-subtle overflow-hidden mb-2">
                        <img
                          src={getCatalogMediaUrl(img.storage_path)}
                          alt={img.alt_text || 'Product preview'}
                          className="h-full w-full object-contain p-2"
                        />
                        {img.is_primary && (
                          <span className="absolute top-2 left-2 rounded bg-brand-orange px-2 py-0.5 text-[10px] font-bold uppercase text-ink">
                            Primary
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveImage(idx, -1)}
                            aria-label="Move image up"
                            className="rounded border border-surface-border p-1 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === images.length - 1}
                            onClick={() => moveImage(idx, 1)}
                            aria-label="Move image down"
                            className="rounded border border-surface-border p-1 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          {!img.is_primary && (
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(idx)}
                              className="inline-flex items-center gap-1 rounded border border-surface-border px-2 py-1 text-[11px] font-semibold hover:bg-surface-subtle"
                            >
                              <Star className="h-3 w-3" />
                              Primary
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          aria-label="Remove image"
                          className="rounded border border-surface-border p-1 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'variants' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-surface-border bg-surface-subtle p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink">
                  Add Sellable Size / Color Variant
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    placeholder="SKU * (e.g. SS-RUN-BLK-9)"
                    value={newVariant.sku}
                    onChange={(e) => setNewVariant((v) => ({ ...v, sku: e.target.value }))}
                    className="rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Size * (e.g. UK 9)"
                    value={newVariant.size}
                    onChange={(e) => setNewVariant((v) => ({ ...v, size: e.target.value }))}
                    className="rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Color * (e.g. Black)"
                    value={newVariant.color}
                    onChange={(e) => setNewVariant((v) => ({ ...v, color: e.target.value }))}
                    className="rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={newVariant.color_hex}
                      onChange={(e) => setNewVariant((v) => ({ ...v, color_hex: e.target.value }))}
                      aria-label="Color swatch"
                      className="h-8 w-10 rounded border border-surface-border cursor-pointer"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Initial stock"
                      value={newVariant.initial_stock}
                      onChange={(e) =>
                        setNewVariant((v) => ({ ...v, initial_stock: e.target.value }))
                      }
                      className="w-full rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="MRP override (optional)"
                    value={newVariant.mrp_override}
                    onChange={(e) =>
                      setNewVariant((v) => ({ ...v, mrp_override: e.target.value }))
                    }
                    className="rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Selling price override (optional)"
                    value={newVariant.selling_price_override}
                    onChange={(e) =>
                      setNewVariant((v) => ({ ...v, selling_price_override: e.target.value }))
                    }
                    className="rounded border border-surface-border bg-surface px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="inline-flex items-center gap-1 rounded-md bg-ink px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-secondary"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Variant
                  </button>
                </div>
              </div>

              {variants.length === 0 ? (
                <p className="text-sm text-ink-muted text-center py-6">
                  No variants added yet. Add at least one size/color variant before activating this product.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-surface-border">
                  <table className="min-w-full divide-y divide-surface-border text-xs">
                    <thead className="bg-surface-subtle font-semibold uppercase text-ink-muted">
                      <tr>
                        <th className="px-3 py-2 text-left">SKU</th>
                        <th className="px-3 py-2 text-left">Size</th>
                        <th className="px-3 py-2 text-left">Color</th>
                        <th className="px-3 py-2 text-left">Stock</th>
                        <th className="px-3 py-2 text-left">Active</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border">
                      {variants.map((v) => (
                        <tr key={v.id}>
                          <td className="px-3 py-2 font-mono font-semibold text-ink">{v.sku}</td>
                          <td className="px-3 py-2">{v.size}</td>
                          <td className="px-3 py-2 flex items-center gap-1.5">
                            {v.color_hex && (
                              <span
                                className="inline-block h-3 w-3 rounded-full border border-surface-border"
                                style={{ backgroundColor: v.color_hex }}
                              />
                            )}
                            {v.color}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {v._isTemp ? v.initial_stock : v.inventory?.quantity ?? 0}
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => toggleVariantActive(v)}
                              className={`rounded px-2 py-0.5 font-semibold ${
                                v.is_active
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : 'bg-red-50 text-red-800'
                              }`}
                            >
                              {v.is_active ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2 border-t border-surface-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase text-ink hover:bg-surface-subtle"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-orange px-5 py-2 text-xs font-bold uppercase text-ink hover:bg-brand-orange-hover disabled:opacity-50"
            >
              {saving ? 'Saving Product...' : productId ? 'Save Product Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
