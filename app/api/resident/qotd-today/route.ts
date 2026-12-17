import { NextResponse } from 'next/server';
import { getAdminSupabase, getAuthenticatedUser } from '@/lib/supabaseServer';
import { getEasternDateString, isPastNoonEastern } from '@/lib/timezone';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  const { user, errorResponse } = await getAuthenticatedUser(request);
  if (!user || errorResponse) {
    return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const adminSupabase = getAdminSupabase();
  const todayStr = getEasternDateString();
  const pastNoon = isPastNoonEastern();

  const { data, error } = await adminSupabase
    .from('qotd_schedule')
    .select('question:questions(*)')
    .eq('schedule_date', todayStr)
    .maybeSingle();

  if (error || !data?.question) {
    return NextResponse.json(
      { question: null, pastNoon },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawQuestion = Array.isArray(data.question) ? data.question[0] : data.question;
  if (!rawQuestion) {
    return NextResponse.json(
      { question: null, pastNoon },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Strictly strip answer key and explanation before 12:30 PM Eastern
  const safeQuestion = pastNoon
    ? rawQuestion
    : {
        ...rawQuestion,
        correct_index: null,
        explanation: null,
      };

  return NextResponse.json(
    { question: safeQuestion, pastNoon },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
