export interface AudioInputDevice {
  deviceId: string;
  label: string;
}

type DeviceChangeListener = (devices: AudioInputDevice[]) => void;

/**
 * Manages microphone enumeration and devicechange subscriptions.
 */
export class AudioDeviceManager {
  private selectedDeviceId: string | null = null;

  public getSelectedDeviceId(): string | null {
    return this.selectedDeviceId;
  }

  public setSelectedDeviceId(deviceId: string | null): void {
    this.selectedDeviceId = deviceId;
  }

  public async listAudioInputs(): Promise<AudioInputDevice[]> {
    const mediaDevices = globalThis.navigator?.mediaDevices;
    if (!mediaDevices?.enumerateDevices) return [];

    const all = await mediaDevices.enumerateDevices();
    let fallbackIndex = 1;
    return all
      .filter((d) => d.kind === 'audioinput')
      .map((d) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${fallbackIndex++}`,
      }));
  }

  public subscribeDeviceChanges(listener: DeviceChangeListener): () => void {
    const mediaDevices = globalThis.navigator?.mediaDevices;
    if (!mediaDevices?.addEventListener) {
      return () => {};
    }

    const handler = () => {
      void this.listAudioInputs().then(listener);
    };

    mediaDevices.addEventListener('devicechange', handler);
    return () => {
      mediaDevices.removeEventListener('devicechange', handler);
    };
  }
}

export const audioDeviceManager = new AudioDeviceManager();
