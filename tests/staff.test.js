import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTERNAL_ROLES,
  STAFF_ROLES,
  canAdjustInventory,
  canManageCatalog,
  canManageFulfillment,
  canManageStaff,
  canManageSystemSettings,
  canProcessRefundsOrPayments,
  canViewStaffDirectory,
  canAccessStaffRoute,
  getDefaultRouteForRole,
  getRoleLabel,
  getStaffNavItemsForRole,
  isActiveInternalProfile,
  isActiveStaffProfile,
  isAssignableStaffRole,
  isInternalRole,
  normalizeStaffEmail,
  summarizeStaffCounts,
  validateStaffCreateInput,
  validateStaffEmail,
  validateStaffPhone,
  validateStaffUpdateInput,
} from '../src/features/staff/staffPermissions.js';
import {
  ORDER_STAFF_FULFILLMENT_STATUSES,
  STAFF_ALLOWED_TASK_STATUSES,
  canOrderStaffEditOrder,
  formatShippingSnapshotSummary,
  isAllowedOrderStaffStatus,
  validateStaffTaskCreateInput,
  validateStockAdjustmentInput,
} from '../src/features/staff/workspaceHelpers.js';

test('staff role constants keep customer and admin excluded from assignable staff roles', () => {
  assert.deepEqual(STAFF_ROLES, ['manager', 'inventory_staff', 'order_staff']);
  assert.deepEqual(INTERNAL_ROLES, ['admin', 'manager', 'inventory_staff', 'order_staff']);
  assert.equal(isAssignableStaffRole('manager'), true);
  assert.equal(isAssignableStaffRole('inventory_staff'), true);
  assert.equal(isAssignableStaffRole('order_staff'), true);
  assert.equal(isAssignableStaffRole('admin'), false);
  assert.equal(isAssignableStaffRole('customer'), false);
  assert.equal(isInternalRole('admin'), true);
  assert.equal(isInternalRole('customer'), false);
  assert.equal(getRoleLabel('inventory_staff'), 'Inventory Staff');
});

test('capability checks preserve strict Admin-only staff, settings, payment, and refund gates', () => {
  const activeAdmin = { role: 'admin', is_active: true };
  const activeManager = { role: 'manager', is_active: true };
  const activeInventory = { role: 'inventory_staff', is_active: true };
  const activeOrder = { role: 'order_staff', is_active: true };
  const inactiveAdmin = { role: 'admin', is_active: false };
  const customer = { role: 'customer', is_active: true };

  assert.equal(isActiveInternalProfile(activeAdmin), true);
  assert.equal(isActiveInternalProfile(inactiveAdmin), false);
  assert.equal(isActiveInternalProfile(customer), false);

  assert.equal(canManageStaff(activeAdmin), true);
  assert.equal(canManageStaff(activeManager), false);
  assert.equal(canManageStaff(inactiveAdmin), false);

  assert.equal(canViewStaffDirectory(activeAdmin), true);
  assert.equal(canViewStaffDirectory(activeManager), true);
  assert.equal(canViewStaffDirectory(activeInventory), false);
  assert.equal(canViewStaffDirectory(activeOrder), false);

  assert.equal(canManageSystemSettings(activeAdmin), true);
  assert.equal(canManageSystemSettings(activeManager), false);

  assert.equal(canProcessRefundsOrPayments(activeAdmin), true);
  assert.equal(canProcessRefundsOrPayments(activeManager), false);
  assert.equal(canProcessRefundsOrPayments(activeOrder), false);

  assert.equal(canManageCatalog(activeManager), true);
  assert.equal(canManageCatalog(activeInventory), false);

  assert.equal(canAdjustInventory(activeInventory), true);
  assert.equal(canAdjustInventory(activeOrder), false);

  assert.equal(canManageFulfillment(activeOrder), true);
  assert.equal(canManageFulfillment(activeInventory), false);
});

test('summarizeStaffCounts computes total, active, inactive, and per-role counts safely', () => {
  const counts = summarizeStaffCounts([
    { role: 'admin', is_active: true },
    { role: 'manager', is_active: true },
    { role: 'inventory_staff', is_active: false },
    { role: 'order_staff', is_active: true },
    { role: 'customer', is_active: true },
  ]);

  assert.deepEqual(counts, {
    total: 4,
    active: 3,
    inactive: 1,
    byRole: {
      admin: 1,
      manager: 1,
      inventory_staff: 1,
      order_staff: 1,
    },
  });
});

test('staff input validation enforces email, role, phone, and temporary password rules', () => {
  assert.equal(normalizeStaffEmail('  Staff.User@Stride.IN '), 'staff.user@stride.in');
  assert.equal(validateStaffEmail('bad-email') !== null, true);
  assert.equal(validateStaffPhone('123') !== null, true);
  assert.equal(validateStaffPhone('+91 98765 43210'), null);

  assert.equal(
    validateStaffCreateInput({
      email: 'ops@stridestudio.in',
      full_name: 'Aarav Mehta',
      phone: '+91 9876543210',
      role: 'inventory_staff',
      mode: 'invite',
    }),
    null
  );

  assert.ok(
    validateStaffCreateInput({
      email: 'ops@stridestudio.in',
      full_name: 'Aarav Mehta',
      role: 'admin',
      mode: 'invite',
    })
  );

  assert.ok(
    validateStaffCreateInput({
      email: 'ops@stridestudio.in',
      full_name: 'Aarav Mehta',
      role: 'order_staff',
      mode: 'password',
      temporary_password: 'short',
    })
  );

  assert.equal(
    validateStaffUpdateInput({
      full_name: 'Riya Kapoor',
      phone: '',
      role: 'manager',
    }),
    null
  );
  assert.ok(
    validateStaffUpdateInput({
      full_name: 'Riya Kapoor',
      role: 'customer',
    })
  );
});

test('role routing helpers map every role to its isolated portal home and restrict navigation', () => {
  assert.equal(getDefaultRouteForRole('admin'), '/admin');
  assert.equal(getDefaultRouteForRole('manager'), '/staff/manager');
  assert.equal(getDefaultRouteForRole('inventory_staff'), '/staff/inventory');
  assert.equal(getDefaultRouteForRole('order_staff'), '/staff/orders');
  assert.equal(getDefaultRouteForRole('customer'), '/account');
  assert.equal(getDefaultRouteForRole('unknown'), '/');

  const activeManager = { role: 'manager', is_active: true };
  const activeInventory = { role: 'inventory_staff', is_active: true };
  const activeOrder = { role: 'order_staff', is_active: true };
  const inactiveManager = { role: 'manager', is_active: false };
  const activeAdmin = { role: 'admin', is_active: true };
  const customer = { role: 'customer', is_active: true };

  assert.equal(isActiveStaffProfile(activeManager), true);
  assert.equal(isActiveStaffProfile(inactiveManager), false);
  assert.equal(isActiveStaffProfile(activeAdmin), false);
  assert.equal(isActiveStaffProfile(customer), false);

  assert.equal(canAccessStaffRoute(activeManager, ['manager']), true);
  assert.equal(canAccessStaffRoute(activeInventory, ['manager']), false);
  assert.equal(canAccessStaffRoute(activeInventory, ['inventory_staff']), true);
  assert.equal(canAccessStaffRoute(activeOrder, ['order_staff']), true);
  assert.equal(canAccessStaffRoute(inactiveManager, ['manager']), false);
  assert.equal(canAccessStaffRoute(customer), false);
  assert.equal(canAccessStaffRoute(activeAdmin), false);

  assert.deepEqual(
    getStaffNavItemsForRole('manager')[0].items.map((i) => i.to),
    ['/staff/manager', '/staff/team', '/staff/tasks']
  );
  assert.deepEqual(
    getStaffNavItemsForRole('inventory_staff')[0].items.map((i) => i.to),
    ['/staff/inventory', '/staff/stock', '/staff/tasks']
  );
  assert.deepEqual(
    getStaffNavItemsForRole('order_staff')[0].items.map((i) => i.to),
    ['/staff/orders', '/staff/fulfillment', '/staff/tasks']
  );
  assert.deepEqual(getStaffNavItemsForRole('customer'), []);
});

test('workspace helpers enforce order staff refund restrictions, task rules, and stock validation', () => {
  assert.equal(ORDER_STAFF_FULFILLMENT_STATUSES.includes('refunded'), false);
  assert.equal(isAllowedOrderStaffStatus('packed'), false);
  assert.equal(isAllowedOrderStaffStatus('shipped'), true);
  assert.equal(isAllowedOrderStaffStatus('refunded'), false);
  assert.equal(canOrderStaffEditOrder({ fulfillment_status: 'processing' }), true);
  assert.equal(canOrderStaffEditOrder({ fulfillment_status: 'refunded' }), false);

  assert.deepEqual(STAFF_ALLOWED_TASK_STATUSES, ['open', 'in_progress', 'completed']);
  assert.equal(STAFF_ALLOWED_TASK_STATUSES.includes('cancelled'), false);

  const summary = formatShippingSnapshotSummary({
    recipient_name: 'Karan Nair',
    phone: '9876543210',
    line1: '21 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '560001',
  });
  assert.equal(summary.recipientName, 'Karan Nair');
  assert.equal(summary.addressLine, '21 MG Road');
  assert.equal(summary.cityStatePin, 'Bengaluru, Karnataka - 560001');

  assert.equal(
    validateStaffTaskCreateInput({
      title: 'Verify UK 9 shelf stock',
      priority: 'high',
      assigned_role: 'inventory_staff',
    }),
    null
  );
  assert.ok(validateStaffTaskCreateInput({ title: 'ab', assigned_role: 'inventory_staff' }));
  assert.ok(validateStaffTaskCreateInput({ title: 'Audit order', assigned_role: 'admin' }));

  assert.equal(
    validateStockAdjustmentInput({
      delta: '5',
      movementType: 'restock',
      reason: 'Supplier receipt #11',
      threshold: '5',
    }),
    null
  );
  assert.ok(
    validateStockAdjustmentInput({
      delta: '0',
      movementType: 'restock',
      reason: 'Zero invalid',
      threshold: '5',
    })
  );
  assert.ok(
    validateStockAdjustmentInput({
      delta: '5',
      movementType: 'restock',
      reason: '',
      threshold: '5',
    })
  );
});
