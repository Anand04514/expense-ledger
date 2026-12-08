import { Pencil, Trash2 } from 'lucide-react';
import { db, type Category, type Expense, type Subcategory, type UserSettings } from '../../db/schema';
import { formatCurrency } from '../../lib/formatters';
import { useAppStore } from '../../store/useAppStore';

interface ExpenseRowProps {
  expense: Expense;
  category?: Category;
  subcategory?: Subcategory;
  settings?: UserSettings;
  showDate?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

export function ExpenseRow({
  expense,
  category,
  subcategory,
  settings,
  showDate = false,
  selectable = false,
  selected = false,
  onToggleSelect,
}: ExpenseRowProps) {
  const setEditingExpenseId = useAppStore((s) => s.setEditingExpenseId);
  const addToast = useAppStore((s) => s.addToast);

  const handleDelete = async () => {
    const snapshot = { ...expense };
    await db.expenses.delete(expense.id);
    addToast({
      message: `Deleted "${snapshot.description}"`,
      actionLabel: 'Undo',
      onAction: async () => {
        await db.expenses.put(snapshot);
      },
    });
  };

  return (
    <div
      className={`group flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-2.5 text-sm transition-colors hover:bg-[var(--bg-surface)]/50 ${
        selected ? 'bg-[var(--bg-surface)]/80' : ''
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        {selectable && (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect?.(expense.id)}
            aria-label={`Select ${expense.description}`}
            className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
          />
        )}
        <span
          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[2px]"
          style={{ backgroundColor: category?.color ?? 'var(--cat-misc)' }}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="truncate font-medium text-[var(--ink-primary)]">
              {expense.description}
            </span>
            <span className="text-xs text-[var(--ink-secondary)]">
              {category?.name ?? 'Uncategorized'}
              {subcategory ? ` · ${subcategory.name}` : ''}
            </span>
          </div>
          {(expense.note || expense.paymentMethod || showDate) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
              {showDate && <span className="font-mono-num">{expense.date}</span>}
              {expense.paymentMethod && <span>{expense.paymentMethod}</span>}
              {expense.note && <span className="italic">— {expense.note}</span>}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <span className="font-mono-num text-right font-medium text-[var(--ink-primary)]">
          {formatCurrency(expense.amount, {
            currency: settings?.currency,
            locale: settings?.locale,
          })}
        </span>
        <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <button
            type="button"
            onClick={() => setEditingExpenseId(expense.id)}
            aria-label={`Edit ${expense.description}`}
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            aria-label={`Delete ${expense.description}`}
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--status-up)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
