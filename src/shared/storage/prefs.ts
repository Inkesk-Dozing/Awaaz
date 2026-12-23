import { OutputCalibrationProfile } from '../../audio/calibration/outputCalibration';
import { OutputProfileId, OUTPUT_PROFILES } from '../../audio/mastering/targets';

export const PREFS_STORAGE_KEY = 'awaaz.preferences.v1';
export const LEGACY_OUTPUT_PROFILE_KEY = 'awaaz.outputProfile';

export interface UserPreferences {
  selectedDeviceId: string | null;
  masterProfileId: OutputProfileId;
  outputProfile: OutputCalibrationProfile | null;
}

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  selectedDeviceId: null,
  masterProfileId: 'broadcast',
  outputProfile: null,
};

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function isValidOutputProfile(val: unknown): val is OutputCalibrationProfile {
  if (!val || typeof val !== 'object') return false;
  const p = val as Partial<OutputCalibrationProfile>;
  return (
    typeof p.preGainDb === 'number' &&
    Number.isFinite(p.preGainDb) &&
    typeof p.makeupGainDb === 'number' &&
    Number.isFinite(p.makeupGainDb) &&
    typeof p.peakCeilingDb === 'number' &&
    Number.isFinite(p.peakCeilingDb)
  );
}

export function loadPreferences(storage?: Storage | null): UserPreferences {
  const store = storage ?? getSafeStorage();
  if (!store) return { ...DEFAULT_PREFERENCES };

  try {
    const raw = store.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserPreferences>;
      const masterProfileId: OutputProfileId =
        parsed.masterProfileId && parsed.masterProfileId in OUTPUT_PROFILES
          ? parsed.masterProfileId
          : 'broadcast';

      return {
        selectedDeviceId:
          typeof parsed.selectedDeviceId === 'string' && parsed.selectedDeviceId.length > 0
            ? parsed.selectedDeviceId
            : null,
        masterProfileId,
        outputProfile: isValidOutputProfile(parsed.outputProfile) ? parsed.outputProfile : null,
      };
    }

    // Migrate legacy outputProfile key if present
    const legacyRaw = store.getItem(LEGACY_OUTPUT_PROFILE_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      if (isValidOutputProfile(legacyParsed)) {
        return {
          ...DEFAULT_PREFERENCES,
          outputProfile: legacyParsed,
        };
      }
    }
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }

  return { ...DEFAULT_PREFERENCES };
}

export function savePreferences(
  prefs: UserPreferences,
  storage?: Storage | null
): StorageWriteResult {
  const store = storage ?? getSafeStorage();
  if (!store) {
    return { ok: false, error: 'Browser localStorage is unavailable.' };
  }

  try {
    store.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    return { ok: true };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        error: 'Browser storage quota exceeded. Free up space to save preferences.',
      };
    }
    return {
      ok: false,
      error: `Failed to save preferences: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

function getSafeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
