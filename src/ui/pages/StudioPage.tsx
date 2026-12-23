import React, { useState, useEffect, useRef } from 'react';
import { useAppStore } from '../../state/store';
import { voiceEngine } from '../../audio/VoiceEngine';
import { audioDeviceManager, AudioInputDevice } from '../../audio/core/AudioDeviceManager';
import { audioRecorder } from '../../audio/recorder';
import { MASK_PRESETS } from '../../audio/morph/masks';
import {
  OUTPUT_PROFILES,
  OutputProfileId,
} from '../../audio/mastering/targets';
import { peakDbfs } from '../../audio/mastering/metering';
import { setupStudioHotkeys, DEFAULT_HOTKEYS } from '../studio/hotkeys';
import { buildCustomMask, parsePresetSearchParams } from '../studio/presetUrl';
import { decodeAudioBlob } from '../../audio/processing/audioDecoder';
import { renderOfflineMorph } from '../../audio/processing/offlineMorph';
import { encodeAudioBufferToWav } from '../../audio/export/wavEncoder';
import { awaazDb } from '../../shared/storage/awaazDb';
import {
  VoiceRecipeV1,
  buildRecipeFromMask,
  parseVoiceRecipeJson,
  recipeToMaskPreset,
} from '../../shared/presets/recipeSchema';

export const StudioPage: React.FC = () => {
  const { outputProfile } = useAppStore();
  const initialParams = useRef(parsePresetSearchParams(typeof window !== 'undefined' ? window.location.search : ''));
  const [activePresetId, setActivePresetId] = useState<string>(initialParams.current?.presetId ?? 'natural');
  const [manualPitch, setManualPitch] = useState<number>(initialParams.current?.pitchShift ?? 0);
  const [vtlScale, setVtlScale] = useState<number>(initialParams.current?.vtlScale ?? 1.0); // 0.8x to 1.25x
  const [isMonitoring, setIsMonitoring] = useState<boolean>(false);
  const [showHeadphoneWarning, setShowHeadphoneWarning] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState<boolean>(false);
  const [masterProfile, setMasterProfile] = useState<OutputProfileId>(voiceEngine.getOutputProfileId());
  const [preGainDb, setPreGainDb] = useState<number>(voiceEngine.getPreGainDb());
  const [makeupGainDb, setMakeupGainDb] = useState<number>(voiceEngine.getMasterMakeupGain());
  const [inputPeakDb, setInputPeakDb] = useState<number>(-60);
  const [outputPeakDb, setOutputPeakDb] = useState<number>(-60);
  const [isClipping, setIsClipping] = useState<boolean>(false);
  const [inputDevices, setInputDevices] = useState<AudioInputDevice[]>([]);

  // Poll input/output peak levels for gain staging & clip indicator
  useEffect(() => {
    let rafId: number | null = null;
    const inBuf = new Float32Array(2048);
    const outBuf = new Float32Array(2048);

    const tick = () => {
      const preAnalyser = voiceEngine.getPreMorphAnalyser();
      const outAnalyser = voiceEngine.getOutputAnalyser();
      if (preAnalyser) {
        preAnalyser.getFloatTimeDomainData(inBuf);
        setInputPeakDb(Math.max(-60, peakDbfs(inBuf)));
      }
      if (outAnalyser) {
        outAnalyser.getFloatTimeDomainData(outBuf);
        const outDb = Math.max(-60, peakDbfs(outBuf));
        setOutputPeakDb(outDb);
        if (outDb >= -0.3) {
          setIsClipping(true);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    audioDeviceManager.getSelectedDeviceId() ?? ''
  );
  const [studioMode, setStudioMode] = useState<'mic' | 'file'>('mic');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [decodedFileBuffer, setDecodedFileBuffer] = useState<AudioBuffer | null>(null);
  const [morphedFileUrl, setMorphedFileUrl] = useState<string | null>(null);
  const [isRenderingFile, setIsRenderingFile] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [savedRecipes, setSavedRecipes] = useState<VoiceRecipeV1[]>([]);
  const [recipeNameInput, setRecipeNameInput] = useState<string>('');
  const [recipeFeedback, setRecipeFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void awaazDb
      .list('recipes')
      .then((records) => {
        const parsed = records
          .map((r) => parseVoiceRecipeJson(r.data))
          .filter((res): res is { ok: true; recipe: VoiceRecipeV1; warnings: string[] } => res.ok)
          .map((res) => res.recipe);
        setSavedRecipes(parsed);
      })
      .catch(() => {
        // IndexedDB unavailable in restricted environments
      });
  }, []);

  const handleSaveRecipe = async () => {
    const customMask = buildCustomMask(activePresetId, manualPitch, vtlScale);
    const label = recipeNameInput.trim() || `${customMask.name} Custom`;
    const recipe = buildRecipeFromMask(customMask, {
      name: label,
      vtlScale,
      outputProfileId: masterProfile,
    });
    try {
      await awaazDb.put('recipes', {
        id: recipe.id,
        name: recipe.name,
        data: recipe,
        createdAt: recipe.createdAt,
        updatedAt: recipe.createdAt,
      });
      setSavedRecipes((prev) => [recipe, ...prev]);
      setRecipeNameInput('');
      setRecipeFeedback({ type: 'ok', text: `Saved "${recipe.name}" to Library.` });
    } catch (err) {
      setRecipeFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save recipe to IndexedDB.',
      });
    }
  };

  const handleExportRecipeJson = () => {
    const customMask = buildCustomMask(activePresetId, manualPitch, vtlScale);
    const recipe = buildRecipeFromMask(customMask, {
      name: recipeNameInput.trim() || `${customMask.name} Recipe`,
      vtlScale,
      outputProfileId: masterProfile,
    });
    const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.awaaz-recipe.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyRecipe = (recipe: VoiceRecipeV1) => {
    const mask = recipeToMaskPreset(recipe);
    setActivePresetId(recipe.basePresetId);
    setManualPitch(recipe.pitchShift);
    setVtlScale(recipe.vtlScale);
    setMasterProfile(recipe.outputProfileId);
    voiceEngine.setCustomMask(mask);
    voiceEngine.setOutputProfile(recipe.outputProfileId);
  };

  const handleImportRecipeJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVoiceRecipeJson(text);
      if (!parsed.ok) {
        setRecipeFeedback({ type: 'err', text: parsed.error });
        return;
      }
      applyRecipe(parsed.recipe);
      if (awaazDb.isAvailable()) {
        await awaazDb.put('recipes', {
          id: parsed.recipe.id,
          name: parsed.recipe.name,
          data: parsed.recipe,
          createdAt: parsed.recipe.createdAt,
          updatedAt: Date.now(),
        });
        setSavedRecipes((prev) => [parsed.recipe, ...prev.filter((r) => r.id !== parsed.recipe.id)]);
      }
      if (parsed.warnings.length > 0) {
        setRecipeFeedback({
          type: 'warn',
          text: `Imported "${parsed.recipe.name}" with clamped fields: ${parsed.warnings.join(', ')}`,
        });
      } else {
        setRecipeFeedback({ type: 'ok', text: `Imported "${parsed.recipe.name}".` });
      }
    } catch (err) {
      setRecipeFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to read recipe JSON file.',
      });
    }
  };

  useEffect(() => {
    return () => {
      audioRecorder.revokeUrl(morphedFileUrl);
    };
  }, [morphedFileUrl]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    setIsRenderingFile(true);
    try {
      const decoded = await decodeAudioBlob(file);
      setUploadedFileName(file.name);
      setDecodedFileBuffer(decoded);
      const mask = buildCustomMask(activePresetId, manualPitch, vtlScale);
      const rendered = await renderOfflineMorph(decoded, mask, masterProfile);
      const wavBlob = encodeAudioBufferToWav(rendered);
      setMorphedFileUrl(URL.createObjectURL(wavBlob));
    } catch (err) {
      setFileError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRenderingFile(false);
    }
  };

  const handleRenderFileWithCurrentMask = async () => {
    if (!decodedFileBuffer) return;
    setFileError(null);
    setIsRenderingFile(true);
    try {
      const mask = buildCustomMask(activePresetId, manualPitch, vtlScale);
      const rendered = await renderOfflineMorph(decodedFileBuffer, mask, masterProfile);
      const wavBlob = encodeAudioBufferToWav(rendered);
      setMorphedFileUrl(URL.createObjectURL(wavBlob));
    } catch (err) {
      setFileError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRenderingFile(false);
    }
  };

  // Load audio input devices & subscribe to hardware changes
  useEffect(() => {
    let active = true;
    void audioDeviceManager.listAudioInputs().then((devices) => {
      if (active) setInputDevices(devices);
    });
    const unsubscribe = audioDeviceManager.subscribeDeviceChanges((devices) => {
      if (active) setInputDevices(devices);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleDeviceChange = async (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    audioDeviceManager.setSelectedDeviceId(deviceId || null);
    try {
      await voiceEngine.acquireMicrophone(deviceId || undefined);
      voiceEngine.setMask(activePresetId);
    } catch (err) {
      console.error('Failed to switch microphone:', err);
    }
  };

  // Apply hydrated URL preset on mount & setup hotkey listener
  useEffect(() => {
    if (initialParams.current) {
      const { presetId, pitchShift, vtlScale: initialVtl } = initialParams.current;
      voiceEngine.setCustomMask(buildCustomMask(presetId, pitchShift, initialVtl));
    }

    const cleanup = setupStudioHotkeys((presetId) => {
      handleSelectPreset(presetId);
    });
    return cleanup;
  }, []);

  // Revoke object URL on change or unmount to avoid blob memory leaks
  useEffect(() => {
    return () => {
      audioRecorder.revokeUrl(recordedAudioUrl);
    };
  }, [recordedAudioUrl]);

  const handleSelectPreset = (presetId: string) => {
    setActivePresetId(presetId);
    const preset = MASK_PRESETS[presetId];
    if (preset) {
      setManualPitch(preset.pitchShift);
      setVtlScale(1.0);
      voiceEngine.setMask(presetId);
    }
  };

  const handlePitchChange = (pitch: number) => {
    setManualPitch(pitch);
    voiceEngine.setCustomMask(buildCustomMask(activePresetId, pitch, vtlScale));
  };

  const handleVtlChange = (scale: number) => {
    setVtlScale(scale);
    voiceEngine.setCustomMask(buildCustomMask(activePresetId, manualPitch, scale));
  };

  const handleMasterProfileChange = (id: OutputProfileId) => {
    setMasterProfile(id);
    voiceEngine.setOutputProfile(id);
    // Re-apply saved calibration gains on top of the new compressor character.
    if (outputProfile) {
      voiceEngine.applyOutputCalibration(outputProfile);
    }
  };

  const handleToggleMonitoring = () => {
    if (!isMonitoring) {
      setShowHeadphoneWarning(true);
    } else {
      voiceEngine.setLocalMonitoring(false);
      setIsMonitoring(false);
    }
  };

  const confirmMonitoring = () => {
    setShowHeadphoneWarning(false);
    voiceEngine.setLocalMonitoring(true, 0.5);
    setIsMonitoring(true);
  };

  const handleToggleRecord = async () => {
    if (isRecording) {
      try {
        const { url } = await audioRecorder.stopRecording();
        setRecordedAudioUrl(url);
      } catch (err) {
        console.error('Failed to stop recording:', err);
      } finally {
        setIsRecording(false);
      }
    } else {
      const morphedStream = voiceEngine.getMorphedStream();
      if (!morphedStream) {
        alert('Please enable microphone in main studio before recording.');
        return;
      }
      audioRecorder.startRecording(morphedStream);
      setIsRecording(true);
      setRecordedAudioUrl(null);
    }
  };

  const handleSharePreset = () => {
    const params = new URLSearchParams({
      preset: activePresetId,
      pitch: manualPitch.toString(),
      vtl: vtlScale.toString(),
    });
    const shareUrl = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setShareSuccess(true);
      setTimeout(() => setShareSuccess(false), 2000);
    });
  };


  return (
    <div
      style={{
        maxWidth: '720px',
        width: '100%',
        backgroundColor: '#090d16',
        border: '1px solid #1e293b',
        borderRadius: '16px',
        padding: '1.75rem',
        color: '#f8fafc',
        fontFamily: 'Inter, system-ui, sans-serif',
        boxSizing: 'border-box',
        marginTop: '1.5rem',
      }}
    >
      {/* Studio Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid #1e293b',
          paddingBottom: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#38bdf8' }}>
            Voice Changer Studio
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
            Real-time pitch shifting, formant VTL scaling, hotkey triggers & export
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: '#0f172a', borderRadius: '8px', border: '1px solid #334155', padding: '0.15rem' }}>
            <button
              type="button"
              onClick={() => setStudioMode('mic')}
              style={{
                background: studioMode === 'mic' ? '#0284c7' : 'transparent',
                color: studioMode === 'mic' ? '#fff' : '#94a3b8',
                border: 'none',
                borderRadius: '6px',
                padding: '0.35rem 0.7rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Live Mic
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('file')}
              style={{
                background: studioMode === 'file' ? '#0284c7' : 'transparent',
                color: studioMode === 'file' ? '#fff' : '#94a3b8',
                border: 'none',
                borderRadius: '6px',
                padding: '0.35rem 0.7rem',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Upload File
            </button>
          </div>
          {studioMode === 'mic' && inputDevices.length > 0 && (
            <select
              aria-label="Microphone Input Device"
              value={selectedDeviceId}
              onChange={(e) => void handleDeviceChange(e.target.value)}
              style={{
                background: '#0f172a',
                border: '1px solid #334155',
                color: '#e2e8f0',
                borderRadius: '8px',
                padding: '0.45rem 0.65rem',
                fontSize: '0.8rem',
                maxWidth: '190px',
              }}
            >
              {inputDevices.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.label}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={handleSharePreset}
            style={{
              background: shareSuccess ? '#16a34a' : '#1e293b',
              border: '1px solid #334155',
              color: '#fff',
              borderRadius: '8px',
              padding: '0.45rem 0.85rem',
              fontSize: '0.8rem',
              cursor: 'pointer',
              transition: 'background 0.2s',
            }}
          >
            {shareSuccess ? '✓ Copied URL!' : '🔗 Share Preset'}
          </button>
        </div>
      </div>

      {/* Uploaded File Morphing Panel */}
      {studioMode === 'file' && (
        <div
          style={{
            background: '#0f172a',
            borderRadius: '10px',
            border: '1px solid #1e293b',
            padding: '1rem',
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.82rem', color: '#cbd5e1', fontWeight: 600 }}>
              Upload Audio (WAV, MP3, WebM, OGG):
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => void handleFileUpload(e.target.files?.[0])}
                style={{ display: 'block', marginTop: '0.4rem', fontSize: '0.8rem', color: '#94a3b8' }}
              />
            </label>
            {decodedFileBuffer && (
              <button
                type="button"
                disabled={isRenderingFile}
                onClick={() => void handleRenderFileWithCurrentMask()}
                style={{
                  background: '#0284c7',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '8px',
                  padding: '0.5rem 0.9rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: isRenderingFile ? 'not-allowed' : 'pointer',
                }}
              >
                {isRenderingFile ? 'Rendering...' : 'Re-render with Active Mask'}
              </button>
            )}
          </div>

          {fileError && (
            <div style={{ marginTop: '0.75rem', color: '#fca5a5', fontSize: '0.82rem' }}>
              {fileError}
            </div>
          )}

          {morphedFileUrl && (
            <div style={{ marginTop: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <audio controls src={morphedFileUrl} style={{ flex: 1, minWidth: '220px' }} />
              <a
                href={morphedFileUrl}
                download={`awaaz-${uploadedFileName ? uploadedFileName.replace(/\.[^.]+$/, '') : 'morphed'}.wav`}
                style={{
                  background: '#16a34a',
                  color: '#fff',
                  textDecoration: 'none',
                  borderRadius: '8px',
                  padding: '0.5rem 0.9rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                Download WAV
              </a>
            </div>
          )}
        </div>
      )}

      {/* Preset Category Audition Grid */}
      <div style={{ marginBottom: '1.5rem' }}>
        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.75rem' }}>
          PRESET AUDITION TILES (HOTKEYS 1–9)
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
            gap: '0.65rem',
          }}
        >
          {Object.values(MASK_PRESETS).map((preset) => {
            const hotkey = DEFAULT_HOTKEYS.find((h) => h.presetId === preset.id);
            const isSelected = activePresetId === preset.id;

            return (
              <button
                key={preset.id}
                onClick={() => handleSelectPreset(preset.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  padding: '0.75rem',
                  borderRadius: '10px',
                  backgroundColor: isSelected ? '#0284c7' : '#0f172a',
                  border: `1px solid ${isSelected ? '#38bdf8' : '#1e293b'}`,
                  color: isSelected ? '#ffffff' : '#e2e8f0',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: '0.7rem', color: isSelected ? '#bae6fd' : '#64748b' }}>
                    {preset.category.toUpperCase()}
                  </span>
                  {hotkey && (
                    <span
                      style={{
                        fontSize: '0.65rem',
                        background: isSelected ? '#0369a1' : '#1e293b',
                        padding: '0.1rem 0.35rem',
                        borderRadius: '4px',
                        fontFamily: 'monospace',
                      }}
                    >
                      [{hotkey.key}]
                    </span>
                  )}
                </div>
                <strong style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
                  {preset.name}
                </strong>
                <span style={{ fontSize: '0.7rem', color: isSelected ? '#e0f2fe' : '#94a3b8', marginTop: '0.2rem' }}>
                  {preset.pitchShift > 0 ? `+${preset.pitchShift} ST` : `${preset.pitchShift} ST`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Manual Overrides: Pitch & VTL Scaling */}
      <div
        style={{
          background: '#0f172a',
          borderRadius: '10px',
          border: '1px solid #1e293b',
          padding: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.85rem' }}>
          MANUAL DSP OVERRIDES
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8' }}>
              <span>Pitch Shift (Semitones)</span>
              <strong style={{ color: '#38bdf8' }}>{manualPitch > 0 ? `+${manualPitch.toFixed(1)}` : manualPitch.toFixed(1)} ST</strong>
            </div>
            <input
              type="range"
              min="-6"
              max="6"
              step="0.1"
              value={manualPitch}
              onChange={(e) => handlePitchChange(parseFloat(e.target.value))}
              style={{ width: '100%', marginTop: '0.4rem', cursor: 'pointer' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8' }}>
              <span>Formant VTL Scale</span>
              <strong style={{ color: '#38bdf8' }}>{vtlScale.toFixed(2)}x</strong>
            </div>
            <input
              type="range"
              min="0.8"
              max="1.25"
              step="0.01"
              value={vtlScale}
              onChange={(e) => handleVtlChange(parseFloat(e.target.value))}
              style={{ width: '100%', marginTop: '0.4rem', cursor: 'pointer' }}
            />
          </div>
        </div>

        {/* Mastering / output profile (broadcast-style) */}
        <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #1e293b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#cbd5e1' }}>
              OUTPUT MASTERING PROFILE
            </div>
            {outputProfile && (
              <div style={{ fontSize: '0.68rem', color: '#4ade80', fontFamily: 'monospace' }}>
                cal: pre {outputProfile.preGainDb >= 0 ? '+' : ''}{outputProfile.preGainDb} dB · makeup{' '}
                {outputProfile.makeupGainDb >= 0 ? '+' : ''}{outputProfile.makeupGainDb} dB
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {(Object.keys(OUTPUT_PROFILES) as OutputProfileId[]).map((id) => {
              const p = OUTPUT_PROFILES[id];
              const selected = masterProfile === id;
              return (
                <button
                  key={id}
                  onClick={() => handleMasterProfileChange(id)}
                  style={{
                    background: selected ? '#0284c7' : '#0f172a',
                    border: `1px solid ${selected ? '#38bdf8' : '#1e293b'}`,
                    color: selected ? '#fff' : '#e2e8f0',
                    borderRadius: '8px',
                    padding: '0.45rem 0.9rem',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                  title={`${p.targetOutputRmsDb} dBFS RMS · peak ≤ ${p.peakCeilingDb} dBFS · ratio ${p.compressorRatio}:1`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.7rem', color: '#64748b' }}>
            Compressor + soft-clip limiter on the morph path. Run{' '}
            <strong style={{ color: '#94a3b8' }}>Calibrate Output Level</strong> on the Calibration
            page for mic-specific gain staging.
          </p>

          {/* Input Pre-Gain, Output Trim & Live Clip Meter */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginTop: '1rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8' }}>
                <span>Input Pre-Gain</span>
                <strong style={{ color: '#38bdf8' }}>{preGainDb >= 0 ? `+${preGainDb.toFixed(1)}` : preGainDb.toFixed(1)} dB</strong>
              </div>
              <input
                type="range"
                aria-label="Input Pre-Gain"
                min="-12"
                max="18"
                step="0.5"
                value={preGainDb}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setPreGainDb(val);
                  voiceEngine.setPreGainDb(val);
                }}
                style={{ width: '100%', marginTop: '0.4rem', cursor: 'pointer' }}
              />
              <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '0.2rem', fontFamily: 'monospace' }}>
                In Peak: {inputPeakDb.toFixed(1)} dBFS
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#94a3b8' }}>
                <span>Output Makeup Trim</span>
                <strong style={{ color: '#38bdf8' }}>{makeupGainDb >= 0 ? `+${makeupGainDb.toFixed(1)}` : makeupGainDb.toFixed(1)} dB</strong>
              </div>
              <input
                type="range"
                aria-label="Output Makeup Trim"
                min="-12"
                max="12"
                step="0.5"
                value={makeupGainDb}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setMakeupGainDb(val);
                  voiceEngine.setMasterMakeupGain(val);
                }}
                style={{ width: '100%', marginTop: '0.4rem', cursor: 'pointer' }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.68rem', color: '#64748b', fontFamily: 'monospace' }}>
                  Out Peak: {outputPeakDb.toFixed(1)} dBFS
                </span>
                <button
                  type="button"
                  onClick={() => setIsClipping(false)}
                  title="Click to reset clip indicator"
                  style={{
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    padding: '0.1rem 0.45rem',
                    borderRadius: '4px',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: isClipping ? '#dc2626' : '#1e293b',
                    color: isClipping ? '#ffffff' : '#64748b',
                  }}
                >
                  {isClipping ? 'CLIP' : 'SAFE'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Voice Recipes: Save, Export & Import JSON */}
      <div
        style={{
          background: '#0f172a',
          borderRadius: '10px',
          border: '1px solid #1e293b',
          padding: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.65rem' }}>
          VOICE RECIPES (SAVE / JSON IMPORT & EXPORT)
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Recipe name..."
            value={recipeNameInput}
            onChange={(e) => setRecipeNameInput(e.target.value)}
            style={{
              flex: '1 1 160px',
              background: '#090d16',
              border: '1px solid #334155',
              color: '#f8fafc',
              borderRadius: '6px',
              padding: '0.4rem 0.65rem',
              fontSize: '0.8rem',
            }}
          />
          <button
            type="button"
            onClick={() => void handleSaveRecipe()}
            style={{
              background: '#0284c7',
              border: 'none',
              color: '#fff',
              borderRadius: '6px',
              padding: '0.42rem 0.8rem',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Save Recipe
          </button>
          <button
            type="button"
            onClick={handleExportRecipeJson}
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#e2e8f0',
              borderRadius: '6px',
              padding: '0.42rem 0.8rem',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Export JSON
          </button>
          <label
            style={{
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#e2e8f0',
              borderRadius: '6px',
              padding: '0.42rem 0.8rem',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Import JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                void handleImportRecipeJson(e.target.files?.[0]);
                e.target.value = '';
              }}
              style={{ display: 'none' }}
            />
          </label>
        </div>

        {recipeFeedback && (
          <div
            style={{
              marginTop: '0.6rem',
              fontSize: '0.78rem',
              color:
                recipeFeedback.type === 'err'
                  ? '#fca5a5'
                  : recipeFeedback.type === 'warn'
                    ? '#fde68a'
                    : '#86efac',
            }}
          >
            {recipeFeedback.text}
          </div>
        )}

        {savedRecipes.length > 0 && (
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
            {savedRecipes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => applyRecipe(r)}
                style={{
                  background: '#090d16',
                  border: '1px solid #334155',
                  color: '#cbd5e1',
                  borderRadius: '6px',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Monitoring & Recording Toolbar */}
      {/* Dedicated Audio Output Monitoring & Recording Console */}
      <div
        style={{
          background: 'linear-gradient(180deg, #0f172a 0%, #080e1e 100%)',
          borderRadius: '12px',
          border: `1px solid ${isMonitoring ? '#059669' : '#1e293b'}`,
          padding: '1.25rem',
          boxShadow: isMonitoring ? '0 0 20px rgba(16, 185, 129, 0.15)' : 'none',
          transition: 'all 0.3s ease',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  display: 'inline-block',
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  backgroundColor: isMonitoring ? '#10b981' : '#64748b',
                  boxShadow: isMonitoring ? '0 0 10px #10b981' : 'none',
                }}
              />
              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#f8fafc' }}>
                AUDIO OUTPUT STATUS: {isMonitoring ? 'LIVE MONITORING ACTIVE' : 'MUTED (STANDBY)'}
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>
              {isMonitoring
                ? 'Your morphed voice is streaming directly to your headphones in real time.'
                : 'Turn on monitoring below to hear your pitch and formants.'}
            </p>
          </div>

          {/* Large Primary Toggle */}
          <button
            onClick={handleToggleMonitoring}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1.4rem',
              borderRadius: '10px',
              backgroundColor: isMonitoring ? '#dc2626' : '#10b981',
              border: 'none',
              color: '#ffffff',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: isMonitoring ? '0 4px 14px rgba(220, 38, 38, 0.4)' : '0 4px 14px rgba(16, 185, 129, 0.4)',
              transition: 'all 0.2s ease',
            }}
          >
            <span>{isMonitoring ? '🔇 Mute Audio Monitor' : '🎧 Listen to Morphed Output'}</span>
          </button>
        </div>

        {/* Volume & Recording Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#040711',
            borderRadius: '8px',
            padding: '0.75rem 1rem',
            border: '1px solid #1e293b',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          {/* Active Preset Tag */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#cbd5e1' }}>
            <span>Active Mask:</span>
            <span
              style={{
                background: '#0284c7',
                color: '#fff',
                padding: '0.2rem 0.6rem',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.75rem',
              }}
            >
              {MASK_PRESETS[activePresetId]?.name || 'Natural'}
            </span>
            <span style={{ color: '#38bdf8', fontFamily: 'monospace' }}>
              ({manualPitch > 0 ? `+${manualPitch.toFixed(1)}` : manualPitch.toFixed(1)} ST)
            </span>
            <span
              style={{
                background: '#1e293b',
                color: '#94a3b8',
                padding: '0.2rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.7rem',
                fontFamily: 'monospace',
                marginLeft: '0.5rem',
              }}
            >
              DSP: C++ WASM
            </span>
          </div>

          {/* Master Output Makeup & Broadcast Limiter Trim */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.75rem', color: '#94a3b8' }}>
            <span>Master Level:</span>
            <input
              type="range"
              min="-6"
              max="12"
              step="0.5"
              defaultValue="3.5"
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                voiceEngine.setMasterMakeupGain(val);
              }}
              style={{ width: '80px', accentColor: '#38bdf8' }}
              title="Master Broadcast Makeup Gain (dB)"
            />
            <span style={{ color: '#10b981', fontWeight: 600, fontSize: '0.7rem' }}>
              -1 dBFS Clamped
            </span>
          </div>

          {/* Recording Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              onClick={handleToggleRecord}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 1rem',
                borderRadius: '8px',
                backgroundColor: isRecording ? '#dc2626' : '#1e293b',
                border: `1px solid ${isRecording ? '#ef4444' : '#334155'}`,
                color: '#fff',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: isRecording ? '0 0 12px rgba(239, 68, 68, 0.6)' : 'none',
              }}
            >
              <span>{isRecording ? '⏹' : '⏺'}</span>
              <span>{isRecording ? 'Stop Recording' : 'Record Snippet'}</span>
            </button>

            {recordedAudioUrl && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <audio controls src={recordedAudioUrl} style={{ height: '30px', width: '180px' }} />
                <a
                  href={recordedAudioUrl}
                  download={`awaaz-morphed-${activePresetId}-${Date.now()}.webm`}
                  style={{
                    backgroundColor: '#0284c7',
                    color: '#fff',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    textDecoration: 'none',
                    fontWeight: 600,
                  }}
                >
                  ⬇ Save
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Headphone Confirmation Dialog */}
      {showHeadphoneWarning && (
        <div
          role="alertdialog"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(2, 6, 23, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            style={{
              maxWidth: '420px',
              backgroundColor: '#0f172a',
              border: '1px solid #eab308',
              borderRadius: '12px',
              padding: '1.5rem',
              color: '#f8fafc',
            }}
          >
            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>🎧⚠</div>
            <h3 style={{ margin: '0 0 0.5rem', color: '#facc15' }}>Headphones Strongly Recommended</h3>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', lineHeight: 1.5, margin: '0 0 1rem' }}>
              Enabling local audio monitor loopback through laptop or external speakers can cause
              severe acoustic feedback howl. Please ensure headphones are connected before proceeding.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                onClick={() => setShowHeadphoneWarning(false)}
                style={{
                  background: '#1e293b',
                  border: 'none',
                  color: '#94a3b8',
                  padding: '0.4rem 0.85rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmMonitoring}
                style={{
                  background: '#ca8a04',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 600,
                  padding: '0.4rem 0.85rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                }}
              >
                I Am Wearing Headphones
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
