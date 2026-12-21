import * as Tone from 'tone';

type StateListener = (state: AudioContextState) => void;

/**
 * Owns the single shared Web Audio AudioContext and Tone.js context binding
 * across all Awaaz workspaces (Studio, Playground, Soundboard, Timeline).
 */
export class AudioContextManager {
  private ctx: AudioContext | null = null;
  private isUnlocked: boolean = false;
  private listeners: Set<StateListener> = new Set();

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public isRunning(): boolean {
    return this.isUnlocked && this.ctx?.state === 'running';
  }

  public onStateChange(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async unlock(): Promise<AudioContext> {
    if (!this.ctx || this.ctx.state === 'closed') {
      const host = globalThis as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const AudioCtx = host.AudioContext || host.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx.onstatechange = () => {
        if (!this.ctx) return;
        const current = this.ctx.state;
        this.listeners.forEach((cb) => cb(current));
      };
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    try {
      Tone.setContext(this.ctx);
      await Tone.start();
    } catch {
      // Tone.start throws if already started or in headless test environments
    }

    this.isUnlocked = true;
    return this.ctx;
  }

  public async resume(): Promise<boolean> {
    if (!this.ctx || this.ctx.state === 'closed') return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    return this.ctx.state === 'running';
  }

  public async close(): Promise<void> {
    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.onstatechange = null;
      await this.ctx.close();
    }
    this.ctx = null;
    this.isUnlocked = false;
  }
}

export const audioContextManager = new AudioContextManager();
