import { NextResponse } from 'next/server';
import { getAdminSupabase, requireAdminOrFaculty } from '@/lib/supabaseServer';
import { getEasternDateString, isPastNoonEastern } from '@/lib/timezone';
import { runAiTutor } from '@/lib/aiTutor';
import {
  AiTutorAction,
  AiTutorHistoryTurn,
  MAX_FOLLOWUP_CHARS,
  MAX_FOLLOWUP_TURNS,
} from '@/lib/aiTutorTypes';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const VALID_ACTIONS = new Set<AiTutorAction>([
  'why_wrong',
  'compare_choices',
  'memory_hook',
  'vignette_twist',
  'pathophysiology',
  'followup',
  'check_guidelines',
]);

const RESIDENT_DAILY_LIMIT = 40;
const FACULTY_DAILY_LIMIT = 100;

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = err.message || '';
  return /relation .* does not exist|could not find the table/i.test(msg);
}

export async function POST(request: Request) {
  if (process.env.AI_TUTOR_ENABLED === 'false') {
    return NextResponse.json(
      { error: 'AI Board Prep Tutor is temporarily disabled by program administrators.' },
      { status: 503 }
    );
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json(
      { error: 'AI Board Prep Tutor is not configured yet (missing GEMINI_API_KEY on server).' },
      { status: 503 }
    );
  }

  const auth = await requireAdminOrFaculty(request);
  if (!auth.user) {
    return auth.errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const user = auth.user;
  const isPrivileged = Boolean(auth.authorized);
  const adminSupabase = auth.adminSupabase || getAdminSupabase();

  let body: {
    questionId?: unknown;
    action?: unknown;
    selectedIndex?: unknown;
    followUpMessage?: unknown;
    history?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
  const action = typeof body.action === 'string' ? (body.action.trim() as AiTutorAction) : ('' as AiTutorAction);

  if (!questionId) {
    return NextResponse.json({ error: 'Missing required field: questionId' }, { status: 400 });
  }
  if (!VALID_ACTIONS.has(action)) {
    return NextResponse.json({ error: 'Invalid AI tutor action requested' }, { status: 400 });
  }

  if (action === 'followup' && process.env.AI_TUTOR_ALLOW_FOLLOWUPS === 'false') {
    return NextResponse.json(
      { error: 'Free-text follow-up questions are currently disabled; please use the 1-tap study actions.' },
      { status: 403 }
    );
  }

  const selectedIndex =
    typeof body.selectedIndex === 'number' && Number.isInteger(body.selectedIndex)
      ? body.selectedIndex
      : null;

  const followUpMessage =
    typeof body.followUpMessage === 'string'
      ? body.followUpMessage.trim().slice(0, MAX_FOLLOWUP_CHARS)
      : '';

  if (action === 'followup' && !followUpMessage) {
    return NextResponse.json({ error: 'Please enter a follow-up question.' }, { status: 400 });
  }

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const sanitizedHistory: AiTutorHistoryTurn[] = rawHistory
    .filter(
      (item): item is { role: 'user' | 'assistant'; content: string } =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string'
    )
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 1500),
    }));

  const priorUserTurns = sanitizedHistory.filter((t) => t.role === 'user').length;
  if (action === 'followup' && priorUserTurns >= MAX_FOLLOWUP_TURNS) {
    return NextResponse.json(
      { error: `Maximum of ${MAX_FOLLOWUP_TURNS} follow-up turns reached for this question.` },
      { status: 400 }
    );
  }

  try {
    const todayEastern = getEasternDateString();

    // Fetch authoritative question + check today's QOTD lock in parallel
    const [questionRes, qotdLockRes] = await Promise.all([
      adminSupabase
        .from('questions')
        .select('id, year, category, secondary_system, abfm_category, question_text, options, correct_index, explanation, resource_link')
        .eq('id', questionId)
        .maybeSingle(),
      adminSupabase
        .from('qotd_schedule')
        .select('schedule_date, question_id')
        .eq('schedule_date', todayEastern)
        .eq('question_id', questionId)
        .maybeSingle(),
    ]);

    if (questionRes.error) {
      console.error('[ai-tutor] Failed to load question:', questionRes.error);
      return NextResponse.json({ error: 'Failed to load question data' }, { status: 500 });
    }

    const questionRow = questionRes.data;
    if (!questionRow) {
      return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    }

    // Server-side pre-12:30 PM Eastern QOTD protection
    if (qotdLockRes.data && !isPastNoonEastern() && !isPrivileged) {
      return NextResponse.json(
        {
          error:
            "Today's Question of the Day unlocks at 12:30 PM Eastern. The AI Tutor becomes available once the answer is revealed.",
        },
        { status: 403 }
      );
    }

    // Check daily rate limit
    const dailyLimit = isPrivileged ? FACULTY_DAILY_LIMIT : RESIDENT_DAILY_LIMIT;
    let currentCount = 0;
    let currentTier2Count = 0;
    let usageTableAvailable = true;

    const usageRes = await adminSupabase
      .from('ai_tutor_usage')
      .select('request_count, tier2_count')
      .eq('user_id', user.id)
      .eq('usage_date', todayEastern)
      .maybeSingle();

    if (usageRes.error) {
      if (isMissingTableError(usageRes.error)) {
        usageTableAvailable = false;
        console.warn('[ai-tutor] ai_tutor_usage table missing; skipping DB rate limit until migrated.');
      } else {
        console.error('[ai-tutor] Error reading usage:', usageRes.error);
      }
    } else if (usageRes.data) {
      currentCount = usageRes.data.request_count || 0;
      currentTier2Count = usageRes.data.tier2_count || 0;
    }

    if (usageTableAvailable && currentCount >= dailyLimit) {
      return NextResponse.json(
        {
          error: `Daily AI Tutor limit (${dailyLimit} requests/day) reached. Please review the verbatim ABFM rationale and OpenEvidence/AAFP links, or try again tomorrow.`,
        },
        { status: 429 }
      );
    }

    const options = Array.isArray(questionRow.options)
      ? questionRow.options.map((o) => String(o))
      : [];

    const payload = await runAiTutor({
      question: {
        id: questionRow.id,
        year: questionRow.year,
        category: questionRow.category,
        secondary_system: questionRow.secondary_system,
        abfm_category: questionRow.abfm_category,
        question_text: questionRow.question_text,
        options,
        correct_index: questionRow.correct_index ?? 0,
        explanation: questionRow.explanation,
        resource_link: questionRow.resource_link,
      },
      action,
      selectedIndex,
      followUpMessage,
      history: sanitizedHistory,
    });

    // Record usage only when Gemini returned an actual response (not groundingUnavailable 429)
    let remainingDailyRequests = Math.max(0, dailyLimit - currentCount);
    if (usageTableAvailable && !payload.groundingUnavailable) {
      const nextCount = currentCount + 1;
      const nextTier2 = currentTier2Count + (payload.tier === 'tier2' ? 1 : 0);
      const { error: upsertErr } = await adminSupabase.from('ai_tutor_usage').upsert(
        {
          user_id: user.id,
          usage_date: todayEastern,
          request_count: nextCount,
          tier2_count: nextTier2,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,usage_date' }
      );
      if (upsertErr) {
        console.warn('[ai-tutor] Failed to update ai_tutor_usage:', upsertErr.message);
      } else {
        remainingDailyRequests = Math.max(0, dailyLimit - nextCount);
      }
    }

    return NextResponse.json({
      ...payload,
      remainingDailyRequests,
    });
  } catch (err: unknown) {
    console.error('[ai-tutor] Unexpected error:', err);
    const message =
      err instanceof Error
        ? err.message
        : 'AI Tutor failed to generate a response. Please try again.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
