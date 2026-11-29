CREATE TABLE IF NOT EXISTS scores (
  season  TEXT    NOT NULL,   -- major.minor of the game version: scores compare only within a season
  name    TEXT    NOT NULL,
  score   INTEGER NOT NULL,
  stars   INTEGER NOT NULL,
  levels  INTEGER NOT NULL,
  version TEXT    NOT NULL,   -- exact game version that produced the score
  at      TEXT    NOT NULL,   -- ISO time of the best score
  PRIMARY KEY (season, name)
);
CREATE INDEX IF NOT EXISTS scores_by_rank ON scores (season, score DESC, at ASC);

-- Anonymous play counts: one row per day, season, country, level, event, stars, way of playing and graphics mode,
-- holding how many times it happened. (A database made before these were counted has plays_by_country, or before
-- that a `plays` table: see migrate-mode.sql and migrate-country.sql.)
CREATE TABLE IF NOT EXISTS plays_by_mode (
  day     TEXT    NOT NULL,   -- UTC date, YYYY-MM-DD
  season  TEXT    NOT NULL,
  country TEXT    NOT NULL,   -- two letters as Cloudflare reports them, XX when unknown
  level   TEXT    NOT NULL,   -- level id
  event   TEXT    NOT NULL,   -- start, finish or fail
  stars   INTEGER NOT NULL,   -- 1 to 3 for finish, 0 otherwise
  play    TEXT    NOT NULL,   -- story, or free for free play; empty from a game that did not say
  gfx     TEXT    NOT NULL,   -- graphics mode: sd, hd or xg; empty from a game that did not say
  n       INTEGER NOT NULL,
  PRIMARY KEY (day, season, country, level, event, stars, play, gfx)
);

-- The counts from before the way of playing and the graphics mode were recorded. The Worker no longer writes here,
-- and the stats page reads it beside plays_by_mode. A new database keeps it empty.
CREATE TABLE IF NOT EXISTS plays_by_country (
  day     TEXT    NOT NULL,
  season  TEXT    NOT NULL,
  country TEXT    NOT NULL,   -- empty for counts from before countries were recorded
  level   TEXT    NOT NULL,
  event   TEXT    NOT NULL,
  stars   INTEGER NOT NULL,
  n       INTEGER NOT NULL,
  PRIMARY KEY (day, season, country, level, event, stars)
);

-- Anonymous players per day: how many browsers started their first level of that UTC day, by country.
CREATE TABLE IF NOT EXISTS players (
  day     TEXT    NOT NULL,   -- UTC date, YYYY-MM-DD
  country TEXT    NOT NULL,
  n       INTEGER NOT NULL,
  PRIMARY KEY (day, country)
);
