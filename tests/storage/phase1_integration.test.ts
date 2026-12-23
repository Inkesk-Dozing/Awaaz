import { describe, it, expect, vi, afterEach } from 'vitest';
import { MASK_PRESETS } from '../../src/audio/morph/masks';
import { encodeAudioBufferToWav } from '../../src/audio/export/wavEncoder';
import { AwaazDb } from '../../src/shared/storage/awaazDb';
import {
  buildRecipeFromMask,
  parseVoiceRecipeJson,
  recipeToMaskPreset,
} from '../../src/shared/presets/recipeSchema';
import {
  buildCustomMask,
  buildPresetShareQuery,
  parsePresetSearchParams,
} from '../../src/ui/studio/presetUrl';

function createMemoryIdb(): IDBFactory {
  const stores = new Map<string, Map<string, unknown>>();
  const makeReq = <T>(exec: (set: (v: T) => void) => void): IDBRequest<T> => {
    const req = {
      result: undefined as unknown as T,
      error: null,
      onsuccess: null as ((ev: Event) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
    };
    queueMicrotask(() => {
      exec((v) => {
        req.result = v;
      });
      req.onsuccess?.({} as Event);
    });
    return req as unknown as IDBRequest<T>;
  };

  const db = {
    objectStoreNames: { contains: (n: string) => stores.has(n) },
    createObjectStore: (n: string) => {
      if (!stores.has(n)) stores.set(n, new Map());
      return {};
    },
    close: () => {},
    onversionchange: null,
    transaction: () => {
      const tx = {
        error: null,
        oncomplete: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onabort: null as (() => void) | null,
        objectStore: (n: string) => {
          const map = stores.get(n) ?? new Map<string, unknown>();
          return {
            put: (r: { id: string }) => {
              map.set(r.id, r);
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
      return tx;
    },
  };

  return {
    open: () => {
      const req = {
        result: db,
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

describe('Phase 1 integration: recipes, share URLs, IndexedDB, and WAV export', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persists a VoiceRecipe in AwaazDb, restores it to MaskPreset, and exports WAV', async () => {
    const db = new AwaazDb(createMemoryIdb());
    const custom = buildCustomMask('female_morph', 3.2, 1.12);
    const recipe = buildRecipeFromMask(custom, {
      id: 'int-recipe-1',
      name: 'Bright Host',
      vtlScale: 1.12,
      outputProfileId: 'broadcast',
    });

    await db.put('recipes', {
      id: recipe.id,
      name: recipe.name,
      data: recipe,
      createdAt: recipe.createdAt,
      updatedAt: recipe.createdAt,
    });

    const loaded = await db.get('recipes', 'int-recipe-1');
    expect(loaded).not.toBeNull();

    const parsed = parseVoiceRecipeJson(loaded!.data);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const restoredMask = recipeToMaskPreset(parsed.recipe);
    expect(restoredMask.pitchShift).toBe(3.2);
    expect(restoredMask.f1.freq).toBeCloseTo(MASK_PRESETS.female_morph.f1.freq * 1.12);

    const samples = new Float32Array([0.1, -0.1, 0.25, -0.25]);
    const wav = encodeAudioBufferToWav({
      numberOfChannels: 1,
      sampleRate: 48000,
      length: samples.length,
      getChannelData: () => samples,
    } as unknown as AudioBuffer);
    expect(wav.size).toBe(44 + samples.length * 2);
  });

  it('round-trips Studio share URL query through buildCustomMask', () => {
    const query = buildPresetShareQuery({
      presetId: 'male_morph',
      pitchShift: -3.5,
      vtlScale: 0.9,
      masterProfileId: 'clean',
    });
    const parsed = parsePresetSearchParams(`?${query}`);
    expect(parsed).not.toBeNull();
    if (!parsed) return;

    const mask = buildCustomMask(parsed.presetId, parsed.pitchShift, parsed.vtlScale);
    expect(mask.pitchShift).toBe(-3.5);
    expect(mask.f1.freq).toBeCloseTo(MASK_PRESETS.male_morph.f1.freq * 0.9);
  });
});
