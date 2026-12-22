import { describe, it, expect } from 'vitest';
import { AwaazDb, STORE_NAMES, StorageUnavailableError } from '../../src/shared/storage/awaazDb';

function createMemoryIdbFactory(): IDBFactory {
  const stores = new Map<string, Map<string, unknown>>();

  const makeReq = <T>(exec: (setResult: (val: T) => void) => void): IDBRequest<T> => {
    const req = {
      result: undefined as unknown as T,
      error: null,
      onsuccess: null as ((ev: Event) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
    };
    queueMicrotask(() => {
      exec((val) => {
        req.result = val;
      });
      req.onsuccess?.({} as Event);
    });
    return req as unknown as IDBRequest<T>;
  };

  const fakeDb = {
    objectStoreNames: {
      contains: (name: string) => stores.has(name),
    },
    createObjectStore: (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      return {};
    },
    close: () => {},
    onversionchange: null,
    transaction: (storeName: string) => {
      const tx = {
        error: null,
        oncomplete: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onabort: null as (() => void) | null,
        objectStore: (name: string) => {
          const map = stores.get(name) ?? new Map<string, unknown>();
          return {
            put: (record: { id: string }) => {
              map.set(record.id, record);
              queueMicrotask(() => tx.oncomplete?.());
            },
            get: (id: string) => makeReq((set) => set(map.get(id))),
            getAll: () => makeReq((set) => set(Array.from(map.values()))),
            delete: (id: string) => {
              map.delete(id);
              queueMicrotask(() => tx.oncomplete?.());
            },
            clear: () => {
              map.clear();
              queueMicrotask(() => tx.oncomplete?.());
            },
          };
        },
      };
      void storeName;
      return tx;
    },
  };

  return {
    open: () => {
      const req = {
        result: fakeDb,
        error: null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}

describe('AwaazDb', () => {
  it('initializes all four object stores and round-trips records', async () => {
    const db = new AwaazDb(createMemoryIdbFactory());
    expect(db.isAvailable()).toBe(true);

    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' });
    await db.put('recordings', {
      id: 'rec-1',
      name: 'Take 1',
      mimeType: 'audio/wav',
      blob,
      durationSec: 1.5,
      createdAt: 1000,
    });

    const fetched = await db.get('recordings', 'rec-1');
    expect(fetched?.name).toBe('Take 1');
    expect(fetched?.blob.size).toBe(3);

    const all = await db.list('recordings');
    expect(all).toHaveLength(1);

    await db.remove('recordings', 'rec-1');
    expect(await db.get('recordings', 'rec-1')).toBeNull();
    await db.close();
  });

  it('supports clear across recipe and project stores', async () => {
    const db = new AwaazDb(createMemoryIdbFactory());
    for (const name of STORE_NAMES) {
      expect(await db.list(name)).toEqual([]);
    }

    await db.put('recipes', {
      id: 'r-1',
      name: 'Warm Radio',
      data: { pitchShift: -1 },
      createdAt: 100,
      updatedAt: 100,
    });
    expect(await db.list('recipes')).toHaveLength(1);

    await db.clear('recipes');
    expect(await db.list('recipes')).toEqual([]);
  });

  it('degrades gracefully when indexedDB is unavailable', async () => {
    const db = new AwaazDb(undefined);
    expect(db.isAvailable()).toBe(false);
    expect(await db.get('recordings', 'missing')).toBeNull();
    expect(await db.list('projects')).toEqual([]);
    await expect(db.remove('clips', 'c-1')).resolves.toBeUndefined();
    await expect(db.clear('recipes')).resolves.toBeUndefined();

    await expect(
      db.put('projects', { id: 'p-1', name: 'Demo', data: {}, updatedAt: 1 })
    ).rejects.toThrow(StorageUnavailableError);
  });
});
