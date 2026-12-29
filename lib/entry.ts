import type { ResolvedSeries } from "./scoring";
import { SERIES } from "./series";

export type EntryPick = { winner: string; games: number | null };
export type EntryPicks = Record<string, EntryPick>;

/**
 * The two teams someone can choose from in a series: the real ones once they are
 * known, and until then the winners they picked in the round before.
 */
export function teamsFor(
  id: string,
  resolved: ResolvedSeries[],
  picks: Record<string, { winner: string }>
): [string | null, string | null] {
  const row = resolved.find((r) => r.id === id)!;
  const fromPick = (source: string | null) =>
    (source && picks[source]?.winner) || null;
  return [
    row.resolvedTeam1 ?? fromPick(row.team1_source),
    row.resolvedTeam2 ?? fromPick(row.team2_source)
  ];
}

/** Remove later-round picks for teams that can no longer get there. */
export function dropImpossiblePicks<P extends { winner: string }>(
  picks: Record<string, P>,
  resolved: ResolvedSeries[]
): Record<string, P> {
  const kept: Record<string, P> = {};
  // SERIES is in round order, so each round is settled before the next.
  for (const { id } of SERIES) {
    const pick = picks[id];
    if (pick && teamsFor(id, resolved, kept).includes(pick.winner)) kept[id] = pick;
  }
  return kept;
}

/** What is wrong with an entry, in words for the person submitting it, or null. */
export function entryProblem(
  picks: EntryPicks,
  resolved: ResolvedSeries[]
): string | null {
  if (resolved.some((r) => !r.team1_source && !(r.team1 && r.team2))) {
    return "The first-round matchups aren't set yet.";
  }
  for (const { id, winner } of resolved) {
    const pick = picks[id];
    if (winner) {
      if (pick) return `${id} is already decided, so that pick can't change.`;
      continue;
    }
    if (!pick) return `Pick a winner for ${id}.`;
    const teams = teamsFor(id, resolved, picks);
    if (!teams.includes(pick.winner)) {
      return `${pick.winner} can't reach ${id} with your other picks.`;
    }
    if (pick.games !== null && ![4, 5, 6, 7].includes(pick.games)) {
      return `Games for ${id} must be 4 to 7.`;
    }
  }
  return null;
}
