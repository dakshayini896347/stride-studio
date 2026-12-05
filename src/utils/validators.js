export function validateSlug(slug) {
  if (!slug || !slug.trim()) return 'Slug is required.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
    return 'Slug may contain only lowercase letters, numbers, and hyphens.';
  }
  return null;
}

export function validatePricePair(mrp, sellingPrice) {
  const m = Number(mrp);
  const s = Number(sellingPrice);
  if (!Number.isFinite(m) || m < 0) return 'MRP must be 0 or greater.';
  if (!Number.isFinite(s) || s < 0) return 'Selling price must be 0 or greater.';
  if (s > m) return 'Selling price cannot exceed MRP without an owner-approved rule.';
  return null;
}

export function validateSku(sku) {
  if (!sku || !sku.trim()) return 'SKU is required.';
  if (sku.trim().length < 3) return 'SKU must be at least 3 characters.';
  if (!/^[A-Za-z0-9._-]+$/.test(sku.trim())) {
    return 'SKU may contain only letters, numbers, dots, underscores, and hyphens.';
  }
  return null;
}

export function validateGstRates({ gstRate, cgstRate, sgstRate, igstRate }) {
  const g = Number(gstRate);
  const c = Number(cgstRate);
  const s = Number(sgstRate);
  const i = Number(igstRate);
  if ([g, c, s, i].some((v) => !Number.isFinite(v) || v < 0 || v > 100)) {
    return 'All GST rates must be between 0 and 100.';
  }
  if (Math.abs(c + s - g) > 0.001) {
    return 'CGST + SGST must equal total GST rate.';
  }
  if (Math.abs(i - g) > 0.001) {
    return 'IGST must equal total GST rate.';
  }
  return null;
}

export function validateNewPassword(password, confirmPassword) {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}
