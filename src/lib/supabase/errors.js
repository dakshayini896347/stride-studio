/**
 * Normalize Supabase / PostgreSQL errors into user-safe messages
 * without exposing raw stack traces or sensitive internals.
 */
export function normalizeSupabaseError(error, fallback = 'An unexpected database error occurred.') {
  if (!error) return fallback;

  const code = error.code || '';
  const msg = String(error.message || '');

  if (code === '42501' || msg.toLowerCase().includes('row-level security') || msg.toLowerCase().includes('forbidden')) {
    return 'Access denied: administrator authorization is required for this action.';
  }
  if (code === '23505') {
    if (msg.includes('slug')) return 'A record with this slug already exists. Use a unique slug.';
    if (msg.includes('sku')) return 'A variant with this SKU already exists. SKUs must be unique.';
    if (msg.includes('code')) return 'This code already exists. Use a unique code.';
    if (msg.includes('uq_product_variant_size_color')) {
      return 'A variant with this size and color already exists for this product.';
    }
    return 'Duplicate value violates a uniqueness rule.';
  }
  if (code === '23503') {
    return 'Cannot complete this action because this record is referenced by other records (e.g. products, variants, or orders). Archive it instead.';
  }
  if (code === '23514') {
    return msg || 'Value violates a database validation rule.';
  }
  if (code === '42P01' || msg.includes('Could not find the table')) {
    return 'Database tables are not initialized yet. Execute database_setup.sql in Supabase SQL Editor first.';
  }

  return msg || fallback;
}
