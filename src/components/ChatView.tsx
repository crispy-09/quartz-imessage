import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, Paperclip, X } from 'lucide-react';
import type { AccountState, Attachment, Conversation, Message, ReactionType } from '../types';
import { MessageBubble } from './MessageBubble';

interface ChatViewProps {
  conversation: Conversation | null;
  messages: Message[];
  account: AccountState;
  onBack: () => void;
  onOpenOnboarding: () => void;
  onSend: (text: string, replyToId: string | null, attachments: Attachment[]) => void;
  onReact: (messageId: string, emoji: ReactionType) => void;
  onEdit: (messageId: string, newText: string) => void;
  onUnsend: (messageId: string) => void;
  className?: string;
}

export const ChatView: React.FC<ChatViewProps> = ({
  conversation,
  messages,
  account,
  onBack,
  onOpenOnboarding,
  onSend,
  onReact,
  onEdit,
  onUnsend,
  className = '',
}) => {
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setReplyTo(null);
    setPendingAttachments([]);
  }, [conversation?.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, conversation?.id]);

  if (!conversation) {
    return (
      <main className={`chat-pane ${className}`}>
        <div className="empty-state">
          <div className="brand-icon" style={{ width: 48, height: 48, fontSize: 22, borderRadius: 14 }}>
            Q
          </div>
          <h2>Welcome to Quartz</h2>
          <p>
            Select a conversation or connect your Apple Account using one-time Intel Mac
            activation data. No always-on Mac server required.
          </p>
          {!account.logged_in && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenOnboarding}
            >
              Set up Apple Account
            </button>
          )}
        </div>
      </main>
    );
  }

  const lastMineId = [...messages].reverse().find((m) => m.is_me)?.id;
  const msgById = new Map(messages.map((m) => [m.id, m]));

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed && pendingAttachments.length === 0) return;
    onSend(trimmed, replyTo?.id ?? null, pendingAttachments);
    setText('');
    setReplyTo(null);
    setPendingAttachments([]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const f of files) {
      const reader = new FileReader();
      reader.onload = () => {
        setPendingAttachments((prev) => [
          ...prev,
          {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            filename: f.name,
            mime_type: f.type || 'application/octet-stream',
            size_bytes: f.size,
            data_url: typeof reader.result === 'string' ? reader.result : undefined,
          },
        ]);
      };
      reader.readAsDataURL(f);
    }
    e.target.value = '';
  };

  const first = conversation.participants[0];
  const subtitle = conversation.is_group
    ? `${conversation.participants.length} people • ${conversation.participants.map((p) => p.display_name.split(' ')[0]).join(', ')}`
    : first?.handle || 'iMessage';

  return (
    <main className={`chat-pane ${className}`}>
      <header className="chat-header">
        <div className="chat-header-info">
          <button
            type="button"
            className="icon-btn"
            onClick={onBack}
            aria-label="Back to conversations"
            style={{ display: window.innerWidth <= 720 ? 'inline-flex' : 'none' }}
          >
            <ArrowLeft size={18} />
          </button>
          <div
            className="avatar sm"
            style={{ background: conversation.is_group ? '#475569' : first?.avatar_color || '#007aff' }}
          >
            {conversation.is_group ? conversation.participants.length : first?.initials || '?'}
          </div>
          <div className="chat-header-text">
            <h2 className="chat-header-title">{conversation.title}</h2>
            <div className="chat-header-subtitle">{subtitle}</div>
          </div>
        </div>
        <button
          type="button"
          className={`mode-chip ${account.backend_mode === 'mock' ? 'mock' : 'live'}`}
          onClick={onOpenOnboarding}
        >
          {account.backend_mode === 'mock' ? 'Mock Mode' : 'iMessage Live'}
        </button>
      </header>

      <div className="messages-scroll" ref={scrollRef}>
        <div className="date-divider">iMessage</div>
        {messages.map((msg, idx) => {
          const prev = messages[idx - 1];
          const isSpaced = !prev || prev.sender_handle !== msg.sender_handle;
          const showSender = conversation.is_group && isSpaced;
          return (
            <MessageBubble
              key={msg.id}
              message={msg}
              replyTarget={msg.reply_to_id ? msgById.get(msg.reply_to_id) : undefined}
              showSender={showSender}
              isSpaced={isSpaced}
              isLastMine={msg.id === lastMineId}
              onReply={setReplyTo}
              onReact={onReact}
              onEdit={onEdit}
              onUnsend={onUnsend}
            />
          );
        })}
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', marginTop: 48, color: 'var(--text-tertiary)', fontSize: 13 }}>
            No messages yet. Say hello to start the thread.
          </div>
        )}
      </div>

      <div className="composer-wrap">
        {replyTo && (
          <div className="reply-banner">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Replying to <strong>{replyTo.is_me ? 'yourself' : replyTo.sender_name}</strong>:{' '}
              {replyTo.text}
            </span>
            <button type="button" className="icon-btn" onClick={() => setReplyTo(null)}>
              <X size={14} />
            </button>
          </div>
        )}

        {pendingAttachments.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 999,
                  background: 'var(--bg-input)',
                  fontSize: 12,
                }}
              >
                <span>{att.filename}</span>
                <button
                  type="button"
                  style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                  onClick={() =>
                    setPendingAttachments((prev) => prev.filter((p) => p.id !== att.id))
                  }
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="composer-row">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={handleFileChange}
          />
          <button
            id="attach-file-btn"
            type="button"
            className="icon-btn"
            title="Attach file or photo"
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip size={18} />
          </button>

          <div className="composer-input-wrap">
            <textarea
              id="message-composer"
              className="composer-textarea"
              rows={1}
              placeholder="iMessage"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
            <button
              id="send-message-btn"
              type="button"
              className="send-btn"
              title="Send"
              disabled={!text.trim() && pendingAttachments.length === 0}
              onClick={handleSend}
            >
              <ArrowUp size={16} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
