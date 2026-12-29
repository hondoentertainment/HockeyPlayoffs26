"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAllSeries, getConfig, hasDatabase, sql } from "@/lib/db";
import { codeMatches, hashCode, MIN_CODE_LENGTH } from "@/lib/edit-code";
import { entryProblem, type EntryPicks } from "@/lib/entry";
import { resolveSeries } from "@/lib/scoring";
import { SERIES } from "@/lib/series";

/** Saves an entry, or returns the reason it can't be saved. */
export async function submitPicks(
  _previous: string | null,
  formData: FormData
): Promise<string | null> {
  if (!hasDatabase()) return "This site has no database, so it can't take entries.";
  const config = await getConfig();
  if (config.PICKS_LOCKED) return "Picks are locked.";

  const typedName = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  const code = String(formData.get("code") ?? "").trim();
  if (!typedName || typedName.length > 64) return "Enter a name of up to 64 characters.";
  if (code.length < MIN_CODE_LENGTH || code.length > 64) {
    return `Choose an edit code of at least ${MIN_CODE_LENGTH} characters.`;
  }

  const picks: EntryPicks = {};
  for (const { id } of SERIES) {
    const winner = String(formData.get(`winner_${id}`) ?? "").trim();
    const games = String(formData.get(`games_${id}`) ?? "").trim();
    if (winner) picks[id] = { winner, games: games ? Number(games) : null };
  }
  const problem = entryProblem(picks, resolveSeries(await getAllSeries(), config));
  if (problem) return problem;

  const q = sql();
  const existing = (await q`SELECT id, name, edit_code FROM players
    WHERE lower(name) = lower(${typedName}) LIMIT 1`) as {
    id: number;
    name: string;
    edit_code: string | null;
  }[];
  let player = existing[0];
  if (player?.edit_code && !codeMatches(code, player.edit_code)) {
    return `${player.name} already has an entry, and that isn't its edit code.`;
  }
  if (!player) {
    const rows = await q`INSERT INTO players (name, edit_code)
      VALUES (${typedName}, ${hashCode(code)})
      ON CONFLICT (name) DO NOTHING RETURNING id, name, edit_code`;
    if (rows.length === 0) return "Someone just used that name. Try another.";
    player = rows[0] as typeof player;
  } else if (!player.edit_code) {
    await q`UPDATE players SET edit_code = ${hashCode(code)} WHERE id = ${player.id}`;
  }

  for (const [id, pick] of Object.entries(picks)) {
    await q`
      INSERT INTO picks (player_id, series_id, winner, games)
      VALUES (${player.id}, ${id}, ${pick.winner}, ${pick.games})
      ON CONFLICT (player_id, series_id)
      DO UPDATE SET winner = EXCLUDED.winner, games = EXCLUDED.games`;
  }

  revalidatePath("/");
  redirect(`/picks/${encodeURIComponent(player.name)}`);
}
