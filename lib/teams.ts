import teams from "@/teams.json";

export const TEAMS: string[] = teams;

export const norm = (s: string | null | undefined) =>
  (s ?? "").trim().toUpperCase();
