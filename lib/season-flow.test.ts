import { describe, expect, it } from "vitest";
import type { SeriesRow } from "./db";
import { codeMatches, hashCode } from "./edit-code";
import { dropImpossiblePicks, entryProblem, teamsFor, type EntryPicks } from "./entry";
import { fillFromNhl, type NhlSeries } from "./nhl";
import { PLAYOFF_RESULTS, ROUND1_MATCHUPS, seriesFromPlayoffJson } from "./playoff-state";
import { ABBR_TO_TEAM, getPoolPicks, getPoolPlayers } from "./pool-participants";
import { resultProblem, withoutStaleResults } from "./results";
import { resolveSeries, scorePlayers } from "./scoring";
import { seasonRecord } from "./season";
import { DEFAULT_CONFIG, SERIES } from "./series";
import { TEAMS } from "./teams";

const blank = (): SeriesRow[] =>
  seriesFromPlayoffJson().map((r) => ({
    ...r,
    team1: null,
    team2: null,
    winner: null,
    games: null
  }));
const matchupsOnly = (): SeriesRow[] =>
  seriesFromPlayoffJson().map((r) => ({ ...r, winner: null, games: null }));

const abbr = (team: string) =>
  Object.entries(ABBR_TO_TEAM).find(([, name]) => name === team)![0];
const nhlSeries = (letter: string, round: number, a: string, b: string, wins: [number, number]) =>
  ({
    seriesLetter: letter,
    playoffRound: round,
    topSeedTeam: { id: 1, abbrev: abbr(a) },
    bottomSeedTeam: { id: 2, abbrev: abbr(b) },
    topSeedWins: wins[0],
    bottomSeedWins: wins[1]
  }) satisfies NhlSeries;

/** The 2026 playoffs as the NHL reports them. */
const nhl2026 = (): NhlSeries[] => {
  const letters: Record<string, string> = {
    E3: "A", E4: "B", E1: "C", E2: "D", W1: "E", W2: "F", W3: "G", W4: "H"
  };
  return resolveSeries(seriesFromPlayoffJson(), {}).map((r) => {
    const top = r.winner === r.resolvedTeam1;
    const lost = r.games! - 4;
    return nhlSeries(
      letters[r.id] ?? "Z",
      { R1: 1, R2: 2, CF: 3, SCF: 4 }[r.round_code],
      r.resolvedTeam1!,
      r.resolvedTeam2!,
      top ? [4, lost] : [lost, 4]
    );
  });
};

describe("fillFromNhl", () => {
  it("rebuilds the whole 2026 bracket from an empty one", () => {
    expect(fillFromNhl(blank(), nhl2026().reverse())).toEqual(seriesFromPlayoffJson());
  });

  it("leaves a series without a winner open and keeps what the admin entered", () => {
    const [team1, team2] = ROUND1_MATCHUPS.E1;
    const rows = matchupsOnly().map((r) => (r.id === "E2" ? { ...r, winner: r.team1, games: 7 } : r));
    const [t1, t2] = ROUND1_MATCHUPS.E2;
    const next = fillFromNhl(rows, [
      nhlSeries("C", 1, team1, team2, [3, 3]),
      nhlSeries("D", 1, t1, t2, [0, 4])
    ]);
    expect(next).toEqual(rows);
  });

  it("knows every team's NHL abbreviation", () => {
    expect([...new Set(Object.values(ABBR_TO_TEAM))].sort()).toEqual([...TEAMS].sort());
  });
});

describe("entries", () => {
  const resolved = resolveSeries(matchupsOnly(), DEFAULT_CONFIG);
  const full = (): EntryPicks => {
    const picks: EntryPicks = {};
    for (const { id } of SERIES) picks[id] = { winner: teamsFor(id, resolved, picks)[0]!, games: null };
    return picks;
  };

  it("accepts a full bracket", () => expect(entryProblem(full(), resolved)).toBeNull());

  it("refuses gaps, impossible teams, bad game counts and unset matchups", () => {
    const { SCF: _final, ...noFinal } = full();
    expect(entryProblem(noFinal, resolved)).toMatch(/SCF/);
    const loser = ROUND1_MATCHUPS.E1[1];
    expect(entryProblem({ ...full(), SCF: { winner: loser, games: 4 } }, resolved)).toMatch(/can't reach/);
    expect(entryProblem({ ...full(), E1: { winner: ROUND1_MATCHUPS.E1[0], games: 8 } }, resolved)).toMatch(/4 to 7/);
    expect(entryProblem({}, resolveSeries(blank(), {}))).toMatch(/aren't set/);
  });

  it("refuses to change a series that is over", () => {
    const rows = matchupsOnly().map((r) => (r.id === "E1" ? { ...r, winner: r.team1, games: 4 } : r));
    expect(entryProblem(full(), resolveSeries(rows, {}))).toMatch(/already decided/);
  });

  it("drops a team from later rounds when its first series changes", () => {
    const picks = full();
    const changed = { ...picks, E1: { winner: ROUND1_MATCHUPS.E1[1], games: null } };
    const kept = dropImpossiblePicks(changed, resolved);
    expect(Object.keys(kept)).toHaveLength(12);
    expect(kept.SCF).toBeUndefined();
  });

  it("checks edit codes", () => {
    const stored = hashCode("puck");
    expect(stored).not.toContain("puck");
    expect(codeMatches("puck", stored)).toBe(true);
    expect(codeMatches("Puck", stored)).toBe(false);
  });
});

describe("results", () => {
  it("only accepts a team that is in the series, in any round", () => {
    const rows = seriesFromPlayoffJson();
    expect(resultProblem(rows, "SCF", "Vegas Golden Knights", 5)).toBeNull();
    expect(resultProblem(rows, "SCF", "Boston Bruins", 5)).toMatch(/must be/);
    expect(resultProblem(rows, "SCF", "Vegas Golden Knights", null)).toMatch(/4 to 7/);
    expect(resultProblem(blank(), "E5", "Boston Bruins", 5)).toMatch(/both teams/);
  });

  it("clears later results when an early one changes", () => {
    const rows = seriesFromPlayoffJson().map((r) => (r.id === "E1" ? { ...r, winner: r.team2 } : r));
    const cleared = withoutStaleResults(rows).filter((r) => !r.winner).map((r) => r.id);
    expect(cleared.sort()).toEqual(["E5", "E7", "SCF"]);
    expect(withoutStaleResults(seriesFromPlayoffJson())).toEqual(seriesFromPlayoffJson());
  });
});

describe("points still possible", () => {
  it("doesn't count a later pick whose team is already out", () => {
    const rows = matchupsOnly().map((r) => (r.id === "E1" ? { ...r, winner: r.team1, games: 4 } : r));
    const picks = [{ player_id: 1, series_id: "SCF", winner: ROUND1_MATCHUPS.E1[1], games: null }];
    const [alive] = scorePlayers([{ id: 1, name: "A" }], [{ ...picks[0], winner: ROUND1_MATCHUPS.E1[0] }], resolveSeries(rows, DEFAULT_CONFIG), DEFAULT_CONFIG);
    const [out] = scorePlayers([{ id: 1, name: "A" }], picks, resolveSeries(rows, DEFAULT_CONFIG), DEFAULT_CONFIG);
    expect(alive.maxRemaining - out.maxRemaining).toBe(9);
  });
});

describe("seasonRecord", () => {
  it("keeps the final standings, with shared ranks", () => {
    const record = seasonRecord(2026, seriesFromPlayoffJson(), getPoolPlayers(), getPoolPicks(), DEFAULT_CONFIG)!;
    expect(record.champion).toBe(PLAYOFF_RESULTS.SCF.winner);
    expect(record.standings).toHaveLength(27);
    expect(record.standings[0]).toMatchObject({ rank: 1, name: "Jay", total: 28 });
    expect(record.standings.filter((s) => s.total === 14).map((s) => s.rank)).toEqual([7, 7]);
  });

  it("waits for a champion", () => {
    expect(seasonRecord(2027, matchupsOnly(), [], [], DEFAULT_CONFIG)).toBeNull();
  });
});
