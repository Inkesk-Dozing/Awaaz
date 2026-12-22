export type StoreName = 'recordings' | 'recipes' | 'projects' | 'clips';

export const AWAAZ_DB_NAME = 'awaaz-studio';
export const AWAAZ_DB_VERSION = 1;
export const STORE_NAMES: readonly StoreName[] = ['recordings', 'recipes', 'projects', 'clips'];

export interface StoredRecording {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  durationSec?: number;
  createdAt: number;
}

export interface StoredClip {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export interface StoredRecipe {
  id: string;
  name: string;
  data: unknown;
  createdAt: number;
  updatedAt: number;
}

export interface StoredProject {
  id: string;
  name: string;
  data: unknown;
  updatedAt: number;
}

export interface StoreRecordMap {
  recordings: StoredRecording;
  recipes: StoredRecipe;
  projects: StoredProject;
  clips: StoredClip;
}

export class StorageUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageUnavailableError';
  }
}

export class AwaazDb {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly factory: IDBFactory | undefined;

  constructor(factory?: IDBFactory) {
    this.factory = factory ?? (globalThis as unknown as { indexedDB?: IDBFactory }).indexedDB;
  }

  public isAvailable(): boolean {
    return typeof this.factory?.open === 'function';
  }

  private open(): Promise<IDBDatabase> {
    if (!this.factory?.open) {
      return Promise.reject(
        new StorageUnavailableError('IndexedDB is not available in this environment.')
      );
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let req: IDBOpenDBRequest;
      try {
        req = this.factory!.open(AWAAZ_DB_NAME, AWAAZ_DB_VERSION);
      } catch (err) {
        this.dbPromise = null;
        reject(
          new StorageUnavailableError(
            `Failed to open IndexedDB: ${err instanceof Error ? err.message : String(err)}`
          )
        );
        return;
      }

      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORE_NAMES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        this.dbPromise = null;
        reject(
          new StorageUnavailableError(
            `IndexedDB open error: ${req.error?.message ?? 'unknown error'}`
          )
        );
      };
    });

    return this.dbPromise;
  }

  public async put<K extends StoreName>(store: K, record: StoreRecordMap[K]): Promise<void> {
    const db = await this.open();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`Failed to write record to ${store}.`));
      tx.onabort = () => reject(tx.error ?? new Error(`Write aborted on ${store}.`));
    });
  }

  public async get<K extends StoreName>(
    store: K,
    id: string
  ): Promise<StoreRecordMap[K] | null> {
    if (!this.isAvailable()) return null;
    const db = await this.open();
    return new Promise<StoreRecordMap[K] | null>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(id);
      req.onsuccess = () => resolve((req.result as StoreRecordMap[K] | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error(`Failed to read ${id} from ${store}.`));
    });
  }

  public async list<K extends StoreName>(store: K): Promise<StoreRecordMap[K][]> {
    if (!this.isAvailable()) return [];
    const db = await this.open();
    return new Promise<StoreRecordMap[K][]>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => resolve((req.result as StoreRecordMap[K][]) ?? []);
      req.onerror = () => reject(req.error ?? new Error(`Failed to list records in ${store}.`));
    });
  }

  public async remove<K extends StoreName>(store: K, id: string): Promise<void> {
    if (!this.isAvailable()) return;
    const db = await this.open();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`Failed to delete ${id} from ${store}.`));
    });
  }

  public async clear<K extends StoreName>(store: K): Promise<void> {
    if (!this.isAvailable()) return;
    const db = await this.open();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`Failed to clear ${store}.`));
    });
  }

  public async close(): Promise<void> {
    if (!this.dbPromise) return;
    try {
      const db = await this.dbPromise;
      db.close();
    } catch {
      // Ignore failed open during teardown
    } finally {
      this.dbPromise = null;
    }
  }
}

export const awaazDb = new AwaazDb();
