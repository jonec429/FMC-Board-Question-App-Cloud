import { NextResponse } from 'next/server';
import { getAdminSupabase, getAuthenticatedUser } from '@/lib/supabaseServer';
import { SUPER_ADMIN_EMAILS } from '@/lib/roles';
import { getCurrentAcademicYear, deriveLabel, isGraduated } from '@/lib/academicYear';
import { computeMaxQotdStreak, computeQotdStreak } from '@/lib/streaks';
import { getTodayDateString } from '@/lib/qotd';
import { ChallengeResidentStanding, ChallengeStandingsResponse } from '@/lib/types';

export const dynamic = 'force-dynamic';

const STREAK_SAVER_PLACEHOLDER_QID = '00000000-0000-0000-0000-000000000001';

export async function GET(request: Request) {
  try {
    const { user, errorResponse } = await getAuthenticatedUser(request);
    if (!user || errorResponse) {
      return errorResponse || NextResponse.json({ error: 'Unauthorized: Missing or invalid token' }, { status: 401 });
    }

    const supabaseAdmin = getAdminSupabase();
    const callerEmail = (user.email || '').toLowerCase().trim();

    const { searchParams } = new URL(request.url);
    const academicYearParam = searchParams.get('academicYear');
    const parsedYear = academicYearParam ? parseInt(academicYearParam, 10) : 0;
    // Fall back to current academic year if 0 or invalid (challenge is AY specific)
    const academicYear = parsedYear > 2000 ? parsedYear : getCurrentAcademicYear();

    // Academic year date range (e.g. AY 2027 runs July 1, 2026 -> June 30, 2027)
    const ayStartDate = `${academicYear - 1}-07-01T00:00:00.000Z`;
    const ayEndDate = `${academicYear}-07-01T00:00:00.000Z`;

    // 1. Fetch active curriculum blocks for this academic year (excluding demo)
    const { data: blocksData, error: blocksErr } = await supabaseAdmin
      .from('blocks')
      .select('id, title, block_type, is_archived, academic_year')
      .eq('academic_year', academicYear)
      .eq('is_archived', false);

    if (blocksErr) throw blocksErr;

    // Fetch block schedule to filter out future blocks not yet assigned/due
    const { data: scheduleData } = await supabaseAdmin
      .from('block_schedule')
      .select('block_id, start_date, end_date');

    const schedMap = new Map<string, any>();
    (scheduleData || []).forEach((s) => {
      if (s.block_id) schedMap.set(s.block_id, s);
    });

    const todayStr = getTodayDateString();
    const requiredBlocks = (blocksData || []).filter((b) => {
      if (
        b.block_type === 'demo' ||
        b.title?.toLowerCase().includes('demo') ||
        b.block_type === 'bonus' ||
        b.title?.toLowerCase().includes('bonus')
      ) return false;
      const sched = schedMap.get(b.id);
      if (sched && sched.start_date && sched.start_date > todayStr) return false;
      return true;
    });
    const requiredBlockTitles = requiredBlocks.map((b) => b.title);
    const totalRequiredBlocks = requiredBlocks.length;

    const showGraduatesParam = searchParams.get('showGraduates') === 'true';

    // 2. Fetch active roster (excluding faculty)
    const { data: rosterData, error: rosterErr } = await supabaseAdmin
      .from('authorized_roster')
      .select('email, name, pgy, cohort_year, status, pgy_override, track, role')
      .neq('pgy', 'Faculty');

    if (rosterErr) throw rosterErr;

    // Determine whether the caller is an admin/faculty member (can view peer blockAudits)
    const isSuperAdmin = Boolean(
      callerEmail && SUPER_ADMIN_EMAILS.some((e) => e.toLowerCase() === callerEmail)
    );
    let isCallerPrivileged = isSuperAdmin;
    if (!isCallerPrivileged && callerEmail) {
      const { data: callerRoster } = await supabaseAdmin
        .from('authorized_roster')
        .select('role, pgy, track')
        .ilike('email', callerEmail)
        .maybeSingle();
      if (callerRoster) {
        const crRole = (callerRoster.role || '').toLowerCase();
        isCallerPrivileged =
          crRole === 'admin' ||
          crRole === 'faculty' ||
          crRole === 'gme_staff' ||
          (callerRoster.pgy || '').toLowerCase() === 'faculty' ||
          (callerRoster.track || '').toLowerCase() === 'faculty';
      }
    }

    const activeRoster = (rosterData || []).filter((r) => 
      r.status !== 'archived' && 
      r.status !== 'inactive' &&
      (r.track || '').toLowerCase() !== 'faculty' &&
      (r.role || '').toLowerCase() !== 'faculty' &&
      (r.role || '').toLowerCase() !== 'admin' &&
      (showGraduatesParam || !isGraduated(r, academicYear))
    );

    // 3. Fetch user profiles
    const { data: profilesData } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name, pgy');

    const profileByEmail = new Map<string, any>();
    const profileByUserId = new Map<string, any>();
    (profilesData || []).forEach((p) => {
      if (p.email) profileByEmail.set(p.email.toLowerCase(), p);
      if (p.id) profileByUserId.set(p.id, p);
    });

    // 4. Fetch results for this academic year (paginated to overcome PostgREST 1000 limit)
    const resultsData: Array<{
      user_id: string | null;
      legacy_email: string | null;
      topic: string | null;
      academic_points: number | null;
      timing_status: string | null;
      score: number | null;
      total: number | null;
      percentage: number | null;
      created_at: string | null;
    }> = [];
    let resPage = 0;
    const resPageSize = 1000;
    while (true) {
      const { data: pageData, error: pageErr } = await supabaseAdmin
        .from('results')
        .select('user_id, legacy_email, topic, academic_points, timing_status, score, total, percentage, created_at')
        .eq('academic_year', academicYear)
        .order('id', { ascending: true })
        .range(resPage * resPageSize, (resPage + 1) * resPageSize - 1);

      if (pageErr) throw pageErr;
      if (!pageData || pageData.length === 0) break;
      resultsData.push(...pageData);
      if (pageData.length < resPageSize) break;
      resPage++;
    }

    // 5. Fetch user streaks
    const { data: streaksData } = await supabaseAdmin
      .from('user_streaks')
      .select('user_id, current_qotd_streak, max_qotd_streak, last_qotd_date');

    const streakByUserId = new Map<string, any>();
    (streaksData || []).forEach((s) => {
      if (s.user_id) streakByUserId.set(s.user_id, s);
    });

    // 6. Fetch QOTD attempts for this academic year (paginate if large)
    const qotdAttempts: Array<{ user_id: string; question_id: string | null; created_at: string }> = [];
    let page = 0;
    const pageSize = 1000;
    while (true) {
      const { data: pageData, error: pageErr } = await supabaseAdmin
        .from('question_attempts')
        .select('user_id, question_id, created_at')
        .eq('is_qotd', true)
        .gte('created_at', ayStartDate)
        .lt('created_at', ayEndDate)
        .order('id', { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (pageErr) throw pageErr;
      if (!pageData || pageData.length === 0) break;
      qotdAttempts.push(...pageData);
      if (pageData.length < pageSize) break;
      page++;
    }

    const qotdAttemptsByUserId = new Map<string, Array<{ question_id: string | null; created_at: string }>>();
    qotdAttempts.forEach((qa) => {
      if (!qa.user_id || !qa.created_at) return;
      const list = qotdAttemptsByUserId.get(qa.user_id) || [];
      list.push({ question_id: qa.question_id, created_at: qa.created_at });
      qotdAttemptsByUserId.set(qa.user_id, list);
    });

    // 7. Assemble per-resident stats
    const rawStandings = activeRoster.map((resident) => {
      const email = resident.email?.toLowerCase() || '';
      const prof = profileByEmail.get(email);
      const uid = prof?.id || null;
      const name = resident.name || prof?.full_name || email;
      const pgy = deriveLabel(resident, academicYear) || resident.pgy || 'Resident';

      // Gather this resident's results
      const resList = (resultsData || []).filter(
        (r) => (uid && r.user_id === uid) || (r.legacy_email && r.legacy_email.toLowerCase() === email)
      );

      let attendancePoints = 0;
      let manualPoints = 0;
      const topicBestPts = new Map<string, number>();
      const completedBlockTitles = new Set<string>();

      resList.forEach((r) => {
        const top = r.topic || '';
        if (/\[attendance\]/i.test(top)) {
          attendancePoints += (r.academic_points || 1);
        } else if (/\[manual\]/i.test(top)) {
          manualPoints += (r.academic_points || 0);
        } else {
          const cur = topicBestPts.get(top) || 0;
          if ((r.academic_points || 0) > cur || !topicBestPts.has(top)) {
            topicBestPts.set(top, r.academic_points || 0);
          }

          // Check if this result represents completion of a required curriculum block
          // Note: "even if it was completed late" -> timing_status === 'Late' or score/total exists
          if (r.timing_status != null || (r.academic_points || 0) > 0 || (r.total || 0) > 0) {
            const cleanTop = top.trim().toLowerCase();
            const matched = requiredBlocks.find((b) => {
              const bTitle = (b.title || '').trim().toLowerCase();
              return cleanTop === bTitle || cleanTop.startsWith(bTitle) || (b.id && (r as any).quiz_id === b.id);
            });
            if (matched) {
              completedBlockTitles.add(matched.title);
            }
          }
        }
      });

      const blockPoints = Array.from(topicBestPts.values()).reduce((a, b) => a + b, 0);
      const totalAp = blockPoints + attendancePoints + manualPoints;

      // QOTD and streaks
      const userQotdEntries = uid ? (qotdAttemptsByUserId.get(uid) || []) : [];
      // Exclude Streak Saver Demo Q1 placeholder from QOTD count, while keeping its date for streak continuity
      const qotdCompletedCount = userQotdEntries.filter(
        (entry) => entry.question_id !== STREAK_SAVER_PLACEHOLDER_QID
      ).length;

      // Calculate max streak strictly within this academic year from real attempts timestamps
      const qotdDateStrings = userQotdEntries.map((entry) => getTodayDateString(new Date(entry.created_at)));
      const longestStreak = computeMaxQotdStreak(qotdDateStrings);
      const currentStreak = computeQotdStreak(qotdDateStrings, getTodayDateString());

      const completedTitlesArray = Array.from(completedBlockTitles);
      const completedBlocksCount = completedTitlesArray.length;
      const missingBlockTitles = requiredBlockTitles.filter((t) => !completedBlockTitles.has(t));
      const isEligible = totalRequiredBlocks > 0 && completedBlocksCount >= totalRequiredBlocks;

      const isCallerRow = (uid && uid === user.id) || (email && email === callerEmail);
      const includeBlockAudit = isCallerPrivileged || isCallerRow;

      // Detailed Block Audit for verifying and spot checking (restricted to caller's own row or faculty/admin)
      const blockAudit = includeBlockAudit
        ? requiredBlocks.map((b) => {
            const bTitle = (b.title || '').trim().toLowerCase();
            const res = resList.find((r) => {
              const rTop = (r.topic || '').trim().toLowerCase();
              return rTop === bTitle || rTop.startsWith(bTitle) || (b.id && (r as any).quiz_id === b.id);
            });
            const isDone = !!res && (res.timing_status != null || (res.academic_points || 0) > 0 || (res.total || 0) > 0);
            return {
              title: b.title,
              isCompleted: isDone,
              timingStatus: res?.timing_status || (isDone ? 'Completed' : 'Missing'),
              score: res?.score ?? null,
              total: res?.total ?? null,
              percentage: res?.percentage ?? null,
              academicPoints: res?.academic_points ?? 0,
              completedAt: res?.created_at ?? null,
            };
          })
        : [];

      return {
        userId: uid,
        email,
        name,
        pgy,
        completedBlocksCount,
        totalRequiredBlocks,
        isEligible,
        completedBlockTitles: completedTitlesArray,
        missingBlockTitles,
        blockAudit,
        totalAp,
        blockPoints,
        attendancePoints,
        manualPoints,
        rankAp: 0,
        eligibleRankAp: null as number | null,
        qotdCompletedCount,
        rankQotd: 0,
        eligibleRankQotd: null as number | null,
        longestStreak,
        currentStreak,
        rankStreak: 0,
        eligibleRankStreak: null as number | null,
        potentialWinnings: 0,
        winningCategories: [] as string[],
      };
    });

    // 8. Assign Rankings (standard competition ranking so ties share rank & eligibility)
    const assignCompetitionRanks = <T,>(
      sorted: T[],
      getValue: (item: T) => number,
      setOverallRank: (item: T, rank: number) => void,
      isElig: (item: T) => boolean,
      setEligibleRank: (item: T, rank: number) => void
    ) => {
      let lastVal: number | null = null;
      let currentRank = 0;
      sorted.forEach((s, idx) => {
        const val = getValue(s);
        if (lastVal === null || val !== lastVal) {
          currentRank = idx + 1;
          lastVal = val;
        }
        setOverallRank(s, currentRank);
      });

      const eligList = sorted.filter(isElig);
      let lastEligVal: number | null = null;
      let currentEligRank = 0;
      eligList.forEach((s, idx) => {
        const val = getValue(s);
        if (lastEligVal === null || val !== lastEligVal) {
          currentEligRank = idx + 1;
          lastEligVal = val;
        }
        setEligibleRank(s, currentEligRank);
      });
    };

    const sortedByAp = [...rawStandings].sort((a, b) => b.totalAp - a.totalAp);
    assignCompetitionRanks(
      sortedByAp,
      (s) => s.totalAp,
      (s, r) => { s.rankAp = r; },
      (s) => s.isEligible,
      (s, r) => { s.eligibleRankAp = r; }
    );

    const sortedByQotd = [...rawStandings].sort((a, b) => b.qotdCompletedCount - a.qotdCompletedCount);
    assignCompetitionRanks(
      sortedByQotd,
      (s) => s.qotdCompletedCount,
      (s, r) => { s.rankQotd = r; },
      (s) => s.isEligible,
      (s, r) => { s.eligibleRankQotd = r; }
    );

    const sortedByStreak = [...rawStandings].sort((a, b) => b.longestStreak - a.longestStreak);
    assignCompetitionRanks(
      sortedByStreak,
      (s) => s.longestStreak,
      (s, r) => { s.rankStreak = r; },
      (s) => s.isEligible,
      (s, r) => { s.eligibleRankStreak = r; }
    );

    // 9. Assign Projected Prizes ($50 per won challenge for rank 1 eligible)
    rawStandings.forEach((s) => {
      let winTotal = 0;
      const categories: string[] = [];

      if (s.eligibleRankAp === 1) {
        winTotal += 50;
        categories.push('Most APs ($50)');
      }
      if (s.eligibleRankQotd === 1) {
        winTotal += 50;
        categories.push('Most QOTD Completed ($50)');
      }
      if (s.eligibleRankStreak === 1) {
        winTotal += 50;
        categories.push('Longest QOTD Streak ($50)');
      }

      s.potentialWinnings = winTotal;
      s.winningCategories = categories;
    });

    // Final sort by eligible first, then total AP
    const finalStandings = [...rawStandings].sort((a, b) => {
      if (a.isEligible !== b.isEligible) return Number(b.isEligible) - Number(a.isEligible);
      return b.totalAp - a.totalAp;
    });

    const eligibleStandings = rawStandings.filter((s) => s.isEligible);

    // Identify Leaders
    const topEligibleAp = eligibleStandings.sort((a, b) => b.totalAp - a.totalAp);
    const topEligibleQotd = [...eligibleStandings].sort((a, b) => b.qotdCompletedCount - a.qotdCompletedCount);
    const topEligibleStreak = [...eligibleStandings].sort((a, b) => b.longestStreak - a.longestStreak);

    const response: ChallengeStandingsResponse = {
      academicYear,
      totalRequiredBlocks,
      requiredBlockTitles,
      standings: finalStandings,
      eligibleCount: eligibleStandings.length,
      totalResidentCount: activeRoster.length,
      leaders: {
        ap: {
          overall: sortedByAp[0] || null,
          eligible: topEligibleAp[0] || null,
          top3Eligible: topEligibleAp.slice(0, 3),
          top3Overall: sortedByAp.slice(0, 3),
        },
        qotd: {
          overall: sortedByQotd[0] || null,
          eligible: topEligibleQotd[0] || null,
          top3Eligible: topEligibleQotd.slice(0, 3),
          top3Overall: sortedByQotd.slice(0, 3),
        },
        streak: {
          overall: sortedByStreak[0] || null,
          eligible: topEligibleStreak[0] || null,
          top3Eligible: topEligibleStreak.slice(0, 3),
          top3Overall: sortedByStreak.slice(0, 3),
        },
      },
    };

    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Error fetching challenge standings:', error);
    return NextResponse.json({ error: error.message || 'Failed to fetch challenge standings' }, { status: 500 });
  }
}
