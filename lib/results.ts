import { norm } from "./teams";
import { resolveSeries } from "./scoring";
import type { SeriesRow } from "./db";

/** What is wrong with a result, or null when it can be saved. */
export function resultProblem(
  rows: SeriesRow[],
  id: string,
  winner: string,
  games: number | null
): string | null {
  const row = resolveSeries(rows, {}).find((r) => r.id === id);
  if (!row) return `Unknown series: ${id}`;
  if (!row.resolvedTeam1 || !row.resolvedTeam2) return `${id} doesn't have both teams yet.`;
  if (![row.resolvedTeam1, row.resolvedTeam2].some((t) => norm(t) === norm(winner))) {
    return `The winner of ${id} must be ${row.resolvedTeam1} or ${row.resolvedTeam2}.`;
  }
  if (games === null || ![4, 5, 6, 7].includes(games)) return "Games must be 4 to 7.";
  return null;
}

/** Rows without results that no longer fit, such as a later win by a team now knocked out. */
export function withoutStaleResults(rows: SeriesRow[]): SeriesRow[] {
  const next = rows.map((r) => ({ ...r }));
  const clearOne = () => {
    const stale = resolveSeries(next, {}).find(
      (r) =>
        r.winner &&
        ![r.resolvedTeam1, r.resolvedTeam2].some((t) => norm(t) === norm(r.winner))
    );
    if (!stale) return false;
    const row = next.find((r) => r.id === stale.id)!;
    row.winner = null;
    row.games = null;
    return true;
  };
  while (clearOne());
  return next;
}
