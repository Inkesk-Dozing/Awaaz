import { describe, it, expect, vi, afterEach } from 'vitest';
import { decodeAudioBlob, AudioDecodeError } from '../../src/audio/processing/audioDecoder';
import { audioContextManager } from '../../src/audio/core/AudioContextManager';

describe('decodeAudioBlob', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects empty blobs with AudioDecodeError', async () => {
    const empty = new Blob([], { type: 'audio/wav' });
    await expect(decodeAudioBlob(empty)).rejects.toThrow(AudioDecodeError);
  });

  it('rejects oversized blobs before decoding', async () => {
    const big = new Blob([new Uint8Array(1024)], { type: 'audio/wav' });
    await expect(decodeAudioBlob(big, 512)).rejects.toThrow(/exceeds the/);
  });

  it('decodes valid audio blobs via AudioContext.decodeAudioData', async () => {
    const fakeBuffer = { length: 4800, duration: 0.1, sampleRate: 48000 } as AudioBuffer;
    const decodeAudioData = vi.fn(async () => fakeBuffer);
    vi.spyOn(audioContextManager, 'getContext').mockReturnValue({
      decodeAudioData,
    } as unknown as AudioContext);

    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/wav' });
    const result = await decodeAudioBlob(blob);

    expect(result).toBe(fakeBuffer);
    expect(decodeAudioData).toHaveBeenCalledTimes(1);
  });
});
