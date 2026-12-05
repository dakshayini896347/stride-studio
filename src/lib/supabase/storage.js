import { supabase } from './client';
import { normalizeSupabaseError } from './errors';

export const CATALOG_MEDIA_BUCKET = 'catalog-media';
const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateImageFile(file) {
  if (!file) return 'No file selected.';
  if (!ALLOWED_IMAGE_MIME.includes(file.type)) {
    return 'Unsupported file type. Allowed formats: JPEG, PNG, WebP, AVIF.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'Image exceeds the 5 MB size limit.';
  }
  return null;
}

export function getCatalogMediaUrl(storagePath) {
  if (!storagePath || !supabase) return null;
  if (/^https?:\/\//i.test(storagePath)) return storagePath;
  const { data } = supabase.storage.from(CATALOG_MEDIA_BUCKET).getPublicUrl(storagePath);
  return data?.publicUrl || null;
}

export async function uploadCatalogImage(file, folder = 'general') {
  if (!supabase) throw new Error('Supabase client is not configured.');
  const validationError = validateImageFile(file);
  if (validationError) throw new Error(validationError);

  const ext = (file.name.split('.').pop() || 'webp').toLowerCase().replace(/[^a-z0-9]/g, '');
  const safeBase = file.name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'image';
  const uniqueId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Date.now().toString(36);
  const path = `${folder}/${Date.now()}-${uniqueId}-${safeBase}.${ext}`;

  const { error } = await supabase.storage.from(CATALOG_MEDIA_BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });

  if (error) {
    throw new Error(normalizeSupabaseError(error, 'Failed to upload image to storage.'));
  }

  return path;
}

export async function deleteCatalogImage(storagePath) {
  if (!supabase || !storagePath || /^https?:\/\//i.test(storagePath)) return;
  const { error } = await supabase.storage.from(CATALOG_MEDIA_BUCKET).remove([storagePath]);
  if (error) {
    throw new Error(normalizeSupabaseError(error, 'Failed to remove image from storage.'));
  }
}
