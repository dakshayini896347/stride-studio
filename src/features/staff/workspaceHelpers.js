/**
 * STRIDE STUDIO - PHASE 3E: PURE WORKSPACE HELPERS & ROLE CONSTRAINTS
 *
 * Zero browser/Supabase imports so both React workspaces and Node unit tests
 * share identical validation and safety guards.
 */

import { isAssignableStaffRole } from './staffPermissions.js';

export const TASK_PRIORITIES = Object.freeze(['low', 'normal', 'high', 'urgent']);
export const MANAGER_TASK_STATUSES = Object.freeze(['open', 'in_progress', 'completed', 'cancelled']);
export const STAFF_ALLOWED_TASK_STATUSES = Object.freeze(['open', 'in_progress', 'completed']);

// Order Staff cannot transition to or reopen 'refunded' (Admin-only in database trigger).
export const ORDER_STAFF_FULFILLMENT_STATUSES = Object.freeze([
  'pending',
  'confirmed',
  'processing',
  'ready_to_ship',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
]);

export const INVENTORY_MOVEMENT_TYPES = Object.freeze([
  'restock',
  'adjustment',
  'damage_loss',
  'return_restock',
]);

export function canOrderStaffEditOrder(order) {
  return Boolean(order && order.fulfillment_status !== 'refunded');
}

export function isAllowedOrderStaffStatus(status) {
  return typeof status === 'string' && ORDER_STAFF_FULFILLMENT_STATUSES.includes(status);
}

export function formatShippingSnapshotSummary(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') {
    return {
      recipientName: 'Recipient',
      phone: '—',
      addressLine: '—',
      cityStatePin: '—',
    };
  }

  const recipientName =
    String(snapshot.full_name || snapshot.recipient_name || snapshot.name || '').trim() ||
    'Recipient';
  const phone = String(snapshot.phone || snapshot.mobile || '').trim() || '—';
  const lineParts = [
    snapshot.address_line1 || snapshot.line1 || snapshot.street,
    snapshot.address_line2 || snapshot.line2 || snapshot.landmark,
  ]
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);

  const city = typeof snapshot.city === 'string' ? snapshot.city.trim() : '';
  const state = typeof snapshot.state === 'string' ? snapshot.state.trim() : '';
  const pin = String(snapshot.postal_code || snapshot.pincode || snapshot.pin_code || '').trim();
  const cityState = [city, state].filter(Boolean).join(', ');
  const cityStatePin = [cityState, pin].filter(Boolean).join(' - ') || '—';

  return {
    recipientName,
    phone,
    addressLine: lineParts.join(', ') || '—',
    cityStatePin,
  };
}

export function validateStaffTaskCreateInput(input = {}) {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length < 3) {
    return 'Task title is required (at least 3 characters).';
  }
  if (title.length > 160) {
    return 'Task title must be 160 characters or fewer.';
  }

  const priority = input.priority || 'normal';
  if (!TASK_PRIORITIES.includes(priority)) {
    return 'Select a valid task priority.';
  }

  const hasAssignedTo = Boolean(input.assigned_to && String(input.assigned_to).trim());
  const assignedRole = input.assigned_role ? String(input.assigned_role).trim() : '';

  if (!hasAssignedTo && !assignedRole) {
    return 'Assign the task to a staff member or a staff role.';
  }

  if (assignedRole && !isAssignableStaffRole(assignedRole) && assignedRole !== 'manager') {
    return 'Assigned role must be Manager, Inventory Staff, or Order Staff.';
  }

  return null;
}

export function validateStockAdjustmentInput({ delta, movementType, reason, threshold }) {
  const parsedDelta = Number(delta);
  const parsedThreshold = Number(threshold);

  if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0) {
    return 'Low-stock threshold must be a whole number (0 or higher).';
  }

  if (delta !== '' && delta !== null && delta !== undefined) {
    if (!Number.isInteger(parsedDelta) || parsedDelta === 0) {
      return 'Quantity delta must be a non-zero whole integer.';
    }
    if (!INVENTORY_MOVEMENT_TYPES.includes(movementType)) {
      return 'Select a valid stock movement type.';
    }
    if (!reason || !String(reason).trim()) {
      return 'Provide a clear audit reason for this stock quantity adjustment.';
    }
  }

  return null;
}
