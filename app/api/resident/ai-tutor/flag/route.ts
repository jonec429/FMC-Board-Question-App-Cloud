import { NextResponse } from 'next/server';
import { getAdminSupabase, getAuthenticatedUser } from '@/lib/supabaseServer';
import { AiTutorCitation, AiTutorTier } from '@/lib/aiTutorTypes';
import { Json } from '@/lib/database.types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  const { user, errorResponse } = await getAuthenticatedUser(request);
  if (!user || errorResponse) {
    return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: {
    questionId?: unknown;
    actionType?: unknown;
    tier?: unknown;
    userPrompt?: unknown;
    aiResponse?: unknown;
    citations?: unknown;
    residentNote?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
  const actionType = typeof body.actionType === 'string' ? body.actionType.trim() : '';
  const tier: AiTutorTier = body.tier === 'tier2' ? 'tier2' : 'tier1';
  const aiResponse = typeof body.aiResponse === 'string' ? body.aiResponse.trim() : '';
  const userPrompt =
    typeof body.userPrompt === 'string' ? body.userPrompt.trim().slice(0, 1000) : null;
  const residentNote =
    typeof body.residentNote === 'string' ? body.residentNote.trim().slice(0, 1000) : null;

  if (!questionId || !actionType || !aiResponse) {
    return NextResponse.json(
      { error: 'Missing required fields: questionId, actionType, aiResponse' },
      { status: 400 }
    );
  }

  const rawCitations = Array.isArray(body.citations) ? body.citations : [];
  const citations: AiTutorCitation[] = rawCitations
    .filter(
      (c): c is AiTutorCitation =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as AiTutorCitation).title === 'string' &&
        typeof (c as AiTutorCitation).domain === 'string' &&
        typeof (c as AiTutorCitation).uri === 'string'
    )
    .slice(0, 20);

  try {
    const adminSupabase = getAdminSupabase();
    const { data, error } = await adminSupabase
      .from('ai_tutor_flags')
      .insert({
        user_id: user.id,
        question_id: questionId,
        action_type: actionType,
        tier,
        user_prompt: userPrompt,
        ai_response: aiResponse.slice(0, 8000),
        citations: citations as unknown as Json,
        resident_note: residentNote,
        status: 'open',
      })
      .select('id')
      .single();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json(
          {
            error:
              'AI flag table is not yet created in Supabase. Ask an admin to run migration 20261214_ai_tutor_tables.sql.',
          },
          { status: 503 }
        );
      }
      console.error('[ai-tutor/flag] Insert failed:', error);
      return NextResponse.json({ error: 'Failed to submit flag' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, id: data?.id });
  } catch (err) {
    console.error('[ai-tutor/flag] Unexpected error:', err);
    return NextResponse.json({ error: 'Failed to submit flag' }, { status: 500 });
  }
}
