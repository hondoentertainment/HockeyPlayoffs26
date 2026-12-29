import Link from "next/link";
import { getAllSeries, getConfig } from "@/lib/db";
import { resolveSeries } from "@/lib/scoring";

/** One line on where the playoffs stand. */
export async function PlayoffBanner() {
  const [series, config] = await Promise.all([getAllSeries(), getConfig()]);
  const resolved = resolveSeries(series, config);
  const final = resolved.find((s) => s.id === "SCF")!;
  const decided = resolved.filter((s) => s.winner).length;

  const text = final.winner
    ? `${final.winner} won the ${config.SEASON} Stanley Cup in ${final.games} games`
    : final.resolvedTeam1 && final.resolvedTeam2
      ? `Stanley Cup Final: ${final.resolvedTeam1} vs. ${final.resolvedTeam2}`
      : decided > 0
        ? `${decided} of ${resolved.length} series decided`
        : config.PICKS_LOCKED
          ? `The ${config.SEASON} playoffs are about to start`
          : `Picks are open for the ${config.SEASON} playoffs`;

  return (
    <div className="border-b border-amber-200 bg-amber-50">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2.5">
        <p className="text-sm font-semibold text-playoff">{text}</p>
        <Link href="/bracket" className="shrink-0 text-xs font-medium text-playoff underline">
          View bracket
        </Link>
      </div>
    </div>
  );
}
