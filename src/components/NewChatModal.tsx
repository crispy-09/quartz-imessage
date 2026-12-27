import React, { useState } from 'react';
import { X } from 'lucide-react';

interface NewChatModalProps {
  onClose: () => void;
  onCreate: (title: string, handles: string[]) => Promise<void>;
}

export const NewChatModal: React.FC<NewChatModalProps> = ({ onClose, onCreate }) => {
  const [title, setTitle] = useState('');
  const [handlesInput, setHandlesInput] = useState('');
  const [busy, setBusy] = useState(false);

  const handles = handlesInput
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (handles.length === 0) return;
    setBusy(true);
    try {
      await onCreate(title, handles);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">New Message</h2>
            <p className="modal-subtitle">
              Enter one handle for a 1:1 chat, or separate multiple emails/numbers with commas for a
              group chat.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="new-chat-handles">To (email or phone)</label>
            <input
              id="new-chat-handles"
              autoFocus
              placeholder="friend@icloud.com, +14155550123"
              value={handlesInput}
              onChange={(e) => setHandlesInput(e.target.value)}
            />
          </div>

          {handles.length > 1 && (
            <div className="field">
              <label htmlFor="new-chat-title">Group Name (optional)</label>
              <input
                id="new-chat-title"
                placeholder="Project Team"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || handles.length === 0}
            >
              Start Conversation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
