import { MaskPreset } from '../morph/masks';
import { createTanhShaper } from '../morph/fx/saturation';
import { RobotFx } from '../morph/fx/robotFx';
import { RadioFx } from '../morph/fx/radioFx';
import { OutputStage } from '../mastering/outputStage';
import { OUTPUT_PROFILES, OutputProfileId } from '../mastering/targets';

/**
 * Renders an AudioBuffer offline through a MaskPreset formant/FX/mastering chain.
 */
export async function renderOfflineMorph(
  input: AudioBuffer,
  preset: MaskPreset,
  outputProfileId: OutputProfileId = 'broadcast'
): Promise<AudioBuffer> {
  const host = globalThis as unknown as { OfflineAudioContext?: typeof OfflineAudioContext };
  const OfflineCtx = host.OfflineAudioContext;
  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext is not supported in this browser.');
  }

  const offlineCtx = new OfflineCtx(input.numberOfChannels, input.length, input.sampleRate);
  const ctx = offlineCtx as unknown as AudioContext;

  const source = offlineCtx.createBufferSource();
  source.buffer = input;
  if (preset.pitchShift !== 0) {
    source.playbackRate.value = Math.pow(2, preset.pitchShift / 12);
  }

  const f1 = offlineCtx.createBiquadFilter();
  f1.type = 'peaking';
  f1.frequency.value = preset.f1.freq;
  f1.gain.value = preset.f1.gain;
  f1.Q.value = preset.f1.q;

  const f2 = offlineCtx.createBiquadFilter();
  f2.type = 'peaking';
  f2.frequency.value = preset.f2.freq;
  f2.gain.value = preset.f2.gain;
  f2.Q.value = preset.f2.q;

  const f3 = offlineCtx.createBiquadFilter();
  f3.type = 'peaking';
  f3.frequency.value = preset.f3.freq;
  f3.gain.value = preset.f3.gain;
  f3.Q.value = preset.f3.q;

  const lp = offlineCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = preset.lowPassFreq;
  lp.Q.value = 0.707;

  const saturator = createTanhShaper(ctx, 1.05, 1);
  const outputStage = new OutputStage(ctx);
  outputStage.applyProfile(OUTPUT_PROFILES[outputProfileId] ?? OUTPUT_PROFILES.broadcast);

  source.connect(f1);
  f1.connect(f2);
  f2.connect(f3);
  f3.connect(lp);

  if (preset.fxType === 'robot') {
    const robot = new RobotFx(ctx, preset.fxParams?.carrierFreq ?? 45, preset.fxParams?.bitDepth ?? 6);
    lp.connect(robot.input);
    robot.output.connect(saturator);
  } else if (preset.fxType === 'radio') {
    const radio = new RadioFx(ctx, preset.fxParams?.bandpassLow ?? 350, preset.fxParams?.bandpassHigh ?? 3000);
    lp.connect(radio.input);
    radio.output.connect(saturator);
  } else {
    lp.connect(saturator);
  }

  saturator.connect(outputStage.input);
  outputStage.output.connect(offlineCtx.destination);

  source.start(0);
  return offlineCtx.startRendering();
}
