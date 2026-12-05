import { isSupabaseConfigured, supabase } from '../../lib/supabase/client.js';
import { normalizeSupabaseError } from '../../lib/supabase/errors.js';
import {
  INTERNAL_ROLES,
  normalizeStaffEmail,
  summarizeStaffCounts,
  validateStaffCreateInput,
  validateStaffUpdateInput,
} from './staffPermissions.js';

const EDGE_FUNCTION_NAME = 'manage-staff-account';

async function extractFunctionError(error, data) {
  if (data && typeof data === 'object' && typeof data.error === 'string' && data.error.trim()) {
    return data.error.trim();
  }

  const context = error?.context;
  if (context && typeof context.json === 'function') {
    try {
      const payload = await context.json();
      if (payload && typeof payload.error === 'string' && payload.error.trim()) {
        return payload.error.trim();
      }
    } catch {
      // Ignore non-JSON error body and fall through to generic normalization.
    }
  }

  if (typeof error?.message === 'string' && error.message.trim()) {
    if (error.message.includes('FunctionsHttpError') || error.message.includes('non-2xx')) {
      return 'Unable to complete the staff account request. Verify permissions and try again.';
    }
    return normalizeSupabaseError(error, error.message);
  }

  return 'Unable to complete the staff account request.';
}

async function invokeStaffEdgeFunction(payload) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr || !sessionData?.session?.access_token) {
    throw new Error('Your administrator session has expired. Please sign in again.');
  }

  const { data, error } = await supabase.functions.invoke(EDGE_FUNCTION_NAME, {
    body: payload,
    headers: {
      Authorization: `Bearer ${sessionData.session.access_token}`,
    },
  });

  if (error) {
    const safeMessage = await extractFunctionError(error, data);
    throw new Error(safeMessage);
  }

  if (!data?.ok) {
    throw new Error(data?.error || 'Staff account operation did not succeed.');
  }

  return data;
}

/**
 * Fetches internal team accounts (`admin`, `manager`, `inventory_staff`, `order_staff`)
 * using RLS-enforced SELECT on public.profiles, plus staff dashboard metrics.
 */
export async function fetchStaffDirectory() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, role, is_active, created_at, updated_at')
    .in('role', INTERNAL_ROLES)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(normalizeSupabaseError(error, 'Unable to load staff accounts.'));
  }

  const staff = data || [];
  return {
    staff,
    counts: summarizeStaffCounts(staff),
  };
}

/**
 * Creates a new staff account strictly via the privileged `manage-staff-account` Edge Function.
 */
export async function createStaffAccount(input) {
  const validationError = validateStaffCreateInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const mode = input.mode === 'password' ? 'password' : 'invite';
  const body = {
    action: 'create_staff',
    email: normalizeStaffEmail(input.email),
    full_name: String(input.full_name).trim(),
    phone: input.phone ? String(input.phone).trim() : null,
    role: input.role,
    mode,
    is_active: input.is_active !== false,
  };

  if (mode === 'password') {
    body.temporary_password = String(input.temporary_password);
  } else if (typeof window !== 'undefined' && window.location?.origin) {
    body.redirect_to = `${window.location.origin}/reset-password`;
  }

  const response = await invokeStaffEdgeFunction(body);
  return response.staff;
}

/**
 * Updates an existing staff account's name, phone, and assignable role via Edge Function.
 */
export async function updateStaffAccount(staffId, input) {
  if (!staffId) {
    throw new Error('Staff account identifier is required.');
  }
  const validationError = validateStaffUpdateInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const response = await invokeStaffEdgeFunction({
    action: 'update_staff',
    staff_id: staffId,
    full_name: String(input.full_name).trim(),
    phone: input.phone ? String(input.phone).trim() : null,
    role: input.role,
  });

  return response.staff;
}

/**
 * Coordinates activation/deactivation across Supabase Auth (ban/unban) and public.profiles.is_active.
 */
export async function setStaffActiveStatus(staffId, isActive) {
  if (!staffId) {
    throw new Error('Staff account identifier is required.');
  }
  if (typeof isActive !== 'boolean') {
    throw new Error('Target account active status must be a boolean.');
  }

  const response = await invokeStaffEdgeFunction({
    action: 'set_staff_status',
    staff_id: staffId,
    is_active: isActive,
  });

  return response;
}

/**
 * Triggers a Supabase Auth password reset email for an active staff member via Edge Function.
 */
export async function sendStaffPasswordReset(staffId) {
  if (!staffId) {
    throw new Error('Staff account identifier is required.');
  }

  const payload = {
    action: 'send_staff_reset',
    staff_id: staffId,
  };

  if (typeof window !== 'undefined' && window.location?.origin) {
    payload.redirect_to = `${window.location.origin}/reset-password`;
  }

  return invokeStaffEdgeFunction(payload);
}
