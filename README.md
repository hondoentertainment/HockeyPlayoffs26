# NHL Playoff Bracket Pool

Two ways to run a playoff bracket pool, from the same series and scoring:

1. **Web app.** People enter picks on the site, results come from the NHL or the admin page, and
   the leaderboard updates as series end.
2. **Excel workbook.** Type in everyone's paper brackets and it scores them. No server needed.

## Scoring

| Round             | Points |
| ----------------- | -----: |
| Round 1           |      1 |
| Round 2           |      2 |
| Conference Final  |      4 |
| Stanley Cup Final |      8 |

The right number of games is worth 1 more, only when the winner is right too. The admin page and the
Config sheet can change all of these.

## Web app

Next.js 14, Postgres, Tailwind.

| Page | What it does |
| --- | --- |
| `/` | Leaderboard: points, chance of finishing first, points still possible |
| `/bracket` | The official bracket |
| `/picks` | Enter a bracket. A name and an edit code let someone change their picks until the lock |
| `/picks/[name]` | One person's picks and points, hidden from others until picks lock |
| `/history` | Final standings of earlier seasons |
| `/admin` | Matchups, results, picks lock, scoring, CSV export, next season |

### Each spring

1. On `/admin`, **Start the next season**. The old standings move to Past Seasons and the site is
   emptied.
2. When the NHL has set the first round in April, choose **Update from the NHL**, or let the daily
   update do it. Picks open by themselves once the matchups are in.
3. **Lock picks** before the first game. This is the only thing that stops late entries.
4. Results fill in once a day, or whenever you choose **Update from the NHL**. You can also enter
   them by hand. The NHL update only fills in what is empty, so your own entries win.

### Run it locally

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

With no database the site shows the finished 2026 pool, read-only. To take entries, copy
`.env.example` to `.env.local` and fill it in. Any Postgres works, including one on your machine. The
tables are created on the first request.

`npm run lint`, `npm test` and `npm run build` are the checks.

### Deploy to Vercel

1. Import the repository.
2. **Storage → Create → Postgres** (Neon). Vercel sets `DATABASE_URL`.
3. Add these environment variables, then deploy:
   - `ADMIN_PASSWORD`: what you type at `/admin/login`
   - `ADMIN_COOKIE_SECRET`: any random string of 32 or more characters
   - `CRON_SECRET`: any long random string. Optional, turns on the daily NHL update

## Excel workbook

```bash
pip install -r requirements.txt
python3 build_bracket.py          # the season in playoff_results.json
python3 build_bracket.py 2027     # an empty workbook for another season
```

Open the file in Excel, Google Sheets or LibreOffice. Yellow cells are for typing and green cells fill
themselves in.

- **Bracket**: teams, winners and game counts. Later rounds fill in from earlier winners.
- **Picks**: one block of columns per player, with room for 20.
- **Scores** and **Leaderboard**: automatic. Ties go to the closest guess of total goals in the Final.
- **Config**: points and the picks lock, which only colors the cells. To enforce it, protect the sheet.

For more than 20 players, raise `NUM_PLAYERS` in `build_bracket.py` and run it again. That makes an
empty workbook, so do it before typing anything in.

`pytest` checks the workbook.
