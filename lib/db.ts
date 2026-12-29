import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";
import { getPoolPicks, getPoolPlayers } from "./pool-participants";
import { DEFAULT_CONFIG, SERIES } from "./series";
import { SAVED_SEASON, seriesFromPlayoffJson } from "./playoff-state";
import type { SeasonRecord } from "./season";

type Sql = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<Record<string, unknown>[]>;

let _sql: Sql | null = null;
let initPromise: Promise<void> | null = null;

function dbUrl(): string | undefined {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL
  );
}

export function hasDatabase(): boolean {
  return !!dbUrl();
}

/** Neon's driver only speaks to Neon, so a database on this machine needs the standard one. */
function connect(url: string): Sql {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    return neon(url) as unknown as Sql;
  }
  const pool = new Pool({ connectionString: url });
  return async (strings, ...values) => {
    const text = strings.reduce((out, part, i) => `${out}$${i}${part}`);
    return (await pool.query(text, values)).rows;
  };
}

export function sql(): Sql {
  if (!_sql) {
    const url = dbUrl();
    if (!url) {
      throw new Error(
        "No database URL set. Provide DATABASE_URL (or POSTGRES_URL) in your env."
      );
    }
    _sql = connect(url);
  }
  return _sql;
}

export async function ensureSchema(): Promise<void> {
  if (!hasDatabase()) return;
  if (!initPromise) {
    initPromise = (async () => {
      const q = sql();
      await q`CREATE TABLE IF NOT EXISTS series (
        id TEXT PRIMARY KEY,
        round_code TEXT NOT NULL,
        team1_source TEXT,
        team2_source TEXT,
        team1 TEXT,
        team2 TEXT,
        winner TEXT,
        games INTEGER
      )`;
      await q`CREATE TABLE IF NOT EXISTS players (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`;
      await q`CREATE TABLE IF NOT EXISTS picks (
        player_id INTEGER REFERENCES players(id) ON DELETE CASCADE,
        series_id TEXT REFERENCES series(id),
        winner TEXT NOT NULL,
        games INTEGER,
        PRIMARY KEY (player_id, series_id)
      )`;
      await q`CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      )`;
      await q`ALTER TABLE players ADD COLUMN IF NOT EXISTS edit_code TEXT`;
      await q`CREATE TABLE IF NOT EXISTS past_seasons (
        season INTEGER PRIMARY KEY,
        record JSONB NOT NULL
      )`;

      for (const s of SERIES) {
        await q`INSERT INTO series (id, round_code, team1_source, team2_source)
          VALUES (${s.id}, ${s.round}, ${s.team1Source}, ${s.team2Source})
          ON CONFLICT (id) DO NOTHING`;
      }
      for (const [k, v] of Object.entries(DEFAULT_CONFIG)) {
        await q`INSERT INTO config (key, value) VALUES (${k}, ${v})
          ON CONFLICT (key) DO NOTHING`;
      }

      // Runs once per database: the season's results come from the admin page and
      // the NHL after this, and must not be overwritten when the server restarts.
      const first = await q`INSERT INTO config (key, value)
        VALUES ('SEASON', ${SAVED_SEASON})
        ON CONFLICT (key) DO NOTHING RETURNING key`;
      if (first.length > 0) {
        for (const s of seriesFromPlayoffJson()) {
          await q`UPDATE series SET team1 = ${s.team1}, team2 = ${s.team2},
            winner = ${s.winner}, games = ${s.games} WHERE id = ${s.id}`;
        }
        // Entries copied in by the old import script had the East's two
        // second-round picks swapped.
        const names = new Map(getPoolPlayers().map((p) => [p.id, p.name]));
        const saved = getPoolPicks().map((p) => ({ ...p, name: names.get(p.player_id) }));
        await q`UPDATE picks SET winner = v.winner
          FROM players p, jsonb_to_recordset(${JSON.stringify(saved)}::jsonb)
            AS v(name text, series_id text, winner text)
          WHERE p.name = v.name AND picks.player_id = p.id
            AND picks.series_id = v.series_id AND picks.games IS NULL`;
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export type SeriesRow = {
  id: string;
  round_code: "R1" | "R2" | "CF" | "SCF";
  team1_source: string | null;
  team2_source: string | null;
  team1: string | null;
  team2: string | null;
  winner: string | null;
  games: number | null;
};

export type PlayerRow = { id: number; name: string };

export type PickRow = {
  player_id: number;
  series_id: string;
  winner: string;
  games: number | null;
};

export async function getAllSeries(): Promise<SeriesRow[]> {
  if (!hasDatabase()) return seriesFromPlayoffJson();
  await ensureSchema();
  return (await sql()`SELECT * FROM series`) as unknown as SeriesRow[];
}

/**
 * The saved season's entries came from a spreadsheet and live in this repository.
 * They stand in until its database has entries of its own.
 */
async function usesSavedEntries(): Promise<boolean> {
  if (!hasDatabase()) return true;
  await ensureSchema();
  const rows = await sql()`SELECT 1 FROM config WHERE key = 'SEASON'
    AND value = ${SAVED_SEASON} AND NOT EXISTS (SELECT 1 FROM players)`;
  return rows.length > 0;
}

export async function getAllPlayers(): Promise<PlayerRow[]> {
  if (await usesSavedEntries()) return getPoolPlayers();
  return (await sql()`SELECT id, name FROM players ORDER BY name ASC`) as unknown as PlayerRow[];
}

export async function getAllPicks(): Promise<PickRow[]> {
  if (await usesSavedEntries()) return getPoolPicks();
  return (await sql()`SELECT * FROM picks`) as unknown as PickRow[];
}

/** Points, the picks lock, and `SEASON`: the spring the playoffs are played. */
export async function getConfig(): Promise<Record<string, number>> {
  const locked = await usesSavedEntries();
  if (!hasDatabase()) {
    return { ...DEFAULT_CONFIG, SEASON: SAVED_SEASON, PICKS_LOCKED: 1 };
  }
  const rows = (await sql()`SELECT * FROM config`) as unknown as {
    key: string;
    value: number;
  }[];
  const config = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return locked ? { ...config, PICKS_LOCKED: 1 } : config;
}

export async function getPlayerByName(name: string): Promise<PlayerRow | null> {
  const players = await getAllPlayers();
  return players.find((p) => p.name === name) ?? null;
}

export async function getPastSeasons(): Promise<SeasonRecord[]> {
  if (!hasDatabase()) return [];
  await ensureSchema();
  const rows = await sql()`SELECT record FROM past_seasons ORDER BY season DESC`;
  return rows.map((r) => r.record as SeasonRecord);
}
