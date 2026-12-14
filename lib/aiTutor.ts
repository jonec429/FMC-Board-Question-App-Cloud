import { GoogleGenAI } from '@google/genai';
import {
  AiTutorAction,
  AiTutorCitation,
  AiTutorFallbackLink,
  AiTutorHistoryTurn,
  AiTutorResponsePayload,
  AiTutorTier,
  MAX_FOLLOWUP_CHARS,
  MAX_FOLLOWUP_TURNS,
} from './aiTutorTypes';
import { formatIteId } from './iteQuestionMap';
import { getRecommendedStudyResources } from './studyResources';

export interface AuthoritativeTutorQuestion {
  id: string;
  year: string | null;
  category: string | null;
  secondary_system: string | null;
  abfm_category: string | null;
  question_text: string;
  options: string[];
  correct_index: number;
  explanation: string | null;
  resource_link: string | null;
}

export const APPROVED_GUIDELINE_DOMAINS: readonly string[] = [
  'uspreventiveservicestaskforce.org',
  'aafp.org',
  'cdc.gov',
  'acog.org',
  'ahajournals.org',
  'heart.org',
  'acc.org',
  'diabetesjournals.org',
  'diabetes.org',
  'idsociety.org',
  'aap.org',
  'publications.aap.org',
  'kdigo.org',
  'goldcopd.org',
  'ginasthma.org',
  'nice.org.uk',
  'ncbi.nlm.nih.gov',
  'pubmed.ncbi.nlm.nih.gov',
  'pmc.ncbi.nlm.nih.gov',
  'medlineplus.gov',
  'nih.gov',
  'nhlbi.nih.gov',
  'nccn.org',
  'rheumatology.org',
  'acponline.org',
  'chestnet.org',
  'thoracic.org',
  'gi.org',
  'gastro.org',
  'endocrine.org',
  'thyroid.org',
  'auanet.org',
  'aad.org',
  'aan.com',
  'psychiatry.org',
  'who.int',
  'fda.gov',
];

const CLINICAL_STOP_WORDS = new Set([
  'about', 'after', 'again', 'against', 'all', 'also', 'among', 'and', 'another', 'any',
  'are', 'around', 'asked', 'associated', 'because', 'been', 'before', 'being', 'best',
  'between', 'both', 'but', 'can', 'cause', 'causes', 'clinical', 'comes', 'common',
  'condition', 'consistent', 'could', 'daily', 'days', 'diagnosis', 'diagnostic', 'does',
  'during', 'each', 'either', 'evaluation', 'exam', 'examination', 'finding', 'findings',
  'first', 'following', 'for', 'from', 'further', 'gives', 'has', 'have', 'having', 'her',
  'here', 'his', 'history', 'hours', 'however', 'including', 'indicates', 'initial',
  'into', 'its', 'just', 'known', 'last', 'likely', 'line', 'long', 'made', 'make',
  'male', 'female', 'man', 'woman', 'management', 'many', 'may', 'medical', 'medication',
  'month', 'months', 'more', 'most', 'much', 'must', 'near', 'new', 'next', 'none',
  'normal', 'not', 'note', 'noted', 'now', 'obtained', 'office', 'old', 'one', 'only',
  'other', 'our', 'out', 'over', 'pain', 'past', 'patient', 'patients', 'physical',
  'plan', 'present', 'presents', 'presenting', 'primary', 'prior', 'probably', 'recent',
  'regarding', 'reports', 'revealed', 'reveals', 'right', 'left', 'risk', 'same', 'she',
  'should', 'shows', 'since', 'some', 'states', 'step', 'study', 'such', 'suggests',
  'symptoms', 'test', 'testing', 'than', 'that', 'the', 'their', 'them', 'then', 'there',
  'these', 'they', 'this', 'those', 'three', 'through', 'time', 'today', 'treatment',
  'two', 'under', 'until', 'upon', 'used', 'using', 'very', 'visit', 'vital', 'was',
  'week', 'weeks', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'why',
  'will', 'with', 'without', 'workup', 'would', 'year', 'years', 'yesterday', 'your',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  return new GoogleGenAI({
    vertexai: process.env.GEMINI_USE_VERTEX === 'true',
    apiKey,
  });
}

function getModelFallbackChain(): string[] {
  const primary = process.env.GEMINI_TUTOR_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const candidates = [
    primary,
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash',
  ];
  return Array.from(new Set(candidates));
}

function extractHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const maybeStatus = (err as { status?: unknown; code?: unknown }).status ?? (err as { code?: unknown }).code;
  if (typeof maybeStatus === 'number') return maybeStatus;
  if (err instanceof Error) {
    const match = err.message.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (match) return parseInt(match[1], 10);
  }
  return undefined;
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const status = extractHttpStatus(err);
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|quota|rate[- ]limit/i.test(msg);
}

function isTransientRetryableModelError(err: unknown): boolean {
  const status = extractHttpStatus(err);
  if (status === 503 || status === 404) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /UNAVAILABLE|high demand|NOT_FOUND|no longer available/i.test(msg);
}

/**
 * Strips HTML tags (such as embedded clinical image wrapper markup) and collapses whitespace
 * so prompts stay clean and readable without exposing raw markup.
 */
export function stripHtmlForPrompt(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, ' [Clinical Image: $1] ')
    .replace(/<img[^>]*>/gi, ' [Clinical Image] ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchApprovedDomain(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;

  for (const domain of APPROVED_GUIDELINE_DOMAINS) {
    if (normalized === domain || normalized.endsWith(`.${domain}`)) {
      return domain;
    }
    const domainPattern = new RegExp(`(^|[^a-z0-9.-])([a-z0-9-]+\\.)?${escapeRegExp(domain)}($|[^a-z0-9.-])`, 'i');
    if (domainPattern.test(normalized)) {
      return domain;
    }
  }
  return null;
}

interface RawGroundingChunk {
  web?: {
    uri?: string | null;
    title?: string | null;
  } | null;
}

/**
 * Filters Gemini Search Grounding chunks against APPROVED_GUIDELINE_DOMAINS.
 * Handles Vertex/AI Studio redirect URLs by checking both URL hostname and chunk.web.title.
 */
export function filterApprovedCitations(groundingChunks: unknown): {
  citations: AiTutorCitation[];
  excludedCount: number;
} {
  if (!Array.isArray(groundingChunks)) {
    return { citations: [], excludedCount: 0 };
  }

  const citations: AiTutorCitation[] = [];
  const seenKeys = new Set<string>();
  let excludedCount = 0;

  for (const rawChunk of groundingChunks as RawGroundingChunk[]) {
    const uri = rawChunk?.web?.uri?.trim() || '';
    const title = rawChunk?.web?.title?.trim() || '';
    if (!uri && !title) continue;

    let hostname = '';
    if (uri) {
      try {
        hostname = new URL(uri).hostname.toLowerCase();
      } catch {
        hostname = '';
      }
    }

    const approvedDomain = matchApprovedDomain(hostname) || matchApprovedDomain(title);
    if (!approvedDomain) {
      excludedCount++;
      continue;
    }

    const dedupeKey = `${approvedDomain}::${title.toLowerCase() || uri}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    citations.push({
      title: title || approvedDomain,
      domain: approvedDomain,
      uri: uri || `https://${approvedDomain}`,
    });
  }

  return { citations, excludedCount };
}

/**
 * Builds deterministic search URLs for approved clinical references using clean keywords
 * from the question's category, correct answer, and stem.
 */
export function buildApprovedFallbackLinks(
  question: Pick<
    AuthoritativeTutorQuestion,
    'category' | 'secondary_system' | 'question_text' | 'options' | 'correct_index'
  >
): AiTutorFallbackLink[] {
  const cleanAnswer = stripHtmlForPrompt(question.options?.[question.correct_index] || '');
  const cleanStem = stripHtmlForPrompt(question.question_text || '');
  const rawSource = `${question.category || ''} ${cleanAnswer} ${cleanStem}`.toLowerCase();

  const words = rawSource
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !CLINICAL_STOP_WORDS.has(w) && !/^\d+$/.test(w));

  const uniqueKeywords: string[] = [];
  for (const w of words) {
    if (!uniqueKeywords.includes(w)) {
      uniqueKeywords.push(w);
    }
    if (uniqueKeywords.length >= 4) break;
  }

  const query = encodeURIComponent(
    uniqueKeywords.length > 0 ? uniqueKeywords.join(' ') : (question.category || 'family medicine')
  );

  const societyResources = getRecommendedStudyResources(
    question.category,
    question.secondary_system
  ).map((r) => ({
    label: r.label,
    url: r.url,
    source: 'society' as const,
  }));

  return [
    {
      label: 'OpenEvidence',
      url: 'https://www.openevidence.com',
      source: 'openevidence',
    },
    {
      label: 'Search AAFP',
      url: `https://www.aafp.org/search.html#q=${query}`,
      source: 'aafp',
    },
    {
      label: 'Search USPSTF',
      url: `https://www.uspreventiveservicestaskforce.org/uspstf/topic_search_results?topic_status=P&searchterm=${query}`,
      source: 'uspstf',
    },
    {
      label: 'Search CDC',
      url: `https://search.cdc.gov/search/?query=${query}`,
      source: 'cdc',
    },
    ...societyResources,
  ];
}

function buildQuestionContextBlock(
  question: AuthoritativeTutorQuestion,
  selectedIndex?: number | null
): string {
  const iteId = formatIteId(question);
  const cleanStem = stripHtmlForPrompt(question.question_text);
  const cleanExplanation = stripHtmlForPrompt(question.explanation) || 'No verbatim explanation stored.';
  const optionsList = (question.options || [])
    .map((opt, idx) => {
      const letter = String.fromCharCode(65 + idx);
      const markers: string[] = [];
      if (idx === question.correct_index) markers.push('KEYED CORRECT ANSWER');
      if (selectedIndex != null && idx === selectedIndex) markers.push('RESIDENT SELECTED');
      const suffix = markers.length > 0 ? ` [${markers.join(' | ')}]` : '';
      return `${letter}. ${stripHtmlForPrompt(opt)}${suffix}`;
    })
    .join('\n');

  const correctLetter = String.fromCharCode(65 + (question.correct_index ?? 0));
  const selectedText =
    selectedIndex != null && selectedIndex >= 0 && selectedIndex < (question.options?.length || 0)
      ? `${String.fromCharCode(65 + selectedIndex)} (${selectedIndex === question.correct_index ? 'Correct' : 'Incorrect'})`
      : 'Not recorded (review / flashcard mode)';

  const societyNames = getRecommendedStudyResources(
    question.category,
    question.secondary_system
  ).map((r) => `${r.label} (${r.description})`);

  return [
    `Question Identifier: ${iteId}`,
    `Exam Year: ${question.year || 'Unknown'}`,
    `Primary Organ System: ${question.category || 'General'}`,
    question.secondary_system ? `Secondary System: ${question.secondary_system}` : null,
    question.abfm_category ? `ABFM Care Dimension: ${question.abfm_category}` : null,
    '',
    'CLINICAL VIGNETTE / STEM:',
    cleanStem,
    '',
    'ANSWER CHOICES:',
    optionsList,
    '',
    `Keyed Correct Choice: ${correctLetter}`,
    `Resident Selection: ${selectedText}`,
    '',
    'VERBATIM ABFM CRITIQUE / EXPLANATION (PRIMARY GROUND TRUTH):',
    cleanExplanation,
    '',
    'APPROVED PROGRAM STUDY RESOURCES (shown as clickable links in UI):',
    '- Board Review materials on the Shared Google Drive',
    '- OpenEvidence & AAFP Topic Search',
    ...societyNames.map((name) => `- ${name}`),
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

function buildActionInstruction(
  action: AiTutorAction,
  question: AuthoritativeTutorQuestion,
  selectedIndex?: number | null,
  followUpMessage?: string
): string {
  const correctLetter = String.fromCharCode(65 + (question.correct_index ?? 0));
  const selectedLetter =
    selectedIndex != null && selectedIndex >= 0 ? String.fromCharCode(65 + selectedIndex) : null;

  switch (action) {
    case 'why_wrong':
      if (selectedLetter && selectedIndex !== question.correct_index) {
        return `Explain clearly why Option ${selectedLetter} is wrong (or suboptimal) compared to the keyed answer Option ${correctLetter} for this exact vignette. Ground your explanation in the verbatim ABFM critique, and highlight the key clinical clue in the stem that points away from ${selectedLetter} and toward ${correctLetter}.`;
      }
      return `Explain clearly why Option ${correctLetter} is the best answer and briefly contrast it with the most tempting distractor(s) in this vignette.`;

    case 'compare_choices':
      return `Compare the keyed correct answer (Option ${correctLetter}) against the 1–2 closest distractors in a crisp side-by-side breakdown (when each option is preferred vs. why it fails here). Keep every claim anchored to this vignette and the ABFM critique.`;

    case 'memory_hook':
      return `Provide 1 crisp, board-style high-yield memory hook / clinical rule-of-thumb summarizing the core decision rule tested in this item, strictly faithful to the keyed answer (${correctLetter}) and ABFM critique.`;

    case 'vignette_twist':
      return `Identify 2–3 concrete clinical twists (changing age, vital signs, labs, comorbidities, or timing in this vignette) that would flip the best next step from Option ${correctLetter} to one of the other listed options. Mark clearly that these are study contrast scenarios.`;

    case 'pathophysiology':
      return `Break down the underlying pathophysiology or pharmacologic mechanism explaining why Option ${correctLetter} works here and why the distractors do not, clearly separating what is stated in the ABFM critique from underlying medical science.`;

    case 'followup':
      return `Answer the resident's follow-up question strictly in the context of this ABFM board question:\n"${(followUpMessage || '').trim()}"`;

    case 'check_guidelines':
      return `Using Google Search, check whether current major U.S. clinical guidelines (e.g., USPSTF, AAFP, CDC, ACC/AHA, ADA, ACOG, IDSA, AAP, GOLD, GINA, KDIGO) still align with the clinical recommendation tested in Option ${correctLetter} for this ${question.year || 'ABFM'} exam item. Be explicit about guideline publication years or thresholds if found, and do not contradict what the historical exam keyed.`;
  }
}

export interface RunAiTutorParams {
  question: AuthoritativeTutorQuestion;
  action: AiTutorAction;
  selectedIndex?: number | null;
  followUpMessage?: string;
  history?: AiTutorHistoryTurn[];
}

export async function runAiTutor({
  question,
  action,
  selectedIndex,
  followUpMessage,
  history = [],
}: RunAiTutorParams): Promise<AiTutorResponsePayload> {
  const yearNum = Number(question.year);
  const isLegacyYear = Number.isFinite(yearNum) && yearNum > 0 && yearNum <= 2023;
  const fallbackLinks = buildApprovedFallbackLinks(question);
  const questionContext = buildQuestionContextBlock(question, selectedIndex);

  if (action === 'followup') {
    const cleanFollowUp = (followUpMessage || '').trim().slice(0, MAX_FOLLOWUP_CHARS);
    if (!cleanFollowUp) {
      throw new Error('Please enter a follow-up question.');
    }
  }

  const tier: AiTutorTier = action === 'check_guidelines' ? 'tier2' : 'tier1';
  const client = getGeminiClient();
  const models = getModelFallbackChain();

  if (tier === 'tier2') {
    const systemInstruction = [
      'You are a careful Family Medicine board-review guideline checker.',
      'Your task is ONLY to check whether current major U.S. medical guidelines (USPSTF, AAFP, CDC, ACC/AHA, ADA, ACOG, IDSA, AAP, KDIGO, GOLD, GINA, NIH/NHLBI) still align with the clinical takeaway of the provided ABFM exam question.',
      'Strict safety & anti-hallucination rules:',
      '1. Never fabricate URLs, guideline names, or update years. Only state facts supported by search results.',
      '2. Begin with a clear status line: "**Status: Still Aligned**", "**Status: Guideline Evolved / Nuance Added**", or "**Status: Unable to Verify from Approved Sources**".',
      '3. Never override what the historical ABFM exam item keyed as correct for that exam year; clearly distinguish exam-year answer key vs. any newer guideline update.',
      '4. Prefer authoritative medical societies (USPSTF, AAFP, CDC, ACC/AHA, ADA, ACOG, IDSA, AAP, PubMed/StatPearls).',
      '5. Keep the response concise (bullet points, under 240 words). Never provide patient-specific clinical care.',
    ].join('\n');

    const promptText = `${questionContext}\n\nTASK:\n${buildActionInstruction(action, question, selectedIndex)}`;

    let lastErr: unknown = null;
    for (const model of models) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: promptText,
          config: {
            systemInstruction,
            temperature: 0.1,
            maxOutputTokens: 700,
            tools: [{ googleSearch: {} }],
          },
        });

        const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        const { citations, excludedCount } = filterApprovedCitations(rawChunks);
        const answer = (response.text || '').trim();

        if (!answer) {
          throw new Error('Empty response from Gemini Search Grounding.');
        }

        return {
          answer,
          tier: 'tier2',
          action,
          citations,
          excludedCitationCount: excludedCount,
          fallbackLinks,
          isLegacyYear,
          model,
        };
      } catch (err) {
        lastErr = err;
        if (isQuotaOrRateLimitError(err)) {
          return {
            answer:
              '**Live Guideline Verification Unavailable (Quota / Billing Not Enabled)**\n\n' +
              'Google Search Grounding requires pay-as-you-go billing on the Gemini API key. ' +
              'To avoid guessing or hallucinating current screening/treatment updates from memory, ' +
              'no ungrounded guideline summary was generated.\n\n' +
              'Please verify directly using the approved clinical reference links below (OpenEvidence, AAFP, USPSTF, or CDC).',
            tier: 'tier2',
            action,
            citations: [],
            excludedCitationCount: 0,
            fallbackLinks,
            isLegacyYear,
            model,
            groundingUnavailable: true,
          };
        }
        if (isTransientRetryableModelError(err)) {
          continue;
        }
        throw err;
      }
    }

    throw lastErr || new Error('Guideline check failed across available Gemini models.');
  }

  // Tier 1: Closed-Book Grounded Tutor (strictly anchored to verbatim ABFM critique)
  const tier1SystemInstruction = [
    'You are an academic Family Medicine Board Review Tutor inside a residency training app.',
    'STRICT ANTI-HALLUCINATION & EXAM-SAFETY RULES:',
    '1. Ground truth: The verbatim ABFM Critique / Explanation and the keyed correct answer are authoritative. NEVER contradict or override the keyed correct answer.',
    '2. Closed-book honesty: Do NOT invent exact drug doses, lab cutoffs, screening age updates, trial names, or guideline years that are not stated in the ABFM critique. If asked for exact dosing, cutoffs, or post-exam guideline changes not in the critique, explicitly state: "Not specified in this ABFM critique — verify on OpenEvidence / AAFP or see the Board Review materials on the Shared Google Drive."',
    '3. Clear separation: Structure your answer cleanly using short headings or bullets that distinguish **From this ABFM Critique** from **Underlying Clinical Context** (basic physiology/pharmacology only).',
    isLegacyYear
      ? `4. Legacy exam notice: This item is from ${question.year} (>3 years old). Briefly note if a screening/management detail may need checking against current guidelines via OpenEvidence, AAFP, or the Board Review materials on the Shared Google Drive without changing what the exam keyed.`
      : '4. Stay tightly focused on this exact vignette and answer options.',
    '5. Program study resources: When helpful for deeper review, briefly remind the resident to see the Board Review materials on the Shared Google Drive or the matched clinical references shown below (such as OpenEvidence, AAFP, or the system guideline links). NEVER invent or write out raw URLs.',
    '6. Scope & PHI guard: Only answer study questions directly related to this board question. If the user asks about real patient care, enters potential patient identifiers/PHI, or asks unrelated questions, politely decline and ask them to rephrase strictly around the board question.',
    '7. Keep responses concise, scannable, and high-yield (typically 120–240 words).',
  ].join('\n');

  const safeHistory = (history || [])
    .filter((turn) => turn && (turn.role === 'user' || turn.role === 'assistant') && typeof turn.content === 'string')
    .slice(-(MAX_FOLLOWUP_TURNS * 2))
    .map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content.trim().slice(0, 1500) }],
    }));

  const currentTaskText = buildActionInstruction(action, question, selectedIndex, followUpMessage);

  const contents = [
    {
      role: 'user',
      parts: [{ text: `STUDY ITEM CONTEXT:\n${questionContext}` }],
    },
    {
      role: 'model',
      parts: [{ text: 'Understood. I have reviewed the verbatim vignette, answer choices, and ABFM critique and will stay strictly grounded in them.' }],
    },
    ...safeHistory,
    {
      role: 'user',
      parts: [{ text: currentTaskText }],
    },
  ];

  let lastErr: unknown = null;
  for (const model of models) {
    try {
      const response = await client.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: tier1SystemInstruction,
          temperature: 0.15,
          maxOutputTokens: 700,
        },
      });

      const answer = (response.text || '').trim();
      if (!answer) {
        throw new Error('Empty response from Gemini.');
      }

      return {
        answer,
        tier: 'tier1',
        action,
        citations: [],
        excludedCitationCount: 0,
        fallbackLinks,
        isLegacyYear,
        model,
      };
    } catch (err) {
      lastErr = err;
      if (isTransientRetryableModelError(err)) {
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('AI Tutor request failed across available Gemini models.');
}
