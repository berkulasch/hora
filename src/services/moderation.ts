import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type ReportableKind = 'post' | 'community_photo' | 'comment' | 'user';

/**
 * Posts a report to the `content_reports` table. Rows are opaque to end
 * users — an admin queue reviews and acts on them out of band. This is the
 * store-review floor: every app that carries user-generated content needs a
 * reporting mechanism, and every reported item needs to be actionable.
 *
 * If Supabase isn't configured (offline dev), the call resolves silently so
 * the UI can still show "Thanks — we'll review." rather than an error.
 */
export async function reportContent(params: {
  reporterUid: string;
  targetKind: ReportableKind;
  targetId: string;
  /** Free-text reason from the reporter. Optional — a bare "report" is
   *  still valid; the reviewer decides. */
  reason?: string;
}): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.from('content_reports').insert({
    reporter_uid: params.reporterUid,
    target_kind: params.targetKind,
    target_id: params.targetId,
    reason: params.reason ?? null,
  });
  if (error) throw new Error(error.message);
}
