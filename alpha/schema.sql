-- Project Breakout private alpha — D1 schema
-- Apply with: npx wrangler d1 execute breakout-alpha --remote --file=alpha/schema.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  player_id TEXT,
  tester_hash TEXT,
  cohort TEXT,
  name TEXT NOT NULL,
  props TEXT NOT NULL DEFAULT '{}',
  app_version TEXT,
  build_id TEXT,
  path TEXT,
  user_agent TEXT,
  country TEXT
);
CREATE INDEX IF NOT EXISTS idx_events_name_ts ON events (name, ts);
CREATE INDEX IF NOT EXISTS idx_events_session ON events (session_id, ts);
CREATE INDEX IF NOT EXISTS idx_events_tester ON events (tester_hash, ts);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events (ts);

CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  session_id TEXT,
  player_id TEXT,
  tester_hash TEXT,
  cohort TEXT,
  build_id TEXT,
  type TEXT NOT NULL,
  severity TEXT,
  fun INTEGER,
  message TEXT NOT NULL,
  expected TEXT,
  contact TEXT,
  diagnostics TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feedback_ts ON feedback (ts);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback (status, ts);
CREATE INDEX IF NOT EXISTS idx_feedback_tester ON feedback (tester_hash, ts);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  discord TEXT,
  timezone TEXT,
  age_ok INTEGER NOT NULL,
  paintball TEXT,
  fps TEXT,
  specs TEXT,
  availability TEXT,
  motivation TEXT,
  ref TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  notes TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_email ON applications (email);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications (status, ts);

-- Public traffic pulse: aggregate-only counters, one row per UTC day / kind /
-- bucket. No identifiers are stored. bucket: 0 = first counted visit on device,
-- 1 = returning browser (a previous visit beacon was confirmed stored, stored:true),
-- 2 = bot-like (user agent or cross-site beacon). match_start/match_end cover competitive
-- matches only (Range, Practice and Watch are excluded). Counts are
-- unauthenticated signals and can be inflated by automated requests.
CREATE TABLE IF NOT EXISTS pulse (
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, bucket)
);
