'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDisplayName, withTimeout } from '@/lib/utils';
import { canAccessAdmin, getUserRole } from '@/lib/roles';
import { getCurrentAcademicYear, getAvailableAcademicYears, formatAcademicYear } from '@/lib/academicYear';
import {
  Search, LogOut, Lock, Trophy, BookOpen, Gem, CheckCircle, ChevronRight,
  PlayCircle, Sparkles, X, Settings, Smartphone, Target, Save, Target as TargetIcon, MessageSquare, Loader2, AbfmShield, Info, Calendar, Users, Sun, Moon, Layers
} from './AppIcons';
import ProfileSettings from './ProfileSettings';
import MyStatsModal from './MyStatsModal';
import QuestionSearchModal from './QuestionSearchModal';
import FlashcardsModal from './FlashcardsModal';
import AchievementsModal from './AchievementsModal';
import InstallAppModal from './InstallAppModal';
import QotdHistoryModal from './QotdHistoryModal';
import ClassYoyModal from './ClassYoyModal';
import AdviseeQuickAccessCard from './AdviseeQuickAccessCard';
import ChallengeModal from './ChallengeModal';
import IteCountdownBanner from './IteCountdownBanner';
import ForcePasswordChangeModal from './ForcePasswordChangeModal';
import ErrorBoundary from './ErrorBoundary';
import { Gift, Shield } from 'lucide-react';
import StreakSaverModal from './StreakSaverModal';
import { getStreakSaverStatus, getStreakSaverQuestions, StreakSaverStatus } from '@/lib/streakSaver';
import { useTheme } from '@/context/ThemeContext';
import { getQotdQuestion, isPastNoon, getTodayDateString } from '@/lib/qotd';
import { computeResidentReadiness } from '@/lib/residentRisk';
import { computeWeightedAccuracy } from '@/lib/quizMetrics';
import { evaluateLeaderboardBadges, evaluateMilestoneAndAttendanceBadges } from '@/lib/gamification';
import { User, Profile, Block, Result, Question, QuizSession, AssignedQuiz, ChallengeStandingsResponse, ChallengeResidentStanding } from '@/lib/types';
import { useDashboardData } from '@/hooks/useDashboardData';

export interface StartQuizOptions {
  topic: string;
  quizId?: string;
  count?: number;
  timerEnabled?: boolean;
  forceNew?: boolean;
  questionIds?: string[];
  mode?: 'practice' | 'quiz';
  categories?: string[];
  keywords?: string[];
  years?: string[];
  pool?: 'all' | 'unused' | 'incorrect' | 'flagged';
  isQotd?: boolean;
  qotdQuestion?: Question | null;
  isQotdCompleted?: boolean;
  qotdAttempt?: any;
  isStreakSaver?: boolean;
  streakSaverMeta?: any;
}

interface DashboardProps {
  user: User;
  profile: Profile | null;
  isActive?: boolean;
  currentBlock?: Block | null;
  onOpenAdmin: (tabId?: string) => void;
  onLogout: () => void;
  onStartQuiz: (quiz: StartQuizOptions) => void;
  onOpenBuilder: () => void;
  onProfileUpdate: (updatedProfile: Profile) => void;
}

export interface LeaderboardEntry {
  email: string;
  name: string;
  pgy: string;
  totalPoints: number;
  totalQs: number;
  yoyStats?: Record<number, number>;
  isGraduated?: boolean;
}

export default function Dashboard({ user, profile, isActive = true, currentBlock, onOpenAdmin, onLogout, onStartQuiz, onOpenBuilder, onProfileUpdate }: DashboardProps) {
  const { theme, toggleTheme } = useTheme();
  // Use centralized role helper (3-tier: resident / faculty / admin)
  const isSuperAdmin = canAccessAdmin(user, profile);
  const effectiveRole = getUserRole(user, profile);

  // Default to current academic year as requested, since cumulative APs are the primary goal
  const [selectedYear, setSelectedYear] = useState<number>(getCurrentAcademicYear());
  const [showAchievements, setShowAchievements] = useState(false);
  const [showInstallApp, setShowInstallApp] = useState(false);
  const [selectedYoyClass, setSelectedYoyClass] = useState<string | null>(null);
  const [recentBadges, setRecentBadges] = useState<any[]>([]);
  
  const { data, loading, error, refetch } = useDashboardData(user.id, user.email, selectedYear);
  const fetchError = error ? error.message : null;

  // Check for recently earned badges
  useEffect(() => {
    if (!isActive) return;
    try {
      const recent = localStorage.getItem('recent_badges');
      if (recent) {
        const parsedBadges = JSON.parse(recent);
        if (parsedBadges && parsedBadges.length > 0) {
          setRecentBadges(parsedBadges);
          localStorage.removeItem('recent_badges');
          
          // Fire massive confetti
          import('canvas-confetti').then((confetti) => {
            const duration = 3000;
            const end = Date.now() + duration;

            (function frame() {
              confetti.default({
                particleCount: 5,
                angle: 60,
                spread: 55,
                origin: { x: 0 },
                colors: ['#26ccff', '#a25afd', '#ff5e7e', '#88ff5a', '#fcff42', '#ffa62d', '#ff36ff']
              });
              confetti.default({
                particleCount: 5,
                angle: 120,
                spread: 55,
                origin: { x: 1 },
                colors: ['#26ccff', '#a25afd', '#ff5e7e', '#88ff5a', '#fcff42', '#ffa62d', '#ff36ff']
              });

              if (Date.now() < end) {
                requestAnimationFrame(frame);
              }
            }());
          });
        }
      }
    } catch (e) {
      console.warn('Failed to parse recent badges', e);
    }
  }, [isActive]);

  const blocks = data?.blocks || [];
  const myResults = useMemo(() => data?.myResults || [], [data?.myResults]);
  const activeSessions = data?.activeSessions || [];
  const mostRecentSession = activeSessions.length > 0 ? activeSessions[0] : null;

  const getSessionForBlock = (topic: string) => activeSessions.find((s: QuizSession) => s.topic === topic);
  const leaderboard = useMemo(() => data?.leaderboard || [], [data?.leaderboard]);
  const hasTakenDemo = data?.hasTakenDemo || false;
  const qotdQuestion = data?.qotdQuestion || null;
  const qotdAttempt = data?.qotdAttempt || null;
  const userStreak = data?.userStreak || null;
  const userBadges = useMemo(() => data?.userBadges || [], [data?.userBadges]);

  // UI state
  const [showMyStats, setShowMyStats] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showFlashcardsModal, setShowFlashcardsModal] = useState(false);
  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showQotdHistoryModal, setShowQotdHistoryModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [leaderboardModalTab, setLeaderboardModalTab] = useState<'ap' | 'challenge'>('ap');
  const [showGraduatesLeaderboard, setShowGraduatesLeaderboard] = useState(false);
  const [showStreakSaverModal, setShowStreakSaverModal] = useState(false);
  const [streakSaverStatus, setStreakSaverStatus] = useState<StreakSaverStatus | null>(null);

  const hasDashboardData = Boolean(data);
  const answeredDatesKey = useMemo(() => (data?.qotdAnsweredDates || []).join(','), [data?.qotdAnsweredDates]);
  useEffect(() => {
    if (!user?.id || !hasDashboardData) return;
    let isMounted = true;
    const dates = answeredDatesKey ? answeredDatesKey.split(',') : [];
    getStreakSaverStatus(user.id, dates).then((status) => {
      if (isMounted) setStreakSaverStatus(status);
    });
    return () => {
      isMounted = false;
    };
  }, [user?.id, hasDashboardData, answeredDatesKey]);
  const residentReadiness = useMemo(() => {
    if (!data?.blocks || !data?.blockSchedule || !myResults) return null;
    return computeResidentReadiness({
      results: myResults,
      blocks: data.blocks,
      blockSchedule: data.blockSchedule,
      academicYear: selectedYear,
    });
  }, [data?.blocks, data?.blockSchedule, myResults, selectedYear]);


  const activeLeaderboard = useMemo(() => {
    if (showGraduatesLeaderboard) return leaderboard;
    return leaderboard.filter(d => !d.isGraduated);
  }, [leaderboard, showGraduatesLeaderboard]);
  const [challengeData, setChallengeData] = useState<ChallengeStandingsResponse | null>(null);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mustResetPassword, setMustResetPassword] = useState(user?.user_metadata?.must_reset_password === true);

  useEffect(() => {
    if (user?.user_metadata?.must_reset_password === true) {
      setMustResetPassword(true);
    }
  }, [user]);

  useEffect(() => {
    let isMounted = true;
    async function loadChallenge() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) return;
        const targetYear = selectedYear > 0 ? selectedYear : getCurrentAcademicYear();
        const res = await fetch(`/api/resident/challenge-standings?academicYear=${targetYear}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const json = await res.json();
          if (isMounted) setChallengeData(json);
        }
      } catch (err) {
        console.warn('Failed to load challenge standings:', err);
      }
    }
    loadChallenge();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (session?.access_token && isMounted) {
        Promise.resolve().then(() => {
          if (isMounted) loadChallenge();
        });
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [selectedYear, user?.id]);

  const handleHomeRefresh = async () => {
    setIsRefreshing(true);
    try {
      setShowMyStats(false);
      setShowSearchModal(false);
      setShowChallengeModal(false);
      setShowSettings(false);
      setShowAchievements(false);
      setShowInstallApp(false);
      setShowLeaderboardModal(false);
      setShowQotdHistoryModal(false);
      setSelectedYoyClass(null);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      await refetch();
    } finally {
      setTimeout(() => setIsRefreshing(false), 600);
    }
  };

  const handleAbandonSession = async (sessionId: string, blockTitle: string) => {
    if (!window.confirm(`Abandon in-progress quiz for "${blockTitle}" and start fresh?`)) return;
    try {
      const { error } = await supabase.from('quiz_sessions').delete().eq('id', sessionId);
      if (error) throw error;
      await refetch();
    } catch (err: any) {
      alert('Failed to abandon quiz session: ' + err.message);
    }
  };

  useEffect(() => {
    try {
      if (
        localStorage.getItem(`fmc_demo_banner_dismissed_${user.id}`) === 'true' ||
        localStorage.getItem(`fmc_demo_completed_${user.id}`) === 'true'
      ) {
        setDemoBannerDismissed(true);
      }
    } catch {}
  }, [user.id]);

  // Per-user block sort preference (each resident sorts their own list; saved locally)
  const [blockSort, setBlockSort] = useState<'curriculum' | 'name' | 'status' | 'inProgress' | 'dueDate'>('curriculum');
  useEffect(() => {
    try {
      const s = localStorage.getItem('fmc_resident_block_sort');
      if (s === 'name' || s === 'status' || s === 'inProgress' || s === 'dueDate') setBlockSort(s);
    } catch {}
  }, []);
  const changeBlockSort = (m: 'curriculum' | 'name' | 'status' | 'inProgress' | 'dueDate') => {
    setBlockSort(m);
    try { localStorage.setItem('fmc_resident_block_sort', m); } catch {}
  };

  // QOTD Stats & Automatic 12:30 PM Eastern Unlock Listener
  const [pastNoon, setPastNoon] = useState(() => isPastNoon());
  const [qotdStats, setQotdStats] = useState<{correct: number, incorrect: number, total: number} | null>(null);

  useEffect(() => {
    // Check every 20 seconds so the card flips to "Results" and fetches stats right at 12:30 PM Eastern
    const timer = setInterval(() => {
      setPastNoon((prev) => {
        const next = isPastNoon();
        return prev === next ? prev : next;
      });
    }, 20000);
    return () => clearInterval(timer);
  }, []);

  const qotdQuestionId = qotdQuestion?.id;
  const fetchQotdCohortStats = useCallback(() => {
    if (qotdQuestionId && pastNoon) {
      supabase.rpc('get_qotd_cohort_stats', { p_question_ids: [qotdQuestionId] })
        .then(({ data, error }) => {
          if (!error && data && data.length > 0) {
            const correct = Number(data[0].correct) || 0;
            const incorrect = Number(data[0].incorrect) || 0;
            const total = correct + incorrect;
            setQotdStats((prev) => {
              if (prev && prev.correct === correct && prev.incorrect === incorrect && prev.total === total) {
                return prev;
              }
              return { correct, incorrect, total };
            });
          }
        });
    }
  }, [qotdQuestionId, pastNoon]);

  useEffect(() => {
    fetchQotdCohortStats();
  }, [fetchQotdCohortStats]);

  // Smart background refetching
  const prevIsActiveRef = useRef(isActive);
  useEffect(() => {
    if (isActive && !prevIsActiveRef.current) {
      refetch();
      fetchQotdCohortStats();
    }
    prevIsActiveRef.current = isActive;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isActive) {
        refetch();
        fetchQotdCohortStats();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isActive, refetch, fetchQotdCohortStats]);

  // Filter for actual quiz results (excluding attendance and manual credit entries)
  const quizResults = myResults.filter(
    r => r.topic && !/\[attendance\]|\[manual\]/i.test(r.topic)
  );

  // Best result per topic for curriculum blocks
  const bestResultByTopic = new Map<string, any>();
  quizResults.forEach(r => {
    const existing = bestResultByTopic.get(r.topic);
    if (!existing || (r.percentage || 0) > (existing.percentage || 0)) {
      bestResultByTopic.set(r.topic, r);
    }
  });

  // Calculate points and blocks completed
  // Dedupe quiz retakes by topic, while summing attendance and manual points
  let attendancePoints = 0;
  let manualPoints = 0;
  const topicBestPts = new Map<string, number>();

  myResults
    .filter(r => (r.academic_points || 0) > 0 || r.timing_status != null)
    .forEach(r => {
      if (r.topic && /\[attendance\]/i.test(r.topic)) {
        attendancePoints += (r.academic_points || 1);
      } else if (r.topic && /\[manual\]/i.test(r.topic)) {
        manualPoints += (r.academic_points || 0);
      } else {
        const cur = topicBestPts.get(r.topic) || 0;
        if ((r.academic_points || 0) > cur || !topicBestPts.has(r.topic)) {
          topicBestPts.set(r.topic, r.academic_points || 0);
        }
      }
    });

  const blocksCompleted = topicBestPts.size;
  const totalPoints = Array.from(topicBestPts.values()).reduce((a, b) => a + b, 0) + attendancePoints + manualPoints;

  // Challenge eligibility calculations
  // Only blocks that have already started/are assigned so far in the academic year count towards current eligibility
  const todayDateStr = getTodayDateString();
  const schedByBlockId = new Map<string, any>();
  (data?.blockSchedule || []).forEach((s: any) => {
    if (s?.block_id) schedByBlockId.set(s.block_id, s);
  });

  const curriculumBlocks = blocks.filter(b => {
    if (
      b.block_type === 'demo' ||
      b.title?.toLowerCase().includes('demo') ||
      b.block_type === 'bonus' ||
      b.title?.toLowerCase().includes('bonus')
    ) return false;
    const sched = schedByBlockId.get(b.id);
    if (sched && sched.start_date && sched.start_date > todayDateStr) return false;
    return true;
  });
  const myCompletedBlocksCount = curriculumBlocks.filter(b => {
    const r = bestResultByTopic.get(b.title);
    return !!r && ((r.academic_points || 0) > 0 || r.timing_status != null || (r.total || 0) > 0);
  }).length;
  const myTotalRequiredBlocks = curriculumBlocks.length;
  const isResidentEligibleForChallenge = myTotalRequiredBlocks > 0 && myCompletedBlocksCount >= myTotalRequiredBlocks;
  const blocksNeededForChallenge = Math.max(0, myTotalRequiredBlocks - myCompletedBlocksCount);

  // Question-weighted average score strictly across completed quizzes (excluding attendance/manual)
  const weightedQuizStats = computeWeightedAccuracy(quizResults);
  const avgPct = weightedQuizStats.accuracy;

  const myRankIdx = activeLeaderboard.findIndex(d => Boolean(d.email && user.email && d.email.toLowerCase() === user.email.toLowerCase()));
  const myRank = myRankIdx >= 0 ? myRankIdx + 1 : null;

  const leaderboardBadgeCheckRef = useRef<string>('');
  useEffect(() => {
    if (!isActive || !data || !user?.id || effectiveRole !== 'resident' || activeLeaderboard.length === 0) return;
    const checkKey = `${user.id}:${myRank ?? 'none'}:${totalPoints}:${activeLeaderboard.length}`;
    if (leaderboardBadgeCheckRef.current === checkKey) return;
    leaderboardBadgeCheckRef.current = checkKey;

    const earnedNames = userBadges
      .map((ub: { badge?: { name?: string }; name?: string }) => ub.badge?.name || ub.name || '')
      .filter(Boolean);

    evaluateLeaderboardBadges(user.id, myRank, totalPoints, activeLeaderboard.length, earnedNames)
      .then((awarded) => {
        if (awarded && awarded.length > 0) {
          setRecentBadges((prev) => [...prev, ...awarded]);
          refetch();
        }
      })
      .catch(() => {});

    const attendanceCount = myResults.filter(
      (r) => r.topic && /\[attendance\]/i.test(r.topic) && !/advisor meeting/i.test(r.topic)
    ).length;
    const hasAdvisorMeeting = myResults.some(
      (r) => r.topic && /advisor meeting/i.test(r.topic)
    );

    evaluateMilestoneAndAttendanceBadges(user.id, {
      yearlyPoints: totalPoints,
      cumulativePoints: totalPoints,
      attendanceCount,
      hasAdvisorMeeting,
      earnedBadgeNames: earnedNames,
      userEmail: user.email,
    })
      .then((awarded) => {
        if (awarded && awarded.length > 0) {
          setRecentBadges((prev) => [...prev, ...awarded]);
          refetch();
        }
      })
      .catch(() => {});
  }, [isActive, data, user?.id, user?.email, effectiveRole, myRank, totalPoints, activeLeaderboard.length, myResults, userBadges, refetch]);

  // Advisor Meeting logic
  const [claimingAdvisorMeeting, setClaimingAdvisorMeeting] = useState(false);
  const [advisorMeetingError, setAdvisorMeetingError] = useState<string | null>(null);

  const advisorTopicStr = currentBlock ? `[Attendance] [AY ${currentBlock.academic_year || getCurrentAcademicYear()}] Block: ${currentBlock.title} - Advisor Meeting` : '';
  const advisorMeetingCompleted = currentBlock ? myResults.some(r => r.topic === advisorTopicStr) : false;

  const handleClaimAdvisorMeeting = async () => {
    if (!currentBlock) return;
    setClaimingAdvisorMeeting(true);
    setAdvisorMeetingError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/resident/advisor-meeting', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify({
          blockId: currentBlock.id,
          blockTitle: currentBlock.title,
          selectedYear: currentBlock.academic_year || getCurrentAcademicYear()
        })
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Failed to claim advisor meeting point');
      }

      // Re-fetch dashboard data
      refetch();
    } catch (err: any) {
      setAdvisorMeetingError(err.message);
    } finally {
      setClaimingAdvisorMeeting(false);
    }
  };

  // === RESIDENT TOPIC-SELECT VIEW ===
  const renderTopicSelect = () => (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-8">
      {/* Header */}
      <div className="mb-8 flex justify-between items-start gap-2 relative">
        <div className="absolute -top-10 -left-10 w-64 h-64 bg-blue-100/30 dark:bg-blue-900/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex-1 min-w-0 pr-2 flex items-center gap-3">
          <button
            type="button"
            onClick={handleHomeRefresh}
            disabled={isRefreshing}
            title="Home / Refresh Dashboard"
            aria-label="Home / Refresh Dashboard"
            className="p-1 -ml-1 rounded-2xl hover:bg-blue-50 dark:hover:bg-slate-800/80 transition-all hover:scale-105 active:scale-95 cursor-pointer shrink-0 group focus:outline-none focus:ring-2 focus:ring-blue-500/30 flex items-center justify-center"
          >
            <AbfmShield className={`w-9 h-9 sm:w-10 sm:h-10 text-blue-600 dark:text-blue-500 transition-all ${isRefreshing ? 'animate-spin' : 'group-hover:rotate-6'}`} />
          </button>
          <div className="min-w-0">
            <h2 
              onClick={handleHomeRefresh}
              className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight truncate cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors select-none"
              title="Home / Refresh Dashboard"
            >
              FMC Board Review App
            </h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mt-2">
            <p className="text-slate-500 dark:text-slate-400 font-bold text-[10px] md:text-xs tracking-wide uppercase opacity-60 truncate">
              Ascension St. Vincent's FM Residency · {formatDisplayName(profile?.full_name) !== 'Unknown' ? formatDisplayName(profile?.full_name) : user.email}
            </p>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-slate-700 dark:text-slate-200 text-xs shadow-sm outline-none focus:ring-2 focus:ring-blue-500/20 self-start sm:self-auto"
            >
              <option value={0}>All Time (YoY Trend)</option>
              {getAvailableAcademicYears().map(year => (
                <option key={year} value={year}>{formatAcademicYear(year)}</option>
              ))}
            </select>
          </div>
          </div>
        </div>
        <div className="flex items-center gap-1 sm:gap-2 relative z-20 shrink-0">
          <button
            onClick={() => setShowSearchModal(true)}
            className="p-2 text-slate-400 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            title="Search Question Bank"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowFlashcardsModal(true)}
            className="p-2 text-slate-400 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            title="In-App Flashcards (Leitner Micro-Learning)"
          >
            <Layers className="w-5 h-5" />
          </button>
          {isSuperAdmin && (
            <button
              onClick={() => onOpenAdmin()}
              className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors cursor-pointer"
              title="Admin Console"
            >
              <Lock className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={() => setShowSettings(true)}
            className="p-2 text-slate-400 dark:text-slate-300 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            title="Settings, Theme &amp; Shortcuts"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            onClick={onLogout}
            className="p-2 text-slate-400 hover:bg-red-50 hover:text-red-500 rounded-xl transition-colors cursor-pointer"
            title="Log Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* 2026 ABFM ITE Countdown Banner */}
      <IteCountdownBanner user={user} profile={profile} effectiveRole={effectiveRole} />

      {/* Onboarding Banner for New Users */}
      {!hasTakenDemo && !demoBannerDismissed && !mostRecentSession && !loading && (
        <div className="mb-6 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4 relative overflow-hidden animate-fade-in">
          <div className="flex items-start gap-3 flex-1 min-w-0 pr-8 md:pr-0">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/60 rounded-xl shrink-0">
              <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-blue-900 dark:text-blue-100 mb-0.5">
                Welcome to the FMC Board Review App!
              </h3>
              <p className="text-blue-700 dark:text-blue-300 text-sm font-medium pr-2">
                We recommend taking the Demo Quiz first to get familiar with the interface, tools, and question formats. It's only 3 questions and won't affect your stats.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto justify-end shrink-0">
            <button
              onClick={() => {
                const demoBlock = blocks.find(b => b.block_type === 'demo' || b.title === 'Demo Quiz');
                if (demoBlock) {
                  onStartQuiz({ topic: demoBlock.title, quizId: demoBlock.id, count: 3 });
                } else {
                  onStartQuiz({ topic: 'Demo Quiz', count: 3 });
                }
              }}
              className="shrink-0 whitespace-nowrap bg-blue-600 text-white hover:bg-blue-700 px-5 py-2.5 rounded-lg font-bold shadow-sm transition-all flex items-center gap-2 text-sm"
            >
              Take Demo Quiz <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setDemoBannerDismissed(true);
                try {
                  localStorage.setItem(`fmc_demo_banner_dismissed_${user.id}`, 'true');
                } catch {}
              }}
              className="p-2 text-blue-400 hover:text-blue-700 dark:hover:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded-lg transition-colors"
              title="Dismiss banner"
              aria-label="Dismiss banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TOP ROW: 3 Compact Square-Styled Blocks (QOTD, Quiz Builder, Resume Block / Active Jump) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            
            {/* Card 1: My Performance & Achievements */}
            <button
              onClick={() => setShowMyStats(true)}
              className="order-1 bg-gradient-to-br from-amber-500/15 via-yellow-500/10 to-amber-500/5 dark:from-amber-950/40 dark:to-yellow-950/30 border border-amber-300/80 dark:border-amber-800/60 rounded-2xl p-4 sm:p-5 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all group flex flex-col justify-between text-left relative overflow-hidden min-h-[170px] cursor-pointer"
            >
              <div className="absolute top-0 right-0 -mr-6 -mt-6 w-20 h-20 bg-amber-400/10 rounded-full blur-xl pointer-events-none group-hover:scale-110 transition-transform duration-700" />
              <div className="relative z-10 w-full">
                <div className="flex items-center justify-between gap-2 mb-2 w-full">
                  <span className="font-black text-sm sm:text-base flex items-center gap-1.5 text-amber-950 dark:text-amber-100">
                    <div className="p-1.5 bg-gradient-to-tr from-amber-500 to-yellow-400 text-slate-900 rounded-lg group-hover:rotate-6 transition-transform shadow-xs">
                      <Trophy className="w-3.5 h-3.5 text-slate-950" />
                    </div>
                    Performance
                  </span>
                  {residentReadiness ? (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 border ${
                      residentReadiness.status === 'Board Ready'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                        : residentReadiness.status === 'Needs Attention'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                        : residentReadiness.status === 'At Risk'
                        ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-300 dark:border-red-700'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}>
                      {residentReadiness.status}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 rounded-full text-[10px] font-bold">
                      {totalPoints} AP
                    </span>
                  )}
                </div>

                <p className="text-xs font-bold text-amber-900/90 dark:text-amber-200/90 mb-1">
                  {totalPoints} Academic Points{myRank && myRank > 5 ? ` · Rank #${myRank}` : ''}
                </p>

                {myRank !== null && myRank <= 5 && (
                  <div className="mb-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-200/80 dark:bg-amber-900/60 text-amber-950 dark:text-amber-100 border border-amber-300 dark:border-amber-700/70">
                      <span>{myRank === 1 ? '🥇' : myRank === 2 ? '🥈' : myRank === 3 ? '🥉' : '🏆'}</span>
                      <span>#{myRank} on Leaderboard</span>
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-amber-800/80 dark:text-amber-300/80 font-medium">
                  {userStreak?.current_qotd_streak > 0 && <span>🔥 {userStreak.current_qotd_streak}d streak</span>}
                  {userStreak?.current_block_streak > 0 && <span>⚡ {userStreak.current_block_streak} blk</span>}
                  {userBadges.length > 0 && <span>• {userBadges.length} badges</span>}
                  {!userStreak?.current_qotd_streak && !userStreak?.current_block_streak && userBadges.length === 0 && (
                    <span>Stats, badges &amp; history</span>
                  )}
                </div>
              </div>

              <div className="relative z-10 flex items-center gap-1 text-xs font-black text-amber-800 dark:text-amber-300 group-hover:translate-x-0.5 transition-transform mt-auto">
                <span>View Performance &amp; Badges</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </button>

            {/* Block 2: Question of the Day */}
            <div className="order-2 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl p-4 sm:p-5 text-white shadow-md relative overflow-hidden flex flex-col justify-between hover:-translate-y-0.5 transition-all group min-h-[170px]">
              <div className="absolute top-0 right-0 -mr-8 -mt-8 w-24 h-24 bg-white/10 rounded-full blur-xl pointer-events-none group-hover:scale-110 transition-transform duration-700" />
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-black text-sm sm:text-base flex items-center gap-1.5 text-white">
                    <Sparkles className="w-4 h-4 text-yellow-300" />
                    QOTD
                  </span>
                  <div className="flex items-center gap-1.5">
                    {userStreak?.current_qotd_streak > 0 && (
                      <span className="px-2 py-0.5 bg-white/20 backdrop-blur-sm rounded-full text-[10px] font-black text-amber-200 flex items-center gap-0.5">
                        🔥 {userStreak.current_qotd_streak}d
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowStreakSaverModal(true)}
                      className="px-2 py-0.5 bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-full text-[10px] font-black text-amber-200 flex items-center gap-1 transition-colors cursor-pointer"
                      title="Streak Saver"
                    >
                      <Shield className="w-3 h-3 text-amber-300" />
                      <span>Saver ({streakSaverStatus?.savesRemaining ?? 3}/3)</span>
                    </button>
                  </div>
                </div>

                {streakSaverStatus?.isStreakBroken && streakSaverStatus?.savesRemaining > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowStreakSaverModal(true)}
                    className="w-full mb-2 p-2 bg-amber-400/25 hover:bg-amber-400/35 rounded-xl border border-amber-300/40 text-left flex items-center justify-between gap-2 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm">🛡️</span>
                      <span className="font-bold text-[11px] text-amber-200 truncate">
                        Streak broken ({streakSaverStatus.brokenStreakLength}d)! Restore now
                      </span>
                    </div>
                    <span className="text-[10px] font-black text-amber-200 group-hover:translate-x-0.5 transition-transform shrink-0">
                      Save →
                    </span>
                  </button>
                )}

                <p className="text-indigo-100 text-xs line-clamp-2 mb-3 leading-snug">
                  {qotdQuestion ? (
                    qotdAttempt || pastNoon ? (
                      qotdAttempt ? (
                        pastNoon
                          ? qotdStats && qotdStats.total > 0
                            ? `${qotdStats.total} answered · ${Math.round((qotdStats.correct / qotdStats.total) * 100)}% correct`
                            : 'Results and stats are now available!'
                          : 'Answer saved. Stats at 12:30 PM!'
                      ) : (
                        qotdStats && qotdStats.total > 0
                          ? `Missed today's QOTD (${Math.round((qotdStats.correct / qotdStats.total) * 100)}% correct).`
                          : "Missed today's QOTD. Answer available."
                      )
                    ) : (
                      'A new high-yield board review question is ready.'
                    )
                  ) : (
                    'Enjoy your weekend! No QOTD scheduled today.'
                  )}
                </p>
              </div>

              <div className="relative z-10 flex items-center gap-1.5 mt-auto">
                {qotdQuestion ? (
                  qotdAttempt || pastNoon ? (
                    <>
                      <button
                        onClick={() => onStartQuiz({ 
                          isQotd: true, 
                          qotdQuestion, 
                          topic: 'Question of the Day', 
                          isQotdCompleted: true, 
                          qotdAttempt: qotdAttempt || { is_skipped: true } 
                        })}
                        className="flex-1 py-2 bg-white/20 hover:bg-white/30 text-white rounded-xl font-bold transition-all text-xs backdrop-blur-sm border border-white/20 text-center truncate"
                      >
                        {qotdAttempt ? (pastNoon ? 'Results' : 'Review') : 'Answer'}
                      </button>
                      <button
                        onClick={() => setShowQotdHistoryModal(true)}
                        className="px-2.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold transition-all text-xs backdrop-blur-sm border border-white/10 shrink-0"
                        title="Past QOTDs"
                      >
                        <Calendar className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => onStartQuiz({ isQotd: true, qotdQuestion, topic: 'Question of the Day', count: 1 })}
                        className="flex-1 py-2 bg-white text-indigo-600 rounded-xl font-black transition-all hover:scale-[1.02] active:scale-95 shadow-sm flex items-center justify-center gap-1 text-xs"
                      >
                        Take QOTD <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setShowQotdHistoryModal(true)}
                        className="px-2.5 py-2 bg-white/20 hover:bg-white/30 text-white rounded-xl font-bold transition-all text-xs backdrop-blur-sm border border-white/20 shrink-0"
                        title="Past QOTDs"
                      >
                        <Calendar className="w-4 h-4" />
                      </button>
                    </>
                  )
                ) : (
                  <button
                    onClick={() => setShowQotdHistoryModal(true)}
                    className="w-full py-2 bg-white text-indigo-600 rounded-xl font-black transition-all hover:scale-[1.02] active:scale-95 shadow-sm flex items-center justify-center gap-1.5 text-xs"
                  >
                    <Calendar className="w-3.5 h-3.5" /> Past QOTDs
                  </button>
                )}
              </div>
            </div>

            {/* Block 2: Quiz Builder */}
            <button
              onClick={onOpenBuilder}
              className="order-3 bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/40 dark:to-blue-950/30 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/50 rounded-2xl p-4 sm:p-5 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all group flex flex-col justify-between text-left relative overflow-hidden min-h-[170px]"
            >
              <div className="flex items-center justify-between gap-2 mb-2 w-full">
                <span className="font-black text-sm sm:text-base flex items-center gap-1.5 text-indigo-900 dark:text-indigo-100">
                  <div className="p-1.5 bg-indigo-600 text-white rounded-lg group-hover:rotate-6 transition-transform">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  Quiz Builder
                </span>
                <span className="px-2 py-0.5 bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-full text-[10px] font-bold">
                  Custom
                </span>
              </div>

              <p className="text-xs text-indigo-600/80 dark:text-indigo-400/80 font-medium line-clamp-2 mb-3">
                Target weak areas, filter by difficulty, or start a mixed review quiz.
              </p>

              <div className="flex items-center gap-1 text-xs font-black text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform mt-auto">
                Launch Builder <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </button>

            {/* Block 3: Resume Saved Block or Active Curriculum Jump */}
            {mostRecentSession ? (
              <div
                onClick={() => {
                  const matchedBlock = blocks.find(b => b.title === mostRecentSession.topic || b.id === mostRecentSession.quiz_id);
                  onStartQuiz({
                    topic: mostRecentSession.topic,
                    quizId: mostRecentSession.quiz_id || matchedBlock?.id,
                    count: 40,
                  });
                }}
                className="order-4 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-100 rounded-2xl p-4 sm:p-5 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all group flex flex-col justify-between text-left relative overflow-hidden min-h-[170px] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5 mb-2 w-full">
                  <span className="font-black text-sm sm:text-base flex items-center gap-1.5 text-amber-900 dark:text-amber-100 shrink-0">
                    <div className="p-1.5 bg-amber-500 text-white rounded-lg group-hover:scale-110 transition-transform">
                      <PlayCircle className="w-3.5 h-3.5" />
                    </div>
                    <span>Resume Block</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-2 py-0.5 bg-amber-200/80 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 rounded-full text-[10px] font-bold whitespace-nowrap">
                      In Progress
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAbandonSession(mostRecentSession.id, mostRecentSession.topic);
                      }}
                      className="w-5 h-5 flex items-center justify-center bg-amber-200/80 hover:bg-red-500 hover:text-white dark:bg-amber-900/70 dark:hover:bg-red-600 text-amber-800 dark:text-amber-200 rounded-full text-[10px] font-black transition-colors shrink-0"
                      title="Abandon quiz and start fresh"
                      aria-label="Abandon quiz and start fresh"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <p className="text-xs text-amber-800/80 dark:text-amber-300/80 font-medium truncate mb-3" title={mostRecentSession.topic}>
                  {mostRecentSession.topic} · Q{(mostRecentSession.current_index || 0) + 1}
                </p>

                <div className="flex items-center justify-between mt-auto">
                  <div className="flex items-center gap-1 text-xs font-black text-amber-700 dark:text-amber-300 group-hover:translate-x-0.5 transition-transform">
                    Continue Block <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAbandonSession(mostRecentSession.id, mostRecentSession.topic);
                    }}
                    className="text-[10px] font-bold text-amber-700/80 dark:text-amber-400/80 hover:text-red-600 dark:hover:text-red-400 hover:underline transition-colors"
                  >
                    Reset & Start Over
                  </button>
                </div>
              </div>
            ) : currentBlock ? (() => {
              const currentHasFixedSet = currentBlock.question_ids && currentBlock.question_ids.length > 0;
              const currentDisplayCount = currentHasFixedSet
                ? currentBlock.question_ids!.length
                : (currentBlock.question_count || 40);
              return (
              <button
                onClick={() => onStartQuiz({
                  topic: currentBlock.title,
                  quizId: currentBlock.id,
                  questionIds: currentHasFixedSet ? currentBlock.question_ids : undefined,
                  categories: !currentHasFixedSet && currentBlock.category_filters && currentBlock.category_filters.length > 0 ? currentBlock.category_filters : undefined,
                  keywords: !currentHasFixedSet && currentBlock.keyword_filters && currentBlock.keyword_filters.length > 0 ? currentBlock.keyword_filters : undefined,
                  count: currentDisplayCount,
                })}
                className="order-4 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-100 rounded-2xl p-4 sm:p-5 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-all group flex flex-col justify-between text-left relative overflow-hidden min-h-[170px]"
              >
                <div className="flex items-center justify-between gap-2 mb-2 w-full">
                  <span className="font-black text-sm sm:text-base flex items-center gap-1.5 text-emerald-900 dark:text-emerald-100">
                    <div className="p-1.5 bg-emerald-600 text-white rounded-lg group-hover:scale-110 transition-transform">
                      <BookOpen className="w-3.5 h-3.5" />
                    </div>
                    Active Block
                  </span>
                  <span className="px-2 py-0.5 bg-emerald-200/80 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 rounded-full text-[10px] font-bold">
                    Scheduled
                  </span>
                </div>

                <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 font-medium truncate mb-3" title={currentBlock.title}>
                  {currentBlock.title}
                </p>

                <div className="flex items-center gap-1 text-xs font-black text-emerald-700 dark:text-emerald-300 group-hover:translate-x-0.5 transition-transform mt-auto">
                  Start Block <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </button>
              );
            })() : (
              <div className="order-4 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-800/50 dark:to-slate-900/50 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col justify-between text-left min-h-[170px]">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-black text-sm sm:text-base flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                    <CheckCircle className="w-4 h-4 text-emerald-500" />
                    Up to Date
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-3">
                  No paused sessions. All submitted quizzes are saved.
                </p>
                <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 mt-auto">
                  Ready for review
                </span>
              </div>
            )}
          </div>

      {/* Two-column body */}
      <div className="flex flex-col md:flex-row gap-6">

        {/* LEFT SIDEBAR */}
        <div className="hidden md:flex md:w-[340px] lg:w-[360px] flex-col gap-4 shrink-0">
          {activeLeaderboard.length > 0 && (
            <LeaderboardWidget
              data={activeLeaderboard}
              myEmail={user.email}
              challengeData={challengeData}
              onOpenChallenge={() => setShowChallengeModal(true)}
              showGraduates={showGraduatesLeaderboard}
              onToggleGraduates={() => setShowGraduatesLeaderboard(prev => !prev)}
              myPgy={profile?.pgy}
              onClassClick={(pgy) => setSelectedYoyClass(pgy)}
            />
          )}
        </div>

        {/* RIGHT MAIN */}
        <div className="flex-1 flex flex-col min-w-0">
          
          {/* MOBILE ONLY: Standings Button */}
          <div className="mb-4 md:hidden">
            <button
              onClick={() => setShowLeaderboardModal(true)}
              className="w-full p-3 bg-gradient-to-r from-blue-500/10 via-purple-500/10 to-blue-500/10 dark:from-blue-950/40 dark:via-purple-950/40 dark:to-blue-950/40 border border-blue-200/80 dark:border-blue-800/50 rounded-2xl flex items-center justify-between text-left group shadow-xs cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white flex items-center justify-center shadow-xs">
                  <Trophy className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-xs font-black text-slate-800 dark:text-slate-100">Program Leaderboards</div>
                  <div className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                    {myRank ? `Your Rank: #${myRank}` : 'Standings'} · Class &amp; $150 Challenge
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>

          {/* Advisee Hub for Faculty and Admins (Moved Below Top 3 Blocks, Default Collapsed) */}
          {isSuperAdmin && (
            <AdviseeQuickAccessCard
              user={user}
              profile={profile}
              selectedYear={selectedYear}
              onOpenAdmin={onOpenAdmin}
              currentBlock={currentBlock}
            />
          )}

          {/* Assigned Quizzes (Row below Advisee Hub) */}
          {data?.assignedQuizzes && data.assignedQuizzes.length > 0 && (
            <div className="space-y-3 mb-4">
              {data.assignedQuizzes.map((aq: AssignedQuiz) => (
                <button
                  key={aq.id}
                  onClick={() => {
                    onStartQuiz({
                      topic: aq.title || 'Assigned Quiz',
                      quizId: `assigned-${aq.id}`,
                      questionIds: aq.question_ids,
                      count: aq.question_ids.length,
                      timerEnabled: true,
                    });
                  }}
                  className="w-full text-left p-3.5 sm:p-4 bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-950/30 dark:to-pink-950/20 border border-purple-200 dark:border-purple-900/40 rounded-2xl flex items-center gap-3.5 hover:-translate-y-0.5 hover:shadow-md transition-all group relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 bg-purple-500 text-white text-[9px] font-black px-2.5 py-0.5 rounded-bl-lg uppercase tracking-wider">Assigned</div>
                  <Sparkles className="w-5 h-5 shrink-0 text-purple-500" />
                  <div className="text-left flex-1 min-w-0 pr-14">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-sm sm:text-base text-purple-900 dark:text-purple-100">{aq.title}</p>
                      <span className="px-2 py-0.5 bg-purple-200/70 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 text-[10px] font-bold rounded">Practice (0 AP)</span>
                    </div>
                    <p className="text-xs font-medium text-purple-600 dark:text-purple-400 opacity-80 truncate mt-0.5">
                      {aq.question_ids?.length} Questions • Assigned by your advisor • Practice &amp; Remediation
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Active Block Advisor Meeting Self-Check (Condensed Strip) */}
          {currentBlock && effectiveRole !== 'faculty' && effectiveRole !== 'admin' && (
            <div className={`mb-4 px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-3 text-xs transition-all ${
              advisorMeetingCompleted
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                : 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/40 text-blue-900 dark:text-blue-200'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                {advisorMeetingCompleted ? (
                  <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Users className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
                <span className="font-bold truncate">
                  {currentBlock.title} — Advisor Meeting:
                </span>
                <span className="text-[11px] opacity-80 truncate hidden sm:inline">
                  {advisorMeetingCompleted ? 'Completed (+1 Attendance Pt)' : 'Mark completed to earn attendance point'}
                </span>
              </div>
              <div className="shrink-0">
                {!advisorMeetingCompleted ? (
                  <button
                    onClick={handleClaimAdvisorMeeting}
                    disabled={claimingAdvisorMeeting}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 transition-all shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {claimingAdvisorMeeting ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                    Mark Complete
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                    Done ✅
                  </span>
                )}
              </div>
            </div>
          )}


          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest text-xs">Board Review Blocks</h3>
              <button
                onClick={() => setShowFlashcardsModal(true)}
                className="px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1 border border-indigo-200 dark:border-indigo-800/80 shadow-2xs cursor-pointer"
                title="Launch In-App Flashcards (Leitner Micro-Learning)"
              >
                <Layers className="w-3 h-3" />
                <span>Flashcards</span>
              </button>
            </div>
            {blocks.length > 1 && (
              <select
                value={blockSort}
                onChange={e => changeBlockSort(e.target.value as 'curriculum' | 'name' | 'status')}
                className="text-[11px] font-bold text-slate-500 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                title="Sort blocks"
              >
                <option value="curriculum">Curriculum order</option>
                <option value="dueDate">Due Date (Earliest first)</option>
                <option value="inProgress">In Progress first</option>
                <option value="status">Unfinished first</option>
                <option value="name">Name (A–Z)</option>
              </select>
            )}
          </div>

          {fetchError ? (
            <div className="bg-red-50 border border-red-100 rounded-xl p-4 my-4">
              <p className="text-sm font-bold text-red-600 mb-1">Network Error</p>
              <p className="text-xs text-red-500">{fetchError}</p>
              <button onClick={() => window.location.reload()} className="mt-2 text-xs font-bold text-red-600 hover:underline">Retry</button>
            </div>
          ) : loading && blocks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 opacity-50">
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin mb-3" />
              <p className="text-slate-500 text-sm font-medium tracking-wide uppercase">Syncing Dashboard...</p>
            </div>
          ) : blocks.length === 0 ? (
            <p className="text-center py-6 text-slate-400 text-sm italic">No blocks available.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {[...blocks].sort((a, b) => {
                if (blockSort === 'name') return (a.title || '').localeCompare(b.title || '', undefined, { sensitivity: 'base' });
                if (blockSort === 'inProgress') {
                  const sA = !!getSessionForBlock(a.title);
                  const sB = !!getSessionForBlock(b.title);
                  if (sA !== sB) return Number(sB) - Number(sA);
                }
                if (blockSort === 'dueDate') {
                  const schA = (data?.blockSchedule || []).find(s => s.block_id === a.id);
                  const schB = (data?.blockSchedule || []).find(s => s.block_id === b.id);
                  const dateA = schA?.end_date || '9999-12-31';
                  const dateB = schB?.end_date || '9999-12-31';
                  const cmp = dateA.localeCompare(dateB);
                  if (cmp !== 0) return cmp;
                }
                if (blockSort === 'status') {
                  const rA = bestResultByTopic.get(a.title); const rB = bestResultByTopic.get(b.title);
                  const isDemoA = a.block_type === 'demo' || (a.title || '').toLowerCase().includes('demo');
                  const isDemoB = b.block_type === 'demo' || (b.title || '').toLowerCase().includes('demo');
                  const doneA = isDemoA ? hasTakenDemo : !!rA && ((rA.academic_points || 0) > 0 || rA.timing_status != null);
                  const doneB = isDemoB ? hasTakenDemo : !!rB && ((rB.academic_points || 0) > 0 || rB.timing_status != null);
                  return Number(doneA) - Number(doneB);
                }
                return 0; // 'curriculum' — keep server order (by sort_order)
              }).map(block => {
                const result = bestResultByTopic.get(block.title);
                const titleLc = (block.title || '').toLowerCase();
                const isDemoBlock = block.block_type === 'demo' || titleLc.includes('demo');
                const isCompleted = isDemoBlock 
                  ? hasTakenDemo 
                  : !!result && ((result.academic_points || 0) > 0 || result.timing_status != null);
                // Sprint 5: prefer the fixed assigned question set so every resident sees the
                // same questions (order is still randomized client-side in QuizEngine).
                // Falls back to category filters for legacy/uninitialized blocks.
                const hasFixedSet = block.question_ids && block.question_ids.length > 0;
                const displayCount = hasFixedSet
                  ? block.question_ids.length
                  : (block.question_count || 40);

                const activeSession = getSessionForBlock(block.title);
                const hasResume = !!activeSession;

                // Themed block icon: green check when done, otherwise by type —
                // play = demo, gem = bonus, open book = standard board-review block.
                const isBonusBlock = block.block_type === 'bonus' || titleLc.includes('bonus');
                const BlockIcon = isCompleted ? CheckCircle : isDemoBlock ? PlayCircle : isBonusBlock ? Gem : BookOpen;
                
                const blockIconBadge = isCompleted 
                    ? 'bg-green-50 dark:bg-emerald-950/50 text-green-600 dark:text-emerald-400'
                    : hasResume
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                    : isDemoBlock
                    ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400'
                    : isBonusBlock
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400'
                    : 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400';
                const sched = (data?.blockSchedule || []).find((s: any) => s.block_id === block.id);
                const endDate = sched?.end_date ? String(sched.end_date).slice(0, 10) : '';
                const todayStr = getTodayDateString();
                const isOverdue = !isCompleted && !isDemoBlock && !isBonusBlock && endDate !== '' && endDate < todayStr;
                const isBonusCompleted = isCompleted && (isBonusBlock || result?.timing_status === 'Bonus');
                const isLateCompleted = isCompleted && !isBonusCompleted && (result?.timing_status === 'Late' || (result?.academic_points === 1 && result?.timing_status !== 'Manual'));
                const isEarlyCompleted = isCompleted && !isBonusCompleted && result?.timing_status === 'Early';
                const isOnTimeCompleted = isCompleted && !isBonusCompleted && (result?.timing_status === 'On Time' || (isDemoBlock && hasTakenDemo) || (!isEarlyCompleted && !isLateCompleted));

                return (
                  <div
                    key={block.id}
                    onClick={() => onStartQuiz({
                      topic: block.title,
                      quizId: block.id,
                      questionIds: hasFixedSet ? block.question_ids : undefined,
                      categories: !hasFixedSet && block.category_filters && block.category_filters.length > 0 ? block.category_filters : undefined,
                      keywords: !hasFixedSet && block.keyword_filters && block.keyword_filters.length > 0 ? block.keyword_filters : undefined,
                      count: displayCount,
                    })}
                    className="shrink-0 p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl flex justify-between items-center cursor-pointer hover:-translate-y-1 hover:shadow-lg transition-all duration-300 group relative overflow-hidden ring-1 ring-slate-200/50 dark:ring-slate-800/80 hover:ring-blue-400 dark:hover:ring-blue-500"
                  >
                    {hasResume && !isCompleted && activeSession && (
                      <div className="absolute top-0 right-0 flex items-center bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 font-black text-[10px] rounded-bl-xl shadow-sm border-b border-l border-amber-200 dark:border-amber-900/50 overflow-hidden z-10">
                        <span className="px-2 py-0.5">In Progress</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAbandonSession(activeSession.id, block.title);
                          }}
                          className="px-1.5 py-0.5 hover:bg-red-500 hover:text-white dark:hover:bg-red-600 border-l border-amber-200 dark:border-amber-900/50 transition-colors"
                          title="Abandon quiz and start fresh"
                          aria-label="Abandon quiz and start fresh"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                    <div className="flex gap-3 items-center min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6 ${blockIconBadge}`}>
                        <BlockIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-base text-slate-800 dark:text-slate-100 truncate flex items-center gap-2">
                          {block.title}
                          {isBonusCompleted ? (
                            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-900/50 uppercase tracking-wider shrink-0 font-bold">
                              ⚡ Bonus (+2 AP)
                            </span>
                          ) : !isCompleted && isBonusBlock ? (
                            <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 px-1.5 py-0.5 rounded-full border border-indigo-200/80 dark:border-indigo-900/50 uppercase tracking-wider shrink-0 font-bold">
                              ⚡ Bonus · +2 AP
                            </span>
                          ) : isEarlyCompleted ? (
                            <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-900/50 uppercase tracking-wider shrink-0 font-bold">
                              🚀 Early
                            </span>
                          ) : isOnTimeCompleted ? (
                            <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-900/50 uppercase tracking-wider shrink-0 font-bold">
                              ✓ On Time
                            </span>
                          ) : isLateCompleted ? (
                            <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 uppercase tracking-wider shrink-0 font-bold">
                              Done (Late)
                            </span>
                          ) : isOverdue ? (
                            <span className="text-[10px] bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 px-1.5 py-0.5 rounded-full border border-red-200 dark:border-red-900/50 uppercase tracking-wider shrink-0 font-bold">
                              ⏰ Late
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-slate-400 font-medium">
                          {result ? `${displayCount} Questions` : `${displayCount} Questions`}
                          {isBonusBlock && !hasResume && (
                            <span className="ml-1.5 text-indigo-500 dark:text-indigo-400 font-semibold">
                              • Optional High-ROI Review
                            </span>
                          )}
                          {!isCompleted && hasResume && (
                            <span className="ml-2 text-amber-600 dark:text-amber-400 font-bold">
                              • In Progress (Q{(activeSession.current_index || 0) + 1}/{displayCount})
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {isCompleted && result && result.percentage != null && (
                        <div className="flex flex-col items-end gap-1">
                          <div className="w-16 sm:w-24 md:w-28 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200/50 dark:border-slate-700/50">
                            <div
                              className={`h-full transition-all rounded-full ${
                                (result.percentage || 0) >= 70
                                  ? 'bg-emerald-500'
                                  : (result.percentage || 0) >= 60
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                              }`}
                              style={{ width: `${Math.max(0, Math.min(100, result.percentage || 0))}%` }}
                            />
                          </div>
                          <span className={`text-[10px] font-black ${
                            (result.percentage || 0) >= 70
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : (result.percentage || 0) >= 60
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}>
                            Best: {(result.percentage || 0).toFixed(1)}%
                          </span>
                        </div>
                      )}
                      <ChevronRight className="w-5 h-5 text-slate-300 dark:text-slate-600 group-hover:text-blue-500 dark:group-hover:text-blue-400 shrink-0" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {showAchievements && (
        <AchievementsModal
          userBadges={userBadges}
          onClose={() => setShowAchievements(false)}
        />
      )}

      {showSettings && (
        <ProfileSettings
          user={user}
          profile={profile}
          onClose={() => setShowSettings(false)}
          onProfileUpdate={(updated) => {
            setShowSettings(false);
            onProfileUpdate(updated);
          }}
          onOpenInstallApp={() => setShowInstallApp(true)}
          onLogout={onLogout}
        />
      )}

      {showMyStats && (
        <MyStatsModal
          onClose={() => setShowMyStats(false)}
          profile={profile}
          userEmail={user.email}
          userId={user.id}
          avgPct={avgPct}
          blocksCompleted={blocksCompleted}
          totalPoints={totalPoints}
          myResults={myResults}
          leaderboard={leaderboard}
          userBadges={userBadges}
          userStreak={userStreak}
          selectedYear={selectedYear}
          onYearChange={(year: number) => setSelectedYear(year)}
          attendanceList={data?.attendance || []}
          blocks={data?.blocks || []}
          blockSchedule={data?.blockSchedule || []}
          onStartQuiz={onStartQuiz}
          onOpenBuilder={onOpenBuilder}
        />
      )}

      {showQotdHistoryModal && (
        <ErrorBoundary onReset={() => setShowQotdHistoryModal(false)} fallbackMessage="QOTD History encountered an error.">
          <QotdHistoryModal onClose={() => setShowQotdHistoryModal(false)} userId={user.id} />
        </ErrorBoundary>
      )}

      {showStreakSaverModal && streakSaverStatus && (
        <ErrorBoundary onReset={() => setShowStreakSaverModal(false)} fallbackMessage="Streak Saver encountered an error.">
          <StreakSaverModal
            status={streakSaverStatus}
            onClose={() => setShowStreakSaverModal(false)}
            onStartChallenge={async () => {
              setShowStreakSaverModal(false);
              const qs = await getStreakSaverQuestions(
                streakSaverStatus.nextSaveQuestionCount,
                streakSaverStatus.mostRecentYear
              );
              onStartQuiz({
                topic: 'Streak Saver',
                questionIds: qs.map(q => q.id),
                count: streakSaverStatus.nextSaveQuestionCount,
                isStreakSaver: true,
                streakSaverMeta: streakSaverStatus,
                forceNew: true,
              });
            }}
          />
        </ErrorBoundary>
      )}

      {selectedYoyClass && (
        <ErrorBoundary onReset={() => setSelectedYoyClass(null)} fallbackMessage="Class YoY report encountered an error.">
          <ClassYoyModal 
            selectedClass={selectedYoyClass}
            leaderboardData={leaderboard}
            onClose={() => setSelectedYoyClass(null)}
          />
        </ErrorBoundary>
      )}

      {showChallengeModal && (
        <ErrorBoundary onReset={() => setShowChallengeModal(false)} fallbackMessage="DoorDash Challenge encountered an error.">
          <ChallengeModal
            isOpen={showChallengeModal}
            onClose={() => setShowChallengeModal(false)}
            user={user}
            profile={profile}
            academicYear={selectedYear}
            onStartQuiz={onStartQuiz}
          />
        </ErrorBoundary>
      )}

      <ForcePasswordChangeModal
        isOpen={mustResetPassword}
        onSuccess={() => setMustResetPassword(false)}
      />

      {/* Mobile Leaderboard Modal */}
      {showLeaderboardModal && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4 animate-fade-in"
          onClick={() => setShowLeaderboardModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md max-h-[85vh] flex flex-col shadow-2xl transition-colors overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 rounded-xl">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-800 dark:text-white">Leaderboards</h2>
                  <p className="text-xs font-bold text-slate-400 dark:text-slate-500">
                    {formatAcademicYear(selectedYear)} Standings
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowLeaderboardModal(false)}
                className="p-2 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="px-5 pt-3 pb-1 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 shrink-0">
              <button
                onClick={() => setLeaderboardModalTab('ap')}
                className={`pb-2 px-3 text-xs font-black border-b-2 transition-all cursor-pointer ${
                  leaderboardModalTab === 'ap'
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                    : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
              >
                🏆 Academic Points
              </button>
              <button
                onClick={() => setLeaderboardModalTab('challenge')}
                className={`pb-2 px-3 text-xs font-black border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                  leaderboardModalTab === 'challenge'
                    ? 'border-red-600 text-red-600 dark:text-red-400'
                    : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>DoorDash Challenge ($150)</span>
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 overflow-y-auto space-y-4">
              {leaderboardModalTab === 'ap' ? (
                <>
                  {userStreak && (userStreak.current_qotd_streak > 0 || userStreak.current_block_streak > 0) && (
                    <div className="grid grid-cols-2 gap-2">
                      {userStreak.current_qotd_streak > 0 && (
                        <div className="p-2.5 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 rounded-xl border border-orange-100 dark:border-orange-900/40 flex items-center gap-2">
                          <span className="text-lg">🔥</span>
                          <div className="min-w-0">
                            <div className="font-black text-xs truncate">{userStreak.current_qotd_streak}d Streak</div>
                            <div className="text-[9px] font-bold opacity-75 truncate">QOTD</div>
                          </div>
                        </div>
                      )}
                      {userStreak.current_block_streak > 0 && (
                        <div className="p-2.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded-xl border border-blue-100 dark:border-blue-900/40 flex items-center gap-2">
                          <span className="text-lg">⚡</span>
                          <div className="min-w-0">
                            <div className="font-black text-xs truncate">{userStreak.current_block_streak} Blk Streak</div>
                            <div className="text-[9px] font-bold opacity-75 truncate">On-Time</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activeLeaderboard.length > 0 ? (
                    <LeaderboardWidget
                      data={activeLeaderboard}
                      myEmail={user.email}
                      challengeData={challengeData}
                      onOpenChallenge={() => { setShowLeaderboardModal(false); setShowChallengeModal(true); }}
                      showGraduates={showGraduatesLeaderboard}
                      onToggleGraduates={() => setShowGraduatesLeaderboard(prev => !prev)}
                      myPgy={profile?.pgy}
                      onClassClick={(pgy) => {
                        setShowLeaderboardModal(false);
                        setSelectedYoyClass(pgy);
                      }}
                    />
                  ) : (
                    <p className="text-center py-6 text-slate-400 text-sm italic">No leaderboard data available.</p>
                  )}
                </>
              ) : (
                /* DoorDash Challenge Tab Content */
                <div className="space-y-4">
                  {/* Eligibility summary */}
                  <div className={`p-3.5 rounded-2xl border ${
                    isResidentEligibleForChallenge
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-100'
                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-100'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="text-base">{isResidentEligibleForChallenge ? '✅' : '⏳'}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-black">
                          {isResidentEligibleForChallenge ? 'You are Eligible to Win!' : 'Complete All Blocks to Qualify'}
                        </p>
                        <p className="text-[11px] opacity-90 mt-0.5">
                          {isResidentEligibleForChallenge
                            ? `You've completed all ${myTotalRequiredBlocks} required curriculum blocks!`
                            : `Completed ${myCompletedBlocksCount} of ${myTotalRequiredBlocks} blocks. Late blocks count for eligibility!`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 3 Categories: Top 3 */}
                  {challengeData ? (
                    <div className="space-y-3">
                      {/* APs */}
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-black text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                            🍔 Most Academic Points
                          </span>
                          <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 rounded-full text-[10px] font-black">
                            $50 Card
                          </span>
                        </div>
                        <div className="space-y-1">
                          {(challengeData.leaders.ap.top3Overall || []).map((r, i) => (
                            <div key={r.email} className="flex items-center justify-between text-xs py-1 px-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800">
                              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                                {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {r.name}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                <span className="font-black text-slate-900 dark:text-white">{r.totalAp} pts</span>
                                <span className="text-[10px]">{r.isEligible ? '✅' : '⏳'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* QOTD */}
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-black text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                            📅 Most Completed QOTDs
                          </span>
                          <span className="px-2 py-0.5 bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-200 rounded-full text-[10px] font-black">
                            $50 Card
                          </span>
                        </div>
                        <div className="space-y-1">
                          {(challengeData.leaders.qotd.top3Overall || []).map((r, i) => (
                            <div key={r.email} className="flex items-center justify-between text-xs py-1 px-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800">
                              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                                {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {r.name}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                <span className="font-black text-slate-900 dark:text-white">{r.qotdCompletedCount} Qs</span>
                                <span className="text-[10px]">{r.isEligible ? '✅' : '⏳'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Streak */}
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-black text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                            🔥 Longest Streak
                          </span>
                          <span className="px-2 py-0.5 bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-200 rounded-full text-[10px] font-black">
                            $50 Card
                          </span>
                        </div>
                        <div className="space-y-1">
                          {(challengeData.leaders.streak.top3Overall || []).map((r, i) => (
                            <div key={r.email} className="flex items-center justify-between text-xs py-1 px-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-800">
                              <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                                {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {r.name}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                <span className="font-black text-slate-900 dark:text-white">{r.longestStreak}d</span>
                                <span className="text-[10px]">{r.isEligible ? '✅' : '⏳'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-400 italic">
                      Loading challenge standings...
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setShowLeaderboardModal(false);
                      setShowChallengeModal(true);
                    }}
                    className="w-full py-2.5 bg-gradient-to-r from-red-600 to-rose-600 text-white rounded-xl text-xs font-black shadow-sm hover:opacity-95 transition-opacity flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>View Complete Challenge Rankings &amp; Rules</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showInstallApp && <InstallAppModal onClose={() => setShowInstallApp(false)} />}

      {showSearchModal && (
        <ErrorBoundary onReset={() => setShowSearchModal(false)} fallbackMessage="Question Search encountered an error.">
          <QuestionSearchModal
            isOpen={showSearchModal}
            onClose={() => setShowSearchModal(false)}
            userId={user.id}
            userEmail={user.email}
          />
        </ErrorBoundary>
      )}

      {showFlashcardsModal && (
        <ErrorBoundary onReset={() => setShowFlashcardsModal(false)} fallbackMessage="Flashcards encountered an error.">
          <FlashcardsModal
            isOpen={showFlashcardsModal}
            onClose={() => setShowFlashcardsModal(false)}
            userId={user.id}
            userEmail={user.email}
          />
        </ErrorBoundary>
      )}

      {/* New Badge Overlay Modal */}
      {recentBadges.length > 0 && (
        <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300" onClick={() => setRecentBadges([])}>
          <div className="bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-500" onClick={e => e.stopPropagation()}>
            <button onClick={() => setRecentBadges([])} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
              <X className="w-6 h-6" />
            </button>
            <h2 className="text-3xl font-black text-slate-800 dark:text-slate-100 mb-2">Achievement Unlocked!</h2>
            <p className="text-slate-500 dark:text-slate-400 font-medium mb-8">You've earned {recentBadges.length === 1 ? 'a new badge' : 'new badges'}!</p>
            
            <div className="space-y-4">
              {recentBadges.map((badge, idx) => (
                <div key={idx} className="flex flex-col items-center justify-center p-6 bg-gradient-to-b from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/30 border border-amber-200/50 dark:border-amber-900/40 rounded-2xl shadow-inner">
                  <div className="text-7xl mb-4 drop-shadow-md animate-bounce">{badge.icon || '🏆'}</div>
                  <h3 className="text-xl font-bold text-amber-900 dark:text-amber-200">{badge.name}</h3>
                  {badge.description && <p className="text-sm text-amber-700/80 dark:text-amber-300/80 mt-2 font-medium leading-relaxed">{badge.description}</p>}
                </div>
              ))}
            </div>
            
            <button onClick={() => setRecentBadges([])} className="mt-8 w-full py-4 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white rounded-2xl font-bold transition-all transform active:scale-95 shadow-lg flex justify-center items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              Awesome!
            </button>
          </div>
        </div>
      )}
    </main>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans flex flex-col text-slate-900 dark:text-slate-100 transition-colors">
      {renderTopicSelect()}
    </div>
  );
}

// === LEADERBOARD WIDGET (UNIFIED AP + CLASS + CHALLENGE) ===
function LeaderboardWidget({
  data,
  myEmail,
  challengeData,
  onOpenChallenge,
  showGraduates,
  onToggleGraduates,
  myPgy,
  onClassClick,
}: {
  data: LeaderboardEntry[];
  myEmail: string;
  challengeData?: ChallengeStandingsResponse | null;
  onOpenChallenge?: () => void;
  showGraduates?: boolean;
  onToggleGraduates?: () => void;
  myPgy?: string;
  onClassClick?: (pgy: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<'ap' | 'class' | 'challenge'>('ap');
  const top = data.slice(0, 5);
  const myEntry = data.find(d => d.email.toLowerCase() === myEmail?.toLowerCase());
  const myRank = myEntry ? data.findIndex(d => d.email === myEntry.email) + 1 : null;

  const classTotals = useMemo(() => {
    return data.reduce((acc, curr) => {
      if (!curr.pgy || curr.pgy === 'Faculty') return acc;
      if (!acc[curr.pgy]) acc[curr.pgy] = 0;
      acc[curr.pgy] += curr.totalPoints;
      return acc;
    }, {} as Record<string, number>);
  }, [data]);

  const classes = useMemo(() => {
    return Object.entries(classTotals)
      .map(([pgy, totalPoints]) => ({ pgy, totalPoints }))
      .sort((a, b) => b.totalPoints - a.totalPoints);
  }, [classTotals]);

  const myChallengeStanding = useMemo(() => {
    if (!challengeData || !myEmail) return null;
    return challengeData.standings.find(s => s.email.toLowerCase() === myEmail.toLowerCase()) || null;
  }, [challengeData, myEmail]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4 shadow-sm transition-colors">
      {/* Tab Switcher Header */}
      <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
          <button
            onClick={() => setActiveTab('ap')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'ap'
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            🏆 APs
          </button>
          <button
            onClick={() => setActiveTab('class')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'class'
                ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            🎓 Class
          </button>
          <button
            onClick={() => setActiveTab('challenge')}
            className={`px-2 py-1 rounded-lg text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'challenge'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-red-600 dark:text-red-400 hover:text-red-700'
            }`}
          >
            <Gift className="w-3 h-3" />
            <span>$150 Challenge</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {activeTab === 'ap' && myRank && (
            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">You: #{myRank}</span>
          )}
          {activeTab === 'challenge' && (
            myChallengeStanding ? (
              <span className={`text-[10px] font-black shrink-0 ${myChallengeStanding.isEligible ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {myChallengeStanding.isEligible ? 'Eligible ✅' : `${myChallengeStanding.completedBlocksCount}/${myChallengeStanding.totalRequiredBlocks} Blks`}
              </span>
            ) : challengeData ? (
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 shrink-0">
                {challengeData.eligibleCount > 0 ? `${challengeData.eligibleCount} Eligible ✅` : 'In Progress'}
              </span>
            ) : null
          )}
        </div>
      </div>

      {activeTab === 'class' ? (
        /* Class Leaderboard Tab Content */
        <div className="space-y-1">
          {classes.map((c, i) => {
            const isMyClass = c.pgy === myPgy;
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
            return (
              <button
                key={c.pgy}
                onClick={() => onClassClick && onClassClick(c.pgy)}
                className={`w-full text-left flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${isMyClass ? 'bg-purple-50/70 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50' : ''}`}
                title="Click to view Year-over-Year class performance comparison"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-slate-400 dark:text-slate-500 w-5 shrink-0">
                    {medal || `#${i + 1}`}
                  </span>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold truncate ${isMyClass ? 'text-purple-700 dark:text-purple-300' : 'text-slate-700 dark:text-slate-200'}`}>
                      {c.pgy}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                      {isMyClass ? 'Your Class' : 'Residents'}
                    </p>
                  </div>
                </div>
                <span className={`text-xs font-black shrink-0 ml-2 ${isMyClass ? 'text-purple-700 dark:text-purple-300' : 'text-slate-600 dark:text-slate-400'}`}>
                  {c.totalPoints} pts
                </span>
              </button>
            );
          })}
          {onToggleGraduates && (
            <button
              onClick={onToggleGraduates}
              className={`w-full mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                showGraduates
                  ? "text-purple-600 dark:text-purple-400"
                  : "text-slate-400 hover:text-slate-600 dark:text-slate-500"
              }`}
            >
              <span>🎓</span>
              <span>{showGraduates ? 'Hide Alumni / Graduates' : 'Include Alumni / Graduates'}</span>
            </button>
          )}
          {onClassClick && (
            <p className="text-[9px] text-center text-slate-400 dark:text-slate-500 pt-1">
              Tap any class to view YoY trends
            </p>
          )}
        </div>
      ) : activeTab === 'ap' ? (
        <>
          <div className="space-y-1">
            {top.map((r, i) => {
              const isMe = r.email.toLowerCase() === myEmail?.toLowerCase();
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
              return (
                <div
                  key={r.email}
                  className={`flex items-center justify-between py-1.5 px-2 rounded-lg transition-colors ${isMe ? 'bg-blue-50 dark:bg-blue-950/50' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-400 dark:text-slate-500 w-5 shrink-0">
                      {medal || `#${i + 1}`}
                    </span>
                    <div className="min-w-0">
                      <p className={`text-xs font-bold truncate ${isMe ? 'text-blue-700 dark:text-blue-300' : 'text-slate-700 dark:text-slate-200'}`}>
                        {formatDisplayName(r.name)}{r.isGraduated ? ' 🎓' : ''}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                        {r.pgy.replace('Class of ', "'")}
                      </p>
                    </div>
                  </div>
                  <span className={`text-xs font-black shrink-0 ml-2 ${isMe ? 'text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-400'}`}>
                    {r.totalPoints} pts
                  </span>
                </div>
              );
            })}
          </div>

          {onToggleGraduates && (
            <button
              onClick={onToggleGraduates}
              className={`w-full mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                showGraduates
                  ? "text-purple-600 dark:text-purple-400"
                  : "text-slate-400 hover:text-slate-600 dark:text-slate-500"
              }`}
            >
              <span>🎓</span>
              <span>{showGraduates ? 'Hide Alumni / Graduates' : 'Include Alumni / Graduates'}</span>
            </button>
          )}
        </>
      ) : (
        /* $50 Challenge View */
        <div className="space-y-2">
          {/* Category 1: APs */}
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-800 dark:text-slate-200">
              <span className="flex items-center gap-1">🍔 Most APs</span>
              <span className="font-black text-amber-600 dark:text-amber-400">$50 Card</span>
            </div>
            {challengeData?.leaders.ap.eligible ? (
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                  🥇 {challengeData.leaders.ap.eligible.name}
                </span>
                <span className="font-black text-slate-900 dark:text-white shrink-0 ml-1.5 text-[11px]">
                  {challengeData.leaders.ap.eligible.totalAp} pts
                </span>
              </div>
            ) : challengeData?.leaders.ap.overall ? (
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 truncate" title={`${challengeData.leaders.ap.overall.completedBlocksCount}/${challengeData.leaders.ap.overall.totalRequiredBlocks} blocks completed`}>
                  🥇 {challengeData.leaders.ap.overall.name}
                  <span className="text-[10px] text-amber-500 font-normal ml-1">(${challengeData.leaders.ap.overall.completedBlocksCount}/${challengeData.leaders.ap.overall.totalRequiredBlocks} blks)</span>
                </span>
                <span className="font-black text-slate-900 dark:text-white shrink-0 ml-1.5 text-[11px]">
                  {challengeData.leaders.ap.overall.totalAp} pts
                </span>
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 italic mt-0.5">No contenders yet</p>
            )}
          </div>

          {/* Category 2: QOTD */}
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-800 dark:text-slate-200">
              <span className="flex items-center gap-1">📅 Most QOTDs</span>
              <span className="font-black text-purple-600 dark:text-purple-400">$50 Card</span>
            </div>
            {challengeData?.leaders.qotd.eligible ? (
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                  🥇 {challengeData.leaders.qotd.eligible.name}
                </span>
                <span className="font-black text-slate-900 dark:text-white shrink-0 ml-1.5 text-[11px]">
                  {challengeData.leaders.qotd.eligible.qotdCompletedCount} Qs
                </span>
              </div>
            ) : challengeData?.leaders.qotd.overall ? (
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 truncate" title={`${challengeData.leaders.qotd.overall.completedBlocksCount}/${challengeData.leaders.qotd.overall.totalRequiredBlocks} blocks completed`}>
                  🥇 {challengeData.leaders.qotd.overall.name}
                  <span className="text-[10px] text-amber-500 font-normal ml-1">(${challengeData.leaders.qotd.overall.completedBlocksCount}/${challengeData.leaders.qotd.overall.totalRequiredBlocks} blks)</span>
                </span>
                <span className="font-black text-slate-900 dark:text-white shrink-0 ml-1.5 text-[11px]">
                  {challengeData.leaders.qotd.overall.qotdCompletedCount} Qs
                </span>
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 italic mt-0.5">No contenders yet</p>
            )}
          </div>

          {/* Category 3: Streak */}
          <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-800 dark:text-slate-200">
              <span className="flex items-center gap-1">🔥 Longest Streak</span>
              <span className="font-black text-orange-600 dark:text-orange-400">$50 Card</span>
            </div>
            {challengeData?.leaders.streak.eligible ? (
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                  🥇 {challengeData.leaders.streak.eligible.name}
                </span>
                <span className="font-black text-slate-900 dark:text-white shrink-0 ml-1.5 text-[11px]">
                  {challengeData.leaders.streak.eligible.longestStreak}d
                </span>
              </div>
            ) : challengeData?.leaders.streak.overall ? (
              <div className="flex items-center justify-between mt-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300 truncate" title={`${challengeData.leaders.streak.overall.completedBlocksCount}/${challengeData.leaders.streak.overall.totalRequiredBlocks} blocks completed`}>
                  🥇 {challengeData.leaders.streak.overall.name}
                  <span className="text-[10px] text-amber-500 font-normal ml-1">(${challengeData.leaders.streak.overall.completedBlocksCount}/${challengeData.leaders.streak.overall.totalRequiredBlocks} blks)</span>
                </span>
                <span className="font-black text-slate-900 dark:text-white shrink-0 ml-1.5 text-[11px]">
                  {challengeData.leaders.streak.overall.longestStreak}d
                </span>
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 italic mt-0.5">No contenders yet</p>
            )}
          </div>

          {onOpenChallenge && (
            <button
              onClick={onOpenChallenge}
              className="w-full pt-1.5 text-[10px] font-black text-blue-600 dark:text-blue-400 hover:underline flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>View Full Standings &amp; Rules</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// === CLASS LEADERBOARD WIDGET ===
function ClassLeaderboardWidget({ data, myPgy, onClassClick }: { data: LeaderboardEntry[]; myPgy?: string; onClassClick: (pgy: string) => void }) {
  const classTotals = data.reduce((acc, curr) => {
    // Only group by actual classes, ignoring empty/faculty
    if (!curr.pgy || curr.pgy === 'Faculty') return acc;
    if (!acc[curr.pgy]) acc[curr.pgy] = 0;
    acc[curr.pgy] += curr.totalPoints;
    return acc;
  }, {} as Record<string, number>);

  const classes = Object.entries(classTotals)
    .map(([pgy, totalPoints]) => ({ pgy, totalPoints }))
    .sort((a, b) => b.totalPoints - a.totalPoints);

  if (classes.length === 0) return null;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-4 shadow-sm transition-colors">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          <h3 className="font-bold text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest">Class Leaderboard</h3>
        </div>
      </div>
      <div className="space-y-1">
        {classes.map((c, i) => {
          const isMyClass = c.pgy === myPgy;
          const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : null;
          return (
            <button
              key={c.pgy}
              onClick={() => onClassClick(c.pgy)}
              className={`w-full text-left flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${isMyClass ? 'bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50' : ''}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-slate-400 dark:text-slate-500 w-5 shrink-0">
                  {medal || `#${i + 1}`}
                </span>
                <div className="min-w-0">
                  <p className={`text-xs font-bold truncate ${isMyClass ? 'text-blue-700 dark:text-blue-300' : 'text-slate-700 dark:text-slate-200'}`}>
                    {c.pgy.replace('Class of ', 'Class ')}
                  </p>
                </div>
              </div>
              <span className={`text-xs font-black shrink-0 ml-2 ${isMyClass ? 'text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-400'}`}>
                {c.totalPoints} pts
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
