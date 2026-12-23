import { MASK_PRESETS, MaskPreset } from '../../audio/morph/masks';
import { OUTPUT_PROFILES, OutputProfileId } from '../../audio/mastering/targets';

export const PRESET_URL_VERSION = 1;
export const MAX_PRESET_QUERY_LENGTH = 1024;
export const MIN_PITCH_ST = -6;
export const MAX_PITCH_ST = 6;
export const MIN_VTL_SCALE = 0.8;
export const MAX_VTL_SCALE = 1.25;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function buildCustomMask(
  presetId: string,
  pitchShift: number,
  vtlScale: number
): MaskPreset {
  const basePreset = MASK_PRESETS[presetId] || MASK_PRESETS.natural;
  const safePitch = clamp(pitchShift, MIN_PITCH_ST, MAX_PITCH_ST);
  const safeVtl = clamp(vtlScale, MIN_VTL_SCALE, MAX_VTL_SCALE);

  return {
    ...basePreset,
    pitchShift: safePitch,
    f1: { ...basePreset.f1, freq: basePreset.f1.freq * safeVtl },
    f2: { ...basePreset.f2, freq: basePreset.f2.freq * safeVtl },
    f3: { ...basePreset.f3, freq: basePreset.f3.freq * safeVtl },
  };
}

export interface ParsedPresetParams {
  presetId: string;
  pitchShift: number;
  vtlScale: number;
  masterProfileId?: OutputProfileId;
}

export function buildPresetShareQuery(input: {
  presetId: string;
  pitchShift: number;
  vtlScale: number;
  masterProfileId?: OutputProfileId;
}): string {
  const safePreset = MASK_PRESETS[input.presetId] ? input.presetId : 'natural';
  const safePitch = clamp(
    Number.isFinite(input.pitchShift) ? input.pitchShift : 0,
    MIN_PITCH_ST,
    MAX_PITCH_ST
  );
  const safeVtl = clamp(
    Number.isFinite(input.vtlScale) ? input.vtlScale : 1.0,
    MIN_VTL_SCALE,
    MAX_VTL_SCALE
  );

  const params = new URLSearchParams({
    v: String(PRESET_URL_VERSION),
    preset: safePreset,
    pitch: safePitch.toFixed(2),
    vtl: safeVtl.toFixed(2),
  });
  if (input.masterProfileId && input.masterProfileId in OUTPUT_PROFILES) {
    params.set('master', input.masterProfileId);
  }
  return params.toString();
}

export function parsePresetSearchParams(search: string): ParsedPresetParams | null {
  if (!search || search.length > MAX_PRESET_QUERY_LENGTH) return null;
  const params = new URLSearchParams(search);

  const rawVersion = params.get('v');
  if (rawVersion !== null && rawVersion !== String(PRESET_URL_VERSION)) {
    return null;
  }

  const hasAny = params.has('preset') || params.has('pitch') || params.has('vtl');
  if (!hasAny) return null;

  const rawPreset = params.get('preset') ?? 'natural';
  const presetId = MASK_PRESETS[rawPreset] ? rawPreset : 'natural';
  const base = MASK_PRESETS[presetId];

  const rawPitch = params.get('pitch');
  const parsedPitch = rawPitch !== null ? Number(rawPitch) : NaN;
  const pitchShift = Number.isFinite(parsedPitch)
    ? clamp(parsedPitch, MIN_PITCH_ST, MAX_PITCH_ST)
    : clamp(base.pitchShift, MIN_PITCH_ST, MAX_PITCH_ST);

  const rawVtl = params.get('vtl');
  const parsedVtl = rawVtl !== null ? Number(rawVtl) : NaN;
  const vtlScale = Number.isFinite(parsedVtl)
    ? clamp(parsedVtl, MIN_VTL_SCALE, MAX_VTL_SCALE)
    : 1.0;

  const rawMaster = params.get('master');
  const masterProfileId =
    rawMaster && rawMaster in OUTPUT_PROFILES ? (rawMaster as OutputProfileId) : undefined;

  return masterProfileId
    ? { presetId, pitchShift, vtlScale, masterProfileId }
    : { presetId, pitchShift, vtlScale };
}
