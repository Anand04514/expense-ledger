# Folio Ledger — Personal Expense Tracker

A fast, private, local-first personal expense tracker with an editorial ledger aesthetic. All data is stored locally in your browser's IndexedDB via Dexie—no backend, no login, and no external API calls.

## Tech Stack

- **UI**: React 19, TypeScript, Vite, Tailwind CSS + custom CSS design tokens (`src/styles/tokens.css`)
- **Charts**: Apache ECharts (`echarts` + `echarts-for-react`)
- **Storage**: IndexedDB via Dexie (`dexie` + `dexie-react-hooks`)
- **State**: Zustand
- **Dates**: `date-fns`
- **PWA**: `vite-plugin-pwa` + Workbox (offline precache, installable app)
- **Fonts**: self-hosted WOFF2 in `public/fonts` (no Google Fonts request at runtime)
- **Testing**: Vitest

## Setup, Run & Test

Requires Node 24 (the version CI uses).

```bash
# Install dependencies from the lockfile
npm ci

# Start the development server (hot reload)
npm run dev

# Run the tests (61 across categorizer, aggregations and CSV import)
npm test

# Type-check & production build
npm run build

# Serve the production build locally, with service worker + install support
npm run preview

# Lint (oxlint)
npm run lint
```

`npm run preview` serves at `http://localhost:4173`. Localhost counts as a secure context, so the offline service worker and browser install work there exactly as they do in production.

## Project Structure

```text
src/
├── components/         # AppShell, TimeRangeBar, EditorialChart, ExpenseModal, ToastContainer
├── db/                 # Dexie schema (schema.ts) & 12-month demo seed generator (seed.ts)
├── features/
│   ├── quick-add/      # Always-visible quick-add bar with debounced inline suggestions
│   ├── dashboard/      # Period selector, KPI strip, main chart, category donut, recent rows
│   ├── expenses/       # Day-grouped register, search/filters, bulk select & re-categorize
│   ├── insights/       # Cumulative pace, heatmap, ranked bars, treemap, period comparison, weekday pattern
│   ├── categories/     # Category & subcategory CRUD, ordering, archive, monthly budgets
│   ├── settings/       # Currency, theme, JSON/CSV export & import, backups, install card, demo data
│   └── styleguide/     # /styleguide design-token & specimen page
├── lib/
│   ├── aggregations/   # Pure date-range & chart aggregation functions + tests
│   ├── backup/         # Snapshot payload, folder backups, backup health & reminder logic
│   ├── categorizer/    # Standalone local suggestion engine + seed-keywords.json + tests
│   ├── formatters/     # Locale-aware currency & ledger date formatters
│   ├── import/         # CSV parsing + dedupe-safe import planner (+ tests)
│   ├── pwa/            # Install-prompt capture and per-platform install guidance
│   └── storage/        # Persistent-storage request and quota/usage helpers
├── store/              # Zustand store for navigation, time range, filters, and toasts
└── styles/             # tokens.css (light newsprint + dark ink themes)
```

Deployment config lives in `deploy/` and CI in `.github/workflows/ci.yml` — neither is app source.

## Data & Privacy

There is no backend, no account and no telemetry — nothing leaves the device.

All data lives in the browser's IndexedDB (Dexie), keyed by the **origin** the app was loaded from. That has two consequences worth knowing up front:

- `http://localhost:4173`, the preview URL and the production URL are three independent ledgers, not three views of one.
- Your phone and your laptop are independent too. There is no sync; move entries with Settings → **Export JSON** / **Import JSON**.

The app requests persistent storage (`navigator.storage.persist()`) at startup so the browser is less likely to evict the database, but Chrome commonly answers `denied` on a fresh profile until the site is installed or used repeatedly. Treat the browser profile as the only copy and keep backups (below).

**Import/export.** JSON export captures expenses, categories, budgets and settings (the folder handle is deliberately stripped). CSV import is dedupe-safe: rows are keyed on date + amount + normalized description + category, so re-importing the same bank export adds nothing while genuine same-day duplicates still import.

## Backups & Storage

### Automatic folder backups (`src/lib/backup`)

Chrome/Edge **desktop only** — this uses the File System Access API, which Safari, Firefox and iOS do not implement. On those browsers Settings offers Export JSON instead and nudges you when no backup or export has happened in 14 days.

- Choose a folder in Settings → **Storage & Automatic Backups**; the handle is remembered in IndexedDB.
- A snapshot is written at startup, and again when the tab regains focus, throttled to one every **6 hours**.
- Snapshots are named `folio-ledger-backup-<timestamp>.json` and rotated to the newest **14**.
- Automatic runs never prompt for permission; a manual "Back up now" may re-request it.
- Nothing is written while there are no personal entries (demo rows don't count).

### Lapsed permissions are surfaced, not swallowed

Chrome resets File System Access grants to `prompt` when the browser restarts, so an automatic backup can silently stop working. `getBackupHealth()` in `src/lib/backup/autoBackup.ts` is the single source of truth, and both Settings and the startup reminder read it:

| Health state | Meaning |
| --- | --- |
| `needs-permission` | Folder grant lapsed — Settings shows a warning with a **Restore access** button |
| `stale` | Last snapshot ≥ 7 days old, or none since personal entries were added |
| `not-configured` / `disabled` | No folder chosen, or automatic backups switched off |
| `unsupported` | Browser can't write to a folder; a reminder appears after 14 days with no backup or export |
| `ok` | Nothing to fix |

When something needs attention, startup shows a toast with a **Fix it** action that jumps to Settings, and the same state is visible there whenever you open it.

## Install & Offline

Folio Ledger is an installable PWA. Everything it needs — JS, CSS, self-hosted fonts, icons — is precached on the first load, so it runs fully offline afterwards.

- **Android / Chrome**: ⋮ menu → **Install app** (or Settings → *Install on This Device* once the browser has offered the prompt).
- **iPhone / iPad**: Safari → **Share** → **Add to Home Screen**. iOS has no install button at all, and non-Safari iOS browsers cannot install.
- **Desktop**: the install icon in the Chrome/Edge address bar.
- **Local**: run `npm run build && npm run preview`, then install from `http://localhost:4173`.

Installability requires the 192px and 512px PNG icons listed in the manifest — Chrome will not offer an install for an SVG-only manifest, even though desktop Chrome is more forgiving about it. After a new deployment the service worker serves the previous bundle for exactly one page load; reload once to pick up new code.

## How the Local Categorizer Learns

The `src/lib/categorizer` module runs 100% locally with zero UI or network dependencies. As you type a description (e.g., `"zomato biryani 320"`), it extracts the amount and scores active categories in three priority layers:

1. **Exact & Fuzzy History Match**: Checks your normalized past descriptions (lowercased, punctuation and numbers stripped) for an exact match, or falls back to token-Jaccard / Levenshtein similarity.
2. **Incremental Multinomial Naive Bayes**: Maintains Laplace-smoothed token frequencies per category in IndexedDB (`db.categorizerModel`). Every saved expense updates the model incrementally. When you **override** the top suggestion, your chosen category receives a **3× stronger learning weight** (and the rejected exact-history weight decays) so future suggestions adapt after just 1–2 corrections.
3. **Cold-Start Seed Dictionary (`seed-keywords.json`)**: An extensible JSON map of common merchants and terms (e.g. `swiggy`, `uber`, `bescom`, `bigbasket`) used when personal history is sparse.

When no layer has a strong signal, the UI displays a low-confidence cue (*"Low confidence — pick a category"*) instead of guessing.

## Testing & CI

- `npm test` — 61 Vitest tests across 3 files: `lib/categorizer`, `lib/aggregations` and `lib/import/csv` (dedupe, quoting, legacy random-id rows).
- `npm run lint` — oxlint. Errors are zero, but the repo carries ~63 pre-existing warnings, which is why lint is **not** gated in CI.
- `.github/workflows/ci.yml` — runs on every push to `main` and every pull request: Node 24, `npm ci`, `npm test`, `npm run build`. A failure marks the commit with a red X, and superseded runs on the same branch are cancelled.

CI verifies the code only. It does not deploy — a green check means the commit builds and passes tests, nothing more.

## Deployment

Publishing to Freebuff Sites happens from `deploy/`, after a local build:

```bash
npm run build   # writes dist/
```

- `deploy/worker.js` — the worker that serves the built single-page app.
- `deploy/manifest.json` — deploy manifest; `assetsDirectory` points at `../dist`, `spa: true` so client routes resolve to `index.html`.
- `deploy/site-id.txt` — the Sites project id and the two environment URLs.

Preview and production are separate environments with separate URLs **and separate IndexedDB ledgers**. Deploy preview first, then production; never treat a deploy as published until the environment reports `published: true`.
