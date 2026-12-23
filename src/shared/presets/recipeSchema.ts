import { FormantBand, MaskPreset, MASK_PRESETS } from '../../audio/morph/masks';
import { OutputProfileId, OUTPUT_PROFILES } from '../../audio/mastering/targets';

export const RECIPE_SCHEMA_VERSION = 1;

export const RECIPE_BOUNDS = {
  pitchShift: { min: -6, max: 6 },
  vtlScale: { min: 0.8, max: 1.25 },
  formantFreq: { min: 80, max: 12000 },
  formantGain: { min: -24, max: 24 },
  formantQ: { min: 0.3, max: 18 },
  lowPassFreq: { min: 400, max: 20000 },
  carrierFreq: { min: 10, max: 500 },
  bitDepth: { min: 2, max: 16 },
  bandpassLow: { min: 80, max: 8000 },
  bandpassHigh: { min: 200, max: 16000 },
} as const;

export interface VoiceRecipeV1 {
  version: 1;
  id: string;
  name: string;
  basePresetId: string;
  pitchShift: number;
  vtlScale: number;
  f1: FormantBand;
  f2: FormantBand;
  f3: FormantBand;
  lowPassFreq: number;
  fxType: 'none' | 'robot' | 'radio';
  fxParams?: MaskPreset['fxParams'];
  outputProfileId: OutputProfileId;
  createdAt: number;
}

export type RecipeParseResult =
  | { ok: true; recipe: VoiceRecipeV1; warnings: string[] }
  | { ok: false; error: string };

function clampNum(val: unknown, fallback: number, min: number, max: number, label: string, warnings: string[]): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  if (val < min || val > max) {
    warnings.push(`${label} clamped to [${min}, ${max}]`);
    return Math.max(min, Math.min(max, val));
  }
  return val;
}

function parseBand(
  raw: unknown,
  fallback: FormantBand,
  label: string,
  warnings: string[]
): FormantBand {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const b = raw as Partial<FormantBand>;
  return {
    freq: clampNum(b.freq, fallback.freq, RECIPE_BOUNDS.formantFreq.min, RECIPE_BOUNDS.formantFreq.max, `${label}.freq`, warnings),
    gain: clampNum(b.gain, fallback.gain, RECIPE_BOUNDS.formantGain.min, RECIPE_BOUNDS.formantGain.max, `${label}.gain`, warnings),
    q: clampNum(b.q, fallback.q, RECIPE_BOUNDS.formantQ.min, RECIPE_BOUNDS.formantQ.max, `${label}.q`, warnings),
  };
}

export function buildRecipeFromMask(
  preset: MaskPreset,
  options?: { id?: string; name?: string; vtlScale?: number; outputProfileId?: OutputProfileId }
): VoiceRecipeV1 {
  const warnings: string[] = [];
  const vtlScale = clampNum(
    options?.vtlScale ?? 1.0,
    1.0,
    RECIPE_BOUNDS.vtlScale.min,
    RECIPE_BOUNDS.vtlScale.max,
    'vtlScale',
    warnings
  );

  return {
    version: RECIPE_SCHEMA_VERSION,
    id: options?.id?.trim() || `recipe-${Date.now()}`,
    name: options?.name?.trim() || preset.name,
    basePresetId: MASK_PRESETS[preset.id] ? preset.id : 'natural',
    pitchShift: clampNum(
      preset.pitchShift,
      0,
      RECIPE_BOUNDS.pitchShift.min,
      RECIPE_BOUNDS.pitchShift.max,
      'pitchShift',
      warnings
    ),
    vtlScale,
    f1: { ...preset.f1 },
    f2: { ...preset.f2 },
    f3: { ...preset.f3 },
    lowPassFreq: clampNum(
      preset.lowPassFreq,
      12000,
      RECIPE_BOUNDS.lowPassFreq.min,
      RECIPE_BOUNDS.lowPassFreq.max,
      'lowPassFreq',
      warnings
    ),
    fxType: preset.fxType ?? 'none',
    fxParams: preset.fxParams ? { ...preset.fxParams } : undefined,
    outputProfileId:
      options?.outputProfileId && options.outputProfileId in OUTPUT_PROFILES
        ? options.outputProfileId
        : 'broadcast',
    createdAt: Date.now(),
  };
}

export function recipeToMaskPreset(recipe: VoiceRecipeV1): MaskPreset {
  const base = MASK_PRESETS[recipe.basePresetId] ?? MASK_PRESETS.natural;
  return {
    id: recipe.id,
    name: recipe.name,
    category: base.category,
    pitchShift: recipe.pitchShift,
    f1: { ...recipe.f1 },
    f2: { ...recipe.f2 },
    f3: { ...recipe.f3 },
    lowPassFreq: recipe.lowPassFreq,
    fxType: recipe.fxType,
    fxParams: recipe.fxParams ? { ...recipe.fxParams } : undefined,
  };
}

export function parseVoiceRecipeJson(raw: string | unknown): RecipeParseResult {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 64 * 1024) {
      return { ok: false, error: 'Recipe JSON exceeds maximum allowed size (64 KB).' };
    }
    try {
      obj = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax.' };
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'Recipe must be a JSON object.' };
  }

  const data = obj as Record<string, unknown>;
  const warnings: string[] = [];

  // Accept v1 or legacy unversioned MaskPreset-shaped objects
  if (data.version !== undefined && data.version !== RECIPE_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported recipe version: ${String(data.version)}.` };
  }

  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 64) : '';
  if (!name) {
    return { ok: false, error: 'Recipe is missing a valid name.' };
  }

  const rawBaseId = typeof data.basePresetId === 'string' ? data.basePresetId : typeof data.id === 'string' ? data.id : 'natural';
  const basePresetId = MASK_PRESETS[rawBaseId] ? rawBaseId : 'natural';
  const base = MASK_PRESETS[basePresetId];

  const fxType: 'none' | 'robot' | 'radio' =
    data.fxType === 'robot' || data.fxType === 'radio' || data.fxType === 'none'
      ? data.fxType
      : 'none';

  const outputProfileId: OutputProfileId =
    typeof data.outputProfileId === 'string' && data.outputProfileId in OUTPUT_PROFILES
      ? (data.outputProfileId as OutputProfileId)
      : 'broadcast';

  let fxParams: MaskPreset['fxParams'];
  if (data.fxParams && typeof data.fxParams === 'object') {
    const fp = data.fxParams as Record<string, unknown>;
    fxParams = {
      carrierFreq:
        fp.carrierFreq !== undefined
          ? clampNum(fp.carrierFreq, 45, RECIPE_BOUNDS.carrierFreq.min, RECIPE_BOUNDS.carrierFreq.max, 'fxParams.carrierFreq', warnings)
          : undefined,
      bitDepth:
        fp.bitDepth !== undefined
          ? Math.round(clampNum(fp.bitDepth, 6, RECIPE_BOUNDS.bitDepth.min, RECIPE_BOUNDS.bitDepth.max, 'fxParams.bitDepth', warnings))
          : undefined,
      bandpassLow:
        fp.bandpassLow !== undefined
          ? clampNum(fp.bandpassLow, 350, RECIPE_BOUNDS.bandpassLow.min, RECIPE_BOUNDS.bandpassLow.max, 'fxParams.bandpassLow', warnings)
          : undefined,
      bandpassHigh:
        fp.bandpassHigh !== undefined
          ? clampNum(fp.bandpassHigh, 3000, RECIPE_BOUNDS.bandpassHigh.min, RECIPE_BOUNDS.bandpassHigh.max, 'fxParams.bandpassHigh', warnings)
          : undefined,
    };
  }

  const recipe: VoiceRecipeV1 = {
    version: RECIPE_SCHEMA_VERSION,
    id: typeof data.id === 'string' && data.id.trim() ? data.id.trim().slice(0, 64) : `imported-${Date.now()}`,
    name,
    basePresetId,
    pitchShift: clampNum(data.pitchShift, base.pitchShift, RECIPE_BOUNDS.pitchShift.min, RECIPE_BOUNDS.pitchShift.max, 'pitchShift', warnings),
    vtlScale: clampNum(data.vtlScale, 1.0, RECIPE_BOUNDS.vtlScale.min, RECIPE_BOUNDS.vtlScale.max, 'vtlScale', warnings),
    f1: parseBand(data.f1, base.f1, 'f1', warnings),
    f2: parseBand(data.f2, base.f2, 'f2', warnings),
    f3: parseBand(data.f3, base.f3, 'f3', warnings),
    lowPassFreq: clampNum(data.lowPassFreq, base.lowPassFreq, RECIPE_BOUNDS.lowPassFreq.min, RECIPE_BOUNDS.lowPassFreq.max, 'lowPassFreq', warnings),
    fxType,
    fxParams,
    outputProfileId,
    createdAt: typeof data.createdAt === 'number' && Number.isFinite(data.createdAt) ? data.createdAt : Date.now(),
  };

  return { ok: true, recipe, warnings };
}
