import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUp, ArrowDown, Archive, ArchiveRestore, Plus, Pencil, Check, X } from 'lucide-react';
import { db, type Category } from '../../db/schema';
import { useAppStore } from '../../store/useAppStore';
import { BudgetsSection } from './BudgetsSection';

const SWATCH_COLORS = [
  '#c24d2c',
  '#2b5b84',
  '#4a5568',
  '#2e6f40',
  '#8c4a6b',
  '#1d7874',
  '#a86c16',
  '#5b4b8a',
  '#a65e2e',
  '#6e675c',
  '#9e2a2b',
  '#335c67',
];

export function CategoriesPage() {
  const addToast = useAppStore((s) => s.addToast);
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? [];
  const subcategories = useLiveQuery(() => db.subcategories.toArray(), []) ?? [];
  const expenses = useLiveQuery(() => db.expenses.toArray(), []) ?? [];

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(SWATCH_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');

  const [addingSubFor, setAddingSubFor] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');

  const activeCategories = categories.filter((c) => !c.archived);
  const archivedCategories = categories.filter((c) => c.archived);

  const countForCategory = (catId: string) =>
    expenses.filter((e) => e.categoryId === catId).length;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const maxOrder = categories.reduce((m, c) => Math.max(m, c.order), -1);
    const cat: Category = {
      id: `cat-${Date.now()}`,
      name: trimmed,
      color: newColor,
      order: maxOrder + 1,
      archived: false,
      isDefault: false,
    };
    await db.categories.put(cat);
    setNewName('');
    addToast({ message: `Created category "${trimmed}"` });
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
  };

  const saveEdit = async (cat: Category) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    await db.categories.update(cat.id, { name: trimmed, color: editColor });
    setEditingId(null);
    addToast({ message: `Updated "${trimmed}"` });
  };

  const moveOrder = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= activeCategories.length) return;
    const a = activeCategories[idx];
    const b = activeCategories[targetIdx];
    await db.transaction('rw', db.categories, async () => {
      await db.categories.update(a.id, { order: b.order });
      await db.categories.update(b.id, { order: a.order });
    });
  };

  const toggleArchive = async (cat: Category) => {
    await db.categories.update(cat.id, { archived: !cat.archived });
    addToast({
      message: cat.archived
        ? `Restored "${cat.name}"`
        : `Archived "${cat.name}" (past entries preserved)`,
    });
  };

  const handleAddSubcategory = async (categoryId: string) => {
    const trimmed = newSubName.trim();
    if (!trimmed) return;
    await db.subcategories.put({
      id: `sub-${Date.now()}`,
      categoryId,
      name: trimmed,
      archived: false,
    });
    setNewSubName('');
    setAddingSubFor(null);
    addToast({ message: `Added subcategory "${trimmed}"` });
  };

  const toggleArchiveSub = async (subId: string, archived: boolean) => {
    await db.subcategories.update(subId, { archived: !archived });
  };

  return (
    <div className="space-y-8">
      <header className="border-b-2 border-[var(--ink-primary)] pb-4">
        <p className="font-mono-num text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          Taxonomy &amp; Allocation
        </p>
        <h2 className="font-display mt-1 text-3xl font-semibold tracking-tight">
          Categories &amp; Subcategories
        </h2>
      </header>

      {/* Create New Category */}
      <form
        onSubmit={handleCreate}
        className="border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4"
      >
        <p className="font-mono-num text-xs uppercase tracking-wider text-[var(--ink-muted)]">
          New Category Group
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Category name (e.g. Subscriptions)"
            className="min-w-[200px] flex-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm text-[var(--ink-primary)]"
          />
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Category color">
            {SWATCH_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewColor(c)}
                aria-label={`Select color ${c}`}
                aria-checked={newColor === c}
                role="radio"
                className={`h-6 w-6 rounded-[2px] border transition-transform ${
                  newColor === c
                    ? 'scale-110 border-[var(--ink-primary)] ring-2 ring-[var(--ink-primary)]'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Create</span>
          </button>
        </div>
      </form>

      {/* Active Categories */}
      <section aria-label="Active categories">
        <div className="border-t border-[var(--ink-primary)]">
          {activeCategories.map((cat, idx) => {
            const subs = subcategories.filter((s) => s.categoryId === cat.id && !s.archived);
            const isEditing = editingId === cat.id;

            return (
              <div
                key={cat.id}
                className="border-b border-[var(--border-subtle)] py-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {isEditing ? (
                    <div className="flex flex-1 flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        aria-label="Edit category name"
                        className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 text-sm"
                      />
                      <input
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        aria-label="Edit category color"
                        className="h-8 w-10 cursor-pointer border border-[var(--border-strong)] bg-transparent p-0.5"
                      />
                      <button
                        type="button"
                        onClick={() => saveEdit(cat)}
                        aria-label="Save category"
                        className="rounded-[var(--radius-sm)] bg-[var(--ink-primary)] p-1.5 text-[var(--bg-paper)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel edit"
                        className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-1.5 text-[var(--ink-secondary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-medium text-[var(--ink-primary)]">{cat.name}</span>
                      <span className="font-mono-num text-xs text-[var(--ink-muted)]">
                        {countForCategory(cat.id)} entries
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveOrder(idx, -1)}
                      disabled={idx === 0}
                      aria-label={`Move ${cat.name} up`}
                      className="rounded-[var(--radius-sm)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveOrder(idx, 1)}
                      disabled={idx === activeCategories.length - 1}
                      aria-label={`Move ${cat.name} down`}
                      className="rounded-[var(--radius-sm)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(cat)}
                      aria-label={`Edit ${cat.name}`}
                      className="rounded-[var(--radius-sm)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleArchive(cat)}
                      aria-label={`Archive ${cat.name}`}
                      className="rounded-[var(--radius-sm)] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--status-up)]"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Subcategories row */}
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                  {subs.map((sub) => (
                    <span
                      key={sub.id}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-xs text-[var(--ink-secondary)]"
                    >
                      <span>{sub.name}</span>
                      <button
                        type="button"
                        onClick={() => toggleArchiveSub(sub.id, sub.archived)}
                        aria-label={`Archive subcategory ${sub.name}`}
                        className="text-[var(--ink-muted)] hover:text-[var(--status-up)]"
                      >
                        ×
                      </button>
                    </span>
                  ))}

                  {addingSubFor === cat.id ? (
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        value={newSubName}
                        onChange={(e) => setNewSubName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSubcategory(cat.id);
                          }
                          if (e.key === 'Escape') setAddingSubFor(null);
                        }}
                        placeholder="Subcategory"
                        autoFocus
                        className="w-32 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddSubcategory(cat.id)}
                        className="rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-2 py-0.5 text-xs text-[var(--bg-paper)]"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAddingSubFor(cat.id);
                        setNewSubName('');
                      }}
                      className="text-xs text-[var(--ink-muted)] underline-offset-2 hover:text-[var(--ink-primary)] hover:underline"
                    >
                      + Subcategory
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Archived Categories */}
      {archivedCategories.length > 0 && (
        <section aria-label="Archived categories" className="pt-2">
          <h3 className="font-mono-num mb-3 text-xs uppercase tracking-wider text-[var(--ink-muted)]">
            Archived Groups ({archivedCategories.length})
          </h3>
          <div className="border-t border-[var(--border-subtle)]">
            {archivedCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2.5 text-sm opacity-75"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-3 w-3 rounded-[2px]"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{cat.name}</span>
                  <span className="font-mono-num text-xs text-[var(--ink-muted)]">
                    {countForCategory(cat.id)} entries preserved
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleArchive(cat)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                >
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <BudgetsSection />
    </div>
  );
}
