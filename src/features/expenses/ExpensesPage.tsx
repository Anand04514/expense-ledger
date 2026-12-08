import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, X } from 'lucide-react';
import { db } from '../../db/schema';
import { formatCurrency, formatLedgerDate } from '../../lib/formatters';
import { useAppStore } from '../../store/useAppStore';
import { QuickAddBar } from '../quick-add/QuickAddBar';
import { ExpenseRow } from './ExpenseRow';

export function ExpensesPage() {
  const addToast = useAppStore((s) => s.addToast);
  const expenses = useLiveQuery(() => db.expenses.orderBy('date').reverse().toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? [];
  const subcategories = useLiveQuery(() => db.subcategories.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('user'), []);

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [minAmt, setMinAmt] = useState('');
  const [maxAmt, setMaxAmt] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCatId, setBulkCatId] = useState('cat-food');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const subMap = useMemo(() => new Map(subcategories.map((s) => [s.id, s])), [subcategories]);
  const activeCategories = useMemo(() => categories.filter((c) => !c.archived), [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const min = minAmt ? Number.parseFloat(minAmt) : null;
    const max = maxAmt ? Number.parseFloat(maxAmt) : null;

    return expenses.filter((e) => {
      if (q) {
        const hay = `${e.description} ${e.note ?? ''} ${e.paymentMethod ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (catFilter && e.categoryId !== catFilter) return false;
      if (min !== null && Number.isFinite(min) && e.amount < min) return false;
      if (max !== null && Number.isFinite(max) && e.amount > max) return false;
      if (startDate && e.date < startDate) return false;
      if (endDate && e.date > endDate) return false;
      return true;
    });
  }, [expenses, query, catFilter, minAmt, maxAmt, startDate, endDate]);

  const hasFilters = Boolean(query || catFilter || minAmt || maxAmt || startDate || endDate);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const exp of filtered) {
      const list = map.get(exp.date) ?? [];
      list.push(exp);
      map.set(exp.date, list);
    }
    return Array.from(map.entries()).map(([date, items]) => ({
      date,
      items: items.sort((a, b) => b.createdAt - a.createdAt),
      total: items.reduce((s, i) => s + i.amount, 0),
    }));
  }, [filtered]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleIds = useMemo(
    () => grouped.slice(0, 60).flatMap((g) => g.items.map((i) => i.id)),
    [grouped]
  );

  const toggleSelectAllVisible = () => {
    if (visibleIds.every((id) => selectedIds.has(id)) && visibleIds.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  };

  const handleBulkRecategorize = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    await db.transaction('rw', db.expenses, async () => {
      for (const id of ids) {
        await db.expenses.update(id, { categoryId: bulkCatId, subcategoryId: undefined, updatedAt: Date.now() });
      }
    });
    const targetName = catMap.get(bulkCatId)?.name ?? 'category';
    setSelectedIds(new Set());
    addToast({ message: `Re-categorized ${ids.length} entries to ${targetName}` });
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const snapshots = await db.expenses.bulkGet(ids);
    const valid = snapshots.filter((x): x is NonNullable<typeof x> => Boolean(x));
    await db.expenses.bulkDelete(ids);
    setSelectedIds(new Set());
    addToast({
      message: `Deleted ${valid.length} entries`,
      actionLabel: 'Undo',
      onAction: async () => {
        await db.expenses.bulkPut(valid);
      },
    });
  };

  const clearFilters = () => {
    setQuery('');
    setCatFilter('');
    setMinAmt('');
    setMaxAmt('');
    setStartDate('');
    setEndDate('');
  };

  return (
    <div className="space-y-6">
      <header className="border-b-2 border-[var(--ink-primary)] pb-4">
        <p className="font-mono-num text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          Full Transaction Register
        </p>
        <div className="mt-1 flex items-baseline justify-between gap-4">
          <h2 className="font-display text-3xl font-semibold tracking-tight">Expenses</h2>
          <span className="font-mono-num text-xs text-[var(--ink-secondary)]">
            {filtered.length} of {expenses.length} entries
          </span>
        </div>
      </header>

      <QuickAddBar />

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filter expenses"
        className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
      >
        <div className="grid gap-2.5 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search description, note, payment…"
              aria-label="Search expenses"
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] py-1.5 pl-8 pr-3 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Filter by category"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1.5 text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.archived ? '(Archived)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1.5 sm:col-span-4">
            <input
              type="number"
              min="0"
              value={minAmt}
              onChange={(e) => setMinAmt(e.target.value)}
              placeholder="Min ₹"
              aria-label="Minimum amount"
              className="font-mono-num w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1.5 text-xs"
            />
            <span className="text-xs text-[var(--ink-muted)]">–</span>
            <input
              type="number"
              min="0"
              value={maxAmt}
              onChange={(e) => setMaxAmt(e.target.value)}
              placeholder="Max ₹"
              aria-label="Maximum amount"
              className="font-mono-num w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[var(--ink-muted)]">From</label>
            <input
              type="date"
              aria-label="Filter from date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="font-mono-num rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1"
            />
            <label className="text-[var(--ink-muted)]">To</label>
            <input
              type="date"
              aria-label="Filter to date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="font-mono-num rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2 py-1"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline"
              >
                <X className="h-3 w-3" />
                Clear filters
              </button>
            )}
          </div>

          {visibleIds.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
            >
              {visibleIds.every((id) => selectedIds.has(id)) ? 'Deselect all' : 'Select visible'}
            </button>
          )}
        </div>
      </section>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--ink-primary)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm">
          <span className="font-mono-num font-semibold">{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk target category"
              value={bulkCatId}
              onChange={(e) => setBulkCatId(e.target.value)}
              className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 text-xs"
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleBulkRecategorize}
              className="rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-3 py-1 text-xs font-medium text-[var(--bg-paper)]"
            >
              Re-categorize
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="rounded-[var(--radius-sm)] border border-[var(--status-up)] px-3 py-1 text-xs font-medium text-[var(--status-up)] hover:bg-[var(--status-up-soft)]"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {grouped.length === 0 ? (
        <div className="border border-dashed border-[var(--border-strong)] p-8 text-center">
          <p className="font-display text-lg font-medium">No matching entries</p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {hasFilters
              ? 'Try clearing or widening your search filters.'
              : 'Type an expense above (e.g. "swiggy dinner 450") and press Enter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.slice(0, 60).map((group) => (
            <section key={group.date}>
              <div className="flex items-baseline justify-between border-b border-[var(--ink-primary)] pb-1.5">
                <h3 className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
                  {formatLedgerDate(group.date)}
                </h3>
                <span className="font-mono-num text-xs font-medium text-[var(--ink-primary)]">
                  {formatCurrency(group.total, {
                    currency: settings?.currency,
                    locale: settings?.locale,
                  })}
                </span>
              </div>
              <div>
                {group.items.map((exp) => (
                  <ExpenseRow
                    key={exp.id}
                    expense={exp}
                    category={catMap.get(exp.categoryId)}
                    subcategory={exp.subcategoryId ? subMap.get(exp.subcategoryId) : undefined}
                    settings={settings}
                    selectable
                    selected={selectedIds.has(exp.id)}
                    onToggleSelect={toggleSelect}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
