import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, CornerDownLeft, AlertCircle } from 'lucide-react';
import { db, type Expense } from '../../db/schema';
import {
  parseQuickInput,
  suggestCategories,
  type CategorizerState,
  type SuggestionResult,
} from '../../lib/categorizer';
import { loadOrBootstrapModel, recordExpenseLearning } from '../../lib/categorizer/persistence';
import { formatCurrency, toISODate } from '../../lib/formatters';
import { useAppStore } from '../../store/useAppStore';

export function QuickAddBar() {
  const inputRef = useRef<HTMLInputElement>(null);
  const chipStripRef = useRef<HTMLDivElement>(null);
  const quickAddFocusCount = useAppStore((s) => s.quickAddFocusCount);
  const addToast = useAppStore((s) => s.addToast);

  const categories =
    useLiveQuery(() => db.categories.orderBy('order').filter((c) => !c.archived).toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('user'), []);

  const [modelState, setModelState] = useState<CategorizerState | null>(null);
  const [rawInput, setRawInput] = useState('');
  const [debouncedDesc, setDebouncedDesc] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('cat-food');
  const [manualOverride, setManualOverride] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadOrBootstrapModel().then(setModelState);
  }, []);

  useEffect(() => {
    if (quickAddFocusCount > 0) {
      inputRef.current?.focus();
    }
  }, [quickAddFocusCount]);

  const parsed = parseQuickInput(rawInput);

  // Debounce description ~150ms for live categorization
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedDesc(parsed.description);
    }, 150);
    return () => clearTimeout(timer);
  }, [parsed.description]);

  const suggestionResult: SuggestionResult | null =
    modelState && categories.length > 0
      ? suggestCategories(debouncedDesc, modelState, categories)
      : null;

  const topSuggestedId = suggestionResult?.suggestions[0]?.categoryId;

  // Auto-select top suggestion unless user explicitly picked another category for this entry
  useEffect(() => {
    if (!manualOverride && topSuggestedId) {
      setSelectedCategoryId(topSuggestedId);
    }
  }, [topSuggestedId, manualOverride]);

  const selectSuggestion = (catId: string, isOverride = true) => {
    setSelectedCategoryId(catId);
    setManualOverride(isOverride);
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && !e.shiftKey && suggestionResult && suggestionResult.suggestions.length > 0) {
      // Accept top suggestion and move focus to chip strip so 1/2/3 can override immediately
      e.preventDefault();
      if (topSuggestedId && !manualOverride) {
        setSelectedCategoryId(topSuggestedId);
      }
      const firstChip = chipStripRef.current?.querySelector('button');
      firstChip?.focus();
    }
    if (e.altKey && ['1', '2', '3'].includes(e.key) && suggestionResult) {
      const idx = Number(e.key) - 1;
      const target = suggestionResult.suggestions[idx];
      if (target) {
        e.preventDefault();
        selectSuggestion(target.categoryId, idx !== 0);
      }
    }
  };

  const handleChipKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (['1', '2', '3'].includes(e.key) && suggestionResult) {
      const idx = Number(e.key) - 1;
      const target = suggestionResult.suggestions[idx];
      if (target) {
        e.preventDefault();
        selectSuggestion(target.categoryId, idx !== 0);
        inputRef.current?.focus();
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsed.amount || parsed.amount <= 0) {
      setError('Include an amount, e.g. "swiggy dinner 450"');
      return;
    }
    if (!parsed.description) {
      setError('Include a short description.');
      return;
    }

    const now = Date.now();
    const expense: Expense = {
      id: `exp-${now}-${Math.random().toString(36).slice(2, 7)}`,
      amount: Math.round(parsed.amount * 100) / 100,
      description: parsed.description,
      categoryId: selectedCategoryId,
      date: toISODate(new Date()),
      createdAt: now,
      updatedAt: now,
    };

    await db.expenses.put(expense);
    const updatedModel = await recordExpenseLearning({
      description: expense.description,
      categoryId: expense.categoryId,
      suggestedTopCategoryId: topSuggestedId,
    });
    setModelState(updatedModel);

    setRawInput('');
    setDebouncedDesc('');
    setManualOverride(false);
    setError('');

    const catName = categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Expense';
    addToast({
      message: `Added ${formatCurrency(expense.amount, {
        currency: settings?.currency,
        locale: settings?.locale,
      })} · ${expense.description} (${catName})`,
    });
  };

  const showSuggestions = rawInput.trim().length > 0 && suggestionResult;

  return (
    <section
      aria-label="Quick add expense"
      className="border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 sm:p-4"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={rawInput}
            onChange={(e) => {
              setRawInput(e.target.value);
              if (e.target.value.trim() === '') setManualOverride(false);
              if (error) setError('');
            }}
            onKeyDown={handleInputKeyDown}
            placeholder='Quick add: "zomato biryani 320" — press / to focus, Tab for chips'
            aria-label="Quick add expense description and amount"
            className="w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Category"
            value={selectedCategoryId}
            onChange={(e) => selectSuggestion(e.target.value, true)}
            className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-2 text-sm text-[var(--ink-primary)]"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
          >
            <span>Add</span>
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {/* Inline Categorizer Suggestion Chips */}
      {showSuggestions && (
        <div
          ref={chipStripRef}
          onKeyDown={handleChipKeyDown}
          className="mt-2.5 flex flex-wrap items-center gap-2"
        >
          {suggestionResult.suggestions.map((sug, idx) => {
            const isSelected = selectedCategoryId === sug.categoryId;
            return (
              <button
                key={sug.categoryId}
                type="button"
                onClick={() => selectSuggestion(sug.categoryId, idx !== 0 || manualOverride)}
                className={`animate-chip-in inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-paper)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span className="font-mono-num text-[10px] opacity-65">{idx + 1}</span>
                <span
                  className="h-2 w-2 rounded-[1px]"
                  style={{ backgroundColor: sug.color }}
                  aria-hidden="true"
                />
                <span>{sug.categoryName}</span>
                {isSelected && <Check className="h-3 w-3" />}
              </button>
            );
          })}

          <span
            className={`ml-auto inline-flex items-center gap-1 text-xs ${
              suggestionResult.confidence === 'low'
                ? 'font-medium text-[var(--status-warn)]'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            {suggestionResult.confidence === 'low' && <AlertCircle className="h-3.5 w-3.5" />}
            <span>{suggestionResult.reason}</span>
          </span>
        </div>
      )}

      {parsed.amount && (
        <p className="font-mono-num mt-2 text-xs text-[var(--ink-secondary)]">
          Parsed:{' '}
          <strong className="text-[var(--ink-primary)]">
            {formatCurrency(parsed.amount, {
              currency: settings?.currency,
              locale: settings?.locale,
            })}
          </strong>{' '}
          · {parsed.description}
        </p>
      )}
      {error && <p className="mt-2 text-xs font-medium text-[var(--status-up)]">{error}</p>}
    </section>
  );
}
