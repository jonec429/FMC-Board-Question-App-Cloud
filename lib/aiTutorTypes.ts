export type AiTutorAction =
  | 'why_wrong'
  | 'compare_choices'
  | 'memory_hook'
  | 'vignette_twist'
  | 'pathophysiology'
  | 'followup'
  | 'check_guidelines';

export type AiTutorTier = 'tier1' | 'tier2';

export type AiTutorFlagStatus = 'open' | 'reviewed' | 'resolved' | 'dismissed';

export interface AiTutorCitation {
  title: string;
  domain: string;
  uri: string;
}

export interface AiTutorFallbackLink {
  label: string;
  url: string;
  source: 'openevidence' | 'aafp' | 'uspstf' | 'cdc' | 'society';
}

export interface AiTutorHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiTutorResponsePayload {
  answer: string;
  tier: AiTutorTier;
  action: AiTutorAction;
  citations: AiTutorCitation[];
  excludedCitationCount: number;
  fallbackLinks: AiTutorFallbackLink[];
  isLegacyYear: boolean;
  model: string;
  groundingUnavailable?: boolean;
  remainingDailyRequests?: number;
}

export interface AiTutorFlagRecord {
  id: string;
  user_id: string | null;
  reporter_name: string;
  reporter_pgy: string | null;
  question_id: string;
  question_year: string | null;
  question_resource_link: string | null;
  question_category: string | null;
  question_text: string | null;
  action_type: string;
  tier: AiTutorTier;
  user_prompt: string | null;
  ai_response: string;
  citations: AiTutorCitation[];
  resident_note: string | null;
  status: AiTutorFlagStatus;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export const MAX_FOLLOWUP_TURNS = 4;
export const MAX_FOLLOWUP_CHARS = 400;

export const AI_TUTOR_ACTION_LABELS: Record<AiTutorAction, string> = {
  why_wrong: 'Why was my choice wrong?',
  compare_choices: 'Compare top choices',
  memory_hook: '1-line high-yield pearl',
  vignette_twist: 'What vignette twist flips this?',
  pathophysiology: 'Pathophysiology breakdown',
  followup: 'Follow-up question',
  check_guidelines: 'Check Current Guidelines',
};
