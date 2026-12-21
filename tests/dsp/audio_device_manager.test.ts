import { describe, it, expect, vi, afterEach } from 'vitest';
import { AudioDeviceManager } from '../../src/audio/core/AudioDeviceManager';

describe('AudioDeviceManager', () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('lists audioinput devices with fallback labels', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          enumerateDevices: vi.fn(async () => [
            { kind: 'audioinput', deviceId: 'mic-1', label: 'USB Condenser' },
            { kind: 'audiooutput', deviceId: 'spk-1', label: 'Speakers' },
            { kind: 'audioinput', deviceId: 'mic-2', label: '' },
          ]),
        },
      },
      configurable: true,
    });

    const mgr = new AudioDeviceManager();
    const inputs = await mgr.listAudioInputs();

    expect(inputs).toEqual([
      { deviceId: 'mic-1', label: 'USB Condenser' },
      { deviceId: 'mic-2', label: 'Microphone 1' },
    ]);
  });

  it('subscribes to and cleans up devicechange listeners', async () => {
    const addSpy = vi.fn();
    const removeSpy = vi.fn();
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          enumerateDevices: vi.fn(async () => []),
          addEventListener: addSpy,
          removeEventListener: removeSpy,
        },
      },
      configurable: true,
    });

    const mgr = new AudioDeviceManager();
    const unsub = mgr.subscribeDeviceChanges(() => {});
    expect(addSpy).toHaveBeenCalledWith('devicechange', expect.any(Function));

    unsub();
    expect(removeSpy).toHaveBeenCalledWith('devicechange', expect.any(Function));
  });

  it('fires onTrackEnded only on unexpected track termination, not manual dispose', async () => {
    const { VoiceEngine } = await import('../../src/audio/VoiceEngine');
    const mockTrack = {
      onended: null as (() => void) | null,
      stop: vi.fn(),
      getSettings: () => ({ deviceId: 'mic-1' }),
    };
    const mockStream = {
      getAudioTracks: () => [mockTrack],
      getTracks: () => [mockTrack],
    };

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia: vi.fn(async () => mockStream),
        },
      },
      configurable: true,
    });

    const engine = new VoiceEngine();
    // Stub private setupAnalysisPipeline so we don't need a full Web Audio graph in Node
    (engine as unknown as { setupAnalysisPipeline: () => void }).setupAnalysisPipeline = vi.fn();
    (engine as unknown as { unlockAudioContext: () => Promise<void> }).unlockAudioContext = vi.fn(async () => {});
    Object.defineProperty(engine, 'ctx', { get: () => ({}), configurable: true });

    const endedSpy = vi.fn();
    engine.onTrackEnded(endedSpy);

    await engine.acquireMicrophone();
    expect(typeof mockTrack.onended).toBe('function');

    // Simulate hardware unplug
    mockTrack.onended?.();
    expect(endedSpy).toHaveBeenCalledTimes(1);

    // Re-acquire then manually dispose should clear onended without firing endedSpy again
    await engine.acquireMicrophone();
    engine.dispose();
    expect(mockTrack.onended).toBeNull();
    expect(endedSpy).toHaveBeenCalledTimes(1);
  });
});
