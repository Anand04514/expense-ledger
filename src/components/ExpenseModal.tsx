import { useEffect, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import { db, type Expense } from '../db/schema';
import { recordExpenseLearning } from '../lib/categorizer/persistence';
import { useAppStore } from '../store/useAppStore';
import { toISODate } from '../lib/formatters';

const PAYMENT_METHODS = ['UPI', 'Card', 'Cash', 'Bank Transfer', 'Other'];

export function ExpenseModal() {
  const editingExpenseId = useAppStore((s) => s.editingExpenseId);
  const setEditingExpenseId = useAppStore((s) => s.setEditingExpenseId);
  const isAddModalOpen = useAppStore((s) => s.isAddModalOpen);
  const setAddModalOpen = useAppStore((s) => s.setAddModalOpen);
  const addToast = useAppStore((s) => s.addToast);

  const isOpen = isAddModalOpen || editingExpenseId !== null;

  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? [];
  const subcategories = useLiveQuery(() => db.subcategories.toArray(), []) ?? [];
  const editingExpense = useLiveQuery(
    () => (editingExpenseId ? db.expenses.get(editingExpenseId) : undefined),
    [editingExpenseId]
  );

  const activeCategories = categories.filter(
    (c) => !c.archived || c.id === editingExpense?.categoryId
  );

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('cat-food');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingExpense) {
      setAmount(String(editingExpense.amount));
      setDescription(editingExpense.description);
      setCategoryId(editingExpense.categoryId);
      setSubcategoryId(editingExpense.subcategoryId ?? '');
      setDate(editingExpense.date);
      setPaymentMethod(editingExpense.paymentMethod ?? '');
      setNote(editingExpense.note ?? '');
      setError('');
    } else {
      setAmount('');
      setDescription('');
      setCategoryId(activeCategories[0]?.id ?? 'cat-food');
      setSubcategoryId('');
      setDate(toISODate(new Date()));
      setPaymentMethod('UPI');
      setNote('');
      setError('');
    }
  }, [isOpen, editingExpense]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const close = () => {
    setEditingExpenseId(null);
    setAddModalOpen(false);
  };

  const availableSubs = subcategories.filter(
    (s) => s.categoryId === categoryId && (!s.archived || s.id === subcategoryId)
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number.parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid positive amount.');
      return;
    }
    if (!description.trim()) {
      setError('Enter a short description.');
      return;
    }

    const now = Date.now();
    if (editingExpense) {
      const updated: Expense = {
        ...editingExpense,
        amount: Math.round(parsedAmount * 100) / 100,
        description: description.trim(),
        categoryId,
        subcategoryId: subcategoryId || undefined,
        date,
        paymentMethod: paymentMethod || undefined,
        note: note.trim() || undefined,
        updatedAt: now,
      };
      await db.expenses.put(updated);
      addToast({ message: `Updated "${updated.description}"` });
    } else {
      const created: Expense = {
        id: `exp-${now}-${Math.random().toString(36).slice(2, 7)}`,
        amount: Math.round(parsedAmount * 100) / 100,
        description: description.trim(),
        categoryId,
        subcategoryId: subcategoryId || undefined,
        date,
        paymentMethod: paymentMethod || undefined,
        note: note.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      await db.expenses.put(created);
      await recordExpenseLearning({
        description: created.description,
        categoryId: created.categoryId,
      });
      addToast({ message: `Recorded "${created.description}"` });
    }
    close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full max-w-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h2 id="expense-modal-title" className="font-display text-xl font-semibold">
            {editingExpense ? 'Edit Entry' : 'New Ledger Entry'}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close modal"
            className="rounded-[var(--radius-sm)] p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <p className="border-l-2 border-[var(--status-up)] bg-[var(--status-up-soft)] px-3 py-2 text-xs font-medium text-[var(--status-up)]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="exp-amount" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Amount
              </label>
              <input
                id="exp-amount"
                type="number"
                step="0.01"
                min="0.01"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450"
                className="font-mono-num mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="exp-desc" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Description
              </label>
              <input
                id="exp-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Swiggy dinner bowl"
                className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-cat" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Category
              </label>
              <select
                id="exp-cat"
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setSubcategoryId('');
                }}
                className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.archived ? '(Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exp-sub" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Subcategory (optional)
              </label>
              <select
                id="exp-sub"
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
                disabled={availableSubs.length === 0}
                className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)] disabled:opacity-50"
              >
                <option value="">None</option>
                {availableSubs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-date" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Date
              </label>
              <input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="font-mono-num mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label htmlFor="exp-pay" className="block text-xs font-medium text-[var(--ink-secondary)]">
                Payment Method (optional)
              </label>
              <select
                id="exp-pay"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
              >
                <option value="">Unspecified</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="exp-note" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Note (optional)
            </label>
            <input
              id="exp-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Receipt reference, split details, etc."
              className="mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={close}
              className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
            >
              {editingExpense ? 'Save Changes' : 'Record Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
