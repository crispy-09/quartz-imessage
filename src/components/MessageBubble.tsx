import React, { useState } from 'react';
import { FileText, Pencil, Reply, Smile, Trash2 } from 'lucide-react';
import { REACTION_EMOJI, type Message, type ReactionType } from '../types';

interface MessageBubbleProps {
  message: Message;
  replyTarget?: Message;
  showSender: boolean;
  isSpaced: boolean;
  isLastMine: boolean;
  onReply: (msg: Message) => void;
  onReact: (messageId: string, emoji: ReactionType) => void;
  onEdit: (messageId: string, newText: string) => void;
  onUnsend: (messageId: string) => void;
}

const REACTION_LIST: ReactionType[] = [
  'heart',
  'thumbs_up',
  'thumbs_down',
  'haha',
  'exclamation',
  'question',
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  replyTarget,
  showSender,
  isSpaced,
  isLastMine,
  onReply,
  onReact,
  onEdit,
  onUnsend,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);

  const groupedReactions = message.reactions.reduce<
    Record<string, { type: ReactionType; count: number; mine: boolean }>
  >((acc, r) => {
    const existing = acc[r.emoji_type];
    if (existing) {
      existing.count += 1;
      existing.mine = existing.mine || r.is_me;
    } else {
      acc[r.emoji_type] = { type: r.emoji_type, count: 1, mine: r.is_me };
    }
    return acc;
  }, {});

  const submitEdit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== message.text) {
      onEdit(message.id, trimmed);
    }
    setEditing(false);
  };

  return (
    <div
      className={`msg-row ${message.is_me ? 'me' : 'them'} ${isSpaced ? 'spaced' : ''}`}
      onMouseLeave={() => setPickerOpen(false)}
    >
      {showSender && !message.is_me && (
        <span className="msg-sender">{message.sender_name}</span>
      )}

      {pickerOpen && (
        <div className="reaction-picker">
          {REACTION_LIST.map((r) => (
            <button
              key={r}
              type="button"
              className="reaction-choice"
              title={r.replace('_', ' ')}
              onClick={() => {
                onReact(message.id, r);
                setPickerOpen(false);
              }}
            >
              {REACTION_EMOJI[r]}
            </button>
          ))}
        </div>
      )}

      {replyTarget && !message.unsent && (
        <div className="reply-quote" title={replyTarget.text}>
          Replying to {replyTarget.is_me ? 'yourself' : replyTarget.sender_name}:{' '}
          {replyTarget.unsent ? 'Message unsent' : replyTarget.text}
        </div>
      )}

      <div className="msg-bubble-wrap">
        <div className={`msg-bubble ${message.unsent ? 'unsent' : ''}`}>
          {message.unsent ? (
            'Message unsent'
          ) : editing ? (
            <input
              type="text"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitEdit();
                if (e.key === 'Escape') {
                  setDraft(message.text);
                  setEditing(false);
                }
              }}
              onBlur={submitEdit}
              style={{
                background: 'rgba(255,255,255,0.16)',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: 6,
                padding: '2px 6px',
                color: 'inherit',
                outline: 'none',
                minWidth: 160,
              }}
            />
          ) : (
            <>
              {message.text}
              {message.attachments.map((att) =>
                att.mime_type.startsWith('image/') &&
                att.mime_type !== 'image/svg+xml' &&
                att.data_url?.startsWith('data:image/') ? (
                  <img
                    key={att.id}
                    src={att.data_url}
                    alt={att.filename}
                    className="attachment-img"
                  />
                ) : (
                  <div key={att.id} className="attachment-card">
                    <FileText size={16} />
                    <div>
                      <div style={{ fontWeight: 600 }}>{att.filename}</div>
                      <div style={{ fontSize: 11, opacity: 0.78 }}>
                        {formatFileSize(att.size_bytes)}
                      </div>
                    </div>
                  </div>
                ),
              )}
            </>
          )}
        </div>

        {!message.unsent && (
          <div className={`msg-actions ${pickerOpen ? 'open' : ''}`}>
            <button
              type="button"
              className="msg-action-btn"
              title="React"
              onClick={() => setPickerOpen((v) => !v)}
            >
              <Smile size={14} />
            </button>
            <button
              type="button"
              className="msg-action-btn"
              title="Reply"
              onClick={() => onReply(message)}
            >
              <Reply size={14} />
            </button>
            {message.is_me && (
              <>
                <button
                  type="button"
                  className="msg-action-btn"
                  title="Edit"
                  onClick={() => {
                    setDraft(message.text);
                    setEditing(true);
                  }}
                >
                  <Pencil size={13} />
                </button>
                <button
                  type="button"
                  className="msg-action-btn"
                  title="Unsend"
                  onClick={() => onUnsend(message.id)}
                >
                  <Trash2 size={13} />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {Object.keys(groupedReactions).length > 0 && (
        <div className="reaction-strip">
          {Object.values(groupedReactions).map((grp) => (
            <button
              key={grp.type}
              type="button"
              className={`reaction-pill ${grp.mine ? 'mine' : ''}`}
              onClick={() => onReact(message.id, grp.type)}
            >
              <span>{REACTION_EMOJI[grp.type]}</span>
              {grp.count > 1 && <span>{grp.count}</span>}
            </button>
          ))}
        </div>
      )}

      {(isLastMine || message.edited) && !message.unsent && (
        <div className="msg-meta">
          {message.edited && <span>Edited</span>}
          {isLastMine && (
            <span>
              {message.status === 'read'
                ? 'Read'
                : message.status === 'delivered'
                  ? 'Delivered'
                  : message.status === 'sent'
                    ? 'Sent'
                    : message.status === 'sending'
                      ? 'Sending…'
                      : 'Failed'}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
