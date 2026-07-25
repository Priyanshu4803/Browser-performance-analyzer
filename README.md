# Browser Performance Analyzer

Runs a real Lighthouse audit against any URL, tracks Core Web Vitals over time, and uses Gemini to turn the raw audit into a prioritized, plain-English diagnosis with concrete fixes.

## Why this project

Most "performance analyzer" projects are thin wrappers that dump a Lighthouse JSON report. This one differs in two ways that are worth calling out in an interview:

1. **Trend tracking.** Every run is stored (SQLite), so the tool can compare a URL's current run against its previous one and detect regressions (e.g. "LCP got 40% worse since the last run").
2. **AI reasoning over structured data, not just chat.** The AI layer doesn't summarize text — it's given the specific failed audits, savings estimates, and (if available) a regression delta, and asked to rank issues by impact and suggest fixes referencing the *actual* flagged resources. That's a meaningfully harder prompt-engineering problem than a generic chatbot.

## Architecture

```
server/
  index.js            Express API: /api/analyze, /api/history, /api/reports/:id
  lighthouseRunner.js  Launches headless Chromium (puppeteer's bundled binary + chrome-launcher)
                       and runs a Lighthouse performance audit via Chrome DevTools Protocol
  db.js                SQLite storage (better-sqlite3) — one row per run
  aiDiagnosis.js        Extracts the useful signal from the Lighthouse report and calls
                       gemini for a prioritized diagnosis
public/
  index.html, app.js, style.css   Single-page dashboard: URL input, metric cards,
                                  AI diagnosis panel, trend chart (Chart.js)
```

Flow: user submits a URL → server launches headless Chrome → Lighthouse audits the page (LCP, CLS, TBT, FCP, Speed Index, plus a list of "opportunities") → result is saved to SQLite → the raw audit data is compared against the previous run for the same URL (regression check) → gemini is given the metrics + opportunities + regression note and returns a diagnosis → everything is returned to the dashboard, which also redraws the trend chart if there's history.

## Setup

Requires Node.js 18+.

```bash
cd browser-performance-analyzer
npm install
cp .env.example .env
# edit .env and set ANTHROPIC_API_KEY (get one at https://console.anthropic.com)
npm start
```

Open http://localhost:3000, enter a URL, click Analyze. First install will download a bundled Chromium via puppeteer (~200MB) — this is normal and only happens once.

If you don't set `ANTHROPIC_API_KEY`, the app still works — you'll get real Lighthouse metrics, just without the AI diagnosis (it'll show a message telling you to add the key).

## API

- `POST /api/analyze` — body `{ "url": "https://example.com" }`. Runs the audit, stores it, returns metrics + AI diagnosis + regression note.
- `GET /api/history?url=...` — past runs for a URL (used for the trend chart).
- `GET /api/reports/:id` — full raw Lighthouse JSON for one run.

## Ideas to extend (good "if I had more time" talking points)

- Scheduled monitoring: a cron job that re-scans tracked URLs daily and posts a Slack alert on regression.
- Auto-generate a PR diff for trivial fixes (e.g. adding `loading="lazy"` to flagged images) using the same audit data already extracted in `aiDiagnosis.js`.
- Multi-page crawls: analyze every page in a sitemap instead of one URL at a time.
- Compare mobile vs. desktop throttling profiles side by side.
