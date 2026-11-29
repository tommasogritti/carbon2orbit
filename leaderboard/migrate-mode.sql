-- Upgrade a leaderboard database made before the way of playing (story or free play) and the graphics mode were
-- counted: it has a plays_by_country table and no plays_by_mode. Run it before deploying the Worker that writes it:
--   npx wrangler d1 execute carbon2orbit-leaderboard --remote --file=migrate-mode.sql
-- It only creates the new table, so it is safe to run again. Nothing is copied: plays_by_country keeps the counts made
-- before, and the stats page adds the two tables together. A Worker deployed before this has run keeps counting into
-- plays_by_country, without the mode, so no play is lost either way.
-- A database from before 23 November 2026 (it has a `plays` table) runs migrate-country.sql first. A new one needs
-- only schema.sql.

CREATE TABLE IF NOT EXISTS plays_by_mode (
  day     TEXT    NOT NULL,
  season  TEXT    NOT NULL,
  country TEXT    NOT NULL,
  level   TEXT    NOT NULL,
  event   TEXT    NOT NULL,
  stars   INTEGER NOT NULL,
  play    TEXT    NOT NULL,
  gfx     TEXT    NOT NULL,
  n       INTEGER NOT NULL,
  PRIMARY KEY (day, season, country, level, event, stars, play, gfx)
);
