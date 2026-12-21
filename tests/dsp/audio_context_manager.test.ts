import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AudioContextManager } from '../../src/audio/core/AudioContextManager';

vi.mock('tone', () => ({
  setContext: vi.fn(),
  start: vi.fn(async () => {}),
}));

describe('AudioContextManager', () => {
  const originalAudioContext = globalThis.AudioContext;

  beforeEach(() => {
    class MockAudioContext {
      state: AudioContextState = 'suspended';
      onstatechange: (() => void) | null = null;
      resume = vi.fn(async () => {
        this.state = 'running';
        this.onstatechange?.();
      });
      close = vi.fn(async () => {
        this.state = 'closed';
        this.onstatechange?.();
      });
    }
    (globalThis as unknown as { AudioContext: unknown }).AudioContext = MockAudioContext;
  });

  afterEach(() => {
    (globalThis as unknown as { AudioContext: unknown }).AudioContext = originalAudioContext;
    vi.restoreAllMocks();
  });

  it('creates a single AudioContext across repeated unlock calls', async () => {
    const manager = new AudioContextManager();
    const ctx1 = await manager.unlock();
    const ctx2 = await manager.unlock();

    expect(ctx1).toBe(ctx2);
    expect(manager.isRunning()).toBe(true);
  });

  it('notifies state listeners and supports unsubscribe', async () => {
    const manager = new AudioContextManager();
    const states: AudioContextState[] = [];
    const unsubscribe = manager.onStateChange((state) => states.push(state));

    await manager.unlock();
    unsubscribe();
    await manager.close();

    expect(states).toEqual(['running']);
    expect(manager.getContext()).toBeNull();
    expect(manager.isRunning()).toBe(false);
  });

  it('resumes a suspended context cleanly', async () => {
    const manager = new AudioContextManager();
    const ctx = await manager.unlock();
    (ctx as unknown as { state: AudioContextState }).state = 'suspended';

    const ok = await manager.resume();
    expect(ok).toBe(true);
    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });
});
