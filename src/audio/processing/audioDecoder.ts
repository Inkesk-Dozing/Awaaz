import { audioContextManager } from '../core/AudioContextManager';

export const DEFAULT_MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB

export class AudioDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AudioDecodeError';
  }
}

export async function decodeAudioBlob(
  blob: Blob,
  maxBytes: number = DEFAULT_MAX_AUDIO_BYTES
): Promise<AudioBuffer> {
  if (blob.size === 0) {
    throw new AudioDecodeError('Audio file is empty.');
  }
  if (blob.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new AudioDecodeError(`Audio file exceeds the ${maxMb} MB limit.`);
  }

  const ctx = audioContextManager.getContext() ?? (await audioContextManager.unlock());
  const arrayBuffer = await blob.arrayBuffer();

  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer);
  } catch (err) {
    throw new AudioDecodeError(
      `Unsupported or corrupted audio format: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!decoded || decoded.length === 0 || decoded.duration <= 0) {
    throw new AudioDecodeError('Decoded audio contains no playable samples.');
  }

  return decoded;
}
