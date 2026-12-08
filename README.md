# Folio Ledger — Personal Expense Tracker

A fast, private, local-first personal expense tracker with an editorial ledger aesthetic. All data is stored locally in your browser's IndexedDB via Dexie—no backend, no login, and no external API calls.

## Tech Stack

- **UI**: React 19, TypeScript, Vite, Tailwind CSS + custom CSS design tokens (`src/styles/tokens.css`)
- **Charts**: Apache ECharts (`echarts` + `echarts-for-react`)
- **Storage**: IndexedDB via Dexie (`dexie` + `dexie-react-hooks`)
- **State**: Zustand
- **Dates**: `date-fns`
- **Testing**: Vitest

## Setup, Run & Test

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run unit tests (categorizer + aggregations)
npm test

# Type-check & production build
npm run build
```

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
│   ├── settings/       # Currency, week-start, theme, JSON/CSV export & import, demo data toggle
│   └── styleguide/     # /styleguide design-token & specimen page
├── lib/
│   ├── categorizer/    # Standalone local suggestion engine + seed-keywords.json + tests
│   ├── aggregations/   # Pure date-range & chart aggregation functions + tests
│   └── formatters/     # Locale-aware currency & ledger date formatters
├── store/              # Zustand store for navigation, time range, filters, and toasts
└── styles/             # tokens.css (light newsprint + dark ink themes)
```

## How the Local Categorizer Learns

The `src/lib/categorizer` module runs 100% locally with zero UI or network dependencies. As you type a description (e.g., `"zomato biryani 320"`), it extracts the amount and scores active categories in three priority layers:

1. **Exact & Fuzzy History Match**: Checks your normalized past descriptions (lowercased, punctuation and numbers stripped) for an exact match, or falls back to token-Jaccard / Levenshtein similarity.
2. **Incremental Multinomial Naive Bayes**: Maintains Laplace-smoothed token frequencies per category in IndexedDB (`db.categorizerModel`). Every saved expense updates the model incrementally. When you **override** the top suggestion, your chosen category receives a **3× stronger learning weight** (and the rejected exact-history weight decays) so future suggestions adapt after just 1–2 corrections.
3. **Cold-Start Seed Dictionary (`seed-keywords.json`)**: An extensible JSON map of common merchants and terms (e.g. `swiggy`, `uber`, `bescom`, `bigbasket`) used when personal history is sparse.

When no layer has a strong signal, the UI displays a low-confidence cue (*"Low confidence — pick a category"*) instead of guessing.
