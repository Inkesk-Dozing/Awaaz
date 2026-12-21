import React, { useState, useCallback, useEffect } from 'react';
import { voiceEngine } from './audio/VoiceEngine';
import { useAppStore } from './state/store';
import { DevWaveformVisualizer } from './ui/components/DevWaveformVisualizer';
import { LegalDisclaimers } from './ui/components/LegalDisclaimers';
import { ResilienceManager } from './ui/components/ResilienceManager';
import { StudioPage } from './ui/pages/StudioPage';
import { CalibrationPage } from './ui/pages/CalibrationPage';
import { DisguisePage } from './ui/pages/DisguisePage';
import { WorkspaceNav } from './app/navigation/WorkspaceNav';
import { WorkspaceId, getWorkspace } from './app/navigation/workspaces';

export const App: React.FC = () => {
  const { hasMicPermission, micError, setAudioUnlocked, setMicPermission, setMicError } = useAppStore();
  const [isInitializing, setIsInitializing] = useState(false);
  const [needsAudioResume, setNeedsAudioResume] = useState(false);
  const [micDisconnected, setMicDisconnected] = useState(false);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('studio');
  const [activeToolId, setActiveToolId] = useState<string>('morph');

  const handleSelectWorkspace = (id: WorkspaceId) => {
    setActiveWorkspace(id);
    setActiveToolId(getWorkspace(id).defaultToolId);
  };

  useEffect(() => {
    return voiceEngine.onTrackEnded(() => {
      setMicDisconnected(true);
    });
  }, []);

  const handleReconnectMic = async () => {
    try {
      await voiceEngine.acquireMicrophone();
      setMicDisconnected(false);
      setMicPermission(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleVisibilityVisible = useCallback(async () => {
    if (!hasMicPermission) return;
    const running = await voiceEngine.resumeAudioContext();
    setAudioUnlocked(running);
    setNeedsAudioResume(!running);
  }, [hasMicPermission, setAudioUnlocked]);

  const handleManualResume = async () => {
    const running = await voiceEngine.resumeAudioContext();
    setAudioUnlocked(running);
    setNeedsAudioResume(!running);
  };

  const handleMicrophoneRevoked = useCallback(() => {
    setMicError('Microphone permission was revoked. Please re-enable it in your browser.');
  }, [setMicError]);

  const handleStartAudio = async () => {
    setIsInitializing(true);
    try {
      await voiceEngine.unlockAudioContext();
      setAudioUnlocked(true);
      await voiceEngine.acquireMicrophone();
      setMicPermission(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsInitializing(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#020617',
      color: '#f8fafc',
      fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      padding: '2rem 1rem'
    }}>
      <header style={{ textAlign: 'center', maxWidth: '720px', marginBottom: '1.5rem' }}>
        <h1 style={{
          fontSize: '2.5rem',
          fontWeight: 800,
          background: 'linear-gradient(to right, #38bdf8, #818cf8, #c084fc)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          margin: 0
        }}>
          Awaaz
        </h1>
        <p style={{ color: '#94a3b8', fontSize: '0.95rem', marginTop: '0.5rem', lineHeight: 1.5 }}>
          Browser-Native Voice Changer Studio & P2P Polygraph Arena. Zero servers hear your voice.
        </p>
      </header>

      <main style={{
        width: '100%',
        maxWidth: '720px',
        backgroundColor: '#0b1329',
        border: '1px solid #1e293b',
        borderRadius: '16px',
        padding: '1.75rem',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)'
      }}>
        {!hasMicPermission ? (
          <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
            <p style={{ color: '#cbd5e1', marginBottom: '1.5rem', fontSize: '1.05rem' }}>
              Click below to unlock Web Audio and grant microphone access.
            </p>
            <button
              onClick={handleStartAudio}
              disabled={isInitializing}
              style={{
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                padding: '0.85rem 2rem',
                fontSize: '1rem',
                fontWeight: 600,
                borderRadius: '8px',
                cursor: isInitializing ? 'not-allowed' : 'pointer',
                transition: 'background-color 0.2s',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)'
              }}
            >
              {isInitializing ? 'Connecting Audio...' : 'Start Audio Pipeline'}
            </button>
            {micError && (
              <div style={{ marginTop: '1.5rem', padding: '0.75rem', backgroundColor: '#450a0a', border: '1px solid #991b1b', borderRadius: '8px', color: '#fca5a5', fontSize: '0.9rem' }}>
                {micError}
              </div>
            )}
          </div>
        ) : (
          <div>
            {/* Audio Engine Status Bar */}
            {micDisconnected && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                borderRadius: '10px',
                backgroundColor: '#450a0a',
                border: '1px solid #dc2626',
                color: '#fecaca',
                fontSize: '0.85rem',
              }}>
                <span>Microphone disconnected. Reconnect or switch input device to continue.</span>
                <button
                  onClick={() => void handleReconnectMic()}
                  style={{
                    background: '#dc2626',
                    border: 'none',
                    color: '#fff',
                    padding: '0.4rem 0.9rem',
                    borderRadius: '6px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Reconnect Mic
                </button>
              </div>
            )}
            {needsAudioResume && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                borderRadius: '10px',
                backgroundColor: '#451a03',
                border: '1px solid #d97706',
                color: '#fde68a',
                fontSize: '0.85rem',
              }}>
                <span>AudioContext suspended by browser after backgrounding. Tap to resume.</span>
                <button
                  onClick={handleManualResume}
                  style={{
                    background: '#d97706',
                    border: 'none',
                    color: '#fff',
                    padding: '0.4rem 0.9rem',
                    borderRadius: '6px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Resume Audio
                </button>
              </div>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.75rem', marginBottom: '0.85rem', borderBottom: '1px solid #1e293b', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#22c55e', marginRight: '8px' }}></span>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#f1f5f9' }}>Audio Engine Running</span>
              </div>
            </div>

            <WorkspaceNav
              activeWorkspace={activeWorkspace}
              activeToolId={activeToolId}
              onSelectWorkspace={handleSelectWorkspace}
              onSelectTool={setActiveToolId}
            />

            {/* Input Live Waveform */}
            <DevWaveformVisualizer />

            {/* Active Workspace View */}
            {activeWorkspace === 'studio' && activeToolId === 'morph' && <StudioPage />}
            {activeWorkspace === 'studio' && activeToolId === 'disguise' && <DisguisePage />}
            {activeWorkspace === 'analyze' && activeToolId === 'calibration' && <CalibrationPage />}
            {!(
              (activeWorkspace === 'studio' && (activeToolId === 'morph' || activeToolId === 'disguise')) ||
              (activeWorkspace === 'analyze' && activeToolId === 'calibration')
            ) && (
              <div style={{
                marginTop: '1.25rem',
                padding: '1.5rem',
                borderRadius: '12px',
                backgroundColor: '#090d16',
                border: '1px solid #1e293b',
                color: '#cbd5e1',
              }}>
                <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.1rem', color: '#38bdf8' }}>
                  {getWorkspace(activeWorkspace).tools.find((t) => t.id === activeToolId)?.label ?? 'Workspace Tool'}
                </h2>
                <p style={{ margin: 0, fontSize: '0.88rem', color: '#94a3b8' }}>
                  {getWorkspace(activeWorkspace).tools.find((t) => t.id === activeToolId)?.description}
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <LegalDisclaimers />
      <ResilienceManager
        onVisibilityVisible={handleVisibilityVisible}
        onMicrophoneRevoked={handleMicrophoneRevoked}
      />
    </div>
  );
};
