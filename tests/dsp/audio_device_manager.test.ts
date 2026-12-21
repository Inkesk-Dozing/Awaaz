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
});
