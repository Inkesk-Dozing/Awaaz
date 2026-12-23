import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PREFERENCES,
  LEGACY_OUTPUT_PROFILE_KEY,
  PREFS_STORAGE_KEY,
  isQuotaExceededError,
  loadPreferences,
  savePreferences,
} from '../../src/shared/storage/prefs';

function createMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('User preferences storage (prefs.ts)', () => {
  it('round-trips preferences and validates fields', () => {
    const storage = createMemoryStorage();
    const res = savePreferences(
      {
        selectedDeviceId: 'usb-mic-1',
        masterProfileId: 'punchy',
        outputProfile: {
          preGainDb: 2.5,
          makeupGainDb: 1.0,
          peakCeilingDb: -1.0,
          targetRmsDb: -16,
          predictedOutputRmsDb: -16,
        },
      },
      storage
    );

    expect(res).toEqual({ ok: true });
    const loaded = loadPreferences(storage);
    expect(loaded.selectedDeviceId).toBe('usb-mic-1');
    expect(loaded.masterProfileId).toBe('punchy');
    expect(loaded.outputProfile?.preGainDb).toBe(2.5);
  });

  it('migrates legacy outputProfile key and recovers from corrupt JSON', () => {
    const legacyStorage = createMemoryStorage({
      [LEGACY_OUTPUT_PROFILE_KEY]: JSON.stringify({
        preGainDb: -1.5,
        makeupGainDb: 3.0,
        peakCeilingDb: -1.0,
        targetRmsDb: -16,
        predictedOutputRmsDb: -16,
      }),
    });
    const migrated = loadPreferences(legacyStorage);
    expect(migrated.outputProfile?.preGainDb).toBe(-1.5);
    expect(migrated.masterProfileId).toBe('broadcast');

    const corruptStorage = createMemoryStorage({
      [PREFS_STORAGE_KEY]: '{not-valid-json',
    });
    expect(loadPreferences(corruptStorage)).toEqual(DEFAULT_PREFERENCES);
  });

  it('surfaces QuotaExceededError without throwing', () => {
    const quotaStorage = {
      setItem: () => {
        const err = new Error('Storage full');
        err.name = 'QuotaExceededError';
        throw err;
      },
    } as unknown as Storage;

    expect(isQuotaExceededError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isQuotaExceededError({ code: 22 })).toBe(true);
    expect(isQuotaExceededError(new Error('other'))).toBe(false);

    const res = savePreferences(DEFAULT_PREFERENCES, quotaStorage);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/quota exceeded/i);

    const missingRes = savePreferences(DEFAULT_PREFERENCES, null);
    expect(missingRes.ok).toBe(false);
  });
});
