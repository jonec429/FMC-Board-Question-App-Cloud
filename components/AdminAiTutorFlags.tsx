'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { formatIteId } from '@/lib/iteQuestionMap';
import {
  AI_TUTOR_ACTION_LABELS,
  AiTutorAction,
  AiTutorFlagRecord,
  AiTutorFlagStatus,
} from '@/lib/aiTutorTypes';
import {
  Sparkles,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Flag,
  CheckCircle,
  ExternalLink,
  Shield,
  Save,
} from './AppIcons';
import { Globe } from 'lucide-react';
import CollapsibleAdminBox from './CollapsibleAdminBox';

interface UsageSummary {
  todayRequests: number;
  sevenDayRequests: number;
  sevenDayTier2: number;
}

const STATUS_BADGE_STYLES: Record<AiTutorFlagStatus, string> = {
  open: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-900/60',
  reviewed:
    'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900/60',
  resolved:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60',
  dismissed:
    'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700',
};

export default function AdminAiTutorFlags() {
  const [flags, setFlags] = useState<AiTutorFlagRecord[]>([]);
  const [usageSummary, setUsageSummary] = useState<UsageSummary>({
    todayRequests: 0,
    sevenDayRequests: 0,
    sevenDayTier2: 0,
  });
  const [migrationPending, setMigrationPending] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | AiTutorFlagStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Per-flag draft review edits
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AiTutorFlagStatus>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);

  const fetchFlags = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error('Authentication required');
      }

      const res = await fetch(`/api/admin/ai-tutor-flags?status=${statusFilter}`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to load AI Tutor audit queue');
      }

      const loadedFlags: AiTutorFlagRecord[] = data.flags || [];
      setFlags(loadedFlags);
      setUsageSummary(
        data.usageSummary || { todayRequests: 0, sevenDayRequests: 0, sevenDayTier2: 0 }
      );
      setMigrationPending(Boolean(data.migrationPending));

      const nextStatuses: Record<string, AiTutorFlagStatus> = {};
      const nextNotes: Record<string, string> = {};
      loadedFlags.forEach((f) => {
        nextStatuses[f.id] = f.status;
        nextNotes[f.id] = f.admin_notes || '';
      });
      setDraftStatuses(nextStatuses);
      setDraftNotes(nextNotes);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load AI Tutor flags');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchFlags();
  }, [fetchFlags]);

  const handleSaveReview = async (flagId: string) => {
    setSavingId(flagId);
    setError(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Session expired');
      }

      const nextStatus = draftStatuses[flagId] || 'reviewed';
      const nextNotes = draftNotes[flagId] || '';

      const res = await fetch('/api/admin/ai-tutor-flags', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: flagId,
          status: nextStatus,
          admin_notes: nextNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to save review');
      }

      setFlags((prev) =>
        prev.map((f) =>
          f.id === flagId
            ? {
                ...f,
                status: nextStatus,
                admin_notes: nextNotes,
                reviewed_at: data?.flag?.reviewed_at || new Date().toISOString(),
              }
            : f
        )
      );
      setSavedNoticeId(flagId);
      setTimeout(() => setSavedNoticeId((curr) => (curr === flagId ? null : curr)), 2500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update flag');
    } finally {
      setSavingId(null);
    }
  };

  const openCount = flags.filter((f) => f.status === 'open').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
              AI Board Prep Tutor Audit
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Review resident-flagged AI responses, check clinical accuracy, and monitor program usage.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchFlags}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Pending Migration Banner */}
      {migrationPending && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-black">Database Migration Pending</div>
            <p className="leading-relaxed">
              The <code className="font-mono font-bold">ai_tutor_flags</code> and{' '}
              <code className="font-mono font-bold">ai_tutor_usage</code> tables have not been created in Supabase yet. Run{' '}
              <code className="font-mono font-bold">supabase/migrations/20261214_ai_tutor_tables.sql</code> in your Supabase SQL Editor to enable persistent flagging and daily usage tracking.
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Open Flags
          </div>
          <div className="mt-1 text-2xl font-black text-red-600 dark:text-red-400">
            {openCount}
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Awaiting faculty review
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Flags Shown
          </div>
          <div className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
            {flags.length}
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Filter: {statusFilter}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Today&apos;s AI Calls
          </div>
          <div className="mt-1 text-2xl font-black text-indigo-600 dark:text-indigo-400">
            {usageSummary.todayRequests}
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            7-day total: {usageSummary.sevenDayRequests}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            7-Day Guideline Checks
          </div>
          <div className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {usageSummary.sevenDayTier2}
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Tier 2 grounded lookups
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'open', 'reviewed', 'resolved', 'dismissed'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition-all border cursor-pointer ${
              statusFilter === status
                ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-bold text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Flag Queue */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 border border-slate-100 dark:border-slate-800 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
          <span className="text-xs font-bold uppercase tracking-widest">Loading Flag Queue…</span>
        </div>
      ) : flags.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 border border-slate-100 dark:border-slate-800 text-center space-y-2">
          <CheckCircle className="w-9 h-9 text-emerald-500 mx-auto" />
          <div className="font-black text-slate-800 dark:text-white">
            No {statusFilter === 'all' ? '' : `${statusFilter} `}flagged AI responses
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Whenever a resident clicks &ldquo;Flag inaccurate&rdquo; inside the AI Board Prep Tutor, the question context, prompt, and AI output appear here for faculty review.
          </p>
        </div>
      ) : (
        <CollapsibleAdminBox
          storageKey="ai_tutor_flags_queue"
          title={`Flagged AI Responses (${flags.length})`}
          subtitle="Review resident-flagged AI Board Prep Tutor outputs"
          bodyClassName="p-4 sm:p-5 space-y-4"
        >
          {flags.map((flag) => {
            const iteId = formatIteId({
              id: flag.question_id,
              year: flag.question_year || undefined,
              resource_link: flag.question_resource_link || undefined,
            });
            const actionLabel =
              AI_TUTOR_ACTION_LABELS[flag.action_type as AiTutorAction] || flag.action_type;

            return (
              <div
                key={flag.id}
                className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-sm space-y-4"
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs font-black text-slate-800 dark:text-slate-200">
                        {iteId}
                      </span>
                      {flag.question_category && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-bold">
                          {flag.question_category}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                          flag.tier === 'tier2'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {flag.tier === 'tier2' ? (
                          <>
                            <Globe className="w-3 h-3" /> Tier 2 Guideline Check
                          </>
                        ) : (
                          <>
                            <Shield className="w-3 h-3" /> Tier 1 ABFM Grounded
                          </>
                        )}
                      </span>
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        {actionLabel}
                      </span>
                    </div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Reported by <strong className="text-slate-700 dark:text-slate-200">{flag.reporter_name}</strong>
                      {flag.reporter_pgy ? ` (${flag.reporter_pgy})` : ''} ·{' '}
                      {new Date(flag.created_at).toLocaleString()}
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${
                      STATUS_BADGE_STYLES[flag.status]
                    }`}
                  >
                    {flag.status}
                  </span>
                </div>

                {/* Resident Note */}
                {flag.resident_note && (
                  <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200">
                    <span className="font-black uppercase tracking-wider text-[10px] block mb-0.5 flex items-center gap-1">
                      <Flag className="w-3 h-3" /> Resident Note
                    </span>
                    {flag.resident_note}
                  </div>
                )}

                {/* Prompt & AI Output */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Prompt / Stem Context
                    </div>
                    {flag.user_prompt && (
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        &ldquo;{flag.user_prompt}&rdquo;
                      </div>
                    )}
                    {flag.question_text && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-4">
                        {flag.question_text.replace(/<[^>]+>/g, ' ')}
                      </p>
                    )}
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Flagged AI Response
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                      {flag.ai_response}
                    </div>
                    {flag.citations && flag.citations.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 flex flex-wrap gap-1.5">
                        {flag.citations.map((c, i) => (
                          <a
                            key={i}
                            href={c.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            {c.domain}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Faculty Triage Controls */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="sm:w-44">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                      Review Status
                    </label>
                    <select
                      value={draftStatuses[flag.id] || flag.status}
                      onChange={(e) =>
                        setDraftStatuses((prev) => ({
                          ...prev,
                          [flag.id]: e.target.value as AiTutorFlagStatus,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="open">Open</option>
                      <option value="reviewed">Reviewed</option>
                      <option value="resolved">Resolved</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </div>

                  <div className="flex-1">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                      Faculty Audit Notes
                    </label>
                    <input
                      type="text"
                      value={draftNotes[flag.id] ?? flag.admin_notes ?? ''}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({
                          ...prev,
                          [flag.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional note on disposition or prompt adjustment…"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingId === flag.id}
                    onClick={() => handleSaveReview(flag.id)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {savingId === flag.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : savedNoticeId === flag.id ? (
                      <CheckCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{savedNoticeId === flag.id ? 'Saved' : 'Save Review'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </CollapsibleAdminBox>
      )}
    </div>
  );
}
