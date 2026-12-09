const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local'), quiet: true });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const ITE_YEARS = [
  { year: '2023', scored: 198 },
  { year: '2024', scored: 194 },
  { year: '2025', scored: 192 },
  { year: '2026', scored: 198 },
];

const BADGE_DEFINITIONS = [
  {
    name: 'Bonus Hunter',
    description: 'Completed an optional Bonus Block to go above and beyond the core curriculum.',
    icon: '🌟',
    type: 'block',
  },
  {
    name: 'Gap Closer',
    description: 'Scored 75% or higher on Bonus Block: 2026 ITE Most Missed.',
    icon: '🧩',
    type: 'block',
  },
  {
    name: 'Extra Credit',
    description: 'Completed 2 or more distinct optional Bonus Blocks during residency.',
    icon: '✨',
    type: 'block',
  },
  ...ITE_YEARS.flatMap(({ year, scored }) => [
    {
      name: `${year} ITE Explorer`,
      description: `Answered 50 or more unique scored questions from the ${year} ABFM ITE question bank.`,
      icon: '📘',
      type: 'block',
    },
    {
      name: `${year} ITE Honor Roll`,
      description: `Achieved 75% or higher accuracy across at least 100 unique scored ${year} ABFM ITE questions.`,
      icon: '🦅',
      type: 'block',
    },
    {
      name: `${year} ITE Completionist`,
      description: `Completed all ${scored} scored questions from the ${year} ABFM ITE bank.`,
      icon: '🗝️',
      type: 'block',
    },
  ]),
];

async function fetchAll(buildQuery) {
  const rows = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await buildQuery(from, from + pageSize - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

function loadRemovedByAbfmIds() {
  const filePath = path.resolve(process.cwd(), 'lib/iteRemovedQuestions.ts');
  const src = fs.readFileSync(filePath, 'utf8');
  const matches = [...src.matchAll(/'([0-9a-f-]{36})':/g)];
  return new Set(matches.map((m) => m[1]));
}

async function run() {
  // 1. Upsert all 15 badge definitions
  const { error: upsertErr } = await supabase
    .from('badges')
    .upsert(BADGE_DEFINITIONS, { onConflict: 'name' });
  if (upsertErr) throw upsertErr;

  const allBadges = await fetchAll((from, to) =>
    supabase.from('badges').select('id, name').order('id', { ascending: true }).range(from, to)
  );
  const badgeIdByName = new Map(allBadges.map((b) => [b.name, b.id]));
  console.log(`Total badges in public.badges: ${allBadges.length}`);

  for (const def of BADGE_DEFINITIONS) {
    if (!badgeIdByName.has(def.name)) {
      throw new Error(`Badge missing after upsert: ${def.name}`);
    }
  }

  // 2. Load existing user_badges to track only newly awarded pairs
  const existingUserBadges = await fetchAll((from, to) =>
    supabase.from('user_badges').select('user_id, badge_id').order('user_id', { ascending: true }).order('badge_id', { ascending: true }).range(from, to)
  );
  const existingKeys = new Set(existingUserBadges.map((ub) => `${ub.user_id}::${ub.badge_id}`));

  // 3. Load profiles (to map legacy_email -> user_id when user_id is null on results)
  const profiles = await fetchAll((from, to) =>
    supabase.from('profiles').select('id, email').order('id', { ascending: true }).range(from, to)
  );
  const userIdByEmail = new Map();
  for (const p of profiles) {
    if (p.email && p.id) {
      userIdByEmail.set(String(p.email).trim().toLowerCase(), p.id);
    }
  }

  const pendingInserts = [];
  const newAwardCounts = {};
  const queueAward = (userId, badgeName) => {
    const badgeId = badgeIdByName.get(badgeName);
    if (!userId || !badgeId) return;
    const key = `${userId}::${badgeId}`;
    if (existingKeys.has(key)) return;
    existingKeys.add(key);
    pendingInserts.push({ user_id: userId, badge_id: badgeId });
    newAwardCounts[badgeName] = (newAwardCounts[badgeName] || 0) + 1;
  };

  // 4. Backfill Bonus Block badges from public.results
  const bonusResults = await fetchAll((from, to) =>
    supabase
      .from('results')
      .select('user_id, legacy_email, topic, percentage')
      .ilike('topic', '%bonus%')
      .order('id', { ascending: true })
      .range(from, to)
  );

  const bonusTopicsByUser = new Map();
  const gapCloserQualifiedUsers = new Set();

  for (const r of bonusResults) {
    const topicNorm = String(r.topic || '').trim().toLowerCase();
    if (!topicNorm || topicNorm.includes('demo')) continue;
    const uid = r.user_id || (r.legacy_email ? userIdByEmail.get(String(r.legacy_email).trim().toLowerCase()) : null);
    if (!uid) continue;

    if (!bonusTopicsByUser.has(uid)) bonusTopicsByUser.set(uid, new Set());
    bonusTopicsByUser.get(uid).add(topicNorm);

    if (topicNorm.includes('2026 ite most missed') && Number(r.percentage || 0) >= 75) {
      gapCloserQualifiedUsers.add(uid);
    }
  }

  for (const [uid, topics] of bonusTopicsByUser.entries()) {
    if (topics.size >= 1) queueAward(uid, 'Bonus Hunter');
    if (topics.size >= 2) queueAward(uid, 'Extra Credit');
  }
  for (const uid of gapCloserQualifiedUsers) {
    queueAward(uid, 'Gap Closer');
  }

  // 5. Backfill ITE Year badges (2023-2026) from public.question_attempts
  const removedIds = loadRemovedByAbfmIds();
  const yearList = ITE_YEARS.map((y) => y.year);
  const iteQuestions = await fetchAll((from, to) =>
    supabase
      .from('questions')
      .select('id, year')
      .in('year', yearList)
      .order('id', { ascending: true })
      .range(from, to)
  );

  const scoredYearByQId = new Map();
  const scoredTotalByYear = new Map();
  for (const q of iteQuestions) {
    if (!q.id || !q.year || removedIds.has(q.id)) continue;
    scoredYearByQId.set(q.id, q.year);
    scoredTotalByYear.set(q.year, (scoredTotalByYear.get(q.year) || 0) + 1);
  }

  const attempts = await fetchAll((from, to) =>
    supabase
      .from('question_attempts')
      .select('id, user_id, question_id, is_correct, created_at')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
  );

  // userId -> year -> Map<question_id, boolean> (latest attempt wins due to ascending order)
  const latestByUserYear = new Map();
  for (const att of attempts) {
    if (!att.user_id || !att.question_id) continue;
    const yr = scoredYearByQId.get(att.question_id);
    if (!yr) continue;
    let userMap = latestByUserYear.get(att.user_id);
    if (!userMap) {
      userMap = new Map();
      latestByUserYear.set(att.user_id, userMap);
    }
    let qMap = userMap.get(yr);
    if (!qMap) {
      qMap = new Map();
      userMap.set(yr, qMap);
    }
    qMap.set(att.question_id, Boolean(att.is_correct));
  }

  for (const [uid, userMap] of latestByUserYear.entries()) {
    for (const { year, scored } of ITE_YEARS) {
      const qMap = userMap.get(year);
      if (!qMap || qMap.size === 0) continue;
      const uniqueCount = qMap.size;
      let correctCount = 0;
      for (const isCorrect of qMap.values()) {
        if (isCorrect) correctCount += 1;
      }
      const totalScored = scoredTotalByYear.get(year) || scored;

      if (uniqueCount >= 50) queueAward(uid, `${year} ITE Explorer`);
      if (uniqueCount >= 100 && correctCount / uniqueCount >= 0.75) {
        queueAward(uid, `${year} ITE Honor Roll`);
      }
      if (totalScored > 0 && uniqueCount >= totalScored) {
        queueAward(uid, `${year} ITE Completionist`);
      }
    }
  }

  // 6. Batch upsert newly awarded user_badges
  for (let i = 0; i < pendingInserts.length; i += 500) {
    const batch = pendingInserts.slice(i, i + 500);
    const { error: insErr } = await supabase
      .from('user_badges')
      .upsert(batch, { onConflict: 'user_id, badge_id', ignoreDuplicates: true });
    if (insErr) throw insErr;
  }

  console.log(`Newly backfilled user_badges rows inserted: ${pendingInserts.length}`);
  if (pendingInserts.length > 0) {
    console.log('Backfill breakdown by badge:', newAwardCounts);
  }
}

run().catch((err) => {
  console.error('Error seeding/backfilling bonus & ITE year badges:', err);
  process.exit(1);
});
