import React, { useMemo, useState } from 'react';
import {
  Moon,
  Pin,
  Search,
  Settings,
  SquarePen,
  Sun,
  RefreshCw,
} from 'lucide-react';
import type { AccountState, Conversation } from '../types';

interface SidebarProps {
  conversations: Conversation[];
  selectedId: string | null;
  account: AccountState;
  theme: 'light' | 'dark';
  syncing: boolean;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onOpenSettings: () => void;
  onOpenOnboarding: () => void;
  onToggleTheme: () => void;
  onSync: () => void;
  className?: string;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return 'Now';
  if (diffMins < 60) return `${diffMins}m`;
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'numeric', day: 'numeric' });
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  selectedId,
  account,
  theme,
  syncing,
  onSelect,
  onNewChat,
  onOpenSettings,
  onOpenOnboarding,
  onToggleTheme,
  onSync,
  className = '',
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.last_message_preview.toLowerCase().includes(q) ||
        c.participants.some((p) => p.handle.toLowerCase().includes(q)),
    );
  }, [conversations, query]);

  const pinned = filtered.filter((c) => c.pinned);
  const recent = filtered.filter((c) => !c.pinned);

  const renderItem = (c: Conversation) => {
    const first = c.participants[0];
    const initials = c.is_group
      ? `${c.participants.length}`
      : first?.initials || '?';
    const bg = c.is_group ? '#475569' : first?.avatar_color || '#007aff';

    return (
      <button
        key={c.id}
        id={`conv-item-${c.id}`}
        type="button"
        className={`conv-item ${selectedId === c.id ? 'selected' : ''}`}
        onClick={() => onSelect(c.id)}
      >
        <div className="avatar" style={{ background: bg }}>
          {c.unread_count > 0 && <span className="unread-dot" />}
          {initials}
        </div>
        <div className="conv-meta">
          <div className="conv-top">
            <span className="conv-title">{c.title}</span>
            <span className="conv-time">{formatTime(c.last_message_at)}</span>
          </div>
          <div className="conv-bottom">
            <span className="conv-preview">{c.last_message_preview}</span>
            {c.pinned && <Pin size={12} className="conv-pin" />}
          </div>
        </div>
      </button>
    );
  };

  return (
    <aside className={`sidebar ${className}`}>
      <div className="sidebar-header">
        <div className="brand-mark">
          <div className="brand-icon">Q</div>
          <h1 className="brand-title">Quartz</h1>
        </div>
        <div className="header-actions">
          <button
            id="sync-icloud-btn"
            type="button"
            className="icon-btn"
            title="Sync Messages in iCloud"
            onClick={onSync}
            disabled={syncing}
          >
            <RefreshCw size={16} className={syncing ? 'spin' : ''} />
          </button>
          <button
            id="toggle-theme-btn"
            type="button"
            className="icon-btn"
            title={theme === 'light' ? 'Dark mode' : 'Light mode'}
            onClick={onToggleTheme}
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button
            id="new-chat-btn"
            type="button"
            className="icon-btn primary"
            title="New message"
            onClick={onNewChat}
          >
            <SquarePen size={18} />
          </button>
        </div>
      </div>

      <div className="search-wrap">
        <Search size={14} className="search-icon" />
        <input
          id="conversation-search"
          type="search"
          className="search-input"
          placeholder="Search messages or handles"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="conversation-list">
        {pinned.length > 0 && (
          <>
            <div className="section-label">Pinned</div>
            {pinned.map(renderItem)}
          </>
        )}
        {recent.length > 0 && (
          <>
            {pinned.length > 0 && <div className="section-label">Messages</div>}
            {recent.map(renderItem)}
          </>
        )}
        {filtered.length === 0 && (
          <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: 13, color: 'var(--text-tertiary)' }}>
            {conversations.length === 0 ? 'No conversations yet.' : `No conversations match “${query}”.`}
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <button
          id="account-status-btn"
          type="button"
          className="status-button"
          onClick={account.logged_in ? onOpenSettings : onOpenOnboarding}
        >
          <span
            className={`status-dot ${
              account.logged_in
                ? account.backend_mode === 'mock'
                  ? 'mock'
                  : 'online'
                : 'offline'
            }`}
          />
          <div className="status-text">
            <span className="status-primary">
              {account.logged_in ? account.apple_id : 'Sign in with Apple Account'}
            </span>
            <span className="status-secondary">
              {account.logged_in
                ? account.backend_mode === 'mock'
                  ? 'Demo mode • No Mac server'
                  : 'Direct APNs connected'
                : account.activation
                  ? 'Mac info loaded • Finish sign-in'
                  : 'One-time Intel Mac setup'}
            </span>
          </div>
        </button>
        <button
          id="open-settings-btn"
          type="button"
          className="icon-btn"
          title="Settings"
          onClick={onOpenSettings}
        >
          <Settings size={16} />
        </button>
      </div>
    </aside>
  );
};
