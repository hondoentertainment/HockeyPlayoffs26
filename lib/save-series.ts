import { getAllSeries, sql, type SeriesRow } from "./db";

/** Write the rows that changed. Returns how many there were. */
export async function saveSeries(next: SeriesRow[]): Promise<number> {
  const before = new Map((await getAllSeries()).map((r) => [r.id, r]));
  const changed = next.filter((r) => {
    const old = before.get(r.id)!;
    return (["team1", "team2", "winner", "games"] as const).some((k) => r[k] !== old[k]);
  });
  for (const r of changed) {
    await sql()`UPDATE series SET team1 = ${r.team1}, team2 = ${r.team2},
      winner = ${r.winner}, games = ${r.games} WHERE id = ${r.id}`;
  }
  return changed.length;
}
