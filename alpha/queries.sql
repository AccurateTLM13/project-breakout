-- Project Breakout private alpha — reporting queries
-- Run with: npx wrangler d1 execute breakout-alpha --remote --command="<query>"
-- or pipe a section into the dashboard.

-- 1. Event volume
SELECT name, COUNT(*) AS n, COUNT(DISTINCT session_id) AS sessions
FROM events
GROUP BY name
ORDER BY n DESC;

-- 2. Daily activity
SELECT date(ts / 1000, 'unixepoch') AS day,
       COUNT(DISTINCT session_id) AS sessions,
       COUNT(DISTINCT player_id) AS players,
       SUM(name = 'match_start') AS matches_started,
       SUM(name = 'match_end') AS matches_finished
FROM events
GROUP BY day
ORDER BY day;

-- 3. Activation funnel by session
WITH s AS (
  SELECT session_id,
         MAX(name = 'session_start') AS started,
         MAX(name = 'match_start') AS match_started,
         MAX(name = 'point_end') AS point_finished,
         MAX(name = 'match_end') AS match_finished,
         MAX(name = 'cup_start') AS cup_started,
         MAX(name = 'daily_result') AS daily_played
  FROM events
  GROUP BY session_id
)
SELECT COUNT(*) AS sessions,
       SUM(started) AS session_starts,
       SUM(match_started) AS match_starts,
       SUM(point_finished) AS point_finishes,
       SUM(match_finished) AS match_finishes,
       SUM(cup_started) AS cup_starts,
       SUM(daily_played) AS daily_plays
FROM s;

-- 4. Match completion rate
WITH m AS (
  SELECT session_id,
         MAX(name = 'match_start') AS started,
         MAX(name = 'match_end') AS finished
  FROM events
  GROUP BY session_id
)
SELECT SUM(started) AS started,
       SUM(finished) AS finished,
       ROUND(100.0 * SUM(finished) / NULLIF(SUM(started), 0), 1) AS completion_pct
FROM m;

-- 5. Player retention (first day, day-2 and day-7 return)
WITH firsts AS (
  SELECT player_id, MIN(date(ts / 1000, 'unixepoch')) AS first_day
  FROM events
  WHERE player_id IS NOT NULL AND player_id <> ''
  GROUP BY player_id
),
days AS (
  SELECT DISTINCT player_id, date(ts / 1000, 'unixepoch') AS day
  FROM events
  WHERE player_id IS NOT NULL AND player_id <> ''
)
SELECT f.first_day,
       COUNT(DISTINCT f.player_id) AS players,
       COUNT(DISTINCT CASE WHEN d.day = date(f.first_day, '+1 day') THEN f.player_id END) AS day2,
       COUNT(DISTINCT CASE WHEN d.day >= date(f.first_day, '+7 day') THEN f.player_id END) AS day7
FROM firsts f
LEFT JOIN days d ON d.player_id = f.player_id
GROUP BY f.first_day
ORDER BY f.first_day;

-- 6. Sessions and matches per tester hash
SELECT tester_hash,
       COUNT(DISTINCT session_id) AS sessions,
       SUM(name = 'match_start') AS matches_started,
       SUM(name = 'match_end') AS matches_finished,
       MIN(date(ts / 1000, 'unixepoch')) AS first_day,
       MAX(date(ts / 1000, 'unixepoch')) AS last_day
FROM events
WHERE tester_hash IS NOT NULL
GROUP BY tester_hash
ORDER BY sessions DESC;

-- 7. Mode usage
SELECT json_extract(props, '$.mode') AS mode,
       COUNT(*) AS n
FROM events
WHERE name = 'match_start'
GROUP BY mode
ORDER BY n DESC;

-- 8. Match outcomes
SELECT json_extract(props, '$.mode') AS mode,
       json_extract(props, '$.result') AS result,
       COUNT(*) AS n
FROM events
WHERE name = 'match_end'
GROUP BY mode, result
ORDER BY n DESC;

-- 9. Point duration and tags
SELECT AVG(json_extract(props, '$.duration')) AS avg_seconds,
       MIN(json_extract(props, '$.duration')) AS min_seconds,
       MAX(json_extract(props, '$.duration')) AS max_seconds,
       AVG(json_extract(props, '$.tags')) AS avg_tags
FROM events
WHERE name = 'point_end';

-- 10. Client errors
SELECT date(ts / 1000, 'unixepoch') AS day,
       json_extract(props, '$.message') AS message,
       COUNT(*) AS n
FROM events
WHERE name = 'client_error'
GROUP BY day, message
ORDER BY n DESC;

-- 11. Performance samples
SELECT COUNT(*) AS samples,
       ROUND(AVG(json_extract(props, '$.fps')), 1) AS avg_fps,
       MIN(json_extract(props, '$.fps')) AS min_fps,
       MAX(json_extract(props, '$.p95')) AS worst_p95_ms,
       MAX(json_extract(props, '$.drawCalls')) AS max_draw_calls,
       MAX(json_extract(props, '$.triangles')) AS max_triangles
FROM events
WHERE name = 'perf';

-- 12. Feedback queue
SELECT id, date(ts / 1000, 'unixepoch') AS day, type, severity, fun,
       substr(message, 1, 140) AS message, status
FROM feedback
ORDER BY ts DESC;

-- 13. Feedback by severity
SELECT severity, COUNT(*) AS n, SUM(status = 'new') AS open
FROM feedback
GROUP BY severity;

-- 14. Applications
SELECT id, date(ts / 1000, 'unixepoch') AS day, name, email, timezone,
       paintball, fps, status
FROM applications
ORDER BY ts DESC;

-- 15. Daily Breakout participation
SELECT date(ts / 1000, 'unixepoch') AS day,
       COUNT(*) AS plays,
       SUM(json_extract(props, '$.win') = 1) AS wins
FROM events
WHERE name = 'daily_result'
GROUP BY day
ORDER BY day;

-- 16. Public traffic pulse (no identifiers, no cookies)
-- Visits are stored beacons (stored:true), not unique visitors; compare first vs returning,
-- exclude bucket 2 (bots) from player counts. Match counters include
-- competitive matches only (Quick Match, Daily, Cup); Range, Practice and Watch
-- are excluded. These are unauthenticated aggregate signals without rate
-- limiting or per-visitor deduplication; automated requests can inflate them.
SELECT day,
       SUM(kind = 'visit' AND bucket = 0) AS first_visits,
       SUM(kind = 'visit' AND bucket = 1) AS returning_visits,
       SUM(kind = 'visit' AND bucket = 2) AS bot_visits,
       SUM(kind = 'match_start' AND bucket <> 2) AS competitive_matches_started,
       SUM(kind = 'match_end' AND bucket <> 2) AS competitive_matches_finished
FROM pulse
GROUP BY day
ORDER BY day;

-- 17. Public traffic pulse totals and competitive match completion
SELECT
       SUM(kind = 'visit' AND bucket = 0) AS first_visits,
       SUM(kind = 'visit' AND bucket = 1) AS returning_visits,
       SUM(kind = 'visit' AND bucket = 2) AS bot_visits,
       SUM(kind = 'match_start' AND bucket <> 2) AS competitive_matches_started,
       SUM(kind = 'match_end' AND bucket <> 2) AS competitive_matches_finished
FROM pulse;
