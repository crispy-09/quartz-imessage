import React from 'react';
import { LogOut, RefreshCw, X } from 'lucide-react';
import type { AccountState } from '../types';

interface SettingsModalProps {
  account: AccountState;
  theme: 'light' | 'dark';
  isDesktop: boolean;
  syncing: boolean;
  onClose: () => void;
  onToggleTheme: () => void;
  onSync: () => void;
  onOpenOnboarding: () => void;
  onLogout: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  account,
  theme,
  isDesktop,
  syncing,
  onClose,
  onToggleTheme,
  onSync,
  onOpenOnboarding,
  onLogout,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Settings</h2>
            <p className="modal-subtitle">
              {isDesktop
                ? 'Tauri v2 desktop runtime • Local SQLite storage'
                : 'Browser preview mode • Local storage fallback'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="settings-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Backend Transport</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {account.backend_mode === 'mock'
                ? 'Mock mode (compile with --features rustpush for live Apple APNs)'
                : 'Live Apple Push Service via rustpush'}
            </div>
          </div>
          <span className={`badge ${account.backend_mode === 'mock' ? 'warn' : 'ok'}`}>
            {account.backend_mode === 'mock' ? 'Mock' : 'Live'}
          </span>
        </div>

        <div className="settings-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Intel Mac Activation</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {account.activation
                ? `${account.activation.model} • ${account.activation.serial_number}`
                : 'Not imported yet'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ height: 32, padding: '0 12px', fontSize: 12.5 }}
            onClick={() => {
              onClose();
              onOpenOnboarding();
            }}
          >
            {account.activation ? 'Update' : 'Import'}
          </button>
        </div>

        <div className="settings-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Messages in iCloud Sync</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {account.last_sync_at
                ? `Last synced ${new Date(account.last_sync_at).toLocaleString()}`
                : 'Not synced yet (requires ADP turned off)'}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ height: 32, padding: '0 12px', fontSize: 12.5 }}
            disabled={syncing}
            onClick={onSync}
          >
            <RefreshCw size={13} />
            Sync Now
          </button>
        </div>

        <div className="settings-row">
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Appearance</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Consistent UI across Linux and Windows
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ height: 32, padding: '0 12px', fontSize: 12.5 }}
            onClick={onToggleTheme}
          >
            {theme === 'light' ? 'Switch to Dark' : 'Switch to Light'}
          </button>
        </div>

        {account.handles.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Active Handles</div>
            <div className="handle-list">
              {account.handles.map((h) => (
                <div key={h.value} className="handle-item">
                  <span>{h.value}</span>
                  <span className={`badge ${h.verified ? 'ok' : 'warn'}`}>
                    {h.verified ? 'Active' : 'Needs PNR'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn btn-danger" onClick={onLogout}>
            <LogOut size={14} />
            Sign Out &amp; Reset
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
