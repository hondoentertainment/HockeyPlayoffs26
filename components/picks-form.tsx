"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { submitPicks } from "@/app/picks/actions";
import { dropImpossiblePicks, teamsFor } from "@/lib/entry";
import type { ResolvedSeries } from "@/lib/scoring";
import { ROUND_LABEL, ROUNDS, SERIES } from "@/lib/series";

type Picks = Record<string, { winner: string; games: string }>;

export function PicksForm({
  resolved,
  bonus
}: {
  resolved: ResolvedSeries[];
  bonus: number;
}) {
  const [error, action] = useFormState(submitPicks, null);
  const [picks, setPicks] = useState<Picks>({});
  const byId = new Map(resolved.map((r) => [r.id, r]));
  const open = resolved.filter((r) => !r.winner);
  const missing = open.filter((r) => !picks[r.id]).length;

  const update = (id: string, change: Partial<Picks[string]>) =>
    setPicks((prev) => {
      const pick = { ...(prev[id] ?? { winner: "", games: "" }), ...change };
      return dropImpossiblePicks({ ...prev, [id]: pick }, resolved);
    });

  return (
    <form action={action} className="space-y-6">
      <p className="text-sm text-slate-600">
        Pick a winner for every series. Guessing the number of games is optional and worth +
        {bonus} when the winner is right too.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Your name
          <input
            name="name"
            required
            maxLength={64}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 font-normal"
          />
        </label>
        <label className="block text-sm font-semibold">
          Edit code
          <input
            name="code"
            type="password"
            required
            minLength={4}
            maxLength={64}
            autoComplete="off"
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 font-normal"
          />
          <span className="mt-1 block text-xs font-normal text-slate-500">
            Make one up. To change your picks before they lock, submit again with the same name
            and code.
          </span>
        </label>
      </div>

      {ROUNDS.map((round) => (
        <fieldset key={round}>
          <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-600">
            {ROUND_LABEL[round]}
          </legend>
          <div className="grid gap-3 md:grid-cols-2">
            {SERIES.filter((s) => s.round === round).map(({ id }) => {
              const row = byId.get(id)!;
              const pick = picks[id];
              if (row.winner) {
                return (
                  <p
                    key={id}
                    className="rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500"
                  >
                    {id}: {row.winner} won in {row.games}
                  </p>
                );
              }
              return (
                <div key={id} className="rounded border border-slate-200 bg-white p-3">
                  <div role="radiogroup" aria-label={`${id} winner`} className="grid grid-cols-2 gap-2">
                    {teamsFor(id, resolved, picks).map((team, i) => (
                      <label
                        key={i}
                        className={
                          "flex min-h-11 items-center justify-center rounded border px-2 py-2 text-center text-sm focus-within:ring-2 focus-within:ring-playoff/50 " +
                          (!team
                            ? "border-dashed border-slate-200 text-slate-400"
                            : pick?.winner === team
                              ? "cursor-pointer border-playoff bg-playoff font-semibold text-white"
                              : "cursor-pointer border-slate-300 hover:bg-ice/40")
                        }
                      >
                        <input
                          type="radio"
                          name={`winner_${id}`}
                          value={team ?? ""}
                          disabled={!team}
                          checked={!!team && pick?.winner === team}
                          onChange={() => team && update(id, { winner: team })}
                          className="sr-only"
                        />
                        {team ?? "Pick the round before"}
                      </label>
                    ))}
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                    Games
                    <select
                      name={`games_${id}`}
                      value={pick?.games ?? ""}
                      disabled={!pick}
                      onChange={(e) => update(id, { games: e.target.value })}
                      className="rounded border border-slate-300 px-2 py-1 disabled:bg-slate-100"
                    >
                      <option value="">No guess</option>
                      {[4, 5, 6, 7].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      {error && (
        <p role="alert" className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900">
          {error}
        </p>
      )}
      <Submit missing={missing} />
    </form>
  );
}

function Submit({ missing }: { missing: number }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || missing > 0}
      className="rounded bg-playoff px-4 py-2 font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "Saving…" : missing > 0 ? `${missing} left to pick` : "Submit picks"}
    </button>
  );
}
