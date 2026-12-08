import { useEffect, useState } from 'react';
import { ensureDefaultData } from './db/seed';
import { db } from './db/schema';
import { AppShell } from './components/AppShell';
import { ToastContainer } from './components/ToastContainer';
import { ExpenseModal } from './components/ExpenseModal';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ExpensesPage } from './features/expenses/ExpensesPage';
import { InsightsPage } from './features/insights/InsightsPage';
import { CategoriesPage } from './features/categories/CategoriesPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { StyleguidePage } from './features/styleguide/StyleguidePage';
import { routeFromPath, useAppStore } from './store/useAppStore';
import { backupReminder, runBackup } from './lib/backup/autoBackup';
import { requestPersistentStorage } from './lib/storage/persistence';

function resolveTheme(pref: 'light' | 'dark' | 'system'): 'light' | 'dark' {
  if (pref === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref;
}

export function App() {
  const [ready, setReady] = useState(false);
  const [themePref, setThemePref] = useState<'light' | 'dark' | 'system'>('light');
  const route = useAppStore((s) => s.route);
  const setRoute = useAppStore((s) => s.setRoute);
  const addToast = useAppStore((s) => s.addToast);

  useEffect(() => {
    ensureDefaultData().then(async () => {
      const s = await db.settings.get('user');
      if (s?.theme) setThemePref(s.theme);
      setReady(true);
    });
  }, []);

  // Ask for persistent storage once, then attempt the daily folder backup.
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void (async () => {
      await requestPersistentStorage();
      await runBackup();
      if (cancelled) return;
      // Covers every unhealthy state, including a folder whose access lapsed.
      const reminder = await backupReminder();
      if (!cancelled && reminder) {
        addToast(
          {
            message: reminder,
            actionLabel: 'Fix it',
            onAction: () => setRoute('settings'),
          },
          12000
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, addToast, setRoute]);

  // Installed PWAs usually resume rather than reload, so retry when they become visible.
  useEffect(() => {
    if (!ready) return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void runBackup();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [ready]);

  const resolvedTheme = resolveTheme(themePref);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    const onPopState = () => setRoute(routeFromPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [setRoute]);

  const toggleTheme = async () => {
    const next = resolvedTheme === 'light' ? 'dark' : 'light';
    setThemePref(next);
    const current = await db.settings.get('user');
    if (current) await db.settings.put({ ...current, theme: next });
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-paper)] text-[var(--ink-secondary)]">
        <p className="font-mono-num text-sm">Preparing ledger…</p>
      </div>
    );
  }

  if (route === 'styleguide') {
    return (
      <>
        <StyleguidePage
          theme={resolvedTheme}
          onToggleTheme={toggleTheme}
          onNavigateHome={() => setRoute('dashboard')}
        />
        <ToastContainer />
      </>
    );
  }

  return (
    <AppShell theme={resolvedTheme} onToggleTheme={toggleTheme}>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'expenses' && <ExpensesPage />}
      {route === 'insights' && <InsightsPage />}
      {route === 'categories' && <CategoriesPage />}
      {route === 'settings' && <SettingsPage onThemeChange={setThemePref} />}
      <ExpenseModal />
      <ToastContainer />
    </AppShell>
  );
}

export default App;
