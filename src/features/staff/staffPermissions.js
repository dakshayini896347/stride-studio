/**
 * STRIDE STUDIO - PHASE 3B: STAFF RBAC CONSTANTS, VALIDATION & PERMISSION HELPERS
 *
 * Pure module (zero browser/Supabase runtime dependencies) shared by frontend
 * services, UI guards, and Node unit tests.
 */

export const STAFF_ROLES = Object.freeze([
  'manager',
  'inventory_staff',
  'order_staff',
]);

export const INTERNAL_ROLES = Object.freeze([
  'admin',
  'manager',
  'inventory_staff',
  'order_staff',
]);

export const ROLE_DEFAULT_ROUTES = Object.freeze({
  admin: '/admin',
  manager: '/staff/manager',
  inventory_staff: '/staff/inventory',
  order_staff: '/staff/orders',
  customer: '/account',
});

export const ROLE_META = Object.freeze({
  admin: Object.freeze({
    value: 'admin',
    label: 'Admin',
    description:
      'Full platform control: staff accounts, system settings, GST tax rules, shipping zones, payments, refunds, and full store operations.',
  }),
  manager: Object.freeze({
    value: 'manager',
    label: 'Manager',
    description:
      'Store operations lead: catalog, suppliers, inventory adjustments, coupons, banners, reviews, orders, shipments, and staff tasks.',
  }),
  inventory_staff: Object.freeze({
    value: 'inventory_staff',
    label: 'Inventory Staff',
    description:
      'Stock & catalog operations: view products/SKUs/suppliers, adjust variant stock quantities with audit reason, set low-stock thresholds, and update assigned tasks.',
  }),
  order_staff: Object.freeze({
    value: 'order_staff',
    label: 'Order Staff',
    description:
      'Fulfillment & returns handling: process active orders, manage shipment tracking, review return statuses without refund/payment changes, and update assigned tasks.',
  }),
  customer: Object.freeze({
    value: 'customer',
    label: 'Customer',
    description: 'Storefront customer account.',
  }),
});

export function isInternalRole(role) {
  return typeof role === 'string' && INTERNAL_ROLES.includes(role);
}

export function isAssignableStaffRole(role) {
  return typeof role === 'string' && STAFF_ROLES.includes(role);
}

export function isActiveInternalProfile(profile) {
  return Boolean(profile && profile.is_active === true && isInternalRole(profile.role));
}

export function isActiveStaffProfile(profile) {
  return Boolean(profile && profile.is_active === true && isAssignableStaffRole(profile.role));
}

export function getDefaultRouteForRole(role) {
  return ROLE_DEFAULT_ROUTES[role] || '/';
}

export function canAccessStaffRoute(profile, allowedRoles = STAFF_ROLES) {
  if (!isActiveStaffProfile(profile)) return false;
  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) return true;
  return allowedRoles.includes(profile.role);
}

export function getStaffNavItemsForRole(role) {
  switch (role) {
    case 'manager':
      return [
        {
          label: 'Manager Workspace',
          items: [
            { to: '/staff/manager', label: 'Manager Dashboard', iconKey: 'dashboard', end: true },
            { to: '/staff/team', label: 'Staff Directory', iconKey: 'team', end: true },
            { to: '/staff/tasks', label: 'Team Tasks', iconKey: 'tasks', end: true },
          ],
        },
      ];
    case 'inventory_staff':
      return [
        {
          label: 'Inventory Workspace',
          items: [
            { to: '/staff/inventory', label: 'Inventory Dashboard', iconKey: 'inventory', end: true },
            { to: '/staff/stock', label: 'Stock & Movements', iconKey: 'stock', end: true },
            { to: '/staff/tasks', label: 'My Tasks', iconKey: 'tasks', end: true },
          ],
        },
      ];
    case 'order_staff':
      return [
        {
          label: 'Fulfillment Workspace',
          items: [
            { to: '/staff/orders', label: 'Orders Dashboard', iconKey: 'orders', end: true },
            { to: '/staff/fulfillment', label: 'Order Fulfillment', iconKey: 'fulfillment', end: true },
            { to: '/staff/tasks', label: 'My Tasks', iconKey: 'tasks', end: true },
          ],
        },
      ];
    default:
      return [];
  }
}

export function getRoleLabel(role) {
  return ROLE_META[role]?.label || 'Unknown';
}

/**
 * Capability checks aligned with Phase 3A database RLS and trigger rules.
 */
export function canManageStaff(profile) {
  return Boolean(profile?.is_active === true && profile?.role === 'admin');
}

export function canViewStaffDirectory(profile) {
  return Boolean(
    profile?.is_active === true && (profile?.role === 'admin' || profile?.role === 'manager')
  );
}

export function canManageSystemSettings(profile) {
  return Boolean(profile?.is_active === true && profile?.role === 'admin');
}

export function canProcessRefundsOrPayments(profile) {
  return Boolean(profile?.is_active === true && profile?.role === 'admin');
}

export function canManageCatalog(profile) {
  return Boolean(
    profile?.is_active === true && (profile?.role === 'admin' || profile?.role === 'manager')
  );
}

export function canAdjustInventory(profile) {
  return Boolean(
    profile?.is_active === true &&
      (profile?.role === 'admin' ||
        profile?.role === 'manager' ||
        profile?.role === 'inventory_staff')
  );
}

export function canManageFulfillment(profile) {
  return Boolean(
    profile?.is_active === true &&
      (profile?.role === 'admin' ||
        profile?.role === 'manager' ||
        profile?.role === 'order_staff')
  );
}

/**
 * Aggregates staff dashboard summary metrics from profile rows.
 * Excludes customer accounts defensively even if a broader list is passed.
 */
export function summarizeStaffCounts(profiles = []) {
  const internal = (Array.isArray(profiles) ? profiles : []).filter((row) =>
    isInternalRole(row?.role)
  );

  const byRole = {
    admin: 0,
    manager: 0,
    inventory_staff: 0,
    order_staff: 0,
  };

  let active = 0;
  let inactive = 0;

  for (const member of internal) {
    if (member.is_active === true) {
      active += 1;
    } else {
      inactive += 1;
    }
    if (Object.prototype.hasOwnProperty.call(byRole, member.role)) {
      byRole[member.role] += 1;
    }
  }

  return {
    total: internal.length,
    active,
    inactive,
    byRole,
  };
}

export function normalizeStaffEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function validateStaffEmail(email) {
  const clean = normalizeStaffEmail(email);
  if (!clean) return 'Email address is required.';
  if (clean.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validateStaffPhone(phone) {
  if (phone === null || phone === undefined) return null;
  const clean = String(phone).trim();
  if (!clean) return null;
  if (!/^[+]?[0-9\s()-]{7,20}$/.test(clean)) {
    return 'Enter a valid phone number (7–20 digits/characters) or leave it blank.';
  }
  return null;
}

export function validateStaffCreateInput(input = {}) {
  const emailErr = validateStaffEmail(input.email);
  if (emailErr) return emailErr;

  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  if (!fullName || fullName.length < 2) {
    return 'Full name is required (at least 2 characters).';
  }
  if (fullName.length > 120) {
    return 'Full name must be 120 characters or fewer.';
  }

  if (!isAssignableStaffRole(input.role)) {
    return 'Select a valid staff role (Manager, Inventory Staff, or Order Staff).';
  }

  const phoneErr = validateStaffPhone(input.phone);
  if (phoneErr) return phoneErr;

  const mode = input.mode === 'password' ? 'password' : 'invite';
  if (mode === 'password') {
    const pw = typeof input.temporary_password === 'string' ? input.temporary_password : '';
    if (pw.length < 8) {
      return 'Temporary password must be at least 8 characters long.';
    }
    if (pw.length > 128) {
      return 'Temporary password must be 128 characters or fewer.';
    }
  }

  return null;
}

export function validateStaffUpdateInput(input = {}) {
  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  if (!fullName || fullName.length < 2) {
    return 'Full name is required (at least 2 characters).';
  }
  if (fullName.length > 120) {
    return 'Full name must be 120 characters or fewer.';
  }

  if (!isAssignableStaffRole(input.role)) {
    return 'Select a valid staff role (Manager, Inventory Staff, or Order Staff).';
  }

  const phoneErr = validateStaffPhone(input.phone);
  if (phoneErr) return phoneErr;

  return null;
}
