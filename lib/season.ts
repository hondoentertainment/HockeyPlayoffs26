import type { PickRow, PlayerRow, SeriesRow } from "./db";
import { rankPlayers, resolveSeries, scorePlayers } from "./scoring";
import type { RoundCode } from "./series";

/** A finished season as it is kept after the next one starts. */
export type SeasonRecord = {
  season: number;
  champion: string;
  standings: {
    rank: number;
    name: string;
    total: number;
    correctWinners: number;
    perRound: Record<RoundCode, number>;
    picks: Record<string, { winner: string; games: number | null }>;
  }[];
  results: Record<string, { winner: string; games: number | null }>;
};

/** The final standings, or null while the Stanley Cup Final is undecided. */
export function seasonRecord(
  season: number,
  series: SeriesRow[],
  players: PlayerRow[],
  picks: PickRow[],
  config: Record<string, number>
): SeasonRecord | null {
  const champion = series.find((s) => s.id === "SCF")?.winner;
  if (!champion) return null;
  const ranked = rankPlayers(
    scorePlayers(players, picks, resolveSeries(series, config), config)
  );
  return {
    season,
    champion,
    standings: ranked.map((s) => ({
      // People level on points share a rank.
      rank: ranked.findIndex((r) => r.total === s.total) + 1,
      name: s.player.name,
      total: s.total,
      correctWinners: s.correctWinners,
      perRound: s.perRound,
      picks: Object.fromEntries(
        picks
          .filter((p) => p.player_id === s.player.id)
          .map((p) => [p.series_id, { winner: p.winner, games: p.games }])
      )
    })),
    results: Object.fromEntries(
      series
        .filter((s) => s.winner)
        .map((s) => [s.id, { winner: s.winner!, games: s.games }])
    )
  };
}
