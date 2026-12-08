import Dexie, { type EntityTable } from 'dexie';

export interface Expense {
  id: string;
  amount: number;
  description: string;
  categoryId: string;
  subcategoryId?: string;
  /** ISO calendar date YYYY-MM-DD in local time for timezone-safe grouping */
  date: string;
  note?: string;
  paymentMethod?: string;
  createdAt: number;
  updatedAt: number;
  isDemo?: boolean;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  order: number;
  archived: boolean;
  isDefault: boolean;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  archived: boolean;
}

export interface Budget {
  /** 'overall' for total monthly budget, or categoryId for per-category budget */
  id: string;
  categoryId?: string;
  monthlyLimit: number;
}

export interface CategorizerModelRecord {
  id: 'model';
  stateJson: string;
  updatedAt: number;
}

export interface UserSettings {
  id: 'user';
  currency: string;
  locale: string;
  /** 0 = Sunday, 1 = Monday */
  weekStartDay: 0 | 1;
  theme: 'light' | 'dark' | 'system';
  /** File System Access directory handle for automatic backups (Chromium only). */
  backupDirHandle?: unknown;
  /** Display name of the chosen backup folder. */
  backupDirName?: string;
  autoBackupEnabled?: boolean;
  /** Epoch ms of the last successful folder backup. */
  lastBackupAt?: number;
  /** Epoch ms of the last manual JSON export, used to flag overdue backups. */
  lastExportAt?: number;
}

export class ExpenseLedgerDB extends Dexie {
  expenses!: EntityTable<Expense, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  subcategories!: EntityTable<Subcategory, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  categorizerModel!: EntityTable<CategorizerModelRecord, 'id'>;
  settings!: EntityTable<UserSettings, 'id'>;

  constructor() {
    super('ExpenseLedgerDB');
    this.version(1).stores({
      expenses: 'id, date, categoryId, subcategoryId, createdAt, amount, isDemo',
      categories: 'id, order, archived, name',
      subcategories: 'id, categoryId, archived',
      budgets: 'id, categoryId',
      categorizerModel: 'id',
      settings: 'id',
    });
  }
}

export const db = new ExpenseLedgerDB();
