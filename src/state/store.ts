import { create } from 'zustand';
import { VocalBaseline } from '../audio/dsp/baseline';
import { OutputCalibrationProfile } from '../audio/calibration/outputCalibration';
import { OutputProfileId } from '../audio/mastering/targets';
import { loadPreferences, savePreferences } from '../shared/storage/prefs';

const initialPrefs = loadPreferences();

export interface AppState {
  isAudioUnlocked: boolean;
  hasMicPermission: boolean;
  micError: string | null;
  vocalBaseline: VocalBaseline | null;
  outputProfile: OutputCalibrationProfile | null;
  selectedDeviceId: string | null;
  masterProfileId: OutputProfileId;
  storageWarning: string | null;
  setAudioUnlocked: (unlocked: boolean) => void;
  setMicPermission: (granted: boolean) => void;
  setMicError: (error: string | null) => void;
  setVocalBaseline: (baseline: VocalBaseline | null) => void;
  setOutputProfile: (profile: OutputCalibrationProfile | null) => void;
  setSelectedDeviceId: (deviceId: string | null) => void;
  setMasterProfileId: (id: OutputProfileId) => void;
  clearStorageWarning: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  isAudioUnlocked: false,
  hasMicPermission: false,
  micError: null,
  vocalBaseline: null,
  outputProfile: initialPrefs.outputProfile,
  selectedDeviceId: initialPrefs.selectedDeviceId,
  masterProfileId: initialPrefs.masterProfileId,
  storageWarning: null,
  setAudioUnlocked: (unlocked) => set({ isAudioUnlocked: unlocked }),
  setMicPermission: (granted) => set({ hasMicPermission: granted, micError: null }),
  setMicError: (error) => set({ micError: error, hasMicPermission: false }),
  setVocalBaseline: (baseline) => set({ vocalBaseline: baseline }),
  setOutputProfile: (profile) => {
    const res = savePreferences({
      selectedDeviceId: get().selectedDeviceId,
      masterProfileId: get().masterProfileId,
      outputProfile: profile,
    });
    set({ outputProfile: profile, storageWarning: res.ok ? null : (res.error ?? null) });
  },
  setSelectedDeviceId: (deviceId) => {
    const res = savePreferences({
      selectedDeviceId: deviceId,
      masterProfileId: get().masterProfileId,
      outputProfile: get().outputProfile,
    });
    set({ selectedDeviceId: deviceId, storageWarning: res.ok ? null : (res.error ?? null) });
  },
  setMasterProfileId: (id) => {
    const res = savePreferences({
      selectedDeviceId: get().selectedDeviceId,
      masterProfileId: id,
      outputProfile: get().outputProfile,
    });
    set({ masterProfileId: id, storageWarning: res.ok ? null : (res.error ?? null) });
  },
  clearStorageWarning: () => set({ storageWarning: null }),
}));
