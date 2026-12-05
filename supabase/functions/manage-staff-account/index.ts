import { createClient } from 'npm:@supabase/supabase-js@2';

const ASSIGNABLE_STAFF_ROLES = new Set(['manager', 'inventory_staff', 'order_staff']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+]?[0-9\s()-]{7,20}$/;
const PERMANENT_BAN_DURATION = '876000h';

const PROFILE_SELECT_FIELDS =
  'id, email, full_name, phone, role, is_active, created_at, updated_at';

function buildCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigins = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const requestOrigin = req.headers.get('Origin') || '';

  let allowOrigin = '*';
  if (configuredOrigins.length > 0) {
    allowOrigin = configuredOrigins.includes(requestOrigin)
      ? requestOrigin
      : configuredOrigins[0];
  } else if (requestOrigin) {
    allowOrigin = requestOrigin;
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function jsonResponse(
  req: Request,
  status: number,
  payload: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}

function sanitizeRedirectUrl(rawUrl: unknown, req: Request): string | undefined {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return undefined;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return undefined;
  }

  const configuredSiteUrl = (Deno.env.get('SITE_URL') || '').trim();
  const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (configuredSiteUrl) {
    try {
      allowedOrigins.push(new URL(configuredSiteUrl).origin);
    } catch {
      // Ignore invalid SITE_URL config.
    }
  }

  const requestOrigin = req.headers.get('Origin');
  if (requestOrigin) {
    allowedOrigins.push(requestOrigin);
  }

  if (allowedOrigins.length > 0 && !allowedOrigins.includes(parsed.origin)) {
    return undefined;
  }

  return `${parsed.origin}${parsed.pathname}`;
}

function sanitizeStaffProfile(row: Record<string, unknown>) {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function writeAuditLog(
  serviceClient: ReturnType<typeof createClient>,
  {
    actorId,
    action,
    entityId = null,
    summary,
    metadata = {},
  }: {
    actorId: string;
    action: string;
    entityId?: string | null;
    summary: string;
    metadata?: Record<string, unknown>;
  }
) {
  try {
    await serviceClient.from('activity_logs').insert({
      actor_id: actorId,
      action,
      entity_type: 'profile',
      entity_id: entityId,
      summary,
      metadata,
    });
  } catch {
    // Non-blocking audit insert: never expose internal errors or fail rollback cleanup.
  }
}

function validateCommonProfileFields(body: Record<string, unknown>): {
  error?: string;
  fullName?: string;
  phone?: string | null;
  role?: string;
} {
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    return { error: 'Full name must be between 2 and 120 characters.' };
  }

  let phone: string | null = null;
  if (body.phone !== null && body.phone !== undefined) {
    if (typeof body.phone !== 'string') {
      return { error: 'Phone number must be a string or null.' };
    }
    const cleanPhone = body.phone.trim();
    if (cleanPhone) {
      if (!PHONE_RE.test(cleanPhone)) {
        return { error: 'Phone number format is invalid.' };
      }
      phone = cleanPhone;
    }
  }

  const role = typeof body.role === 'string' ? body.role.trim() : '';
  if (!ASSIGNABLE_STAFF_ROLES.has(role)) {
    return { error: 'Role must be manager, inventory_staff, or order_staff.' };
  }

  return { fullName, phone, role };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, 405, { ok: false, error: 'Method not allowed.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const anonKey =
    Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(req, 500, {
      ok: false,
      error: 'Staff management service is not configured on the server.',
    });
  }

  const authHeader = req.headers.get('Authorization') || '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = bearerMatch?.[1]?.trim() || '';

  if (!accessToken) {
    return jsonResponse(req, 401, {
      ok: false,
      error: 'Authentication required.',
    });
  }

  // Strictly separate caller verification client (anon key) from privileged client
  // (service_role key without caller Authorization override, keeping auth.uid() NULL
  // so PostgreSQL profile privilege-escalation triggers authorize trusted server updates).
  const callerClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: authErr } = await callerClient.auth.getUser(accessToken);
  if (authErr || !userData?.user?.id) {
    return jsonResponse(req, 401, {
      ok: false,
      error: 'Invalid or expired authentication session.',
    });
  }

  const callerId = userData.user.id;
  const { data: callerProfile, error: callerProfileErr } = await serviceClient
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', callerId)
    .maybeSingle();

  if (callerProfileErr || !callerProfile) {
    return jsonResponse(req, 403, {
      ok: false,
      error: 'Unable to verify administrator privileges.',
    });
  }

  if (callerProfile.role !== 'admin' || callerProfile.is_active !== true) {
    return jsonResponse(req, 403, {
      ok: false,
      error: 'Forbidden: active administrator privileges are required.',
    });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(req, 400, { ok: false, error: 'Invalid JSON request payload.' });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse(req, 400, { ok: false, error: 'Malformed JSON request body.' });
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';

  // --------------------------------------------------------------------------
  // ACTION 1: CREATE STAFF ACCOUNT
  // --------------------------------------------------------------------------
  if (action === 'create_staff') {
    const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!rawEmail || rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
      return jsonResponse(req, 400, { ok: false, error: 'Valid email address is required.' });
    }

    const common = validateCommonProfileFields(body);
    if (common.error) {
      return jsonResponse(req, 400, { ok: false, error: common.error });
    }

    const mode = body.mode === 'password' ? 'password' : 'invite';
    if (body.mode !== undefined && body.mode !== 'invite' && body.mode !== 'password') {
      return jsonResponse(req, 400, { ok: false, error: 'Account creation mode must be invite or password.' });
    }

    let temporaryPassword = '';
    if (mode === 'password') {
      if (typeof body.temporary_password !== 'string') {
        return jsonResponse(req, 400, { ok: false, error: 'Temporary password is required.' });
      }
      temporaryPassword = body.temporary_password;
      if (temporaryPassword.length < 8 || temporaryPassword.length > 128) {
        return jsonResponse(req, 400, {
          ok: false,
          error: 'Temporary password must be between 8 and 128 characters.',
        });
      }
    }

    const desiredIsActive = body.is_active === undefined ? true : body.is_active;
    if (typeof desiredIsActive !== 'boolean') {
      return jsonResponse(req, 400, { ok: false, error: 'is_active must be a boolean.' });
    }

    // Never allow existing customer, admin, or staff emails to be converted or overwritten.
    const { data: existingProfiles, error: dupCheckErr } = await serviceClient
      .from('profiles')
      .select('id, email, role')
      .ilike('email', escapeLikePattern(rawEmail))
      .limit(10);

    if (dupCheckErr) {
      return jsonResponse(req, 500, {
        ok: false,
        error: 'Unable to validate email availability. Please try again.',
      });
    }

    const emailConflict = (existingProfiles || []).some(
      (row) => String(row.email || '').trim().toLowerCase() === rawEmail
    );
    if (emailConflict) {
      return jsonResponse(req, 409, {
        ok: false,
        error:
          'An account with this email already exists and cannot be converted or overwritten.',
      });
    }

    const redirectTo = sanitizeRedirectUrl(body.redirect_to, req);
    let createdAuthUserId: string | null = null;

    if (mode === 'password') {
      const { data: authCreated, error: createErr } = await serviceClient.auth.admin.createUser({
        email: rawEmail,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { full_name: common.fullName },
        ban_duration: desiredIsActive ? 'none' : PERMANENT_BAN_DURATION,
      });

      if (createErr || !authCreated?.user?.id) {
        const msg = String(createErr?.message || '').toLowerCase();
        if (msg.includes('already') || msg.includes('exists') || createErr?.status === 422) {
          return jsonResponse(req, 409, {
            ok: false,
            error:
              'An account with this email already exists and cannot be converted or overwritten.',
          });
        }
        return jsonResponse(req, 400, {
          ok: false,
          error: 'Unable to create the staff login account.',
        });
      }
      createdAuthUserId = authCreated.user.id;
    } else {
      const { data: invited, error: inviteErr } = await serviceClient.auth.admin.inviteUserByEmail(
        rawEmail,
        {
          data: { full_name: common.fullName },
          ...(redirectTo ? { redirectTo } : {}),
        }
      );

      if (inviteErr || !invited?.user?.id) {
        const msg = String(inviteErr?.message || '').toLowerCase();
        if (msg.includes('already') || msg.includes('exists') || inviteErr?.status === 422) {
          return jsonResponse(req, 409, {
            ok: false,
            error:
              'An account with this email already exists and cannot be converted or overwritten.',
          });
        }
        return jsonResponse(req, 400, {
          ok: false,
          error: 'Unable to send staff invitation email.',
        });
      }
      createdAuthUserId = invited.user.id;

      if (!desiredIsActive) {
        const { error: banErr } = await serviceClient.auth.admin.updateUserById(createdAuthUserId, {
          ban_duration: PERMANENT_BAN_DURATION,
        });
        if (banErr) {
          await serviceClient.auth.admin.deleteUser(createdAuthUserId);
          return jsonResponse(req, 500, {
            ok: false,
            error: 'Staff account creation could not be finalized and was rolled back.',
          });
        }
      }
    }

    // Verify trigger-created profile row is a brand-new default profile before assigning role.
    const { data: initialProfile, error: initFetchErr } = await serviceClient
      .from('profiles')
      .select('id, role')
      .eq('id', createdAuthUserId)
      .maybeSingle();

    if (initFetchErr || !initialProfile || initialProfile.role !== 'customer') {
      await serviceClient.auth.admin.deleteUser(createdAuthUserId);
      return jsonResponse(req, 500, {
        ok: false,
        error: 'Unable to initialize staff profile cleanly; account creation was rolled back.',
      });
    }

    const { data: updatedProfile, error: updateProfileErr } = await serviceClient
      .from('profiles')
      .update({
        full_name: common.fullName,
        phone: common.phone,
        role: common.role,
        is_active: desiredIsActive,
      })
      .eq('id', createdAuthUserId)
      .select(PROFILE_SELECT_FIELDS)
      .single();

    if (updateProfileErr || !updatedProfile) {
      await serviceClient.auth.admin.deleteUser(createdAuthUserId);
      return jsonResponse(req, 500, {
        ok: false,
        error: 'Unable to assign the requested staff role; account creation was rolled back.',
      });
    }

    await writeAuditLog(serviceClient, {
      actorId: callerId,
      action: 'staff_create',
      entityId: createdAuthUserId,
      summary: `Created ${common.role} staff account for ${rawEmail} (${mode})`,
      metadata: {
        role: common.role,
        mode,
        is_active: desiredIsActive,
      },
    });

    return jsonResponse(req, 201, {
      ok: true,
      staff: sanitizeStaffProfile(updatedProfile),
    });
  }

  // Actions below require an existing staff_id UUID.
  const staffId = typeof body.staff_id === 'string' ? body.staff_id.trim() : '';
  if (!UUID_RE.test(staffId)) {
    return jsonResponse(req, 400, { ok: false, error: 'Valid staff_id UUID is required.' });
  }

  if (staffId === callerId) {
    return jsonResponse(req, 403, {
      ok: false,
      error: 'Administrators cannot modify their own role or active status from staff management.',
    });
  }

  const { data: targetProfile, error: targetErr } = await serviceClient
    .from('profiles')
    .select(PROFILE_SELECT_FIELDS)
    .eq('id', staffId)
    .maybeSingle();

  if (targetErr) {
    return jsonResponse(req, 500, {
      ok: false,
      error: 'Unable to load the requested staff record.',
    });
  }

  if (!targetProfile) {
    return jsonResponse(req, 404, { ok: false, error: 'Staff account not found.' });
  }

  if (!ASSIGNABLE_STAFF_ROLES.has(String(targetProfile.role))) {
    return jsonResponse(req, 403, {
      ok: false,
      error: 'Only manager, inventory_staff, and order_staff accounts can be managed here.',
    });
  }

  // --------------------------------------------------------------------------
  // ACTION 2: UPDATE STAFF DETAILS / ROLE
  // --------------------------------------------------------------------------
  if (action === 'update_staff') {
    const common = validateCommonProfileFields(body);
    if (common.error) {
      return jsonResponse(req, 400, { ok: false, error: common.error });
    }

    const { data: updatedProfile, error: updateErr } = await serviceClient
      .from('profiles')
      .update({
        full_name: common.fullName,
        phone: common.phone,
        role: common.role,
      })
      .eq('id', staffId)
      .select(PROFILE_SELECT_FIELDS)
      .single();

    if (updateErr || !updatedProfile) {
      return jsonResponse(req, 500, {
        ok: false,
        error: 'Unable to update staff account details.',
      });
    }

    await writeAuditLog(serviceClient, {
      actorId: callerId,
      action: 'staff_update',
      entityId: staffId,
      summary: `Updated staff member ${updatedProfile.email} (${targetProfile.role} -> ${common.role})`,
      metadata: {
        previous_role: targetProfile.role,
        next_role: common.role,
      },
    });

    return jsonResponse(req, 200, {
      ok: true,
      staff: sanitizeStaffProfile(updatedProfile),
    });
  }

  // --------------------------------------------------------------------------
  // ACTION 3: COORDINATED & IDEMPOTENT STAFF ACTIVATION / DEACTIVATION
  // --------------------------------------------------------------------------
  if (action === 'set_staff_status') {
    if (typeof body.is_active !== 'boolean') {
      return jsonResponse(req, 400, { ok: false, error: 'is_active must be a boolean.' });
    }

    const previousActive = Boolean(targetProfile.is_active);
    const desiredActive = body.is_active;
    const previousBanDuration = previousActive ? 'none' : PERMANENT_BAN_DURATION;
    const targetBanDuration = desiredActive ? 'none' : PERMANENT_BAN_DURATION;

    // Idempotent handling: reconcile Auth ban state if status already matches.
    if (previousActive === desiredActive) {
      const { error: syncAuthErr } = await serviceClient.auth.admin.updateUserById(staffId, {
        ban_duration: targetBanDuration,
      });
      if (syncAuthErr) {
        await writeAuditLog(serviceClient, {
          actorId: callerId,
          action: 'staff_status_failed',
          entityId: staffId,
          summary: `Failed to verify Auth status sync for ${targetProfile.email}`,
          metadata: {
            desired_is_active: desiredActive,
            stage: 'idempotent_auth_sync',
          },
        });
        return jsonResponse(req, 500, {
          ok: false,
          error:
            'The status change could not be completed because account authentication synchronization failed.',
        });
      }

      return jsonResponse(req, 200, {
        ok: true,
        idempotent: true,
        staff: sanitizeStaffProfile(targetProfile),
      });
    }

    if (desiredActive === false) {
      // Deactivation order:
      // 1. Apply Auth ban first. If that fails, profile remains active (no change applied).
      // 2. Deactivate profiles.is_active. If that fails, unban Auth & confirm profile stays active
      //    so neither system is left with inconsistent access.
      const { error: authBanErr } = await serviceClient.auth.admin.updateUserById(staffId, {
        ban_duration: PERMANENT_BAN_DURATION,
      });

      if (authBanErr) {
        await writeAuditLog(serviceClient, {
          actorId: callerId,
          action: 'staff_status_failed',
          entityId: staffId,
          summary: `Failed to deactivate staff account ${targetProfile.email} (Auth step)`,
          metadata: {
            desired_is_active: false,
            stage: 'auth_ban',
          },
        });
        return jsonResponse(req, 500, {
          ok: false,
          error: 'The status change could not be completed. No account changes were applied.',
        });
      }

      const { data: updatedProfile, error: profileDeactivateErr } = await serviceClient
        .from('profiles')
        .update({ is_active: false })
        .eq('id', staffId)
        .select(PROFILE_SELECT_FIELDS)
        .single();

      if (profileDeactivateErr || !updatedProfile) {
        const { error: rollbackAuthErr } = await serviceClient.auth.admin.updateUserById(staffId, {
          ban_duration: previousBanDuration,
        });
        const { error: ensureProfileErr } = await serviceClient
          .from('profiles')
          .update({ is_active: previousActive })
          .eq('id', staffId);

        const rollbackSucceeded = !rollbackAuthErr && !ensureProfileErr;

        await writeAuditLog(serviceClient, {
          actorId: callerId,
          action: 'staff_status_failed',
          entityId: staffId,
          summary: `Failed to deactivate staff account ${targetProfile.email} (profile step)`,
          metadata: {
            desired_is_active: false,
            stage: 'profile_deactivate',
            rollback_succeeded: rollbackSucceeded,
          },
        });

        return jsonResponse(req, 500, {
          ok: false,
          error: rollbackSucceeded
            ? 'The status change could not be completed. Previous account access was restored safely.'
            : 'The status change could not be completed and automatic state restoration encountered an error. Retry or contact support.',
        });
      }

      await writeAuditLog(serviceClient, {
        actorId: callerId,
        action: 'staff_deactivate',
        entityId: staffId,
        summary: `Deactivated staff account ${updatedProfile.email} (${updatedProfile.role})`,
        metadata: {
          role: updatedProfile.role,
          is_active: false,
        },
      });

      return jsonResponse(req, 200, {
        ok: true,
        idempotent: false,
        staff: sanitizeStaffProfile(updatedProfile),
      });
    }

    // Activation order (false -> true):
    // 1. Set profiles.is_active = true.
    // 2. Unban Auth account. If unbanning fails, roll back profiles.is_active = false
    //    and re-assert Auth ban so the account remains safely inactive across both systems.
    const { data: activatedProfile, error: profileActivateErr } = await serviceClient
      .from('profiles')
      .update({ is_active: true })
      .eq('id', staffId)
      .select(PROFILE_SELECT_FIELDS)
      .single();

    if (profileActivateErr || !activatedProfile) {
      await writeAuditLog(serviceClient, {
        actorId: callerId,
        action: 'staff_status_failed',
        entityId: staffId,
        summary: `Failed to activate staff account ${targetProfile.email} (profile step)`,
        metadata: {
          desired_is_active: true,
          stage: 'profile_activate',
        },
      });
      return jsonResponse(req, 500, {
        ok: false,
        error: 'The status change could not be completed. The account remains inactive.',
      });
    }

    const { error: authUnbanErr } = await serviceClient.auth.admin.updateUserById(staffId, {
      ban_duration: 'none',
    });

    if (authUnbanErr) {
      const { error: rollbackProfileErr } = await serviceClient
        .from('profiles')
        .update({ is_active: false })
        .eq('id', staffId);
      const { error: ensureBanErr } = await serviceClient.auth.admin.updateUserById(staffId, {
        ban_duration: PERMANENT_BAN_DURATION,
      });

      const rollbackSucceeded = !rollbackProfileErr && !ensureBanErr;

      await writeAuditLog(serviceClient, {
        actorId: callerId,
        action: 'staff_status_failed',
        entityId: staffId,
        summary: `Failed to activate staff account ${targetProfile.email} (Auth unban step)`,
        metadata: {
          desired_is_active: true,
          stage: 'auth_unban',
          rollback_succeeded: rollbackSucceeded,
        },
      });

      return jsonResponse(req, 500, {
        ok: false,
        error: rollbackSucceeded
          ? 'The status change could not be completed. The account remains safely inactive.'
          : 'The status change could not be completed and automatic inactive-state restoration encountered an error.',
      });
    }

    await writeAuditLog(serviceClient, {
      actorId: callerId,
      action: 'staff_activate',
      entityId: staffId,
      summary: `Activated staff account ${activatedProfile.email} (${activatedProfile.role})`,
      metadata: {
        role: activatedProfile.role,
        is_active: true,
      },
    });

    return jsonResponse(req, 200, {
      ok: true,
      idempotent: false,
      staff: sanitizeStaffProfile(activatedProfile),
    });
  }

  // --------------------------------------------------------------------------
  // ACTION 4: SEND PASSWORD RESET EMAIL (ACTIVE STAFF ONLY)
  // --------------------------------------------------------------------------
  if (action === 'send_staff_reset') {
    if (targetProfile.is_active !== true) {
      return jsonResponse(req, 400, {
        ok: false,
        error: 'Activate the staff account before sending a password reset email.',
      });
    }

    const redirectTo = sanitizeRedirectUrl(body.redirect_to, req);
    const { error: resetErr } = await callerClient.auth.resetPasswordForEmail(
      String(targetProfile.email),
      redirectTo ? { redirectTo } : undefined
    );

    if (resetErr) {
      return jsonResponse(req, 500, {
        ok: false,
        error: 'Unable to send password reset email at this time.',
      });
    }

    await writeAuditLog(serviceClient, {
      actorId: callerId,
      action: 'staff_password_reset',
      entityId: staffId,
      summary: `Sent password reset email to staff member ${targetProfile.email}`,
      metadata: {
        role: targetProfile.role,
      },
    });

    return jsonResponse(req, 200, {
      ok: true,
      message: 'Password reset email dispatched.',
    });
  }

  return jsonResponse(req, 400, {
    ok: false,
    error: 'Unsupported action. Allowed actions: create_staff, update_staff, set_staff_status, send_staff_reset.',
  });
});
