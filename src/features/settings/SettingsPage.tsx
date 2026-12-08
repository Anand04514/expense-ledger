import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Download,
  Upload,
  Database,
  Trash2,
  FolderOpen,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../../db/schema';
import { clearDemoData, loadDemoData } from '../../db/seed';
import { useAppStore } from '../../store/useAppStore';
import { backupFilename, buildBackupPayload } from '../../lib/backup/payload';
import {
  chooseBackupFolder,
  getBackupHealth,
  isFolderBackupSupported,
  runBackup,
  setAutoBackupEnabled,
  type BackupHealth,
} from '../../lib/backup/autoBackup';
import {
  formatBytes,
  getStorageUsage,
  isPersistenceSupported,
  isStoragePersisted,
  requestPersistentStorage,
  type StorageUsage,
} from '../../lib/storage/persistence';
import { parseExpenseCsv, planCsvImport } from '../../lib/import/csv';
import {
  getInstallMode,
  installInstructions,
  promptInstall,
  subscribeInstallState,
  type InstallMode,
} from '../../lib/pwa/install';

const CURRENCIES = [
  { currency: 'INR', locale: 'en-IN', label: 'INR (₹) — Indian Rupee' },
  { currency: 'USD', locale: 'en-US', label: 'USD ($) — US Dollar' },
  { currency: 'EUR', locale: 'en-IE', label: 'EUR (€) — Euro' },
  { currency: 'GBP', locale: 'en-GB', label: 'GBP (£) — British Pound' },
  { currency: 'JPY', locale: 'ja-JP', label: 'JPY (¥) — Japanese Yen' },
  { currency: 'SGD', locale: 'en-SG', label: 'SGD (S$) — Singapore Dollar' },
  { currency: 'AUD', locale: 'en-AU', label: 'AUD (A$) — Australian Dollar' },
  { currency: 'CAD', locale: 'en-CA', label: 'CAD (C$) — Canadian Dollar' },
];

function csvEscape(val: string | number | undefined): string {
  if (val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function SettingsPage({
  onThemeChange,
}: {
  onThemeChange: (theme: 'light' | 'dark' | 'system') => void;
}) {
  const addToast = useAppStore((s) => s.addToast);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const settings = useLiveQuery(() => db.settings.get('user'), []);
  const expenses = useLiveQuery(() => db.expenses.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];

  const demoCount = expenses.filter((e) => e.isDemo).length;
  const personalCount = expenses.length - demoCount;

  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const folderSupported = isFolderBackupSupported();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const granted = await isStoragePersisted();
      const estimate = await getStorageUsage();
      if (cancelled) return;
      setPersisted(granted);
      setUsage(estimate);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const lastBackupLabel = settings?.lastBackupAt
    ? new Date(settings.lastBackupAt).toLocaleString(settings.locale ?? 'en-IN')
    : 'never';

  const [installMode, setInstallMode] = useState<InstallMode>(() => getInstallMode());

  useEffect(
    () => subscribeInstallState(() => setInstallMode(getInstallMode())),
    []
  );

  const handleInstall = async () => {
    const outcome = await promptInstall();
    setInstallMode(getInstallMode());
    if (outcome === 'accepted') addToast({ message: 'Installing Folio Ledger…' });
    if (outcome === 'dismissed') addToast({ message: 'Install dismissed — try again from Settings' });
  };

  const [health, setHealth] = useState<BackupHealth | null>(null);

  const refreshBackupHealth = async () => {
    setHealth(await getBackupHealth());
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await getBackupHealth();
      if (!cancelled) setHealth(next);
    })();
    return () => {
      cancelled = true;
    };
    // Re-check whenever the folder or last successful backup changes.
  }, [settings?.lastBackupAt, settings?.backupDirName, settings?.autoBackupEnabled]);

  const backupNeedsAttention = health?.state === 'needs-permission' || health?.state === 'stale';

  const backupStatusText = (() => {
    if (health?.state === 'needs-permission') {
      return health.folderName
        ? `Folder access is blocked — the browser is refusing writes to “${health.folderName}”. Restore access to resume automatic backups.`
        : 'Folder access is blocked — restore access to resume automatic backups.';
    }
    if (health?.state === 'stale') {
      if (!health.lastBackupAt) return 'No backup has been written to the folder yet.';
      const days = health.daysSinceBackup ?? 0;
      return `Last backup was ${days} day${days === 1 ? '' : 's'} ago — automatic backups have not run since.`;
    }
    if (health?.state === 'disabled') return 'Automatic backups are turned off.';
    return null;
  })();

  const updateSettings = async (patch: Partial<NonNullable<typeof settings>>) => {
    const current = settings ?? {
      id: 'user' as const,
      currency: 'INR',
      locale: 'en-IN',
      weekStartDay: 1 as const,
      theme: 'light' as const,
    };
    await db.settings.put({ ...current, ...patch, id: 'user' });
  };

  const handleExportJson = async () => {
    const payload = await buildBackupPayload();
    downloadFile(
      JSON.stringify(payload, null, 2),
      backupFilename(payload.exportedAt),
      'application/json'
    );
    await updateSettings({ lastExportAt: Date.now() });
    addToast({ message: `Exported ${payload.expenses.length} entries as JSON` });
  };

  const handleRequestPersistence = async () => {
    const state = await requestPersistentStorage();
    const granted = await isStoragePersisted();
    setPersisted(granted);
    addToast({
      message:
        state === 'granted' || granted
          ? 'Persistent storage granted — the browser will not evict this ledger'
          : 'Browser declined persistent storage; keep JSON backups up to date',
    });
  };

  const handleChooseFolder = async () => {
    try {
      const name = await chooseBackupFolder();
      await refreshBackupHealth();
      if (name) addToast({ message: `Automatic backups will be written to “${name}”` });
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        addToast({ message: 'Could not use that folder for backups' });
      }
    }
  };

  const handleBackupNow = async () => {
    setBackupBusy(true);
    try {
      const outcome = await runBackup({ manual: true });
      await refreshBackupHealth();
      addToast({ message: outcome.status === 'saved' ? `Saved ${outcome.fileName}` : outcome.message });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleToggleAutoBackup = async () => {
    const next = !(settings?.autoBackupEnabled ?? true);
    await setAutoBackupEnabled(next);
    await refreshBackupHealth();
    addToast({ message: next ? 'Automatic backups on' : 'Automatic backups off' });
  };

  const handleExportCsv = async () => {
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const subs = await db.subcategories.toArray();
    const subMap = new Map(subs.map((s) => [s.id, s.name]));

    const header = 'date,description,amount,category,subcategory,paymentMethod,note';
    const rows = expenses
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((e) =>
        [
          csvEscape(e.date),
          csvEscape(e.description),
          csvEscape(e.amount),
          csvEscape(catMap.get(e.categoryId) ?? 'Misc'),
          csvEscape(e.subcategoryId ? subMap.get(e.subcategoryId) : ''),
          csvEscape(e.paymentMethod),
          csvEscape(e.note),
        ].join(',')
      );

    downloadFile(
      [header, ...rows].join('\n'),
      `folio-ledger-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    addToast({ message: `Exported ${expenses.length} entries as CSV` });
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.expenses)) {
        addToast({ message: 'Invalid JSON backup: missing expenses array' });
        return;
      }
      await db.transaction(
        'rw',
        [db.categories, db.subcategories, db.budgets, db.expenses, db.settings],
        async () => {
          if (Array.isArray(data.categories)) await db.categories.bulkPut(data.categories);
          if (Array.isArray(data.subcategories)) await db.subcategories.bulkPut(data.subcategories);
          if (Array.isArray(data.budgets)) await db.budgets.bulkPut(data.budgets);
          await db.expenses.bulkPut(data.expenses);
          if (data.settings) await db.settings.put({ ...data.settings, id: 'user' });
        }
      );
      addToast({ message: `Imported ${data.expenses.length} entries from JSON` });
    } catch {
      addToast({ message: 'Could not parse JSON file' });
    } finally {
      e.target.value = '';
    }
  };

  const handleImportCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { rows, skipped } = parseExpenseCsv(text);
      if (rows.length === 0 && skipped === 0) {
        addToast({ message: 'CSV file is empty' });
        return;
      }

      const catByName = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
      const plan = planCsvImport(rows, expenses, (name) => catByName.get(name) ?? 'cat-misc');

      if (plan.fresh.length > 0) {
        await db.expenses.bulkPut(plan.fresh);
      }

      const summary = [`${plan.fresh.length} new`];
      if (plan.duplicates > 0) summary.push(`${plan.duplicates} already in ledger`);
      if (skipped > 0) summary.push(`${skipped} unreadable skipped`);
      addToast({ message: `CSV import: ${summary.join(' · ')}` });
    } catch {
      addToast({ message: 'Failed to import CSV file' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8">
      <header className="border-b-2 border-[var(--ink-primary)] pb-4">
        <p className="font-mono-num text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)]">
          Preferences &amp; Ownership
        </p>
        <h2 className="font-display mt-1 text-3xl font-semibold tracking-tight">
          Settings &amp; Data
        </h2>
      </header>

      {/* Preferences */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <h3 className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Display &amp; Formatting
        </h3>

        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <label htmlFor="set-currency" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Currency &amp; Locale
            </label>
            <select
              id="set-currency"
              value={settings?.currency ?? 'INR'}
              onChange={(e) => {
                const chosen = CURRENCIES.find((c) => c.currency === e.target.value);
                if (chosen) updateSettings({ currency: chosen.currency, locale: chosen.locale });
              }}
              className="mt-1.5 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c.currency} value={c.currency}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-weekstart" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Week Starts On
            </label>
            <select
              id="set-weekstart"
              value={settings?.weekStartDay ?? 1}
              onChange={(e) =>
                updateSettings({ weekStartDay: Number(e.target.value) as 0 | 1 })
              }
              className="mt-1.5 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm"
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-theme" className="block text-xs font-medium text-[var(--ink-secondary)]">
              Theme
            </label>
            <select
              id="set-theme"
              value={settings?.theme ?? 'light'}
              onChange={(e) => {
                const val = e.target.value as 'light' | 'dark' | 'system';
                updateSettings({ theme: val });
                onThemeChange(val);
              }}
              className="mt-1.5 w-full rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2 text-sm"
            >
              <option value="light">Light Paper</option>
              <option value="dark">Dark Ink</option>
              <option value="system">System Preference</option>
            </select>
          </div>
        </div>
      </section>

      {/* Export & Import */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <h3 className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Export &amp; Import (100% Local)
        </h3>
        <p className="text-sm text-[var(--ink-secondary)]">
          All records live in your browser&apos;s IndexedDB. Export full JSON backups or CSV ledgers at any time.
        </p>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-paper)] hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>

          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
          >
            <Upload className="h-4 w-4" />
            <span>Import JSON</span>
          </button>

          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCsv}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
          >
            <Upload className="h-4 w-4" />
            <span>Import CSV</span>
          </button>
        </div>
      </section>

      {/* Install on this device */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <h3 className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Install on This Device
        </h3>
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="max-w-xl text-sm text-[var(--ink-secondary)]">
              {installInstructions(installMode)}
            </p>
            {installMode === 'prompt-available' && (
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-primary-hover)]"
              >
                <Download className="h-4 w-4" />
                <span>Install app</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Storage & Automatic Backups */}
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-8">
        <h3 className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Storage &amp; Automatic Backups
        </h3>

        <div className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck className="h-4 w-4" /> Persistent storage
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                {persisted === null
                  ? 'Checking…'
                  : persisted
                    ? 'Granted — this browser keeps the ledger on disk instead of evicting it under storage pressure.'
                    : isPersistenceSupported()
                      ? 'Not granted — the browser may clear this ledger when storage runs low.'
                      : 'Not supported in this browser — keep a JSON backup to be safe.'}
              </p>
              {usage && (
                <p className="font-mono-num mt-1 text-xs text-[var(--ink-muted)]">
                  Using {formatBytes(usage.usageBytes)} of {formatBytes(usage.quotaBytes)} available
                </p>
              )}
            </div>
            {persisted === false && isPersistenceSupported() && (
              <button
                type="button"
                onClick={handleRequestPersistence}
                className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Request persistent storage</span>
              </button>
            )}
          </div>
        </div>

        <div className="border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium">
                <FolderOpen className="h-4 w-4" /> Automatic folder backup
              </p>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                {folderSupported
                  ? settings?.backupDirName
                    ? `A JSON snapshot is written into “${settings.backupDirName}” and the newest 14 files are kept.`
                    : 'Choose a folder and the ledger snapshots itself there, keeping the newest 14 files.'
                  : 'This browser cannot write to a folder on its own (Safari, iOS, Firefox). Export a JSON backup regularly.'}
              </p>
              <p className="font-mono-num mt-1 text-xs text-[var(--ink-muted)]">
                Last backup: {lastBackupLabel}
              </p>
              {backupStatusText && (
                <p
                  className={`mt-1.5 flex items-start gap-1.5 text-xs font-medium ${
                    backupNeedsAttention
                      ? 'text-[var(--status-warn)]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {backupNeedsAttention && (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{backupStatusText}</span>
                </p>
              )}
            </div>
            {folderSupported && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleChooseFolder}
                  className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>{settings?.backupDirName ? 'Change folder' : 'Choose folder'}</span>
                </button>
                {settings?.backupDirName && (
                  <>
                    {health?.state === 'needs-permission' && (
                      <button
                        type="button"
                        onClick={handleBackupNow}
                        disabled={backupBusy}
                        className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--status-warn)] px-4 py-2 text-sm font-medium text-[var(--status-warn)] hover:opacity-90 disabled:opacity-60"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>Restore access</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleBackupNow}
                      disabled={backupBusy}
                      className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--ink-primary)] px-4 py-2 text-sm font-medium text-[var(--bg-paper)] hover:opacity-90 disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      <span>{backupBusy ? 'Backing up…' : 'Back up now'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleAutoBackup}
                      className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
                    >
                      {settings?.autoBackupEnabled === false
                        ? 'Turn auto-backup on'
                        : 'Turn auto-backup off'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Demo Data Toggle */}
      <section className="space-y-3">
        <h3 className="font-mono-num text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Sample Dataset
        </h3>
        <p className="font-mono-num text-xs text-[var(--ink-secondary)]">
          Currently stored: {personalCount} personal entries · {demoCount} demo entries
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={async () => {
              const n = await loadDemoData();
              addToast({ message: `Loaded ${n} sample entries across 12 months` });
            }}
            className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium hover:bg-[var(--bg-surface)]"
          >
            <Database className="h-4 w-4" />
            <span>Load 12-Month Demo Data</span>
          </button>
          {demoCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                await clearDemoData();
                addToast({ message: 'Cleared demo entries (personal entries kept)' });
              }}
              className="inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--status-up)] px-4 py-2 text-sm font-medium text-[var(--status-up)] hover:bg-[var(--status-up-soft)]"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear Demo Data</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
