import {
  db,
  type Budget,
  type Category,
  type Expense,
  type Subcategory,
  type UserSettings,
} from '../../db/schema';

export interface BackupPayload {
  exportedAt: string;
  version: 1;
  settings: UserSettings | undefined;
  categories: Category[];
  subcategories: Subcategory[];
  budgets: Budget[];
  expenses: Expense[];
}

/** Settings as they belong in a backup file: no live directory handles or file paths. */
export function exportableSettings(settings: UserSettings | undefined): UserSettings | undefined {
  if (!settings) return undefined;
  return {
    id: 'user',
    currency: settings.currency,
    locale: settings.locale,
    weekStartDay: settings.weekStartDay,
    theme: settings.theme,
    autoBackupEnabled: settings.autoBackupEnabled,
    lastBackupAt: settings.lastBackupAt,
    lastExportAt: settings.lastExportAt,
  };
}

/** Single source of truth for manual exports and automatic folder backups. */
export async function buildBackupPayload(): Promise<BackupPayload> {
  const [settings, categories, subcategories, budgets, expenses] = await Promise.all([
    db.settings.get('user'),
    db.categories.toArray(),
    db.subcategories.toArray(),
    db.budgets.toArray(),
    db.expenses.toArray(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    version: 1,
    settings: exportableSettings(settings),
    categories,
    subcategories,
    budgets,
    expenses,
  };
}

export function backupFilename(exportedAt: string): string {
  return `folio-ledger-backup-${exportedAt.slice(0, 10)}.json`;
}
