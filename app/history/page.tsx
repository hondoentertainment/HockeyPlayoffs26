import { getPastSeasons } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const seasons = await getPastSeasons();
  return (
    <section>
      <h1 className="mb-2 text-2xl font-bold text-playoff">Past seasons</h1>
      {seasons.length === 0 ? (
        <p className="text-sm text-slate-600">
          A season&apos;s final standings are kept here once the next one starts.
        </p>
      ) : (
        <div className="space-y-4">
          {seasons.map((s, i) => (
            <details
              key={s.season}
              open={i === 0}
              className="rounded-lg border border-slate-200 bg-white shadow-sm"
            >
              <summary className="cursor-pointer px-4 py-3 text-sm">
                <strong className="text-base text-playoff">{s.season}</strong> ·{" "}
                {s.champion} won the Cup
                {s.standings.length > 0 && (
                  <>
                    {" "}
                    · Pool won by{" "}
                    {s.standings
                      .filter((p) => p.rank === 1)
                      .map((p) => p.name)
                      .join(" and ")}
                  </>
                )}
              </summary>
              <table className="w-full border-t border-slate-100 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2">#</th>
                    <th className="px-2 py-2">Player</th>
                    <th className="px-2 py-2">Champion pick</th>
                    <th className="px-4 py-2 text-right">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {s.standings.map((p) => (
                    <tr key={p.name} className="border-t border-slate-100">
                      <td className="px-4 py-2 tabular-nums">{p.rank}</td>
                      <td className="px-2 py-2 font-medium">{p.name}</td>
                      <td className="px-2 py-2 text-slate-600">
                        {p.picks.SCF?.winner ?? "—"}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{p.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
