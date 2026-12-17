import { supabase } from './supabase';
import { Badge, UserBadge, Result, Question } from '@/lib/types';
import { getTodayDateString, isPastNoon, getESTDate } from './qotd';
import {
  getEasternDateParts,
  getEasternDateString,
  isJustInTimeEastern,
  isEarlyBirdEastern,
  isWeekendEastern
} from './timezone';
import { getRecentITEYears } from './questionFilters';
import { isQuestionRemovedByAbfm } from './iteRemovedQuestions';
import { fetchAllPages, fetchInBatches } from './supabasePagination';
import { CANONICAL_CARE_DIMENSIONS } from './careDimensions';
import type { FlashcardProgressMap } from './flashcards';

export const ITE_BADGE_YEARS = ['2023', '2024', '2025', '2026'] as const;
export const ITE_SCORED_COUNTS: Record<(typeof ITE_BADGE_YEARS)[number], number> = {
  '2023': 198,
  '2024': 194,
  '2025': 192,
  '2026': 198,
};

export async function processGamification(
  userId: string,
  isQotd: boolean,
  isCorrect: boolean | null,
  questionId?: string,
  totalQuestionsAnsweredInBlock?: number,
  blockScorePercentage?: number,
  timingStatus?: string,
  topicCategory?: string,
  /** The active block's end_date (YYYY-MM-DD) — drives the "Procrastinator" badge. */
  blockDueDate?: string
) {
  try {
    const todayStr = getEasternDateString();
    const { year: estYear, month: estMonth, day: estDayNum, hour: estHour, minute: estMinute, dayOfWeek: estDay } = getEasternDateParts();
    const estNow = getESTDate();

    // 0. Fetch all existing badges to reduce DB calls during evaluation
    const { data: allBadgesData } = await supabase.from('badges').select('id, name');
    const badgeMap = new Map((allBadgesData || []).map((b: Badge) => [b.name, b.id]));
    
    // 0.5 Fetch user's existing badges to ensure we only report TRULY new badges
    const { data: existingUserBadges } = await supabase
      .from('user_badges')
      .select('badge_id')
      .eq('user_id', userId);
    const existingBadgeIds = new Set((existingUserBadges || []).map((ub: UserBadge) => ub.badge_id));
    
    const earnedBadgeIds = new Set<string>();

    const evaluateBadge = async (badgeName: string, condition: boolean, createIfNotExists?: { description: string; icon: string; type: string }) => {
      if (!condition) return;
      let badgeId = badgeMap.get(badgeName);
      
      if (!badgeId && createIfNotExists) {
        // Create the badge dynamically
        const { data: newBadge } = await supabase
          .from('badges')
          .insert({ name: badgeName, ...createIfNotExists })
          .select('id')
          .single();
        if (newBadge) {
          badgeId = newBadge.id;
          badgeMap.set(badgeName, badgeId);
        }
      }
      
      
      if (badgeId && !existingBadgeIds.has(badgeId)) {
        earnedBadgeIds.add(badgeId);
      }
    };

    // 1. Fetch user streaks
    let { data: streakData } = await supabase
      .from('user_streaks')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (!streakData) {
      // Initialize if missing
      const { data: newStreak } = await supabase
        .from('user_streaks')
        .insert({ user_id: userId })
        .select()
        .single();
      streakData = newStreak;
    }

    if (!streakData) return; // Should not happen

    // 2. Process QOTD Streaks
    if (isQotd) {
      let { current_qotd_streak, max_qotd_streak, current_qotd_correct_streak, max_qotd_correct_streak, last_qotd_date } = streakData;

      // Check if they missed a weekday
      let streakBroken = false;
      if (last_qotd_date && last_qotd_date !== todayStr) {
        // Parse YYYY-MM-DD anchored at UTC noon so DST 23h/25h shifts never corrupt the calendar iteration
        const [ly, lm, ld] = last_qotd_date.split('-').map(Number);
        const [ty, tm, td] = todayStr.split('-').map(Number);
        const todayNoon = new Date(Date.UTC(ty, tm - 1, td, 12, 0, 0));
        const tempDate = new Date(Date.UTC(ly, lm - 1, ld + 1, 12, 0, 0));

        let missedWeekdays = 0;
        while (tempDate < todayNoon) {
          const day = tempDate.getUTCDay();
          if (day !== 0 && day !== 6) {
            missedWeekdays++;
          }
          tempDate.setUTCDate(tempDate.getUTCDate() + 1);
        }

        // If they missed at least 1 weekday, or if they are submitting today but past noon (meaning they missed the 12pm deadline today, wait, the submission is blocked after 12pm anyway in UI)
        if (missedWeekdays > 0) {
          streakBroken = true;
        }
      }

      if (streakBroken) {
        current_qotd_streak = 0;
        current_qotd_correct_streak = 0;
      }

      // Increment streaks (only if they haven't already answered today)
      if (last_qotd_date !== todayStr) {
        current_qotd_streak += 1;
        max_qotd_streak = Math.max(max_qotd_streak, current_qotd_streak);

        if (isCorrect === true) {
          current_qotd_correct_streak += 1;
          max_qotd_correct_streak = Math.max(max_qotd_correct_streak, current_qotd_correct_streak);
        } else if (isCorrect === false) {
          current_qotd_correct_streak = 0;
        }
        // When isCorrect === null (pre-12:30 PM server-graded QOTD), preserve server-updated streak
      }

      // Save updated streaks
      await supabase.from('user_streaks').update({
        current_qotd_streak,
        max_qotd_streak,
        current_qotd_correct_streak,
        max_qotd_correct_streak,
        last_qotd_date: todayStr
      }).eq('user_id', userId);

      // --- BADGE EVALUATION (QOTD) ---
      await evaluateBadge('QOTD 5x Streak', current_qotd_streak >= 5, { description: 'Completed 5 Question of the Day challenges in a row.', icon: '🔥', type: 'qotd' });
      await evaluateBadge('QOTD 10x Streak', current_qotd_streak >= 10, { description: 'Completed 10 Question of the Day challenges in a row.', icon: '⚡', type: 'qotd' });
      await evaluateBadge('QOTD 30x Streak', current_qotd_streak >= 30, { description: 'Completed 30 Question of the Day challenges in a row. Legendary dedication!', icon: '🌟', type: 'qotd' });
      await evaluateBadge('QOTD 60x Streak', current_qotd_streak >= 60, { description: 'Completed 60 Question of the Day challenges in a row.', icon: '💎', type: 'qotd' });
      await evaluateBadge('QOTD 100x Streak', current_qotd_streak >= 100, { description: 'Completed 100 Question of the Day challenges in a row. Unmatched consistency!', icon: '🌠', type: 'qotd' });
      await evaluateBadge('Streak Master', current_qotd_streak >= 10, { description: 'Achieved a double-digit daily QOTD streak.', icon: '👑', type: 'qotd' });
      
      // Sharpshooter — correct QOTD answers on consecutive days (correct-streak, not just participation).
      await evaluateBadge('Sharpshooter', current_qotd_correct_streak >= 5, { description: 'Answered QOTD correctly 5 consecutive days in a row.', icon: '🎯', type: 'qotd' });
      await evaluateBadge('Sharpshooter II', current_qotd_correct_streak >= 10, { description: 'Answered QOTD correctly 10 consecutive days in a row.', icon: '🏹', type: 'qotd' });
      await evaluateBadge('Sharpshooter III', current_qotd_correct_streak >= 20, { description: 'Answered QOTD correctly 20 consecutive days in a row.', icon: '🔱', type: 'qotd' });

      // Check "Just in Time" — answered in the 5 minutes before the 12:30 PM unlock
      if (estHour === 12 && estMinute >= 25 && estMinute <= 29) {
        await evaluateBadge('Just in Time', true, { description: 'Answered QOTD in the final 5 minutes before the noon reveal.', icon: '⏳', type: 'qotd' });
      }

      // Check "First to Answer"
      if (questionId) {
        const { count } = await supabase
          .from('question_attempts')
          .select('*', { count: 'exact', head: true })
          .eq('question_id', questionId)
          .eq('is_qotd', true)
          .gte('created_at', todayStr + 'T00:00:00Z');

        // if count is exactly 1 (meaning the one they just inserted is the ONLY one)
        if (count === 1) {
          await evaluateBadge('First to Answer', true, { description: 'First resident in the residency to answer today\'s Question of the Day!', icon: '🥇', type: 'qotd' });
        }
      }

      // Time-of-day badges for QOTD
      if (estHour >= 22 || estHour < 4) {
        await evaluateBadge('Night Owl', true, { description: 'Completed questions late at night (10 PM – 4 AM).', icon: '🦉', type: 'general' });
      }
      if (isEarlyBirdEastern()) {
        await evaluateBadge('Early Bird', true, { description: 'Answered questions early in the morning before 7 AM.', icon: '🌅', type: 'general' });
      }
    }

    // 3. Process Block Badges & Streaks
    if (!isQotd && totalQuestionsAnsweredInBlock) {
      // 3a. Block Streak
      let { current_block_streak, max_block_streak, last_block_date } = streakData;

      if (timingStatus === 'On Time' || timingStatus === 'Early') {
        current_block_streak = (current_block_streak || 0) + 1;
        max_block_streak = Math.max(max_block_streak || 0, current_block_streak);
      } else if (timingStatus === 'Late') {
        current_block_streak = 0;
      }

      await supabase.from('user_streaks').update({
        current_block_streak,
        max_block_streak,
        last_block_date: estNow.toISOString()
      }).eq('user_id', userId);

      // On-time block-streak ladder
      await evaluateBadge('On a Roll', current_block_streak >= 3, { description: 'Completed 3 consecutive assigned blocks on time.', icon: '🚀', type: 'streak' });
      await evaluateBadge('Locked In', current_block_streak >= 5, { description: 'Completed 5 consecutive assigned blocks on time.', icon: '🔒', type: 'streak' });
      await evaluateBadge('Unstoppable', current_block_streak >= 10, { description: 'Completed 10 consecutive assigned blocks on time!', icon: '⚡', type: 'streak' });
      if (current_block_streak >= 5) {
        await evaluateBadge('Streak Master', true, { description: 'Maintained a 5-block on-time streak or 10-day QOTD streak.', icon: '👑', type: 'streak' });
      }

      // 3b. Badges
      await evaluateBadge('First Step', true, { description: 'Completed your very first quiz block in the application.', icon: '🌱', type: 'block' });

      if (blockScorePercentage === 100) {
        await evaluateBadge('Perfect Block', true, { description: 'Achieved a flawless 100% score on a completed block!', icon: '💯', type: 'block' });
      }

      // Comeback Kid — improved by >= 15% compared to previous block
      if (blockScorePercentage !== undefined && blockScorePercentage !== null) {
        const { data: previousBlocks } = await supabase
          .from('results')
          .select('percentage')
          .eq('user_id', userId)
          .not('topic', 'ilike', '%demo%')
          .not('topic', 'ilike', '%[attendance]%')
          .not('topic', 'ilike', '%[manual]%')
          .not('percentage', 'is', null)
          .order('created_at', { ascending: false })
          .limit(2); // index 0 is current inserted result, index 1 is previous

        if (previousBlocks && previousBlocks.length === 2) {
          const prevPercentage = previousBlocks[1].percentage;
          if (blockScorePercentage - prevPercentage >= 15) {
            await evaluateBadge('Comeback Kid', true, { description: 'Improved your block score by 15% or more compared to your last block!', icon: '🏆', type: 'block' });
          }
          if (blockScorePercentage - prevPercentage >= 20) {
            await evaluateBadge('Comeback Kid (Gold)', true, { description: 'Improved your block score by 20% or more compared to your previous block.', icon: '📈', type: 'block' });
          }
        }
      }

      if (estHour >= 22 || estHour < 4) {
        await evaluateBadge('Night Owl', true, { description: 'Completed questions late at night (10 PM – 4 AM).', icon: '🦉', type: 'general' });
      }

      if (isEarlyBirdEastern()) {
        await evaluateBadge('Early Bird', true, { description: 'Answered questions early in the morning before 7 AM.', icon: '🌅', type: 'general' });
      }

      // Weekend Warrior — block completed on a weekend (EST)
      // estDay already computed via getEasternDateParts()
      if (estDay === 0 || estDay === 6) {
        await evaluateBadge('Weekend Warrior', true, { description: 'Completed a quiz block on the weekend.', icon: '⚔️', type: 'block' });
      }

      // Check Clubs (100 - 1000 questions)
      const { count: totalQCount } = await supabase
        .from('question_attempts')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);
        
      if (totalQCount) {
        if (totalQCount >= 70) await evaluateBadge('Half Iron Man', true);
        if (totalQCount >= 100) await evaluateBadge('100 Club', true);
        if (totalQCount >= 140) await evaluateBadge('Ironman', true);
        if (totalQCount >= 200) await evaluateBadge('200 Club', true);
        if (totalQCount >= 300) await evaluateBadge('300 Club', true);
        if (totalQCount >= 400) await evaluateBadge('400 Club', true);
        if (totalQCount >= 500) await evaluateBadge('500 Club', true);
        if (totalQCount >= 600) await evaluateBadge('600 Club', true);
        if (totalQCount >= 700) await evaluateBadge('700 Club', true);
        if (totalQCount >= 800) await evaluateBadge('800 Club', true);
        if (totalQCount >= 900) await evaluateBadge('900 Club', true);
        if (totalQCount >= 1000) await evaluateBadge('1k Club', true);
        if (totalQCount >= 1500) await evaluateBadge('1.5k Club', true, { description: 'Answered 1,500 total questions across blocks, custom quizzes, and QOTD.', icon: '🚀', type: 'block' });
        if (totalQCount >= 2000) await evaluateBadge('2k Club', true, { description: 'Answered 2,000 total questions across blocks, custom quizzes, and QOTD.', icon: '🌌', type: 'block' });
        if (totalQCount >= 2500) await evaluateBadge('2.5k Club', true, { description: 'Answered 2,500 total questions across blocks, custom quizzes, and QOTD.', icon: '🛰️', type: 'block' });
        if (totalQCount >= 3000) await evaluateBadge('3k Club', true, { description: 'Answered 3,000 total questions across blocks, custom quizzes, and QOTD.', icon: '💫', type: 'block' });
      }

      // Ahead of the Curve — 3+ distinct assigned curriculum blocks submitted Early
      if (timingStatus === 'Early') {
        const { data: earlyRows } = await supabase
          .from('results')
          .select('topic')
          .eq('user_id', userId)
          .eq('timing_status', 'Early');
        const distinctEarlyTopics = new Set(
          (earlyRows || [])
            .map((r: { topic?: string | null }) => (r.topic || '').trim().toLowerCase())
            .filter(Boolean)
        );
        if (distinctEarlyTopics.size >= 3) {
          await evaluateBadge('Ahead of the Curve', true, {
            description: 'Submitted 3 assigned curriculum blocks Early (before the block start date).',
            icon: '⏩',
            type: 'block',
          });
        }
      }

      // Perfectionist — 100% on 5 different blocks. This block's result row is
      // already saved by the time gamification runs, so it's included.
      const perfectResults = await fetchAllPages<{ topic: string | null }>((from, to) =>
        supabase
          .from('results')
          .select('topic')
          .eq('user_id', userId)
          .gte('percentage', 100)
          .order('id', { ascending: true })
          .range(from, to)
      );
      if (perfectResults.length > 0) {
        const distinctPerfect = new Set(
          perfectResults
            .map((r) => r.topic)
            .filter((t: string | null) => t && !String(t).toLowerCase().includes('demo'))
        );
        await evaluateBadge('Perfectionist', distinctPerfect.size >= 5);
      }

      // Procrastinator — assigned block turned in on its last day or the day before.
      // timingStatus 'On Time'/'Early' already guarantees this is the active assigned
      // block (not a custom/mixed build), and blockDueDate is that block's end_date.
      if (blockDueDate && (timingStatus === 'On Time' || timingStatus === 'Early')) {
        const [dy, dm, dd] = String(blockDueDate).split('-').map(Number);
        const [ty, tm, td] = getTodayDateString().split('-').map(Number);
        if (dy && dm && dd && ty && tm && td) {
          const due = new Date(dy, dm - 1, dd);
          const today0 = new Date(ty, tm - 1, td);
          const daysUntilDue = Math.round((due.getTime() - today0.getTime()) / 86400000);
          if (daysUntilDue >= 0 && daysUntilDue <= 1) {
            await evaluateBadge('Procrastinator', true);
          }
        }
      }

      // 3c. Topic Master — answered every question in this category across the
      // 3 most recent ITE years (matches the app-wide freshness window).
      if (topicCategory && topicCategory !== 'Mixed Review Block' && topicCategory !== 'Demo Quiz') {
        // The 3 newest ITE years across the whole bank (dedup + sort handled by getRecentITEYears).
        const yearRows = await fetchAllPages<{ year: string }>((from, to) =>
          supabase
            .from('questions')
            .select('year')
            .not('year', 'is', null)
            .neq('year', 'Demo')
            .neq('year', 'Unspecified')
            .order('id', { ascending: true })
            .range(from, to)
        );
        const recentYears = getRecentITEYears(yearRows.map((r) => r.year));

        if (recentYears.length > 0) {
          // Target = every question in this category within those years.
          const targetQData = await fetchAllPages<{ id: string }>((from, to) =>
            supabase
              .from('questions')
              .select('id')
              .eq('category', topicCategory)
              .in('year', recentYears)
              .order('id', { ascending: true })
              .range(from, to)
          );
          const targetIds = targetQData.map((q) => q.id);

          if (targetIds.length > 0) {
            const attemptsData = await fetchInBatches<{ question_id: string }>(targetIds, (batch) =>
              fetchAllPages<{ question_id: string }>((from, to) =>
                supabase
                  .from('question_attempts')
                  .select('question_id')
                  .eq('user_id', userId)
                  .in('question_id', batch)
                  .order('id', { ascending: true })
                  .range(from, to)
              ).then((data) => ({ data, error: null }))
            );
            const uniqueAttemptedIds = new Set(attemptsData.map((a) => a.question_id));

            if (uniqueAttemptedIds.size >= targetIds.length) {
              const badgeName = `Topic Master: ${topicCategory}`;
              await evaluateBadge(badgeName, true, {
                description: `Answered every ${topicCategory} question from the 3 most recent ITEs.`,
                icon: '🎓',
                type: 'block'
              });
            }
          }
        }
      }
    }

    // 3e. Systems Explorer - answered questions across all 14 clinical systems
    const ALL_14_SYSTEMS = [
      'Cardiovascular', 'Endocrine', 'Gastrointestinal', 'Hematologic/Immune',
      'Infectious Disease', 'Musculoskeletal', 'Nephrologic', 'Neurologic',
      'Population Health/Epidemiology', 'Psychiatric/Behavioral', 'Pulmonary',
      'Reproductive/Female', 'Skin/Subcutaneous', 'Special Sensory'
    ];
    const userCategoryResults = await fetchAllPages<{ category_stats: any }>((from, to) =>
      supabase
        .from('results')
        .select('category_stats')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(from, to)
    );

    if (userCategoryResults.length > 0) {
      const coveredSystems = new Set<string>();
      userCategoryResults.forEach((r: { category_stats: any }) => {
        if (r.category_stats) {
          Object.keys(r.category_stats).forEach(cat => coveredSystems.add(cat));
        }
      });
      const hasAll14 = ALL_14_SYSTEMS.every(cat => coveredSystems.has(cat));
      if (hasAll14) {
        await evaluateBadge('Systems Explorer', true, {
          description: 'Answered questions across all 14 clinical Systems categories.',
          icon: '🩺',
          type: 'block'
        });
      }
    }

    // 3f. Repeat Master - scored 100% on a quiz of repeat questions
    if (blockScorePercentage === 100 && topicCategory?.toLowerCase().includes('repeat')) {
      await evaluateBadge('Repeat Master', true, {
        description: 'Scored 100% on a custom quiz of High-Yield Repeat questions.',
        icon: '🔁',
        type: 'block'
      });
    }

    // 3g. ITE Sprint - answered 100 questions in the fall ITE season (Sept-Oct)
    // ITE season: Sept (9) - Oct (10) in Eastern Time
    const isIteSeason = estMonth === 9 || estMonth === 10;
    if (isIteSeason && (totalQuestionsAnsweredInBlock || 0) >= 100) {
      await evaluateBadge('ITE Sprint', true, {
        description: 'Answered 100 questions during the fall ITE preparation season.',
        icon: '🏆',
        type: 'block'
      });
    }

    // 3h. ABFM Care Dimensions, Redemption Arc & Flag & Conquer
    // Prefer lightweight Postgres RPC (1 round-trip); gracefully fall back to client scan if RPC is not yet deployed.
    let cachedUserAttempts: { question_id: string; is_correct: boolean; created_at: string }[] | null = null;

    if (!isQotd && totalQuestionsAnsweredInBlock) {
      let redeemedCount = 0;
      let flagAndConquerEarned = false;
      const dimStats = new Map<string, { total: number; correct: number }>();

      const { data: rpcProgress, error: rpcErr } = await supabase.rpc('get_user_achievement_progress');
      const rpcRow = Array.isArray(rpcProgress) ? rpcProgress[0] : rpcProgress;

      if (!rpcErr && rpcRow) {
        redeemedCount = Number(rpcRow.redeemed_count) || 0;
        flagAndConquerEarned = Boolean(rpcRow.flag_and_conquer_earned);
        const rawDims = (rpcRow.care_dimension_stats || {}) as Record<string, { total?: number; correct?: number }>;
        Object.entries(rawDims).forEach(([dim, vals]) => {
          dimStats.set(dim, {
            total: Number(vals?.total) || 0,
            correct: Number(vals?.correct) || 0,
          });
        });
      } else {
        const userAttempts = await fetchAllPages<{ question_id: string; is_correct: boolean; created_at: string }>((from, to) =>
          supabase
            .from('question_attempts')
            .select('question_id, is_correct, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to)
        );
        cachedUserAttempts = userAttempts;

        if (userAttempts.length > 0) {
          const seenWrong = new Set<string>();
          const redeemed = new Set<string>();
          const latestCorrectTsByQ = new Map<string, number>();

          for (const att of userAttempts) {
            if (!att.question_id) continue;
            if (!att.is_correct) {
              seenWrong.add(att.question_id);
            } else {
              const ts = att.created_at ? new Date(att.created_at).getTime() : 0;
              const prevTs = latestCorrectTsByQ.get(att.question_id) ?? -Infinity;
              if (ts > prevTs) latestCorrectTsByQ.set(att.question_id, ts);
              if (seenWrong.has(att.question_id)) {
                redeemed.add(att.question_id);
              }
            }
          }
          redeemedCount = redeemed.size;

          // Flag & Conquer: must be flagged BEFORE the later correct attempt
          const { data: flaggedRows } = await supabase
            .from('user_flagged_questions')
            .select('question_id, created_at')
            .eq('user_id', userId);
          if (flaggedRows) {
            flagAndConquerEarned = flaggedRows.some((f: { question_id: string; created_at?: string | null }) => {
              const correctTs = latestCorrectTsByQ.get(f.question_id);
              if (correctTs === undefined) return false;
              const flagTs = f.created_at ? new Date(f.created_at).getTime() : 0;
              return correctTs > flagTs;
            });
          }

          // ABFM Care Dimensions accuracy & coverage
          const uniqueAttemptedQIds = Array.from(new Set(userAttempts.map((a) => a.question_id).filter(Boolean)));
          if (uniqueAttemptedQIds.length > 0) {
            const qMeta = await fetchInBatches<{ id: string; abfm_category: string | null }>(
              uniqueAttemptedQIds,
              async (batch) => {
                const { data, error } = await supabase
                  .from('questions')
                  .select('id, abfm_category')
                  .in('id', batch);
                return { data, error };
              }
            );

            const dimByQId = new Map<string, string>();
            qMeta.forEach((q) => {
              if (q.abfm_category) dimByQId.set(q.id, q.abfm_category);
            });

            for (const att of userAttempts) {
              const dim = dimByQId.get(att.question_id);
              if (!dim) continue;
              const entry = dimStats.get(dim) || { total: 0, correct: 0 };
              entry.total += 1;
              if (att.is_correct) entry.correct += 1;
              dimStats.set(dim, entry);
            }
          }
        }
      }

      if (redeemedCount >= 10) {
        await evaluateBadge('Redemption Arc', true, {
          description: 'Answered 10 previously missed questions correctly on a later attempt.',
          icon: '🔄',
          type: 'block',
        });
      }
      if (redeemedCount >= 25) {
        await evaluateBadge('Phoenix Rising', true, {
          description: 'Answered 25 previously missed questions correctly on a later attempt.',
          icon: '🐦‍🔥',
          type: 'block',
        });
      }
      if (redeemedCount >= 50) {
        await evaluateBadge('Clean Slate', true, {
          description: 'Answered 50 previously missed questions correctly on a later attempt.',
          icon: '🧼',
          type: 'block',
        });
      }

      if (flagAndConquerEarned) {
        await evaluateBadge('Flag & Conquer', true, {
          description: 'Flagged a question for review and later answered it correctly.',
          icon: '🚩',
          type: 'block',
        });
      }

      if (dimStats.size > 0) {
        const coveredAllDims = CANONICAL_CARE_DIMENSIONS.every((d) => (dimStats.get(d)?.total || 0) >= 1);
        if (coveredAllDims) {
          await evaluateBadge('Care Continuum', true, {
            description: 'Answered questions across all 5 ABFM Care Dimensions.',
            icon: '🧭',
            type: 'block',
          });
        }

        const careBadges: Array<{ dim: string; minQ: number; name: string; icon: string; desc: string }> = [
          { dim: 'Preventive Care', minQ: 20, name: 'Preventive Champion', icon: '🛡️', desc: 'Achieved 80% or higher accuracy across at least 20 Preventive Care questions.' },
          { dim: 'Acute Care and Diagnosis', minQ: 20, name: 'Acute Specialist', icon: '🩺', desc: 'Achieved 80% or higher accuracy across at least 20 Acute Care and Diagnosis questions.' },
          { dim: 'Chronic Care Management', minQ: 20, name: 'Chronic Care Steward', icon: '📋', desc: 'Achieved 80% or higher accuracy across at least 20 Chronic Care Management questions.' },
          { dim: 'Emergent and Urgent Care', minQ: 20, name: 'Triage Ace', icon: '🚨', desc: 'Achieved 80% or higher accuracy across at least 20 Emergent and Urgent Care questions.' },
          { dim: 'Foundations of Care', minQ: 15, name: 'Foundations Scholar', icon: '📚', desc: 'Achieved 80% or higher accuracy across at least 15 Foundations of Care questions.' },
        ];

        for (const cb of careBadges) {
          const stat = dimStats.get(cb.dim);
          if (stat && stat.total >= cb.minQ && stat.correct / stat.total >= 0.8) {
            await evaluateBadge(cb.name, true, {
              description: cb.desc,
              icon: cb.icon,
              type: 'block',
            });
          }
        }
      }

      // 3i. Bonus Block Achievements (Bonus Hunter, Gap Closer, Extra Credit)
      const isBonusCompletion =
        timingStatus === 'Bonus' ||
        Boolean(topicCategory && topicCategory.toLowerCase().includes('bonus'));

      if (isBonusCompletion) {
        await evaluateBadge('Bonus Hunter', true, {
          description: 'Completed an optional Bonus Block to go above and beyond the core curriculum.',
          icon: '🌟',
          type: 'block',
        });

        if (
          topicCategory?.toLowerCase().includes('2026 ite most missed') &&
          (blockScorePercentage ?? 0) >= 75
        ) {
          await evaluateBadge('Gap Closer', true, {
            description: 'Scored 75% or higher on Bonus Block: 2026 ITE Most Missed.',
            icon: '🧩',
            type: 'block',
          });
        }

        const { data: bonusRows } = await supabase
          .from('results')
          .select('topic')
          .eq('user_id', userId)
          .ilike('topic', '%bonus%');

        const distinctBonusTopics = new Set<string>();
        if (topicCategory) {
          const normCurrent = topicCategory.trim().toLowerCase();
          if (normCurrent && !normCurrent.includes('demo')) {
            distinctBonusTopics.add(normCurrent);
          }
        }
        (bonusRows || []).forEach((row: { topic?: string | null }) => {
          const norm = String(row.topic || '').trim().toLowerCase();
          if (norm && !norm.includes('demo')) {
            distinctBonusTopics.add(norm);
          }
        });

        if (distinctBonusTopics.size >= 2) {
          await evaluateBadge('Extra Credit', true, {
            description: 'Completed 2 or more distinct optional Bonus Blocks during residency.',
            icon: '✨',
            type: 'block',
          });
        }
      }
    }

    // 3j. ITE Year Bank Achievements (2023-2026 Explorer, Honor Roll, Completionist)
    const pendingIteYears = ITE_BADGE_YEARS.filter((yr) => {
      const names = [`${yr} ITE Explorer`, `${yr} ITE Honor Roll`, `${yr} ITE Completionist`];
      return names.some((n) => {
        const id = badgeMap.get(n);
        return !id || !existingBadgeIds.has(id);
      });
    });

    if (pendingIteYears.length > 0) {
      const iteQuestions = await fetchAllPages<{ id: string; year: string | null }>((from, to) =>
        supabase
          .from('questions')
          .select('id, year')
          .in('year', [...pendingIteYears])
          .order('id', { ascending: true })
          .range(from, to)
      );

      const scoredYearByQId = new Map<string, (typeof ITE_BADGE_YEARS)[number]>();
      const totalScoredByYear = new Map<string, number>();
      iteQuestions.forEach((q) => {
        if (!q.id || !q.year || isQuestionRemovedByAbfm(q.id)) return;
        const yr = q.year as (typeof ITE_BADGE_YEARS)[number];
        scoredYearByQId.set(q.id, yr);
        totalScoredByYear.set(yr, (totalScoredByYear.get(yr) || 0) + 1);
      });

      if (scoredYearByQId.size > 0) {
        const attempts =
          cachedUserAttempts ??
          (await fetchAllPages<{ question_id: string; is_correct: boolean; created_at: string }>((from, to) =>
            supabase
              .from('question_attempts')
              .select('question_id, is_correct, created_at')
              .eq('user_id', userId)
              .order('created_at', { ascending: true })
              .order('id', { ascending: true })
              .range(from, to)
          ));

        const latestCorrectByYear = new Map<string, Map<string, boolean>>();
        for (const att of attempts) {
          if (!att.question_id) continue;
          const yr = scoredYearByQId.get(att.question_id);
          if (!yr) continue;
          let yrMap = latestCorrectByYear.get(yr);
          if (!yrMap) {
            yrMap = new Map<string, boolean>();
            latestCorrectByYear.set(yr, yrMap);
          }
          yrMap.set(att.question_id, Boolean(att.is_correct));
        }

        for (const yr of pendingIteYears) {
          const yrMap = latestCorrectByYear.get(yr);
          if (!yrMap || yrMap.size === 0) continue;
          const uniqueAttempted = yrMap.size;
          let latestCorrect = 0;
          yrMap.forEach((ok) => {
            if (ok) latestCorrect += 1;
          });
          const totalScored = totalScoredByYear.get(yr) || ITE_SCORED_COUNTS[yr];

          if (uniqueAttempted >= 50) {
            await evaluateBadge(`${yr} ITE Explorer`, true, {
              description: `Answered 50 or more unique scored questions from the ${yr} ABFM ITE question bank.`,
              icon: '📘',
              type: 'block',
            });
          }
          if (uniqueAttempted >= 100 && latestCorrect / uniqueAttempted >= 0.75) {
            await evaluateBadge(`${yr} ITE Honor Roll`, true, {
              description: `Achieved 75% or higher accuracy across at least 100 unique scored ${yr} ABFM ITE questions.`,
              icon: '🦅',
              type: 'block',
            });
          }
          if (totalScored > 0 && uniqueAttempted >= totalScored) {
            await evaluateBadge(`${yr} ITE Completionist`, true, {
              description: `Completed all ${totalScored} scored questions from the ${yr} ABFM ITE bank.`,
              icon: '🗝️',
              type: 'block',
            });
          }
        }
      }
    }

    // 3d. Over Achiever
    // Get all standard badges (excluding Topic Master, Streak Saver, year-specific ITE banks, and Over Achiever itself)
    const baseBadges = (allBadgesData || []).filter((b: Badge) =>
      !b.name.startsWith('Topic Master: ') &&
      b.name !== 'Over Achiever' &&
      !b.name.startsWith('Streak Saver') &&
      !/^20\d{2}\s+ite\s+/i.test(b.name)
    );
    const baseBadgeIds = new Set(baseBadges.map((b: Badge) => b.id));

    if (baseBadgeIds.size > 0) {
      // Get user's current badges from the database to combine with what they earned this session
      const allUserBadgeIds = new Set([
        ...Array.from(existingBadgeIds),
        ...Array.from(earnedBadgeIds)
      ]);

      // Check if all user badge IDs contain every single base badge ID
      const hasAllBaseBadges = Array.from(baseBadgeIds).every(id => allUserBadgeIds.has(id));

      if (hasAllBaseBadges) {
        await evaluateBadge('Over Achiever', true, {
          description: 'Unlocked every standard achievement in the app. Incredible work!',
          icon: '👑',
          type: 'block'
        });
      }
    }

    // 4. Batch upsert all earned badges to drastically reduce DB calls
    if (earnedBadgeIds.size > 0) {
      const batchInsert = Array.from(earnedBadgeIds).map(id => ({
        user_id: userId,
        badge_id: id
      }));
      
      const { error: upsertError } = await supabase.from('user_badges').upsert(
        batchInsert, 
        { onConflict: 'user_id, badge_id', ignoreDuplicates: true }
      );
      
      if (upsertError) {
        console.warn('Failed to batch-award badges:', upsertError.message);
      } else {
        // Fetch badge details to return for UI overlay
        const { data: newBadgesInfo } = await supabase
          .from('badges')
          .select('id, name, description, icon')
          .in('id', Array.from(earnedBadgeIds));
          
        return { 
          newlyEarnedBadgeIds: Array.from(earnedBadgeIds),
          newlyEarnedBadges: newBadgesInfo || [] 
        };
      }
    }
    
    return { newlyEarnedBadgeIds: [], newlyEarnedBadges: [] };

  } catch (err) {
    console.error('Error processing gamification:', err);
  }
}


/**
 * Awards Streak Saver achievement badges (Tier 1, 2, or 3) upon completing
 * a Streak Saver challenge.
 */
export async function awardStreakSaverBadge(
  userId: string,
  saveTier: number
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  try {
    const STREAK_SAVER_BADGES = [
      {
        tier: 1,
        name: 'Streak Saver I',
        description: 'Rescued a broken daily streak by completing 10 questions from the most recent ITE.',
        icon: '🛡️',
        type: 'qotd',
      },
      {
        tier: 2,
        name: 'Streak Saver II',
        description: 'Rescued a second daily streak in an academic year by conquering 20 questions.',
        icon: '⚡',
        type: 'qotd',
      },
      {
        tier: 3,
        name: 'Streak Saver III',
        description: 'Rescued a third daily streak in an academic year by conquering 30 questions. True perseverance!',
        icon: '👑',
        type: 'qotd',
      },
    ];

    const targetTiers = STREAK_SAVER_BADGES.filter((b) => b.tier <= saveTier);
    if (targetTiers.length === 0) return [];

    // 1. Fetch existing badges in catalog
    const { data: allBadges } = await supabase.from('badges').select('id, name');
    const badgeMap = new Map((allBadges || []).map((b: Badge) => [b.name, b.id]));

    // 2. Fetch user's existing badges
    const { data: userBadges } = await supabase
      .from('user_badges')
      .select('badge_id')
      .eq('user_id', userId);
    const userBadgeSet = new Set((userBadges || []).map((ub: UserBadge) => ub.badge_id));

    const newlyAwarded: { id: string; name: string; description: string; icon: string }[] = [];

    for (const badgeDef of targetTiers) {
      let badgeId = badgeMap.get(badgeDef.name);

      if (!badgeId) {
        const { data: insertedBadge } = await supabase
          .from('badges')
          .insert({
            name: badgeDef.name,
            description: badgeDef.description,
            icon: badgeDef.icon,
            type: badgeDef.type,
          })
          .select('id')
          .single();

        if (insertedBadge) {
          badgeId = insertedBadge.id;
          badgeMap.set(badgeDef.name, badgeId);
        }
      }

      if (badgeId && !userBadgeSet.has(badgeId)) {
        const { error } = await supabase.from('user_badges').insert({
          user_id: userId,
          badge_id: badgeId,
        });

        if (!error) {
          userBadgeSet.add(badgeId);
          newlyAwarded.push({
            id: badgeId,
            name: badgeDef.name,
            description: badgeDef.description,
            icon: badgeDef.icon,
          });
        }
      }
    }

    return newlyAwarded;
  } catch (err) {
    console.error('Error in awardStreakSaverBadge:', err);
    return [];
  }
}


/**
 * Awards Mock Exam achievement badges (Board Ready, The Marathoner, Honors Distinction, etc.)
 */
interface BadgeCandidate {
  qualifies: boolean;
  name: string;
  description: string;
  icon: string;
  type: string;
}

async function awardBadgeDefinitions(
  userId: string,
  candidates: BadgeCandidate[]
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  const eligible = candidates.filter((c) => c.qualifies);
  if (eligible.length === 0) return [];

  const { data: allBadges } = await supabase.from('badges').select('id, name');
  const badgeMap = new Map((allBadges || []).map((b: { id: string; name: string }) => [b.name, b.id]));

  const { data: userBadges } = await supabase
    .from('user_badges')
    .select('badge_id')
    .eq('user_id', userId);
  const userBadgeSet = new Set((userBadges || []).map((ub: { badge_id: string }) => ub.badge_id));

  const newlyAwarded: { id: string; name: string; description: string; icon: string }[] = [];

  for (const badgeDef of eligible) {
    let badgeId = badgeMap.get(badgeDef.name);

    if (!badgeId) {
      const { data: insertedBadge } = await supabase
        .from('badges')
        .insert({
          name: badgeDef.name,
          description: badgeDef.description,
          icon: badgeDef.icon,
          type: badgeDef.type,
        })
        .select('id')
        .single();

      if (insertedBadge) {
        badgeId = insertedBadge.id;
        badgeMap.set(badgeDef.name, badgeId);
      }
    }

    if (badgeId && !userBadgeSet.has(badgeId)) {
      const { error } = await supabase.from('user_badges').insert({
        user_id: userId,
        badge_id: badgeId,
      });

      if (!error) {
        userBadgeSet.add(badgeId);
        newlyAwarded.push({
          id: badgeId,
          name: badgeDef.name,
          description: badgeDef.description,
          icon: badgeDef.icon,
        });
      }
    }
  }

  return newlyAwarded;
}

/**
 * Awards leaderboard achievement badges when a resident reaches Top 5, Top 3, or #1
 * on the active Academic Points leaderboard.
 */
export async function evaluateLeaderboardBadges(
  userId: string,
  rank: number | null,
  totalPoints: number,
  activeLeaderboardCount: number,
  earnedBadgeNames: string[] = []
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  if (!userId) return [];
  try {
    const wasOnLeaderboard = earnedBadgeNames.some((n) =>
      n === 'Leaderboard Contender' || n === 'Podium Finisher' || n === 'Top of the Class'
    );
    const fellOffLeaderboard =
      wasOnLeaderboard &&
      activeLeaderboardCount >= 5 &&
      (rank === null || rank > 5);

    return await awardBadgeDefinitions(userId, [
      {
        qualifies: rank !== null && rank >= 1 && rank <= 5 && totalPoints >= 10,
        name: 'Leaderboard Contender',
        description: 'Reached the Top 5 on the program Academic Points leaderboard.',
        icon: '📈',
        type: 'general',
      },
      {
        qualifies: rank !== null && rank >= 1 && rank <= 3 && totalPoints >= 10,
        name: 'Podium Finisher',
        description: 'Reached the Top 3 podium on the program Academic Points leaderboard.',
        icon: '🏅',
        type: 'general',
      },
      {
        qualifies: rank === 1 && totalPoints >= 20,
        name: 'Top of the Class',
        description: 'Claimed the #1 spot on the program Academic Points leaderboard.',
        icon: '👑',
        type: 'general',
      },
      {
        qualifies: fellOffLeaderboard,
        name: 'Has-Been',
        description: 'Previously made the Top 5 Leaderboard, then slipped out of contention.',
        icon: '🍂',
        type: 'general',
      },
    ]);
  } catch (err) {
    console.error('Error in evaluateLeaderboardBadges:', err);
    return [];
  }
}

/**
 * Evaluates and awards Mock Exam Simulation badges (ABFM & ITE).
 */
export async function awardMockExamBadges(
  userId: string,
  params: {
    isAbfm: boolean;
    isIte: boolean;
    score?: number;
    total: number;
    percentage: number;
    breakTimePositive: boolean;
  }
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  try {
    return await awardBadgeDefinitions(userId, [
      {
        qualifies: params.isAbfm,
        name: 'Board Ready',
        description: 'Completed the full 300-question ABFM Board Exam simulation across all 4 sections.',
        icon: '🎓',
        type: 'mock_exam',
      },
      {
        qualifies: params.isIte,
        name: 'The Marathoner',
        description: 'Completed the full 200-question ITE Mock Exam across all 4 sections.',
        icon: '🏃',
        type: 'mock_exam',
      },
      {
        qualifies: params.percentage >= 80,
        name: 'Honors Distinction',
        description: 'Scored 80% or higher on a full 200+ question mock examination.',
        icon: '🎯',
        type: 'mock_exam',
      },
      {
        qualifies: params.breakTimePositive,
        name: 'Master Pacer',
        description: 'Completed all 4 exam sections within time limits without exhausting pooled break time.',
        icon: '⏱️',
        type: 'mock_exam',
      },
      {
        qualifies: true,
        name: 'Strategic Breaker',
        description: 'Completed a full mock exam utilizing pooled break time in the Break Lounge.',
        icon: '☕',
        type: 'mock_exam',
      },
    ]);
  } catch (err) {
    console.error('Error in awardMockExamBadges:', err);
    return [];
  }
}

/**
 * Evaluates and awards Leitner Flashcard achievements (Card Shark, Box 3 Graduate, Deck Sweeper).
 */
export async function evaluateFlashcardBadges(
  userId: string,
  progress: FlashcardProgressMap,
  questions: Pick<Question, 'id' | 'category' | 'abfm_category'>[],
  earnedBadgeNames: string[] = []
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  if (!userId) return [];
  try {
    const entries = Object.values(progress);
    const reviewedCount = entries.length;
    const box3Count = entries.filter((p) => p.box === 3).length;

    // Deck Sweeper: all cards in any Organ System or ABFM Care Dimension (>= 10 cards) in Box 3
    let hasSweptDeck = false;
    if (box3Count >= 10 && questions.length > 0) {
      const decks = new Map<string, string[]>();
      for (const q of questions) {
        if (q.category) {
          const k = `sys:${q.category}`;
          const arr = decks.get(k) || [];
          arr.push(q.id);
          decks.set(k, arr);
        }
        if (q.abfm_category) {
          const k = `dim:${q.abfm_category}`;
          const arr = decks.get(k) || [];
          arr.push(q.id);
          decks.set(k, arr);
        }
      }
      for (const ids of Array.from(decks.values())) {
        if (ids.length >= 10 && ids.every((id) => progress[id]?.box === 3)) {
          hasSweptDeck = true;
          break;
        }
      }
    }

    const earnedSet = new Set(earnedBadgeNames);
    const candidates: BadgeCandidate[] = [
      {
        qualifies: reviewedCount >= 25 && !earnedSet.has('Card Shark'),
        name: 'Card Shark',
        description: 'Reviewed at least 25 flashcards in Leitner study mode.',
        icon: '🃏',
        type: 'block',
      },
      {
        qualifies: box3Count >= 25 && !earnedSet.has('Box 3 Graduate'),
        name: 'Box 3 Graduate',
        description: 'Mastered 25 flashcards into Leitner Box 3.',
        icon: '⭐',
        type: 'block',
      },
      {
        qualifies: box3Count >= 100 && !earnedSet.has('Flashcard Virtuoso'),
        name: 'Flashcard Virtuoso',
        description: 'Mastered 100 flashcards into Leitner Box 3.',
        icon: '🧠',
        type: 'block',
      },
      {
        qualifies: hasSweptDeck && !earnedSet.has('Deck Sweeper'),
        name: 'Deck Sweeper',
        description: 'Mastered an entire Organ System or Care Dimension flashcard deck (10+ cards) into Box 3.',
        icon: '🧹',
        type: 'block',
      },
    ];

    if (!candidates.some((c) => c.qualifies)) return [];
    return await awardBadgeDefinitions(userId, candidates);
  } catch (err) {
    console.error('Error in evaluateFlashcardBadges:', err);
    return [];
  }
}

/**
 * Evaluates and awards Engaged Peer after reacting to 10+ QOTD explanations.
 */
export async function evaluateQotdReactionBadge(
  userId: string
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  if (!userId) return [];
  try {
    const { count } = await supabase
      .from('qotd_reactions')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if ((count || 0) < 10) return [];
    return await awardBadgeDefinitions(userId, [
      {
        qualifies: true,
        name: 'Engaged Peer',
        description: 'Reacted to 10 Question of the Day explanations after the noon reveal.',
        icon: '💬',
        type: 'qotd',
      },
    ]);
  } catch (err) {
    console.error('Error in evaluateQotdReactionBadge:', err);
    return [];
  }
}

/**
 * Awards Giant Slayer when a resident answers a QOTD correctly that <30% of peers got right.
 */
export async function evaluateGiantSlayerBadge(
  userId: string
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  if (!userId) return [];
  try {
    return await awardBadgeDefinitions(userId, [
      {
        qualifies: true,
        name: 'Giant Slayer',
        description: 'Answered a QOTD correctly when fewer than 30% of peers got it right.',
        icon: '🗿',
        type: 'qotd',
      },
    ]);
  } catch (err) {
    console.error('Error in evaluateGiantSlayerBadge:', err);
    return [];
  }
}

/**
 * Evaluates Academic Points milestones, Conference Attendance, and Advisor Check-In badges.
 * Queries the resident's all-time `results` rows when any of the 5 badges remain unearned so
 * multi-year cumulative AP (200 / 300 AP) and all-time attendance work regardless of the
 * Dashboard's currently selected academic year filter.
 */
export async function evaluateMilestoneAndAttendanceBadges(
  userId: string,
  params: {
    yearlyPoints: number;
    cumulativePoints: number;
    attendanceCount: number;
    hasAdvisorMeeting: boolean;
    earnedBadgeNames?: string[];
    userEmail?: string | null;
  }
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  if (!userId) return [];
  try {
    const earnedSet = new Set(params.earnedBadgeNames || []);
    const targetNames = [
      'Century Club',
      '200 AP Milestone',
      'Graduation Ready (300 AP)',
      'Conference Regular',
      'Advisor Check-In',
    ];
    if (targetNames.every((name) => earnedSet.has(name))) {
      return [];
    }

    let bestYearlyPoints = params.yearlyPoints;
    let cumulativePoints = params.cumulativePoints;
    let attendanceCount = params.attendanceCount;
    let hasAdvisorMeeting = params.hasAdvisorMeeting;

    // Fetch lightweight all-time results for this resident so multi-year totals are accurate
    const emailClean = params.userEmail?.trim();
    const orFilter = emailClean
      ? `user_id.eq.${userId},legacy_email.ilike.${emailClean}`
      : `user_id.eq.${userId}`;
    const allTimeRows = await fetchAllPages<{
      topic: string | null;
      academic_points: number | null;
      academic_year: number | null;
    }>((from, to) =>
      supabase
        .from('results')
        .select('topic, academic_points, academic_year')
        .or(orFilter)
        .order('id', { ascending: true })
        .range(from, to)
    ).catch(() => []);

    if (allTimeRows.length > 0) {
      const yearTotals = new Map<number, number>();
      const blockBestByYearTopic = new Map<string, { ay: number; pts: number }>();
      let allAttendance = 0;
      let anyAdvisor = false;

      for (const r of allTimeRows) {
        const top = r.topic || '';
        if (/demo/i.test(top)) continue;
        const ay = r.academic_year || 0;
        const pts = Number(r.academic_points) || 0;

        if (/\[attendance\]/i.test(top)) {
          if (/advisor meeting/i.test(top)) {
            anyAdvisor = true;
          } else {
            allAttendance += 1;
          }
          yearTotals.set(ay, (yearTotals.get(ay) || 0) + pts);
        } else if (/\[manual\]/i.test(top)) {
          yearTotals.set(ay, (yearTotals.get(ay) || 0) + pts);
        } else if (top) {
          const key = `${ay}::${top}`;
          const prev = blockBestByYearTopic.get(key);
          if (!prev || pts > prev.pts) {
            blockBestByYearTopic.set(key, { ay, pts });
          }
        }
      }

      blockBestByYearTopic.forEach(({ ay, pts }) => {
        yearTotals.set(ay, (yearTotals.get(ay) || 0) + pts);
      });

      let computedCumulative = 0;
      let computedMaxYear = 0;
      yearTotals.forEach((pts) => {
        computedCumulative += pts;
        if (pts > computedMaxYear) computedMaxYear = pts;
      });

      bestYearlyPoints = Math.max(bestYearlyPoints, computedMaxYear);
      cumulativePoints = Math.max(cumulativePoints, computedCumulative);
      attendanceCount = Math.max(attendanceCount, allAttendance);
      hasAdvisorMeeting = hasAdvisorMeeting || anyAdvisor;
    }

    const candidates: BadgeCandidate[] = [
      {
        qualifies: bestYearlyPoints >= 100 && !earnedSet.has('Century Club'),
        name: 'Century Club',
        description: 'Earned 100 Academic Points in an academic year.',
        icon: '💯',
        type: 'general',
      },
      {
        qualifies: cumulativePoints >= 200 && !earnedSet.has('200 AP Milestone'),
        name: '200 AP Milestone',
        description: 'Earned 200 cumulative Academic Points toward graduation.',
        icon: '🎖️',
        type: 'general',
      },
      {
        qualifies: cumulativePoints >= 300 && !earnedSet.has('Graduation Ready (300 AP)'),
        name: 'Graduation Ready (300 AP)',
        description: 'Reached the 300 Academic Points graduation milestone.',
        icon: '🎓',
        type: 'general',
      },
      {
        qualifies: attendanceCount >= 10 && !earnedSet.has('Conference Regular'),
        name: 'Conference Regular',
        description: 'Attended 10 or more conference sessions.',
        icon: '🏛️',
        type: 'general',
      },
      {
        qualifies: attendanceCount >= 25 && !earnedSet.has('Conference Champion'),
        name: 'Conference Champion',
        description: 'Attended 25 or more conference sessions.',
        icon: '🎙️',
        type: 'general',
      },
      {
        qualifies: attendanceCount >= 50 && !earnedSet.has('Grand Rounds Legend'),
        name: 'Grand Rounds Legend',
        description: 'Attended 50 or more conference sessions.',
        icon: '📜',
        type: 'general',
      },
      {
        qualifies: hasAdvisorMeeting && !earnedSet.has('Advisor Check-In'),
        name: 'Advisor Check-In',
        description: 'Completed and logged a faculty advisor check-in meeting.',
        icon: '🤝',
        type: 'general',
      },
    ];

    if (!candidates.some((c) => c.qualifies)) return [];
    return await awardBadgeDefinitions(userId, candidates);
  } catch (err) {
    console.error('Error in evaluateMilestoneAndAttendanceBadges:', err);
    return [];
  }
}

/**
 * Evaluates and awards AI Board Prep Tutor badges after a successful post-reveal tutor response.
 */
export async function evaluateAiTutorBadges(
  userId: string,
  action: string,
  groundingUnavailable?: boolean
): Promise<{ id: string; name: string; description: string; icon: string }[]> {
  if (!userId) return [];
  try {
    return await awardBadgeDefinitions(userId, [
      {
        qualifies: true,
        name: 'Tutor Explorer',
        description: 'Used the AI Board Prep Tutor to break down a revealed question.',
        icon: '🤖',
        type: 'block',
      },
      {
        qualifies: action === 'check_guidelines' && !groundingUnavailable,
        name: 'Guideline Sleuth',
        description: "Used the AI Tutor's Check Current Guidelines lookup to verify clinical recommendations.",
        icon: '🔎',
        type: 'block',
      },
    ]);
  } catch (err) {
    console.error('Error in evaluateAiTutorBadges:', err);
    return [];
  }
}
