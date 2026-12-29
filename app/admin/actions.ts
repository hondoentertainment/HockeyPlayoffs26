"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  getAllPicks,
  getAllPlayers,
  getAllSeries,
  getConfig,
  hasDatabase,
  sql
} from "@/lib/db";
import { isAdmin, loginAdmin, logoutAdmin } from "@/lib/auth";
import { resultProblem, withoutStaleResults } from "@/lib/results";
import { saveSeries } from "@/lib/save-series";
import { seasonRecord } from "@/lib/season";
import { SERIES } from "@/lib/series";
import { syncFromNhl } from "@/lib/sync";
import { TEAMS } from "@/lib/teams";

async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
  if (!hasDatabase()) fail("This site has no database, so nothing can be saved.");
}

/** Back to the admin page with a message. Both end the action. */
function fail(message: string): never {
  redirect(`/admin?error=${encodeURIComponent(message)}`);
}

function done(message: string): never {
  revalidatePath("/", "layout");
  redirect(`/admin?ok=${encodeURIComponent(message)}`);
}

export async function loginAction(formData: FormData) {
  if (!process.env.ADMIN_PASSWORD || (process.env.ADMIN_COOKIE_SECRET ?? "").length < 16) {
    redirect("/admin/login?error=setup");
  }
  const ok = await loginAdmin(String(formData.get("password") ?? ""));
  redirect(ok ? "/admin" : "/admin/login?error=1");
}

export async function logoutAction() {
  await logoutAdmin();
  redirect("/admin/login");
}

export async function setRound1Matchups(formData: FormData) {
  await requireAdmin();
  const teamOf = (field: string) => String(formData.get(field) ?? "").trim() || null;
  const rows = (await getAllSeries()).map((r) =>
    r.team1_source
      ? r
      : { ...r, team1: teamOf(`team1_${r.id}`), team2: teamOf(`team2_${r.id}`) }
  );
  const teams = rows.flatMap((r) => [r.team1, r.team2]).filter((t): t is string => !!t);
  const unknown = teams.find((t) => !TEAMS.includes(t));
  if (unknown) fail(`Unknown team: ${unknown}`);
  const repeated = teams.find((t, i) => teams.indexOf(t) !== i);
  if (repeated) fail(`${repeated} is in two matchups.`);
  await saveSeries(withoutStaleResults(rows));
  done("Matchups saved.");
}

async function setResult(id: string, winner: string | null, games: number | null) {
  const rows = await getAllSeries();
  const problem = winner ? resultProblem(rows, id, winner, games) : null;
  if (problem) fail(problem);
  const changed = await saveSeries(
    withoutStaleResults(rows.map((r) => (r.id === id ? { ...r, winner, games } : r)))
  );
  done(
    changed > 1
      ? `${id} saved. Later results that no longer fit were cleared.`
      : `${id} saved.`
  );
}

export async function setSeriesResult(formData: FormData) {
  await requireAdmin();
  const winner = String(formData.get("winner") ?? "").trim() || null;
  const games = Number(formData.get("games")) || null;
  await setResult(String(formData.get("series_id") ?? ""), winner, winner ? games : null);
}

export async function clearSeriesResult(formData: FormData) {
  await requireAdmin();
  await setResult(String(formData.get("series_id") ?? ""), null, null);
}

export async function updateConfig(formData: FormData) {
  await requireAdmin();
  const keys = ["R1_PTS", "R2_PTS", "CF_PTS", "SCF_PTS", "GAMES_BONUS"];
  const values = keys.map((k) => [k, Number(formData.get(k) || NaN)] as const);
  const bad = values.find(([, v]) => !Number.isInteger(v) || v < 0 || v > 1000);
  if (bad) fail(`${bad[0]} must be a whole number from 0 to 1000.`);
  for (const [k, v] of values) {
    await sql()`UPDATE config SET value = ${v} WHERE key = ${k}`;
  }
  done("Scoring saved.");
}

export async function togglePicksLocked(formData: FormData) {
  await requireAdmin();
  const locked = formData.get("locked") === "1" ? 1 : 0;
  await sql()`UPDATE config SET value = ${locked} WHERE key = 'PICKS_LOCKED'`;
  done(locked ? "Picks are locked." : "Picks are open.");
}

export async function syncNhl() {
  await requireAdmin();
  let changed: number;
  try {
    changed = await syncFromNhl();
  } catch (err) {
    fail(`Couldn't update from the NHL. ${(err as Error).message}`);
  }
  done(changed === 0 ? "Already up to date." : `${changed} series updated from the NHL.`);
}

export async function startNextSeason(formData: FormData) {
  await requireAdmin();
  const [config, series, players, picks] = await Promise.all([
    getConfig(),
    getAllSeries(),
    getAllPlayers(),
    getAllPicks()
  ]);
  const next = config.SEASON + 1;
  if (String(formData.get("confirm") ?? "").trim() !== String(next)) {
    fail(`Type ${next} to start the new season.`);
  }
  const record = seasonRecord(config.SEASON, series, players, picks, config);
  if (!record) fail("The Stanley Cup Final has no winner yet.");

  // One statement, so either all of it happens or none of it does.
  await sql()`
    WITH
      kept AS (INSERT INTO past_seasons (season, record)
        VALUES (${config.SEASON}, ${JSON.stringify(record)}::jsonb)),
      emptied AS (DELETE FROM players),
      cleared AS (UPDATE series SET team1 = NULL, team2 = NULL, winner = NULL, games = NULL)
    UPDATE config SET value = CASE key WHEN 'SEASON' THEN ${next}::int ELSE 0 END
    WHERE key IN ('SEASON', 'PICKS_LOCKED')`;
  done(`The ${next} season is ready. Matchups fill in once the NHL sets them.`);
}
