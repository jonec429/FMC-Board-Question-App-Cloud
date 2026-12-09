-- Seed 15 new achievement badges for Bonus Blocks and ITE Year Banks (2023-2026)
INSERT INTO public.badges (name, description, icon, type)
VALUES
  -- Bonus Block Achievements
  ('Bonus Hunter',            'Completed an optional Bonus Block to go above and beyond the core curriculum.', '🌟', 'block'),
  ('Gap Closer',              'Scored 75% or higher on Bonus Block: 2026 ITE Most Missed.', '🧩', 'block'),
  ('Extra Credit',            'Completed 2 or more distinct optional Bonus Blocks during residency.', '✨', 'block'),

  -- 2023 ABFM ITE Bank (198 scored items)
  ('2023 ITE Explorer',       'Answered 50 or more unique scored questions from the 2023 ABFM ITE question bank.', '📘', 'block'),
  ('2023 ITE Honor Roll',     'Achieved 75% or higher accuracy across at least 100 unique scored 2023 ABFM ITE questions.', '🦅', 'block'),
  ('2023 ITE Completionist',  'Completed all 198 scored questions from the 2023 ABFM ITE bank.', '🗝️', 'block'),

  -- 2024 ABFM ITE Bank (194 scored items)
  ('2024 ITE Explorer',       'Answered 50 or more unique scored questions from the 2024 ABFM ITE question bank.', '📘', 'block'),
  ('2024 ITE Honor Roll',     'Achieved 75% or higher accuracy across at least 100 unique scored 2024 ABFM ITE questions.', '🦅', 'block'),
  ('2024 ITE Completionist',  'Completed all 194 scored questions from the 2024 ABFM ITE bank.', '🗝️', 'block'),

  -- 2025 ABFM ITE Bank (192 scored items)
  ('2025 ITE Explorer',       'Answered 50 or more unique scored questions from the 2025 ABFM ITE question bank.', '📘', 'block'),
  ('2025 ITE Honor Roll',     'Achieved 75% or higher accuracy across at least 100 unique scored 2025 ABFM ITE questions.', '🦅', 'block'),
  ('2025 ITE Completionist',  'Completed all 192 scored questions from the 2025 ABFM ITE bank.', '🗝️', 'block'),

  -- 2026 ABFM ITE Bank (198 scored items)
  ('2026 ITE Explorer',       'Answered 50 or more unique scored questions from the 2026 ABFM ITE question bank.', '📘', 'block'),
  ('2026 ITE Honor Roll',     'Achieved 75% or higher accuracy across at least 100 unique scored 2026 ABFM ITE questions.', '🦅', 'block'),
  ('2026 ITE Completionist',  'Completed all 198 scored questions from the 2026 ABFM ITE bank.', '🗝️', 'block')
ON CONFLICT (name) DO NOTHING;
