import { NextResponse } from 'next/server';
import { getAdminSupabase, getAuthenticatedUser } from '@/lib/supabaseServer';
import { getEasternDateString, isPastNoonEastern } from '@/lib/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  const { user, errorResponse } = await getAuthenticatedUser(request);
  if (!user || errorResponse) {
    return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { questionId?: unknown; selectedIndex?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const questionId = typeof body.questionId === 'string' ? body.questionId.trim() : '';
  const selectedIndex =
    typeof body.selectedIndex === 'number' && Number.isInteger(body.selectedIndex)
      ? body.selectedIndex
      : null;

  if (!questionId) {
    return NextResponse.json({ error: 'Missing required field: questionId' }, { status: 400 });
  }

  const adminSupabase = getAdminSupabase();
  const pastNoon = isPastNoonEastern();
  const todayStr = getEasternDateString();

  const { data: qRow, error: qErr } = await adminSupabase
    .from('questions')
    .select('id, correct_index')
    .eq('id', questionId)
    .maybeSingle();

  if (qErr || !qRow) {
    return NextResponse.json({ error: 'Question not found' }, { status: 404 });
  }

  const isCorrect = selectedIndex !== null && selectedIndex === qRow.correct_index;

  const { error: insertErr } = await adminSupabase.from('question_attempts').insert({
    user_id: user.id,
    question_id: questionId,
    is_correct: isCorrect,
    selected_index: selectedIndex,
    is_qotd: true,
  });

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  // Update correct-streak server-side so pre-12:30 PM submissions don't need to leak isCorrect
  try {
    const { data: streakRow } = await adminSupabase
      .from('user_streaks')
      .select('current_qotd_correct_streak, max_qotd_correct_streak, last_qotd_date')
      .eq('user_id', user.id)
      .maybeSingle();

    if (streakRow && streakRow.last_qotd_date !== todayStr) {
      const nextCorrectStreak = isCorrect ? (streakRow.current_qotd_correct_streak || 0) + 1 : 0;
      const nextMaxCorrectStreak = Math.max(
        streakRow.max_qotd_correct_streak || 0,
        nextCorrectStreak
      );
      await adminSupabase
        .from('user_streaks')
        .update({
          current_qotd_correct_streak: nextCorrectStreak,
          max_qotd_correct_streak: nextMaxCorrectStreak,
        })
        .eq('user_id', user.id);
    }
  } catch {
    // Non-fatal; processGamification also evaluates badges
  }

  return NextResponse.json(
    {
      ok: true,
      pastNoon,
      isCorrect: pastNoon ? isCorrect : null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
