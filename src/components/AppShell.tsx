import { useEffect, type ReactNode } from 'react';
import {
  BookOpen,
  ListOrdered,
  BarChart3,
  FolderKanban,
  Settings,
  Plus,
  Sun,
  Moon,
  Palette,
} from 'lucide-react';
import { useAppStore, type AppRoute } from '../store/useAppStore';

interface AppShellProps {
  children: ReactNode;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: { route: AppRoute; label: string; shortLabel: string; icon: typeof BookOpen }[] = [
  { route: 'dashboard', label: 'Ledger', shortLabel: 'Ledger', icon: BookOpen },
  { route: 'expenses', label: 'Expenses', shortLabel: 'Entries', icon: ListOrdered },
  { route: 'insights', label: 'Insights', shortLabel: 'Insights', icon: BarChart3 },
  { route: 'categories', label: 'Categories & Budgets', shortLabel: 'Groups', icon: FolderKanban },
  { route: 'settings', label: 'Settings & Data', shortLabel: 'Settings', icon: Settings },
];

export function AppShell({ children, theme, onToggleTheme }: AppShellProps) {
  const route = useAppStore((s) => s.route);
  const setRoute = useAppStore((s) => s.setRoute);
  const triggerQuickAddFocus = useAppStore((s) => s.triggerQuickAddFocus);
  const setAddModalOpen = useAppStore((s) => s.setAddModalOpen);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable;

      if (isTyping) return;

      if (e.key === '/' || e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        if (route !== 'dashboard' && route !== 'expenses') {
          setRoute('dashboard');
          setTimeout(() => triggerQuickAddFocus(), 40);
        } else {
          triggerQuickAddFocus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route, setRoute, triggerQuickAddFocus]);

  return (
    <div className="min-h-screen bg-[var(--bg-paper)] text-[var(--ink-primary)]">
      <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col lg:flex-row">
        {/* Desktop Editorial Rail */}
        <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-paper)] px-5 py-6 lg:flex">
          <div>
            <div className="border-b-2 border-[var(--ink-primary)] pb-4">
              <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
                Personal Accounts
              </p>
              <h1 className="font-display mt-0.5 text-2xl font-semibold tracking-tight">
                Folio Ledger
              </h1>
            </div>

            <nav aria-label="Main navigation" className="mt-6 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => setRoute(item.route)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? 'border-l-2 border-[var(--accent-primary)] bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                <Plus className="h-4 w-4" />
                <span>Detailed Entry</span>
              </button>
              <p className="font-mono-num mt-2.5 text-center text-[11px] text-[var(--ink-muted)]">
                Press <kbd className="rounded border border-[var(--border-strong)] px-1">/</kbd> or{' '}
                <kbd className="rounded border border-[var(--border-strong)] px-1">N</kbd> to quick-add
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={() => setRoute('styleguide')}
              className={`flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs ${
                route === 'styleguide'
                  ? 'bg-[var(--bg-surface)] font-semibold text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Style Guide</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              <span>{theme === 'light' ? 'Dark Ink Theme' : 'Light Paper Theme'}</span>
            </button>
          </div>
        </aside>

        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-paper)] px-4 py-3 lg:hidden">
          <div>
            <h1 className="font-display text-xl font-semibold tracking-tight">Folio Ledger</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] p-2 text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-8 lg:py-7 lg:pb-12">
          <div className="mx-auto max-w-5xl">{children}</div>
        </main>
      </div>

      {/* Mobile Floating Add Button */}
      <button
        type="button"
        onClick={() => setAddModalOpen(true)}
        aria-label="Add expense"
        className="fixed bottom-16 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-md hover:bg-[var(--accent-primary-hover)] lg:hidden"
      >
        <Plus className="h-5 w-5" />
      </button>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[var(--border-strong)] bg-[var(--bg-elevated)] lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => setRoute(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] ${
                active
                  ? 'font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
