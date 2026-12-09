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

function getEasternDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function nextWeekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  do {
    dt.setUTCDate(dt.getUTCDate() + 1);
  } while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6);
  return dt.toISOString().slice(0, 10);
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function loadRemovedByAbfmIds() {
  const filePath = path.resolve(process.cwd(), 'lib/iteRemovedQuestions.ts');
  const src = fs.readFileSync(filePath, 'utf8');
  const matches = [...src.matchAll(/'([0-9a-f-]{36})':/g)];
  return new Set(matches.map((m) => m[1]));
}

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

async function run() {
  const todayEst = getEasternDateString();
  const removedIds = loadRemovedByAbfmIds();

  // 1. Snapshot today's row so we can verify it remains completely untouched
  const { data: todayBefore, error: todayErr } = await supabase
    .from('qotd_schedule')
    .select('schedule_date, question_id')
    .eq('schedule_date', todayEst)
    .maybeSingle();
  if (todayErr) throw todayErr;

  // 2. Delete ONLY strictly future dates (> todayEst)
  const { error: delErr } = await supabase
    .from('qotd_schedule')
    .delete()
    .gt('schedule_date', todayEst);
  if (delErr) throw delErr;

  // 3. Collect frozen past + today scheduled question IDs, and previously answered QOTD IDs
  const remainingSchedule = await fetchAll((from, to) =>
    supabase
      .from('qotd_schedule')
      .select('schedule_date, question_id')
      .order('schedule_date', { ascending: true })
      .range(from, to)
  );

  const qotdAttempts = await fetchAll((from, to) =>
    supabase
      .from('question_attempts')
      .select('id, question_id')
      .eq('is_qotd', true)
      .order('id', { ascending: true })
      .range(from, to)
  );

  const usedQuestionIds = new Set();
  for (const r of remainingSchedule) {
    if (r.question_id) usedQuestionIds.add(r.question_id);
  }
  for (const a of qotdAttempts) {
    if (a.question_id) usedQuestionIds.add(a.question_id);
  }

  // 4. Fetch all questions and filter to eligible unused, non-demo, non-deleted items
  const allQuestions = await fetchAll((from, to) =>
    supabase
      .from('questions')
      .select('id, year, category')
      .order('id', { ascending: true })
      .range(from, to)
  );

  const byYear = new Map();
  for (const q of allQuestions) {
    if (!q.id || !q.year) continue;
    if (q.year === 'Demo' || q.year === 'Unspecified') continue;
    if ((q.category || '') === 'Demo') continue;
    if (usedQuestionIds.has(q.id)) continue;
    if (removedIds.has(q.id)) continue;
    if (!byYear.has(q.year)) byYear.set(q.year, []);
    byYear.get(q.year).push(q);
  }

  const sortedYears = Array.from(byYear.keys()).sort((a, b) => b.localeCompare(a));
  const orderedQuestions = [];
  for (const yr of sortedYears) {
    orderedQuestions.push(...shuffleInPlace(byYear.get(yr)));
  }

  // 5. Assign consecutive weekdays starting after todayEst
  let curDate = nextWeekday(todayEst);
  const inserts = orderedQuestions.map((q) => {
    const row = { schedule_date: curDate, question_id: q.id };
    curDate = nextWeekday(curDate);
    return row;
  });

  for (let i = 0; i < inserts.length; i += 200) {
    const batch = inserts.slice(i, i + 200);
    const { error: insErr } = await supabase.from('qotd_schedule').insert(batch);
    if (insErr) throw insErr;
  }

  // 6. Verify final state
  const { data: todayAfter, error: todayAfterErr } = await supabase
    .from('qotd_schedule')
    .select('schedule_date, question_id')
    .eq('schedule_date', todayEst)
    .maybeSingle();
  if (todayAfterErr) throw todayAfterErr;

  const todayPreserved =
    (todayBefore?.question_id || null) === (todayAfter?.question_id || null);
  if (!todayPreserved) {
    throw new Error(`Today's QOTD changed unexpectedly! Before=${todayBefore?.question_id} After=${todayAfter?.question_id}`);
  }

  const futureVerify = await fetchAll((from, to) =>
    supabase
      .from('qotd_schedule')
      .select('schedule_date, question_id')
      .gt('schedule_date', todayEst)
      .order('schedule_date', { ascending: true })
      .range(from, to)
  );

  const yearByQId = new Map(allQuestions.map((q) => [q.id, q.year]));
  const futureCountsByYear = {};
  let deletedInFuture = 0;
  for (const row of futureVerify) {
    const yr = yearByQId.get(row.question_id) || 'Unknown';
    futureCountsByYear[yr] = (futureCountsByYear[yr] || 0) + 1;
    if (removedIds.has(row.question_id)) deletedInFuture += 1;
  }

  console.log(`Today (${todayEst}) QOTD preserved:`, todayAfter);
  console.log('Frozen past+today rows:', remainingSchedule.length);
  console.log('Future rows scheduled (> today):', futureVerify.length);
  console.log('Future rows by ITE year:', futureCountsByYear);
  console.log(
    'First 5 future dates:',
    futureVerify.slice(0, 5).map((r) => `${r.schedule_date} (ITE ${yearByQId.get(r.question_id)})`)
  );
  console.log(
    'Last future date:',
    futureVerify.length > 0 ? `${futureVerify[futureVerify.length - 1].schedule_date} (ITE ${yearByQId.get(futureVerify[futureVerify.length - 1].question_id)})` : 'none'
  );
  console.log('ABFM-deleted items in future QOTD:', deletedInFuture);
}

run().catch((err) => {
  console.error('Error updating QOTD schedule:', err);
  process.exit(1);
});
