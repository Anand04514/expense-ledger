export type PersistenceState = 'granted' | 'denied' | 'unsupported';

export interface StorageUsage {
  usageBytes: number;
  quotaBytes: number;
}

function storageManager(): StorageManager | undefined {
  return typeof navigator !== 'undefined' ? navigator.storage : undefined;
}

export function isPersistenceSupported(): boolean {
  const manager = storageManager();
  return Boolean(manager && typeof manager.persist === 'function' && typeof manager.persisted === 'function');
}

export async function isStoragePersisted(): Promise<boolean> {
  const manager = storageManager();
  if (!manager || typeof manager.persisted !== 'function') return false;
  try {
    return await manager.persisted();
  } catch {
    return false;
  }
}

/**
 * Ask the browser to mark this origin's storage as persistent so IndexedDB
 * is not evicted under storage pressure. Safe to call on every startup:
 * an already-persisted origin resolves to 'granted' without prompting.
 */
export async function requestPersistentStorage(): Promise<PersistenceState> {
  if (!isPersistenceSupported()) return 'unsupported';
  try {
    if (await isStoragePersisted()) return 'granted';
    const granted = await storageManager()?.persist?.();
    return granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function getStorageUsage(): Promise<StorageUsage | null> {
  try {
    const estimate = await storageManager()?.estimate?.();
    if (!estimate || typeof estimate.usage !== 'number' || typeof estimate.quota !== 'number') {
      return null;
    }
    return { usageBytes: estimate.usage, quotaBytes: estimate.quota };
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}
