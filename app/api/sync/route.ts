import { NextResponse } from "next/server";
import { hasDatabase } from "@/lib/db";
import { syncFromNhl } from "@/lib/sync";

export const dynamic = "force-dynamic";

/** Called daily during the playoffs by the cron in vercel.json, which sends CRON_SECRET. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasDatabase()) {
    return NextResponse.json({ error: "No database" }, { status: 503 });
  }
  try {
    return NextResponse.json({ updated: await syncFromNhl() });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
