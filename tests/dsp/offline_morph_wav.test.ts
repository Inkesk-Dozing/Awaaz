import { describe, it, expect } from 'vitest';
import { encodeAudioBufferToWav } from '../../src/audio/export/wavEncoder';

describe('encodeAudioBufferToWav', () => {
  it('writes valid 44-byte RIFF/WAVE header and clamps 16-bit PCM samples', async () => {
    const left = new Float32Array([0, 0.5, -0.5, 2.0, -2.0]);
    const fakeBuffer = {
      numberOfChannels: 1,
      sampleRate: 48000,
      length: left.length,
      getChannelData: () => left,
    } as unknown as AudioBuffer;

    const wav = encodeAudioBufferToWav(fakeBuffer);
    expect(wav.type).toBe('audio/wav');
    expect(wav.size).toBe(44 + left.length * 2);

    const bytes = new Uint8Array(await wav.arrayBuffer());
    const ascii = (start: number, len: number) =>
      String.fromCharCode(...bytes.slice(start, start + len));

    expect(ascii(0, 4)).toBe('RIFF');
    expect(ascii(8, 4)).toBe('WAVE');
    expect(ascii(12, 4)).toBe('fmt ');
    expect(ascii(36, 4)).toBe('data');

    const view = new DataView(bytes.buffer);
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getInt16(44 + 3 * 2, true)).toBe(32767); // clamped +2.0
    expect(view.getInt16(44 + 4 * 2, true)).toBe(-32768); // clamped -2.0
  });
});
