import { resolveSeries } from "./scoring";
import { SERIES } from "./series";
import { norm } from "./teams";
import { abbrToTeamName } from "./pool-participants";
import type { SeriesRow } from "./db";

type NhlTeam = { id: number; abbrev: string };
export type NhlSeries = {
  seriesLetter?: string;
  playoffRound: number;
  topSeedTeam?: NhlTeam;
  bottomSeedTeam?: NhlTeam;
  topSeedWins: number;
  bottomSeedWins: number;
};

/** The NHL's letters for the first round. Neighbours here meet in round 2. */
const FIRST_ROUND: Record<string, string> = {
  A: "E3",
  B: "E4",
  C: "E1",
  D: "E2",
  E: "W1",
  F: "W2",
  G: "W3",
  H: "W4"
};

const ROUND_NUMBER = { R1: 1, R2: 2, CF: 3, SCF: 4 } as const;

/**
 * Fills in matchups and results the NHL has settled. Anything already entered
 * stays as it is, so the admin always has the last word.
 */
export function fillFromNhl(rows: SeriesRow[], nhl: NhlSeries[]): SeriesRow[] {
  const next = rows.map((r) => ({ ...r }));
  const byId = new Map(next.map((r) => [r.id, r]));

  for (const s of nhl) {
    const row = byId.get(FIRST_ROUND[s.seriesLetter ?? ""] ?? "");
    if (!row || row.team1 || row.team2 || !s.topSeedTeam || !s.bottomSeedTeam) continue;
    row.team1 = abbrToTeamName(s.topSeedTeam.abbrev);
    row.team2 = abbrToTeamName(s.bottomSeedTeam.abbrev);
  }

  // SERIES is in round order, so a new winner is in place before the next round looks for it.
  for (const def of SERIES) {
    const row = byId.get(def.id)!;
    if (row.winner) continue;
    const { resolvedTeam1, resolvedTeam2 } = resolveSeries(next, {}).find((r) => r.id === def.id)!;
    if (!resolvedTeam1 || !resolvedTeam2) continue;
    const teams = [resolvedTeam1, resolvedTeam2].map(norm).sort().join();
    const match = nhl.find(
      (s) =>
        s.playoffRound === ROUND_NUMBER[def.round] &&
        s.topSeedTeam &&
        s.bottomSeedTeam &&
        [s.topSeedTeam, s.bottomSeedTeam]
          .map((t) => norm(abbrToTeamName(t.abbrev)))
          .sort()
          .join() === teams
    );
    if (!match || Math.max(match.topSeedWins, match.bottomSeedWins) < 4) continue;
    const winner = match.topSeedWins >= 4 ? match.topSeedTeam! : match.bottomSeedTeam!;
    row.winner = abbrToTeamName(winner.abbrev);
    row.games = match.topSeedWins + match.bottomSeedWins;
  }
  return next;
}

export async function fetchNhlSeries(season: number): Promise<NhlSeries[]> {
  const res = await fetch(`https://api-web.nhle.com/v1/playoff-bracket/${season}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error(`The NHL answered ${res.status}.`);
  const body = await res.json();
  if (!Array.isArray(body?.series)) throw new Error("The NHL has no bracket for this season yet.");
  return body.series;
}
