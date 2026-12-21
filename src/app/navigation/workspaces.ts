export type WorkspaceId = 'create' | 'studio' | 'analyze' | 'play' | 'library';

export interface WorkspaceTool {
  id: string;
  label: string;
  implemented: boolean;
  description: string;
}

export interface WorkspaceConfig {
  id: WorkspaceId;
  label: string;
  defaultToolId: string;
  tools: WorkspaceTool[];
}

export const WORKSPACES: WorkspaceConfig[] = [
  {
    id: 'create',
    label: 'Create',
    defaultToolId: 'tts',
    tools: [
      { id: 'tts', label: 'Voice Generator', implemented: false, description: 'Local Kokoro-82M text-to-speech synthesis.' },
      { id: 'translate', label: 'Voice Translation', implemented: false, description: 'Speech-to-speech translation pipeline.' },
    ],
  },
  {
    id: 'studio',
    label: 'Studio',
    defaultToolId: 'morph',
    tools: [
      { id: 'morph', label: 'Voice Morph', implemented: true, description: 'Real-time pitch, formant, FX, and mastering.' },
      { id: 'disguise', label: 'Disguise Carousel', implemented: true, description: 'Audition and lock in a voice mask.' },
      { id: 'playground', label: 'Playground', implemented: false, description: 'Compare voice effects side by side on sample clips.' },
      { id: 'enhance', label: 'Enhancement', implemented: false, description: 'Noise reduction, silence trimming, and EQ.' },
      { id: 'timeline', label: 'Timeline', implemented: false, description: 'Multitrack audio editing and mixdown.' },
      { id: 'podcast', label: 'Podcast Studio', implemented: false, description: 'Multi-speaker recording and episode export.' },
    ],
  },
  {
    id: 'analyze',
    label: 'Analyze',
    defaultToolId: 'calibration',
    tools: [
      { id: 'calibration', label: 'Calibration', implemented: true, description: 'Baseline vocal telemetry and output gain calibration.' },
      { id: 'twin', label: 'Voice Twin', implemented: false, description: 'Acoustic profile matching and recipe synthesis.' },
      { id: 'compare', label: 'Comparison Lab', implemented: false, description: 'Compare pitch, formants, and spectrum across two clips.' },
      { id: 'prosody', label: 'Prosody & Stress', implemented: false, description: 'Pitch contour, speaking rate, and vocal stability.' },
      { id: 'stt', label: 'Speech-to-Text', implemented: false, description: 'Local Whisper transcription with SRT/VTT export.' },
    ],
  },
  {
    id: 'play',
    label: 'Play',
    defaultToolId: 'soundboard',
    tools: [
      { id: 'soundboard', label: 'Soundboard', implemented: false, description: 'Custom sound pads with keyboard shortcuts.' },
      { id: 'arena', label: 'P2P Arena', implemented: false, description: 'Multiplayer WebRTC voice party game and polygraph HUD.' },
    ],
  },
  {
    id: 'library',
    label: 'Library',
    defaultToolId: 'assets',
    tools: [
      { id: 'assets', label: 'Saved Assets', implemented: false, description: 'Recordings, Voice Recipes, presets, and projects.' },
    ],
  },
];

export function getWorkspace(id: WorkspaceId): WorkspaceConfig {
  return WORKSPACES.find((w) => w.id === id) ?? WORKSPACES[1];
}
