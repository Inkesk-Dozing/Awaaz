import { describe, it, expect } from 'vitest';
import { MASK_PRESETS } from '../../src/audio/morph/masks';
import {
  RECIPE_BOUNDS,
  buildRecipeFromMask,
  parseVoiceRecipeJson,
  recipeToMaskPreset,
} from '../../src/shared/presets/recipeSchema';

describe('VoiceRecipe schema validation (recipeSchema.ts)', () => {
  it('round-trips a MaskPreset through VoiceRecipeV1 cleanly', () => {
    const recipe = buildRecipeFromMask(MASK_PRESETS.robot_cyborg, {
      id: 'my-mech',
      name: 'My Mech Voice',
      vtlScale: 1.1,
      outputProfileId: 'punchy',
    });

    const parsed = parseVoiceRecipeJson(JSON.stringify(recipe));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.warnings).toEqual([]);
    expect(parsed.recipe.name).toBe('My Mech Voice');
    expect(parsed.recipe.fxType).toBe('robot');
    expect(parsed.recipe.outputProfileId).toBe('punchy');

    const mask = recipeToMaskPreset(parsed.recipe);
    expect(mask.pitchShift).toBe(MASK_PRESETS.robot_cyborg.pitchShift);
    expect(mask.fxParams?.carrierFreq).toBe(45);
  });

  it('clamps out-of-range numeric parameters and reports warnings', () => {
    const tampered = JSON.stringify({
      version: 1,
      name: 'Extreme Test',
      pitchShift: 99,
      vtlScale: 0.1,
      f1: { freq: -500, gain: 80, q: 0.01 },
      lowPassFreq: 99999,
      fxType: 'robot',
      fxParams: { carrierFreq: 9999, bitDepth: 1 },
    });

    const parsed = parseVoiceRecipeJson(tampered);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.recipe.pitchShift).toBe(RECIPE_BOUNDS.pitchShift.max);
    expect(parsed.recipe.vtlScale).toBe(RECIPE_BOUNDS.vtlScale.min);
    expect(parsed.recipe.f1.freq).toBe(RECIPE_BOUNDS.formantFreq.min);
    expect(parsed.recipe.f1.gain).toBe(RECIPE_BOUNDS.formantGain.max);
    expect(parsed.recipe.lowPassFreq).toBe(RECIPE_BOUNDS.lowPassFreq.max);
    expect(parsed.recipe.fxParams?.carrierFreq).toBe(RECIPE_BOUNDS.carrierFreq.max);
    expect(parsed.recipe.fxParams?.bitDepth).toBe(RECIPE_BOUNDS.bitDepth.min);
    expect(parsed.warnings.length).toBeGreaterThan(0);
  });

  it('rejects invalid JSON, unsupported versions, and missing names', () => {
    expect(parseVoiceRecipeJson('{bad-json').ok).toBe(false);
    expect(parseVoiceRecipeJson('[]').ok).toBe(false);
    expect(parseVoiceRecipeJson(JSON.stringify({ version: 99, name: 'Future' })).ok).toBe(false);
    expect(parseVoiceRecipeJson(JSON.stringify({ version: 1, name: '   ' })).ok).toBe(false);
  });
});
