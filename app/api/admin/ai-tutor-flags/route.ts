import { NextResponse } from 'next/server';
import { requireAdminOrFaculty } from '@/lib/supabaseServer';
import { fetchInBatches } from '@/lib/supabasePagination';
import { getEasternDateString } from '@/lib/timezone';
import { AiTutorCitation, AiTutorFlagRecord, AiTutorFlagStatus } from '@/lib/aiTutorTypes';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const VALID_STATUSES = new Set<AiTutorFlagStatus>(['open', 'reviewed', 'resolved', 'dismissed']);

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = err.message || '';
  return /relation .* does not exist|could not find the table/i.test(msg);
}

export async function GET(request: Request) {
  const auth = await requireAdminOrFaculty(request);
  if (!auth.authorized || !auth.adminSupabase) {
    return auth.errorResponse || NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const adminSupabase = auth.adminSupabase;
  const { searchParams } = new URL(request.url);
  const statusFilter = (searchParams.get('status') || 'all').toLowerCase().trim();

  try {
    let flagsQuery = adminSupabase
      .from('ai_tutor_flags')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);

    if (statusFilter !== 'all' && VALID_STATUSES.has(statusFilter as AiTutorFlagStatus)) {
      flagsQuery = flagsQuery.eq('status', statusFilter);
    }

    const todayEastern = getEasternDateString();
    const sevenDaysAgoDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    const sevenDaysAgoStr = getEasternDateString(sevenDaysAgoDate);

    const [flagsRes, usageRes] = await Promise.all([
      flagsQuery,
      adminSupabase
        .from('ai_tutor_usage')
        .select('usage_date, request_count, tier2_count')
        .gte('usage_date', sevenDaysAgoStr),
    ]);

    if (flagsRes.error) {
      if (isMissingTableError(flagsRes.error)) {
        return NextResponse.json({
          flags: [],
          usageSummary: { todayRequests: 0, sevenDayRequests: 0, sevenDayTier2: 0 },
          migrationPending: true,
        });
      }
      console.error('[admin/ai-tutor-flags] Fetch error:', flagsRes.error);
      return NextResponse.json({ error: 'Failed to load AI tutor flags' }, { status: 500 });
    }

    const rawFlags = flagsRes.data || [];

    // Aggregate usage metrics
    let todayRequests = 0;
    let sevenDayRequests = 0;
    let sevenDayTier2 = 0;
    if (!usageRes.error && Array.isArray(usageRes.data)) {
      for (const row of usageRes.data) {
        const reqs = row.request_count || 0;
        const t2 = row.tier2_count || 0;
        sevenDayRequests += reqs;
        sevenDayTier2 += t2;
        if (row.usage_date === todayEastern) {
          todayRequests += reqs;
        }
      }
    }

    const questionIds = Array.from(new Set(rawFlags.map((f) => f.question_id).filter(Boolean)));
    const userIds = Array.from(
      new Set(rawFlags.map((f) => f.user_id).filter((id): id is string => Boolean(id)))
    );

    const [questionsData, profilesData, rosterData] = await Promise.all([
      questionIds.length > 0
        ? fetchInBatches<{
            id: string;
            year: string | null;
            resource_link: string | null;
            category: string | null;
            question_text: string;
          }>(questionIds, (batchIds) =>
            adminSupabase
              .from('questions')
              .select('id, year, resource_link, category, question_text')
              .in('id', batchIds)
          )
        : Promise.resolve([]),
      userIds.length > 0
        ? fetchInBatches<{
            id: string;
            email: string | null;
            full_name: string | null;
            pgy: string | null;
          }>(userIds, (batchIds) =>
            adminSupabase
              .from('profiles')
              .select('id, email, full_name, pgy')
              .in('id', batchIds)
          )
        : Promise.resolve([]),
      adminSupabase.from('authorized_roster').select('email, name, pgy'),
    ]);

    const questionMap = new Map(questionsData.map((q) => [q.id, q]));
    const profileMap = new Map(profilesData.map((p) => [p.id, p]));
    const rosterByEmail = new Map(
      (rosterData.data || []).map((r) => [(r.email || '').toLowerCase().trim(), r])
    );

    const flags: AiTutorFlagRecord[] = rawFlags.map((row) => {
      const q = questionMap.get(row.question_id);
      const prof = row.user_id ? profileMap.get(row.user_id) : null;
      const emailKey = (prof?.email || '').toLowerCase().trim();
      const roster = emailKey ? rosterByEmail.get(emailKey) : null;

      const reporterName =
        roster?.name || prof?.full_name || prof?.email || 'Unknown Resident';
      const reporterPgy = roster?.pgy || prof?.pgy || null;

      const citations = Array.isArray(row.citations)
        ? (row.citations as unknown as AiTutorCitation[])
        : [];

      return {
        id: row.id,
        user_id: row.user_id,
        reporter_name: reporterName,
        reporter_pgy: reporterPgy,
        question_id: row.question_id,
        question_year: q?.year || null,
        question_resource_link: q?.resource_link ?? null,
        question_category: q?.category || null,
        question_text: q?.question_text || null,
        action_type: row.action_type,
        tier: row.tier === 'tier2' ? 'tier2' : 'tier1',
        user_prompt: row.user_prompt,
        ai_response: row.ai_response,
        citations,
        resident_note: row.resident_note,
        status: VALID_STATUSES.has(row.status as AiTutorFlagStatus)
          ? (row.status as AiTutorFlagStatus)
          : 'open',
        admin_notes: row.admin_notes,
        reviewed_by: row.reviewed_by,
        reviewed_at: row.reviewed_at,
        created_at: row.created_at,
      };
    });

    return NextResponse.json({
      flags,
      usageSummary: {
        todayRequests,
        sevenDayRequests,
        sevenDayTier2,
      },
      migrationPending: false,
    });
  } catch (err) {
    console.error('[admin/ai-tutor-flags] Unexpected error:', err);
    return NextResponse.json({ error: 'Failed to load AI tutor flags' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await requireAdminOrFaculty(request);
  if (!auth.authorized || !auth.adminSupabase || !auth.user) {
    return auth.errorResponse || NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  let body: {
    id?: unknown;
    status?: unknown;
    admin_notes?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const status = typeof body.status === 'string' ? (body.status.trim() as AiTutorFlagStatus) : null;
  const adminNotes =
    typeof body.admin_notes === 'string' ? body.admin_notes.trim().slice(0, 2000) : null;

  if (!id || !status || !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: 'Valid id and status are required' }, { status: 400 });
  }

  try {
    const { data, error } = await auth.adminSupabase
      .from('ai_tutor_flags')
      .update({
        status,
        admin_notes: adminNotes,
        reviewed_by: auth.user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id, status, admin_notes, reviewed_by, reviewed_at')
      .single();

    if (error) {
      console.error('[admin/ai-tutor-flags] Update error:', error);
      return NextResponse.json({ error: 'Failed to update flag' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, flag: data });
  } catch (err) {
    console.error('[admin/ai-tutor-flags] Unexpected PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update flag' }, { status: 500 });
  }
}
