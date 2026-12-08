import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDownRight, ArrowUpRight, AlertTriangle, Sun, Moon, Check } from 'lucide-react';
import { db } from '../../db/schema';
import { formatCurrency } from '../../lib/formatters';

interface StyleguidePageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigateHome?: () => void;
}

const SURFACE_TOKENS = [
  { name: '--bg-paper', label: 'Paper Canvas' },
  { name: '--bg-surface', label: 'Surface Well' },
  { name: '--bg-elevated', label: 'Elevated Sheet' },
  { name: '--border-subtle', label: 'Hairline Rule' },
  { name: '--border-strong', label: 'Strong Divider' },
  { name: '--accent-primary', label: 'Editorial Vermilion' },
];

const INK_TOKENS = [
  { name: '--ink-primary', label: 'Primary Ink', sample: '₹48,290.00' },
  { name: '--ink-secondary', label: 'Secondary Ink', sample: 'Monthly Ledger · Dec 2026' },
  { name: '--ink-muted', label: 'Muted Ink', sample: 'Daily average · 18 entries' },
];

export function StyleguidePage({ theme, onToggleTheme, onNavigateHome }: StyleguidePageProps) {
  const [selectedChip, setSelectedChip] = useState(0);
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? [];
  const expenseCount = useLiveQuery(() => db.expenses.count(), []) ?? 0;

  return (
    <div className="min-h-screen bg-[var(--bg-paper)] text-[var(--ink-primary)] transition-colors">
      {/* Masthead */}
      <header className="border-b-2 border-[var(--ink-primary)] px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="font-mono-num text-[var(--text-xs)] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Design System · Tokens &amp; Specimens
            </p>
            <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              Editorial Ledger Style Guide
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {onNavigateHome && (
              <button
                type="button"
                onClick={onNavigateHome}
                className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-3 py-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
              >
                ← Back to App
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              <span>{theme === 'light' ? 'Dark Ink' : 'Light Paper'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-8">
        {/* 1. Asymmetric Hierarchy Specimen */}
        <section className="border-b border-[var(--border-subtle)] pb-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-mono-num text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              01 · Hierarchy &amp; Tabular Numerals
            </h2>
            <span className="font-mono-num text-xs text-[var(--ink-secondary)]">
              IndexedDB Seeded: {expenseCount} entries · {categories.length} categories
            </span>
          </div>

          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-7">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
                December 2026 · Total Outflow
              </p>
              <p
                className="font-display tabular-nums-lining mt-1 font-semibold leading-none text-[var(--ink-primary)]"
                style={{ fontSize: 'var(--text-hero)' }}
              >
                {formatCurrency(48290)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--status-up)]">
                  <ArrowUpRight className="h-4 w-4" />
                  +8.4% vs November
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-[var(--status-down)]">
                  <ArrowDownRight className="h-4 w-4" />
                  -12.1% dining
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--status-warn-soft)] px-2 py-0.5 text-xs font-medium text-[var(--status-warn)]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  84% of monthly budget
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 border-t border-[var(--border-subtle)] pt-4 md:col-span-5 md:border-l md:border-t-0 md:pl-8 md:pt-0">
              <div>
                <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">Daily Average</p>
                <p className="font-display tabular-nums-lining mt-1 text-2xl font-medium">
                  {formatCurrency(1558)}
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">Across 31 days</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wider text-[var(--ink-muted)]">Top Group</p>
                <p className="font-display mt-1 text-2xl font-medium">Rent &amp; Bills</p>
                <p className="font-mono-num mt-0.5 text-xs text-[var(--ink-secondary)]">
                  50.4% · {formatCurrency(24349)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Surface & Ink Tokens */}
        <section className="border-b border-[var(--border-subtle)] pb-10">
          <h2 className="font-mono-num mb-6 text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            02 · Surface, Rule &amp; Ink Tokens
          </h2>

          <div className="grid gap-8 lg:grid-cols-2">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SURFACE_TOKENS.map((t) => (
                <div
                  key={t.name}
                  className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                >
                  <div
                    className="mb-2.5 h-10 w-full border border-[var(--border-subtle)]"
                    style={{ backgroundColor: `var(${t.name})` }}
                  />
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">{t.label}</p>
                  <p className="font-mono-num text-[11px] text-[var(--ink-muted)]">{t.name}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5">
              {INK_TOKENS.map((t) => (
                <div
                  key={t.name}
                  className="flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-2.5 last:border-b-0 last:pb-0"
                >
                  <div>
                    <span className="text-xs font-semibold text-[var(--ink-primary)]">{t.label}</span>
                    <span className="font-mono-num ml-2 text-[11px] text-[var(--ink-muted)]">
                      {t.name}
                    </span>
                  </div>
                  <span
                    className="font-mono-num text-sm"
                    style={{ color: `var(${t.name})` }}
                  >
                    {t.sample}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Categorical Palette */}
        <section className="border-b border-[var(--border-subtle)] pb-10">
          <h2 className="font-mono-num mb-6 text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            03 · 10-Color Categorical Palette (Consistent Across Charts &amp; Ledger)
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center gap-3 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
              >
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: cat.color }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--ink-primary)]">{cat.name}</p>
                  <p className="font-mono-num text-[11px] uppercase text-[var(--ink-muted)]">
                    {cat.color}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Interactive Controls & Quick-Add Specimen */}
        <section className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="font-mono-num mb-5 text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              04 · Quick-Add &amp; Suggestion Chips
            </h2>
            <div className="border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4">
              <label
                htmlFor="sg-quick-add"
                className="font-mono-num block text-[11px] uppercase tracking-wider text-[var(--ink-muted)]"
              >
                Quick Entry · Press / to focus · Enter to save
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="sg-quick-add"
                  type="text"
                  defaultValue="zomato biryani 320"
                  className="w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="button"
                  className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
                >
                  Record
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {['Food', 'Groceries', 'Misc'].map((label, idx) => {
                  const active = selectedChip === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSelectedChip(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-paper)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <span className="font-mono-num opacity-70">{idx + 1}</span>
                      <span>{label}</span>
                      {active && <Check className="h-3 w-3" />}
                    </button>
                  );
                })}
                <span className="ml-auto text-xs text-[var(--ink-muted)]">
                  High confidence · Seed match
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                Primary Action
              </button>
              <button
                type="button"
                className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
              >
                Secondary Action
              </button>
              <button
                type="button"
                className="rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
              >
                Ghost Action
              </button>
            </div>
          </div>

          {/* 5. Ledger Table Alignment */}
          <div>
            <h2 className="font-mono-num mb-5 text-xs uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              05 · Ledger Column Alignment
            </h2>
            <div className="border-t border-[var(--ink-primary)]">
              {[
                { desc: 'Blue Tokai iced pour over', cat: 'Food', color: '#c24d2c', date: '04 Dec', amt: 260 },
                { desc: 'BESCOM electricity bill', cat: 'Rent & Bills', color: '#4a5568', date: '03 Dec', amt: 1640 },
                { desc: 'Namma Metro card topup', cat: 'Transport', color: '#2b5b84', date: '02 Dec', amt: 400 },
                { desc: 'IndiGo weekend flight booking', cat: 'Travel', color: '#a65e2e', date: '01 Dec', amt: 5890 },
              ].map((row) => (
                <div
                  key={row.desc}
                  className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-2.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="truncate font-medium">{row.desc}</span>
                    <span className="hidden text-xs text-[var(--ink-muted)] sm:inline">{row.cat}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="font-mono-num text-xs text-[var(--ink-muted)]">{row.date}</span>
                    <span className="font-mono-num w-24 text-right font-medium">
                      {formatCurrency(row.amt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
