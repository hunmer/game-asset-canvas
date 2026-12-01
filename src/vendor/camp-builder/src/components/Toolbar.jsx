import React, { useState } from 'react';
import { host } from '../host.js';
import WorkspacePicker from './WorkspacePicker.jsx';
import { useTheme } from '../useTheme.js';

const SunIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
const MoonIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
);

/**
 * 顶栏：工作区切换（点标题弹 WorkspacePicker）、亮/暗主题切换、关闭。
 * 全部工具按钮已移至底部工具条 ToolDock.jsx。
 */
export default function Toolbar({
  workspaceName,
  workspaces,
  activeId,
  onSwitchWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
}) {
  const [showWs, setShowWs] = useState(false);
  const [theme, toggleTheme] = useTheme();

  return (
    <header className="toolbar">
      <div className="tb-group">
        <button
          className={`tb-btn ws-btn${showWs ? ' on' : ''}`}
          title="切换 / 管理工作区"
          onClick={() => setShowWs((s) => !s)}
        >
          <span className="logo">🏗️</span>
          <span className="ws-name" title={workspaceName}>{workspaceName}</span>
          <span className="ws-caret">▾</span>
        </button>
      </div>

      <div className="tb-group spacer" />

      <div className="tb-group">
        <button
          className="theme-btn"
          title={theme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'}
          aria-label="切换亮色/暗色主题"
          onClick={toggleTheme}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
        <button className="tb-btn" onClick={() => host.close()}>✕ 关闭</button>
      </div>

      {showWs && (
        <WorkspacePicker
          workspaces={workspaces}
          activeId={activeId}
          onSwitch={(id) => { onSwitchWorkspace(id); setShowWs(false); }}
          onCreate={onCreateWorkspace}
          onRename={onRenameWorkspace}
          onDelete={onDeleteWorkspace}
          onClose={() => setShowWs(false)}
        />
      )}
    </header>
  );
}
