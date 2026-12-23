import { describe, it, expect, vi } from 'vitest';
import { DEFAULT_HOTKEYS } from '../../src/ui/studio/hotkeys';
import { MASK_PRESETS } from '../../src/audio/morph/masks';
import { buildCustomMask, buildPresetShareQuery, parsePresetSearchParams } from '../../src/ui/studio/presetUrl';
import { AudioRecorder } from '../../src/audio/recorder';

describe('Studio Hotkeys & Presets (Issue #11)', () => {
  it('maps numbers 1 through 9 to valid mask presets', () => {
    expect(DEFAULT_HOTKEYS.length).toBe(9);
    DEFAULT_HOTKEYS.forEach((mapping) => {
      expect(MASK_PRESETS[mapping.presetId]).toBeDefined();
      expect(typeof mapping.key).toBe('string');
      expect(typeof mapping.label).toBe('string');
    });
  });

  it('validates VTL formant scaling frequency calculation', () => {
    const natural = MASK_PRESETS.natural;
    const vtlScale = 1.15; // Shift formants upward (shorter vocal tract)
    const scaledF1 = natural.f1.freq * vtlScale;
    const scaledF2 = natural.f2.freq * vtlScale;

    expect(scaledF1).toBe(600 * 1.15);
    expect(scaledF2).toBe(1600 * 1.15);
  });

  it('preserves VTL scaling when pitch changes in buildCustomMask', () => {
    const modified = buildCustomMask('natural', 4, 0.85);
    expect(modified.pitchShift).toBe(4);
    expect(modified.f1.freq).toBeCloseTo(MASK_PRESETS.natural.f1.freq * 0.85);
    expect(modified.f2.freq).toBeCloseTo(MASK_PRESETS.natural.f2.freq * 0.85);
    expect(modified.f3.freq).toBeCloseTo(MASK_PRESETS.natural.f3.freq * 0.85);
  });

  it('hydrates and clamps shared preset URL query parameters', () => {
    expect(parsePresetSearchParams('')).toBeNull();
    expect(parsePresetSearchParams('?foo=bar')).toBeNull();

    const valid = parsePresetSearchParams('?preset=robot_cyborg&pitch=2.5&vtl=1.12');
    expect(valid).toEqual({
      presetId: 'robot_cyborg',
      pitchShift: 2.5,
      vtlScale: 1.12,
    });

    const clamped = parsePresetSearchParams('?preset=unknown_id&pitch=99&vtl=0.1');
    expect(clamped).toEqual({
      presetId: 'natural',
      pitchShift: 6,
      vtlScale: 0.8,
    });
  });

  it('revokes recorded blob URLs safely', () => {
    const recorder = new AudioRecorder();
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    recorder.revokeUrl(null);
    expect(revokeSpy).not.toHaveBeenCalled();

    recorder.revokeUrl('blob:https://awaaz.local/123');
    expect(revokeSpy).toHaveBeenCalledWith('blob:https://awaaz.local/123');
    revokeSpy.mockRestore();
  });

  it('hardens versioned share URLs and rejects oversized or unsupported versions', () => {
    const query = buildPresetShareQuery({
      presetId: 'robot_cyborg',
      pitchShift: 12,
      vtlScale: 0.2,
      masterProfileId: 'punchy',
    });
    expect(parsePresetSearchParams(`?${query}`)).toEqual({
      presetId: 'robot_cyborg',
      pitchShift: 6,
      vtlScale: 0.8,
      masterProfileId: 'punchy',
    });

    expect(parsePresetSearchParams('?v=99&preset=natural')).toBeNull();
    expect(parsePresetSearchParams(`?preset=natural&pad=${'a'.repeat(1100)}`)).toBeNull();
  });
});
