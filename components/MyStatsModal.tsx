'use client';

import React, { useState, useEffect, useMemo } from 'react';
import DOMPurify from 'dompurify';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { withTimeout, formatDisplayName, formatTopicDisplay } from '@/lib/utils';
import { fetchAllPages, fetchInBatches } from '@/lib/supabasePagination';
import { Trophy, X, Loader2, Target, ExternalLink, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Save, Check, Layers, Lock, Sparkles } from './AppIcons';
import { ACHIEVEMENT_GROUPS, categorizeBadge } from './AchievementsModal';
import { LeaderboardEntry, Profile, Result, UserBadge, Question, QotdPeerComparisonResponse, Block, BlockSchedule } from '@/lib/types';
import { computeResidentReadiness, ResidentReadiness, ReadinessStatus } from '@/lib/residentRisk';
import {
  computeWeightedAccuracy,
  computeTopicBreakdown,
  isGradedQuizResult,
  computeAttemptMetrics,
  computeCurriculumAttemptAccuracy,
  AttemptAccuracySummary,
  AttemptRecordInput,
} from '@/lib/quizMetrics';
import { ShieldCheck, AlertTriangle, AlertCircle, Clock, Info, ArrowRight, BookOpen, CheckCircle } from 'lucide-react';
import QuizReview from './QuizReview';
import FlashcardsModal from './FlashcardsModal';
import { exportIncorrectToAnki, exportQuestionsToAnki, downloadCsv } from '@/lib/anki';
import { getAvailableAcademicYears, formatAcademicYear } from '@/lib/academicYear';
import RiskLegend from './RiskLegend';
import WeakCategorySpotlight from './WeakCategorySpotlight';
import { formatIteId } from '@/lib/iteQuestionMap';
import { getSharedDriveUrl } from '@/lib/studyResources';
import QuestionStemDisplay from './QuestionStemDisplay';
import BoardReadinessTool from './BoardReadinessTool';
import AiTutorModal from './AiTutorModal';

interface MyStatsModalProps {
  onClose: () => void;
  profile: Profile | null;
  userEmail: string;
  userId: string;
  avgPct: number | null;
  blocksCompleted: number;
  totalPoints: number;
  myResults: Result[];
  leaderboard: LeaderboardEntry[];
  userBadges: UserBadge[];
  userStreak?: any;
  initialTab?: 'stats' | 'readiness' | 'apTracker' | 'achievements' | 'weakAreas' | 'pastQuizzes';
  selectedYear: number;
  onYearChange: (year: number) => void;
  attendanceList?: any[];
  blocks?: Block[];
  blockSchedule?: BlockSchedule[];
  onStartQuiz?: (options: any) => void;
  onOpenBuilder?: () => void;
}

export default function MyStatsModal({
  onClose,
  profile,
  userEmail,
  userId,
  avgPct,
  blocksCompleted,
  totalPoints,
  myResults,
  leaderboard,
  userBadges,
  userStreak,
  initialTab,
  selectedYear,
  onYearChange,
  attendanceList = [],
  blocks = [],
  blockSchedule = [],
  onStartQuiz,
  onOpenBuilder,
}: MyStatsModalProps) {
  const [showReadinessModal, setShowReadinessModal] = useState(false);
  const [isHoveringStatus, setIsHoveringStatus] = useState(false);
  const [activeTab, setActiveTab] = useState<'stats' | 'readiness' | 'apTracker' | 'achievements' | 'weakAreas' | 'pastQuizzes'>(initialTab || 'stats');
  const [achievementFilter, setAchievementFilter] = useState<'all' | 'earned' | 'locked'>('all');
  const [isSnapshotCollapsed, setIsSnapshotCollapsed] = useState(true);
  const [aiTutorQuestion, setAiTutorQuestion] = useState<Question | null>(null);

  const { data: badgesCatalog = [], isLoading: loadingBadgesCatalog } = useQuery({
    queryKey: ['badges-catalog'],
    enabled: activeTab === 'achievements',
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('badges')
        .select('id, name, description, icon, type');
      if (error) throw error;
      return (data || []) as Array<{ id?: string; name: string; description: string | null; icon: string | null; type: string | null }>;
    },
  });

  // Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (aiTutorQuestion) {
          return;
        }
        if (showReadinessModal) {
          setShowReadinessModal(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showReadinessModal, aiTutorQuestion]);

  const toggleSnapshotCollapsed = () => {
    setIsSnapshotCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fmc_snapshot_collapsed', String(next));
      } catch {}
      return next;
    });
  };
  const [selectedQuiz, setSelectedQuiz] = useState<Result | null>(null);
  const [reviewItems, setReviewItems] = useState<{ question: Question; selected: number }[] | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [showAllReview, setShowAllReview] = useState(false);
  const [qotdStats, setQotdStats] = useState<{ correct: number; incorrect: number } | null>(null);
  const [qotdComparison, setQotdComparison] = useState<QotdPeerComparisonResponse | null>(null);
  const [rawAttempts, setRawAttempts] = useState<AttemptRecordInput[]>([]);
  const [metricScope, setMetricScope] = useState<'global' | 'curriculum'>('global');
  const [metricAttempt, setMetricAttempt] = useState<'first' | 'best'>('first');

  // Weak Areas State
  const [loadingWeakAreas, setLoadingWeakAreas] = useState(false);
  const [missedQuestions, setMissedQuestions] = useState<Question[]>([]);
  const [flaggedQuestions, setFlaggedQuestions] = useState<Question[]>([]);
  const [weakAreasSubTab, setWeakAreasSubTab] = useState<'missed' | 'flagged'>('missed');
  const [latestStatus, setLatestStatus] = useState<Map<string, boolean>>(new Map());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [exportingAnki, setExportingAnki] = useState(false);
  const [showFlashcards, setShowFlashcards] = useState(false);
  const [flashcardsDeckQuestions, setFlashcardsDeckQuestions] = useState<Question[]>([]);
  const [flashcardsCategory, setFlashcardsCategory] = useState<string | undefined>(undefined);


  // Filter missed questions by the selected topic
  const activeWeakQuestions = weakAreasSubTab === 'missed' ? missedQuestions : flaggedQuestions;
  const displayedMissedQuestions = selectedTopic 
    ? activeWeakQuestions.filter(q => q.category === selectedTopic)
    : activeWeakQuestions;

  // Reset index when changing filter
  useEffect(() => {
    setCurrentIndex(0);
  }, [selectedTopic]);

  // Past Quizzes: the resident's completed blocks/customs (newest first). Excludes
  // QOTD, the demo, and attendance/manual credit records. New quizzes carry a `review_data` snapshot for full review.
  
  // Fetch all non-QOTD question_attempts once for Global First-Pass & Best-Attempt metrics
  useEffect(() => {
    let cancelled = false;
    if (!userId) return;
    fetchAllPages((from, to) =>
      supabase
        .from('question_attempts')
        .select('question_id, is_correct, created_at, is_qotd')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
    )
      .then((rows) => {
        if (!cancelled && Array.isArray(rows)) setRawAttempts(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const attemptMetrics: AttemptAccuracySummary = useMemo(
    () => computeAttemptMetrics(rawAttempts),
    [rawAttempts]
  );

  const assignedCurriculumResults = useMemo(
    () =>
      (myResults || []).filter(
        (r) =>
          !r.topic?.includes('[Attendance]') &&
          !r.topic?.includes('[Manual]') &&
          !r.topic?.toLowerCase().includes('demo') &&
          ((r.academic_points || 0) > 0 || r.timing_status != null)
      ),
    [myResults]
  );

  const curriculumFirstStats = useMemo(
    () => computeCurriculumAttemptAccuracy(assignedCurriculumResults, 'first'),
    [assignedCurriculumResults]
  );
  const curriculumBestStats = useMemo(
    () => computeCurriculumAttemptAccuracy(assignedCurriculumResults, 'best'),
    [assignedCurriculumResults]
  );

  const readiness: ResidentReadiness = useMemo(() => {
    return computeResidentReadiness({
      results: myResults || [],
      blocks: blocks || [],
      blockSchedule: blockSchedule || [],
      academicYear: selectedYear,
      globalFirstPass:
        attemptMetrics.firstPassTotal > 0
          ? {
              accuracy: attemptMetrics.firstPassAccuracy,
              totalQuestions: attemptMetrics.firstPassTotal,
            }
          : null,
    });
  }, [myResults, blocks, blockSchedule, selectedYear, attemptMetrics]);

  const statusConfig = {
    'Board Ready': {
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      border: 'border-emerald-200 dark:border-emerald-800',
      text: 'text-emerald-700 dark:text-emerald-300',
      badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700',
      gradient: 'from-emerald-500/15 via-teal-500/10 to-emerald-500/5',
      icon: ShieldCheck,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      tagline: 'On Track for Board Passing',
      summary: `Your curriculum average of ${readiness.curriculumAvg > 0 ? readiness.curriculumAvg.toFixed(1) : '0'}% exceeds the 65% benchmark with 0 overdue blocks. Excellent job!`,
    },
    'Needs Attention': {
      bg: 'bg-amber-50 dark:bg-amber-950/40',
      border: 'border-amber-200 dark:border-amber-800',
      text: 'text-amber-800 dark:text-amber-300',
      badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 border-amber-300 dark:border-amber-700',
      gradient: 'from-amber-500/15 via-yellow-500/10 to-amber-500/5',
      icon: AlertTriangle,
      iconColor: 'text-amber-600 dark:text-amber-400',
      tagline: 'Action Recommended',
      summary: readiness.reasons.length > 0 
        ? `Triggers: ${readiness.reasons.join(' · ')}. Catch up on pending blocks and review weak topics to reach Board Ready status.`
        : 'Curriculum score is below the 65% target or an overdue block was detected. Reinforcement recommended.',
    },
    'At Risk': {
      bg: 'bg-red-50 dark:bg-red-950/40',
      border: 'border-red-200 dark:border-red-800',
      text: 'text-red-700 dark:text-red-300',
      badge: 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200 border-red-300 dark:border-red-700',
      gradient: 'from-red-500/15 via-rose-500/10 to-red-500/5',
      icon: AlertCircle,
      iconColor: 'text-red-600 dark:text-red-400',
      tagline: 'High Academic / Compliance Risk',
      summary: readiness.reasons.length > 0
        ? `Triggers: ${readiness.reasons.join(' · ')}. Please schedule a check-in with your faculty advisor to discuss study strategies.`
        : 'Multiple performance flags detected. Prioritize completing required blocks and remediation.',
    },
    'Evaluating': {
      bg: 'bg-slate-50 dark:bg-slate-900',
      border: 'border-slate-200 dark:border-slate-800',
      text: 'text-slate-700 dark:text-slate-300',
      badge: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700',
      gradient: 'from-slate-500/10 via-slate-400/5 to-slate-500/5',
      icon: Clock,
      iconColor: 'text-slate-500 dark:text-slate-400',
      tagline: 'Gathering Initial Block Data',
      summary: 'Complete at least 3 curriculum blocks to establish your baseline and generate your official Board Readiness status.',
    },
  }[readiness.status];

  const pastQuizzes = [...(myResults || [])]
    .filter(r => r.topic && !/question of the day|^demo|\[attendance\]|\[manual\]/i.test(r.topic))
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  const [pastQuizSort, setPastQuizSort] = useState<'newest' | 'oldest' | 'scoreHigh' | 'scoreLow' | 'title'>('newest');

  const sortedPastQuizzes = useMemo(() => {
    return [...pastQuizzes].sort((a, b) => {
      if (pastQuizSort === 'oldest') {
        return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
      }
      if (pastQuizSort === 'scoreLow') {
        return (Number(a.percentage) || 0) - (Number(b.percentage) || 0);
      }
      if (pastQuizSort === 'scoreHigh') {
        return (Number(b.percentage) || 0) - (Number(a.percentage) || 0);
      }
      if (pastQuizSort === 'title') {
        return (a.topic || '').localeCompare(b.topic || '');
      }
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }, [pastQuizzes, pastQuizSort]);

  const openReview = async (r: Result) => {
    setSelectedQuiz(r);
    setReviewItems(null);
    const rd = Array.isArray(r.review_data) ? (r.review_data as { q: string; a: number }[]) : null;
    if (!rd || rd.length === 0) return; // taken before review snapshots were saved
    setLoadingReview(true);
    try {
      const ids = rd.map(x => x.q).filter(Boolean);
      const { data } = await withTimeout(supabase.from('questions').select('*').in('id', ids), 10000) as { data: Question[] | null };
      const byId = new Map((data || []).map(q => [q.id, q]));
      setReviewItems(rd.map(x => ({ question: byId.get(x.q)!, selected: x.a })));
    } catch {
      setReviewItems([]);
    } finally {
      setLoadingReview(false);
    }
  };

  // Filter out demo quizzes from all stats
  const profileResults = useMemo(
    () => (myResults || []).filter(r => !r.topic?.toLowerCase().includes('demo')),
    [myResults]
  );

  const totalQs = useMemo(
    () => profileResults.reduce((a, r) => a + (r.total || 0), 0),
    [profileResults]
  );
  const activeLeaderboard = useMemo(
    () => leaderboard.filter(l => !l.isGraduated),
    [leaderboard]
  );
  const myRankIdx = activeLeaderboard.findIndex(l => Boolean(l.email && userEmail && l.email.toLowerCase() === userEmail.toLowerCase()));
  const myRank = myRankIdx >= 0 ? myRankIdx + 1 : null;

  // Class leader: #1 within same PGY class
  const classmates = profile?.pgy ? activeLeaderboard.filter(l => l.pgy === profile.pgy) : [];
  const classLeader = classmates.length > 0 ? classmates[0] : null;
  const isClassLeader = Boolean(classLeader?.email && userEmail && classLeader.email.toLowerCase() === userEmail.toLowerCase());

  // Topic / subject breakdown (question-weighted accuracy per topic)
  const topicAverages = useMemo(
    () => computeTopicBreakdown(profileResults),
    [profileResults]
  );

  // Graded quizzes for true question-weighted quiz average (exclude attendance, manual, zero questions)
  const gradedQuizzes = useMemo(
    () => profileResults.filter(r => isGradedQuizResult(r)),
    [profileResults]
  );
  const weightedQuizStats = useMemo(
    () => computeWeightedAccuracy(gradedQuizzes),
    [gradedQuizzes]
  );
  const accurateAvgScore = weightedQuizStats.accuracy !== null
    ? weightedQuizStats.accuracy
    : (avgPct ?? null);

  // Best result per quiz block for Q-Points
  const computedQuestionPts = useMemo(() => {
    const topicBestPts = new Map<string, number>();
    profileResults.forEach(r => {
      if (r.topic && !/\[attendance\]|\[manual\]/i.test(r.topic)) {
        const pts = r.academic_points || 0;
        const cur = topicBestPts.get(r.topic) || 0;
        if (pts > cur) {
          topicBestPts.set(r.topic, pts);
        }
      }
    });
    return Array.from(topicBestPts.values()).reduce((a, b) => a + b, 0);
  }, [profileResults]);

  // Handler to open review from a topic name
  const handleBlockReview = (topic: string) => {
    const target = pastQuizzes.find(p => p.topic?.toLowerCase().trim() === topic.toLowerCase().trim())
      || pastQuizzes.find(p => p.topic?.toLowerCase().includes(topic.toLowerCase()));
    if (target) {
      openReview(target);
      setActiveTab('pastQuizzes');
    } else {
      setActiveTab('pastQuizzes');
    }
  };

  const formatConferenceInfo = (topic?: string | null) => {
    if (!topic) return { block: 'Conference', title: 'Noon Conference' };
    let cleaned = topic.replace(/^\[attendance\]\s*/i, '').replace(/^\[manual\]\s*/i, '').trim();
    cleaned = cleaned.replace(/^\[ay\s*\d+\]\s*/i, '').trim();
    
    // Match "Block: <BlockName> - <LectureTitle>"
    const blockMatch = cleaned.match(/block:\s*([^-]+)\s*-\s*(.+)/i);
    if (blockMatch) {
      return {
        block: blockMatch[1].trim(),
        title: blockMatch[2].trim(),
      };
    }
    const blockOnlyMatch = cleaned.match(/block:\s*(.+)/i);
    if (blockOnlyMatch) {
      return {
        block: blockOnlyMatch[1].trim(),
        title: blockOnlyMatch[1].trim() + ' Conference',
      };
    }
    return {
      block: 'Conference',
      title: cleaned,
    };
  };

  const displayAttendance = React.useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      block: string;
      dateStr: string;
      points: number;
      isManual: boolean;
    }> = [];
    const seenIds = new Set<string>();

    if (attendanceList && attendanceList.length > 0) {
      attendanceList.forEach((att: any, idx: number) => {
        const id = att.id || `att-${idx}`;
        if (seenIds.has(id)) return;
        seenIds.add(id);

        const { block, title } = formatConferenceInfo(att.topic);
        const rawDate = att.date || att.created_at;
        const d = rawDate ? new Date(rawDate.includes('T') ? rawDate : `${rawDate}T12:00:00`) : null;
        const dateFormatted = d && !isNaN(d.getTime())
          ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
          : (rawDate || '—');

        list.push({
          id,
          title,
          block,
          dateStr: dateFormatted,
          points: att.points || 1,
          isManual: false
        });
      });
    }

    // Also include advisor meetings or manual entries from myResults
    (myResults || []).forEach((r, idx) => {
      if (!r.topic) return;
      const isAtt = /\[attendance\]/i.test(r.topic);
      const isMan = /\[manual\]/i.test(r.topic);
      if (!isAtt && !isMan) return;

      const id = r.id || `res-${idx}`;
      if (seenIds.has(id)) return;

      const isMeeting = /advisor meeting/i.test(r.topic);
      if (!attendanceList || attendanceList.length === 0 || isMeeting || isMan) {
        seenIds.add(id);
        const { block, title } = formatConferenceInfo(r.topic);
        const rawDate = r.attendance_date || r.created_at;
        const d = rawDate ? new Date(rawDate.includes('T') ? rawDate : `${rawDate}T12:00:00`) : null;
        const dateFormatted = d && !isNaN(d.getTime())
          ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
          : (rawDate || '—');

        list.push({
          id,
          title: isMeeting ? 'Advisor Meeting' : title,
          block: isMeeting ? (block || 'Meeting') : block,
          dateStr: dateFormatted,
          points: r.academic_points || 1,
          isManual: isMan || isMeeting
        });
      }
    });

    return list;
  }, [attendanceList, myResults]);

  // Points tracking: aligns with the Dashboard totalPoints so stats modal and dashboard always agree
  const displayTotalPoints = totalPoints != null ? totalPoints : (computedQuestionPts + displayAttendance.reduce((sum, item) => sum + (item.points || 1), 0));
  const computedAttendancePts = Math.max(0, displayTotalPoints - computedQuestionPts);

  const getNextBadgeInfo = () => {
    const clubs = [100, 140, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    for (const c of clubs) {
      if (totalQs < c) {
        return { name: `${c} Club`, remaining: c - totalQs };
      }
    }
    return null;
  };
  const nextBadge = getNextBadgeInfo();

  useEffect(() => {
    async function loadQotdStats() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) return;

        const res = await fetch(`/api/resident/qotd-comparison?_t=${Date.now()}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        });
        if (res.ok) {
          const compData: QotdPeerComparisonResponse = await res.json();
          setQotdComparison(compData);
          if (compData.personalStats) {
            setQotdStats({
              correct: compData.personalStats.correctCount,
              incorrect: compData.personalStats.totalAttempts - compData.personalStats.correctCount
            });
          }
        }
      } catch (err) {
        console.error('Failed to load QOTD stats:', err);
      }
    }
    loadQotdStats();
  }, [userId]);

  useEffect(() => {
    async function loadMissedQuestions() {
      if (activeTab !== 'weakAreas' || missedQuestions.length > 0) return;
      
      setLoadingWeakAreas(true);
      try {
        // Fetch all attempts for the user with deterministic pagination
        const attempts = await withTimeout(
          fetchAllPages((from, to) =>
            supabase
              .from('question_attempts')
              .select('question_id, is_correct, created_at')
              .eq('user_id', userId)
              .order('created_at', { ascending: false })
              .order('id', { ascending: true })
              .range(from, to)
          ),
          15000
        );

        if (!attempts || attempts.length === 0) {
          setMissedQuestions([]);
          return;
        }

        // Dedupe by question_id (keep latest attempt)
        const latestAttempts = new Map<string, boolean>();
        const everMissed = new Set<string>();

        attempts.forEach((a: any) => {
          if (!latestAttempts.has(a.question_id)) {
            latestAttempts.set(a.question_id, a.is_correct);
          }
          if (!a.is_correct) everMissed.add(a.question_id);
        });

        const incorrectIds = Array.from(everMissed);

        if (incorrectIds.length === 0) {
          setMissedQuestions([]);
          return;
        }

        setLatestStatus(latestAttempts);

        // Fetch question details in safe batches to avoid URI length / 1,000-row limits
        const qData = await fetchInBatches<Question>(incorrectIds, (batch) =>
          supabase
            .from('questions')
            .select('*')
            .in('id', batch)
        );
        setMissedQuestions(qData || []);
      } catch (err) {
        console.error('Failed to load missed questions:', err);
      } finally {
        setLoadingWeakAreas(false);
      }
    }
    loadMissedQuestions();
  }, [activeTab, userId, missedQuestions.length]);

  const handleNext = () => {
    if (currentIndex < displayedMissedQuestions.length - 1) setCurrentIndex(currentIndex + 1);
  };

  const handleExportAnki = async (categoryFilter?: string) => {
    try {
      setExportingAnki(true);
      const targetCategory = typeof categoryFilter === 'string' ? categoryFilter : selectedTopic;

      let csv = '';
      const candidateQuestions = targetCategory
        ? missedQuestions.filter(q => q.category === targetCategory)
        : missedQuestions;

      if (candidateQuestions.length > 0) {
        csv = exportQuestionsToAnki(candidateQuestions);
      } else {
        csv = await exportIncorrectToAnki(userId, targetCategory || undefined);
      }

      if (csv) {
        const cleanName = targetCategory
          ? `fmc_anki_${targetCategory.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`
          : 'fmc_board_prep_missed_questions_anki.csv';
        downloadCsv(cleanName, csv);
      } else {
        alert(targetCategory ? `No incorrect questions found in "${targetCategory}" to export.` : 'No incorrect questions to export.');
      }
    } catch (err) {
      console.error('Failed to export Anki flashcards:', err);
      alert('Failed to export Anki flashcards. Please try again.');
    } finally {
      setExportingAnki(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-1.5 sm:p-4 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl max-w-4xl w-full max-h-[95vh] sm:max-h-[90vh] overflow-hidden flex flex-col transition-all"
      >
        <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-yellow-50 dark:bg-yellow-950/40 rounded-xl flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-500 dark:text-yellow-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-black text-slate-800 dark:text-white truncate">{formatDisplayName(profile?.full_name) !== 'Unknown' ? formatDisplayName(profile?.full_name) : 'My Performance'}</h2>
                <div className="relative inline-block">
                  <button
                    onClick={() => setShowReadinessModal(true)}
                    onMouseEnter={() => setIsHoveringStatus(true)}
                    onMouseLeave={() => setIsHoveringStatus(false)}
                    className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer hover:scale-105 shadow-sm ${statusConfig.badge}`}
                    title="Click for Board Readiness & Risk breakdown"
                  >
                    <statusConfig.icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span>{readiness.status}</span>
                    <Info className="w-3 h-3 opacity-60 ml-0.5" />
                  </button>
                  {isHoveringStatus && (
                    <div className="hidden sm:block absolute left-0 top-full mt-2 w-72 p-3 bg-slate-900 text-white text-xs rounded-xl shadow-xl z-50 border border-slate-700 animate-fade-in pointer-events-none">
                      <p className="font-black text-xs flex items-center gap-1.5 mb-1">
                        <statusConfig.icon className={`w-3.5 h-3.5 ${statusConfig.iconColor}`} />
                        Status: {readiness.status}
                      </p>
                      <p className="text-[11px] text-slate-300 leading-snug">
                        {statusConfig.summary}
                      </p>
                      <p className="text-[10px] text-blue-300 font-bold mt-2">
                        Click for full status guide & criteria →
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-[11px] sm:text-xs font-bold text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                {profile?.pgy || 'No Designation Set'}{profile?.advisor ? ` · Advisor: ${profile.advisor}` : ''}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 sm:p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl shrink-0 transition-colors">
            <X className="w-5 h-5 text-slate-400 dark:text-slate-500" />
          </button>
        </div>

        <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 overflow-x-auto no-scrollbar shrink-0 min-h-[40px] sm:min-h-[46px]">
          <button
            onClick={() => setActiveTab('stats')}
            className={`shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === 'stats' 
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/20' 
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            Stats &amp; Prep
          </button>
          <button
            onClick={() => setActiveTab('readiness')}
            className={`shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === 'readiness'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            <span>Board Readiness</span>
            <span className="shrink-0 text-[9px] font-black uppercase tracking-wider bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60 px-1.5 py-0.5 rounded-full">
              Beta
            </span>
          </button>
          <button
            onClick={() => setActiveTab('apTracker')}
            className={`shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === 'apTracker' 
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/20' 
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            AP Tracker
          </button>
          <button
            onClick={() => setActiveTab('achievements')}
            className={`shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === 'achievements' 
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/20' 
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            Achievements
          </button>
          <button
            onClick={() => setActiveTab('weakAreas')}
            className={`shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === 'weakAreas' 
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/20' 
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            Weak Areas
          </button>
          <button
            onClick={() => { setActiveTab('pastQuizzes'); setSelectedQuiz(null); setReviewItems(null); }}
            className={`shrink-0 px-3.5 sm:px-4 py-2.5 sm:py-3 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
              activeTab === 'pastQuizzes'
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            Past Quizzes
          </button>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 p-3 sm:p-5 md:p-6 space-y-4 sm:space-y-5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {activeTab === 'stats' && (
            <div className="space-y-3.5 sm:space-y-5 animate-fade-in">
              {/* Leaned-up Board Prep Snapshot Card */}
              <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-700 rounded-2xl p-3.5 sm:p-5 text-white shadow-lg space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 bg-white/20 rounded-lg flex items-center justify-center shrink-0">
                      <Target className="w-3.5 h-3.5 text-white" />
                    </div>
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-100">Board Prep Snapshot</h3>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <select
                      value={selectedYear}
                      onChange={(e) => onYearChange(parseInt(e.target.value, 10))}
                      className="px-2 py-1 bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg font-bold text-white text-[11px] sm:text-xs shadow-sm outline-none focus:ring-2 focus:ring-white/50 backdrop-blur-sm cursor-pointer transition-colors"
                    >
                      <option value={0} className="text-slate-800">All Time (YoY Trend)</option>
                      {getAvailableAcademicYears().map(year => (
                        <option key={year} value={year} className="text-slate-800">{formatAcademicYear(year)}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={toggleSnapshotCollapsed}
                      className="px-2 sm:px-2.5 py-1 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1 border border-white/20 cursor-pointer shadow-sm"
                      title={isSnapshotCollapsed ? "Expand snapshot breakdown" : "Collapse snapshot breakdown"}
                    >
                      <span>{isSnapshotCollapsed ? 'Expand' : 'Collapse'}</span>
                      {isSnapshotCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {isSnapshotCollapsed ? (
                  /* Collapsed View: Average score & AP tracker only per user instruction */
                  <div className="space-y-2.5 sm:space-y-3 pt-1 animate-fade-in">
                    <div className="flex items-center justify-between gap-3 bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10">
                      <div>
                        <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest block">Average Quiz Score</span>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-xl sm:text-2xl font-black">
                            {accurateAvgScore !== null ? `${accurateAvgScore.toFixed(1)}%` : '—'}
                          </span>
                          {weightedQuizStats.totalQuestions > 0 && (
                            <span className="text-[10px] font-bold text-indigo-200/90">
                              ({weightedQuizStats.totalCorrect}/{weightedQuizStats.totalQuestions} Qs)
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-indigo-100 font-medium">
                        <div>{totalQs} Questions Done</div>
                        <div className="opacity-80">{blocksCompleted} blocks complete</div>
                      </div>
                    </div>

                    {/* Academic Points Tracker */}
                    {(() => {
                      const goal = selectedYear === 0 ? 300 : 100;
                      const attendancePct = Math.min((computedAttendancePts / goal) * 100, 100);
                      const questionPct = Math.min((computedQuestionPts / goal) * 100, 100 - attendancePct);

                      return (
                        <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 space-y-2">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-bold text-[10px] text-indigo-200 uppercase tracking-widest">Academic Points Tracker</span>
                            <span className="font-black text-white">{displayTotalPoints} / {goal} <span className="font-medium text-indigo-200 text-[10px]">({selectedYear === 0 ? 'Graduation' : 'Yearly'} Goal)</span></span>
                          </div>
                          <div className="h-2 bg-indigo-950/60 rounded-full overflow-hidden flex">
                            <div 
                              className="h-full bg-blue-400 transition-all" 
                              style={{ width: `${questionPct}%` }} 
                              title={`${computedQuestionPts} points from Questions`}
                            />
                            <div 
                              className="h-full bg-purple-400 transition-all" 
                              style={{ width: `${attendancePct}%` }} 
                              title={`${computedAttendancePts} points from Attendance`}
                            />
                          </div>
                          <div className="flex justify-between items-center text-[10px] font-bold">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-400/20 text-blue-200 border border-blue-400/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                              {computedQuestionPts} Q-Points
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-purple-400/20 text-purple-200 border border-purple-400/30">
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                              {computedAttendancePts} Attendance Points
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Expand Breakdown Strip */}
                    <button
                      type="button"
                      onClick={toggleSnapshotCollapsed}
                      className="w-full pt-2 mt-0.5 border-t border-white/10 text-xs font-bold text-indigo-200 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>Show Full Breakdown &amp; KPIs</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                {/* Compact Grid KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 flex flex-col justify-between">
                    <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest">Avg Quiz Score</span>
                    <div className="text-xl sm:text-2xl font-black mt-0.5 sm:mt-1">{accurateAvgScore !== null ? `${accurateAvgScore.toFixed(1)}%` : '—'}</div>
                    <span className="text-[9px] text-indigo-200/80 font-medium mt-0.5">
                      {weightedQuizStats.totalQuestions > 0
                        ? `${weightedQuizStats.totalCorrect}/${weightedQuizStats.totalQuestions} Qs · ${gradedQuizzes.length} quiz${gradedQuizzes.length === 1 ? '' : 'zes'}`
                        : `${gradedQuizzes.length} quiz${gradedQuizzes.length === 1 ? '' : 'zes'} taken`}
                    </span>
                  </div>

                  <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 flex flex-col justify-between">
                    <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest">Questions Done</span>
                    <div className="text-xl sm:text-2xl font-black mt-0.5 sm:mt-1">{totalQs}</div>
                    <span className="text-[9px] text-indigo-200/80 font-medium mt-0.5">{blocksCompleted} blocks complete</span>
                  </div>

                  <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 flex flex-col justify-between col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest">Academic Points</span>
                    <div className="text-xl sm:text-2xl font-black mt-0.5 sm:mt-1">{displayTotalPoints}</div>
                    <span className="text-[9px] text-indigo-200/80 font-medium mt-0.5">{computedQuestionPts} Q · {computedAttendancePts} Att</span>
                  </div>

                  <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 flex flex-col justify-between">
                    <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest">Top Topic</span>
                    <div className="text-xs sm:text-sm font-bold truncate mt-0.5 sm:mt-1">{topicAverages.length > 0 ? formatTopicDisplay(topicAverages[0].topic) : '—'}</div>
                    <span className="text-[9px] text-indigo-200/80 font-medium mt-0.5">{topicAverages.length > 0 ? `${topicAverages[0].avg.toFixed(0)}% accuracy` : 'No quizzes'}</span>
                  </div>

                  <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 flex flex-col justify-between">
                    <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest">Next Milestone</span>
                    <div className="text-xs sm:text-sm font-bold truncate mt-0.5 sm:mt-1">{nextBadge ? nextBadge.name : 'All Maxed!'}</div>
                    <span className="text-[9px] text-indigo-200/80 font-medium mt-0.5">{nextBadge ? `${nextBadge.remaining} Qs away` : 'Top tier achieved'}</span>
                  </div>

                  <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 flex flex-col justify-between">
                    <span className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest">Leaderboard</span>
                    <div className="text-xs sm:text-sm font-bold truncate mt-0.5 sm:mt-1">{myRank ? `#${myRank} in Program` : 'Unranked'}</div>
                    <span className="text-[9px] text-indigo-200/80 font-medium mt-0.5">{isClassLeader ? '⭐ PGY Class Leader' : `${classmates.length} in class`}</span>
                  </div>
                </div>

                {/* Academic Points Tracker */}
                {(() => {
                  const goal = selectedYear === 0 ? 300 : 100;
                  const attendancePct = Math.min((computedAttendancePts / goal) * 100, 100);
                  const questionPct = Math.min((computedQuestionPts / goal) * 100, 100 - attendancePct);

                  return (
                    <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-[10px] text-indigo-200 uppercase tracking-widest">Academic Points Tracker</span>
                        <span className="font-black text-white">{displayTotalPoints} / {goal} <span className="font-medium text-indigo-200 text-[10px]">({selectedYear === 0 ? 'Graduation' : 'Yearly'} Goal)</span></span>
                      </div>
                      <div className="h-2 bg-indigo-950/60 rounded-full overflow-hidden flex">
                        <div 
                          className="h-full bg-blue-400 transition-all" 
                          style={{ width: `${questionPct}%` }} 
                          title={`${computedQuestionPts} points from Questions`}
                        />
                        <div 
                          className="h-full bg-purple-400 transition-all" 
                          style={{ width: `${attendancePct}%` }} 
                          title={`${computedAttendancePts} points from Attendance`}
                        />
                      </div>
                      <div className="flex justify-between items-center text-[10px] font-bold">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-400/20 text-blue-200 border border-blue-400/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                          {computedQuestionPts} Q-Points
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-purple-400/20 text-purple-200 border border-purple-400/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                          {computedAttendancePts} Attendance Points
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* QOTD Peer Benchmark */}
                {qotdStats && (qotdStats.correct > 0 || qotdStats.incorrect > 0) && (() => {
                  const personalTotal = qotdStats.correct + qotdStats.incorrect;
                  const personalPct = Math.round((qotdStats.correct / personalTotal) * 100);
                  const programPct = qotdComparison?.programStats?.programAccuracyPct ?? null;
                  const programN = qotdComparison?.programStats?.totalProgramParticipants ?? null;
                  const delta = programPct !== null ? personalPct - programPct : null;

                  return (
                    <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 backdrop-blur-sm border border-white/10 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[10px] text-indigo-200 uppercase tracking-widest">
                          QOTD Accuracy &amp; Benchmark
                        </span>
                        {delta !== null && (
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            delta >= 0 ? 'bg-emerald-400/20 text-emerald-300' : 'bg-amber-400/20 text-amber-300'
                          }`}>
                            {delta >= 0 ? `+${delta}%` : `${delta}%`} vs peers
                          </span>
                        )}
                      </div>

                      <div className="flex justify-between items-baseline text-xs font-bold">
                        <span className="text-white">
                          <span className="text-emerald-300">{qotdStats.correct}/{personalTotal}</span> ({personalPct}%)
                        </span>
                        {programPct !== null && (
                          <span className="text-indigo-200 text-[10px]">
                            Program Avg: <span className="text-white font-black">{programPct}%</span>
                            {programN ? ` (n=${programN})` : ''}
                          </span>
                        )}
                      </div>

                      <div className="h-1.5 bg-red-500/50 rounded-full overflow-hidden flex">
                        <div 
                          className="h-full bg-emerald-400 transition-all" 
                          style={{ width: `${personalPct}%` }} 
                        />
                      </div>
                    </div>
                  );
                })()}

                    {/* Collapse Breakdown Strip */}
                    <button
                      type="button"
                      onClick={toggleSnapshotCollapsed}
                      className="w-full pt-2.5 mt-2 border-t border-white/10 text-xs font-bold text-indigo-200 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>Collapse Snapshot</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>

              {/* Quick Navigation Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('apTracker')}
                  className="text-left p-3 sm:p-4 bg-gradient-to-br from-indigo-50/60 to-purple-50/60 dark:from-indigo-950/30 dark:to-purple-950/30 border border-indigo-100 dark:border-indigo-900/50 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-2xl transition-all group shadow-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Academic Points
                    </span>
                    <span className="text-xs font-black text-indigo-700 dark:text-indigo-300">
                      {displayTotalPoints} AP Total
                    </span>
                  </div>
                  <h4 className="font-black text-xs sm:text-sm text-slate-800 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                    <span>AP Tracker &amp; Attendance Log</span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-500 group-hover:translate-x-1 transition-transform shrink-0" />
                  </h4>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                    {computedQuestionPts} Q-Points · {computedAttendancePts} Attendance Points · 100 AP/yr (300 AP Total)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveTab('pastQuizzes'); setSelectedQuiz(null); setReviewItems(null); }}
                  className="text-left p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 rounded-2xl transition-all group shadow-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Curriculum History
                    </span>
                    <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                      {pastQuizzes.length} Quizzes Taken
                    </span>
                  </div>
                  <h4 className="font-black text-xs sm:text-sm text-slate-800 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
                    <span>Past Quizzes &amp; Block Breakdown</span>
                    <ArrowRight className="w-3.5 h-3.5 text-blue-500 group-hover:translate-x-1 transition-transform shrink-0" />
                  </h4>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                    Topic performance bar graphs, scores, and 1-click question reviews
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('readiness')}
                  className="sm:col-span-2 text-left p-3 sm:p-4 bg-gradient-to-r from-amber-50/80 via-indigo-50/60 to-emerald-50/70 dark:from-amber-950/30 dark:via-indigo-950/30 dark:to-emerald-950/30 border border-amber-200/80 dark:border-amber-800/60 hover:border-indigo-400 dark:hover:border-indigo-600 rounded-2xl transition-all group shadow-xs cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <span>ABFM ITE &amp; Certification Exam Readiness</span>
                      <span className="bg-amber-200 dark:bg-amber-800 text-amber-900 dark:text-amber-100 text-[9px] font-black px-2 py-0.5 rounded-full uppercase">
                        Experimental Beta
                      </span>
                    </span>
                    <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                      {blocksCompleted >= 3 || totalQs >= 120 ? 'Readiness Range Unlocked' : `${blocksCompleted}/3 Blocks to Unlock`}
                    </span>
                  </div>
                  <h4 className="font-black text-xs sm:text-sm text-slate-800 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                    <span>Open Board Readiness Tool (Beta) &amp; Official ITE Reference</span>
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-500 group-hover:translate-x-1 transition-transform shrink-0" />
                  </h4>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-1 leading-snug">
                    Compare your curriculum accuracy against the 60% conservative passing benchmark (±38 SEM band) and enter official ITE / Step 2 / COMLEX scores.
                  </p>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'readiness' && (() => {
            const activePct =
              metricScope === 'global'
                ? metricAttempt === 'first'
                  ? (attemptMetrics.firstPassAccuracy ?? readiness.standingAvg)
                  : (attemptMetrics.bestAccuracy ?? readiness.standingAvg)
                : metricAttempt === 'first'
                  ? (curriculumFirstStats.accuracy ?? readiness.curriculumAvg)
                  : (curriculumBestStats.accuracy ?? readiness.curriculumAvg);
            const activeQs =
              metricScope === 'global'
                ? metricAttempt === 'first'
                  ? (attemptMetrics.firstPassTotal || totalQs)
                  : (attemptMetrics.bestTotal || totalQs)
                : metricAttempt === 'first'
                  ? curriculumFirstStats.totalQuestions
                  : curriculumBestStats.totalQuestions;

            return (
              <div className="animate-fade-in space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setMetricScope('global')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                          metricScope === 'global'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Global (All Qs)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMetricScope('curriculum')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                          metricScope === 'curriculum'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Curriculum Blocks
                      </button>
                    </div>
                    <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={() => setMetricAttempt('first')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                          metricAttempt === 'first'
                            ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        First Attempt
                      </button>
                      <button
                        type="button"
                        onClick={() => setMetricAttempt('best')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                          metricAttempt === 'best'
                            ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Best Attempt
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Active: <strong className="text-slate-800 dark:text-slate-200">{activePct.toFixed(1)}%</strong> ({activeQs} Qs)
                    {metricScope === 'global' && metricAttempt === 'first' && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                        Used for Standing
                      </span>
                    )}
                  </div>
                </div>
                <BoardReadinessTool
                  residentKey={userEmail || userId}
                  residentName={formatDisplayName(profile?.full_name)}
                  pgyLevel={
                    /3/.test(profile?.pgy || '')
                      ? 3
                      : /1/.test(profile?.pgy || '')
                      ? 1
                      : 2
                  }
                  blocksCompleted={blocksCompleted}
                  totalQuestionsAnswered={activeQs}
                  curriculumAvgPct={activePct}
                />
              </div>
            );
          })()}

          {activeTab === 'apTracker' && (
            <div className="space-y-4 sm:space-y-5 animate-fade-in">
              {/* AP Progress & Breakdown Banner */}
              {(() => {
                const goal = selectedYear === 0 ? 300 : 100;
                const attendancePct = Math.min((computedAttendancePts / goal) * 100, 100);
                const questionPct = Math.min((computedQuestionPts / goal) * 100, 100 - attendancePct);
                const totalPct = Math.min(100, Math.round((displayTotalPoints / goal) * 100));

                return (
                  <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-700 rounded-2xl p-3.5 sm:p-5 text-white shadow-lg space-y-3 sm:space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
                          <Target className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <h3 className="font-black text-xs sm:text-sm uppercase tracking-wider text-white">Academic Points Tracker</h3>
                          <p className="text-[11px] text-indigo-200">
                            {selectedYear === 0 ? 'All-Time Cumulative Progress' : `Academic Year ${formatAcademicYear(selectedYear)}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl sm:text-2xl font-black">{displayTotalPoints} <span className="text-xs sm:text-sm font-semibold text-indigo-200">/ {goal} AP</span></div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">
                          {totalPct}% of {selectedYear === 0 ? 'Graduation' : 'Yearly'} Goal
                        </span>
                      </div>
                    </div>

                    {/* Dual Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="h-3 bg-indigo-950/60 rounded-full overflow-hidden flex p-0.5 border border-white/10">
                        <div 
                          className="h-full bg-blue-400 rounded-l-full transition-all" 
                          style={{ width: `${questionPct}%` }} 
                          title={`${computedQuestionPts} points from Questions`}
                        />
                        <div 
                          className="h-full bg-purple-400 rounded-r-full transition-all" 
                          style={{ width: `${attendancePct}%` }} 
                          title={`${computedAttendancePts} points from Attendance`}
                        />
                      </div>
                      <div className="flex justify-between items-center text-[10px] font-medium text-indigo-200">
                        <span>0 AP</span>
                        <span>{Math.round(goal / 2)} AP</span>
                        <span>{goal} AP</span>
                      </div>
                    </div>

                    {/* Point Category Badges */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 pt-1">
                      <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 border border-white/10 backdrop-blur-sm">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-200">
                            <span className="w-2 h-2 rounded-full bg-blue-400" />
                            Question Points (Q-Points)
                          </span>
                          <span className="text-sm sm:text-base font-black text-white">{computedQuestionPts} pts</span>
                        </div>
                        <p className="text-[10px] text-indigo-200/80 mt-1">
                          Earned by scoring on curriculum blocks and on-time submissions.
                        </p>
                      </div>

                      <div className="bg-white/10 rounded-xl p-2.5 sm:p-3 border border-white/10 backdrop-blur-sm">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-200">
                            <span className="w-2 h-2 rounded-full bg-purple-400" />
                            Attendance Points
                          </span>
                          <span className="text-sm sm:text-base font-black text-white">{computedAttendancePts} pts</span>
                        </div>
                        <p className="text-[10px] text-indigo-200/80 mt-1">
                          Earned via verified noon conferences and advisor meetings.
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* PGY Milestones */}
              <div>
                <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                  <div>
                    <h4 className="font-bold text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                      Residency Graduation Milestones (100 AP / Year · 300 AP Total)
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {selectedYear === 0
                        ? '100 AP required per year across 3 residency years (300 AP total for graduation)'
                        : `Viewing ${formatAcademicYear(selectedYear)} (${displayTotalPoints} / 100 AP annual goal). Switch to "All Time" to view 3-year cumulative progress.`}
                    </p>
                  </div>
                  {selectedYear !== 0 && (
                    <button
                      type="button"
                      onClick={() => onYearChange(0)}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 hover:underline shrink-0"
                    >
                      Switch to All Time (300 AP) →
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {[
                    { pgy: 'PGY-1', label: 'Year 1 Benchmark', target: 100, desc: '100 AP required per year (100 AP cumulative)' },
                    { pgy: 'PGY-2', label: 'Year 2 Benchmark', target: 200, desc: '100 AP required per year (200 AP cumulative)' },
                    { pgy: 'PGY-3', label: 'Graduation Benchmark', target: 300, desc: '300 AP total required for residency graduation' },
                  ].map((m) => {
                    const isMet = displayTotalPoints >= m.target;
                    const pct = Math.min(100, Math.round((displayTotalPoints / m.target) * 100));
                    return (
                      <div 
                        key={m.pgy} 
                        className={`p-3 sm:p-4 rounded-2xl border transition-all ${
                          isMet 
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60' 
                            : 'bg-white dark:bg-slate-850 border-slate-100 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-black text-xs text-slate-800 dark:text-slate-200">{m.pgy} · {m.label}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                            isMet 
                              ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200' 
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}>
                            {isMet ? 'Achieved' : `${m.target - displayTotalPoints} AP away`}
                          </span>
                        </div>
                        <div className="text-lg sm:text-xl font-black text-slate-800 dark:text-white">
                          {m.target} <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">AP Goal</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden mt-2">
                          <div 
                            className={`h-full rounded-full transition-all ${isMet ? 'bg-emerald-500' : 'bg-blue-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1.5">{m.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Attendance Log */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="font-bold text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                      Conference Attendance &amp; Meeting History
                    </h4>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Verified noon conference sessions and faculty advisor check-ins
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                    {displayAttendance.length} {displayAttendance.length === 1 ? 'Record' : 'Records'}
                  </span>
                </div>

                {displayAttendance.length > 0 ? (
                  <div className="space-y-2">
                    {displayAttendance.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-2.5 sm:p-3.5 bg-white dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-xl transition-all shadow-xs hover:border-slate-200 dark:hover:border-slate-700"
                      >
                        <div className="flex-1 min-w-0 pr-3">
                          <p className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] sm:text-xs font-semibold text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold">{item.dateStr}</span>
                            <span className="opacity-40">·</span>
                            <span>Block: {item.block}</span>
                            <span className="opacity-40">·</span>
                            <span>{item.isManual ? '✨ Manual Credit' : 'Noon Conference'}</span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="w-6 h-6 sm:w-7 sm:h-7 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-full flex items-center justify-center shrink-0" title="Attendance Verified">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 sm:py-1 rounded-lg border border-emerald-200/50 dark:border-emerald-800/40">
                            +{item.points} pt
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-6 sm:p-8 text-center">
                    <Clock className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-600 dark:text-slate-400">No attendance recorded yet</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-sm mx-auto">
                      Attend noon conferences and enter attendance codes, or log check-in meetings with your faculty advisor to earn attendance points.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'achievements' && (
            <div className="space-y-4 sm:space-y-5 animate-fade-in">
              {/* Streaks Header */}
              {userStreak && (userStreak.current_qotd_streak > 0 || userStreak.current_block_streak > 0) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  {userStreak.current_qotd_streak > 0 && (
                    <div className="p-3 sm:p-4 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 rounded-2xl border border-orange-200 dark:border-orange-900/40 flex items-center gap-3 shadow-xs">
                      <span className="text-2xl sm:text-3xl animate-pulse">🔥</span>
                      <div>
                        <div className="font-black text-lg sm:text-xl">{userStreak.current_qotd_streak} Day Streak</div>
                        <div className="text-[11px] sm:text-xs font-bold opacity-80">Question of the Day (Consecutive Weekdays)</div>
                      </div>
                    </div>
                  )}
                  {userStreak.current_block_streak > 0 && (
                    <div className="p-3 sm:p-4 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded-2xl border border-blue-200 dark:border-blue-900/40 flex items-center gap-3 shadow-xs">
                      <span className="text-2xl sm:text-3xl animate-pulse">⚡</span>
                      <div>
                        <div className="font-black text-lg sm:text-xl">{userStreak.current_block_streak} Block Streak</div>
                        <div className="text-[11px] sm:text-xs font-bold opacity-80">On-Time Block Submissions</div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center gap-3">
                  <span className="text-2xl">🔥</span>
                  <div>
                    <div className="font-bold text-sm text-slate-800 dark:text-slate-200">Start Your Daily Streak</div>
                    <div className="text-xs text-slate-400 dark:text-slate-500">Answer today's Question of the Day before noon to ignite your streak counter!</div>
                  </div>
                </div>
              )}

              {/* Next Milestone */}
              {nextBadge && (
                <div className="p-3 sm:p-4 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-950/30 dark:to-purple-950/30 border border-indigo-200 dark:border-indigo-900/40 rounded-2xl flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Next Badge Milestone</span>
                    <h4 className="font-black text-slate-800 dark:text-white text-sm mt-0.5">{nextBadge.name}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{nextBadge.remaining} more question{nextBadge.remaining === 1 ? '' : 's'} to unlock</p>
                  </div>
                  <div className="text-2xl">🎯</div>
                </div>
              )}

              {/* Full Achievements Catalog (Earned + Locked) */}
              {(() => {
                const earnedByName = new Map<string, any>();
                userBadges.forEach((b: any) => {
                  const name = b?.badges?.name || b?.name;
                  if (name) earnedByName.set(name, b);
                });

                const mergedBadges: Array<{ name: string; description: string | null; icon: string | null; type: string | null }> = [...badgesCatalog];
                userBadges.forEach((b: any) => {
                  const name = b?.badges?.name || b?.name;
                  if (name && !mergedBadges.some((m) => m.name === name)) {
                    mergedBadges.push({
                      name,
                      description: b?.badges?.description ?? b?.description ?? null,
                      icon: b?.badges?.icon ?? b?.icon ?? null,
                      type: b?.badges?.type ?? b?.type ?? null,
                    });
                  }
                });

                const earnedCount = mergedBadges.filter((m) => earnedByName.has(m.name)).length;
                const totalCount = mergedBadges.length;
                const lockedCount = Math.max(0, totalCount - earnedCount);
                const progressPct = totalCount > 0 ? Math.round((earnedCount / totalCount) * 100) : 0;

                const sortFn = (a: { name: string }, b: { name: string }) => {
                  const ea = earnedByName.has(a.name) ? 0 : 1;
                  const eb = earnedByName.has(b.name) ? 0 : 1;
                  if (ea !== eb) return ea - eb;
                  return a.name.localeCompare(b.name);
                };

                return (
                  <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="font-black text-sm sm:text-base text-slate-800 dark:text-white">
                          Achievements ({loadingBadgesCatalog ? `${userBadges.length} earned` : `${earnedCount} of ${totalCount} unlocked`})
                        </h3>
                        <p className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                          Track earned badges and see what you can unlock next
                        </p>
                      </div>
                      {!loadingBadgesCatalog && totalCount > 0 && (
                        <span className="self-start sm:self-auto px-2.5 py-1 rounded-full text-[11px] font-black bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                          {progressPct}% Complete
                        </span>
                      )}
                    </div>

                    {!loadingBadgesCatalog && totalCount > 0 && (
                      <>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-indigo-500 to-amber-500 rounded-full transition-all duration-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {[
                            { id: 'all' as const, label: `All (${totalCount})` },
                            { id: 'earned' as const, label: `Earned (${earnedCount})` },
                            { id: 'locked' as const, label: `To Unlock (${lockedCount})` },
                          ].map((pill) => (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setAchievementFilter(pill.id)}
                              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                                achievementFilter === pill.id
                                  ? 'bg-indigo-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              {pill.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {loadingBadgesCatalog ? (
                      <div className="flex items-center justify-center py-8 gap-2 text-slate-400 dark:text-slate-500 text-xs font-bold">
                        <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
                        Loading full achievement catalog…
                      </div>
                    ) : totalCount === 0 ? (
                      <div className="text-center py-6 sm:py-8 text-slate-400 dark:text-slate-500 text-xs italic">
                        No badges available yet. Answer daily questions and complete practice blocks to unlock badges!
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {ACHIEVEMENT_GROUPS.map((g) => {
                          const items = mergedBadges
                            .filter((m) => categorizeBadge(m) === g.key)
                            .filter((m) => {
                              const isEarned = earnedByName.has(m.name);
                              if (achievementFilter === 'earned') return isEarned;
                              if (achievementFilter === 'locked') return !isEarned;
                              return true;
                            })
                            .sort(sortFn);
                          if (items.length === 0) return null;

                          return (
                            <div key={g.key}>
                              <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-2.5">
                                {g.label}
                              </h4>
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3">
                                {items.map((badge) => {
                                  const earned = earnedByName.get(badge.name);
                                  return (
                                    <div
                                      key={badge.name}
                                      className={`p-2.5 sm:p-3 rounded-xl border flex items-start gap-2.5 sm:gap-3 transition-colors ${
                                        earned
                                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/60'
                                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800'
                                      }`}
                                    >
                                      <div
                                        className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-lg sm:text-xl shrink-0 ${
                                          earned
                                            ? 'bg-white dark:bg-slate-800 shadow-xs border border-indigo-200 dark:border-indigo-700/60'
                                            : 'bg-slate-200/60 dark:bg-slate-700/60 grayscale opacity-55'
                                        }`}
                                      >
                                        {badge.icon || '🏅'}
                                        {!earned && (
                                          <div className="absolute -bottom-1 -right-1 bg-slate-400 dark:bg-slate-600 text-white rounded-full p-0.5">
                                            <Lock className="w-2.5 h-2.5" />
                                          </div>
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className={`font-bold text-xs truncate ${earned ? 'text-indigo-900 dark:text-indigo-100' : 'text-slate-600 dark:text-slate-300'}`}>
                                          {badge.name}
                                        </div>
                                        <div className={`text-[10px] mt-0.5 line-clamp-2 ${earned ? 'text-indigo-700/80 dark:text-indigo-300/80' : 'text-slate-400 dark:text-slate-500'}`}>
                                          {badge.description || 'Keep practicing to unlock this achievement.'}
                                        </div>
                                        {earned?.earned_at && (
                                          <div className="text-[9px] font-bold text-indigo-400 dark:text-indigo-400/80 mt-1">
                                            Earned {new Date(earned.earned_at).toLocaleDateString()}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'pastQuizzes' && (
            <div className="animate-fade-in">
              {selectedQuiz ? (
                <div className="space-y-3.5 sm:space-y-4">
                  <button
                    onClick={() => { setSelectedQuiz(null); setReviewItems(null); }}
                    className="flex items-center gap-1 text-sm font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                  >
                    <ChevronLeft className="w-4 h-4" /> All quizzes
                  </button>
                  <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3 sm:p-4 border border-slate-100 dark:border-slate-800 flex items-center justify-between transition-colors">
                    <div>
                      <h3 className="font-black text-sm sm:text-base text-slate-800 dark:text-white">{formatTopicDisplay(selectedQuiz.topic)}</h3>
                      <p className="text-xs font-bold text-slate-400 dark:text-slate-500 mt-0.5 sm:mt-1">
                        {selectedQuiz.created_at ? new Date(selectedQuiz.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''}
                        {selectedQuiz.percentage != null ? ` · ${Number(selectedQuiz.percentage).toFixed(1)}%` : ''}
                      </p>
                    </div>
                  </div>
                  {loadingReview ? (
                    <div className="flex justify-center py-10"><Loader2 className="w-8 h-8 text-blue-500 animate-spin" /></div>
                  ) : reviewItems && reviewItems.length > 0 ? (
                    <QuizReview
                      items={reviewItems}
                      questionsPerSection={selectedQuiz?.total === 300 ? 75 : selectedQuiz?.total === 200 ? 50 : undefined}
                      userEmail={userEmail}
                    />
                  ) : (
                    <p className="text-center text-slate-400 dark:text-slate-500 text-sm italic py-10">
                      A reviewable copy of this quiz wasn't saved — it was taken before review was added.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4 sm:space-y-5">
                  {/* Block Performance Breakdown */}
                  {topicAverages.length > 0 && (
                    <div className="bg-slate-50/50 dark:bg-slate-850/50 p-3 sm:p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between mb-2.5 sm:mb-3">
                        <div>
                          <h3 className="font-bold text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                            Curriculum Block Breakdown
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Question-weighted topic performance across all attempts
                          </p>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">Tap block to review</span>
                      </div>
                      <div className="space-y-1.5 sm:space-y-2">
                        {topicAverages.map(({ topic, avg, attempts, correct, qs }) => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => handleBlockReview(topic)}
                            className="w-full text-left flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 bg-white dark:bg-slate-800/80 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 border border-slate-100 dark:border-slate-800 hover:border-indigo-200 dark:hover:border-indigo-700/60 rounded-xl transition-all cursor-pointer group shadow-2xs"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-xs text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                                {formatTopicDisplay(topic)}
                              </p>
                              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                                {attempts} attempt{attempts !== 1 ? 's' : ''} · {qs > 0 ? `${correct}/${qs} Qs` : `${qs} Qs`}
                              </p>
                            </div>
                            <div className="w-20 sm:w-32 shrink-0">
                              <div className="h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                <div
                                  className={`h-full transition-all ${avg >= 70 ? 'bg-emerald-500' : avg >= 60 ? 'bg-amber-500' : 'bg-red-500'}`}
                                  style={{ width: `${Math.max(0, Math.min(100, avg))}%` }}
                                />
                              </div>
                            </div>
                            <span className={`text-xs font-black shrink-0 w-11 sm:w-12 text-right ${avg >= 70 ? 'text-emerald-700 dark:text-emerald-400' : avg >= 60 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                              {avg.toFixed(1)}%
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Past Quizzes List */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5 sm:mb-3 flex-wrap gap-2">
                      <h3 className="font-bold text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                        Assessment History ({sortedPastQuizzes.length})
                      </h3>
                      <div className="flex items-center gap-2">
                        <select
                          value={pastQuizSort}
                          onChange={(e) => setPastQuizSort(e.target.value as any)}
                          className="text-[11px] font-bold text-slate-500 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                        >
                          <option value="newest">Newest First</option>
                          <option value="oldest">Oldest First</option>
                          <option value="scoreLow">Lowest Score (Needs Review)</option>
                          <option value="scoreHigh">Highest Score</option>
                          <option value="title">Topic (A–Z)</option>
                        </select>
                      </div>
                    </div>

                    {sortedPastQuizzes.length === 0 ? (
                      <p className="text-center text-slate-400 dark:text-slate-500 text-sm italic py-10">No completed quizzes yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {sortedPastQuizzes.map((r: any) => {
                          const pts = r.academic_points || 0;
                          const timingEmoji = r.timing_status === 'Early' ? '🚀'
                            : r.timing_status === 'On Time' ? '✅'
                            : r.timing_status === 'Late' ? '⏰'
                            : r.timing_status === 'Bonus' ? '⚡'
                            : r.timing_status === 'Manual' ? '✨'
                            : (pts >= 2 && !r.topic?.toLowerCase().includes('bonus') ? '✅'
                            : pts === 1 ? '⏰'
                            : pts >= 2 ? '⚡'
                            : null);
                          const pct = r.percentage != null ? Number(r.percentage) : null;

                          return (
                            <button
                              key={r.id}
                              onClick={() => openReview(r)}
                              className="w-full text-left p-2.5 sm:p-3.5 bg-white dark:bg-slate-850 border border-slate-100 dark:border-slate-800 rounded-2xl flex items-center justify-between gap-2.5 sm:gap-3 hover:border-blue-300 dark:hover:border-blue-500 hover:shadow-xs transition-all group"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                                  {formatTopicDisplay(r.topic)}
                                </p>
                                <p className="text-[11px] sm:text-xs font-semibold text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                  <span>{r.created_at ? new Date(r.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</span>
                                  {r.total > 0 && (
                                    <span>· {r.score != null ? `${r.score}/${r.total}` : `${r.total}`} Qs</span>
                                  )}
                                  {timingEmoji && <span>{timingEmoji}</span>}
                                  {pts > 0 && <span className="text-indigo-600 dark:text-indigo-400 font-bold">+{pts} AP</span>}
                                  {(!Array.isArray(r.review_data) || r.review_data.length === 0) && <span className="opacity-60">(review unavailable)</span>}
                                </p>
                              </div>

                              {pct !== null && (
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="w-16 sm:w-28 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden hidden xs:block">
                                    <div
                                      className={`h-full transition-all ${pct >= 70 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500'}`}
                                      style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                                    />
                                  </div>
                                  <span className={`text-xs font-black w-11 sm:w-12 text-right ${pct >= 70 ? 'text-emerald-700 dark:text-emerald-400' : pct >= 60 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                                    {pct.toFixed(1)}%
                                  </span>
                                </div>
                              )}

                              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-slate-300 dark:text-slate-600 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'weakAreas' && (
            <div className="space-y-4 sm:space-y-5 animate-fade-in">
              {!selectedTopic && (
                <WeakCategorySpotlight
                  myResults={myResults}
                  onStartQuiz={(opts) => {
                    onClose();
                    onStartQuiz?.(opts);
                  }}
                  onOpenBuilder={() => {
                    onClose();
                    onOpenBuilder?.();
                  }}
                />
              )}

              {loadingWeakAreas ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-400 dark:text-slate-500">
                  <Loader2 className="w-10 h-10 animate-spin mb-4 text-blue-500" />
                  <p className="font-bold text-sm tracking-widest uppercase">Loading Weak Areas...</p>
                </div>
              ) : activeWeakQuestions.length === 0 ? (
                <div className="bg-slate-50 dark:bg-slate-800/60 rounded-3xl p-8 sm:p-12 text-center border border-slate-100 dark:border-slate-800 transition-colors">
                  <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Target className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-black text-slate-800 dark:text-white">All Caught Up!</h3>
                  <p className="text-slate-500 dark:text-slate-400 mt-2 text-sm max-w-sm mx-auto">
                    You have no pending missed questions to review. Keep up the great work!
                  </p>
                </div>
              ) : (
                <div className="space-y-4 sm:space-y-5">
                  {/* Category Grid or Question Viewer */}
                  {!selectedTopic ? (
                    <div className="space-y-3 sm:space-y-4">
                      <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                        <h3 className="font-bold text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest">Select a Category to Review</h3>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button 
                            onClick={() => {
                              setFlashcardsDeckQuestions(activeWeakQuestions);
                              setFlashcardsCategory(undefined);
                              setShowFlashcards(true);
                            }}
                            className="px-2.5 sm:px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Study In-App Flashcards
                          </button>
                          <button 
                            onClick={() => handleExportAnki()}
                            disabled={exportingAnki}
                            className="px-2.5 sm:px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 shadow-sm disabled:opacity-50"
                          >
                            {exportingAnki ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            Export Anki Deck (CSV)
                          </button>
                        </div>
                      </div>
                      <div className="space-y-2">
                        {Array.from(new Set(activeWeakQuestions.map(q => q.category).filter(Boolean))).map((cat) => {
                          const count = activeWeakQuestions.filter(q => q.category === cat).length;
                          return (
                            <button 
                              key={cat} 
                              onClick={() => setSelectedTopic(cat)}
                              className="w-full flex items-center justify-between p-3 sm:p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/30 border border-transparent hover:border-indigo-100 dark:hover:border-indigo-800 transition-all group text-left"
                            >
                              <div className="flex items-center gap-3 sm:gap-4">
                                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center font-black text-xs sm:text-sm group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/50 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                                  {count}
                                </div>
                                <div>
                                  <div className="font-bold text-slate-800 dark:text-slate-200 text-xs sm:text-sm">{cat}</div>
                                  <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 mt-0.5 uppercase tracking-widest">{count} Missed Question{count !== 1 ? 's' : ''}</div>
                                </div>
                              </div>
                              <ChevronLeft className="w-5 h-5 text-slate-300 dark:text-slate-600 group-hover:text-indigo-400 rotate-180 transition-colors" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 sm:space-y-5">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <button onClick={() => setSelectedTopic(null)} className="px-3 sm:px-4 py-1.5 sm:py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:border-slate-300 hover:shadow-sm flex items-center gap-1.5 transition-all">
                          <ChevronLeft className="w-4 h-4" /> Back to Categories
                        </button>
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <button
                            onClick={() => {
                              setFlashcardsDeckQuestions(displayedMissedQuestions);
                              setFlashcardsCategory(selectedTopic || undefined);
                              setShowFlashcards(true);
                            }}
                            className="px-2.5 sm:px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                            title={`Study ${selectedTopic} flashcards in-app`}
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Study Flashcards
                          </button>
                          <button
                            onClick={() => handleExportAnki(selectedTopic)}
                            disabled={exportingAnki}
                            className="px-2.5 sm:px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 shadow-sm disabled:opacity-50"
                            title={`Export ${selectedTopic} flashcards to Anki CSV`}
                          >
                            {exportingAnki ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            Export Anki CSV
                          </button>
                          <h3 className="font-bold text-[10px] text-blue-500 dark:text-blue-400 uppercase tracking-widest bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1.5 rounded-lg border border-blue-100 dark:border-blue-900/40">{selectedTopic} ({displayedMissedQuestions.length} Missed)</h3>
                        </div>
                      </div>
                  <div className="bg-white dark:bg-slate-850 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-100 dark:border-slate-800 space-y-4 sm:space-y-6 relative overflow-hidden transition-colors">
                    {(() => {
                      const q = displayedMissedQuestions[currentIndex];
                      if (!q) return null;
                      return (
                        <>
                          {latestStatus.get(q.id) ? (
                            <div className="absolute top-0 right-0 left-0 p-2.5 sm:p-3 bg-emerald-500 text-white font-black text-[10px] text-center uppercase tracking-widest shadow-md">
                              ✓ Review Completed: You recently answered this correctly!
                            </div>
                          ) : (
                            <div className="absolute top-0 right-0 p-2.5 sm:p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 font-black text-[10px] rounded-bl-2xl sm:rounded-bl-3xl border-l border-b border-rose-100 dark:border-rose-900/40 uppercase tracking-widest">
                              Review Mode
                            </div>
                          )}

                          <div className={`flex items-center gap-2 sm:gap-3 text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex-wrap ${latestStatus.get(q.id) ? 'mt-7 sm:mt-8' : ''}`}>
                            <span>Question {currentIndex + 1} of {displayedMissedQuestions.length}</span>
                            <span className="opacity-30">·</span>
                            <span>{q.category}</span>
                            {formatIteId(q) ? (
                              <span className="text-indigo-500 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md font-mono">{formatIteId(q)}</span>
                            ) : (
                              q.year && <span className="text-indigo-500 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md">ITE {q.year}</span>
                            )}
                          </div>

                          <QuestionStemDisplay
                            text={q.question_text}
                            className="text-slate-800 dark:text-slate-200 font-bold text-sm leading-relaxed"
                          />
                          
                          <div className="space-y-2 pt-3 sm:pt-4 border-t border-slate-100 dark:border-slate-800">
                            {(q.options as string[]).map((opt, idx) => (
                              <div
                                key={idx}
                                className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-medium border-2 flex items-center gap-2.5 sm:gap-3 ${idx === q.correct_index ? 'border-emerald-500 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-bold' : 'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 opacity-50'}`}
                              >
                                <div className={`w-5 h-5 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0 ${idx === q.correct_index ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'}`}>
                                  {String.fromCharCode(65 + idx)}
                                </div>
                                {opt}
                              </div>
                            ))}
                          </div>

                          {q.explanation && (
                            <div className="mt-4 sm:mt-6 bg-slate-900 dark:bg-slate-950 text-slate-100 rounded-2xl p-4 sm:p-6 shadow-xl border border-transparent dark:border-slate-800">
                              <div className="flex items-center gap-3 mb-3 sm:mb-4">
                                <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center shadow-lg shadow-blue-500/20">
                                  <ExternalLink className="w-4 h-4 text-white" />
                                </div>
                                <div>
                                  <h3 className="font-black text-sm">Explanation</h3>
                                  <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">Logic & Evidence</p>
                                </div>
                              </div>
                              <div className="space-y-3 text-slate-300 text-xs leading-relaxed font-medium">
                                <div
                                  dangerouslySetInnerHTML={{
                                    __html:
                                      typeof window !== 'undefined'
                                        ? DOMPurify.sanitize(q.explanation || '')
                                        : (q.explanation || ''),
                                  }}
                                />
                              </div>
                              <div className="mt-4 sm:mt-6 flex flex-wrap gap-2 sm:gap-3">
                                <a href="https://www.openevidence.com" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-blue-500/10 hover:bg-blue-500/20 rounded-xl text-blue-400 text-xs font-bold transition-all border border-blue-500/20">
                                  <ExternalLink className="w-3 h-3" />
                                  Open Evidence
                                </a>
                                <button
                                  type="button"
                                  onClick={() => setAiTutorQuestion(q)}
                                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-purple-500/15 hover:bg-purple-500/25 rounded-xl text-purple-200 text-xs font-bold transition-all border border-purple-500/30 cursor-pointer"
                                  title="Open controlled AI Board Prep Tutor grounded in this ABFM critique"
                                >
                                  <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                                  AI Board Prep Tutor
                                </button>
                                <a href={getSharedDriveUrl(q.category, userEmail)} target="_blank" rel="noopener noreferrer" onClick={() => window.alert('To access this material, please ensure you are logged into your Ascension SSO / work Google account.')} className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-slate-300 text-xs font-bold transition-all border border-white/10">
                                  <ExternalLink className="w-3 h-3" />
                                  Board Review Materials (Shared Drive)
                                </a>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:gap-4">
                    <button
                      onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
                      disabled={currentIndex === 0}
                      className="flex-1 py-2.5 sm:py-3 rounded-xl text-sm font-black text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-30 flex items-center justify-center gap-2"
                    >
                      <ChevronLeft className="w-4 h-4" /> Prev
                    </button>
                    <button
                      onClick={handleNext}
                      disabled={currentIndex === displayedMissedQuestions.length - 1}
                      className="flex-1 py-2.5 sm:py-3 bg-slate-900 dark:bg-indigo-600 text-white rounded-xl text-sm font-black hover:bg-slate-800 dark:hover:bg-indigo-700 transition-all disabled:opacity-30 flex items-center justify-center gap-2 shadow-lg shadow-slate-200 dark:shadow-none"
                    >
                      Next <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {showReadinessModal && (
        <div
          onClick={() => setShowReadinessModal(false)}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[90] flex items-center justify-center p-2 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[93vh] sm:max-h-[90vh] animate-fade-in"
          >
            {/* Header */}
            <div className="p-3.5 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl border ${statusConfig.badge}`}>
                  <statusConfig.icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base sm:text-lg text-slate-800 dark:text-white">Board Readiness & Status Guide</h3>
                  <p className="text-xs text-slate-400 font-bold">Understanding your performance classification</p>
                </div>
              </div>
              <button
                onClick={() => setShowReadinessModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-3.5 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
              {/* Current Standing Card */}
              <div className={`p-3.5 sm:p-4 rounded-2xl border ${statusConfig.bg} ${statusConfig.border}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Your Current Status</span>
                  <span className={`text-xs font-black px-2.5 py-0.5 rounded-full border uppercase ${statusConfig.badge}`}>
                    {readiness.status}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                  {statusConfig.summary}
                </p>
                {readiness.overdueBlocks.length > 0 && (
                  <div className="mt-3 p-2.5 bg-red-100/70 dark:bg-red-950/50 rounded-xl border border-red-200 dark:border-red-900/50 text-xs text-red-800 dark:text-red-300 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" /> Overdue Blocks ({readiness.overdueBlocks.length}):
                    </p>
                    <ul className="list-disc list-inside text-[11px] pl-1 space-y-0.5">
                      {readiness.overdueBlocks.map((b, idx) => (
                        <li key={idx}><span className="font-semibold">{b.title}</span> (Due: {b.endDate})</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Pathway to Board Ready (Recovery Roadmap) */}
                {(readiness.status === 'Needs Attention' || readiness.status === 'At Risk') && (
                  <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-100">
                      <span>🎯</span> Pathway to "Board Ready" (Good Standing)
                    </div>
                    <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {readiness.overdueBlocks.length > 0 && (
                        <div className="flex items-start gap-2 bg-white/70 dark:bg-slate-900/70 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                          <span className="font-bold text-red-600 shrink-0">1.</span>
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-100">Clear Overdue Blocks: </span>
                            Complete your {readiness.overdueBlocks.length} overdue block{readiness.overdueBlocks.length > 1 ? 's' : ''}. Zero overdue blocks is required for Board Ready status.
                          </div>
                        </div>
                      )}

                      {readiness.standingAvg < 65 && (
                        <div className="flex items-start gap-2 bg-white/70 dark:bg-slate-900/70 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                          <span className="font-bold text-amber-600 shrink-0">
                            {readiness.overdueBlocks.length > 0 ? '2.' : '1.'}
                          </span>
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-100">Elevate Global 1st-Pass Average to &gt; 65%: </span>
                            Your current Global 1st-Pass average is <strong className="font-black">{readiness.standingAvg.toFixed(1)}%</strong>. Aim for &ge; 70% on upcoming curriculum blocks and unseen custom practice quizzes to lift your first-pass average above the 65% safe buffer.
                          </div>
                        </div>
                      )}

                      {readiness.onTimePct <= 75 && (
                        <div className="flex items-start gap-2 bg-white/70 dark:bg-slate-900/70 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                          <span className="font-bold text-blue-600 shrink-0">
                            {readiness.overdueBlocks.length > 0 && readiness.standingAvg < 65 ? '3.' : readiness.overdueBlocks.length > 0 || readiness.standingAvg < 65 ? '2.' : '1.'}
                          </span>
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-100">Submit Future Blocks On-Time or Early: </span>
                            Your on-time rate is currently <strong className="font-black">{readiness.onTimePct.toFixed(0)}%</strong>. Submitting future blocks before their deadline will restore your compliance rate above the 75% threshold.
                          </div>
                        </div>
                      )}

                      {readiness.declining && (
                        <div className="flex items-start gap-2 bg-white/70 dark:bg-slate-900/70 p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                          <span className="font-bold text-purple-600 shrink-0">•</span>
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-100">Reverse Recent Score Dip: </span>
                            Your recent blocks dropped by <strong className="font-black">{Math.abs(Math.round(readiness.trendDelta || 0))}%</strong> compared to your earlier baseline. Review missed items in Weak Areas to stabilize your trajectory.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Status Tiers Breakdown */}
              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-widest text-slate-400">Status Definitions & Criteria</h4>
                
                {/* Tier 1: Board Ready */}
                <div className="p-3.5 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/80 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Board Ready
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Safe Buffer (&gt; 65%)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>Criteria:</strong> Curriculum quiz score &gt; 65%, on-time completion &gt; 75%, and 0 overdue blocks (requires ≥ 3 completed blocks).
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Clears the 60% conservative passing standard by at least 1 Standard Error of Measurement (±38 scaled points) for the ABFM ITE and ABFM Certification Exam.
                  </p>
                </div>

                {/* Tier 2: Needs Attention */}
                <div className="p-3.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/80 dark:text-amber-200 border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Needs Attention
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Borderline / Narrow Margin (60%–65%)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>Criteria:</strong> Curriculum score between 60%–65%, on-time rate ≤ 75%, 1 overdue block, or scores dropping by ≥ 10%.
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    At 60%–65%, your ±1 SEM margin of error (~5% / 38 scaled pts) still dips below the 380 passing line on exam day. Completing overdue quizzes and reviewing weak categories will build a safe buffer.
                  </p>
                </div>

                {/* Tier 3: At Risk */}
                <div className="p-3.5 rounded-2xl border border-red-200/80 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-red-100 text-red-800 dark:bg-red-900/80 dark:text-red-200 border border-red-300 dark:border-red-700 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> At Risk
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Below Passing Floor (&lt; 60%)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>Criteria:</strong> Curriculum score &lt; 60%, on-time rate ≤ 50%, or 2+ overdue blocks.
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Below the 60% conservative passing standard (~380 scaled score). Coordinate with your faculty advisor for targeted board prep support.
                  </p>
                </div>

                {/* Tier 4: Evaluating */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Evaluating
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Preliminary Phase</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong>Criteria:</strong> Fewer than 3 blocks completed. Baseline performance is still being calculated.
                  </p>
                </div>
              </div>

              {/* Action steps */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <button
                  onClick={() => { setShowReadinessModal(false); setActiveTab('weakAreas'); }}
                  className="flex-1 py-2.5 px-3 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-bold text-xs rounded-xl transition-colors text-center cursor-pointer"
                >
                  Review Weak Areas →
                </button>
                <button
                  onClick={() => setShowReadinessModal(false)}
                  className="py-2.5 px-5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-slate-200 text-white dark:text-slate-900 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showFlashcards && (
        <FlashcardsModal
          isOpen={showFlashcards}
          onClose={() => setShowFlashcards(false)}
          userId={userId}
          userEmail={userEmail}
          initialQuestions={flashcardsDeckQuestions.length > 0 ? flashcardsDeckQuestions : undefined}
          initialCategory={flashcardsCategory}
        />
      )}

      {aiTutorQuestion && (
        <AiTutorModal
          isOpen={Boolean(aiTutorQuestion)}
          onClose={() => setAiTutorQuestion(null)}
          question={aiTutorQuestion}
          userEmail={userEmail}
        />
      )}

    </div>
  );
}
