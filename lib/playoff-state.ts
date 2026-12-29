import playoffState from "@/playoff_results.json";
import type { SeriesRow } from "./db";
import { SERIES } from "./series";

/** The season saved in this repository. It is shown when there is no database. */
export const SAVED_SEASON = playoffState.season;

export const ROUND1_MATCHUPS = playoffState.round1Matchups as unknown as Record<
  string,
  [string, string]
>;

export const PLAYOFF_RESULTS = playoffState.results as Record<
  string,
  { winner: string; games: number }
>;

/** Build series rows from playoff_results.json (no DB required). */
export function seriesFromPlayoffJson(): SeriesRow[] {
  return SERIES.map((s) => ({
    id: s.id,
    round_code: s.round,
    team1_source: s.team1Source,
    team2_source: s.team2Source,
    team1: ROUND1_MATCHUPS[s.id]?.[0] ?? null,
    team2: ROUND1_MATCHUPS[s.id]?.[1] ?? null,
    winner: PLAYOFF_RESULTS[s.id]?.winner ?? null,
    games: PLAYOFF_RESULTS[s.id]?.games ?? null
  }));
}
