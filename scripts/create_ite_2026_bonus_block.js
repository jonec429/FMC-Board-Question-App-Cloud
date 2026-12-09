const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local'), quiet: true });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const BLOCK_TITLE = 'Bonus Block: 2026 ITE Most Missed';
const ACADEMIC_YEAR = '2027';
const BLOCK_DESCRIPTION =
  'High-ROI 2026 ABFM ITE review: all 31 bread-and-butter core misses (Difficulty <= 400, <65% program accuracy) plus the top 9 moderate-difficulty PGY-3 persistent gaps. Optional bonus block (+2 AP).';

async function run() {
  const itemsPath = path.resolve(process.cwd(), 'ite-analytics/data/ite_2026_items.json');
  const mapPath = path.resolve(process.cwd(), 'lib/iteQuestionMap.ts');

  const allItems = JSON.parse(fs.readFileSync(itemsPath, 'utf8'));
  const scoredItems = allItems.filter((item) => !item.isDeleted);

  const mapSrc = fs.readFileSync(mapPath, 'utf8');
  const numToUuid = new Map();
  for (const line of mapSrc.split(/\r?\n/)) {
    const m = line.match(/"([0-9a-f-]{36})":\s*"ITE2026Q(\d+)"/);
    if (m) {
      numToUuid.set(Number(m[2]), m[1]);
    }
  }

  const tier1 = scoredItems
    .filter((i) => typeof i.debriefTier === 'string' && i.debriefTier.startsWith('Tier 1'))
    .sort((a, b) => a.programPct - b.programPct || b.debriefPriorityScore - a.debriefPriorityScore);

  const tier2 = scoredItems
    .filter((i) => typeof i.debriefTier === 'string' && i.debriefTier.startsWith('Tier 2'))
    .sort((a, b) => b.debriefPriorityScore - a.debriefPriorityScore || a.programPct - b.programPct);

  if (tier1.length !== 31) {
    throw new Error(`Expected 31 Tier 1 items, found ${tier1.length}`);
  }
  if (tier2.length < 9) {
    throw new Error(`Expected at least 9 Tier 2 items, found ${tier2.length}`);
  }

  const selected = [...tier1, ...tier2.slice(0, 9)];
  if (selected.length !== 40) {
    throw new Error(`Expected 40 selected items, got ${selected.length}`);
  }

  const questionIds = selected.map((item) => {
    const uuid = numToUuid.get(item.itemNumber);
    if (!uuid) {
      throw new Error(`Missing UUID in lib/iteQuestionMap.ts for ITE2026Q${item.itemNumber}`);
    }
    return uuid;
  });

  const uniqueUuidSet = new Set(questionIds);
  if (uniqueUuidSet.size !== 40) {
    throw new Error(`Expected 40 unique UUIDs, found ${uniqueUuidSet.size}`);
  }

  // Verify all 40 UUIDs exist in Supabase with year = '2026'
  const { data: dbQuestions, error: qErr } = await supabase
    .from('questions')
    .select('id, year, category')
    .in('id', questionIds);

  if (qErr) throw qErr;

  const dbById = new Map((dbQuestions || []).map((q) => [q.id, q]));
  const missingOrWrongYear = selected.filter((item) => {
    const uuid = numToUuid.get(item.itemNumber);
    const row = dbById.get(uuid);
    return !row || String(row.year) !== '2026';
  });

  if (missingOrWrongYear.length > 0) {
    throw new Error(
      `Invalid/missing 2026 questions in Supabase: ${missingOrWrongYear.map((i) => `Q${i.itemNumber}`).join(', ')}`
    );
  }

  console.log(`Verified ${dbQuestions.length} / 40 valid 2026 ITE questions in Supabase.`);

  const categoryFilters = Array.from(
    new Set(selected.map((item) => item.clinicalSystem).filter(Boolean))
  ).sort();

  const systemDistribution = {};
  selected.forEach((item) => {
    systemDistribution[item.clinicalSystem] = (systemDistribution[item.clinicalSystem] || 0) + 1;
  });

  // Upsert into public.blocks by (title, academic_year)
  const { data: existingRows, error: findErr } = await supabase
    .from('blocks')
    .select('id, title, academic_year')
    .eq('title', BLOCK_TITLE)
    .eq('academic_year', ACADEMIC_YEAR);

  if (findErr) throw findErr;

  const payload = {
    title: BLOCK_TITLE,
    description: BLOCK_DESCRIPTION,
    block_type: 'bonus',
    academic_year: ACADEMIC_YEAR,
    question_count: 40,
    sort_order: 500,
    is_archived: false,
    category_filters: categoryFilters,
    question_ids: questionIds,
    last_updated: new Date().toISOString(),
  };

  let targetId;
  if (existingRows && existingRows.length > 0) {
    targetId = existingRows[0].id;
    const { error: updErr } = await supabase.from('blocks').update(payload).eq('id', targetId);
    if (updErr) throw updErr;
    console.log(`Updated existing bonus block (${targetId}).`);
  } else {
    targetId = crypto.randomUUID();
    const { error: insErr } = await supabase.from('blocks').insert({ id: targetId, ...payload });
    if (insErr) throw insErr;
    console.log(`Inserted new bonus block (${targetId}).`);
  }

  // Re-fetch and verify persisted block + absence of block_schedule
  const { data: savedBlock, error: fetchErr } = await supabase
    .from('blocks')
    .select('id, title, block_type, academic_year, question_count, sort_order, is_archived, category_filters, question_ids')
    .eq('id', targetId)
    .single();

  if (fetchErr) throw fetchErr;

  const { data: schedRows, error: schedErr } = await supabase
    .from('block_schedule')
    .select('id, start_date, end_date')
    .eq('block_id', targetId);

  if (schedErr) throw schedErr;

  console.log('Saved block summary:', {
    id: savedBlock.id,
    title: savedBlock.title,
    block_type: savedBlock.block_type,
    academic_year: savedBlock.academic_year,
    question_count: savedBlock.question_count,
    question_ids_length: savedBlock.question_ids?.length || 0,
    sort_order: savedBlock.sort_order,
    is_archived: savedBlock.is_archived,
    category_filters_count: savedBlock.category_filters?.length || 0,
    schedule_rows: (schedRows || []).length,
  });
  console.log('System distribution:', systemDistribution);
}

run().catch((err) => {
  console.error('Error creating 2026 ITE bonus block:', err);
  process.exit(1);
});
