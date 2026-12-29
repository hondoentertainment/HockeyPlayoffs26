import type { Metadata } from "next";
import Link from "next/link";
import { PlayoffBanner } from "@/components/playoff-banner";
import "./globals.css";

export const metadata: Metadata = {
  title: "NHL Playoff Bracket Pool",
  description: "Pick the NHL playoff bracket and see everyone's score as the results come in."
};

export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="bg-playoff text-white">
          <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
            <Link href="/" className="font-bold text-base">
              NHL Bracket Pool
            </Link>
            <Link href="/" className="hover:underline">
              Leaderboard
            </Link>
            <Link href="/bracket" className="hover:underline">
              Bracket
            </Link>
            <Link href="/picks" className="hover:underline">
              Submit Picks
            </Link>
            <Link href="/history" className="hover:underline">
              Past Seasons
            </Link>
            <Link href="/admin" className="ml-auto opacity-70 hover:underline">
              Admin
            </Link>
          </nav>
        </header>
        <PlayoffBanner />
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
