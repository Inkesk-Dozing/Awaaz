import { WorkspaceId, WORKSPACES, getWorkspace } from './workspaces';

export interface WorkspaceRoute {
  workspaceId: WorkspaceId;
  toolId: string;
}

export function formatWorkspaceHash(workspaceId: WorkspaceId, toolId: string): string {
  return `#/${workspaceId}/${toolId}`;
}

export function parseWorkspaceHash(hash: string): WorkspaceRoute {
  const cleaned = hash.replace(/^#\/?/, '').split('?')[0];
  const [rawWs, rawTool] = cleaned.split('/').filter(Boolean);

  const validWs = WORKSPACES.find((w) => w.id === rawWs);
  if (!validWs) {
    const fallback = getWorkspace('studio');
    return { workspaceId: fallback.id, toolId: fallback.defaultToolId };
  }

  const validTool = validWs.tools.find((t) => t.id === rawTool);
  return {
    workspaceId: validWs.id,
    toolId: validTool ? validTool.id : validWs.defaultToolId,
  };
}
