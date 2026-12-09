const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '.env.local', quiet: true });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase credentials in .env.local');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const ALLOWED_SYSTEMS = new Set([
  'Cardiovascular',
  'Endocrine',
  'Gastrointestinal',
  'Hematologic/Immune',
  'Infectious Disease',
  'Musculoskeletal',
  'Nephrologic',
  'Neurologic',
  'Population Health/Epidemiology',
  'Psychiatric/Behavioral',
  'Pulmonary',
  'Reproductive/Female',
  'Skin/Subcutaneous',
  'Special Sensory',
]);

// Official 2026 Handbook Table 4 (page 21) Blueprint Mapping
const BLUEPRINT_MAP_GROUPS = {
  'Acute Care and Diagnosis': [
    3, 4, 6, 8, 12, 14, 16, 23, 28, 29, 36, 39, 40, 42, 43, 45, 46, 50,
    54, 59, 62, 63, 64, 67, 71, 74, 75, 80, 84, 85, 89, 92, 95, 96,
    101, 102, 104, 110, 111, 113, 117, 120, 123, 126, 129, 131, 133, 137, 138, 142,
    146, 148, 151, 152, 155, 162, 166, 168, 169, 170, 171, 172, 178, 179, 183, 188,
    189, 193, 196, 197,
  ],
  'Chronic Care Management': [
    7, 11, 13, 18, 21, 22, 25, 31, 33, 37, 49, 51, 52, 55, 60, 65, 66,
    69, 79, 82, 91, 93, 94, 105, 108, 109, 112, 114, 121, 122, 125,
    127, 132, 139, 143, 144, 145, 154, 158, 161, 163, 165, 176,
    187, 190, 191, 192, 194, 198, 200,
  ],
  'Emergent and Urgent Care': [
    1, 2, 5, 20, 24, 26, 34, 38, 41, 48, 53, 58, 61, 70, 73, 76, 86,
    88, 98, 99, 106, 107, 116, 118, 124, 128, 135, 136, 147, 149,
    150, 157, 159, 160, 164, 175, 182, 184, 186, 195,
  ],
  'Preventive Care': [
    9, 10, 17, 19, 27, 30, 32, 44, 56, 57, 72, 77, 78, 83, 90, 97,
    100, 103, 119, 130, 141, 153, 156, 167, 173, 174, 180, 181,
    185, 199,
  ],
  'Foundations of Care': [15, 35, 47, 68, 81, 87, 115, 134, 140, 177],
};

// Carefully reviewed clinical [primarySystem, secondarySystem] for all 200 items
const SYSTEM_CLASSIFICATION = {
  1: ['Reproductive/Female', null],
  2: ['Endocrine', 'Cardiovascular'],
  3: ['Infectious Disease', 'Nephrologic'],
  4: ['Musculoskeletal', null],
  5: ['Gastrointestinal', 'Cardiovascular'],
  6: ['Nephrologic', null],
  7: ['Endocrine', 'Gastrointestinal'],
  8: ['Musculoskeletal', null],
  9: ['Population Health/Epidemiology', 'Reproductive/Female'],
  10: ['Population Health/Epidemiology', 'Infectious Disease'],
  11: ['Neurologic', 'Psychiatric/Behavioral'],
  12: ['Reproductive/Female', 'Infectious Disease'],
  13: ['Endocrine', 'Neurologic'],
  14: ['Infectious Disease', 'Gastrointestinal'],
  15: ['Population Health/Epidemiology', 'Infectious Disease'],
  16: ['Endocrine', 'Musculoskeletal'],
  17: ['Infectious Disease', 'Pulmonary'],
  18: ['Endocrine', 'Reproductive/Female'],
  19: ['Infectious Disease', 'Population Health/Epidemiology'],
  20: ['Nephrologic', null],
  21: ['Psychiatric/Behavioral', null],
  22: ['Skin/Subcutaneous', null],
  23: ['Pulmonary', null],
  24: ['Cardiovascular', 'Musculoskeletal'],
  25: ['Musculoskeletal', 'Psychiatric/Behavioral'],
  26: ['Hematologic/Immune', 'Cardiovascular'],
  27: ['Population Health/Epidemiology', 'Musculoskeletal'],
  28: ['Special Sensory', 'Neurologic'],
  29: ['Nephrologic', null],
  30: ['Cardiovascular', 'Hematologic/Immune'],
  31: ['Musculoskeletal', 'Endocrine'],
  32: ['Population Health/Epidemiology', 'Special Sensory'],
  33: ['Psychiatric/Behavioral', null],
  34: ['Pulmonary', null],
  35: ['Population Health/Epidemiology', 'Cardiovascular'],
  36: ['Cardiovascular', 'Neurologic'],
  37: ['Endocrine', null],
  38: ['Psychiatric/Behavioral', null],
  39: ['Gastrointestinal', null],
  40: ['Pulmonary', 'Infectious Disease'],
  41: ['Cardiovascular', null],
  42: ['Reproductive/Female', 'Psychiatric/Behavioral'],
  43: ['Pulmonary', 'Infectious Disease'],
  44: ['Reproductive/Female', 'Infectious Disease'],
  45: ['Cardiovascular', 'Hematologic/Immune'],
  46: ['Nephrologic', null],
  47: ['Population Health/Epidemiology', 'Infectious Disease'],
  48: ['Musculoskeletal', null],
  49: ['Gastrointestinal', 'Population Health/Epidemiology'],
  50: ['Hematologic/Immune', null],
  51: ['Reproductive/Female', null],
  52: ['Psychiatric/Behavioral', null],
  53: ['Pulmonary', 'Infectious Disease'],
  54: ['Neurologic', 'Hematologic/Immune'],
  55: ['Musculoskeletal', 'Endocrine'],
  56: ['Population Health/Epidemiology', 'Reproductive/Female'],
  57: ['Population Health/Epidemiology', 'Psychiatric/Behavioral'],
  58: ['Infectious Disease', 'Skin/Subcutaneous'],
  59: ['Nephrologic', 'Hematologic/Immune'],
  60: ['Psychiatric/Behavioral', null],
  61: ['Cardiovascular', null],
  62: ['Musculoskeletal', 'Neurologic'],
  63: ['Musculoskeletal', 'Neurologic'],
  64: ['Pulmonary', 'Cardiovascular'],
  65: ['Gastrointestinal', 'Skin/Subcutaneous'],
  66: ['Reproductive/Female', 'Population Health/Epidemiology'],
  67: ['Special Sensory', 'Hematologic/Immune'],
  68: ['Population Health/Epidemiology', null],
  69: ['Special Sensory', 'Psychiatric/Behavioral'],
  70: ['Cardiovascular', null],
  71: ['Pulmonary', null],
  72: ['Population Health/Epidemiology', 'Gastrointestinal'],
  73: ['Neurologic', null],
  74: ['Gastrointestinal', null],
  75: ['Gastrointestinal', null],
  76: ['Hematologic/Immune', null],
  77: ['Reproductive/Female', null],
  78: ['Nephrologic', 'Population Health/Epidemiology'],
  79: ['Endocrine', 'Population Health/Epidemiology'],
  80: ['Gastrointestinal', null],
  81: ['Population Health/Epidemiology', null],
  82: ['Gastrointestinal', null],
  83: ['Population Health/Epidemiology', 'Cardiovascular'],
  84: ['Population Health/Epidemiology', 'Gastrointestinal'],
  85: ['Gastrointestinal', null],
  86: ['Special Sensory', null],
  87: ['Population Health/Epidemiology', 'Psychiatric/Behavioral'],
  88: ['Gastrointestinal', 'Cardiovascular'],
  89: ['Gastrointestinal', null],
  90: ['Psychiatric/Behavioral', 'Population Health/Epidemiology'],
  91: ['Reproductive/Female', 'Endocrine'],
  92: ['Population Health/Epidemiology', 'Skin/Subcutaneous'],
  93: ['Psychiatric/Behavioral', 'Pulmonary'],
  94: ['Psychiatric/Behavioral', null],
  95: ['Infectious Disease', 'Nephrologic'],
  96: ['Psychiatric/Behavioral', 'Neurologic'],
  97: ['Infectious Disease', 'Population Health/Epidemiology'],
  98: ['Special Sensory', 'Musculoskeletal'],
  99: ['Gastrointestinal', 'Neurologic'],
  100: ['Endocrine', 'Reproductive/Female'],
  101: ['Musculoskeletal', null],
  102: ['Special Sensory', 'Infectious Disease'],
  103: ['Population Health/Epidemiology', 'Pulmonary'],
  104: ['Cardiovascular', null],
  105: ['Musculoskeletal', 'Hematologic/Immune'],
  106: ['Cardiovascular', null],
  107: ['Musculoskeletal', 'Neurologic'],
  108: ['Cardiovascular', null],
  109: ['Musculoskeletal', 'Endocrine'],
  110: ['Infectious Disease', 'Nephrologic'],
  111: ['Gastrointestinal', 'Hematologic/Immune'],
  112: ['Neurologic', null],
  113: ['Endocrine', 'Population Health/Epidemiology'],
  114: ['Psychiatric/Behavioral', null],
  115: ['Population Health/Epidemiology', null],
  116: ['Musculoskeletal', 'Infectious Disease'],
  117: ['Cardiovascular', null],
  118: ['Gastrointestinal', 'Infectious Disease'],
  119: ['Infectious Disease', 'Nephrologic'],
  120: ['Infectious Disease', 'Special Sensory'],
  121: ['Nephrologic', null],
  122: ['Reproductive/Female', 'Psychiatric/Behavioral'],
  123: ['Infectious Disease', 'Skin/Subcutaneous'],
  124: ['Neurologic', null],
  125: ['Psychiatric/Behavioral', null],
  126: ['Infectious Disease', 'Cardiovascular'],
  127: ['Cardiovascular', null],
  128: ['Musculoskeletal', null],
  129: ['Special Sensory', 'Hematologic/Immune'],
  130: ['Population Health/Epidemiology', 'Infectious Disease'],
  131: ['Gastrointestinal', null],
  132: ['Cardiovascular', null],
  133: ['Skin/Subcutaneous', null],
  134: ['Reproductive/Female', 'Population Health/Epidemiology'],
  135: ['Neurologic', 'Musculoskeletal'],
  136: ['Special Sensory', 'Cardiovascular'],
  137: ['Neurologic', 'Psychiatric/Behavioral'],
  138: ['Musculoskeletal', null],
  139: ['Cardiovascular', null],
  140: ['Population Health/Epidemiology', 'Pulmonary'],
  141: ['Cardiovascular', 'Population Health/Epidemiology'],
  142: ['Neurologic', 'Cardiovascular'],
  143: ['Psychiatric/Behavioral', null],
  144: ['Neurologic', null],
  145: ['Reproductive/Female', 'Endocrine'],
  146: ['Gastrointestinal', 'Infectious Disease'],
  147: ['Cardiovascular', 'Pulmonary'],
  148: ['Musculoskeletal', 'Skin/Subcutaneous'],
  149: ['Endocrine', 'Nephrologic'],
  150: ['Gastrointestinal', null],
  151: ['Reproductive/Female', 'Endocrine'],
  152: ['Hematologic/Immune', 'Special Sensory'],
  153: ['Population Health/Epidemiology', 'Special Sensory'],
  154: ['Neurologic', 'Psychiatric/Behavioral'],
  155: ['Gastrointestinal', null],
  156: ['Endocrine', 'Population Health/Epidemiology'],
  157: ['Psychiatric/Behavioral', 'Infectious Disease'],
  158: ['Pulmonary', null],
  159: ['Skin/Subcutaneous', null],
  160: ['Neurologic', 'Cardiovascular'],
  161: ['Skin/Subcutaneous', null],
  162: ['Gastrointestinal', null],
  163: ['Cardiovascular', 'Population Health/Epidemiology'],
  164: ['Infectious Disease', 'Cardiovascular'],
  165: ['Infectious Disease', 'Hematologic/Immune'],
  166: ['Neurologic', 'Cardiovascular'],
  167: ['Endocrine', 'Gastrointestinal'],
  168: ['Nephrologic', 'Reproductive/Female'],
  169: ['Musculoskeletal', 'Nephrologic'],
  170: ['Musculoskeletal', 'Neurologic'],
  171: ['Neurologic', 'Musculoskeletal'],
  172: ['Endocrine', 'Reproductive/Female'],
  173: ['Reproductive/Female', 'Infectious Disease'],
  174: ['Reproductive/Female', 'Population Health/Epidemiology'],
  175: ['Nephrologic', null],
  176: ['Cardiovascular', 'Endocrine'],
  177: ['Population Health/Epidemiology', null],
  178: ['Cardiovascular', 'Neurologic'],
  179: ['Reproductive/Female', 'Skin/Subcutaneous'],
  180: ['Population Health/Epidemiology', 'Musculoskeletal'],
  181: ['Musculoskeletal', 'Endocrine'],
  182: ['Cardiovascular', null],
  183: ['Cardiovascular', null],
  184: ['Cardiovascular', null],
  185: ['Endocrine', 'Population Health/Epidemiology'],
  186: ['Hematologic/Immune', 'Gastrointestinal'],
  187: ['Endocrine', 'Neurologic'],
  188: ['Pulmonary', 'Infectious Disease'],
  189: ['Skin/Subcutaneous', 'Infectious Disease'],
  190: ['Skin/Subcutaneous', 'Hematologic/Immune'],
  191: ['Pulmonary', null],
  192: ['Gastrointestinal', 'Hematologic/Immune'],
  193: ['Musculoskeletal', null],
  194: ['Cardiovascular', null],
  195: ['Musculoskeletal', null],
  196: ['Pulmonary', null],
  197: ['Special Sensory', 'Neurologic'],
  198: ['Gastrointestinal', 'Infectious Disease'],
  199: ['Population Health/Epidemiology', 'Reproductive/Female'],
  200: ['Population Health/Epidemiology', null],
};

async function run() {
  // Build reverse lookup for Blueprint
  const blueprintByNum = {};
  for (const [bp, nums] of Object.entries(BLUEPRINT_MAP_GROUPS)) {
    nums.forEach(n => {
      if (blueprintByNum[n]) throw new Error(`Duplicate blueprint assignment for Q${n}`);
      blueprintByNum[n] = bp;
    });
  }

  for (let i = 1; i <= 200; i++) {
    if (!blueprintByNum[i]) throw new Error(`Missing blueprint for Q${i}`);
    const cls = SYSTEM_CLASSIFICATION[i];
    if (!cls) throw new Error(`Missing system classification for Q${i}`);
    if (!ALLOWED_SYSTEMS.has(cls[0])) throw new Error(`Invalid primary system ${cls[0]} on Q${i}`);
    if (cls[1] && !ALLOWED_SYSTEMS.has(cls[1])) throw new Error(`Invalid secondary system ${cls[1]} on Q${i}`);
  }

  // Check if 2026 questions already exist in Supabase
  const { count, error: countErr } = await supabase
    .from('questions')
    .select('id', { count: 'exact', head: true })
    .eq('year', '2026');
  if (countErr) throw countErr;
  if (count && count > 0) {
    throw new Error(`Aborting: Supabase already has ${count} rows for year = '2026'.`);
  }

  const parsed = JSON.parse(fs.readFileSync('data/ITEs/parsed_2026.json', 'utf8'));
  const rows = [];
  for (let i = 1; i <= 200; i++) {
    const pq = parsed[String(i)];
    if (!pq) throw new Error(`Missing parsed question Q${i}`);
    const [primarySys, secondarySys] = SYSTEM_CLASSIFICATION[i];
    const cleanOptions = pq.options.map(o => o.replace(/^[A-E]\)\s*/, '').trim());
    const correctIndex = pq.answer.charCodeAt(0) - 65;
    if (correctIndex < 0 || correctIndex >= cleanOptions.length) {
      throw new Error(`Invalid correctIndex for Q${i}`);
    }
    rows.push({
      year: '2026',
      category: primarySys,
      system: primarySys,
      secondary_system: secondarySys,
      abfm_category: blueprintByNum[i],
      question_text: pq.question,
      options: cleanOptions,
      correct_index: correctIndex,
      explanation: pq.explanation,
      resource_link: pq.references || `2026 ABFM ITE Critique Book - Item ${i}`,
      difficulty: null,
      is_repeat: false,
    });
  }

  console.log(`Prepared ${rows.length} validated rows for 2026 ITE. Inserting in batches of 50...`);
  const inserted = [];
  for (let start = 0; start < rows.length; start += 50) {
    const batch = rows.slice(start, start + 50);
    const { data, error } = await supabase.from('questions').insert(batch).select('id, year, abfm_category, question_text');
    if (error) throw error;
    inserted.push(...data);
    console.log(`Inserted batch ${start + 1}..${start + batch.length} -> ${data.length} rows`);
  }

  console.log(`Total 2026 rows inserted: ${inserted.length}`);
  const { count: totalCount } = await supabase.from('questions').select('id', { count: 'exact', head: true });
  console.log(`Total questions in Supabase now: ${totalCount}`);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
