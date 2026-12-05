import { useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import {
  deleteCatalogImage,
  getCatalogMediaUrl,
  uploadCatalogImage,
  validateImageFile,
} from '../lib/supabase/storage';
import { useToast } from '../hooks/useToast';

export function SingleImageUploader({
  value,
  onChange,
  folder = 'misc',
  label = 'Image',
}) {
  const { showToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const previewUrl = getCatalogMediaUrl(value);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const errMsg = validateImageFile(file);
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }

    setUploading(true);
    try {
      const path = await uploadCatalogImage(file, folder);
      if (value) {
        try {
          await deleteCatalogImage(value);
        } catch {
          // Non-fatal cleanup warning
        }
      }
      onChange(path);
      showToast('Image uploaded to Storage.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (!value) return;
    setUploading(true);
    try {
      await deleteCatalogImage(value);
      onChange('');
      showToast('Image removed from Storage.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wide text-ink-muted mb-1.5">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        {previewUrl ? (
          <div className="relative h-20 w-20 overflow-hidden rounded-lg border border-surface-border bg-surface-subtle">
            <img src={previewUrl} alt={label} className="h-full w-full object-contain p-1" />
          </div>
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed border-surface-border bg-surface-subtle text-ink-muted">
            <ImagePlus className="h-5 w-5" />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-surface-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            <span>{uploading ? 'Uploading...' : value ? 'Replace Image' : 'Upload Image'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={uploading}
              onChange={handleFile}
              className="sr-only"
            />
          </label>
          {value && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline self-start"
            >
              <Trash2 className="h-3 w-3" />
              Remove
            </button>
          )}
          <span className="text-[11px] text-ink-muted">JPEG, PNG, WebP or AVIF · Max 5 MB</span>
        </div>
      </div>
    </div>
  );
}
