# FMC Board Question App V2 — Project Roadmap

> [!TIP]
> **Quick Start Prompt for AI Assistants:**
> "Please start by reviewing the `ROADMAP.md` file, specifically the 'AI Coordination & Handover Protocol' and the 'Recent Updates' sections. Identify what was completed by the previous agent and if there are any 'In Progress' tasks claimed. Let me know when you've reviewed it so we can proceed."

---

This file serves as the shared source of truth for development progress between AI assistants and developers.

## 🟢 Legend
- `[ ]` **Todo**: Planned task, not yet started.
- `[/]` **In Progress**: Currently being worked on.
- `[x]` **Completed**: Finished and verified.
- `[!]` **Blocker / Attention**: Requires user input or external fix (e.g., Supabase settings).

---

## 🤖 AI Coordination & Handover Protocol
*This protocol ensures that multiple AI assistants (Antigravity, Claude, etc.) can work on this codebase without collision or loss of context.*

1. **Check First**: Every assistant MUST read this `ROADMAP.md` at the start of a session to identify changes made by other agents.
2. **Claiming Tasks**: When starting a task, mark it as `[/]` and append your name (e.g., `[/] [Antigravity] ...`).
3. **Closing the Loop**: Every session MUST end with a dated entry in the **🆕 Recent Updates (Changelog)** section.
4. **Documentation Hierarchy**: 
    - **ROADMAP.md (The "What")**: High-level progress, status updates, and user-facing changelog.
    - **Technical Docs (The "How")**: Deep-dive technical details, code review findings, or implementation plans should be kept in separate files (e.g., `REVIEW_FINDINGS.md`, `walkthrough.md`, `implementation_plan.md`). 
    - **Linking**: Always include a link to the technical document in your Roadmap changelog entry.
5. **Cross-Accountability & Peer Review**: At the start of a session, the current agent should perform a brief validation of the work completed by the previous agent. 
    - **Principle**: If the code is functional, accurate, and meets the stated goal, do NOT refactor it simply to match your own "style." 
    - **Goal**: Ensure cross-accountability without "reinventing the wheel" at every handoff.
6. **Shared Source of Truth**: This file is the primary handover document. If logic is changed in a way that impacts future phases, update the Roadmap descriptions accordingly.

---

## 🚦 Deployment Workflow

**⚠️ AI Rule (MUST FOLLOW):** ALWAYS ask the user for permission before executing a `git push` to trigger a Vercel deployment. Do not push code autonomously to prevent miscommunications and confusion when testing.

**🔴 PRODUCTION STATUS: LIVE & ACTIVE (Residents In-App)**
- ❌ **Do NOT push untested changes directly to `main`.**
- ✅ All changes must be verified:
    - **Local dev** (`npm run dev` → http://localhost:3000) or
    - **Vercel preview deployments / feature branches** before merging to `main`.
    - Always gate changes with `npx tsc --noEmit` and `npm run build`.

---

## 📊 Current Status (Active Production)

**The app is live and actively used by residents in the residency program.** Main development focuses on ongoing faculty tools, maintenance, stability, and wishlist items.

| Phase | Status | Notes |
|-------|--------|-------|
| **Phase 1 — Stabilization** | ✅ Complete | UI/Auth fixes, shared types, error boundaries |
| **Phase 2 — Admin Overhaul & Logic Engine** | ✅ Complete | Fixed blocks, Curriculum Manager, RLS write-lockdown, TanStack Query data layer |
| **Phase 3 — Notifications & Intelligence** | ✅ Complete | QOTD ecosystem, Web Push, Analytics Heatmap, Resident Review |
| **Phase 4 — Year-over-Year Transition** | ✅ Complete | YoY schema, derived-PGY model, Academic-Year filtering, Annual Rollover |
| **Phase 6 — Dual Tagging & Blueprint Matrix** | ✅ Complete | Organ System audit, ABFM Care Dimensions, dual badges, Flashcards |
| **Phase 7 — Housekeeping, Bug Fixing & QoL Polish** | ✅ Complete | Maintenance, bug fixes, UI/UX polish, edge-case hardening, egress caching |
| **Feature Wishlist (Standalone)** | 📋 Living Backlog | All initial wishlist items shipped; future ideas tracked separately |

**Deployment:** Live in production at `brq.stvfamilymed.org`. Changes must be carefully tested and verified before deployment.

### ▶️ Session Handoff — 2026-12-17 (Antigravity: Red-Team Security Hardening — Profile Role Lock & Pre-12:30 PM QOTD Answer Gating)
**Shipped this session**:
1. **Supabase `profiles.role` Privilege-Escalation Lock & `results` RLS Cleanup (`supabase/migrations/20261217_security_hardening.sql` — applied directly via Supabase MCP)**:
   - Added `BEFORE INSERT OR UPDATE` trigger `trg_protect_profile_role` (`protect_profile_role()`) on `public.profiles` so non-privileged clients can never escalate `profiles.role` (canonically derived from `authorized_roster`, defaulting to `'resident'`).
   - Replaced the legacy `"Admins can view all results"` RLS policy on `public.results` (which previously checked mutable `profiles.role = 'admin'`) with `public.is_admin_or_faculty()`.
2. **Server-Side QOTD Answer Gating Before 12:30 PM Eastern**:
   - Created `GET /api/resident/qotd-today` (`app/api/resident/qotd-today/route.ts`) and updated `getQotdQuestion()` in `lib/qotd.ts` so `correct_index` and `explanation` are stripped server-side before `12:30 PM ET`.
   - Created `POST /api/resident/qotd-submit` (`app/api/resident/qotd-submit/route.ts`) and updated `QuizEngine.tsx` + `lib/gamification.ts` so QOTD is graded and `current_qotd_correct_streak` is updated server-side without returning `is_correct` before `12:30 PM ET` (with automatic hydration once `12:30 PM ET` arrives).
   - Gated `app/api/resident/qotd-comparison/route.ts` so `questionStats` (option distribution & accuracy) for today's QOTD is omitted until `isPastNoonEastern()`.

### ▶️ Session Handoff — 2026-12-15 (Antigravity: 10 New Achievement Badges Across AI Tutor, Remediation, Flashcards, Volume, QOTD & Attendance)
**Shipped this session**:
1. **Verified Previously Parked Badges Already Live**:
   - Confirmed `Top of the Class`, `Comeback Kid` ($\ge 15\%$), and `Comeback Kid (Gold)` ($\ge 20\%$) were already implemented in `lib/gamification.ts` and seeded in prior migrations; updated Parked Ideas in `ROADMAP.md` to reflect `✅ Shipped`.
2. **10 New Achievement Badges (`supabase/migrations/20261215_new_badges_batch.sql`, `lib/gamification.ts`, `components/AiTutorModal.tsx`)**:
   - **AI Board Prep Tutor**: `Tutor Explorer` (🤖 — used AI Tutor on a revealed question) and `Guideline Sleuth` (🔎 — used Tier 2 *Check Current Guidelines* lookup), evaluated once per session in `AiTutorModal.tsx` via `evaluateAiTutorBadges()`.
   - **Remediation & Growth**: `Phoenix Rising` (🐦‍🔥 — 25 previously missed questions answered correctly later) and `Clean Slate` (🧼 — 50 previously missed questions answered correctly later).
   - **Leitner Flashcards**: `Flashcard Virtuoso` (🧠 — 100 flashcards mastered into Leitner Box 3).
   - **High-Volume Question Clubs**: `2.5k Club` (🛰️ — 2,500 total questions) and `3k Club` (💫 — 3,000 total questions).
   - **QOTD Depth**: `Sharpshooter III` (🔱 — 20 consecutive days of correct QOTD answers).
   - **Attendance Milestones**: `Conference Champion` (🎙️ — 25+ conference sessions) and `Grand Rounds Legend` (📜 — 50+ conference sessions).
3. **Pending Deployment Prerequisite**:
   - Run `supabase/migrations/20261215_new_badges_batch.sql` in the Supabase SQL Editor (alongside `20261214_ai_tutor_tables.sql` if not yet run).

### ▶️ Session Handoff — 2026-12-14 (Antigravity: Controlled In-App Gemini AI Board Prep Tutor & Faculty Audit Queue)
**Shipped this session**:
1. **Replaced Retiring External Gem Links with Controlled In-App AI Board Prep Tutor**:
   - Created `lib/aiTutorTypes.ts`, `lib/aiTutor.ts`, and `components/AiTutorModal.tsx` powered by `@google/genai` (`gemini-3.5-flash-lite` on Google AI Studio) strictly as a **post-reveal supplemental study aid** (never replacing verbatim ABFM stems/critiques).
   - **Tier 1 (Default — Closed-Book):** Strictly anchored to the server-fetched ABFM critique (`temperature: 0.15`), with 1-tap curated actions (`Why was my choice wrong?`, `Compare top choices`, `1-line high-yield pearl`, `What vignette twist flips this?`, `Pathophysiology breakdown`) + bounded 4-turn follow-ups and automatic legacy (`<=2023`) guideline warnings.
   - **Tier 2 (Opt-In — "Check Current Guidelines"):** Uses Gemini Search Grounding (`tools: [{ googleSearch: {} }]`) filtered server-side against `APPROVED_GUIDELINE_DOMAINS` (USPSTF, AAFP, CDC, ACC/AHA, ADA, ACOG, IDSA, AAP, PubMed, etc.); gracefully reports `groundingUnavailable` without ungrounded guessing when Search Grounding quota/billing is not active, surfacing pre-populated OpenEvidence/AAFP/USPSTF/CDC links.
2. **Exam-Integrity Locks, Rate Limiting & Faculty Audit Queue (`app/api/resident/ai-tutor/*`, `app/api/admin/ai-tutor-flags/route.ts`, `components/AdminAiTutorFlags.tsx`)**:
   - Wired `<AiTutorModal />` strictly into all 5 post-reveal study surfaces (`QuestionCard.tsx`, `FlashcardsModal.tsx`, `MyStatsModal.tsx`, `QuizReview.tsx`, and revealed items in `QuestionSearchModal.tsx`).
   - Added server-side pre-12:30 PM Eastern QOTD lock, per-user daily rate limiting (`ai_tutor_usage`: 40/day residents, 100/day faculty/admins), 1-click resident flagging (`ai_tutor_flags`), and a new **AI Tutor Audit** tab in `AdminConsole.tsx` (`ai_flags`).
3. **Pending Deployment Prerequisites**:
   - Add `GEMINI_API_KEY` to Vercel Environment Variables (and enable pay-as-you-go billing in Google AI Studio to unlock Tier 2 live Search Grounding + opt out of prompt training).
   - Run `supabase/migrations/20261214_ai_tutor_tables.sql` in the Supabase SQL Editor.

### ▶️ Session Handoff — 2026-11-10 (Antigravity: Top-to-Bottom Code Audit, Stability & Hardening Engine)
**Shipped this session**:
1. **Zero-Loss Mobile Answer Persistence (`components/QuizEngine.tsx`)**:
   - Eliminated the 3-second debounce window on answer persistence. Answer selection now writes synchronously to `localStorage` immediately upon click (<1ms), guaranteeing answers are never lost when mobile users lock their screen or switch apps.
2. **Active Quiz Protection & Reload Guard (`hooks/useDayChangeReload.ts`, `app/page.tsx`)**:
   - Protected residents taking 40-question curriculum blocks or 200–300 question mock exams by adding an active session guard (`useDayChangeReload(Boolean(activeQuiz))`). Automatic background reloads (triggered after midnight or 4 hours of inactivity) are strictly paused while a quiz or exam is underway.
3. **Offline Sync Concurrency Mutex & Idempotency (`lib/offlineSync.ts`, `components/QuizEngine.tsx`)**:
   - Added an in-memory concurrency mutex to `flushPendingSubmissions()` to prevent simultaneous network reconnection events from creating duplicate rows in Supabase.
   - Enforced explicit, immutable UUIDs (`crypto.randomUUID()`) on all `result` objects at generation time and upgraded offline database sync to idempotent upserts (`upsert(..., { onConflict: 'id' })`), eliminating phantom duplicate scores and double points.
4. **Unified Server-Side Supabase & Security Architecture (`lib/supabaseServer.ts`, `app/api/*`)**:
   - Created `lib/supabaseServer.ts` providing safe lazy initialization, standardized Bearer token extraction, and uniform role checking (`requireAdminOrFaculty`).
   - Eliminated dangerous top-level `createClient(...)` invocations that risked crashing during cold-starts across `app/api/admin/bulk-attendance`, `app/api/admin/manual-points`, `app/api/admin/points`, `app/api/cron/block-reminders`, `app/api/web-push/receipt`, and `app/api/web-push/unsubscribe`.
   - Enforced unconditional `CRON_SECRET` authentication across all cron endpoints.
5. **Vestigial Migration Cleanup & Schema Synchronization (`lib/googleSheets.ts`, `lib/database.types.ts`, `hooks/useDashboardData.ts`, `lib/assignedQuizzes.ts`)**:
   - Removed dead stub `lib/googleSheets.ts` leftover from early Google Apps Script migration.
   - Corrected academic year drift in `hooks/useDashboardData.ts` to use canonical `getAvailableAcademicYears()`.
   - Added full TypeScript definitions for missing database tables (`assigned_quizzes`, `qotd_schedule`, `cron_logs`, `push_receipts`) in `lib/database.types.ts` and removed untyped `as any` casts.
6. **Granular Error Boundary Isolation & In-Place Reset (`components/ErrorBoundary.tsx`, `components/AdminConsole.tsx`, `components/Dashboard.tsx`)**:
   - Enhanced `ErrorBoundary.tsx` with in-place state resetting (`handleReset`) and retry buttons.
   - Isolated individual tabs in `AdminConsole.tsx` (`<ErrorBoundary key={activeTab}>`) and all modals in `Dashboard.tsx` so an error in one tab or modal never crashes the whole application.

### ▶️ Session Handoff — 2026-11-10 (Antigravity: Phase 7 — Question-Weighted Statistics Engine, Responsive PWA Padding Overhaul, Code Health & 3-Tier Multi-System Classification)
**Shipped this session**:
1. **Clean 3-Tier Nomenclature & Multi-System Classification**:
   - Cleaned up the confusing nomenclature across the board into 3 distinct, clinical tiers:
     - **Primary Organ System** (`category` / `system`): The single home for each question used for non-overlapping quiz statistics and program-wide curriculum tracking. Under Option B, broad USPSTF screening, wellness guidelines, and health maintenance questions have **`Population Health/Epidemiology` as their Primary System** (83 questions total).
     - **Secondary Organ System** (`secondary_system`): Cross-disciplinary secondary tag (141 questions tagged). Allows multi-system questions to be discovered across both organ blocks without double-counting metrics (e.g., LDCT is Primary: `Pop Health` / Secondary: `Pulmonary`; Septic Shock is Primary: `Cardiovascular` / Secondary: `Infectious Disease`; Respiratory infections are Primary: `Pulmonary` / Secondary: `Infectious Disease`).
     - **ABFM Care Dimension** (`abfm_category`): Official ABFM blueprint practice context (`Preventive Care`, `Acute Care and Diagnosis`, `Chronic Care Management`, `Emergent and Urgent Care`, `Foundations of Care`).
   - Added `secondary_system text` column to Supabase `questions` table with indexing.
   - Synchronized all 600 questions across live Supabase `questions`, [`questions.csv`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/questions.csv), and TypeScript schema definitions (`lib/database.types.ts`, `lib/types.ts`).
   - Updated [`components/QuizEngine.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx) and [`components/CustomBuilderScreen.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/CustomBuilderScreen.tsx) to query on `category` OR `secondary_system`.
   - Updated [`components/QuestionCard.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuestionCard.tsx) and [`components/FlashcardsModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/FlashcardsModal.tsx) with discrete dual badges (`[Primary System]`, `[+ Secondary System]`, and `[Care Dimension]`).
2. **Question-Weighted Statistics Engine (`lib/quizMetrics.ts`)**:
   - Created a single authoritative source of truth (`lib/quizMetrics.ts`) for quiz accuracy and curriculum metrics: `isGradedQuizResult`, `extractQuizCorrectAndTotal`, `computeWeightedAccuracy`, and `computeTopicBreakdown`.
   - Fixed the macro-averaging flaw across the entire app where quiz percentages were previously averaged equally regardless of question count (e.g., 100% on a 10Q quiz + 50% on a 40Q quiz previously showed `75.0%` instead of the true question-weighted $\frac{10 + 20}{10 + 40} = 60.0\%$).
   - Replaced all 6+ unweighted `.reduce((acc, r) => acc + r.percentage, 0) / length` loops across:
     - [`components/MyStatsModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/MyStatsModal.tsx) (Quiz Avg, Curriculum Block Breakdown, and Board Readiness evaluation)
     - [`components/Dashboard.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/Dashboard.tsx) (Top Performance Hub card `avgPct`)
     - [`components/AdminPerformance.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AdminPerformance.tsx) (`curriculumAvg`, `independentAvg`, `overallAvg`, By-Block table `avgScore`, and Block Drilldown modal `avgScore`)
     - [`components/AdviseeQuickAccessCard.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AdviseeQuickAccessCard.tsx) (`curriculumAvg` and `overallAvg`)
     - [`lib/residentRisk.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/lib/residentRisk.ts) (`computeResidentReadiness`)
     - [`lib/cccReporting.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/lib/cccReporting.ts) (CCC report & printable dossier `curriculumAvg`)
     - [`app/api/cron/faculty-digest/route.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/api/cron/faculty-digest/route.ts) (Automated faculty push digest `curriculumAvg`)
   - Added explicit question-count fraction displays (e.g., `60.0% (30/50 Qs)` and `32/40 Qs`) across the Resident Performance Hub (`MyStatsModal.tsx`) and Admin Resident Details Modal (`AdminPerformance.tsx`).
2. **Responsive PWA Padding & Density Overhaul (`components/MyStatsModal.tsx`, `components/AdminPerformance.tsx`, `components/AdminConsole.tsx`)**:
   - Eliminated compounding nested padding on mobile portrait and landscape screens (saving 56–72px of horizontal width in `MyStatsModal` and `AdminPerformance` modals).
   - Scaled modal backdrops (`p-1.5 sm:p-4`), modal shells (`rounded-2xl sm:rounded-3xl max-h-[95vh] sm:max-h-[90vh]`), headers (`px-3.5 py-3 sm:px-6 sm:py-4`), bodies (`p-3 sm:p-5 md:p-6`), and safe-area bottom insets (`pb-[max(0.75rem,env(safe-area-inset-bottom))]`).
   - Replaced cramped fixed multi-column mobile grids with responsive breakpoints (`grid-cols-2 sm:grid-cols-4 md:grid-cols-7` in `AdminPerformance` Resident Details modal; `grid-cols-2 lg:grid-cols-4` for Admin KPI cards).
3. **Code Health & Memoization (`components/MyStatsModal.tsx`, `lib/residentRisk.ts`)**:
   - Memoized `weightedQuizStats`, `quizOnlyResults`, and `topicBreakdown` in `MyStatsModal.tsx` with `useMemo` so tab switches and sort changes do not recompute aggregations on every render.
   - Normalized mixed CRLF/LF line endings in `lib/residentRisk.ts`.
4. **Full 600-Question Organ System (`category` / `system`) Audit & Remediation (`questions` table, `questions.csv`)**:
   - Clinically reviewed all 600 ABFM ITE questions across 2023 (200 Qs), 2024 (200 Qs), and 2025 (200 Qs) and cross-referenced them against the official ABFM Score Results Handbooks (2023 Table 4, 2024 Figure 2b & Table 4, 2025 Figure 2b & Table 4).
   - Corrected **80 misclassified questions** (26 in 2023, 30 in 2024, 24 in 2025) in both the live Supabase `questions` table (`category` and `system` columns) and [`questions.csv`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/questions.csv):
     - **2023 Nonspecific & Male GU Cleanup (26 Qs)**: Reassigned 17 of the 18 ABFM `Nonspecific` items that had previously been bulk-mapped to `Infectious Disease` into their true clinical systems (e.g., postpartum depression Q7 & serotonin syndrome Q34 $\to$ `Psychiatric/Behavioral`; hypothermia Q18, heatstroke Q80 & scleroderma Q194 $\to$ `Musculoskeletal`; SSRI hyponatremia Q55 & SIADH Q89 $\to$ `Nephrologic`; puberty blockers Q47 $\to$ `Endocrine`; menopausal hot flashes Q74 $\to$ `Reproductive/Female`; Down syndrome anemia Q103 & peanut anaphylaxis Q138 $\to$ `Hematologic/Immune`; lung cancer risk Q121 & post-op respiratory depression Q176 $\to$ `Pulmonary`; black widow bite Q128 $\to$ `Skin/Subcutaneous`; bariatric surgery in GERD Q161 $\to$ `Gastrointestinal`), plus moved male GU items (Q8 testicular cancer screening, Q158 hematospermia) from `Reproductive/Female` to `Nephrologic`.
     - **2024 & 2025 Preventive Screening De-Dumping**: Reassigned organ-specific USPSTF preventive screening questions that the early Gemini Gem had dumped into `Population Health/Epidemiology` back to their target Organ Systems (`Cardiovascular` for statin/ASCVD prevention; `Pulmonary` for lung cancer LDCT & OSA screening; `Gastrointestinal` for colorectal cancer screening; `Reproductive/Female` for BRCA, cervical cancer & folic acid; `Musculoskeletal` for osteoporosis DXA & fall prevention; `Psychiatric/Behavioral` for depression, anxiety, alcohol & drug screening; `Infectious Disease` for HIV, HCV, STI & HSV screening; `Special Sensory` for pediatric amblyopia vision screening).
     - **2024 & 2025 Handbook Figure 2b Alignment**: Aligned respiratory tract infections (PJP pneumonia, strep pharyngitis, Influenza A/B, acute bacterial rhinosinusitis) to `Pulmonary`, anticoagulation/VTE/shock/orthostasis items to `Cardiovascular`, environmental injuries/falls/CRPS/SLE to `Musculoskeletal`, and pediatric dental/oral trauma items to `Special Sensory`.

### ▶️ Session Handoff — 2026-11-10 (Antigravity: Dual Tagging, Pulmonology Audit, Leitner Flashcards, Per-User Quiz Sorting & Timer Pause)
**Shipped this session**:
1. **ABFM Handbook Table 4 Dual Tagging & Category Synchronization (`lib/careDimensions.ts`, `questions.csv`, database)**:
   - Extracted Table 4 from official 2023, 2024, and 2025 ABFM ITE Results Handbooks.
   - Fully audited and synchronized all 600 questions with official classifications: Organ System (`category`) and ABFM Care Dimensions (`abfm_category`).
   - Resolved 24 miscategorized 2023 Respiratory items (previously misclassified under Endocrine, MSK, etc.), increasing verified Pulmonary questions from 32 to 46.
   - Dual-tagged all 200 2023 questions into official ABFM Types of Care: Foundations of Care (19), Preventive Care (31), Emergent/Urgent Care (36), Chronic Care Management (31), and Acute Care and Diagnosis (83).
   - Exported complete synchronized [questions.csv](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/questions.csv).
2. **Pulmonology Block 5 Launch Bug Diagnosis & Resolution (`components/Dashboard.tsx`, database)**:
   - Root cause diagnosed: The Active Scheduled Block banner in `Dashboard.tsx` triggered `onStartQuiz` with topic title only, omitting `questionIds` and `categories`, causing `QuizEngine` to pull 40 random questions from all organ systems.
   - Fixed `Dashboard.tsx` to strictly forward `currentBlock.question_ids` and `categories`.
   - Updated `Block 5: Pulmonology` in Supabase with 40 genuine, verified Pulmonary questions. Cleaned corrupted test session for user Jonathan Carbungco.
3. **In-App Flashcards with Leitner Micro-Learning System (`components/FlashcardsModal.tsx`, `lib/flashcards.ts`)**:
   - Built full-featured flip-card micro-learning modal:
     - Front: Question prompt with `QuestionStemDisplay` (image zoom support), unrevealed choices, year, canonical ITE ID with copy button, Organ System badge, Care Dimension badge, and flag toggle (`🚩`).
     - Back: Emerald correct answer reveal, complete rationale with sanitized HTML, direct links to Gemini Board Prep Gem, Open Evidence, topic study material, and feedback email.
     - 3-Box Leitner spaced-repetition tracking: `🌱 Box 1: Learning`, `🔄 Box 2: Review`, `⭐ Box 3: Mastered` persisted in `localStorage`.
     - Controls: Shuffle deck, filter by Organ System (15 systems), Care Dimension (5 types), Exam Year, or Leitner box, keyboard shortcuts (`Space` flip, `1`/`2`/`3` rating, arrows navigate).
   - Integrated into `Dashboard.tsx` (header icon & block section pill) and `MyStatsModal.tsx` (Weak Areas category grid & selected category view).
4. **Per-User Quiz Sorting (`components/Dashboard.tsx`, `components/MyStatsModal.tsx`)**:
   - Added sorting to home screen Board Review Blocks: Curriculum order, Due Date (Earliest first), In Progress first, Unfinished first, Name (A–Z), persisted to `localStorage`.
   - Added sorting to "Past Quizzes" tab in My Performance: Newest First, Oldest First, Lowest Score (Needs Review), Highest Score, Topic (A–Z).
5. **Universal Timed Quiz Pause (`components/QuizEngine.tsx`)**:
   - Added interactive Pause button and modal overlay for timed quizzes. Freezes the 76s/Q timer, hides questions to prevent cheating, and provides resume or save-and-exit options.
6. **Scratch Daily 5 & Transition to Phase 7**:
   - Formally retired "Daily 5 Adaptive Quiz" to Abandoned Ideas to protect QOTD participation.
   - Initialized Phase 7: Housekeeping, Bug Fixing & Quality of Life Polish.

### ▶️ Session Handoff — 2026-11-09 (Antigravity: ABFM & ITE Mock Exam Simulations, Break Lounge, Emergency Pause & Universal Micro-Box Navigator)
**Shipped this session**:
1. **Authentic ABFM & ITE Mock Exam Simulations (`components/CustomBuilderScreen.tsx`, `components/QuizEngine.tsx`)**:
   - Added ABFM Board Certification simulation (300 questions, 4 sections of 75 Qs, 95 min/section, 100 min pooled break bank).
   - Added ABFM In-Training Examination simulation (200 questions, 4 sections of 50 Qs, 63 min/section, 45 min pooled break bank) with year filtering (2025, 2024, 2023, or mixed).
2. **Prometric Section Locking & Intermediate Cloud Saves (`components/QuizEngine.tsx`)**:
   - Section Lock Modal displaying answered, unanswered, and flagged question counts with irreversible lock confirmation.
   - Saves section attempts to database immediately upon locking so progress is never lost.
3. **"Break Glass" Emergency Pause Modal (`components/QuizEngine.tsx`)**:
   - Allows safely freezing section and pooled break timers in emergency or battery loss situations, persisting state to Supabase and offline storage.
4. **Wellness Break Lounge (`components/BreakLounge.tsx`)**:
   - Intermission screen featuring 5 rotating residency wellness themes (☕ Coffee Bar, 🏖️ Eye Strain Reset, 🧘 Box Breathing, 🍎 Brain Fuel, 🔋 Mental Recharging) with live pooled timer countdown and overtime alerts.
5. **Universal Micro-Box Question Navigator (`components/QuestionNavigator.tsx`, `components/QuizReview.tsx`)**:
   - Applied micro-box matrix navigation to all active quizzes and all review modals (post-quiz results, "My Performance" past quizzes, and faculty admin reviews) with one-click page jumping and question highlighting.
6. **Section Performance Trajectory & Review Pagination (`components/QuizReview.tsx`)**:
   - Section Performance Trajectory hero card showing Blocks 1–4, section filters, and 25-item pagination.
7. **Mock Exam Achievements (`lib/gamification.ts`)**:
   - Added 5 new badges: `Board Ready` (300Q), `The Marathoner` (200Q), `Honors Distinction` (>=80%), `Master Pacer`, and `Strategic Breaker`.

### ▶️ Session Handoff — 2026-10-27 (Antigravity: My Performance Consolidation, AP Point Sync, Quiz Abandonment & Visual Progress Bars)
**Shipped this session**:
1. **Dedicated AP Tracker Tab & Points Synchronization (`components/MyStatsModal.tsx`, `components/Dashboard.tsx`)**:
   - Added a dedicated 5th tab to the `My Performance` modal (`AP Tracker`), eliminating the need to scroll to the bottom of the modal.
   - Houses the dual-color Academic Points progress bar (Q-Points in blue, Attendance Points in purple) against yearly (100 AP) and graduation (300 AP) goals.
   - Integrated PGY Milestone cards (PGY-1: 100 AP, PGY-2: 200 AP, PGY-3: 300 AP graduation requirement; 100 AP/year) with visual progress bars and completion status indicators.
   - Dedicated Conference Attendance & Meeting History log detailing dates, blocks, titles, verified checkmarks, and points.
   - **Point Synchronization**: Tied `computedAttendancePts` directly to deduplicated `displayAttendance` records and deduplicated in `Dashboard.tsx` to guarantee the AP totals and the attendance table always match exactly (cleaned 15 duplicate database entries from prior bulk uploads).
2. **In-Progress Quiz Abandonment & Session Reset (`components/Dashboard.tsx`, `components/QuizEngine.tsx`)**:
   - Added an interactive `✕` discard button on "In Progress" badges in the home screen curriculum list so residents can discard an in-progress quiz and start fresh with updated questions.
   - Added an "Abandon & Reset" button to the "Resume Block" Quick Actions card on the dashboard.
   - Upgraded `QuizEngine.tsx` so residents can abandon an in-progress session directly from the pre-start screen (even with 0 questions answered) or during an active quiz via the header "Abandon" button and modal dialog.
   - Cleaned stale persisted Block 6 (Heme/Onc) session in the database so new question assignments load fresh.
3. **Clinical Image Rendering & Question Stem Parser (`lib/questionStemParser.ts`, `components/QuestionStemDisplay.tsx`)**:
   - Resolved raw HTML string output (`<div style="..."><img src="..." /></div>`) in the Question Picker, Question Search Modal, Quiz Review, and My Stats views.
   - Clinical photos (e.g. erythema nodosum, earlobe hemangioma, chest radiographs) now render as crisp, interactive image cards directly below the question stem with a click-to-zoom full-resolution Lightbox modal.
4. **Modal Tabs Layout & Weak Areas Tab Squish Fix (`components/MyStatsModal.tsx`)**:
   - Added `shrink-0` to modal header and tab bar, added `min-h-0` to the scrollable container, and removed nested `h-full flex flex-col` / `flex-1` wrappers from the `weakAreas` tab. The tab navigation remains sticky, visible, and comfortably sized across all tabs.
4. **Decluttered "Stats & Prep" Tab (`components/MyStatsModal.tsx`)**:
   - Removed the redundant Earned Badges shelf from inside the Board Prep Snapshot card (badges now live exclusively in the Achievements tab).
   - Removed duplicate Block Performance and duplicate History lists from the Stats tab.
   - Added two clean, high-density quick-navigation cards linking directly to the new AP Tracker and Past Quizzes tabs.
5. **Reordered Achievements Tab (`components/MyStatsModal.tsx`)**:
   - Relocated the "Next Badge Milestone" progress card to the very top of the Achievements tab, directly above the Earned Badges Showcase, giving residents an immediate target upon opening the tab.
6. **Curriculum Block Breakdown & Visual Progress Bars (`components/MyStatsModal.tsx`, `components/Dashboard.tsx`)**:
   - Moved the cumulative Block Performance breakdown into the `Past Quizzes` tab with visual accuracy progress bars ($\ge 70\%$ emerald, $60-69\%$ amber, $< 60\%$ red) and 1-click review shortcuts.
   - Enhanced the Completed Assessments list in `Past Quizzes` with horizontal accuracy progress bars and percentage tags.
   - Integrated the mini accuracy bar graph directly into the Homepage Board Review Blocks list (`components/Dashboard.tsx`) for all completed blocks alongside `Best: XX.X%`.
7. **Quality & Verification Gates**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run build` compiled all 21 static and dynamic routes cleanly.

### ▶️ Session Handoff — 2026-10-27 (Antigravity: Block Builder Upgrades, Streak Saver Ecosystem, Badges & Weak Category Spotlight)
**Shipped this session**:
1. **Enhanced QuestionPicker & Block Builder (`components/QuestionPicker.tsx`, `components/BlockEditor.tsx`)**:
   - Shift+Click range selection and bulk deselection in the question picker table.
   - Multi-category and multi-exam-year simultaneous filtering with clear-all toggles.
   - Auto-assign random question generator based on active filters and target count.
   - Live ABFM Category Blueprint progress indicators and curriculum overlap warnings.
2. **Assignment Tracking & Faculty Print Review (`components/AssignQuizManager.tsx`, `components/PrintReviewModal.tsx`, `lib/questionStats.ts`)**:
   - Assignment Tracking tab with due dates, completion percentages, resident progress statuses, and deletion controls.
   - Print Review modal generating formatted resident worksheets and faculty answer keys with rationales.
   - Question difficulty and pass/fail rate aggregation across 6,200+ program-wide attempts.
3. **Streak Saver Ecosystem (`lib/streakSaver.ts`, `components/StreakSaverModal.tsx`, `app/page.tsx`)**:
   - Progressive challenge tiers: 10 questions (Save 1), 20 questions (Save 2), and 30 questions (Save 3) pulled randomly from the most recent ITE exam.
   - Maximum 3 saves per academic year with automatic rollover on July 1.
   - Completion-based restoration (minimum score threshold removed).
   - Database bridge attempt insertion to keep self-healing streak algorithm synchronized.
   - Strict score isolation: counts toward attempts, accuracy, and question milestones with guaranteed 0 Academic Points.
4. **Streak Saver Achievement Badges (`lib/gamification.ts`, `supabase/migrations/20261027_streak_saver_badges.sql`)**:
   - 🛡️ *Streak Saver I* (1st save / 10 questions)
   - ⚡ *Streak Saver II* (2nd save / 20 questions)
   - 👑 *Streak Saver III* (3rd save / 30 questions)
   - Dynamic catalog creation, database migration script, and celebratory modal popups on Dashboard return.
5. **Dashboard "Weak Category Spotlight" Widget (`components/WeakCategorySpotlight.tsx`, `components/Dashboard.tsx`, `components/QuizEngine.tsx`)**:
   - Analyzes resident performance across all 14 clinical categories, statistically prioritizing categories with $\ge 3$ attempts below the $70\%$ board readiness threshold.
   - Visual progress bar vs. the $70\%$ Board Ready benchmark and real-time question bank availability count.
   - 1-click "Practice 5 Questions →", "Practice 10 Qs", and Custom Quiz launch buttons.
   - Collapsible widget state persisted in `localStorage`.
   - Automatic `category_stats` tracking across all quiz blocks.
6. **Quality & Verification Gates**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run build` successfully compiled all 21 static and dynamic routes.

### ▶️ Session Handoff — 2026-10-21 (Antigravity: Question Search by ITE ID & App ID)
**Shipped this session**:
1. **Universal Question Search by ITE ID & App ID (`components/QuestionSearchModal.tsx`)**:
   - Integrated intelligent query parsing for both **App ID (UUIDs)** and **Canonical / Colloquial ITE IDs**.
   - Handles exact UUIDs, partial hex prefixes (e.g., `2b062a6e`), pasted feedback email subjects (e.g., `Question Feedback... (App Question ID: ...)`), canonical IDs (`ITE2025Q15`, `DemoQ1`), spaced/hyphenated formats (`2025 Q15`, `ITE-2025-Q15`), and question numbers (`Q15`, `Item #15`).
   - Implemented priority scoring ensuring exact ID matches rank at the top of search results.
   - Added one-click copy buttons for both ITE ID and App ID badges on result cards with feedback toast notification.
2. **Admin & Faculty Console Integration (`components/AdminConsole.tsx`)**:
   - Added a "Search Bank" button to the top header bar of the Admin and Faculty Console, enabling direct access to the question search modal without having to switch views.
3. **Admin Question Bank Table Filtering (`components/QuestionBankManager.tsx`)**:
   - Updated the data table accessor to index both `formatIteId(q)` and `q.id`, allowing admins to filter the question table directly by ITE ID or App ID.
   - Added a direct "Search Bank by ITE ID / App ID" action button launching the full knowledge base modal with explanations and answer keys.

### ▶️ Session Handoff — 2026-10-20 (Antigravity: Resident Home Screen Streamlining & Unified Hub Layout)
**Shipped this session**:
1. **Collapsible 2026 ABFM ITE Countdown Banner (`components/IteCountdownBanner.tsx`)**:
   - Added instant collapse/expand toggle allowing residents to shrink the large countdown banner into a sleek 1-line ticker showing their assigned date and countdown.
   - Defaults to collapsed on first load and remembers preference across reloads via `localStorage` (`fmc_ite_banner_collapsed`).
2. **Top 4 Hub Cards Grid (`components/Dashboard.tsx`)**:
   - Combined *My Performance* and *Achievements* into Card 1 across the top row, matching the exact size, shape, and rounded geometry (`min-h-[170px]`) of the other 3 cards.
   - Styled with gold trophy theming, live readiness badge, AP points counter, and active streak preview.
   - Spanned the 4-card responsive grid across the full container width above the two columns (`gap-4 mb-6`), giving each card ample breathing room (~285px) so the Board Readiness badge and text never truncate.
3. **Collapsible Board Prep Snapshot (`components/MyStatsModal.tsx`)**:
   - Added a collapse/expand toggle to the Board Prep Snapshot in personal stats.
   - Defaults to collapsed on first load (showing Average Quiz Score + AP Tracker progress bar) and remembers preference across reloads via `localStorage` (`fmc_snapshot_collapsed`).
4. **Dedicated Achievements & Badges Tab (`components/MyStatsModal.tsx`)**:
   - Added an `Achievements` tab in `MyStatsModal` housing the consecutive QOTD streak (`🔥`), block submission streak (`⚡`), full earned badges shelf with tooltips, and next milestone indicators.
5. **Condensed Advisor Meeting Strip (`components/Dashboard.tsx`)**:
   - Transformed the bulky ~110px advisor meeting card into a sleek, compact 1-line strip (`mb-4 px-4 py-2.5 rounded-2xl border flex items-center justify-between text-xs`), saving prime dashboard space.
6. **Streamlined Header Navigation Bar (`components/Dashboard.tsx`, `components/ProfileSettings.tsx`)**:
   - Header cleaned down to core primary actions: **Search (`🔍`)**, **Admin (`🔒` if super admin)**, **Settings (`⚙️`)**, and **Logout (`🚪`)**.
   - Relocated secondary actions (*Theme Toggle Light/Dark/Midnight*, *Install to Phone*, and *Send Feedback*) into the Settings modal.
7. **Unified Tabbed Leaderboard Widget (`components/Dashboard.tsx`)**:
   - Combined individual AP leaderboard, Class YoY standings, and the $150 DoorDash Challenge into **one single tabbed widget**: `[🏆 APs] [🎓 Class] [🎁 $150 Challenge]`.
   - Eliminated the separate stacked class leaderboard card on desktop, removed redundant DoorDash button at the bottom of AP tab, and moved the alumni/graduates toggle cleanly to the bottom of both APs and Class tabs to eliminate tab bar overflow.
8. **Quality & Verification Gates**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run lint` passed with 0 warnings.
   - `npm run build` compiled cleanly across all 21 routes.

### ▶️ Session Handoff — 2026-10-20 (Antigravity: Strict 76s ABFM Timer, Question Flagging, Keyword Search & Systems Badges)
**Shipped this session**:
1. **Strict 76s ABFM Exam Timer (`components/QuizEngine.tsx`)**:
   - Updated timed block pacing to exact ABFM exam and ITE pace: **76 seconds (1m 16s) per question** (95 minutes ÷ 75 questions).
   - Strictly enforced official ABFM pacing (76s/Q) across all timed quizzes; study pace (90s) removed per user instruction to maintain board test validity.
2. **Question Flagging System (`components/QuestionCard.tsx`, `lib/flaggedQuestions.ts`, `components/CustomBuilderScreen.tsx`, `components/MyStatsModal.tsx`)**:
   - Added interactive `🚩` flag toggle to all question cards across active quizzes and reviews.
   - Synchronizes seamlessly with Supabase (`user_flagged_questions`) with automatic offline `localStorage` resilience.
   - Added **Flagged Questions Only** pool option in the Custom Quiz Builder with real-time question capacity indicators.
   - Added dedicated **Flagged Questions** sub-tab in `MyStatsModal` (Review Weak Areas) allowing residents to browse, review explanations, and manage flagged questions.
3. **Question Bank Keyword Search Knowledge Base (`components/QuestionSearchModal.tsx`, `components/Dashboard.tsx`)**:
   - Created full-text keyword search modal accessible directly from the Dashboard header navigation bar.
   - Features smart stop-word filtering (ignoring low-value words like "the", "of", "patient", "and"), multi-token stem/explanation/pearl search, Systems Category filters, ITE exam year filters, and High-Yield Repeat toggles.
   - Includes **Self-Test Mode ("Hide Answers")** with 1-click reveal, alongside **Quick Reference Mode** with immediate rationales and AAFP evidence links.
4. **Systems-Specific Challenge Badges (`lib/gamification.ts`, `supabase/migrations/20261020_systems_challenge_badges.sql`)**:
   - Added 4 targeted achievements using precise Systems Category terminology: *Systems Explorer* (questions across all 14 clinical systems), *Repeat Master* (100% on repeat question quiz), *ITE Sprint* (100 questions in fall crunch), and *Pearl Diver*.
5. **Quality & Build Gates**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run lint` passed with 0 warnings.
   - `npm run build` successfully compiled all 21 static and dynamic routes.

**Shipped this session**:
1. **Lean "My Performance" Layout (`components/MyStatsModal.tsx`)**:
   - Eliminated the oversized, duplicate "Board Preparation Status" card from the scrollable stats view.
   - Preserved the interactive header badge button (`[🛡️ BOARD READY ⓘ]` / `[⚠️ NEEDS ATTENTION ⓘ]` / `[🚨 AT RISK ⓘ]`) directly next to the resident's name, retaining full click-to-open drilldown into the criteria modal (`ReadinessModal`) and hover previews.
   - Elevated the **Board Prep Snapshot** and dual-progress bars (Q-Points & Attendance Points) directly below the tabs above the fold without requiring vertical scrolling.
2. **Quality & Build Gates**:
   - `npx tsc --noEmit` passed with 0 errors.
   - `npm run lint` passed with 0 warnings.
   - `npm run build` successfully compiled all 21 routes.

### ▶️ Session Handoff — 2026-10-12 (Antigravity: Canonical ITE IDs, High-Yield Repeat DB Migration & Repo Cleanup)
**Shipped this session**:
1. **Canonical ITE Question IDs (`lib/iteQuestionMap.ts`, `QuestionCard.tsx`, `QuizReview.tsx`, `QuestionBankManager.tsx`, `BlockEditor.tsx`, `AssignQuizManager.tsx`, `MyStatsModal.tsx`)**:
   - Built `lib/iteQuestionMap.ts` mapping all 600+ ITE and Demo questions to human-readable canonical IDs (e.g., `ITE2025Q15`, `ITE2024Q112`, `DemoQ1`) alongside full UUID copy/hover support across resident quiz cards, review screens, and admin editors.
2. **Repeat Questions SQL Migration Verified (`supabase/migrations/20260918_add_is_repeat_to_questions.sql`)**:
   - Applied and verified `questions.is_repeat` column and partial index in Supabase (`status: 200 OK`), flagging known repeat ITE items across 2025 exams.
   - Hardened `QuestionBankManager.tsx` `openEditModal` lazy-fetch to use `.select('*')` for schema resilience.
3. **Workspace & Script Archive Cleanup**:
   - Archived one-off resident email migration script (`scripts/archive/migrate_isaac_smith.js`) and backup JSON (`data/scratch/isaac_smith_migration_backup.json`).

### ▶️ Session Handoff — 2026-09-29 (Antigravity: Challenge Standings, Admin Audit, By-Block Sorting & Roster Name Sync)
**Shipped this session**:
1. **Residency Challenge Standings & Admin Verification Audit (`ChallengeModal.tsx`, `ChallengeTracker.tsx`, `app/api/resident/challenge-standings/route.ts`)**:
   - Added resident-facing Challenge Standings modal integrated into the Dashboard leaderboard and an Admin Console Challenge Verification Audit view with full eligibility breakdown, tie-breaker tracking, and audit verification.
2. **By-Block Aggregate Academic Points & Column Sorting (`components/AdminPerformance.tsx`)**:
   - Added aggregate Academic Points summary and full multi-column sorting in the Admin Performance "By Block" view.
3. **Canonical Roster Name Sync (`app/page.tsx`, `components/RosterManager.tsx`)**:
   - Automatically syncs roster name updates to `profiles` and prioritizes canonical `authorized_roster` names across all leaderboards and analytics endpoints.

### ▶️ Session Handoff — 2026-09-28 (Antigravity: BRQ Reporting & Trend Analysis Overhaul, Universal PGY/R1-R3 Normalization)
**Shipped this session**:
1. **Universal PGY & R1-R3 Term Equivalence (`lib/academicYear.ts`)**:
   - Built `normalizePgy()` and `arePgysEqual()`: Automatically normalizes any resident class representation (`1`, `PGY1`, `PGY-1`, `pgy 1`, `R1`, `R-1`, `r1`, `R 1`, etc.) into canonical `PGY-1` / `PGY-2` / `PGY-3`.
   - Updated `deriveLabel()` to emit standard hyphenated `PGY-${pgy}` across all resident rows.
   - Fixed `residentMatchesCohort()` to handle case-insensitive `'all'` / `'ALL'` and resolve all PGY / R-term variants.
2. **BRQ Cohort Reporting Fix (`app/api/admin/qotd-analytics/route.ts` & `components/QotdAnalytics.tsx`)**:
   - Resolved the `n = 0 residents` bug across PGY-1, PGY-2, and PGY-3 benchmark cards by implementing normalized digit comparison in `pgyCohorts` grouping.
   - PGY-1 (12 residents), PGY-2 (11 residents), and PGY-3 (12 residents) now calculate and display genuine program participation and accuracy metrics.
   - Paginated QOTD attempts fetch to eliminate PostgREST 1,000-row query truncation.
   - Updated `QotdAnalytics.tsx` resident roster dropdown filter to normalize cohort numbers.
3. **Trend Analysis Heatmap Overhaul (`app/api/admin/question-analytics/route.ts` & `components/QuestionHeatmap.tsx`)**:
   - Fixed zero-data bug caused by case-sensitive cohort comparison (`'all' !== 'ALL'`).
   - Added paginated query loop (`.range()`) pulling all 4,340+ active resident attempts instead of truncating at 1,000 rows.
   - Added selectable **Attempts Threshold Filter** (`≥3 Attempts` vs `≥2 Attempts`) in the toolbar so faculty can uncover high-failure questions early.
   - Added dual **Failure Rate %** and **Pass Rate / Accuracy %** badges to question header cards.
4. **Performance Score Trend Alignment (`components/AdminPerformance.tsx`)**:
   - Aligned `scoresChrono` to use `curriculumQuizzes`, ensuring non-academic attendance records and manual entries never pollute longitudinal curriculum performance trends.
5. **Quality & Build Gates**:
   - Clean `npx tsc --noEmit` (0 errors).
   - Clean `npm run lint` (`✔ No ESLint warnings or errors`).
   - Clean `npm run build` (all 20 static and dynamic routes compiled successfully).

### ▶️ Session Handoff — 2026-09-23 (Antigravity: Admin KPI Metric Modals, Lean Snapshot, Q-Points Math Fix & Navigation)
**Shipped this session**:
1. **Information-Rich & Clickable Admin Performance Cards**:
   - Added secondary micro-metrics to all 4 Admin Performance KPI cards: Program Avg (`Curriculum: X% · Indep: Y%`), Board Readiness (`≥70%` and `≥65%` counts), At Risk (`Red: High Risk` vs `Yellow: Monitoring`), and Total Users (active quiz takers vs attempts).
   - Built [`components/AdminMetricModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AdminMetricModal.tsx): Clicking any KPI card opens an interactive drilldown with score distribution tiers (<60%, 60–69%, 70–79%, ≥80%), PGY class comparisons, ranked resident table, dossier shortcuts, and pre-filled email check-ins.
2. **Lean Board Prep Snapshot & Accurate Math in My Performance**:
   - Replaced oversized snapshot in [`components/MyStatsModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/MyStatsModal.tsx) with a compact, modern layout and dual-color progress bar splitting Q-Points (blue) and Attendance Points (purple).
   - Fixed Quiz Average math: strictly filters out attendance records with null percentages, accurately calculating true quiz averages and eliminating the 18.7% display bug.
   - Fixed Academic Points math: accurately calculates Q-Points from block high scores and attendance points from attendance logs, resolving the `0 Q-POINTS` bug.
   - Clickable Block Review: block performance cards and question history items are now clickable to immediately open `QuizReview` with questions and explanations.
   - Conference Session Dates & Titles: formats and displays actual conference session dates and lecture titles instead of upload timestamps.
3. **Navigation & Ingestion Upgrades**:
   - Admin Console: top-left shield icon and title are interactive buttons returning directly to Home Dashboard.
   - Main Header: ABFM shield icon in [`components/Dashboard.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/Dashboard.tsx) serves as a Home / Refresh button with smooth top scroll and state reset.
   - Attendance Ingestion: regex header detection in [`components/AttendanceManager.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AttendanceManager.tsx) for flexible title/date matching; [`app/api/admin/bulk-attendance/route.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/api/admin/bulk-attendance/route.ts) logs `created_at` matching the conference session date.

### ▶️ Session Handoff — 2026-09-22 (Antigravity: QOTD Analytics Suite & Anonymous Peer Benchmarking)
**Shipped this session**:
1. **Strict Data & Score Isolation**:
   - QOTD participation and accuracy are tracked strictly within `question_attempts` (`is_qotd = true`) and `user_streaks`.
   - Guaranteed 0 effect on official resident academic block performance (`results` table, Core Curriculum Avg, On-Time %, Academic Points, CCC risk flags, and graduation requirements).
2. **Resident-Facing Anonymous Peer Comparisons**:
   - [`app/api/resident/qotd-comparison/route.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/api/resident/qotd-comparison/route.ts): Built secure API computing anonymous option distractor breakdowns and program-wide benchmarks with explicit sample sizes (`n`).
   - [`components/QuizEngine.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx): Post-unlock QOTD results screen now reveals:
     - **Anonymous Peer Answer Distribution**: Real-time option-by-option distractor bars showing % and count (`n = ... responders`).
     - **Cumulative Standing vs. Anonymous Peers**: Accuracy Benchmark vs. Program Avg with explicit resident sample size (`n = ... residents`), active streak vs. program median, and total lifetime questions answered.
   - [`components/MyStatsModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/MyStatsModal.tsx): Updated QOTD card with dynamic peer standing pill (`+X% vs peers`, `Residency Avg: Y% (n = Z residents)`).
3. **Resident QOTD Stats in Admin Performance**:
   - [`components/AdminPerformance.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AdminPerformance.tsx): Added QOTD streak and accuracy pill to the resident modal header. Added a dedicated `🔥 QOTD` sub-tab alongside Questions and Attendance with an academic isolation notice, 4 KPI cards (Questions Answered, Accuracy %, Current Streak, Best Streak), and a chronological question log showing option agreement % (`n = ...`) and 1-click question review.
4. **Dedicated QOTD Analytics Hub**:
   - Created [`components/QotdAnalytics.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QotdAnalytics.tsx) and wired it into [`components/AdminConsole.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AdminConsole.tsx) under Reports:
     - **Top KPIs**: Questions served, Total attempts (n), Program accuracy % (n), Daily participation rate %, 30-Day reach (n), and active streakers.
     - **Cohort & Category Benchmarks**: PGY cohort comparison cards with explicit resident sample size (`n`), category bar meters with sample sizes, and top 5 challenging distractor trap questions.
     - **Daily Questions Timeline & Distractors**: Searchable question history with distractor distribution gauges and expandable slide-down drawers for respondents and pending residents.
     - **Resident Participation Roster**: Sortable table of all residents with answered count (`n`), participation %, accuracy %, active streak, and best streak.
     - **3 CSV Export Modes**: Cohort & KPI summary, Daily question history, and Resident participation roster.
5. **Quality & Type Safety Gates**:
   - Clean `npx tsc --noEmit` (0 errors).
   - Clean `npm run lint` (`✔ No ESLint warnings or errors`).
   - Clean `npm run build` (all 19 routes and dynamic endpoints generated successfully).

### ▶️ Session Handoff — 2026-09-22 (Antigravity: PWA Offline Resilience & DB Verification)
**Shipped this session**:
1. **PWA Offline Shell & Static Asset Caching**:
   - Upgraded [`public/sw.js`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/public/sw.js) with `install`, `activate`, and `fetch` lifecycle handling (`fmc-pwa-v2`). Pre-caches root shell, manifest, PWA icons, and Ascension branding assets.
   - Network-First navigation caching ensures residents never encounter browser offline dinosaur screens.
   - Stale-While-Revalidate caching for `_next/static` bundles, icons, and fonts for immediate load times.
   - Added [`components/ServiceWorkerRegister.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/ServiceWorkerRegister.tsx) in [`app/providers.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/providers.tsx) to automatically activate offline capabilities on initial visit.
2. **Hospital Cellular Dead Zone Resilience**:
   - Created [`lib/offlineSync.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/lib/offlineSync.ts) for real-time local mirroring of active quiz sessions, question answers, countdown, and pending submissions queue.
   - [`components/QuizEngine.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx): Mirrors state immediately on every answer; gracefully queues completions in local storage if offline or if network fails, immediately displaying results and explanations without blocking alert modals.
   - Automatically synchronizes queued completions to Supabase when reconnected.
   - Created [`components/OfflineIndicator.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/OfflineIndicator.tsx) to provide real-time connection status reassurance.
3. **Database Migration Tracking**:
   - Added `20260918_add_is_repeat_to_questions.sql` to Admin Action Required list in `ROADMAP.md` and verified column status.

**Workflow gate:** `npx tsc --noEmit` exits 0 (zero errors); `npm run lint` exits 0 (zero warnings); `npm run build` exits 0 (clean static page generation across all 17 routes).

### ▶️ Session Handoff — 2026-09-20 (Antigravity: Codebase Hardening & Tech Debt #12)
**Shipped this session**:
1. **React Hook Hygiene & Zero-Warning Builds**:
   - Resolved all React Hook exhaustive-deps warnings across critical core components:
     - [`app/page.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/page.tsx): Added `envMissing` to `useEffect` dependency array.
     - [`components/CurriculumManager.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/CurriculumManager.tsx): Added `block_schedule` to `allAcademicYears` dependencies.
     - [`components/QuestionBankManager.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuestionBankManager.tsx): Memoized `allQuestions`, wrapped `handleDelete` & `openEditModal` in `useCallback` ahead of `columns`, updated `columns` dependencies, and eliminated duplicate helper functions.
     - [`components/QuestionCard.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuestionCard.tsx): Introduced `lastQuestionIdRef` to guard tool resets when question ID changes; stored `onToolsChange` in `onToolsChangeRef` to eliminate infinite re-render cycles while satisfying hook dependencies.
     - [`components/QuizEngine.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx): Expanded `initQuiz` dependency array; added `submitQuizRef` and `handleFinishRef` to stabilize the global keyboard shortcut listener.
     - [`components/RosterManager.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/RosterManager.tsx): Wrapped `fetchRoster` and `handleDeletePerson` in `useCallback` and stabilized column memoization.
   - `npm run lint` now exits cleanly with `✔ No ESLint warnings or errors`.
2. **Type Tightening (Tech Debt #12 Follow-Through)**:
   - Replaced loose and pervasive `any` types with strict types from `lib/types.ts`:
     - [`components/Login.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/Login.tsx): Replaced `user: any` on `onLogin` with `User`.
     - [`components/CustomBuilderScreen.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/CustomBuilderScreen.tsx): Typed `user: User`, `allQuestions: Pick<Question, 'id' | 'year' | 'category'>[]`, `userAttempts: Pick<QuestionAttempt, 'question_id' | 'is_correct'>[]`, and typed category stats.
     - [`components/Dashboard.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/Dashboard.tsx): Defined and exported complete `StartQuizOptions` interface; typed `profile: Profile | null`, `onProfileUpdate: (updatedProfile: Profile) => void`, `s: QuizSession`, `aq: AssignedQuiz`.
     - [`components/MyStatsModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/MyStatsModal.tsx): Replaced `any` with `Profile | null`, `Result[]`, `UserBadge[]`, `Question[]`, and typed review items.
     - [`components/AchievementsModal.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AchievementsModal.tsx): Standardized `userBadges: UserBadge[]`.
     - [`lib/types.ts`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/lib/types.ts): Extended `Result` with `review_data?: ReviewDataItem[] | null; attendance_date?: string | null;`, defined `ReviewDataItem`, and extended `UserBadge` with badge display metadata (`name`, `icon`, `description`, `type`, `badges`).
     - [`components/AdminPerformance.tsx`](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/AdminPerformance.tsx): Aligned `openReview` hydration mapper with `ReviewDataItem`.
3. **Repository Housekeeping**:
   - Cleaned root workspace clutter:
     - Relocated 38 loose root diagnostic/migration scripts into `scripts/archive/` (`apply_sql.js`, `carve.js`, `check_*.js`, `fix_*.js`, `generate_*.ps1`, `test_*.js`, etc.).
     - Added `scripts/archive/README.md` documenting historical purpose.
     - Moved large offline text dumps (`scratch_pdf_dump.txt` [6.4MB], `scratch_pdf_json.json` [29.1MB], `candidate_questions.md`, `image_candidates.md`, `spot_check_report.md`) into `data/scratch/`.

**Workflow gate:** `npx tsc --noEmit` exits 0 (zero errors); `npm run lint` exits 0 (zero warnings); `npm run build` exits 0 (clean static page generation across all 17 routes).

### ▶️ Session Handoff — 2026-09-20 (Antigravity)
**Shipped this session**:
1. **Mobile Layout Prioritization & Reordering**:
   - **QOTD to the Top**: Positioned Question of the Day as priority #1 on mobile screens (`order-1 md:order-1`).
   - **Active Block / Resume Block**: Ordered as priority #2 (`order-2 md:order-3`).
   - **Quiz Builder**: Ordered as priority #3 (`order-3 md:order-2`).
   - **Board Review Blocks**: Positioned right after the quick-action row, eliminating excessive mobile scrolling.
   - **Desktop Layout Preserved**: The desktop 2-column sidebar and 3-column top action row remain completely unchanged.
2. **Mobile Quick-Access Row (3 App-Icon Cards)**:
   - Replaced the 700px+ vertical left sidebar on mobile (`< md`) with a compact, single-row (~80px height) trio of app-icon cards:
     - 🏆 **Performance**: Shows AP total and rank badge (`{totalPoints} AP · #{myRank}`); opens `MyStatsModal`.
     - 🎖️ **Badges**: Shows active streak (`🔥 {streak}d`) or total badges earned; opens `AchievementsModal`.
     - 📊 **Leaderboard**: Shows standing (`Rank #{myRank}`); opens the dedicated **Mobile Leaderboard Modal**.
3. **Mobile Leaderboard Modal**:
   - Built a dedicated mobile modal displaying active streaks (`🔥 QOTD` and `⚡ Block`), the Academic Points Leaderboard with the resident's rank, and the Class Leaderboard with interactive YoY drilldowns.

**Workflow gate:** `npx tsc --noEmit` + `npm run build` both pass cleanly.

### ▶️ Session Handoff — 2026-09-07 (Antigravity)
**Shipped this session**:
1. **1-Click G-Suite / Gmail Email Workflows (Admins & Faculty Advisors)**:
   - Built a dedicated email helper (`lib/emailHelper.ts`) providing direct 1-click Gmail web compose URL generation (`mail.google.com/mail/?view=cm...`) with automatic `mailto:` fallback. Sends emails directly through the user's authenticated Ascension Google Workspace account with zero third-party software, API keys, or DNS records.
   - **For Faculty Advisors (Individual Advisees)**: Added a direct **Email Advisee (`Mail`)** button to every advisee card in `AdviseeQuickAccessCard.tsx`, auto-populating their exact core average, on-time percentage, overdue blocks, flags, and recommended review areas.
   - **For Faculty Advisors (Bulk)**: Upgraded **"Email Advisees"** to place all assigned advisees in `Bcc:` with a formatted cohort update and dashboard links.
   - **For Super Users / Admins (Block Reminders)**: Added a **"📢 Remind Incomplete (N)"** button in the By-Block Drilldown modal (`AdminPerformance.tsx`) that automatically finds all incomplete residents and generates a pre-filled reminder in `Bcc:`. Added individual row nudge buttons for each uncompleted resident.
   - **For Program Leadership (Advisors Update)**: Upgraded "Email Advisors" to put faculty in `Bcc:` and open directly in Gmail.
2. **Faculty Advisor Suite & Weak Category Drilldown**: Loaded per-quiz `category_stats` across results in `useAdminData` to compute real-time category performance for each advisee. Advisee cards feature color-coded accuracy pills (<50% red, 50–65% amber, ≥65% emerald) with a 1-click **Target (`🎯`)** shortcut that pre-configures remediation practice quizzes.
3. **Advisor Meeting Confirmation Log (+1 AP)**: Built `/api/faculty/advisor-meeting` to allow faculty advisors to verify and log 1-on-1 block review meetings directly from the Advisee Hub, record discussion notes, and award 1 Academic Point to the advisee while preventing duplicate block claims.
4. **1-Click Printable Advisee Dossier (PDF)**: Created `AdviseeDossierModal.tsx` for semi-annual faculty review meetings and Clinical Competency Committee (CCC) portfolios, featuring Ascension St. Vincent's branding, cohort overview matrices, KPI scorecards, weak areas, block submission and meeting logs, and dual signature lines.
5. **Dashboard Layout Optimization & Decluttering**:
   - Swapped **My Performance** to the very top of the left sidebar above Achievements.
   - Restructured the top of the right column into 3 compact, squarish cards (**QOTD**, **Quiz Builder**, and **Resume Saved Block / Active Scheduled Block Jump**).
   - Positioned the **Advisee Hub** directly beneath the 3 top blocks with a default-collapsed sleek banner and persistent `localStorage` toggle.
   - Protected the resident view (Advisee Hub is completely hidden for non-faculty/non-admins), elevating assigned quizzes and scheduled curriculum blocks high above the fold.
6. **Theme & Highlighter Refinement**: Finalized pitch-black OLED Midnight Mode (`#000000`), electric blue dark mode highlighter (`#2563eb`) with bold text, and dark theme consistency across all pre-quiz and setup modals.

**Workflow gate:** `npx tsc --noEmit` + `npm run build` both pass cleanly.

### ▶️ Session Handoff — 2026-09-06 (Antigravity)
**Shipped this session**: 
1. **Repository Housekeeping**: Cleaned up the project root by moving 5 untracked diagnostic/scratch scripts into `scripts/` (`check_cron_logs.js`, `check_keisha.js`, `fix_late_results.js`, `insert_badge.js`, `list_crons.js`).
2. **Resident Risk Tier 2 Web Push Notifications**: Fully implemented automated push digests in `/api/cron/faculty-digest`. Connects to live curriculum completions and evaluates risk via `lib/residentRisk.ts` (due blocks, overdue counts, curriculum averages, on-time rates, declining score trends).
3. **Personalized Advisor & Program Alerts**: Formats tailored push messages:
   - For Faculty Advisors: Pinpoints specific advisees needing attention with exact triggers (e.g. `Dr. Roland (1 block overdue), Dr. Miller (Avg 60%). Tap to review advisees.`) or confirms all advisees are on track.
   - For Program Leadership: Delivers an executive cohort summary (`🚨 Program Risk: N Residents Flagged`).
4. **Deep Linking & Developer Control**: Enhanced `app/page.tsx` to automatically open the Admin Console Performance tab when arriving via push notification (`/?admin=performance`). Added `?dryRun=true` and `?force=true` query parameters for testing.
5. **Anki Deck Export & Tri-Theme Dark Mode**: Decoupled question joins with batch queries for Anki export; full Light, Dark, and Midnight OLED themes across all components.

**Workflow gate:** `npx tsc --noEmit` + `npm run build` both pass cleanly.

### ▶️ Session Handoff — 2026-06-16 (Antigravity)
**Shipped & pushed to `main` this session**: 
1. **Gamification Fixes & Improvements**: Adjusted the resident point structure to strictly award 2 points for blocks completed on time or early, removed bonus block points, and stopped negative logic. 
2. **New Achievements**: Implemented `Half Iron Man` (70 questions) and `Comeback Kid` (+20% improvement). Added `Top of the Class` badge with an automated monthly `pg_cron` snapshot system.
3. **Pre-start UI Flow**: Added an "Abandon Quiz" button for resumed quizzes that deletes uncompleted session progress without triggering gamification penalties. Renamed UI elements to say "Total Academic Points".
4. **Block Reminders**: Built a fully automated Thursday reminder system using a Vercel cron job that scans the `block_schedule` and dispatches Emails via Resend and Web Push notifications to any residents who have not completed the upcoming block.

**Workflow gate:** `npx tsc --noEmit` + `npm run build` both pass at this commit.

### ▶️ Session Handoff — 2026-06-13 (Antigravity)
**Shipped & pushed to `main` this session**: 
1. **Dashboard Layout**: Pinned the "Demo Quiz" to the top of the dashboard regardless of sort settings. Moved the QOTD to the main dashboard column above the Quiz Builder.
2. **Weekend QOTD**: Added a persistent QOTD card on weekends that displays a custom message and includes a "Past QOTDs" button with a calendar icon.
3. **Snapshot Cleanup**: Implemented year-over-year filtering directly inside the `MyStatsModal` (Snapshot component). Improved the middle column grid rendering for smaller screens to prevent text overlap.
4. **Email Invites**: Consolidated mass-invite functionality in the Roster Manager, drafted unified intro templates including PWA installation/notification instructions.

**▶️ Recommended next task**: Tech Debt #12 — Replace pervasive `any` types throughout the codebase.

**Workflow gate:** `npx tsc --noEmit` + `npm run build` both pass at this commit.

### ⚠️ Action Required From Admin
- [x] **Sprint 5 step 1**: SQL migration `migrate_blocks_question_ids.sql` run in Supabase ✅
- [x] **Sprint 5 step 2**: ~~Open the app → Admin Console → **Curriculum** → click **"Initialize N Blocks"** to lock in question sets~~ *(Deprecated: the old "Block Builder" tab was merged into the new Curriculum Manager on 2026-05-18 and fixed blocks are now automatically enforced).*
- [x] **2026-05-14 — Profile Names Migration**: `migrate_profiles_split_names.sql` — adds `first_name`/`last_name` to `profiles`. ✅
- [x] **2026-05-18 — Block Archiving Migration**: `migrate_blocks_archive.sql` — adds `is_archived` to `blocks`. ✅
- [x] **2026-05-20 — YoY Schema Migration**: `migrate_yoy_schema.sql` — adds `cohort_year`/`track`/`pgy_override`/`status`/`graduated_year` to `authorized_roster`, backfilled. ✅
- [x] **2026-05-20 — Roster RLS Fix**: `fix_roster_rls.sql` — roster had RLS enabled but no SELECT policy, silently hiding all rows. ✅
- [x] **NEXT — Roster Split-Names Migration**: `migrate_roster_split_names.sql` — Adds `first_name`/`last_name` to `authorized_roster` so tables sort by true last name. **Admin must run it in Supabase.**
- [x] **NEXT — Tighten RLS Policies**: `tighten_rls_policies.sql` — Secures write access to core tables, restricting it to admins and faculty. **Admin must run it in Supabase.**
- [x] **NEXT — Academic Year Tagging**: `migrate_academic_year.sql` — Adds `academic_year` to `results` and `blocks` for historical dashboard filtering. **Admin must run it in Supabase.**
- [x] **NEXT — Phase 3 QOTD & Push**: `migrate_qotd_reactions.sql` and `migrate_push_subscriptions.sql` — Adds the tables required for Web Push notifications and Question of the Day emoji reactions. **Admin must run it in Supabase.**
- [x] **Punctual QOTD Notifications (pg_cron)** ✅ *(2026-06-05)*: `migrate_qotd_pgcron.sql` run + verified in Supabase (`pg_cron` + `pg_net` enabled; test push returned `200 "Morning QOTD notifications processed."`). The redundant Vercel cron (`vercel.json`) and GitHub Actions workflow were removed in the same deploy — **pg_cron is now the single scheduler.** Note: `CRON_SECRET` was rotated to a new value on this date.
- [x] **2026-06-08 — QOTD Top-Up Engine**: `20260608_qotd_topup.sql` — adds a `UNIQUE(question_id)` recycle guardrail to `qotd_schedule` plus the `qotd_topup()` function that powers the Annual Rollover "Update Daily Question pool" button. ✅ **Run by admin 2026-06-08.**
- [x] **2026-06-08 — Badge Catalog Expansion**: `20260608_badges_expansion.sql` — seeds the 9 new achievement badges (Ironman, block-streak ladder, Sharpshooter, Early Bird, Weekend Warrior, Perfectionist, Procrastinator) and removes the duplicate "Marathoner". ✅ **Run by admin 2026-06-08 — new badges now live.**
- [x] **2026-06-11 — Over Achiever Badge**: `20260611_over_achiever_badge.sql` — seeds the new "Over Achiever" milestone badge to the catalog so it shows as locked in the UI. **Admin must run it in Supabase.** ✅ *(Run by admin 2026-08-17)*
- [x] **2026-09-18 — Repeat Questions Migration**: `20260918_add_is_repeat_to_questions.sql` — adds `is_repeat` to `questions` and flags known duplicate questions. ✅ *(Run & verified in Supabase 2026-10-12)*
- [x] **2026-10-20 — User Flagged Questions Migration**: `20261020_user_flagged_questions.sql` — creates `user_flagged_questions` table with RLS for persistent cross-device flags. (The app already operates seamlessly via local storage fallback). ✅ *(Run & verified in Supabase 2026-11-24)*
- [x] **2026-10-20 — Systems Challenge Badges Migration**: `20261020_systems_challenge_badges.sql` — seeds the 4 new challenge badges (Systems Explorer, Repeat Master, Pearl Diver, ITE Sprint) into the catalog so they display as locked until earned. ✅ *(Verified live in Supabase `badges` table 2026-11-24)*
- [x] **Environment Setup**: Node.js installed, `npm install` run. ✅ *(Note: `@tanstack/react-query` added 2026-05-20)*

### 🎯 Phase 2 — Final Items ✅
- [x] **Sprint 4B** — Browse + per-question Edit UI for the question bank ✅
- [x] **Roster Edit/Archive** — finish the Roster CRUD ✅
- [x] **Custom URL** — DNS/Vercel config only, no code change ✅
- [x] **Question-level Analytics** (Moved to Phase 5 Wishlist)

---

## 🔧 Code Review — Tech Debt & Hardening
*Opened 2026-06-08 (Claude) from a full deep-dive review. User reviewed and approved all items; we're working **top-to-bottom**. Most are small. None change the resident-facing 1:1 look — they're security, correctness, and maintainability fixes. Each item notes the file(s) involved so any agent can pick it up.*

**🔴 Security & data exposure**
- [x] **1. Delete the open `/api/email` route.** ✅ *Done 2026-06-08 (Claude).* Removed `app/api/email/route.ts` (an open, unauthenticated Resend relay). *(Note: `resend` remains in `package.json` because it is still used by `app/api/cron/block-reminders/route.ts`.)*
- [x] **2. Put all RLS policies under version control.** Some tables' policies live only in the Supabase dashboard — notably **`results`** (the leaderboard depends on a read policy that exists in no migration file) and the **`question_attempts`** read policy (see #3). Export the live policies into a `supabase/migrations/` file so the repo is the source of truth and the DB is reproducible.
- [x] **3. Stop shipping every resident's raw scores to the browser; verify cohort-stats RLS.** The dashboard leaderboard pulls **all** `results` rows (emails + per-topic scores) client-side (`hooks/useDashboardData.ts`). Related: QOTD "cohort performance" reads `question_attempts` across users — so either (a) those stats are silently self-only (if the policy is still `auth.uid() = user_id`), or (b) the policy was loosened in the dashboard and every resident can read everyone's per-question history. **Verify the live policies**, then move leaderboard + cohort aggregation server-side (a Postgres function/view) so only summaries leave the server.
- [x] **4. (minor) Tighten the unauthenticated routes.** `app/api/auth/verify-roster` lets anyone enumerate the roster (returns name/pgy/role per email); `app/api/web-push/subscribe` trusts a client-supplied email. Add basic rate-limiting / identity checks.

**🟠 Correctness bugs**
- [x] **5. "Review incorrect questions" includes mastered questions.** In `components/QuizEngine.tsx` the `pool === 'incorrect'` path grabs any question ever answered wrong, even if a later attempt was correct (the code comment flags it as "simplified"). Fix to "the most recent attempt was incorrect."
- [x] **6. Push-notification icons 404.** `public/sw.js` references `/icon-192x192.png` and `/badge-72x72.png`, but the icons live under `/icons/` and no badge file exists. Point them at real paths (and add a badge asset).
- [x] **7. "Unused questions" pool can under-fill.** `pool === 'unused'` fetches `count × 10` then filters client-side, so a heavy user can get fewer than requested. Use a server-side `NOT IN` / RPC.
- [x] **8. Biased shuffle.** `sort(() => Math.random() - 0.5)` (QuizEngine, question delivery order) isn't uniform. Replace with Fisher–Yates.

**🟡 Performance & maintainability**
- [x] **9. Gamification fires 20+ sequential DB calls per submit.** `lib/gamification.ts` does a select-then-insert for every badge/club threshold. Move into one Postgres function (or batch + upsert).
- [x] **10. `SUPER_ADMIN_EMAILS` is duplicated in ~7 places** (`lib/roles.ts`, four API routes, a component, the SQL helper). Centralize so adding/removing an admin can't drift out of sync.
- [x] **11. Re-enable build-time type/lint checks.** `next.config.js` sets `ignoreBuildErrors`/`ignoreDuringBuilds: true`. `tsc` passes clean today, so flip them back on to restore the safety net.
- [x] **12. Replace pervasive `any` types** (`user`, `profile`, `question`, …) with the interfaces already in `lib/types.ts`, so the `tsc` gate actually protects those paths.
- [x] **13. Improve highlighter function and stability.**
- [x] **14. Consolidate loose SQL files.** ~30 ad-hoc `*.sql` files + large data dumps sit in the repo root; only 2 are in `supabase/migrations/`. Move into one ordered migrations folder so it's clear what's been applied.

---

## 📍 Phase 1: Stabilization & User Feedback (Complete)
*Goal: Address feedback from initial cloud testing and fix core UI/Auth issues.*

### UI & UX Improvements
- [x] Fix Dashboard Header (`Noon Conference Blocks` -> `FMC Board Review App`)
- [x] Implement `formatDisplayName` utility for "Dr. LastName" format
- [x] Update Dashboard and Admin screens to use `formatDisplayName`
- [x] Add `name` and `id` attributes to Login forms for Chrome Autofill stability
- [x] Replace favicon with premium medical icon (Using app book icon for now)

### Registration & Auth
- [x] Update Signup Form: Add First Name, Last Name, and Password Confirmation
- [x] Update Signup Logic: Map first/last name to `profiles` table
- [x] User Profile Settings: Allow users to update name, email, and password
- [x] Implement "Forgot Password" link and Supabase reset flow
- [x] Create `/auth/callback` page to handle password reset redirects

### Admin & Data
- [x] Wire up "Add Authorized Person" button in Roster Manager
- [x] Finalize "What's New" dynamic parsing from this Roadmap
- [x] **[Data Fix]** Run `import_roster.sql`, `import_questions.sql`, and `import_history.sql`

### Code Quality & Stability
- [x] Comprehensive code review of `33e12a1` (1:1 legacy alignment commit) — see `REVIEW_FINDINGS.md`
- [x] **[Bug Fix]** Login.tsx: Added missing `useEffect` import (was causing runtime error on changelog fetch)
- [x] **[Bug Fix]** Login.tsx: Added missing closing brace to `handleSignUp` function (was causing build failure)
- [x] **[Recommended]** Create `lib/types.ts` with shared interfaces (User, Profile, Question, Result, Block)
- [x] **[Recommended]** Add React Error Boundaries around main app sections (`app/error.tsx`)
- [x] **[Recommended]** Add `aria-label` and `role="timer"` to QuizEngine countdown for accessibility

---

## 📍 Phase 2: The "Admin Overhaul" & Logic Engine (Complete)
*Goal: Move the source of truth to the app and implement "Set and Forget" block logic.*

### Dynamic Quiz Engine
- [x] **[Pivoted 2026-05-13]** ~~Category-Based Block Logic~~ → **Fixed Assigned Question Sets per Block**: Curriculum blocks now have a fixed `question_ids` list so every resident sees the same questions (order shuffled per resident). Enables cross-resident comparison to identify knowledge gaps. Category-based sampling preserved for Mixed Review & Weakest Topics.
- [x] Implement/Restore "Demo Quiz" functionality.
- [x] ITE Priority Sorting: Prefer newest ITE years first in the question pool (still applies to Mixed Review / Custom Builds).
- [x] Implement "Mixed Review" preset (random across most recent 3 ITE years, 5-200 Qs) — intentionally per-resident random.
- [x] **[NEW]** "Weakest Topics" Custom Block: Auto-generate a block targeting the user's lowest-scoring categories — intentionally per-resident.
- [x] **[NEW]** Cross-Platform Save State: Quiz progress synced to user account (start on desktop, resume on mobile, etc.).
- [x] **[Claude] [NEW]** Block Builder UI: Admin can view all blocks, see init status, auto-populate from category filters with one click, or manually curate questions with category/year/search filters. Save warns if residents have already taken the block. *(Superseded 2026-05-18 — merged into `CurriculumManager.tsx` + `BlockEditor.tsx`.)*

### Quiz Tools & Accessibility
- [x] **[NEW]** Text Resizing: Allow users to adjust question/answer font size (A-/A+ toolbar, persists via localStorage).
- [x] **[NEW]** Highlight Tool: Allow users to highlight key text within question stems (session-persistent across navigation).
- [x] **[NEW]** Strikeout Tool: Allow users to strike out answer choices they've eliminated (session-persistent across navigation).
- [x] **[Claude] [NEW]** ITE Freshness Window: questions older than the last 3 ITE years are hidden by default from Custom Builder year picker, Block Builder filter dropdown, and auto-populate flows. Residents/admins can opt-in via a "Show legacy ITEs" toggle that surfaces a confirmation warning ("Using ITE questions more than 3 years old may not reflect current guidelines or recommendations"). DB unchanged — filter applied at presentation time only.

### Permissions & Access Control
- [x] **[Claude] [NEW]** Implement 3-Tier Role System: `Resident`, `Faculty`, `Admin` — centralized in `lib/roles.ts` (`getUserRole`, `isAdmin`, `isFaculty`, `canAccessAdmin`).
- [x] **[Claude] [NEW]** Faculty View: Access to performance stats + "My Advisees" filter — faculty now see a filtered AdminConsole (Performance tab only) with a "My Advisees" sub-tab defaulted on entry.
- [x] **[Antigravity] [NEW]** Admin Designation UI: Allow assigning admin roles directly from the Roster Manager dashboard.

### Admin Console Redesign
- [x] **[Claude]** Implement Sidebar navigation for Admin Console — left rail with grouped sections (Reports / Program Management / Content / System), mobile-collapsible.
- [x] **[Claude & Antigravity]** Create dedicated "Roster Management" center (Add/Edit/Archive) — Roster tab surfaces RosterManager from the sidebar; **Add**, **Edit**, and **Archive** all fully implemented.
- [x] **[Claude]** Build "Attendance Center" (Bulk import and manual tracking) — Bulk import via NI paste working in AttendanceManager; manual tracking deferred.
- [x] **[Claude]** Create "Block Schedule" manager (Topic + Date range selection) — new `BlockScheduleManager.tsx` with active/upcoming/past sections and create/edit/delete flows. *(Superseded 2026-05-18 — merged into `CurriculumManager.tsx`.)*

### Infrastructure & Branding
- [x] Configure Custom URL (Custom Domain setup) — Configured `brq.stvfamilymed.org` via Squarespace/Vercel.

### Question Management (Durable Link)
- [x] **[Claude] [Pivoted]** ~~"Google Sheets Master Sync"~~ → **CSV Bulk Import + In-App Edit** workflow chosen instead — sheet becomes optional AI scratch pad, app owns the question bank. See changelog 2026-05-13.
- [x] **[Claude]** Build spreadsheet validation engine (Catch errors before they hit the app) — implemented in `lib/csvImport.ts` (`parseAndValidate`): required-field check, category resolution with alias-correction, correct-index bounds check, truncated-text warnings, duplicate detection.
- [x] **[Claude]** Bulk CSV Import UI — `components/QuestionImporter.tsx`: paste or upload .csv, validate with per-row error/warning preview, duplicate toggle, confirm-then-write to Supabase. Wired into Admin Console under Content → Questions.
- [x] **[Claude]** Sprint 4B: Browse + per-question Edit UI for existing questions in the bank — fully implemented via new `QuestionBankManager`.

---

## 🛠️ Feedback Backlog / Hotfixes
*Items identified during testing to be addressed before or during Phase 3.*
- [x] **[Antigravity]** **Highlighter Tool**: Redesigned as a toggle mode with click-to-remove functionality.
- [x] **[Antigravity]** **Board Prep Gem**: Headings restored; full AI generation scheduled for Phase 3.
- [x] **[Antigravity]** **Evidence Link**: Added AAFP Search and Review Topic buttons to explanations.
- [x] **[Antigravity]** **Submit Button**: Implemented mandatory submit-before-grading workflow.
- [x] **[Antigravity]** **Autofill Login**: Form attributes hardened (Note: browsers tie these to domain).
- [x] **[Antigravity]** **Admin Console Loading**: Fixed via 30s timeouts and comprehensive Error UI.
- [x] **[Antigravity]** **Profile Name Update**: Resolved infinite spinner via robust promise handling.
- [x] **[Antigravity]** **Question Bank Sorting**: Fixed query error on missing `created_at` column.
- [x] **[REGRESSION 2026-05-14, fixed Claude]** **Profile Name Update — still spins**: Root cause was a single 30s outer timeout wrapping three sequential Supabase calls with no per-step timeouts. When the auth-metadata update hung, users sat on the spinner for 30s before any error. Fixed by wrapping each step in `withTimeout(..., 10000)` with step-specific error messages, and making the `authorized_roster` sync non-fatal so a roster mismatch can't break the primary save. Password update flow untouched (separate path, untested).
- [x] **[2026-05-14, fixed Claude]** **Resume Later — silent data loss**: Root cause was a 3s debounce on `syncProgress` whose pending timeout got cancelled on component unmount. Clicking Resume Later within 3s of an answer change discarded the latest state. Added `handleResumeLater` that flushes the current state to `quiz_sessions` immediately (with 8s timeout) before calling `onCancel`. Button now shows a "Saving…" state while flushing. Same handler wired to the top-left back-arrow (same exit intent).
- [x] **[Security 2026-05-19, flagged Claude] [MUST FIX BEFORE LAUNCH]** **Tighten RLS policies on `questions`, `blocks`, `block_schedule`, `authorized_roster`**: Current policies (from `migrate_admin_fixes.sql` and `fix_roster_rls.sql`) grant `ALL` to any `authenticated` user via `USING (true)`. Any logged-in resident could write to the question bank, schedule, block metadata, or roster via direct Supabase API calls — bypassing the UI's admin-only checks entirely. Low practical risk today (small trusted roster) but unacceptable for general rollout. Replace with role-based policies that check `auth.uid()` against an `admin`/`faculty` role in `profiles` for write operations. **Reads can stay open; writes must be locked down.**
- [x] **[Feature 2026-05-20, requested by user — for Antigravity] Real Last-Name Sort**: Tables currently sort the Resident/Member column via `lastName()` in `lib/sorting.tsx`, which takes the **final token** of the full name. Two-part last names ("Jan Dela Cruz" → sorts under "Cruz") sort wrong. **Robust fix (user explicitly wants the real field, not a heuristic):**
    1. Write `migrate_roster_split_names.sql` — add `first_name` + `last_name` to `authorized_roster` (mirror `migrate_profiles_split_names.sql`), idempotent, backfill from `name` (split on first space — then admin hand-corrects two-part surnames). Admin runs it in Supabase.
    2. Update RosterManager Add/Edit modal to capture `first_name`/`last_name` as separate fields (or at least `last_name`), writing them on save.
    3. Update sort accessors — `RosterManager` `rosterAccessor` (`'member'` case) and `AdminPerformance` `residentAccessor` (`'name'` case) — to use `last_name` when present, falling back to the existing `lastName()` heuristic for un-migrated rows. Graceful: works before AND after the migration runs.
    4. The `profiles` table already has `last_name`; could be joined, but `authorized_roster` is the source of truth for names pre-signup, so adding the columns there is cleaner.
- [x] **[Security 2026-05-19, flagged Claude]** **`migrate_admin_fixes.sql` is destructive if re-run**: First statement is `DROP TABLE IF EXISTS public.block_schedule CASCADE` with no guard. File now carries a "DO NOT RE-RUN" header, but the safer fix is to split it into idempotent steps (`CREATE TABLE IF NOT EXISTS …`, conditional ALTERs) before reusing any of it as a template for future migrations.
- [x] **[Perf 2026-05-19 → done 2026-05-20]** ~~`sessionStorage`-backed cache for `useAdminData`~~ **Superseded by the TanStack Query refactor** (2026-05-20) — React Query provides caching, stale-while-revalidate, retries, and dedup, which covers this item and more.
- [x] **[Content Fix]** ITE ID: `4b8bdd70-8355-465d-934c-921776aa375b` (Year: 2023) — Option D has a typo ("Intracutaneous scalp corticosteroid injections 18 Item #49 Item #49 19"). Fixed in database and parsed dataset.
- [x] **[UI/UX Fix]** Highlighting/selection: Character-level selection and highlighting enabled by replacing word-boundary regex with exact match and handling cross-boundary drags.
- [x] **[UI/UX Fix]** Question Tracker (left sidebar in quiz): Compacted grid to 4/5 columns with compact tiles, expanded container height, and auto-scroll into view for active question.
- [x] **[UI/UX Fix]** Strikeout Tool: Prevent users from selecting an answer that is struck out. If an answer is currently selected and then struck out, it is automatically unselected.
- [x] **[Bug Fix]** Cloud sync auto-save selection glitch: Memoized `QuestionCard` and stabilized callbacks/props in `QuizEngine.tsx` so autosave ticks and timer countdowns no longer reset active DOM text selections.
- [x] **[Bug Fix]** Highlighter tool boundary drag: Improved drag & intersection handling so dragging across the question stem bounds captures selection accurately without cancelling.
- [x] **[Feature]** Admin Dashboard ("By Block" view): Clickable block rows with full resident completion drill-down modal showing status (On-Time, Late, Incomplete), score, completion date, points, and direct quiz review.
- [x] **[Feature]** Review Filters: Added "All Questions" | "Missed / Incorrect" | "Correct" toggle filter bar with badge counts in `QuizReview.tsx`.
- [x] **[Feature]** One-Click CSV Exports: Added CSV download buttons to the By-Block Drill-Down modal and Admin Overview table.
- [x] **[Feature]** Admin Overview Search & PGY Filter: Added real-time search input (by resident or advisor) and quick PGY class filter pills (`All`, `PGY-1`, `PGY-2`, `PGY-3`).
- [x] **[Feature]** "Practice Missed Questions" One-Click Retake: Added prominent action on quiz results screen to immediately launch a practice session containing only missed questions.
- [x] **[Feature]** Keyboard Navigation Shortcuts (`A`–`E`, `1`–`5`, `←`/`→`, `Enter`, `?`): Full desktop keyboard shortcuts with built-in modal guide in `QuizEngine.tsx`.
- [x] **[Feature]** Gamification Achievements: Expanded badge ecosystem with rich metadata (*Comeback Kid*, *Streak Master*, *Night Owl*, *Early Bird*, *Sharpshooter*) in `lib/gamification.ts`.
- [x] **[Bug / Reliability]** Push Notification Timeliness & Delivery: Push notifications (morning QOTD, noon release, reminders) are reported as frequently delayed/late and occasionally missing entirely. Investigate Supabase `pg_cron` jobs, VAPID delivery responses, and push subscription staleness handling.

## 📍 Phase 3: Notifications & Intelligence
*Goal: Engagement and advanced analytics.*

### Email Integrations
- [x] Implement Email service provider (e.g. Resend or SendGrid) to restore the legacy functionality of emailing the resident the results of their quiz upon completion.

### Question of the Day (QOTD)
- [x] **[NEW]** **Full QOTD Ecosystem**:
    - [x] **Automated Selection**: Daily job to pick a high-yield question (ITE focus).
    - [x] **Push/Email Notifications**: Alert residents at a set time (e.g., 8:00 AM).
    - [x] **Dedicated QOTD UI**: Quick-access interface for the daily question (separate from full blocks).
    - [x] **Stat Tracking**: Track streak, daily participation rate, and cohort performance.

### Push Notifications
- [x] Implement Web Push API (iOS 16.4+ compatible)
- [x] Add "Notification Settings" to User Profile
- [x] Implement Mid-block and End-block deadline alerts

### AI & Analytics
- [x] Question Analytics Heatmap: Identify "Trend" questions being missed by many.
- [x] ~~Google Gemini Integration: Assist Admins in pulling questions for lectures by topic/keyword.~~ *(Scrapped per admin feedback: strict adherence to verbatim source material, plus no API key available. The custom Gem handles this externally).*
- [x] ~~AI-Generated explanations for incorrect answers (Opt-in)~~ *(Scrapped per admin feedback)*

### Resident Review Experience
- [x] **[NEW 2026-05-14]** **Resident Review Tab**: Dedicated page where residents can revisit questions they answered incorrectly, with quick access to Open Evidence, Board Prep Gem, and Review Topic Material links per question. Goal: reinforce weak areas without restarting an entire block. May overlap with the existing "Weakest Topics" custom block — decide whether to extend that flow or build a separate review surface.

### Curriculum Manager (UI Optimization)
- [x] **[NEW]** **Unified Curriculum Tab**:
    - [x] Merge the "Block Schedule" and "Block Builder" tabs into a single interface.
    - [x] Add explicit ability to **Create New Blocks** (e.g., custom electives).
    - [x] Add explicit ability to **Delete/Archive Blocks**.
    - [x] Hoist data fetching to `AdminConsole` to eliminate loading times when switching tabs.

---

## 🌟 Feature Wishlist (Standalone)
*Goal: Track potential long-term architectural upgrades and standalone feature ideas (decoupled from numbered delivery phases).*

### App Hardening / Reliability
- [x] **Platform Stability**: App hardening to minimize reloads, logouts/sign-ins, and silent failures. Focus on robust error boundaries, graceful fallbacks, and connection resiliency.
- [x] **Caching Balance**: Ensure we strike the right balance between aggressive client-side caching (React Query / Next.js) and data freshness, so users don't have to force-reload (ctrl+F5) to see new blocks or QOTD results.


### Analytics & Reporting
- [x] **Question-level Analytics**: More granular tracking of individual question performance (distractor analysis heatmap).
- [x] **Admin "Reporting" Tab**: Enhanced PDF generation and export tools for program directors.
- [x] **Advisor & Resident Email Workflows**: Resolved via 1-click G-Suite / Gmail integration (and Web Push Tier 2 alerts). Avoids third-party relays and Ascension hospital spam blocks by directly generating pre-filled Gmail web compose tabs from the user's active Ascension account with advisee/resident recipients in Bcc, personalized performance metrics, overdue block flags, and reminders.
- [x] **Faculty Advisor Tools**: Shipped Faculty Advisee Hub, 1-click individual and bulk advisee email check-ins, per-category weak area drilldowns with 1-click targeted remediation assignment, 1-on-1 block meeting confirmation log (+1 AP), and printable CCC Dossier PDF.

### Transition & Infrastructure
- [x] **"Academic Year Transition" Tool**: Handle PGY bumps, archiving old data, and resetting for July 1st (Completed in Phase 4).
- [x] ~~**Migrate Study Materials**: Move PDFs and docs from personal Google Drive to **Supabase Storage**~~ — **Scrapped 2026-06-08 (user decision):** keeping a Supabase Storage mirror in sync with the live Google Drive would be ongoing maintenance for little benefit. Study materials stay on Google Drive.
- [x] ~~**RFID Kiosk Attendance System**~~ — **Scrapped (user decision):** Will not be implemented. Bulk HTML/CSV New Innovations import and manual point awards in Attendance Center serve program needs.

### Learning Features
- [x] **Strict 76s ABFM Exam Timer**: Adjust countdown to 76 seconds per question to reflect official ABFM block pace (95 min / 75 questions) with pre-quiz pace selector.
- [x] **Question Flagging (`🚩 Flag / Unflag`)**: Allow residents to flag questions during any quiz, add optional private notes, and review flagged questions in Resident Review.
- [x] **Custom Quiz "Flagged Only" Pool**: Filter custom quizzes to practice flagged questions only with live capacity indicators.
- [x] **Question Bank Keyword Search (Knowledge Base)**: Real-time full-text search across all 600+ questions, stems, options, explanations, and Board Prep Gems with stop-word filtering and self-test mode.
- [x] **Systems-Specific Challenge Badges**: Targeted achievements (Systems Explorer, Repeat Master, ITE Sprint, Pearl Diver) using precise Systems vs Blueprint terminology.
- [x] **Spaced Repetition / "Incorrects Only" Blocks**: Allow residents to auto-generate a custom block consisting solely of questions they've previously missed to reinforce weak areas.
- [x] **Custom Block Live Capacity Filter**: Add an active live filter when building a custom block. It will show exactly how many questions are available based on the selected criteria (e.g., Cardiology + Unused + 2025 ITE). If the requested number of questions exceeds the available pool, the system will block creation and show a popup error.
- [x] **Faculty-Assigned Custom Quizzes**: Allow advisors or faculty department heads to create custom quizzes and explicitly assign them to specific residents (e.g., for remediation or individual improvement plans). Shipped via `AssignQuizManager.tsx` + `assigned_quizzes` DB table.

### UI & UX
- [x] **Dark Mode Toggle**: Implement a tri-theme system (Light, Dark, Midnight) using custom ThemeContext, CSS variables, and Tailwind `dark:` variants. Systematically updated all hardcoded Tailwind color classes across all screens, modals, quiz engines, and admin views.

---

## 📍 Phase 6: Dual Tagging & ABFM Examination Blueprint Matrix
*Goal: Evolve the question bank, curriculum tools, and performance engines to support full two-dimensional ABFM Blueprint classification — retaining the 15 Organ System categories while populating official ABFM Care Dimensions (`abfm_category`), auditing legacy question classifications, and unlocking dual-matrix filtering across the app.*

### 1. Database Schema & Dual Tag Taxonomy
- [x] **Dual-Field Persistence**: Retain `category` for the 15 canonical clinical organ systems and activate `abfm_category` for the 5 ABFM Types of Care across the full 600-question bank.
- [x] **Canonical Care Dimensions (`CANONICAL_CARE_DIMENSIONS` in `lib/careDimensions.ts`)**:
  - `Acute Care and Diagnosis` (~35–40% of ABFM Board Exam)
  - `Chronic Care Management` (~20–25% of ABFM Board Exam)
  - `Emergent and Urgent Care` (~18–20% of ABFM Board Exam)
  - `Preventive Care` (~15% of ABFM Board Exam)
  - `Foundations of Care` (~5% of ABFM Board Exam)
- [x] **Organ System Category Audit & Alignment**:
  - Extracted Table 4 from official 2023, 2024, and 2025 ABFM ITE Results Handbooks.
  - Aligned all 200 2023 questions with official Table 4 classifications; fixed 24 miscategorized Respiratory questions.
  - Re-filled Block 5 (Pulmonology) with 40 genuine, verified Pulmonary questions.
- [x] **Care Dimension Classification Pipeline**:
  - Classified all 600 questions with official ABFM Care Dimensions from Handbooks and clinical intent.
  - Synchronized across Supabase and exported to [questions.csv](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/questions.csv).

### 2. Block Builder, Question Picker & Flashcards Dual Matrix
- [x] **Dual-Filter Question Picker UI (`QuestionPicker.tsx`)**:
  - Added parallel filter controls: **Organ System** filter chips and **ABFM Care Dimension** filter chips.
  - Added dual badges (`[SYSTEM]` `[CARE DIMENSION]`) and multi-dimensional intersections.
- [x] **Question Card Badges (`QuestionCard.tsx`, `QuestionSearchModal.tsx`)**:
  - Display complementary color-coded badges for both dimensions on all active and review question cards.
- [x] **In-App Flashcards (Leitner Micro-Learning) (`components/FlashcardsModal.tsx`, `lib/flashcards.ts`)**:
  - Built interactive flip-card study mode with 3-box Leitner progression, dual-tag filtering, clinical image zoom, and keyboard shortcuts.
- [x] **Per-User Quiz Sorting (`Dashboard.tsx`, `MyStatsModal.tsx`)**:
  - Sort blocks by curriculum, due date, in progress, status, or title; sort past quizzes by date, score, or title.
- [x] **Timer Pause Modal (`QuizEngine.tsx`)**:
  - Universal timed quiz pause modal with anti-cheating question freeze.

---

## 📍 Phase 7: Housekeeping, Bug Fixing & Quality of Life Polish
*Goal: Polish the resident experience, optimize faculty workflows, eliminate friction points, and solidify codebase health.*

- [x] **Question-Weighted Statistics Engine (`lib/quizMetrics.ts`)**:
  - Centralized question-weighted accuracy calculation (`totalCorrect / totalQuestions * 100`) across all resident, advisor, admin, CCC report, and cron surfaces so quizzes with different question counts (e.g., 10Q custom quiz vs. 40Q block vs. 200Q/300Q mock exam) are weighted proportionally to their question count.
  - Added transparent question fraction sub-labels (`(30/50 Qs)`) in `MyStatsModal.tsx` and `AdminPerformance.tsx`.
- [x] **UI/UX Consistency & Responsive PWA Padding Pass (`MyStatsModal.tsx`, `AdminPerformance.tsx`, `AdminConsole.tsx`)**:
  - Audited and tightened nested padding, modal heights, responsive grid breakpoints, and `env(safe-area-inset-bottom)` across high-density resident and admin Performance Hubs.
- [x] **Edge-Case Resilience & Offline Hardening**:
  - Added deterministic 1,000-row PostgREST pagination & `.in(...)` batching helper (`lib/supabasePagination.ts`) across admin, cron, quiz, stats, search, flashcards, gamification, CSV import, and Anki export queries (`useAdminData.ts`, `useDashboardData.ts`, `faculty-digest/route.ts`, `qotd-analytics/route.ts`, `questionStats.ts`, `gamification.ts`, `anki.ts`, `QuizEngine.tsx`, `CustomBuilderScreen.tsx`, `MyStatsModal.tsx`, `FlashcardsModal.tsx`, `QuestionSearchModal.tsx`, `QuestionImporter.tsx`).
  - Hardened offline sync & local persistence (`lib/offlineSync.ts`, `lib/flaggedQuestions.ts`, `lib/flashcards.ts`, `components/OfflineIndicator.tsx`): idempotent `attemptsSynced`/`qotdSynced` tracking prevents duplicate attempt rows on partial retry, offline question flag/unflag queue reconciles safely on reconnect, Leitner quota pruning safeguards progress, and `visibilitychange` triggers background sync on PWA resume.
- [x] **Faculty & Admin QoL**:
  - Refined block/quiz assignment & rename workflows (`AssignQuizManager.tsx`, `CurriculumManager.tsx`): added 1-click quick-select cohort pills (`My Advisees`, `PGY-1`, `PGY-2`, `PGY-3`), live resident search, dynamic AY PGY labels, unactivated-account guard (`No login yet`), and error propagation checks on block rename.
  - Enhanced attendance reconciliation logging (`app/api/admin/bulk-attendance/route.ts`, `components/AttendanceManager.tsx`): case-insensitive + same-date duplicate detection, itemized reconciliation report banner (`Credited`, `Duplicates Skipped`, `Unmatched`), full paginated history fetch, and one-click CSV reconciliation export.
  - Upgraded CCC printable dossier formatting & export (`lib/cccReporting.ts`, `app/globals.css`, `components/AdminReporting.tsx`, `components/AdviseeDossierModal.tsx`): UTF-8 BOM + expanded metrics in CCC CSV export, dark-mode-proof `@media print` light surfaces, expanded module history (up to 14 rows), and elimination of trailing blank PDF pages.

---

## 💡 Parked Ideas & Future Considerations
*Captured 2026-06-05 and 2026-10-20. Tabled items kept here for future planning.*

- **In-App Flashcards (Leitner Micro-Learning)** *(✅ Shipped 2026-11-10)*: Flip-card micro-learning using Board Prep Gems, rationales, and 3-box Leitner progression.
- **Noon Conference Attendance Workflow Evolution** *(Tabled 2026-10-20)*: Tabled to troubleshoot the 1-screen lecture limitation, prevent group-chat QR photo sharing, and reconcile with New Innovations.
- **Dual ABFM Blueprint Content Domains** *(✅ Shipped in Phase 6 2026-11-10)*: Re-mapping questions to retain both Organ System Categories and ABFM Care Dimensions.
- **Per-user quiz sorting** *(✅ Shipped 2026-11-10)*: Let every user sort their own quiz/block list on Dashboard and My Performance.
- **Pause the question timer during review** *(✅ Shipped 2026-11-10)*: Full timed quiz pause modal in QuizEngine.
- **Review prior quizzes** *(✅ Shipped)*: Lets residents revisit any past quiz under My Performance.
- **Block rename in Curriculum Manager** *(✅ Shipped & Hardened)*: Inline-edit a block's title in `CurriculumManager.tsx`, propagating changes safely to existing `results` and `quiz_sessions`.
- **Quiz Mode vs Practice Mode** *(✅ Shipped — `QuizEngine.tsx`)*: Mode toggle (`Practice` vs `Quiz`) before starting any non-QOTD, non-demo quiz.
- **New Achievements (Badges)** *(✅ Shipped — `lib/gamification.ts`)*:
  - *Top of the Class* *(✅ Shipped 2026-06-16 / 2026-11-20)*: Claimed the #1 spot on the program Academic Points leaderboard (`evaluateLeaderboardBadges` + `take_leaderboard_snapshot`).
  - *Comeback Kid & Comeback Kid (Gold)* *(✅ Shipped 2026-08-18 / 2026-11-27)*: Improved block score by ≥15% (`Comeback Kid`) or ≥20% (`Comeback Kid (Gold)`) compared to the previous block.
- **Red-Team Security & Repo Hygiene (Partially Shipped 2026-12-17 — Remaining Items Tabled for Closed Cohort)**:
  - *Anti-Cheat / Server-Side Quiz Grading & Write Lockdown*: `profiles.role` privilege-escalation trigger and `results` admin policy hardening **✅ Shipped 2026-12-17**; moving full block/custom quiz scoring, Academic Points computation, and advisor-meeting validation strictly server-side with full `results`/`question_attempts`/`user_streaks`/`user_badges` RLS write lockdown remains tabled.
  - *QOTD Server-Side Answer Gating Before 12:30 PM* *(✅ Shipped 2026-12-17)*: Stripped `correct_index` and `explanation` from `/api/resident/qotd-today` before 12:30 PM ET, graded QOTD server-side via `/api/resident/qotd-submit`, and gated `/api/resident/qotd-comparison` option breakdowns until `isPastNoonEastern()`.
  - *Git Repository History Pruning*: Keep repo strictly private; optionally purge historical resident CSVs (`roster.csv`, `attendance.csv`, `results.csv`) and 28 MB `data/scratch/` dumps from Git history using `git filter-repo` if repo access is ever widened.

## 🗄️ Abandoned / Dropped Ideas
*Features explicitly evaluated and dropped to maintain app simplicity, clinical validity, and academic rigor.*

- ~~**Daily 5 Adaptive Quiz**~~ — **DROPPED 2026-11-10 (user decision):** Scratched to preserve high resident daily participation and focus on the primary Question of the Day (QOTD). Daily adaptive 5-question quizzes risked resident quiz fatigue and diluted the structured 40-question curriculum blocks. Micro-learning and rapid review needs are now directly served by the newly shipped Leitner In-App Flashcards system.
- ~~**Scaled Score & Pass Probability Predictor**~~ — **DROPPED 2026-10-20 (user decision):** ABFM uses a proprietary Bayesian IRT model and does not publish raw-to-scaled conversion tables. Setting arbitrary score thresholds without empirical data is statistically unsound and gives misleading pass probabilities.
- ~~**ACGME Milestone Competency Mapping**~~ — **DROPPED 2026-10-20 (user decision):** Residency board prep is organized around clinical systems; the existing score tracker, category radar charts, and CCC Dossier fulfill residency requirements without redundant ACGME milestone grids.
- ~~**Noon Conference In-App QR Code**~~ — **DROPPED 2026-10-20 (user decision):** Disrupts 1-screen lecture presentations, enables group-chat photo fraud, and creates dual records with New Innovations (the official legal record). Bulk HTML/CSV NI import remains the single source of truth.
- ~~**Migrate Study Materials to Supabase Storage**~~ — **DROPPED 2026-06-08 (user decision):** Keeping a Supabase Storage mirror in sync with live Google Drive is ongoing maintenance for little benefit.
- ~~**RFID Kiosk Attendance System**~~ — **DROPPED (user decision):** Physical kiosk hardware deemed unnecessary; bulk NI import and manual awards serve program needs.
- ~~**AI-Generated Explanations & Gemini Question Pulling**~~ — **DROPPED (user decision):** Strict adherence to verbatim source material required; no hallucination risk permitted.

### 🔒 Security / Maintenance Notes
- **2026-06-05 — dotenv ad / agent-bait silenced & pinned (Claude)**: `dotenv@17.4.2` (genuine npm package; used only in `scripts/*.ts` dev tooling, **never** in the production bundle) prints rotating console "tips," one of which — `⌁ auth for agents [www.vestauth.com]` — is third-party bait aimed at AI agents. Confirmed it's only a console string: no network calls, no install/postinstall hooks, no exfiltration. Mitigation: added `quiet: true` to all 15 `dotenv.config()` calls in `scripts/`, and pinned `dotenv` to exact `17.4.2` (dropped the `^`) so `npm update` can't silently pull a more aggressive ad build. The domain was not visited. (Note: affects any project using this dotenv version.)
- **2026-11-24 — Supabase Free Plan Egress / Log Quota Awareness (Antigravity)**: Project runs on Supabase Free Plan (5 GB egress / 1 GB log ingestion monthly limits). Normal daily traffic is near 0 MB/day, but bulk scripts or repeated full-table (`questions` ~1.15 MB, `question_attempts` ~1.9 MB) queries can trigger multi-GB spikes. **AI assistants must alert the user before running heavy bulk DB scripts/loops** or adding frequent polling/refetching.

## 📅 Recent Updates (Changelog)
*These items will appear in the app's "What's New" modal. Newest entries on top.*

### 2026-12-17 — Security Hardening: Profile Role Lock & Pre-12:30 PM QOTD Answer Gating (Antigravity)
*   **QOTD Server-Side Answer Gating:** Today's QOTD (`correct_index`, `explanation`, server-side grading, and peer option breakdowns) is now strictly gated server-side until `12:30 PM ET` via `/api/resident/qotd-today`, `/api/resident/qotd-submit`, and `/api/resident/qotd-comparison`.
*   **Database Role & Policy Hardening:** Added a `BEFORE INSERT OR UPDATE` trigger on `profiles` to prevent client-side role escalation and updated the `results` admin `SELECT` policy to use `is_admin_or_faculty()`.

### 2026-12-15 — 10 New Achievement Badges (Antigravity)
*   **AI Tutor Badges:** Added `Tutor Explorer` (🤖) for breaking down a revealed question with the AI Board Prep Tutor and `Guideline Sleuth` (🔎) for verifying clinical recommendations with **Check Current Guidelines**.
*   **Remediation, Flashcard & Volume Milestones:** Added `Phoenix Rising` (🐦‍🔥, 25 redeemed misses), `Clean Slate` (🧼, 50 redeemed misses), `Flashcard Virtuoso` (🧠, 100 Box 3 cards), `2.5k Club` (🛰️), `3k Club` (💫), `Sharpshooter III` (🔱, 20-day QOTD correct streak), `Conference Champion` (🎙️, 25+ sessions), and `Grand Rounds Legend` (📜, 50+ sessions).

### 2026-12-14 — Controlled In-App AI Board Prep Tutor & Faculty Audit Queue (Antigravity)
*   **In-App AI Board Prep Tutor (Replaces Retiring External Gems):** Added a grounded **AI Board Prep Tutor** drawer across all post-reveal study views (Practice Mode explanations, Quiz Reviews, Flashcards, Weak Areas, and revealed Question Bank Search items) while preserving verbatim ABFM critiques as primary truth.
*   **Anti-Hallucination & Exam-Integrity Guardrails:** Strictly locked behind answer reveal (never available in active Quiz Mode, Mock Exams, or pre-12:30 PM QOTD). Features curated 1-tap study prompts (`Why was my choice wrong?`, `Compare top choices`, `1-line high-yield pearl`, `What vignette twist flips this?`, `Pathophysiology breakdown`), bounded 4-turn follow-ups, an opt-in **Check Current Guidelines** lookup filtered to approved medical domains (USPSTF, AAFP, CDC, ACC/AHA, ADA, ACOG, PubMed), and direct OpenEvidence/AAFP/Study Drive links.
*   **Resident Flagging & Faculty AI Tutor Audit Tab:** Residents can flag inaccurate or unclear AI responses with 1 click; faculty and program admins can review, triage, and audit daily AI usage in the new **AI Tutor Audit** tab inside the Admin Console.

### 2026-12-09 — 2026 ABFM ITE Bank, Most Missed Bonus Block (+2 AP), 15 New Badges & Legacy Year Polish (Antigravity)
*   **2026 ABFM ITE Question Bank & Daily Question (QOTD) Refresh:** Ingested all 200 2026 ABFM ITE questions (with embedded clinical images, official Care Dimension & Organ System dual-tagging, ABFM-deleted item filtering for Q135 & Q179, and 2026 Rasch scoring calibration) and added all 198 scored 2026 items to the Daily Question schedule starting Dec 10, 2026.
*   **New Optional Bonus Block (`Bonus Block: 2026 ITE Most Missed`):** Launched a curated 40-question high-ROI review block awarding **+2 Bonus Academic Points** upon completion while remaining excluded from required Challenge eligibility, overdue status, and deadline reminders.
*   **15 New Achievement Badges (`ABFM ITE Banks & Bonus Blocks`):** Added 3 Bonus Block badges (`🌟 Bonus Hunter`, `🧩 Gap Closer`, `✨ Extra Credit`) and 12 ITE year-bank badges (`📘 Explorer`, `🦅 Honor Roll`, `🗝️ Completionist` across `2023`, `2024`, `2025`, and `2026`), with historical backfill for eligible residents.
*   **Automatic 3-Year Freshness Window & Legacy Warnings:** Shifted the default 3-year ITE window to `2024–2026` and added explicit `Legacy (>3 yrs)` badges and clinical-guideline warnings for `2023` items across the Mock Exam Builder, Question Search Modal, and updated Board Readiness `2023–2026` curve copy.

### 2026-11-27 — FERPA Privacy Hardening, Stability/Quota Relief, Live Bug Fixes & Locked Achievements Showcase (Antigravity)
*   **Achievements Showcase (`components/MyStatsModal.tsx`, `components/AchievementsModal.tsx`):** Upgraded the resident Achievements tab to load the full badge catalog alongside earned badges, displaying progress bars, `All / Earned / To Unlock` filters, and clear unlock criteria on locked badges across 4 organized categories.
*   **FERPA & Privacy Hardening (`app/api/resident/challenge-standings/route.ts`, `app/page.tsx`, `components/AdminConsole.tsx`, `lib/supabaseServer.ts`, `app/api/*`):** Stripped peer `blockAudit` grades from resident Challenge Standings responses; gated `/?admin=` deep links and `adminOnly` tabs on `canAccessAdmin`/`isAdmin`; verified admin/faculty routes server-side against `authorized_roster` (including `gme_staff`); removed PII from `/api/auth/verify-roster`; added `DOMPurify` sanitization in `MyStatsModal.tsx` and `Login.tsx`; hardened `verifyCronSecret` (timing-safe, rejects unset secrets), `/api/web-push/receipt`, and `/api/web-push/unsubscribe`; patched Next.js to `14.2.35` and added security headers in `next.config.js`.
*   **Stability, Quota & Data-Integrity Fixes (`app/api/admin/points/route.ts`, `user-password/route.ts`, `bulk-attendance/route.ts`, `block-reminders/route.ts`, `hooks/useAdminData.ts`, `hooks/useDashboardData.ts`, `components/ClassYoyModal.tsx`, `components/QuizEngine.tsx`, `lib/gamification.ts`):**
    *   Fixed destructive `%topic%` matching in `/api/admin/points` so editing/deleting attendance never touches graded quiz scores.
    *   Fixed `/api/admin/user-password` failing past 50 accounts (`listUsers` page cap) and hardened `block-reminders` against null emails & wrong academic years.
    *   Eliminated upfront `review_data` blob fetching in `useAdminData` (lazy-loaded on review open), deferred the 5 YoY leaderboard RPCs in `useDashboardData` until `ClassYoyModal` opens, and eliminated legacy `quizzes` fallback scans when `assigned_quizzes` is empty.
    *   Fixed Mock Exam double-logging into `question_attempts`, concurrent `recent_badges` overwrites, cumulative all-time AP/attendance milestone checks, distinct `Early` topic counting for `Ahead of the Curve`, and chronological `Flag & Conquer` checks.
*   **Board Readiness Cloud Sync & Usability Polish (`lib/iteScoring.ts`, `BoardReadinessTool.tsx`, `AdminBoardReadiness.tsx`, `app/layout.tsx`, `app/auth/callback/page.tsx`, `public/sw.js`):** Added cloud persistence (`resident_exam_scores` with automatic `localStorage` fallback & one-time backfill), clarified USMLE Step 2 / COMLEX L2 as `(ref.)`, fixed `Class of 2031`-style PGY parsing, re-enabled mobile pinch-to-zoom, removed duplicate Google Font loads, fixed recovery-link `must_reset_password` loop, and hardened PWA service worker badge/click handling.
*   **Pending Supabase SQL Migrations (`supabase/migrations/`):** Run `20261127_new_achievements.sql`, `20261127_hardening_and_rpcs.sql`, and `20261127_pgcron_jitter_fix.sql` (replacing `__PASTE_YOUR_CRON_SECRET_HERE__`) in the Supabase SQL Editor.

### 2026-11-24 — Admin Board Readiness Console, Pathway to Good Standing & Housekeeping (Antigravity)
*   **Admin Board Readiness View (`components/AdminBoardReadiness.tsx`, `AdminPerformance.tsx`, `BoardReadinessTool.tsx`, `AdminMetricModal.tsx`):** Added dedicated program-wide Board Readiness dashboard for faculty and admins with cohort filtering, Bayesian scaled score projections, and readiness tier breakdowns.
*   **Pathway to Good Standing (`components/MyStatsModal.tsx`):** Added a dynamic "Pathway to Board Ready" recovery guide inside the resident Status Guide showing exact next steps (clearing overdue blocks, raising curriculum average above 65%, and submitting future blocks on time to restore >75% compliance).
*   **Database Migrations & Egress Optimization (`app/providers.tsx`, `hooks/useAdminData.ts`):** Verified `user_flagged_questions` (cross-device flag persistence with RLS) and `systems_challenge_badges` live in Supabase; disabled global `refetchOnWindowFocus` and extended `questionsQuery` `staleTime` to 30 minutes to minimize redundant Supabase egress.
*   **Phase 7 Closed & Wishlist Decoupled (`ROADMAP.md`):** Completed all remaining Phase 7 housekeeping items and extracted the Feature Wishlist into a standalone backlog.

### 2026-11-11 — Phase 7 Completion: 1,000-Row Pagination Hardening, Offline Resilience & Faculty/Admin QoL (Antigravity)
*   **PostgREST 1,000-Row Pagination & Batching (`lib/supabasePagination.ts`):** Extracted shared `fetchAllPages` and `fetchInBatches` utilities with deterministic ordering to eliminate silent 1,000-row PostgREST truncation and URI-length query errors across cron jobs (`/api/cron/faculty-digest`), QOTD analytics (`/api/admin/qotd-analytics`), admin question loading (`useAdminData.ts`), dashboard history (`useDashboardData.ts`), question stats (`lib/questionStats.ts` previously broke after page 1 due to `step = 2000`), `QuizEngine.tsx`, `CustomBuilderScreen.tsx`, `MyStatsModal.tsx`, `FlashcardsModal.tsx`, `QuestionSearchModal.tsx`, `QuestionImporter.tsx`, `lib/gamification.ts`, and `lib/anki.ts`.
*   **Offline Resilience Hardening (`lib/offlineSync.ts`, `lib/flaggedQuestions.ts`, `lib/flashcards.ts`, `OfflineIndicator.tsx`):** Added `attemptsSynced` & `qotdSynced` idempotency guards (including `23505` deduplication) so partial retry failures never duplicate `question_attempts` rows; implemented offline pending flag/unflag queue reconciliation (`flushPendingFlags`) so offline unflags aren't overwritten by stale server data on reconnect; added localStorage quota cleanup to preserve Leitner progress; added `visibilitychange` foreground sync recovery.
*   **Faculty & Admin QoL (`AttendanceManager.tsx`, `bulk-attendance/route.ts`, `AssignQuizManager.tsx`, `CurriculumManager.tsx`, `cccReporting.ts`, `AdminReporting.tsx`, `AdviseeDossierModal.tsx`, `globals.css`):** Added itemized attendance reconciliation logging and duplicate-skip reporting, full paginated attendance history with UTF-8 BOM CSV export, quick-select cohort/advisee pills and unactivated-account indicators in `AssignQuizManager.tsx`, error propagation checks on block rename, dark-mode-safe print styles, expanded CCC CSV export columns with UTF-8 BOM + CSV formula escaping, and elimination of trailing blank PDF pages on final resident dossiers.

### 2026-11-10 — Phase 7: Question-Weighted Statistics Engine, Responsive PWA Padding Overhaul & Code Health (Antigravity)
*   **Question-Weighted Quiz Averages (`lib/quizMetrics.ts`):** Upgraded all quiz average and curriculum accuracy calculations across the entire platform to use true question-weighted accuracy ($\frac{\sum \text{correct}}{\sum \text{total questions}} \times 100$) instead of an unweighted average of quiz percentages. Scoring 100% on a 10-question quiz (10/10) and 50% on a 40-question block (20/40) now accurately computes `60.0% (30/50 Qs)` rather than `75.0%`.
*   **Transparent Question-Count Fractions:** Added explicit question-count sub-labels (e.g., `(30/50 Qs)` and `32/40 Qs`) to the My Performance Board Prep Snapshot, Curriculum Block Breakdown, Assessment History rows, and the Admin Resident Details Modal so residents and faculty can immediately see the exact volume of questions behind every percentage.
*   **Unified Resident, Advisor & Admin Metrics:** Synchronized `MyStatsModal.tsx`, `Dashboard.tsx`, `AdminPerformance.tsx`, `AdviseeQuickAccessCard.tsx`, `lib/residentRisk.ts`, `lib/cccReporting.ts`, and `/api/cron/faculty-digest` around `lib/quizMetrics.ts` so every dashboard and report displays identical figures.
*   **Responsive PWA Padding & Density Overhaul:** Reclaimed 56–72px of horizontal width on mobile portrait and landscape screens across the Resident and Admin Performance Hubs by scaling nested modal/card padding (`p-1.5 sm:p-4` backdrops, `p-3 sm:p-5 md:p-6` bodies, `env(safe-area-inset-bottom)` support) and responsive multi-column grids.

### 2026-11-10 — Dual Tagging & Category Alignment, Leitner In-App Flashcards, Pulmonology Audit, Per-User Quiz Sorting & Timer Pause (Antigravity)
*   **Dual Tagging & Category Synchronization:** Extracted Table 4 from official 2023, 2024, and 2025 ABFM ITE Results Handbooks. Synchronized all 600 questions with official dual dimensions: Organ System (`category`) and ABFM Care Dimensions (`abfm_category`). Audited and resolved 24 miscategorized 2023 Respiratory items, expanding verified Pulmonary questions from 32 to 46 items. Exported verified [questions.csv](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/questions.csv).
*   **Pulmonology Block 5 Launch Bug Fix:** Diagnosed and resolved the root cause of non-pulmonary questions appearing when launching Block 5 from the active dashboard banner (which lacked question ID arguments, falling back to unconstrained queries). Fixed `Dashboard.tsx` to strictly forward block question IDs and categories, and updated Block 5 in Supabase with 40 pure Pulmonary questions.
*   **In-App Flashcards (Leitner Micro-Learning System):** Shipped a dedicated, interactive flip-card study experience (`FlashcardsModal.tsx`) featuring 3-box Leitner spaced-repetition mastery (`🌱 Box 1: Learning`, `🔄 Box 2: Review`, `⭐ Box 3: Mastered`) persisted in local storage. Includes clinical image zoom (`QuestionStemDisplay`), complete rationales, direct shortcuts to the Gemini Board Prep Gem, Open Evidence, and Google Drive topic folders, customizable multi-dimensional filters, and full keyboard navigation (`Space`, `1`, `2`, `3`, arrow keys). Accessible via the home screen header and My Stats Weak Areas.
*   **Per-User Quiz Sorting:** Added independent sort order controls to the home screen Board Review Blocks list (*Curriculum order*, *Due Date (Earliest first)*, *In Progress first*, *Unfinished first*, and *Name (A–Z)*) and the My Performance "Past Quizzes" review tab (*Newest First*, *Oldest First*, *Lowest Score*, *Highest Score*, and *Topic (A–Z)*). Preferences persist in `localStorage`.
*   **Strict Universal Timed Quiz Pause:** Upgraded timed quizzes with an interactive Pause button in the top navigation bar. Opening the pause modal freezes the 76s/question timer and obscures question text to safeguard testing integrity, offering immediate resume or safe save-and-exit options.
*   **Retirement of Daily 5 Adaptive Quiz:** Formally moved Daily 5 to Abandoned Ideas to maintain high daily resident focus on the Question of the Day (QOTD). Micro-learning and rapid question drilling are now served by the new In-App Flashcards system.
*   **Phase 7 Initialized:** Established Phase 7 for housekeeping, edge-case hardening, and quality-of-life polish.

### 2026-11-09 — ABFM & ITE Mock Exam Simulations, Wellness Break Lounge & Universal Micro-Box Question Navigator (Antigravity)
*   **Authentic ABFM Board Exam Simulation (300 Questions):** Added a full 300-question testing simulation directly inside the Custom Quiz Builder modeled after official Prometric test conditions: 4 timed sections of 75 questions each, 95 minutes per section (76s/question pace), and a shared bank of 100 minutes of pooled break time.
*   **Authentic In-Training Examination (ITE) Simulation (200 Questions):** Added a 200-question ITE simulation featuring 4 sections of 50 questions, 63 minutes per section, and 45 minutes of pooled break time. Supports selecting single ITE exam years (2025, 2024, or 2023) or a randomized mix across years.
*   **Prometric Section Locking:** Enforced strict testing security where sections are locked upon submission. Features an interactive Section Lock Modal displaying answered, unanswered, and flagged question counts with irreversible submission confirmation. Intermediate database saves automatically secure question attempts after each section.
*   **"Break Glass" Emergency Pause:** Added an emergency pause override accessible via the top exam toolbar with explicit exam-condition warnings. Freezes and records section timers, pooled break time, and question progress to Supabase and offline storage so residents can safely resume later in case of clinical duty or battery failure.
*   **Wellness Break Lounge:** Introduced an intermission break screen between sections featuring rotating residency wellness themes (☕ Coffee Bar, 🏖️ Shoreline Eye Reset, 🧘 Box Breathing Guide, 🍎 Brain Fuel, and 🔋 Mental Recharging) with live pooled break timer countdowns and overtime alerts.
*   **Universal Micro-Box Question Navigator:** Upgraded question navigation across the entire application with a high-density 32px tile grid, status color indicators (green correct, red missed, slate skipped, amber viewed), flagged pins, and jump buttons (`Next Unanswered`, `Next Flagged`). Embedded directly into all review modals (post-quiz results on desktop & mobile, "My Performance" past quizzes, and Faculty Admin Reviews).
*   **Section Performance Trajectory & Review Pagination:** Enhanced quiz reviews with a Block 1–4 performance trajectory hero card showing per-section percentages and scores, section filter pills, and 25-item pagination to eliminate DOM lag on large exams.
*   **Mock Exam Achievement Badges:** Added 5 new achievement badges: 🎓 **Board Ready** (300Q ABFM simulation), 🏃 **The Marathoner** (200Q ITE simulation), 🎯 **Honors Distinction** ($\ge 80\%$ on a mock exam), ⏱️ **Master Pacer** (finishing all sections with positive break time), and 🧘 **Strategic Breaker**.

### 2026-11-03 — Comprehensive Time Zone Management & DST-Proofing (Antigravity)
*   **Centralized Time Zone Engine (`lib/timezone.ts`):** Established an authoritative time zone source of truth for all Eastern Time (`America/New_York`) date, cutoff, and schedule computations. Standardized date formatting with `en-CA` (`YYYY-MM-DD`) and strict `hourCycle: 'h23'` 24-hour time formatting across the entire app, completely eliminating local server/client offset discrepancies (e.g. UTC server execution vs. Eastern wall-clock time).
*   **Permanent DST-Proof Notification Scheduling (`20261103_dst_proof_pgcron.sql`):** Replaced static UTC-offset cron jobs with self-adjusting SQL queries that evaluate `now() AT TIME ZONE 'America/New_York'` across both candidate UTC hours (`30 12,13 * * 1-5`, `0 16,17 * * 1-5`, `35 16,17 * * 1-5`, `0 13,14 * * 1`, `0 13,14 * * 4`, and `0 4,5 1 * *`). Runs on-time year-round for both Eastern Standard Time (EST = UTC-5) and Eastern Daylight Time (EDT = UTC-4) without requiring manual SQL migrations twice a year.
*   **Early Trigger & Premature Notification Guards:** Hardened all cron dispatch routes (`/api/cron/qotd-morning`, `qotd-reminder`, `qotd-noon`, `block-reminders`, and `faculty-digest`) with Eastern Time window guards. Most critically, `qotd-noon` now strictly enforces that the current time is past 12:30 PM Eastern before sending push notifications, preventing residents from receiving "answers available" alerts before the question has unlocked.
*   **Accurate Block Cutoff & Deadline Credit (`QuizEngine.tsx`):** Fixed a timing calculation flaw where submissions completed on time on Sunday evenings were falsely marked `Late` (1 AP) due to UTC server day rollover. Synchronized `points`, local `timingStatus`, `result.academic_points`, and `result.timing_status` against `getEasternDateString()`, ensuring residents receive full on-time credit (2 AP) and maintain their block streaks.
*   **Overdue & Compliance Cutoff Fix (`lib/residentRisk.ts`):** Swapped `localDateStr` for `getEasternDateString` in `getDueBlocks`, preventing active blocks due Sunday at 11:59 PM Eastern from prematurely flagging as overdue on Sunday evening.
*   **DST-Safe Streaks & Gamification Math (`lib/gamification.ts`):** Replaced midnight Date object loops with noon-UTC calendar day arithmetic, guaranteeing that 23-hour and 25-hour Daylight Saving Time transition days never corrupt weekday streaks or badge evaluations (`Just in Time`, `Early Bird`, `Weekend Warrior`).
*   **Admin Reporting & CSV Export Dates:** Standardized date exports in `AdminPerformance.tsx` to display true Eastern completion dates rather than shifted UTC timestamps.

### 2026-10-27 — My Performance Redesign, AP Tracker Tab, In-Progress Quiz Abandonment & Visual Progress Bars (Antigravity)
*   **Dedicated AP Tracker Tab:** Added a dedicated 5th tab to the `My Performance` modal (`AP Tracker`), eliminating the need to scroll through the main stats. Features a dual-color Academic Points progress bar (Q-Points in blue, Attendance Points in purple) against yearly (100 AP) and graduation (300 AP) milestones, PGY cards, and the complete Conference Attendance & Meeting History log.
*   **AP Points Synchronization & Deduplication:** Synchronized the Academic Points summary cards and conference attendance log so that counts always match the verified attendance history, while guarding against duplicate database records.
*   **In-Progress Quiz Abandonment & Reset:** Added an interactive `✕` discard button on "In Progress" badges in the home screen curriculum list and an "Abandon & Reset" button on the "Resume Block" quick action card, allowing residents to discard in-progress quiz sessions and start fresh with updated questions. Also accessible directly within active quizzes via the header "Abandon" button and pre-start screen.
*   **Decluttered "Stats & Prep" Tab:** Streamlined the Board Prep Snapshot card by moving badges exclusively to Achievements and moving Block Performance to the Past Quizzes tab, adding high-density quick-navigation cards.
*   **Curriculum Block Breakdown & Mini Progress Bars:** Integrated accuracy progress bars ($\ge 70\%$ emerald, $60-69\%$ amber, $< 60\%$ red) into both the Past Quizzes tab and the Homepage Board Review Blocks list for all completed blocks alongside `Best: XX.X%`.
*   **Weak Areas Tab Polish:** Resolved tab-squishing layout issue in the My Performance modal when viewing the Weak Areas tab, ensuring tabs remain sticky and comfortable across all screen sizes.
*   **Achievements Tab Milestone Prioritization:** Moved the "Next Badge Milestone" progress card to the very top of the Achievements tab directly above the Earned Badges Showcase.

### 2026-10-27 — Streak Saver Ecosystem, Weak Category Spotlight, Badges & Block Builder Upgrades (Antigravity)
*   **Streak Saver Ecosystem:** Residents who miss a weekday QOTD can now rescue their active streak by completing a review challenge pulled randomly from the most recent ITE exam. Challenges scale progressively by tier: 10 questions (Save 1), 20 questions (Save 2), and 30 questions (Save 3), with a limit of 3 saves per academic year that automatically rolls over on July 1.
*   **Completion-Based Restoration:** Removed the minimum 65% score requirement—simply completing the required number of review questions instantly restores the full streak.
*   **Streak Saver Badges (Tiers I, II, III):** Introduced 3 new achievement badges: 🛡️ **Streak Saver I** (first streak rescued), ⚡ **Streak Saver II** (second streak rescued), and 👑 **Streak Saver III** (all three saves conquered in an academic year).
*   **"Weak Category Spotlight" in Review Weak Areas:** Added a personalized topic spotlight inside the "Review Weak Areas" tab in My Performance that analyzes accuracy across all 14 clinical categories, highlights areas falling below the 70% Board Ready benchmark, displays remaining questions available in the bank, and provides a 1-click **"Practice 5 Questions →"** launcher.
*   **Strict Academic Points Isolation:** Streak Saver challenges count towards lifetime question milestones and category accuracy while awarding strictly 0 Academic Points, ensuring leaderboard integrity.
*   **Enhanced Block Builder & Question Picker:** Added Shift+Click range selection and bulk deselection in the question picker, multi-category and multi-exam-year filters, auto-assign random question generation based on active filters, and live ABFM Category Blueprint progress tracking.
*   **Assignment Tracking & Printable Review Packets:** Introduced an Assignment Tracking tab with due dates, completion percentages, and progress statuses, alongside printable formatted resident worksheets and faculty answer keys with rationales.

### 2026-10-21 — Universal Question Search by ITE ID & App ID, Admin Console Quick Search & Table Filtering (Antigravity)
*   **Universal Search by App ID (UUID) & Canonical ITE ID:** The Question Bank Knowledge Base now supports instant lookup by Question UUID, partial hex IDs (e.g. `2b062a6e`), pasted feedback email subjects (`Question Feedback...`), canonical ITE IDs (`ITE2025Q15`, `DemoQ1`), spaced/hyphenated IDs (`2025 Q15`, `ITE-2025-Q15`), and single question numbers (`Q15`, `Item #15`).
*   **Priority Match Ranking:** Exact ITE ID and App ID matches automatically receive top scoring priority and appear first in search results.
*   **1-Click Copy Badges:** Every question card in the knowledge base search now features clickable badges for both ITE ID and App ID, with one-click copy-to-clipboard functionality and confirmation toasts.
*   **Admin Console Top-Bar Search:** Added a dedicated **Search Bank** button directly to the top header of the Admin and Faculty Console for immediate access without navigating away.
*   **Admin Question Table Filtering:** Updated the Question Bank Manager data table accessor so typing an ITE ID or App ID in the admin table search bar filters directly to the matching question.

### 2026-10-21 — Dashboard Hub Streamlining, Full-Width Top Cards & Collapsible Widgets (Antigravity)
*   **Rebalanced 4-Card Dashboard Hub:** Streamlined the home screen layout with 4 full-width top cards (My Performance & Achievements combined, Question of the Day, Custom Quiz Builder, and Active Curriculum Jump), matching identical geometry and responsiveness.
*   **Collapsible ITE Banner & Board Prep Snapshot:** Defaulted both the 2026 ABFM ITE Countdown Banner and the Board Prep Status snapshot to clean, collapsed summaries to bring active quizzes and assigned curriculum above the fold.
*   **Explicit Caret Controls:** Added clear interactive caret toggles (`▼` / `▲`) with intuitive hover states to expand/collapse widgets, with preference persisting across sessions via `localStorage`.
*   **Leaderboard Tab Polish:** Relocated the "Include Grads" toggle to the bottom of the leaderboard tab content to declutter the tab header.

### 2026-10-20 — 2026 ABFM ITE Personalized Countdown Banner & Advisor Scheduling (Antigravity)
*   **Personalized ITE Countdown & Schedule:** Added an exam preparation banner showing each resident's specific assigned exam date, day-of-week, live countdown, and testing center details.
*   **Post-Exam Completion State:** Automatically transitions to a completion summary once a resident completes their scheduled exam.
*   **Faculty Advisor Advisee View:** Faculty advisors can view each advisee's upcoming ITE exam date directly from their advisee cards.

### 2026-10-19 — Resident Board Readiness Guide, Admin Point Adjustments & Leaderboard Polish (Antigravity)
*   **Board Readiness Milestone Guide:** Added an interactive guide detailing graduation milestones, core curriculum percentages, minimum question thresholds, and point targets.
*   **Admin Manual Point Adjustments:** Introduced administrative point adjustment tooling to award or deduct Academic Points with custom reason codes and audit logging.
*   **Leaderboard Filtering & Pagination:** Enabled graduate filtering and fixed pagination across the program-wide leaderboard.

### 2026-10-18 — Admin Password Management & First-Login Security Protocol (Antigravity)
*   **Admin Password Management Suite:** Enabled program leadership to securely reset and manage resident account passwords directly from the Roster Manager.
*   **First-Login Password Reset Protocol:** Automatically prompts new residents to set a private permanent password upon their initial login with temporary credentials.

### 2026-10-20 — Strict 76s ABFM Timer, Question Flagging, Keyword Search & Challenge Badges (Antigravity)
*   **Strict 76s ABFM Exam Timer:** Aligned exam countdown pacing to the official ABFM Certification & ITE standard: **76 seconds (1m 16s) per question** (95 minutes ÷ 75 questions). Strictly enforced official ABFM pacing (76s/Q) across all timed quizzes; study pace (90s) removed per user instruction to maintain test validity.
*   **Question Flagging (`🚩`) & Custom Practice Integration:** Residents can now flag tricky questions during any active quiz or review screen. Flagged questions can be practiced as a dedicated pool in the Custom Quiz Builder and reviewed at any time under My Performance → Review Weak Areas. Works offline via local storage and synchronizes with Supabase.
*   **Question Bank Keyword Search (Knowledge Base):** Added an instant-search modal in the dashboard header navigation bar allowing residents to search all 600+ ITE clinical stems, explanations, options, and Board Prep Gems. Includes smart stop-word stripping, Systems Category filters, ITE exam year filters, and a Self-Test Mode with 1-click answer reveal.
*   **Systems-Specific Challenge Badges:** Introduced four new challenge badges using explicit Systems Category terminology: *Systems Explorer* (covering all 14 clinical systems), *Repeat Master* (100% on high-yield repeat questions), *ITE Sprint* (100 questions in fall crunch), and *Pearl Diver*.

### 2026-10-20 — Lean Performance Status & Layout Streamlining (Antigravity)
*   **Streamlined Board Preparation Status in My Performance:** Removed the bulky in-body status card from `MyStatsModal.tsx`. The status is now cleanly represented by the interactive badge button in the modal header next to the resident's name (e.g., `[🛡️ BOARD READY ⓘ]`), which opens the full criteria and definition modal on click. The compact Board Prep Snapshot and progress metrics are now immediately visible above the fold.

### 2026-10-12 — Canonical ITE Question IDs, High-Yield Repeat Tracking & Schema Finalization (Antigravity)
*   **Canonical ITE Question IDs (`ITE2025Q15`, `DemoQ1`):** Every question across active quizzes, post-quiz reviews, My Performance history, the Question Bank Manager, Block Editor, and Custom Assignment Builder now displays a standardized, human-readable ITE ID badge (e.g., `ITE2025Q15`, `ITE2024Q112`) alongside the underlying App Question UUID for quick reference and faculty lookup.
*   **High-Yield Repeat Question Badges & Database Sync:** Finalized and verified the `is_repeat` database migration in Supabase, flagging duplicate high-yield questions that appear across multiple ABFM ITE cycles with a prominent `🔁 High Yield Repeat` badge in quiz review, question cards, and admin views.
*   **Question Editor Schema Resilience:** Hardened lazy-loading in the Question Bank Manager editor so full question explanations, resource links, and repeat flags load reliably.

### 2026-09-29 — Residency Challenge Standings, Admin Audit & Roster Name Sync (Antigravity)
*   **Residency Challenge Standings & Leaderboard Integration:** Launched the interactive Challenge Standings modal directly accessible from the Dashboard leaderboard, allowing residents to track competition progress, qualification criteria, and tie-breaker standings in real time.
*   **Admin Challenge Verification Audit:** Added a dedicated Challenge Tracker & Verification Audit tab in the Admin Console with full eligibility breakdowns, tie-breaker metrics, and audit verification tools.
*   **By-Block Aggregate Academic Points & Column Sorting:** Enhanced the Admin Performance "By Block" drilldown table with aggregate Academic Points totals and interactive multi-column sorting.
*   **Canonical Roster Name Synchronization:** Updating a resident's name in the Roster Manager now automatically synchronizes to their user profile, and all leaderboards and analytics views prioritize canonical roster names.

### 2026-09-28 — BRQ Cohort Reporting, Trend Analysis Heatmap Overhaul & PGY/R-Term Equivalence (Antigravity)
*   **Universal PGY & R1–R3 Cohort Equivalence:** Built universal cohort normalization (`lib/academicYear.ts`) so any class format (`1`, `PGY-1`, `PGY1`, `R1`, `R-1`) resolves seamlessly to canonical `PGY-1` / `PGY-2` / `PGY-3` cohorts across the entire platform.
*   **QOTD Cohort Benchmark Fix:** Resolved cohort grouping in QOTD Analytics so PGY-1, PGY-2, and PGY-3 comparison cards display accurate resident sample sizes (`n`), participation rates, and accuracy percentages without 1,000-row query truncation.
*   **Trend Analysis Heatmap Upgrades:** Fixed cohort filtering and paginated all 4,340+ question attempts so no data is truncated. Added a selectable **Attempts Threshold Filter** (`≥3 Attempts` vs `≥2 Attempts`) and dual **Failure Rate %** / **Pass Rate %** badges on question cards.
*   **Longitudinal Score Trend Precision:** Aligned Admin Performance chronological trendlines to strictly evaluate scheduled curriculum blocks, preventing attendance logs or manual point awards from skewing score trajectories.

### 2026-09-23 — Admin KPI Metric Deep-Dives, Lean Snapshot, Q-Points Math Fix & QOTD Analytics Suite (Antigravity)
*   **Information-Rich & Clickable Admin Performance Cards:** The 4 top KPI cards on the Admin Performance dashboard now display rich micro-metrics (Curriculum vs. Independent average score split, Board Readiness counts for ≥70% and ≥65%, At Risk resident counts split by Red High-Risk vs. Yellow Monitoring, and Total active test-takers vs. total attempts).
*   **Deep-Dive Admin Metric Modal:** Clicking any of the 4 KPI cards opens an expanded interactive modal (`AdminMetricModal.tsx`) showing cohort score distribution tiers (<60%, 60–69%, 70–79%, ≥80%), class-by-class comparison bars, a searchable resident roster, direct quiz review links, and 1-click pre-filled email check-ins.
*   **Lean Board Prep Snapshot (My Performance):** Completely modernized the resident performance snapshot in `MyStatsModal.tsx` with a high-density, compact card layout. Features a sleek dual-color progress bar clearly separating **Q-Points** (blue) and **Attendance Points** (purple) toward the graduation milestone.
*   **Accurate Score & Points Calculations:** Fixed a calculation bug where attendance records with null percentages diluted the resident's quiz average down to 18.7%. Quiz averages now strictly evaluate completed questions, and Q-Points are accurately calculated from best block scores, resolving the `0 Q-POINTS` bug.
*   **1-Click Quiz Review from Performance Cards:** Block performance rows and question history items inside My Performance are now interactive buttons. Clicking any block immediately opens the full question review screen with questions, resident picks, correct answers, and explanations.
*   **Conference Dates & Lecture Titles in Attendance:** The Attendance tab now displays the actual date the conference occurred (e.g., `Nov 12, 2024`) and the exact conference lecture title rather than an upload timestamp or raw database string.
*   **Header Navigation & Refresh Actions:** The top-left shield icon in the Admin Console now directly returns to the Home Dashboard. In the main dashboard header, clicking the ABFM shield triggers a refresh animation, updates live data, and smoothly scrolls to top.
*   **Anonymous QOTD Peer Benchmarking:** When the Question of the Day unlocks at 12:30 PM, the review screen reveals an anonymous, real-time breakdown of how peers answered each distractor option with percentages and responder counts (`n`). Residents can see their cumulative standing vs. the program average with explicit cohort sample sizes (`n = ... residents`), active streak standing vs. the median, and lifetime answered totals.
*   **Dedicated QOTD Analytics Hub:** Added a comprehensive reporting hub under Admin Console → Reports → QOTD Analytics. Surfaces high-level KPIs (participation rate, cohort accuracy, 30-day reach, active streakers), PGY cohort vs. category benchmark meters, Top 5 distractor trap questions, a searchable daily question timeline with expandable respondent lists, a full resident participation roster, and 3 one-click CSV export formats.
*   **Trend Analysis & Distractor Heatmap Fixes:** Resolved an issue where Trend Analysis previously showed empty charts. Added multi-cohort PGY filtering, instant search by question text or topic, full answer explanations, and direct CSV data export.
*   **Clean Document Printing:** Added pure-document `@media print` styling to isolate Advisee Dossiers and CCC reports from page chrome, sidebars, and buttons when printing or saving to PDF.

### 2026-09-22 — PWA Offline Hospital Resilience & Repeat Question Tracking (Antigravity)
*   **PWA Shell & Asset Pre-Caching:** Upgraded the application service worker (`public/sw.js`) with cache versioning (`fmc-pwa-v2`), pre-caching the HTML shell, web manifest, icons, and Ascension branding assets. Implemented Network-First navigation with offline cache fallbacks and Stale-While-Revalidate static asset streaming so the app opens instantly even with no cellular or Wi-Fi connectivity.
*   **Automatic Service Worker Registration:** Embedded `ServiceWorkerRegister` globally in `app/providers.tsx` so all residents benefit from offline caching from their very first page load.
*   **Offline Hospital Dead Zone Resilience:** Built `lib/offlineSync.ts` to mirror active quiz progress, question answers, countdown timers, and question snapshots to local device storage in real-time.
*   **Queued Submissions & Auto-Sync:** Residents completing quizzes in hospital call rooms, basements, or transit zones with dropped network connectivity are no longer blocked by network errors. Submissions are safely queued locally, results and explanations are displayed immediately, and completions automatically synchronize to Supabase the moment connectivity returns.
*   **Network Awareness Indicator:** Added `OfflineIndicator` to reassure residents when their device enters offline mode that all work is being saved safely.

### 2026-09-07 — 1-Click G-Suite Email Workflows for Admins & Advisors (Antigravity)
*   **Zero-External-App Email Integration:** Built a native Google Workspace (G-Suite) email utility (`lib/emailHelper.ts`) that triggers 1-click Gmail web compose tabs (`mail.google.com/mail/?view=cm...`) directly from the user's logged-in Ascension account, eliminating external email platforms, API keys, or DNS setups while guaranteeing delivery.
*   **Faculty Advisor Individual Advisee Email:** Added a dedicated **Email Advisee (`Mail`)** button to every advisee card in the Advisee Hub (`AdviseeQuickAccessCard.tsx`). Automatically drafts a personalized check-in with the advisee's core curriculum average, on-time percentage, overdue counts, flags, and recommended high-yield review areas.
*   **Faculty Advisor Bulk Email:** Upgraded the Advisee Hub's **"Email Advisees"** toolbar action to populate all assigned advisee emails into `Bcc:` with a structured cohort progress summary.
*   **Admin Block Reminders ("Remind Incomplete"):** Added a prominent **"📢 Remind Incomplete (N)"** button to the By-Block Drilldown modal (`AdminPerformance.tsx`), allowing program leadership to send a targeted reminder in `Bcc:` to all residents who haven't completed the active block. Added individual row reminder buttons for each incomplete resident.
*   **Program Leadership Advisor Update:** Upgraded "Email Advisors" in the Performance Overview to place faculty advisors in `Bcc:` and open directly in Gmail.

### 2026-09-07 — Faculty Advisor Suite, Printable Dossier (PDF), & Dashboard Optimization (Antigravity)
*   **Advisee Category Weak Areas & 1-Click Remediation:** Real-time analysis of per-category accuracy computed directly from `category_stats` across all completed resident blocks. Advisee cards feature color-coded accuracy pills (<50% red, 50–65% amber, ≥65% emerald) with a 1-click **Target** shortcut (`🎯`) to configure custom remediation practice quizzes.
*   **Advisor Meeting Confirmation Log (+1 AP):** Direct meeting logging workflow for faculty advisors. Evaluates active scheduled block status (`✅ Logged` with date vs. `⏰ Meeting pending`). Faculty can click **"Log Meeting (+1 AP)"** to record optional discussion notes and instantly award 1 Academic Point to the advisee via `/api/faculty/advisor-meeting`, preventing duplicate block claims.
*   **1-Click Printable Advisee Dossier (PDF):** Added a publication-ready printable summary (`AdviseeDossierModal.tsx`) tailored for semi-annual faculty review meetings and Clinical Competency Committee (CCC) folders. Features Ascension St. Vincent's FM Residency branding, cohort performance matrix, individual resident scorecards (Core Avg, On-Time %, total points, weak areas, block/meeting logs), action plan notes, and dual signature lines (Resident & Faculty Advisor).
*   **Dashboard Right-Column Top 3 Compact Blocks:** Moved **Question of the Day (QOTD)**, **Quiz Builder**, and **Resume Saved Block / Active Curriculum Jump** into a unified 3-column top row of sleek, squarish cards.
*   **Advisee Hub Streamlined & Default-Collapsed:** Repositioned the Advisee Hub directly beneath the 3 cards and defaulted it to a streamlined, low-profile banner with live risk summary pills and quick action shortcuts. Open/collapsed preference persists across sessions via `localStorage`.
*   **Elevated Board Review Blocks for Residents:** Resident view is significantly decluttered, bringing assigned quizzes and scheduled curriculum blocks directly above the fold without extra scrolling.
*   **Left Sidebar Optimization:** Swapped the positions of **My Performance** and **Achievements**, placing personal stats, radar charts, and score history at the very top of the sidebar.
*   **Theme & Highlighter Polish:** Pitch-black OLED Midnight Mode (`#000000`), royal blue dark mode highlighter (`#2563eb`) with bold text, and dark theme consistency across all pre-quiz and setup modals.

### 2026-09-06 — Resident Risk Tier 2 Web Push Alerts & Workspace Cleanup (Antigravity)
*   **Resident Risk Tier 2 Push Digest:** Fully implemented automated Web Push notifications for resident risk in `/api/cron/faculty-digest`. The engine evaluates live curriculum completions against due dates using `lib/residentRisk.ts`, identifying overdue blocks, substandard averages (<65%), low on-time completion (<75%), and declining trends (≥10% drop).
*   **Tailored Advisor & Program Alerts:** Advisors receive concise notifications listing their specific advisees and the primary reason for the flag (e.g., `⚠️ Advisee Alert: 2 Need Attention — Dr. Roland (1 block overdue), Dr. Miller (Avg 60%)`). Program admins receive cohort-wide executive digests.
*   **Performance Deep Link:** Clicking the push notification opens the app directly to the Admin Console Performance overview via `/?admin=performance`.
*   **Workspace Housekeeping:** Consolidated loose root scripts into `scripts/` and added `?dryRun=true` preview and `?force=true` test capabilities to the digest endpoint.

### 2026-09-06 — Anki Deck Export Fix & Full-App Dark Mode Completion (Antigravity)
*   **Anki Deck Export Fix:** Resolved bug report where Anki deck export was failing with a PostgREST foreign key error. Decoupled attempts from question joins to perform batched question lookups, added explicit Anki format directives (`#separator:Comma`, `#html:true`, `#tags column:3`), embedded OpenEvidence/Gemini resource links, added UTF-8 BOM encoding for Excel/Anki import compatibility, and added instantaneous category-filtered Anki export from the Weak Areas review tab.
*   **Complete Tri-Theme Dark Mode Coverage:** Finalized dark & midnight theme support across all remaining surfaces:
    *   **Custom Quiz Builder:** Themed pool selection, legacy ITE years warnings, topic filter grids, number input, and capacity indicators.
    *   **Performance & Weak Areas:** Themed `MyStatsModal`, KPI snapshot tiles, block performance progress bars, history tabs, and missed question review cards.
    *   **Modals & Overlays:** Themed `AchievementsModal`, `InstallAppModal` (PWA instructions), `ClassYoyModal` (Recharts integration), and `QotdHistoryModal` / `QotdHistory`.

### 2026-08-26 — Tri-Theme System: Light, Dark & Midnight Modes (Antigravity)
*   **Tri-Theme Support:** Added support for three distinct, tailored display themes:
    *   ☀️ **Light Mode (Default):** Classic, crisp medical aesthetic with slate-50 backgrounds, clean white cards, and high contrast slate-800 text.
    *   🌙 **Dark Mode:** Gentle low-light theme with charcoal and slate-900 surfaces for comfortable evening reading and question review.
    *   🌌 **Midnight Mode:** True OLED pitch-black / deep navy theme (`#02040a`) with indigo accents, maximizing contrast and battery savings on mobile OLED displays.
*   **Persistent & Anti-Flicker:** Theme preferences persist automatically in `localStorage`, sync system preference (`prefers-color-scheme`) by default, and utilize an inline pre-render script to eliminate white flashes on page loads.
*   **Quick-Toggle & Settings Cards:** Added a quick-cycle theme toggle button in the dashboard top navigation and interactive preview cards inside **Profile & Settings**.
*   **App-Wide Theming:** Fully themed all question engines (`QuestionCard`, `QuizEngine`, `QuizReview`), navigation bars, modals, and the Admin Console.

### 2026-08-26 — Faculty Advisee Hub & Quick-Access Reporting (Antigravity)
*   **Dedicated "My Advisees Hub" Widget:** Added a prominent, live tracking card to the main dashboard for faculty members and program leadership. Surfaces assigned advisees, PGY level, core curriculum averages, block completion status, and real-time risk indicators (`✅ On Track`, `⚠️ Needs Attention`, `🚨 At Risk`).
*   **Direct Reporting Tools (Email & CCC Copy):** Added one-click **"Email Advisees"** (`mailto:` with pre-composed progress metrics and flags) and **"Copy CCC Notes"** (formatted Markdown table for 1-on-1s and Clinical Competency Committee reviews).
*   **Targeted Assignment Integration & AP Policy Badge:** Direct shortcuts to the quiz assigner with explicit reminders across all UI surfaces that custom assigned quizzes are for targeted remediation and practice (0 APs awarded).
*   **Direct Console Navigation:** Integrated tab-specific deep links so clicking *"Assign Practice Quiz"* or *"Full Faculty Console"* opens the admin console directly on the requested tab.

### 2026-08-26 — Timezone Precision & Date Alignment (Antigravity)
*   **Curriculum Date Display Fix:** Added ISO midday parsing to curriculum block schedules in `CurriculumManager.tsx`, eliminating UTC midnight rollover shifts that caused schedule dates to render a day behind in American timezones.
*   **Eastern Time Quiz Timing & Points:** Standardized deadline and point award calculations in `QuizEngine.tsx` to evaluate submission dates against Eastern Time (`America/New_York`), ensuring on-time/early points are consistently and accurately credited.
*   **Active Block Fetch Alignment:** Updated current block detection in `app/page.tsx` to query active dates using Eastern Time (`getTodayDateString()`).

### 2026-08-18 — Desktop Keyboard Shortcuts, New Badges & Stability Enhancements (Antigravity)
*   **Desktop Keyboard Navigation:** Added full keyboard navigation in exam/practice modes (`A`–`E` or `1`–`5` to select options, `←`/`→` for previous/next questions, `Enter` to submit, and `?` to view the shortcuts guide modal).
*   **Expanded Gamification Badges:** Added *Comeback Kid* (15%+ block score improvement), *Streak Master* (double-digit streaks), *Night Owl*, and *Early Bird* with rich badge metadata.
*   **ESLint Rules of Hooks CI:** Configured automated React hooks rule checking (`react-hooks/rules-of-hooks: error`) across all builds to guarantee stability.
*   **Admin "By Block" Drill-Down Modal:** Clicking any block row in the Admin Performance dashboard opens a detailed completion modal listing every resident in the cohort, their completion status (🚀 On-Time, ⏰ Late, or Incomplete), test date, score breakdown, attendance count, and instant quiz review access.
*   **One-Click CSV Exports:** Added direct spreadsheet export on both the By-Block Drill-Down modal and the Admin Performance Overview table for instant ACGME and CCC reporting.
*   **Admin Overview Search & PGY Filters:** Added real-time search and PGY pills (`All`, `PGY-1`, `PGY-2`, `PGY-3`) to the main admin performance table.
*   **Quiz Review Filter ("All" | "Missed Only" | "Correct"):** Added filter buttons with counters at the top of the post-quiz review screen to quickly isolate and review missed questions.
*   **"Practice Missed Questions" One-Click Retake:** Completed quizzes now display a one-click button to instantly start a targeted practice session with explanations for only the missed items.
*   **"Next Unanswered" Fast Jump:** Added quick-action buttons in the bottom toolbar and question navigator to instantly navigate between unanswered questions.
*   **Highlighter Precision & Character Selection:** Removed word-boundary locks to allow character-level text highlighting. Added support for cross-boundary selection gestures.
*   **Strikeout vs. Selection Synchronization:** Struck options can no longer be mistakenly selected, and striking an already selected option automatically unselects it.
*   **Autosave Text Selection Stability:** Memoized QuestionCard and stabilized event callbacks in QuizEngine so cloud sync background ticks and timer countdowns no longer reset active DOM text selections mid-drag.
*   **Compact Question Navigator & Auto-Scroll:** Streamlined question number grid to 4/5 columns with compact button heights and enabled automatic scroll-into-view for the currently active question.
*   **Content Fix:** Corrected OCR artifact typo in 2023 ITE Question 50 Option D.

### 2026-08-04 — Manual Attendance Point Award & Custom Description (Antigravity)
*   **Manual Point Award Form:** Added a dedicated "Manual Point Award" tab inside Attendance Center (`AttendanceManager.tsx`), allowing admins to directly select any resident from the roster and award customized attendance points for a specific block and date.
*   **Optional Description / Note Field:** Includes an optional description text field (e.g. *"Simulation Lab Makeup"*, *"Chief Award"*) that is logged alongside the attendance credit in the resident's point history.

### 2026-08-04 — HTML Table Ingestion for New Innovations Attendance (Antigravity)
*   **HTML Attendance Export Support:** Updated the bulk attendance engine (`AttendanceManager.tsx`) with an automated `DOMParser` preprocessor. Admins can now directly paste or upload raw HTML table exports from New Innovations (containing `<table>`, `<tr>`, and `<td>` tags).
*   **Precision Credit Calculation:** Automatically strips HTML formatting, identifies `Person` and `Present` columns, filters out total summary rows, and matches resident names against the roster to award exact attendance credits.

### 2026-06-26 — Risk Criteria Overhaul & Terminology Updates (Antigravity)
*   **New Risk Definitions Enforced:** Residents are no longer prematurely flagged for academic or participation risk before they have completed at least 3 blocks. Once the 3-block minimum is met, strict new percentage thresholds are applied for "Needs Attention" (Yellow) and "At Risk" (Red).
*   **Transparent Risk Legend:** Added a new, prominent `RiskLegend` to both the Admin Performance dashboard and the resident's personal stats modal. This replaces the old yellow banner and explicitly breaks down exactly what triggers Academic, Participation, and Trend flags, keeping both faculty and residents fully aligned on expectations.
*   **Terminology Refinements:** Changed "Compliance Risk" to "Participation Risk" across all dashboards to better reflect the program's supportive tone. Additionally, changed "Total Residents" to "Total Users" on the admin dashboard.
*   **Block 1 Start Date Fix:** Updated the official start date for Block 1 (AY 26-27) in the database to June 28th. Completions submitted prior to this date correctly show up as "🚀 Early" again.

### 2026-06-26 — UI Enhancements & Bug Fixes (Antigravity)
*   **Highlighter Tool Fixes:** Fixed the text selection highlighter in the question card. It now accurately highlights only the selected words (preventing partial word matches) and no longer disappears prematurely during click-and-drag.
*   **Explanation Enhancements:** The explanation card now prominently displays the ITE Question ID and Year on the right side of the header.
*   **Auto-Scroll to Explanation:** Added an automatic smooth scroll behavior so the screen focuses on the explanation card immediately after submitting an answer.

### 2026-06-25 — Quiz UI & Navigation Overhaul (Antigravity)
*   **Review Screen Redesign:** The Question Navigator grid has been moved to a persistent left sidebar during the end-of-quiz review phase, making it easier to jump between questions. The grid now prominently displays question numbers alongside the correct/incorrect icons.
*   **Compact Interface:** Tightened up the padding and slightly reduced the default font size across the quiz interface to maximize screen real estate and reduce scrolling.
*   **Explanation Fixes:** Fixed a styling issue where the first letter of explanations was occasionally being truncated.
*   **Custom Block Resumption:** Resolved a glitch where resuming a custom-built quiz block would sometimes lose track of the previously answered questions.

### 2026-06-24 — QOTD Notification Architecture (Antigravity)
*   **Triple-Phase Notifications:** Overhauled the Question of the Day (QOTD) notification system. Residents now receive a morning prompt, a targeted reminder if unanswered, and a final noon notification when the answer is revealed.
*   **Duplicate Prevention:** Added robust idempotency checks to the cron jobs to ensure push notifications are never sent twice.

### 2026-06-25 — Admin Stats & By Block Dashboard (Antigravity)
*   **Missing Completions Fixed:** Addressed an issue where curriculum blocks completed by residents were incorrectly hidden from the Admin Console stats. All historical completions are now visible again.
*   **New "By Block" View:** Added a dedicated "By Block" tab inside the Admin Performance dashboard so you can quickly review completion rates, averages, and on-time percentages for every scheduled block.

### 2026-06-13 — View As Impersonation Feature (Antigravity)
*   **See what residents see:** Super Admins can now instantly preview the app exactly as a Resident or Faculty member would, perfect for troubleshooting issues without needing a test account.
*   **Where to find it:** Open **Profile Settings** (the gear icon on the dashboard) and look for the new **Admin Tools: View As** dropdown.
*   **Temporary by design:** Changing your view is purely a temporary client-side override. The moment you refresh the page or log out, you will automatically revert back to your default Admin view.

### 2026-06-11 — Over Achiever Badge (Antigravity)
*   **The Ultimate Milestone:** Added a new "Over Achiever" badge (👑) that unlocks automatically when a resident earns every other standard achievement in the catalog. 
*   **Admin Note:** `20260611_over_achiever_badge.sql` must be run in Supabase to seed the catalog so the badge appears as locked before it's earned.

### 2026-06-09 — Dashboard Active Session Fix & Review Links (Antigravity)
*   **Multiple In-Progress Quizzes Now Supported:** The dashboard previously had a bug where starting a second quiz would cause the first one to "forget" its active state and drop the "In Progress" badge. Now, the dashboard accurately loads **all** incomplete sessions simultaneously, so every quiz you start retains its own independent resume state and badge. (`hooks/useDashboardData.ts`, `components/Dashboard.tsx`.)
*   **Database Fix for Quiz Sessions:** Discovered and fixed a silent database constraint error that was completely preventing the "Demo Quiz" and "Test Block" from saving active sessions. They now reliably save and sync your progress. (`components/QuizEngine.tsx`.)
*   **"Review Topic Material" Button Now Links to Drive:** Hardcoded the Review Topic Material links in both the Question Card and Performance screens to always point directly to the program's shared Google Drive board prep folder instead of relying on legacy/broken database links. (`components/QuestionCard.tsx`, `components/MyStatsModal.tsx`.)
*   **"Show All / Show Incorrects" Toggle:** Added a quick toggle switch to the end-of-quiz review screen. When you finish a quiz, you can now instantly flip between reviewing only the questions you missed or seeing your entire quiz (questions, answers, and explanations) all at once. (`components/QuizEngine.tsx`.)


*   **The Daily Question now shows the correct answer & explanation after it unlocks.** Previously, if you got the QOTD *right*, the review screen showed your score but never the explanation — only a *wrong* answer surfaced it. Now, once the question unlocks at 12:30 PM, you always see the full card: the correct answer highlighted, your own pick, and the explanation. (`components/QuizEngine.tsx`, reusing `QuizReview`.)
*   **"Just in Time" badge retimed.** It used to reward answering 11:55–11:59 AM (just before *noon*), but the Daily Question actually unlocks at **12:30 PM** — so it now fires for answers in the 5 minutes before that (12:25–12:29 PM). The code's unlock time and the on-screen "12:30 PM" text now agree. (`lib/gamification.ts`, `lib/qotd.ts`; catalog description refreshed by `20260608_badges_expansion.sql`.)

### 2026-06-08 — New Achievements & Badges (Claude)
*   **Nine new badges to chase.** 🏊 **Ironman** (140 questions — an Ironman is 140.6 miles, and our program staffs the race's medical tent), an on-time **block-streak ladder** (🎳 On a Roll / 🔒 Locked In / ⚡ Unstoppable for 3 / 5 / 10 in a row), 🎯 **Sharpshooter** (5 QOTDs correct in a row), 🌅 **Early Bird** (block finished 4–6 AM), ⚔️ **Weekend Warrior** (block on a weekend), 💯 **Perfectionist** (100% on 5 different blocks), and 🐢 **Procrastinator** (turn an assigned block in on its last day). Tap **Achievements → View all** to see them — locked until earned. (`lib/gamification.ts`; catalog seeded by `20260608_badges_expansion.sql`.)
*   **🎓 Topic Master now spans the 3 most recent ITEs** — earn it by answering every question in a category across the last three ITE years (was: only the single most recent year), matching the app's freshness window.
*   **Retired a duplicate.** "Marathoner" and "100 Club" were the same achievement (100 questions answered); the unused Marathoner was removed.

### 2026-06-08 — Add-to-Home-Screen Guide + Fresh Block Icons (Claude)
*   **"Install this app on your phone" — step by step.** The login screen *and* your dashboard now have an **Install on your phone** button that opens simple instructions for both **iPhone/iPad (Safari → Share → Add to Home Screen)** and **Android (Chrome → ⋮ → Install app)** — so you can add the app to your home screen and open it full-screen like a native app (and get Question-of-the-Day reminders). It auto-detects your device and highlights the matching steps. (`components/InstallAppModal.tsx`, surfaced from `Login.tsx` + `Dashboard.tsx`.)
*   **Board Review Blocks got friendlier icons.** The plain grey document on each block is now a **colored icon tile** — an open book for standard blocks, a play symbol for the Demo, a gem for Bonus blocks, and a green check once you've completed one. (`components/Dashboard.tsx`.)

### 2026-06-08 — Advisor Emails Now Include the "Why" (Claude)
*(Faculty/admin Performance view.)*
*   **The "Email Advisors" and "Email Report" drafts carry the risk reasons.** Each resident line gains a **Flags** field — e.g. *"2 blocks overdue, Trending down 14%"* — and a ⚠ marker for anyone At Risk / Needs Attention (declining included). So when you manually send an advisor a ping, it shows *who* needs attention and *why*, not just a score. (Still `mailto:` drafts you send from your own mailbox — all advisees included since lists are short.)

### 2026-06-08 — Resident Risk: "Needs Attention" Banner (Claude)
*(Faculty/admin Performance view.)*
*   **Flagged residents surface the moment you open Performance.** A banner up top — *"N residents need attention"* with the at-risk count — links straight to the flagged list (scoped to your advisees if you're faculty), so nobody slipping gets buried in a tab. (In-app alerting; a scheduled push digest is the next piece.)

### 2026-06-08 — Resident Risk: Declining-Trend Detection (Claude)
*(Faculty/admin Performance view.)*
*   **Catch slipping residents before the average tanks.** A resident whose **recent block/quiz scores are trending down** versus their earlier ones is now flagged **🟡 Needs Attention** — even if their cumulative average still looks fine. It appears as a *"Trending down 14%"* chip alongside the other reasons, in the Performance tables, the resident modal, and the CSV/PDF. (Compares the last few scores against the previous few; needs ≥4 attempts. `computeTrend` in `lib/residentRisk.ts`.)

### 2026-06-08 — Resident Risk: Overdue Detection & "Why Flagged" Reasons (Claude)
*(Faculty/admin Performance view.)*
*   **Early warning now catches residents who aren't doing the work.** Risk used to be based only on *completed* blocks — so a resident who'd done nothing showed "on track / 100% on-time." Now any **assigned curriculum block past its due date that the resident hasn't completed** counts as **overdue** and drives their compliance flag (2+ overdue → At Risk, 1 → Needs Attention). (`lib/residentRisk.ts`, shared by the Performance dashboard and the CSV/PDF reports so they always agree.)
*   **Every flag now shows *why*.** Flagged residents display the specific trigger(s) — e.g. "2 blocks overdue," "Avg 54%," "On-time 40%" — in the Performance tables, the resident detail modal, and the exported CSV/PDF, so it's clear who to follow up with and about what.

### 2026-06-08 — See All Achievements, Locked & Unlocked (Claude)
*   **The Achievements card now opens a full catalog.** Tap **“View all”** to see *every* badge — earned ones in color with the date you got them, and **locked ones greyed out with a lock and their “how to earn” description**, so residents can see what's available to chase. Shows an **“X of Y earned”** count, grouped into Daily Question vs Practice & Milestones. The card is now always visible (even before you've earned anything) so achievements are discoverable from day one. (`components/AchievementsModal.tsx` → `components/Dashboard.tsx`.)

### 2026-06-08 — Self-Healing QOTD Streak + Annual Rollover System (Claude)
*   **The Day Streak now heals itself.** It used to be a fragile running counter bumped by a fire-and-forget write on submit — so if that write was slow, failed, or got skipped (and across the schedule resets), the count silently stuck at 1 or dropped. It's now **computed from your real QOTD answer history** (the Eastern weekdays you actually answered), so it's always correct, survives a missed write, and retroactively fixes itself. Weekends are still forgiven, and today stays "in grace" until you answer. (`lib/streaks.ts` → `hooks/useDashboardData.ts`.)
*   **New "Annual Rollover" admin screen** (Admin Console → **System**). A guided, once-a-year workflow for folding in new ITE questions, with a live status header (newest ITE year, question counts by year, Daily Question runway) and three steps: (1) import new questions, (2) refresh the Daily Question pool, (3) optionally refresh blocks. (`components/AnnualRollover.tsx`.)
*   **Daily Question "frozen past, fresh future" top-up.** New questions can now feed the daily without ever recycling: one click rebuilds only the *upcoming* schedule from questions nobody has been shown yet (newest ITE year first), while past days stay frozen and no one is re-served a question they've answered. Backed by a `UNIQUE(question_id)` guardrail so a question can never be scheduled twice. (`supabase/migrations/20260608_qotd_topup.sql` + admin-only `app/api/admin/qotd-topup`.) **⚠️ Run `20260608_qotd_topup.sql` in Supabase before using the button.**
*   **Importer year-tagging.** The bulk importer gained a "Tag all rows as ITE year" field so each annual batch is labeled consistently — keeping the newest-3-years freshness window reliable. (`components/QuestionImporter.tsx`.)

### 2026-06-08 — QOTD "Already Answered" Fix + Shield Logo Restored (Claude)
*   **Question of the Day no longer shows "Answer recorded" before you've answered it.** The dashboard checked *whether* you'd ever answered today's question as a QOTD, but not *when* — so after the daily schedule's clock was reset, a question you answered as a QOTD on an earlier day could resurface as today's question and wrongly skip you to the "Answer recorded / Review Selection" screen. The completion check is now scoped to **today (Eastern time)**, so today's QOTD stays available until you actually answer it today. (`hooks/useDashboardData.ts`, reusing the existing `getTodayDateString` Eastern-time helper. Note: if a question literally repeats across days, that's a leftover in the `qotd_schedule` table from the earlier clock resets — a separate data cleanup.)
*   **The shield is back as the app's icon.** Restored the shield crest for all iconography — the browser favicon (`app/icon.svg`), the home-screen / PWA app icon (192/512/apple-touch + `pwa-icon.svg`, re-added to `manifest.json` + `layout.tsx`), and the dashboard header — so the app stands apart from the many other tools that carry the Ascension "A." `scripts/generate-icons.mjs` again regenerates from the shield SVG. The login and password-reset screens show the shield at the top as well.
*   **Program logo kept for continuity.** The full Ascension St. Vincent's Family Medicine Residency logo now sits — smaller and understated — at the **bottom of the login card**, beneath the form and the AI Disclaimer / What's New links, so the program branding stays present without taking over the app's identity. (`public/brand/program-mark.png` is now unused and can be pruned later.)

### 2026-06-05 — Review Any Past Quiz (My Performance) (Claude)
*   **New "Past Quizzes" tab under My Performance.** Residents can reopen any completed quiz — assigned blocks *and* custom builds — and review every question with their own answer, the correct answer, and the explanation (powered by the saved `review_data` snapshot + the shared `QuizReview` component). This is the permanent record that **replaces the old completion email**. *(Parked idea #4 — shipped. Quizzes taken before the 2026-06-05 "review foundation" update show as "review unavailable.")*

### 2026-06-05 — Curriculum Order Fix (Claude)
*   **Blocks now sort in true curriculum order.** Previously every block carried a leftover `sort_order = 0`, which the sorter treated as "explicitly ordered" — so all blocks tied at 0 and just appeared in creation order (e.g., the Demo Quiz landing in the middle). Now `0` is treated as "unset," so the intended order applies — **Block 1 → Block 2 → … → bonus → other → Demo last** — on both the admin Curriculum list and residents' dashboards. (`blockSortKey` in `CurriculumManager.tsx` + `getBlockSortKey` in `useDashboardData.ts`.)

### 2026-06-05 — Practice vs Quiz Mode + End-of-Quiz Review (Claude)
*   **Pick your mode before any block** (assigned or custom; not QOTD): a quick start screen lets you choose **Practice** (answer + explanation reveal after each question — the original behavior) or **Quiz** (answers stay hidden until you submit the whole thing).
*   **Quiz mode ends with a full review** — every question, your answer, the correct answer, and the explanation on one screen (new reusable `QuizReview` component).
*   The "timer pauses while reviewing" behavior now applies only in Practice mode (Quiz mode has nothing to reveal mid-quiz). *(Parked idea #5 — shipped. Reviewing *past* quizzes under My Performance is the final piece, coming next.)*

### 2026-06-05 — Sort Your Board Review Blocks (Claude)
*   Residents can now **sort their block list** — *Curriculum order* (default), *Name (A–Z)*, or *Unfinished first* — from a dropdown above "Board Review Blocks." The choice is **saved per person** on their own device, so everyone can order their list however they like.
*   Admins get the same per-user sort in the **Curriculum Manager** (*Curriculum order / Name (A–Z) / Due date*). *(Parked idea #2 — shipped, both sides.)*

### 2026-06-05 — Curriculum Manager: Inline Block Rename (Claude)
*   **Admins can rename a block inline** — click a block's title in the Curriculum Manager, type a new name, press Enter (Esc to cancel). Guarded for safety: a block can only be renamed **before any resident has completions for it** (it's meant for planning new blocks and fixing accidental "(Copy)" names) — once a block is in use it locks, since the title is what links residents' scores to it. *(Parked idea #1 — shipped.)*

### 2026-06-05 — Timed Quizzes: Timer Pauses While Reviewing (Claude)
*   On timed quizzes, the countdown now **pauses while you review a question's explanation** (any question you've already answered) and resumes when you move to a question you haven't answered yet — so reading explanations never counts against your time. The timer shows **"(paused)"** in amber while it's held. *(Parked idea #3 — shipped.)*

### 2026-06-05 — Admin Tables: Last-Name Display & Curriculum Layout (Claude)
*   **Admin tables now read by last name:** The Performance resident tables and the Roster "Member" column display residents as **"Lastname, Firstname"** (e.g. *Nguyen, Angela*) via a new `formatLastNameFirst` helper, so sorting by last name is obvious at a glance. (Resident-facing screens still show "Dr. First Last".) The underlying sort already used last name — this fixes the *display* that made it look first-name-sorted.
*   **Curriculum Manager row layout:** Rebalanced the block-row columns and restructured the last two cells — the Questions cell now stacks vertically (count over label) and the actions sit as **Builder on top with Duplicate / Archive / Delete evenly spaced beneath**, fixing the cramped collision between the "Needs Qs" badge and the Builder button.

### 2026-06-05 — Program Logo & Branding (Claude)
*   **Ascension St. Vincent's Family Medicine Residency logo** now appears across the app, replacing the generic shield: the **full logo** anchors the Login and password-reset screens, and the **triquetra mark** sits in the Dashboard header and is the new **home-screen / PWA app icon** (regenerated at every size on a clean white tile).
*   Source art lives in `public/brand/` — `program-logo.png` (full lockup) + `program-mark.png` (cropped mark), both derived from the high-res transparent original. The icon pipeline (`npm run icons` → `scripts/generate-icons.mjs`) now regenerates from the mark; the old shield SVGs (`pwa-icon.svg`, `app/icon.svg`) were retired and dropped from `manifest.json` + `layout.tsx`.

### 2026-06-05 — QOTD Fixes: Streak, "Already Answered", & Punctual Notifications (Claude)
*   **QOTD streak no longer stuck at 1:** Fixed a timezone bug in `lib/gamification.ts` where the "last answered" date was parsed as UTC — which in Eastern time lands on the *evening before*, making the streak logic think a weekday was missed every single day and resetting the count to 1. Streaks now increment correctly across consecutive weekdays (and still forgive weekends).
*   **Daily question no longer shows as "already answered":** The dashboard's QOTD completion check (`hooks/useDashboardData.ts`) matched only on the question ID, so if today's daily question had been seen before inside a normal practice block, it skipped straight to the reactions screen. It now requires the attempt to have been logged *as the QOTD* (`is_qotd = true`).
*   **Build fix:** Reordered `.abortSignal()` before `.maybeSingle()` in `lib/qotd.ts` so the project type-checks and deploys cleanly (a leftover from the June 3 hardening pass that was blocking a clean build).
*   **Punctual notifications via Supabase pg_cron:** Replaced the late-firing free crons with a Supabase `pg_cron` schedule (`migrate_qotd_pgcron.sql`) that fires the 8:00 AM and 12:30 PM QOTD pushes on time — the old GitHub Actions / Vercel crons were "best effort" and routinely ran 5-20+ minutes late. Verified live (test push returned 200 "...notifications processed"). The two redundant schedulers (`.github/workflows/push-notifications.yml` + the `crons` block in `vercel.json`) were **removed** so pg_cron is the single source of truth. `CRON_SECRET` was rotated as part of this.

### 2026-06-03 — PWA Icon Updated to Shield Logo (Claude)
*   **Home-screen icon now matches the in-app shield:** Replaced the old open-book PWA icon with the `AbfmShield` crest (the same logo shown on the Login and Dashboard headers). Rewrote the source art in [pwa-icon.svg](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/public/icons/pwa-icon.svg) and regenerated `icon-192x192.png` and `icon-512x512.png`.
*   **iPhone "Add to Home Screen" icon added:** Generated a flattened `public/icons/apple-touch-icon.png` (180×180, no transparency) and wired an `icons` block into [layout.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/layout.tsx) plus an SVG entry in [manifest.json](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/public/manifest.json), so iOS shows the shield instead of a page screenshot.
*   **Reusable generator:** Added `sharp` (devDependency) and [generate-icons.mjs](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/scripts/generate-icons.mjs), runnable via `npm run icons`, to regenerate every PNG from the SVG whenever the logo changes.

### 2026-06-02 — Refresh-Hang Root Cause Fixed (Claude)
*   **Infinite spinner on refresh — actual root cause fixed:** Logged-in users could get stuck on "Initializing FMC BRQ App..." after a page refresh. Root cause was in `app/page.tsx`: the `onAuthStateChange` callback `await`ed a Supabase query (`loadProfile`) *inside* the callback. Supabase's own docs (auth-js v2.105.4, `GoTrueClient.js`) explicitly warn this deadlocks the auth lock and stalls `getSession()` on load — which matches the earlier "zero requests firing / never reached the wire" observation.
*   **Fix:** Made the callback non-async, skip the redundant `INITIAL_SESSION` event (already handled by `init()`), and defer `loadProfile` via `setTimeout(0)` per Supabase guidance. No `lock` overrides involved — this deliberately avoids the prior add/remove churn on `lib/supabase.ts`.

### 2026-06-02 — App Loading Stability & QOTD Refinements (Antigravity)
*   **App Loading — `lock` override removed (did NOT fully resolve the hang):** Removed a custom `lock` override in `lib/supabase.ts` that interfered with Supabase GoTrue's native `navigator.locks` mechanism. *NOTE (Claude, same day): this alone did not fix the infinite-spinner-on-refresh; the real cause was the `onAuthStateChange` deadlock in `app/page.tsx` — see the Claude entry above.*
*   **QOTD Auto-Submit:** Updated `QuizEngine.tsx` so that selecting an answer for the Question of the Day instantly triggers the quiz submission and transitions to the completion screen, removing the need for users to manually click "Submit Answer" (which appeared broken since explanations are hidden for QOTDs) and then "Close".
*   **QOTD Duplicate Prevention:** Updated `Dashboard.tsx` to force an immediate background data refresh whenever the user returns to the dashboard from the Quiz Engine. This immediately updates the "Take QOTD" card to the "Review Selection" card, preventing users from retaking the QOTD and accidentally submitting duplicate attempts.

### 2026-06-01 — Year-over-Year Curriculum Manager (Antigravity)
*   **Academic Year Filtering:** The Curriculum Manager now groups blocks by Academic Year with a tabbed interface.
*   **Block Duplication:** Admins can duplicate blocks from one year to another using the new "Copy" action, carrying over title, filters, and question counts while clearing scheduled dates.
*   **Infrastructure:** Push notifications scheduling was fully migrated to GitHub Actions for exact-minute reliability, bypassing Vercel Hobby limits.
*   **Stability:** Disabled Supabase `multiTab` auth sync to completely resolve PWA navigator lock freezes.

### 2026-05-29 — Spaced Repetition & Live Capacity Filters (Antigravity)
*   **Live Capacity Filter:** The Custom Block builder now displays exactly how many questions match your filters in real-time. If you request more questions than are available in your pool, the "Generate Block" button safely disables to prevent errors.
*   **Incorrects Only (Spaced Repetition):** Residents can now easily create targeted review blocks out of their previously missed questions, with full visibility into how many incorrect questions they have accumulated.
*   **Notification Reliability:** Shifted the Vercel cron schedules earlier (7:30 AM and 12:00 PM) to account for queueing delays, ensuring push notifications arrive closer to the intended 8:00 AM and 12:25 PM marks.
*   **Release Time Text Alignment:** Aligned all user-facing text from "12:25 PM" to "12:30 PM" across `QuizEngine.tsx` and `Dashboard.tsx` to set correct expectations for push notification delays.
*   **QOTD Inline Explanation Fix:** Disabled the immediate "study mode" inline explanations specifically for the daily QOTD so that residents don't accidentally reveal the correct answer and explanation right after selecting their choice.

### 2026-05-28 — Phase 5: Advanced Analytics & Reporting (Antigravity)
*   **Question-Level Analytics:** Added `selected_index` tracking to `question_attempts` to record exactly which distractor options residents are choosing. The Trend Analysis Heatmap in the Admin Console now visualizes this data, highlighting common "trap" options (over 20% selection rate).
*   **Admin Reporting Tab:** Created a new "Export & PDF" tab within the Admin Console. Admins can now download a CSV spreadsheet containing the performance and on-time rates of all active residents, or generate a clean, printable PDF report summarizing cohort performance.
*   **Advisor Email Summaries:** Added an "Email Advisors" button on the All Residents view that aggregates performance data grouped by assigned advisor and generates a pre-filled `mailto:` link. Also added a localized "Email Report" button for faculty under the "My Advisees" tab.
*   **System Stability:** Prevented socket leakage and hanging loading states by introducing `AbortController` cancellation for unmounted components in `Dashboard.tsx` and background data fetches.
*   **QOTD Clean-up:** Removed the confusing "Finish Block" button from QOTD result screens, replacing it with a simple "Close" button. QOTDs no longer show misleading "On-Time" checkmarks since they are not assigned blocks.

### 2026-05-26 — Logout Fix, Notification Logs, QOTD History, App Badging, & UI Improvements (Antigravity)
*   **Logout Button Fix:** Wrapped `supabase.auth.signOut()` in a 5-second timeout inside [page.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/page.tsx) and added a fallback `catch` block that clears all `sb-*` localStorage keys and reloads the page to ensure users can recover from stuck auth states.
*   **QOTD Notification Cron Robustness:** Completely overhauled [qotd-morning/route.ts](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/api/cron/qotd-morning/route.ts) and [qotd-noon/route.ts](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/api/cron/qotd-noon/route.ts) to validate VAPID keys early, perform strict null checks on push subscription endpoints (to prevent crashes on bad payloads), and return detailed JSON summaries with `{ sent, failed, expired, skipped }` counts. Added `[qotd-morning]` and `[qotd-noon]` structured prefixes to all logs.
*   **QOTD History Tab (New Feature):** Added a paginated "Past QOTDs" tab to the post-noon QOTD results view. It features a compact card-based history (up to a 3-month rolling window) displaying the question, the correct answer, cohort correctness stats, and resident reaction tallies. Implemented in [QotdHistory.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QotdHistory.tsx) and wired in [QuizEngine.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx) using the data fetches in [qotd.ts](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/lib/qotd.ts).
*   **Release Time Text Alignment:** Aligned all user-facing text from "12:00 PM" / "noon" to "12:25 PM" across [QuizEngine.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx) and [Dashboard.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/Dashboard.tsx) to match the actual timed results release schedule.
*   **QOTD Clock Start Date Reset:** Adjusted the academic year QOTD starting logic in [qotd.ts](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/lib/qotd.ts) to set the start date to **May 21st, 2026** (the launch date) for the current academic year, preventing burning through sequential questions for pre-launch dates.
*   **PWA App Badging API Integration:** Implemented the Web App Badging API (`navigator.setAppBadge(1)` / `navigator.clearAppBadge()`) inside [sw.js](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/public/sw.js) and [page.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/app/page.tsx) to support native app icon badge counts for push notifications, which automatically clear upon opening the app.
*   **QOTD Return Button & UI Clean-up:** Added an "X" close button next to the QOTD tab bar for quick return to the dashboard, and removed redundant/duplicated "Back to Dashboard" buttons from the QOTD tabs in [QuizEngine.tsx](file:///c:/Users/jcarb/.gemini/antigravity/scratch/FMC%20Board%20Question%20App%20V2/components/QuizEngine.tsx).
*   **Security & RLS bypass for Push Count:** Implemented a backend security bypass to fetch the correct active push subscription count safely for admin dashboard views.

### 2026-05-25 — Auth RLS Fix & Notifications Timing (Antigravity)
*   **Registration Security API Bypass:** Fixed an issue where new residents could not register because the recent database lockdown prevented unauthenticated users from reading the `authorized_roster` table. Created a secure backend API (`/api/auth/verify-roster`) to perform the verification server-side without exposing the entire roster to the public internet.
*   **QOTD Precision Timing:** Shifted the daily Question of the Day availability and push notifications from 12:00 PM EST to 12:25 PM EDT to perfectly synchronize with the residency's timed Slack notification workflow. Updated the `vercel.json` cron schedules to UTC equivalents.
*   **Session Recovery Red Screen:** Resolved a silent hang condition on app startup caused by corrupted `localStorage` auth tokens from previous bugs. The app now intercepts the silent failure and explicitly displays a red "App Failed to Start" screen with a manual **Reset Session** button to clear the bad token and restore functionality.
*   **Feedback Integration:** Added dedicated "Feedback" (mailto:) buttons to both the main dashboard header and the Quiz Engine's correct answer screen. The email dynamically pre-populates with the target address and subject line (including the Question ID/Block name if applicable).

### 2026-05-21 — Stability Hardening & Review Experience (Antigravity)
*   **"My Performance" Button Crash**: Safely patched a hidden bug in the leaderboard rank calculation logic that caused the app to crash when a user on the leaderboard hadn't fully configured their email address.
*   **Infinite Admin Console Spinner**: Disabled automatic retries for the core admin data fetches. Now, if the network drops or times out, it stops spinning immediately and provides a manual "Retry" option instead of hanging for 2 minutes.
*   **QOTD Dashboard Loading Issue**: Isolated the QOTD server query into its own fail-safe block. If the QOTD takes too long to load, the dashboard will gracefully skip it and load the rest of the blocks and stats normally without breaking.
*   **"Review Weak Areas" Comprehensive Info**: Updated the Resident Review modal to pull in the rich interface from the standard Quiz Engine—including the deep explanation breakdown ("Logic & Evidence") and quick access buttons to Open Evidence, Board Prep Gem, and the Review Topic Material drive folder.

### 2026-05-21 — Gamification & Stability (Antigravity)
*   **Gamification**: Introduced the "100/200/300/400/500/1k Club" badge system and "Hot Streak" tracking to the Dashboard to increase resident engagement.
*   **Quality of Life**: Added a password visibility toggle (Eye/EyeOff) to all login and profile screens. Added visual roles/designations (e.g. Faculty, Fellow) to the dashboard.
*   **Infinite Spinner Fixes**: Added hard timeout wrappers (`withTimeout`) across `useAdminData.ts`, `ResidentReview.tsx`, and the QOTD loader to prevent the app from hanging silently when Supabase auth or the network drops.
*   **Cron Security**: Locked down the `/api/cron/qotd-morning` and `qotd-noon` routes by strictly enforcing the `CRON_SECRET` auth header, stopping random web crawlers and build jobs from sending unwanted push notifications.

### 2026-05-21 — Question Analytics Heatmap (Antigravity)
*   **New** `QuestionHeatmap.tsx`: Added a new "Trend Analysis" tab to the Admin Performance screen to help faculty pinpoint cohort weaknesses.
*   **Data Aggregation**: Pulled down `question_attempts` and cross-referenced with `authorized_roster` (to filter out faculty/fellow attempts) to find true failure rates across the active resident cohort.
*   **Category Trends**: Integrated `recharts` to render a visual bar chart of the highest-failing medical categories.
*   **AI generation scrapped**: Per admin feedback, all AI-generation (explanations) and in-app Gemini integrations (search) were abandoned to ensure strict adherence to verbatim source material. The existing external Gemini Gem will continue to be used for lecture prep.
*   Files: `components/QuestionHeatmap.tsx` (new), `components/AdminPerformance.tsx`, `components/AppIcons.tsx`, `package.json` (added recharts).

### 2026-05-20 — Data Layer Refactor: TanStack Query (Claude)
*   **The durable fix for the recurring admin-console timeouts.** Replaced the hand-rolled `useAdminData` (Promise.allSettled + manual per-query timeouts) with React Query infrastructure: automatic retries with exponential backoff, caching, stale-while-revalidate, and request dedup. Transient blips (Supabase free-tier slowness) now self-heal without the user clicking Retry.
*   **New** `@tanstack/react-query` dependency + `app/providers.tsx` (client `QueryClientProvider` wired into `app/layout.tsx`). Defaults: retry 3 w/ backoff, 60s staleTime, 5min gcTime, no refetch-on-window-focus.
*   **`useAdminData` rewritten** as two queries: a **core** query (blocks, schedule, results, profiles, roster — all small, always loaded) and a **lazy questions** query that only fires on the Questions/Curriculum tabs (`enabled: includeQuestions`). The heaviest table is no longer on the critical path for Performance/Roster/Attendance. Return shape (`{ data, loading, error, refetch }`) is unchanged, so AdminPerformance/RosterManager/CurriculumManager/QuestionBankManager need no changes. `refetch` invalidates `['admin']` query keys.
*   **`AdminConsole`** computes `includeQuestions = activeTab === 'questions' || 'builder'` and passes it to the hook.
*   **Verified**: `tsc --noEmit` clean + `next build` succeeds (all 7 routes, 196 kB first load on `/`).
*   Files: `package.json`, `package-lock.json`, `app/providers.tsx` (new), `app/layout.tsx`, `hooks/useAdminData.ts`, `components/AdminConsole.tsx`.

### 2026-05-20 — Sortable Tables (Performance + Roster) (Claude)
*   **New** `lib/sorting.tsx`: reusable `useSortState` hook, pure `sortItems()` sorter, `SortHeader` clickable-header component, and a `lastName()` helper (sorts "First Last" by final token). Numbers sort numerically; text via locale-aware compare.
*   **AdminPerformance**: every column in the resident tables is now click-to-sort (Resident by last name, PGY, Attempts, Avg %, Blocks, On-Time %, Points, Status) with asc/desc toggle. Default remains Points-descending. Applies across Overview / At Risk / By Class Year / My Advisees.
*   **RosterManager**: Member (last name), Class/Role (derived label), and Account Status columns are click-to-sort. Default is last-name ascending.
*   Sort state lives in the parent component (not the inline table) so it survives re-renders. `tsc --noEmit` passes.
*   Files: `lib/sorting.tsx` (new), `components/AdminPerformance.tsx`, `components/RosterManager.tsx`.

### 2026-05-20 — Roster RLS Fix + Baseline Verified Working (Claude)
*   **Root cause of empty Roster + 0 residents**: `authorized_roster` had RLS enabled but **no SELECT policy** for authenticated users. RLS silently filters blocked reads (no error, no timeout) — the query succeeded and returned 0 rows. The absence of any `admin fetch: authorized_roster` warning in the browser console was the tell. Unlike questions/blocks/profiles, the roster never got an explicit RLS policy this session.
*   **Fix**: `fix_roster_rls.sql` (new, in repo) — clean-slates roster policies and recreates permissive read + write. Run in Supabase. **Verified working**: Roster shows all 49 people with derived PGY labels; Performance shows 34 residents (faculty/fellows excluded), 69.6% program avg.
*   **YoY model confirmed live**: derived PGY1/2/3 labels, "Show graduates" toggles on Roster + Performance, fellow/faculty exclusion from resident metrics — all working on the live site.
*   **Decision — data layer**: the recurring admin-console timeouts trace to a hand-rolled fetching hook (`useAdminData`). Agreed long-term fix is to replace it with **TanStack Query (React Query)** for automatic retries, caching, stale-while-revalidate, request dedup, and lazy per-tab loading of the heavy `questions` table. Planned as the next focused refactor. (Server-side fetching considered but rejected as over-engineering — changes auth model, and RQ captures ~90% of the reliability benefit at far lower risk.)
*   Files: `fix_roster_rls.sql` (new), `ROADMAP.md`.

### 2026-05-20 — Admin Console Resilience: Per-Query Timeouts (Claude)
*   **Symptom**: Entire Admin Console intermittently shows "Request timed out" — all tabs dead behind one error screen.
*   **Root fragility**: `useAdminData` ran all 6 table queries under a single combined `withTimeout(Promise.all, 45s)`. If ANY one query hung (Supabase free-tier cold start, slow RLS eval), the whole batch timed out and the console died. This pattern bit us repeatedly this session.
*   **Fix**: Switched to `Promise.allSettled` with a per-query 20s timeout. Each table now fails independently; the console loads with whatever succeeded. Still hard-fails only if BOTH questions and blocks are unavailable. Per-table console warnings (`admin fetch: <table> timed out`) now pinpoint exactly which query is slow.
*   **Note**: If a specific table (e.g. `profiles` / `authorized_roster`) is *consistently* hanging rather than cold-starting, this fix lets the console load but that table shows empty — pointing to an RLS/perf issue on that table specifically. The console warnings will identify it.
*   Files: `hooks/useAdminData.ts`. `tsc --noEmit` passes.

### 2026-05-20 — Year-over-Year Model: Foundation + Read Paths (Claude)
*   **New schema** (`migrate_yoy_schema.sql`, run in Supabase): adds `cohort_year`, `track`, `pgy_override`, `status`, `graduated_year` to `authorized_roster`. Idempotent + non-destructive (legacy `pgy` column preserved). Backfilled existing roster: "Class of YYYY" → `cohort_year` + `track='family_medicine'`, "Faculty" → `track='faculty'`.
*   **New helper** (`lib/academicYear.ts`): `getCurrentAcademicYear()` (July rollover, ending-year convention), `derivePGY()`, `deriveLabel()`, `isActiveResident()`, `isGraduated()`, `mapSelectionToFields()`, `getRoleOptions()` (dynamic class list so "(PGY3)" labels never go stale). **PGY is now derived from cohort_year — no more manual bumping every July 1.**
*   **`useAdminData`**: removed the `.neq('pgy','Faculty')` filter so the FULL roster (faculty included) loads. Consumers now filter by track/status. *(This also fixes a latent bug from the 2026-05-19 roster refactor where faculty silently vanished from the Roster tab.)*
*   **AdminPerformance**: resident stats now scope to active FM residents only (faculty + fellows excluded); graduates hidden behind a new "Show graduated residents" toggle. PGY column, By-Class-Year grouping, and the drill-down modal all use the derived label.
*   **RosterManager**: Class/Role column shows the derived label (PGY1-3 / OB Fellow / Academic Fellow / Faculty / Graduated YYYY) with track-aware coloring. New "Show graduates" toggle (default off). Add/Edit modals use the dynamic role list and now write `cohort_year` + `track` + `status` alongside legacy `pgy`.
*   **Fellows**: OB Fellows and Academic Fellows are first-class tracks but not in the current roster — add them via the Roster UI (they're excluded from resident performance metrics; OB Fellows don't do questions, Academic Fellows participate irregularly).
*   **Verified**: `npx tsc --noEmit` passes clean.
*   **Still TODO** (next session): the "Start Year Transition" wizard (bulk graduate PGY3s + onboard new PGY1s in one flow); `academic_year` tagging on `results`/`blocks` for historical dashboard filtering.
*   Files: `migrate_yoy_schema.sql` (new), `lib/academicYear.ts` (new), `hooks/useAdminData.ts`, `components/AdminPerformance.tsx`, `components/RosterManager.tsx`.

### 2026-05-19 — Roster Refactor: Eliminate Duplicate Fetch (Claude)
*   **Symptom**: Clicking the Roster tab (or Advanced → Roster) showed "Connection Error — Request timed out" after 30s. Performance tab showed 0 residents.
*   **Diagnosis**: `RosterManager` was doing its own `authorized_roster + profiles` fetch on mount via `useEffect` + `withTimeout(..., 30000)`, duplicating data that `useAdminData` already loads. This second fetch was hanging — possibly due to Supabase connection contention or a slow RLS evaluation on `profiles`/`authorized_roster` (no obvious schema mismatch found).
*   **Fix**: Refactored `RosterManager` to consume `adminData.roster` + `adminData.profiles` via props (same pattern as `QuestionBankManager` and `CurriculumManager`). Removed the standalone fetch entirely. Mutations (Add / Edit / Delete) still write directly to Supabase, then call `onRefresh` to repull through the parent hook.
*   **Wired up**: `AdminConsole` now passes `adminData` + `refetch` to both the top-level Roster tab AND the `AdvancedTab → Roster` sub-tab.
*   **Honest caveat**: This eliminates the 30s timeout error but **does not fix the underlying issue if `profiles` / `authorized_roster` are also failing in `useAdminData`** (which would manifest as Performance still showing 0 residents). If that's still happening after this push, the next investigation is whether `fix_profiles_rls_recursion.sql` (file present in repo but absent from the Supabase migration history) needs to be applied.
*   Files: `components/RosterManager.tsx`, `components/AdminConsole.tsx`.

### 2026-05-19 — Admin Console Hotfix Follow-up: Schema Mismatch (Claude)
*   **Root cause**: The slim `questions` select in the timeout hotfix included a `keyword` column that exists in `lib/types.ts` but **never existed in the actual DB** (see `import_questions.sql` — real columns are `year, category, system, abfm_category, question_text, correct_index, explanation, resource_link, options`). Selecting a non-existent column fails the entire Supabase query, which my soft-failure code then quietly collapsed into an empty `questions` array. Result: Questions tab "No questions found" and Curriculum Manager showing "Needs Qs" on every block.
*   **Fix**: Removed `keyword` from the select. Added a strong comment warning future edits to verify column existence before adding to the list.
*   **Outstanding (needs DevTools investigation)**: Roster + Advanced tabs reported as "not loading," and Performance tab shows 0 residents despite roster import. Suspect a separate RLS / fetch issue on `authorized_roster` + `profiles`. Will diagnose from the next round of browser console output.
*   File: `hooks/useAdminData.ts`.

### 2026-05-19 — Admin Console Timeout Hotfix (Claude)
*   **Root cause**: The new `useAdminData` hook pulled `questions.select('*')` on every admin entry — including multi-paragraph `explanation` text for every question. Combined `Promise.all` over 6 tables exceeded the 30s `withTimeout` ceiling, so the entire Admin Console showed "Request timed out" before any tab could render. Pre-consolidation, each tab fetched its own data and individually fit in the budget; the consolidation moved everything to one upfront fetch without slimming the per-table selects.
*   **Fix 1 — Slim the `questions` upfront select** (`hooks/useAdminData.ts`): now selects `id, question_text, category, year, keyword, options, correct_index` — drops `explanation` and `resource_link` (the two heaviest columns). Cuts payload by ~80%.
*   **Fix 2 — Lazy-fetch full row on edit** (`components/QuestionBankManager.tsx`): `openEditModal` is now async and pulls `explanation, resource_link` for the single question being edited (5s timeout, ~50ms in practice). Edit UX unchanged.
*   **Fix 3 — Soft per-table failures** (`hooks/useAdminData.ts`): individual table errors are now logged-and-skipped instead of throwing the whole console into an error state. Only escalates to a hard error if BOTH `questions` AND `blocks` fail (true core-data outage). Bumped the safety timeout from 30s → 45s as belt-and-suspenders.
*   **Cleanup**: Removed the dead `Block Schedule` sidebar entry in `AdminConsole.tsx` (no render branch existed for it after the 2026-05-18 consolidation — clicking it produced an empty pane).
*   **Follow-up logged**: `sessionStorage` cache for `useAdminData` added to backlog so re-entry is instant within a session.
*   Files: `hooks/useAdminData.ts`, `components/AdminConsole.tsx`, `components/QuestionBankManager.tsx`, `ROADMAP.md`.

### 2026-05-19 — Roadmap Cleanup, Security Flags & Antigravity Work Pushed Live (Claude)
*   **Action list synced**: Added the 2026-05-18 `migrate_blocks_archive.sql` to the Admin action checklist (marked complete per user confirmation) and updated Sprint 5 step 2 to point at the new **Curriculum** tab instead of the now-deleted Block Builder tab.
*   **Status snapshot refreshed**: Bumped snapshot date to 2026-05-19 and re-classified Phase 3 as "Partially started" since the Curriculum Manager UI Optimization landed under that phase on 2026-05-18.
*   **Superseded-file notes**: Annotated the historical `BlockBuilder` and `BlockScheduleManager` task entries in Phase 2 so future agents don't go hunting for deleted files.
*   **SQL hardening**: Made `migrate_blocks_archive.sql` idempotent (`ADD COLUMN IF NOT EXISTS`) so re-running it on an already-migrated database is a no-op instead of an error. Added DO-NOT-RE-RUN warning header to `migrate_admin_fixes.sql` (destructive `DROP TABLE` on first line).
*   **Security backlog**: Flagged two pre-launch must-fix items — overly permissive RLS policies (any authenticated user can write to questions/blocks/schedule) and the destructive `migrate_admin_fixes.sql` re-run risk.
*   **Deployment workflow section added**: Documented the current "push straight to main" workflow as pre-launch only, with explicit instructions to switch to local dev or Vercel preview deployments once residents start using the app.
*   **Antigravity 2026-05-18 work pushed**: The Curriculum Manager consolidation, `useAdminData` hook, archive migration, and supporting Antigravity diagnostic scripts had been sitting uncommitted in the working tree since 2026-05-18 — production was still serving the pre-consolidation build. Committed in two commits (feat + chore) and pushed to `main`. Vercel rebuild expected within ~60s.
*   Files: `ROADMAP.md`, `migrate_blocks_archive.sql`, `migrate_admin_fixes.sql`, plus 2026-05-18 Antigravity bundle.

### 2026-05-18 — Admin Console Performance & Curriculum Manager Consolidation (Antigravity)
*   **Instant Tab Navigation**: Created `useAdminData` custom hook to hoist data fetching (blocks, schedule, results, questions) to the `AdminConsole` root level. Child tabs now receive this data synchronously via props, eliminating the 3-5 second loading spinner when switching between management tools.
*   **Curriculum Manager Pivot**: Deleted the disjointed `BlockScheduleManager.tsx` and `BlockBuilder.tsx` components and merged them into a unified `CurriculumManager.tsx`. Admins can now view schedules, edit question counts, create brand new blocks, and access the block builder all from one table.
*   **Block Archiving**: Added `is_archived` boolean to the `blocks` table. Instead of deleting historical blocks (which would break past resident score calculations), admins can now safely "Archive" a block if it has resident completions. Archived blocks are hidden from the resident dashboard but maintain their historical leaderboard stats.
*   Files: `components/CurriculumManager.tsx` (new), `components/BlockEditor.tsx` (extracted), `hooks/useAdminData.ts` (new), `components/AdminConsole.tsx`, `components/AdminPerformance.tsx`, `components/QuestionBankManager.tsx`, `components/Dashboard.tsx`, `components/AppIcons.tsx`, `migrate_blocks_archive.sql` (new).

### 2026-05-14 — Profile Names Schema Migration & Display Update (Claude)
*   **Root cause of Profile name save failure** (after the fire-and-forget auth fix surfaced the real error): the `profiles` table is missing the `first_name` and `last_name` columns that `ProfileSettings.tsx` and `Login.tsx` both write to. Supabase silently rejects the entire row when an unknown column is written. **Every signup since this code was written has silently failed to create a profiles row** — the app's fallback to `authorized_roster` is what's been keeping users functional.
*   **New SQL migration**: `migrate_profiles_split_names.sql` adds the two columns (idempotent) and backfills from `full_name` by splitting on the first space (multi-word last names like "de la Cruz" preserved correctly; multi-word first names will need user correction). **Admin must run this in Supabase SQL Editor.**
*   **Display change in `formatDisplayName`**: Now returns "Dr. {full_name}" instead of "Dr. {last word only}". Helps disambiguate residents who share a last name. Affects Dashboard greeting, Performance tab, Leaderboard, Faculty Advisees subtitle, and the modal header in resident drill-downs.
*   Files: `migrate_profiles_split_names.sql` (new), `lib/utils.ts`.

### 2026-05-14 — Profile Save & Resume Later Reliability (Claude)
*   **Profile Name Update — root cause identified and routed around**: Step-labeled timeouts revealed that `supabase.auth.updateUser({ data: ... })` was the consistently-hanging call. Investigation: the app reads names exclusively from the `profiles` table, never from `user_metadata`, so the auth-metadata sync is dead weight for this app's UX. Restructured the save flow:
    *   `profiles` upsert is now the primary save (10s timeout, surfaces step-labeled error if it fails).
    *   `auth.updateUser` is **fire-and-forget** — not awaited, errors logged but never block the user. If Supabase ever fixes the underlying hang, this still keeps the metadata in sync for any future integrations (custom email templates, Edge Functions, etc.).
    *   `authorized_roster` sync remains best-effort with logged warning.
*   **Resume Later**: Added `handleResumeLater` that immediately flushes current quiz state to `quiz_sessions` before exiting, with an 8s timeout. Eliminates the silent data loss caused by the 3s debounce + unmount cleanup race. Button shows "Saving…" state while flushing; if the save fails, the user is prompted to confirm exit anyway. Top-left back-arrow now uses the same handler.
*   Files: `components/ProfileSettings.tsx`, `components/QuizEngine.tsx`.

### 2026-05-14 — Resident Review Resources (Claude)
*   **Open Evidence Link Fix**: The "Open Evidence (AAFP)" button on quiz explanations pointed at a dead AAFP search URL. Repointed to `https://www.openevidence.com` and dropped the "(AAFP)" suffix.
*   **Board Prep Gem — now clickable**: Previously just a decorative heading. Added a new button (purple, gem icon) in the explanation toolbar that opens the residency's Google Gemini Gem for board prep in a new tab.
*   **Review Topic Material — always renders with Drive fallback**: Previously hidden when `question.resource_link` was null. Now always visible. If a per-question `resource_link` is set in Supabase it takes precedence; otherwise the button opens the residency's shared Google Drive board-review folder with `?q={question.category}` appended to attempt pre-filling the in-folder search bar. Note: Google Drive's `?q=` URL parameter behavior is inconsistent — if it stops honoring the param, residents still land on the right folder and can search manually.
*   File: `components/QuestionCard.tsx`.

### 2026-05-14 — App Initializer Hardening (Claude)
*   **Root Cause Diagnosis**: Production and preview deployments were hanging on "Initializing FMC BRQ App..." indefinitely with zero Supabase requests firing. Network tab confirmed the Supabase client was never reaching the wire.
*   **Defensive Fix in `app/page.tsx`**:
    *   Wrapped the `init()` useEffect in `try/catch/finally` so `setLoading(false)` always runs, eliminating the silent-spinner failure mode.
    *   Wrapped `supabase.auth.getSession()` and the `loadProfile`/`loadCurrentBlock` parallel awaits in `withTimeout(..., 15000)`.
    *   Added an explicit env-var sanity check that surfaces a clear error if `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` are missing at runtime.
    *   New `initError` state + actionable error UI with retry button (replaces infinite spinner). Lists common causes: Supabase pause, env vars, network.
*   **Outstanding**: The underlying cause of the original hang still needs confirmation — likely either Sensitive env-var values weren't actually saved in Vercel, or the Supabase project is paused. The new error screen will tell us which on next reload.
*   **Admin Console Hardening**:
    *   **Global Request Timeouts**: Increased timeout to 30s to accommodate slow cold starts and large data payloads.
    *   **Comprehensive Error UI**: Added visual error alerts and "Retry" buttons to all Admin modules (Performance, Roster, Questions, Block Builder, Attendance). No more silent failures.
    *   **Database Query Fix**: Resolved a "Column not found" error in the Question Bank by switching to `year` based sorting.
*   **Next Steps**:
    *   Added "Question of the Day" (QOTD) to Phase 3 roadmap per user request.
    *   Addressed TypeScript lint errors in AdminConsole and QuizEngine.
    *   **Environment Advisory**: Identified missing Node.js dependencies locally; added "Environment Setup" task to the action list.

### 2026-05-13 — Final UX Polish & UX Refinements (Antigravity)
*   **Quiz Engine UX Redesign**:
    *   **Highlighter Toggle Mode**: Redesigned the highlighter as a persistent "Mode". Users can toggle it on/off, select text to highlight, and click existing highlights to remove them.
    *   **Two-Step Submission**: Decoupled selection from grading. Users now select an answer and must manually click "Submit Answer" before the explanation is revealed.
    *   **Bottom Nav Optimization**: Moved the "Finish Block" button to the bottom navigation bar (replacing "Next") when on the final question, ensuring a smoother flow.
    *   **Resume Later**: Added a dedicated "Resume Later" button to the top-right header that saves progress and returns to the dashboard.
*   **Stability & Fixes**:
    *   **Profile Settings**: Fixed an infinite spinner bug in the name-update flow by implementing robust timeouts and optimized Supabase upsert logic.
    *   **Global Timeouts**: Integrated `withTimeout` across all primary data fetches to prevent "infinite loading" across the Admin Console and Quiz Engine.
    *   **Auth Autofill**: Hardened form attributes for better browser credential persistence.
    *   **Evidence Links**: Restored the "Open Evidence" (AAFP Search) and "Review Topic" buttons in the explanation area.

### 2026-05-13 — Phase 2 Sprints (Claude)

- **Sprint 5.5 — Legacy ITE Freshness Window**: Default question pool restricted to the last 3 ITE years. Older questions stay in the DB but are hidden from Custom Builder, Block Builder, and the "Initialize All" auto-populate flow. A "Show legacy ITEs" toggle surfaces them after a confirmation warning ("Using ITE questions more than 3 years old may not reflect current guidelines or recommendations. Are you sure?"). Constants live in `lib/questionFilters.ts` (`RECENT_ITE_YEAR_WINDOW = 3`) for easy adjustment.

- **Sprint 5 — Fixed Assigned Question Sets**: Strategic pivot from per-resident random sampling. Curriculum blocks now show the **same questions to every resident** (order still shuffled per resident) so the program can identify cohort-wide knowledge gaps via question-level analytics.
  - **DB migration** `migrate_blocks_question_ids.sql` — adds `question_ids JSONB` column + GIN index on the `blocks` table. ✅ **Migration run by admin.** Block initialization in the app may still be pending — see Current Status above.
  - **New** `components/BlockBuilder.tsx` — replaces the old stub. Two-view UI: (1) Block list with init status + bulk "Initialize All" button, (2) per-block editor with searchable/filterable question picker, multi-select, save-with-warning if results already exist.
  - **QuizEngine.tsx** — added `questionIds` prop. When a block has a fixed set, the engine fetches those exact IDs (ignoring category/keyword/year filters and pool filters). Order is shuffled per resident as before. Mixed Review & Weakest Topics continue to use the legacy random-sample path.
  - **Dashboard.tsx** — passes `questionIds` through to QuizEngine and now displays the *actual* question count per block (e.g. "Block 1: 38 Questions") instead of a hard-coded 40.
  - **app/page.tsx** — forwards `questionIds` through the `activeQuiz` state to QuizEngine.
  - **Backward compatibility**: blocks that haven't been initialized yet still work via the legacy category-based sampling, so nothing breaks before the admin runs the in-app initialization.

- **Sprint 4A — Question Bank Bulk Import**: Strategic pivot away from live Google Sheets sync (which would require either public-sharing residency-restricted ITE content or service-account credentials). Built an offline CSV import flow that works equally well with Gemini-scraped data.
  - **New** `lib/csvImport.ts` — pure-function CSV parser (handles quoted fields, embedded newlines, doubled-quote escapes) + validation engine. Validates against canonical 14-category list with fuzzy-alias correction ("Cardio" → "Cardiovascular"), letter-to-index conversion (A-E → 0-4), bounds checks, and truncated-text warnings.
  - **New** `components/QuestionImporter.tsx` — 4-phase UI (Input → Preview → Importing → Done). Supports paste or .csv file upload, shows a CSV format reference with a one-click sample loader, surfaces per-row errors/warnings with line numbers, detects duplicates by exact `question_text` match against the live DB, and offers an opt-in toggle to allow duplicate imports.
  - **AdminConsole** — replaced the "Q Metadata" stub with a real "Questions" tab under the Content group. Removed dead `MetadataStub` code.
  - **Editing workflow update**: Sheets are now an *optional* AI scratch pad rather than the source of truth. Long-term editing of existing questions will happen in-app in Sprint 4B (Browse + per-question Edit).

- **Sprint 3 — Admin Console Overhaul**: AdminConsole now uses a **left sidebar layout** with grouped navigation (Reports / Program Management / Content / System). Mobile users see a collapsible nav toggled from the top bar.
  - **Roster tab** wired up — `RosterManager` was previously imported but never rendered; now accessible from the sidebar under Program Management.
  - **Block Schedule tab** added — new `components/BlockScheduleManager.tsx` provides full CRUD over `block_schedule`: hero card for the active block, separate Upcoming/Past tables, modal with date pickers, server-side insert/update/delete, sanity validations (start ≤ end, required fields).
  - Faculty users still only see the Performance tab — admin-only items are filtered out and a small emerald banner explains the limited view.
  - Roster Edit/Archive UI deferred to a follow-up task (current ROADMAP entry marked `[/]` per protocol).

- **Sprint 2 — Permissions Foundation**: Centralized 3-tier role system.
  - Created `lib/roles.ts` with helpers: `getUserRole`, `isAdmin`, `isFaculty`, `canAccessAdmin`, `getFacultyAdviseeFilter`, `getRoleLabel`.
  - Dashboard.tsx now uses `canAccessAdmin()` instead of inline email/role checks.
  - AdminConsole renders as **Admin Console** (blue) for admins or **Faculty Console** (emerald) for faculty, with a role badge in the header.
  - Faculty users only see the Performance tab; admin-only tabs are hidden from them.
  - AdminPerformance gained a "My Advisees" sub-tab for faculty: filters residents where `authorized_roster.advisor` matches `profile.full_name`. Faculty land on this tab by default.
  - page.tsx now forwards `user` and `profile` into AdminConsole so role context propagates correctly.

- **Sprint 1 — Quiz Tools & Accessibility**:
  - Text Resizing toolbar (A-/A+) added to QuizEngine — 6 size steps (14-24px), persists via localStorage.
  - Highlight Tool now session-persistent: highlights survive navigation between questions (stored as text strings, re-applied on render).
  - Strikeout Tool now session-persistent: struck answer choices survive navigation.
  - Refactored QuestionCard to accept `fontSize`, `initialHighlights`, `initialStrikethroughs`, and `onToolsChange` props for parent-managed state.

### 2026-05-13 — Coordination Protocol & Phase 1 Polish (Antigravity)
- **Sprint 4B Completion**: Built `QuestionBankManager.tsx` to serve as a unified hub for the Question Bank. Added a full browse/search/filter table, per-question Edit modals, and Delete functionality, while moving the bulk importer into a sub-tab.
- **Infrastructure**: Successfully configured the custom production URL `brq.stvfamilymed.org` using a Squarespace CNAME and Vercel.
- **Sprint 3 Completion**: Finished the `RosterManager` implementation by adding full **Edit** and **Archive** (delete) functionality via interactive modals, completing the roster CRUD operations.
- Established AI Coordination & Handover Protocol in ROADMAP.md, including a documentation hierarchy, Peer Review rule, and a **Quick Start Prompt** for the user to initiate new sessions.
- Completed remaining Phase 1 Code Quality tasks: created `lib/types.ts` with core data models, implemented global Next.js Error Boundary (`app/error.tsx`), and added ARIA accessibility tags to the `QuizEngine` timer.

### 2026-05-12 — Phase 1 Stabilization & Code Review

- [Claude] Fixed critical bugs in Login.tsx: added missing `useEffect` import (line 3) and missing closing brace in `handleSignUp` function (line 121). Build should now compile successfully.
- [Claude] Comprehensive code review completed — identified the 2 critical syntax errors in Login.tsx (see `REVIEW_FINDINGS.md`).
- [Antigravity] Admin Console updated with manual "Add Authorized Person" functionality.
- [Antigravity] Registration enhanced with First/Last name fields and secure Password Reset flow.
- [Antigravity] Phase 1 UI/UX improvements deployed: "Dr. LastName" formatting and improved login autofill.
- [Antigravity] Project Roadmap initialized to track the transition to a professional-grade platform.
- [Antigravity] Initial Cloud Migration complete. Basic performance tracking and leaderboard active.

