'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { evaluateAiTutorBadges } from '@/lib/gamification';
import { getRecommendedStudyResources, getSharedDriveUrl } from '@/lib/studyResources';
import { formatIteId } from '@/lib/iteQuestionMap';
import {
  AI_TUTOR_ACTION_LABELS,
  AiTutorAction,
  AiTutorCitation,
  AiTutorFallbackLink,
  AiTutorHistoryTurn,
  AiTutorResponsePayload,
  AiTutorTier,
  MAX_FOLLOWUP_CHARS,
  MAX_FOLLOWUP_TURNS,
} from '@/lib/aiTutorTypes';
import {
  Sparkles,
  X,
  Shield,
  ExternalLink,
  Flag,
  AlertTriangle,
  Loader2,
  CheckCircle,
  BookOpen,
} from './AppIcons';
import { Send, Globe } from 'lucide-react';

export interface AiTutorQuestionInput {
  id?: string;
  question_text: string;
  options: string[];
  correct_index: number;
  explanation?: string;
  category?: string;
  secondary_system?: string | null;
  abfm_category?: string | null;
  year?: string;
  resource_link?: string | null;
}

interface AiTutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: AiTutorQuestionInput;
  userAnswer?: number | null;
  userEmail?: string;
}

interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  action: AiTutorAction;
  tier: AiTutorTier;
  promptLabel: string;
  content: string;
  citations?: AiTutorCitation[];
  excludedCitationCount?: number;
  groundingUnavailable?: boolean;
  fallbackLinks?: AiTutorFallbackLink[];
  model?: string;
  isError?: boolean;
}

const TIER2_ENABLED = process.env.NEXT_PUBLIC_AI_TUTOR_TIER2_ENABLED === 'true';
const DISCLAIMER_ACK_KEY = 'fmc_ai_tutor_disclaimer_ack_v1';

// Client-side session cache for deterministic 1-tap actions (never caches groundingUnavailable)
const tutorActionCache = new Map<string, AiTutorResponsePayload>();

function renderInlineMarkdown(text: string): React.ReactNode[] {
  // Parse **bold** and `code` tokens safely as React elements (never HTML injection)
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/80 text-[12px] font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function SafeMarkdownLite({ text }: { text: string }) {
  const lines = (text || '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={`${keyPrefix}-list`}
        className={`space-y-1.5 pl-5 ${isOrdered ? 'list-decimal' : 'list-disc'} text-sm leading-relaxed text-slate-700 dark:text-slate-200`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineMarkdown(item.text)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`b-${index}`);
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      flushList(`h-${index}`);
      blocks.push(
        <h4
          key={`h-${index}`}
          className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 pt-1"
        >
          {renderInlineMarkdown(headingMatch[1])}
        </h4>
      );
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) {
        flushList(`l-${index}`);
      }
      listItems.push({ ordered: false, text: bulletMatch[1] });
      return;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) {
        flushList(`l-${index}`);
      }
      listItems.push({ ordered: true, text: orderedMatch[1] });
      return;
    }

    flushList(`p-${index}`);
    blocks.push(
      <p key={`p-${index}`} className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
        {renderInlineMarkdown(line)}
      </p>
    );
  });

  flushList('end');

  return <div className="space-y-2.5">{blocks}</div>;
}

export default function AiTutorModal({
  isOpen,
  onClose,
  question,
  userAnswer,
  userEmail,
}: AiTutorModalProps) {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const evaluatedBadgeKeysRef = useRef<Set<string>>(new Set());
  const [followUpInput, setFollowUpInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeAction, setActiveAction] = useState<AiTutorAction | null>(null);
  const [remainingDaily, setRemainingDaily] = useState<number | null>(null);

  // Flagging state per assistant message ID
  const [flaggingMessageId, setFlaggingMessageId] = useState<string | null>(null);
  const [flagNote, setFlagNote] = useState('');
  const [submittingFlagId, setSubmittingFlagId] = useState<string | null>(null);
  const [flaggedMessageIds, setFlaggedMessageIds] = useState<Record<string, boolean>>({});
  const [flagError, setFlagError] = useState<string | null>(null);
  const [hasAcknowledged, setHasAcknowledged] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(DISCLAIMER_ACK_KEY) === 'true') {
        setHasAcknowledged(true);
      }
    } catch {}
  }, []);

  const handleAcknowledgeDisclaimer = () => {
    try {
      localStorage.setItem(DISCLAIMER_ACK_KEY, 'true');
    } catch {}
    setHasAcknowledged(true);
  };

  const iteId = useMemo(() => formatIteId(question), [question]);
  const isLegacyYear = useMemo(() => {
    const y = Number(question.year);
    return Number.isFinite(y) && y > 0 && y <= 2023;
  }, [question.year]);

  const missedQuestion =
    userAnswer != null && userAnswer >= 0 && userAnswer !== question.correct_index;

  const followUpsUsed = useMemo(
    () => messages.filter((m) => m.role === 'user' && m.action === 'followup').length,
    [messages]
  );

  // Reset conversation when switching questions
  useEffect(() => {
    setMessages([]);
    setFollowUpInput('');
    setFlaggingMessageId(null);
    setFlagNote('');
    setFlagError(null);
  }, [question.id]);

  // Escape key to close modal cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isLoading]);

  if (!isOpen) return null;

  const getFallbackSearchLinks = (): AiTutorFallbackLink[] => {
    const latestWithLinks = [...messages].reverse().find((m) => m.fallbackLinks?.length);
    if (latestWithLinks?.fallbackLinks) return latestWithLinks.fallbackLinks;
    const topicQuery = encodeURIComponent(question.category || 'family medicine');
    const societyLinks: AiTutorFallbackLink[] = getRecommendedStudyResources(
      question.category,
      question.secondary_system
    ).map((r) => ({
      label: r.label,
      url: r.url,
      source: 'society',
    }));
    return [
      { label: 'OpenEvidence', url: 'https://www.openevidence.com', source: 'openevidence' },
      { label: 'Search AAFP', url: `https://www.aafp.org/search.html#q=${topicQuery}`, source: 'aafp' },
      {
        label: 'Search USPSTF',
        url: `https://www.uspreventiveservicestaskforce.org/uspstf/topic_search_results?topic_status=P&searchterm=${topicQuery}`,
        source: 'uspstf',
      },
      { label: 'Search CDC', url: `https://search.cdc.gov/search/?query=${topicQuery}`, source: 'cdc' },
      ...societyLinks,
    ];
  };

  const handleRunAction = async (action: AiTutorAction, customPrompt?: string) => {
    if (isLoading) return;
    if (!question.id) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          action,
          tier: action === 'check_guidelines' ? 'tier2' : 'tier1',
          promptLabel: AI_TUTOR_ACTION_LABELS[action],
          content: 'This question does not have a saved database ID yet, so the AI Tutor cannot verify it server-side.',
          isError: true,
        },
      ]);
      return;
    }

    const promptText = action === 'followup' ? (customPrompt || '').trim() : AI_TUTOR_ACTION_LABELS[action];
    if (action === 'followup' && !promptText) return;

    const userMsg: TutorMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      action,
      tier: action === 'check_guidelines' ? 'tier2' : 'tier1',
      promptLabel: promptText,
      content: promptText,
    };

    // Check deterministic cache for 1-tap actions
    const cacheKey = `${question.id}:${action}:${userAnswer ?? 'none'}`;
    if (action !== 'followup') {
      const cached = tutorActionCache.get(cacheKey);
      if (cached && !cached.groundingUnavailable) {
        const cachedAssistantMsg: TutorMessage = {
          id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          action: cached.action,
          tier: cached.tier,
          promptLabel: promptText,
          content: cached.answer,
          citations: cached.citations,
          excludedCitationCount: cached.excludedCitationCount,
          fallbackLinks: cached.fallbackLinks,
          model: cached.model,
        };
        setMessages((prev) => [...prev, userMsg, cachedAssistantMsg]);
        return;
      }
    }

    setMessages((prev) => [...prev, userMsg]);
    if (action === 'followup') setFollowUpInput('');
    setIsLoading(true);
    setActiveAction(action);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('Please sign in again to use the AI Board Prep Tutor.');
      }

      const historyPayload: AiTutorHistoryTurn[] = messages
        .filter((m) => !m.isError && m.tier === 'tier1')
        .slice(-(MAX_FOLLOWUP_TURNS * 2))
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const res = await fetch('/api/resident/ai-tutor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          questionId: question.id,
          action,
          selectedIndex: userAnswer ?? null,
          followUpMessage: action === 'followup' ? promptText : undefined,
          history: action === 'followup' ? historyPayload : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Request failed (${res.status})`);
      }

      const payload = data as AiTutorResponsePayload;
      if (typeof payload.remainingDailyRequests === 'number') {
        setRemainingDaily(payload.remainingDailyRequests);
      }

      if (action !== 'followup' && !payload.groundingUnavailable) {
        tutorActionCache.set(cacheKey, payload);
      }

      const assistantMsg: TutorMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        action: payload.action,
        tier: payload.tier,
        promptLabel: promptText,
        content: payload.answer,
        citations: payload.citations,
        excludedCitationCount: payload.excludedCitationCount,
        groundingUnavailable: payload.groundingUnavailable,
        fallbackLinks: payload.fallbackLinks,
        model: payload.model,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      const badgeKey =
        payload.action === 'check_guidelines' && !payload.groundingUnavailable
          ? 'check_guidelines'
          : 'tier1';
      if (session.user?.id && !evaluatedBadgeKeysRef.current.has(badgeKey)) {
        evaluatedBadgeKeysRef.current.add(badgeKey);
        evaluateAiTutorBadges(session.user.id, payload.action, payload.groundingUnavailable)
          .then((awarded) => {
            if (awarded && awarded.length > 0) {
              try {
                const existingRecent = JSON.parse(localStorage.getItem('recent_badges') || '[]');
                const combined = [...existingRecent, ...awarded];
                const uniqueMap = new Map();
                combined.forEach((b: { id?: string; name?: string }) =>
                  uniqueMap.set(b.id || b.name, b)
                );
                localStorage.setItem('recent_badges', JSON.stringify(Array.from(uniqueMap.values())));
              } catch {}
            }
          })
          .catch(() => {});
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Unable to reach AI Board Prep Tutor.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          action,
          tier: action === 'check_guidelines' ? 'tier2' : 'tier1',
          promptLabel: promptText,
          content: errMsg,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
      setActiveAction(null);
    }
  };

  const handleSubmitFlag = async (msg: TutorMessage) => {
    if (!question.id || submittingFlagId) return;
    setSubmittingFlagId(msg.id);
    setFlagError(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('Session expired — please sign in again.');
      }

      const res = await fetch('/api/resident/ai-tutor/flag', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          questionId: question.id,
          actionType: msg.action,
          tier: msg.tier,
          userPrompt: msg.promptLabel,
          aiResponse: msg.content,
          citations: msg.citations || [],
          residentNote: flagNote.trim() || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not save flag.');
      }

      setFlaggedMessageIds((prev) => ({ ...prev, [msg.id]: true }));
      setFlaggingMessageId(null);
      setFlagNote('');
    } catch (err: unknown) {
      setFlagError(err instanceof Error ? err.message : 'Failed to flag response.');
    } finally {
      setSubmittingFlagId(null);
    }
  };

  const fallbackLinks = getFallbackSearchLinks();
  const driveUrl = getSharedDriveUrl(question.category, userEmail);

  const tier1Buttons: { action: AiTutorAction; label: string; emphasize?: boolean }[] = [
    ...(missedQuestion
      ? [{ action: 'why_wrong' as AiTutorAction, label: 'Why was my choice wrong?', emphasize: true }]
      : []),
    { action: 'compare_choices', label: 'Compare top choices' },
    { action: 'memory_hook', label: '1-line high-yield pearl' },
    { action: 'vignette_twist', label: 'What vignette twist flips this?' },
    { action: 'pathophysiology', label: 'Pathophysiology breakdown' },
  ];

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100"
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center shadow-md shadow-purple-500/20 shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <h3 className="font-black text-base sm:text-lg tracking-tight text-slate-900 dark:text-white">
                AI Board Prep Tutor
              </h3>
              <span className="px-2 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[11px] font-bold">
                {iteId}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase tracking-wider border border-indigo-200/70 dark:border-indigo-800/60">
                <Shield className="w-3 h-3" /> Supplemental Study Aid • Grounded in ABFM Critique
              </span>
              {remainingDaily !== null && (
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                  {remainingDaily} requests left today
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Tutor"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Legacy Exam Warning */}
        {isLegacyYear && (
          <div className="px-4 py-2 sm:px-6 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-900/60 flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Legacy item ({question.year} ITE, &gt;3 yrs old): verify evolving screening/management cutoffs with{' '}
              {TIER2_ENABLED ? 'Current Guidelines, OpenEvidence, or the Board Review materials on the Shared Google Drive' : 'the Board Review materials on the Shared Google Drive, OpenEvidence, or AAFP below'}.
            </span>
          </div>
        )}

        {!hasAcknowledged ? (
          <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-8 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    Before You Start — AI Study Aid Notice
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Please review these clinical, academic, and privacy safeguards once before using the AI Board Prep Tutor.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="font-black text-slate-900 dark:text-white">
                    1. AI Can Make Mistakes
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Responses are AI-generated supplemental study explanations grounded in the verbatim ABFM critique. They may occasionally contain errors or omissions and never supersede the official ABFM critique or primary references. Use the <strong>Flag inaccurate</strong> button on any reply if something looks wrong.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="font-black text-slate-900 dark:text-white">
                    2. Educational Use Only — Not for Patient Care
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    This tool is strictly for residency board exam preparation—not medical advice and not for direct patient care. Always verify drug dosing, lab cutoffs, and current guidelines with OpenEvidence, AAFP, USPSTF, or the Board Review materials on the Shared Google Drive.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="font-black text-slate-900 dark:text-white">
                    3. Privacy &amp; Zero PHI
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Questions are sent to Google&apos;s Gemini API (your name and email are never shared). Never enter real patient identifiers (PHI) or confidential institutional information.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAcknowledgeDisclaimer}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-black shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
              >
                I Understand — Continue to AI Tutor
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* Quick Actions Bar */}
        <div className="px-4 py-3 sm:px-6 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            {tier1Buttons.map((btn) => (
              <button
                key={btn.action}
                type="button"
                disabled={isLoading}
                onClick={() => handleRunAction(btn.action)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border disabled:opacity-50 cursor-pointer ${
                  btn.emphasize
                    ? 'bg-purple-600 hover:bg-purple-700 text-white border-purple-600 shadow-sm'
                    : 'bg-purple-50/80 hover:bg-purple-100 dark:bg-purple-950/30 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-200 border-purple-200 dark:border-purple-800/70'
                }`}
              >
                {isLoading && activeAction === btn.action ? 'Thinking…' : btn.label}
              </button>
            ))}
          </div>

          {TIER2_ENABLED && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => handleRunAction('check_guidelines')}
              className="w-full px-3.5 py-2 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-800/70 text-left flex items-center justify-between gap-3 transition-all disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-emerald-800 dark:text-emerald-200">
                    {isLoading && activeAction === 'check_guidelines'
                      ? 'Checking Verified Clinical Guidelines…'
                      : 'Check Current Guidelines (Verified Sources)'}
                  </div>
                  <div className="text-[10px] font-semibold text-emerald-700/80 dark:text-emerald-300/70 truncate">
                    Searches USPSTF, AAFP, CDC, ACC/AHA, ADA, ACOG, IDSA, AAP, PubMed
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-200/70 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-100">
                Tier 2
              </span>
            </button>
          )}
        </div>

        {/* Conversation Area */}
        <div className="flex-1 min-h-[200px] overflow-y-auto px-4 py-4 sm:px-6 space-y-4 bg-slate-50/50 dark:bg-slate-950/40">
          {messages.length === 0 && !isLoading && (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 px-4 space-y-2.5">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200 max-w-md">
                Pick a study prompt above or ask a question about this item.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                {TIER2_ENABLED
                  ? 'Tier 1 stays strictly anchored to the verbatim ABFM critique and keyed answer. For doses or guidelines not stated in the critique, use Tier 2, the Board Review materials on the Shared Google Drive, or the verified links below.'
                  : 'Answers stay strictly anchored to the verbatim ABFM critique and keyed answer. For deeper review, doses, or guideline updates, see the Board Review materials on the Shared Google Drive, OpenEvidence, or AAFP below.'}
              </p>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] px-3.5 py-2 rounded-2xl rounded-br-sm bg-indigo-600 text-white text-xs sm:text-sm font-semibold shadow-sm">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const isFlagged = Boolean(flaggedMessageIds[msg.id]);
            const isFlagOpen = flaggingMessageId === msg.id;

            return (
              <div
                key={msg.id}
                className={`rounded-2xl p-4 border shadow-sm space-y-3 ${
                  msg.isError
                    ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/60'
                    : msg.groundingUnavailable
                    ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                {/* Grounding Badge Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {msg.isError ? (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-red-700 dark:text-red-300">
                      <AlertTriangle className="w-3.5 h-3.5" /> Tutor Notice
                    </span>
                  ) : msg.groundingUnavailable ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-[10px] font-black uppercase tracking-wider">
                      <AlertTriangle className="w-3 h-3" /> Live Search Grounding Quota Required
                    </span>
                  ) : msg.tier === 'tier2' ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 text-[10px] font-black uppercase tracking-wider border border-emerald-200 dark:border-emerald-800">
                      <Globe className="w-3 h-3" /> Verified Medical Guideline Check
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200 text-[10px] font-black uppercase tracking-wider border border-purple-200 dark:border-purple-800">
                      <Shield className="w-3 h-3" /> Grounded in ABFM Critique
                    </span>
                  )}

                  {msg.model && !msg.isError && (
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                      {msg.model}
                    </span>
                  )}
                </div>

                {/* Safe React Content */}
                <SafeMarkdownLite text={msg.content} />

                {/* Tier 2 Verified Citations */}
                {msg.tier === 'tier2' && !msg.isError && !msg.groundingUnavailable && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    {msg.citations && msg.citations.length > 0 ? (
                      <>
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          Verified Sources ({msg.citations.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((c, idx) => (
                            <a
                              key={`${c.uri}-${idx}`}
                              href={c.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold border border-emerald-200 dark:border-emerald-800/70 transition-colors"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[210px]">{c.title}</span>
                              <span className="text-[10px] opacity-70 font-mono">({c.domain})</span>
                            </a>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 rounded-xl border border-amber-200/80 dark:border-amber-900/50">
                        No approved guideline citations were returned for this lookup — verify directly via OpenEvidence or AAFP below.
                      </div>
                    )}
                  </div>
                )}

                {/* Flag Inaccurate Action */}
                {!msg.isError && !msg.groundingUnavailable && question.id && (
                  <div className="pt-1 flex flex-col gap-2">
                    <div className="flex items-center justify-end">
                      {isFlagged ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle className="w-3.5 h-3.5" /> Flagged for faculty review
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFlaggingMessageId(isFlagOpen ? null : msg.id);
                            setFlagError(null);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                        >
                          <Flag className="w-3 h-3" />
                          <span>{isFlagOpen ? 'Cancel flag' : 'Flag inaccurate'}</span>
                        </button>
                      )}
                    </div>

                    {isFlagOpen && !isFlagged && (
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          What seemed inaccurate or unclear? (Optional note for faculty)
                        </label>
                        <textarea
                          value={flagNote}
                          onChange={(e) => setFlagNote(e.target.value)}
                          rows={2}
                          maxLength={500}
                          placeholder="e.g., Confused option B with C, or outdated guideline threshold..."
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        {flagError && (
                          <p className="text-[11px] font-bold text-red-600 dark:text-red-400">{flagError}</p>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setFlaggingMessageId(null)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={submittingFlagId === msg.id}
                            onClick={() => handleSubmitFlag(msg)}
                            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
                          >
                            {submittingFlagId === msg.id ? 'Submitting…' : 'Submit Flag'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isLoading && (
            <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center gap-3 text-xs font-bold text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-400" />
              <span>
                {activeAction === 'check_guidelines'
                  ? 'Checking approved medical guideline sources…'
                  : 'Reviewing verbatim ABFM rationale…'}
              </span>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Bounded Follow-Up Composer */}
        <div className="px-4 py-3 sm:px-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (followUpInput.trim() && followUpsUsed < MAX_FOLLOWUP_TURNS) {
                handleRunAction('followup', followUpInput);
              }
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={followUpInput}
              onChange={(e) => setFollowUpInput(e.target.value)}
              maxLength={MAX_FOLLOWUP_CHARS}
              disabled={isLoading || followUpsUsed >= MAX_FOLLOWUP_TURNS}
              placeholder={
                followUpsUsed >= MAX_FOLLOWUP_TURNS
                  ? 'Follow-up limit (4) reached for this question'
                  : 'Ask a focused follow-up about this question…'
              }
              className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !followUpInput.trim() || followUpsUsed >= MAX_FOLLOWUP_TURNS}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-start gap-1.5 leading-snug">
              <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
              <span>
                AI-generated educational aid — may contain errors; not for patient care. Never enter PHI (processed via Google Gemini API). Always verify doses &amp; guidelines.
              </span>
            </span>
            <span className="shrink-0 text-slate-400 dark:text-slate-500">
              {Math.max(0, MAX_FOLLOWUP_TURNS - followUpsUsed)} of {MAX_FOLLOWUP_TURNS} follow-ups remaining
            </span>
          </div>

          {/* Approved Study Materials & Verification Links */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-1">
              Study Materials:
            </span>
            <a
              href={driveUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open Board Review materials on the Shared Google Drive (use Ascension SSO / work Google account)"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-200 text-[11px] font-bold border border-amber-200/80 dark:border-amber-800/60 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              Board Review Materials (Shared Drive)
            </a>
            {fallbackLinks.map((link) => (
              <a
                key={`${link.source}-${link.label}`}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[11px] font-bold border border-blue-200/70 dark:border-blue-800/60 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                {link.label}
              </a>
            ))}
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
