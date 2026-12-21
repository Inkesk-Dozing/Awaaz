import React from 'react';
import { WORKSPACES, WorkspaceId, getWorkspace } from './workspaces';

export interface WorkspaceNavProps {
  activeWorkspace: WorkspaceId;
  activeToolId: string;
  onSelectWorkspace: (id: WorkspaceId) => void;
  onSelectTool: (toolId: string) => void;
}

export const WorkspaceNav: React.FC<WorkspaceNavProps> = ({
  activeWorkspace,
  activeToolId,
  onSelectWorkspace,
  onSelectTool,
}) => {
  const current = getWorkspace(activeWorkspace);

  return (
    <div style={{ width: '100%', marginBottom: '1rem' }}>
      <nav
        aria-label="Primary Workspaces"
        style={{
          display: 'flex',
          gap: '0.35rem',
          background: '#090d16',
          padding: '0.3rem',
          borderRadius: '10px',
          border: '1px solid #1e293b',
          flexWrap: 'wrap',
        }}
      >
        {WORKSPACES.map((ws) => {
          const active = ws.id === activeWorkspace;
          return (
            <button
              key={ws.id}
              type="button"
              onClick={() => onSelectWorkspace(ws.id)}
              style={{
                flex: '1 1 auto',
                background: active ? '#0284c7' : 'transparent',
                color: active ? '#ffffff' : '#94a3b8',
                border: 'none',
                padding: '0.45rem 0.8rem',
                borderRadius: '7px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {ws.label}
            </button>
          );
        })}
      </nav>

      {current.tools.length > 1 && (
        <div
          role="tablist"
          aria-label={`${current.label} tools`}
          style={{
            display: 'flex',
            gap: '0.4rem',
            marginTop: '0.6rem',
            flexWrap: 'wrap',
          }}
        >
          {current.tools.map((tool) => {
            const active = tool.id === activeToolId;
            return (
              <button
                key={tool.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTool(tool.id)}
                style={{
                  background: active ? '#1e293b' : '#090d16',
                  border: `1px solid ${active ? '#38bdf8' : '#1e293b'}`,
                  color: active ? '#f8fafc' : tool.implemented ? '#cbd5e1' : '#64748b',
                  padding: '0.3rem 0.7rem',
                  borderRadius: '6px',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {tool.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
