import { supabase } from '../lib/supabase/client';

/**
 * Record a genuine admin action in append-only activity_logs.
 * Never log secrets, passwords, tokens, or unnecessary personal data.
 */
export async function recordAdminActivity({
  actorId = null,
  action,
  entityType,
  entityId = null,
  summary,
  metadata = {},
}) {
  if (!supabase || !action || !entityType || !summary) return;
  try {
    let resolvedActorId = actorId;
    if (!resolvedActorId) {
      const { data } = await supabase.auth.getUser();
      resolvedActorId = data?.user?.id || null;
    }
    await supabase.from('activity_logs').insert({
      actor_id: resolvedActorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      metadata,
    });
  } catch (err) {
    console.warn('Activity log insert failed:', err?.message || err);
  }
}
