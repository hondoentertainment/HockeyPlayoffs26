import { getAllSeries, getConfig } from "@/lib/db";
import { resolveSeries } from "@/lib/scoring";
import { PicksForm } from "@/components/picks-form";

export const dynamic = "force-dynamic";

export default async function PicksPage() {
  const [series, config] = await Promise.all([getAllSeries(), getConfig()]);
  const resolved = resolveSeries(series, config);
  const matchupsSet = resolved.every((r) => r.team1_source || (r.team1 && r.team2));

  return (
    <section>
      <h1 className="mb-2 text-2xl font-bold">Submit your {config.SEASON} picks</h1>
      {config.PICKS_LOCKED ? (
        <p className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900">
          <strong>Picks are locked.</strong> Everyone&apos;s picks are on the leaderboard.
          Choose a name there to see them.
        </p>
      ) : !matchupsSet ? (
        <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Picks open once the first-round matchups are set, in April.
        </p>
      ) : (
        <PicksForm resolved={resolved} bonus={config.GAMES_BONUS} />
      )}
    </section>
  );
}
