import Dexie, { type Table } from "dexie";

export type SyncItemStatus = "pending" | "synced" | "conflict";

export interface OfflineAttendanceQueueItem {
  clientSyncId: string;
  ownerOpenId?: string;
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  date: string;
  exitDate?: string;
  entryTime: string | null;
  exitTime: string | null;
  observations: string;
  status: SyncItemStatus;
  error?: string;
  createdAt: string;
}

interface UserCacheEntry<T = unknown> {
  key: string;
  data: T;
  savedAt: string;
}

class LogisticsOfflineDatabase extends Dexie {
  syncQueue!: Table<OfflineAttendanceQueueItem, string>;
  userCache!: Table<UserCacheEntry, string>;

  constructor() {
    super("logistics_control_offline");
    this.version(1).stores({
      syncQueue: "clientSyncId, status, date, employeeCode",
      userCache: "key, savedAt",
    });
    this.version(2).stores({
      syncQueue: "clientSyncId, ownerOpenId, status, date, employeeCode",
      userCache: "key, savedAt",
    });
  }
}

const offlineDb = new LogisticsOfflineDatabase();

export async function enqueueAttendanceOffline(item: OfflineAttendanceQueueItem): Promise<void> {
  await offlineDb.syncQueue.put(item);
}

export async function discardOfflineAttendance(clientSyncId: string, ownerOpenId: string): Promise<void> {
  await offlineDb.transaction("rw", offlineDb.syncQueue, async () => {
    const item = await offlineDb.syncQueue.get(clientSyncId);
    if (!item || item.ownerOpenId !== ownerOpenId || item.status === "synced") {
      throw new Error("El pendiente ya no está disponible.");
    }
    await offlineDb.syncQueue.delete(clientSyncId);
  });
}

export async function listOfflineQueue(ownerOpenId?: string): Promise<OfflineAttendanceQueueItem[]> {
  try {
    const items = await offlineDb.syncQueue.toArray();
    if (!ownerOpenId) return [];
    return items.filter((item) => item.ownerOpenId === ownerOpenId);
  } catch {
    return [];
  }
}

export async function updateOfflineQueueStatus(
  clientSyncId: string,
  status: SyncItemStatus,
  error?: string,
): Promise<void> {
  await offlineDb.syncQueue.update(clientSyncId, { status, error });
}

export async function saveUserScopedCache<T>(userScopeKey: string, data: T): Promise<void> {
  try {
    await offlineDb.userCache.put({ key: userScopeKey, data, savedAt: new Date().toISOString() });
  } catch {
    // Private browsing or a disabled IndexedDB should not interrupt online use.
  }
}

export async function loadUserScopedCache<T>(
  userScopeKey: string,
): Promise<{ data: T; savedAt: string } | null> {
  try {
    const entry = await offlineDb.userCache.get(userScopeKey);
    return entry ? { data: entry.data as T, savedAt: entry.savedAt } : null;
  } catch {
    return null;
  }
}

export async function clearUserScopedCache(): Promise<void> {
  try {
    await offlineDb.userCache.clear();
  } catch {
    // Ignore IndexedDB errors during logout cleanup.
  }
}
