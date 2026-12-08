import { db } from '../../db/schema';
import { backupFilename, buildBackupPayload } from './payload';

/**
 * Minimal structural types for the File System Access API. The permission
 * methods are Chromium-specific and not part of lib.dom, so we describe only
 * what we use and treat everything as optional.
 */
export interface DirectoryHandleLike {
  name: string;
  values?: () => AsyncIterable<{ kind: string; name: string }>;
  getFileHandle?: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
  removeEntry?: (name: string) => Promise<void>;
  queryPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>;
}

type DirectoryPicker = (options?: {
  id?: string;
  mode?: 'read' | 'write' | 'readwrite';
}) => Promise<DirectoryHandleLike>;

const MAX_SNAPSHOTS = 14;
const AUTO_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000;
const BACKUP_PREFIX = 'folio-ledger-backup-';
const STALE_BACKUP_DAYS = 14;
const AUTO_STALE_DAYS = 7;

function getPicker(): DirectoryPicker | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
  return typeof candidate === 'function' ? candidate.bind(window) : null;
}

/** Folder backups need the File System Access API (Chromium desktop; not Safari/iOS/Firefox). */
export function isFolderBackupSupported(): boolean {
  return getPicker() !== null;
}

export type BackupSkipReason =
  | 'unsupported'
  | 'not-configured'
  | 'disabled'
  | 'permission'
  | 'empty'
  | 'throttled'
  | 'error';

export type BackupOutcome =
  | { status: 'saved'; fileName: string; entryCount: number; at: number }
  | { status: 'skipped'; reason: BackupSkipReason; message: string };

export function backupSkipMessage(reason: BackupSkipReason): string {
  switch (reason) {
    case 'unsupported':
      return 'This browser cannot write to a folder — use Export JSON instead';
    case 'not-configured':
      return 'Choose a backup folder first';
    case 'disabled':
      return 'Automatic backups are turned off';
    case 'permission':
      return 'Backup folder access is blocked — choose the folder again';
    case 'empty':
      return 'Nothing to back up yet — add a personal expense first';
    case 'throttled':
      return 'A backup was written recently';
    default:
      return 'Backup failed — use Export JSON instead';
  }
}

function skipped(reason: BackupSkipReason): BackupOutcome {
  return { status: 'skipped', reason, message: backupSkipMessage(reason) };
}

let inFlight: Promise<BackupOutcome> | null = null;

/**
 * Write a JSON snapshot into the user's chosen folder.
 * Automatic runs are throttled and never prompt; manual runs may request
 * folder permission because they originate from a click.
 */
export async function runBackup(options: { manual?: boolean } = {}): Promise<BackupOutcome> {
  if (inFlight) return inFlight;
  const manual = options.manual === true;
  inFlight = performBackup(manual).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function performBackup(manual: boolean): Promise<BackupOutcome> {
  if (!isFolderBackupSupported()) return skipped('unsupported');

  const settings = await db.settings.get('user');
  const handle = settings?.backupDirHandle as DirectoryHandleLike | undefined;
  if (!handle) return skipped('not-configured');
  if (!manual && settings?.autoBackupEnabled === false) return skipped('disabled');
  if (!manual && settings?.lastBackupAt && Date.now() - settings.lastBackupAt < AUTO_MIN_INTERVAL_MS) {
    return skipped('throttled');
  }

  let permission: PermissionState = 'granted';
  if (handle.queryPermission) {
    permission = await handle.queryPermission({ mode: 'readwrite' });
  }
  if (permission !== 'granted' && manual && handle.requestPermission) {
    permission = await handle.requestPermission({ mode: 'readwrite' });
  }
  if (permission !== 'granted') return skipped('permission');

  const entryCount = await db.expenses.filter((expense) => !expense.isDemo).count();
  if (entryCount === 0) return skipped('empty');

  try {
    const payload = await buildBackupPayload();
    const fileName = backupFilename(payload.exportedAt);
    const fileHandle = await handle.getFileHandle?.(fileName, { create: true });
    if (!fileHandle) return skipped('unsupported');

    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();

    await pruneOldBackups(handle);

    const at = Date.now();
    const current = await db.settings.get('user');
    if (current) {
      await db.settings.put({
        ...current,
        lastBackupAt: at,
        autoBackupEnabled: current.autoBackupEnabled ?? true,
      });
    }

    return { status: 'saved', fileName, entryCount, at };
  } catch {
    return skipped('error');
  }
}

async function pruneOldBackups(handle: DirectoryHandleLike): Promise<void> {
  if (!handle.values || !handle.removeEntry) return;
  const names: string[] = [];
  for await (const entry of handle.values()) {
    if (entry.kind === 'file' && entry.name.startsWith(BACKUP_PREFIX) && entry.name.endsWith('.json')) {
      names.push(entry.name);
    }
  }
  names.sort();
  const excess = names.slice(0, Math.max(0, names.length - MAX_SNAPSHOTS));
  for (const name of excess) {
    try {
      await handle.removeEntry(name);
    } catch {
      // Snapshot rotation is best-effort; never fail the backup over it.
    }
  }
}

/** Prompts for a directory and remembers it for automatic backups. */
export async function chooseBackupFolder(): Promise<string> {
  const picker = getPicker();
  if (!picker) throw new Error('Folder backups are not supported in this browser');

  const handle = await picker({ id: 'folio-ledger-backups', mode: 'readwrite' });
  const current = await db.settings.get('user');
  if (current) {
    await db.settings.put({
      ...current,
      backupDirHandle: handle,
      backupDirName: handle.name,
      autoBackupEnabled: true,
    });
  }
  return handle.name;
}

export async function setAutoBackupEnabled(enabled: boolean): Promise<void> {
  const current = await db.settings.get('user');
  if (current) await db.settings.put({ ...current, autoBackupEnabled: enabled });
}

export type BackupHealthState =
  | 'unsupported'
  | 'not-configured'
  | 'disabled'
  | 'needs-permission'
  | 'stale'
  | 'ok';

export interface BackupHealth {
  state: BackupHealthState;
  folderName?: string;
  lastBackupAt?: number;
  /** Whole days since the last snapshot, resolved at check time so render stays pure. */
  daysSinceBackup?: number;
}

function daysSince(timestamp?: number): number | undefined {
  if (!timestamp) return undefined;
  return Math.floor((Date.now() - timestamp) / (24 * 60 * 60 * 1000));
}

/**
 * Single source of truth for "is the backup pipeline healthy?".
 * Checks the folder handle's live permission without prompting, so a lapsed
 * grant surfaces as 'needs-permission' instead of failing silently.
 */
export async function getBackupHealth(): Promise<BackupHealth> {
  if (!isFolderBackupSupported()) return { state: 'unsupported' };

  const settings = await db.settings.get('user');
  const handle = settings?.backupDirHandle as DirectoryHandleLike | undefined;
  const folderName = settings?.backupDirName;
  const lastBackupAt = settings?.lastBackupAt;

  const daysSinceBackup = daysSince(lastBackupAt);

  if (!handle) return { state: 'not-configured' };
  if (settings?.autoBackupEnabled === false) {
    return { state: 'disabled', folderName, lastBackupAt, daysSinceBackup };
  }

  let permission: PermissionState = 'granted';
  if (handle.queryPermission) {
    try {
      permission = await handle.queryPermission({ mode: 'readwrite' });
    } catch {
      permission = 'denied';
    }
  }
  if (permission !== 'granted') {
    return { state: 'needs-permission', folderName, lastBackupAt, daysSinceBackup };
  }

  if (!lastBackupAt) {
    const personalCount = await db.expenses.filter((expense) => !expense.isDemo).count();
    if (personalCount > 0) return { state: 'stale', folderName, lastBackupAt, daysSinceBackup };
    return { state: 'ok', folderName, lastBackupAt, daysSinceBackup };
  }

  if ((daysSinceBackup ?? 0) >= AUTO_STALE_DAYS) {
    return { state: 'stale', folderName, lastBackupAt, daysSinceBackup };
  }

  return { state: 'ok', folderName, lastBackupAt, daysSinceBackup };
}

/**
 * The one thing the user should be told about backups right now, or null when
 * there is nothing to fix and nothing overdue.
 */
export async function backupReminder(): Promise<string | null> {
  const personalCount = await db.expenses.filter((expense) => !expense.isDemo).count();
  if (personalCount === 0) return null;

  const health = await getBackupHealth();
  switch (health.state) {
    case 'needs-permission':
      return health.folderName
        ? `Backup folder “${health.folderName}” lost access — renew it in Settings`
        : 'Backup folder access needs renewing';
    case 'stale': {
      if (!health.lastBackupAt) return 'Automatic backup has not run yet';
      const days = health.daysSinceBackup ?? 0;
      return days <= 0 ? 'Automatic backup is overdue' : `No ledger backup in ${days} days`;
    }
    case 'unsupported':
    case 'not-configured':
      return (await isBackupOverdue()) ? 'No ledger backup in the last two weeks' : null;
    default:
      return null;
  }
}

/**
 * True when there are real entries and no backup/export in the last two weeks.
 * Used to nudge users on browsers that cannot back up to a folder automatically.
 */
export async function isBackupOverdue(maxAgeDays = STALE_BACKUP_DAYS): Promise<boolean> {
  const [settings, personalCount] = await Promise.all([
    db.settings.get('user'),
    db.expenses.filter((expense) => !expense.isDemo).count(),
  ]);
  if (personalCount === 0) return false;
  const lastBackup = Math.max(settings?.lastBackupAt ?? 0, settings?.lastExportAt ?? 0);
  return Date.now() - lastBackup > maxAgeDays * 24 * 60 * 60 * 1000;
}
