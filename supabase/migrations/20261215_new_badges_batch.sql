-- Seed 10 new achievement badges across QOTD, AI Tutor, Remediation, Flashcards, Volume Clubs, and Attendance
INSERT INTO public.badges (name, description, icon, type)
VALUES
  -- QOTD Depth
  ('Sharpshooter III',    'Answered QOTD correctly 20 consecutive days in a row.', '🔱', 'qotd'),

  -- AI Board Prep Tutor
  ('Tutor Explorer',      'Used the AI Board Prep Tutor to break down a revealed question.', '🤖', 'block'),
  ('Guideline Sleuth',    'Used the AI Tutor''s Check Current Guidelines lookup to verify clinical recommendations.', '🔎', 'block'),

  -- Remediation & Growth
  ('Phoenix Rising',      'Answered 25 previously missed questions correctly on a later attempt.', '🐦‍🔥', 'block'),
  ('Clean Slate',         'Answered 50 previously missed questions correctly on a later attempt.', '🧼', 'block'),

  -- Leitner Flashcards
  ('Flashcard Virtuoso',  'Mastered 100 flashcards into Leitner Box 3.', '🧠', 'block'),

  -- High-Volume Question Clubs
  ('2.5k Club',           'Answered 2,500 total questions across blocks, custom quizzes, and QOTD.', '🛰️', 'block'),
  ('3k Club',             'Answered 3,000 total questions across blocks, custom quizzes, and QOTD.', '💫', 'block'),

  -- Residency Attendance Milestones
  ('Conference Champion', 'Attended 25 or more conference sessions.', '🎙️', 'general'),
  ('Grand Rounds Legend', 'Attended 50 or more conference sessions.', '📜', 'general')
ON CONFLICT (name) DO NOTHING;
