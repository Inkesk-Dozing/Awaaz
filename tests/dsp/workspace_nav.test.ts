import { describe, it, expect } from 'vitest';
import { WORKSPACES, getWorkspace } from '../../src/app/navigation/workspaces';
import { parseWorkspaceHash, formatWorkspaceHash } from '../../src/app/navigation/router';

describe('Workspace navigation config', () => {
  it('defines all five top-level workspaces with valid default tools', () => {
    const ids = WORKSPACES.map((w) => w.id);
    expect(ids).toEqual(['create', 'studio', 'analyze', 'play', 'library']);

    WORKSPACES.forEach((ws) => {
      expect(ws.tools.length).toBeGreaterThan(0);
      expect(ws.tools.some((t) => t.id === ws.defaultToolId)).toBe(true);
    });
  });

  it('returns the requested workspace from getWorkspace', () => {
    expect(getWorkspace('analyze').label).toBe('Analyze');
    expect(getWorkspace('play').defaultToolId).toBe('soundboard');
  });

  it('parses and formats workspace hash routes with safe fallbacks', () => {
    expect(formatWorkspaceHash('analyze', 'twin')).toBe('#/analyze/twin');
    expect(parseWorkspaceHash('#/analyze/calibration')).toEqual({
      workspaceId: 'analyze',
      toolId: 'calibration',
    });
    expect(parseWorkspaceHash('#/play/unknown_tool')).toEqual({
      workspaceId: 'play',
      toolId: 'soundboard',
    });
    expect(parseWorkspaceHash('#/nonexistent/foo')).toEqual({
      workspaceId: 'studio',
      toolId: 'morph',
    });
  });
});
