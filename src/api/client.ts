import type {
  AccountState,
  ActivationData,
  Attachment,
  Conversation,
  Message,
  ReactionType,
  SyncResult,
} from '../types';
import { INITIAL_ACCOUNT, SEED_CONVERSATIONS, SEED_MESSAGES } from '../data/seed';

const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

const STORAGE_KEY = 'quartz_local_state_v1';

interface LocalState {
  account: AccountState;
  conversations: Conversation[];
  messages: Record<string, Message[]>;
}

function loadLocal(): LocalState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as LocalState;
  } catch {
    // ignore storage errors
  }
  const initial: LocalState = {
    account: INITIAL_ACCOUNT,
    conversations: SEED_CONVERSATIONS,
    messages: SEED_MESSAGES,
  };
  saveLocal(initial);
  return initial;
}

function saveLocal(state: LocalState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function messagePreview(msg: Message): string {
  if (msg.unsent) return 'Message unsent';
  return msg.text || (msg.attachments[0] ? `Attachment: ${msg.attachments[0].filename}` : '');
}

function refreshPreviews(st: LocalState): void {
  st.conversations = st.conversations.map((c) => {
    const latest = st.messages[c.id]?.slice(-1)[0];
    return latest ? { ...c, last_message_preview: messagePreview(latest) } : c;
  });
}

export const quartzApi = {
  isDesktop(): boolean {
    return isTauri();
  },

  async getAccount(): Promise<AccountState> {
    if (isTauri()) return tauriInvoke<AccountState>('get_account');
    return loadLocal().account;
  },

  async importActivation(data: ActivationData): Promise<AccountState> {
    if (isTauri()) return tauriInvoke<AccountState>('import_activation', { data });
    if (data.serial_number.trim().length < 8) {
      throw new Error('Serial number looks too short (expected at least 8 characters).');
    }
    if (!data.board_id.trim()) {
      throw new Error('Board ID (Mac-XXXX) is required.');
    }
    const st = loadLocal();
    st.account = { ...st.account, activation: data };
    saveLocal(st);
    return st.account;
  },

  async beginLogin(appleId: string, password: string): Promise<AccountState> {
    if (isTauri()) return tauriInvoke<AccountState>('begin_login', { appleId, password });
    if (!appleId.trim() || !password) {
      throw new Error('Apple Account email and password are required.');
    }
    const st = loadLocal();
    st.account = {
      ...st.account,
      apple_id: appleId.trim(),
      awaiting_2fa: true,
      logged_in: false,
      backend_mode: 'mock',
    };
    saveLocal(st);
    return st.account;
  },

  async submit2FA(code: string): Promise<AccountState> {
    if (isTauri()) return tauriInvoke<AccountState>('submit_2fa', { code });
    if (!/^\d{6}$/.test(code.trim())) {
      throw new Error('Enter the 6-digit verification code.');
    }
    const st = loadLocal();
    const email = st.account.apple_id || 'user@icloud.com';
    st.account = {
      ...st.account,
      awaiting_2fa: false,
      logged_in: true,
      adp_status: 'disabled',
      display_name: email.split('@')[0],
      handles: [
        { value: email, handle_type: 'email', verified: true, active: true },
        {
          value: 'Phone number (requires separate PNR setup)',
          handle_type: 'phone',
          verified: false,
          active: false,
        },
      ],
    };
    saveLocal(st);
    return st.account;
  },

  async logout(): Promise<void> {
    if (isTauri()) return tauriInvoke<void>('logout');
    localStorage.removeItem(STORAGE_KEY);
  },

  async syncCloudKit(): Promise<SyncResult> {
    if (isTauri()) return tauriInvoke<SyncResult>('sync_cloudkit');
    const st = loadLocal();
    const syncedAt = new Date().toISOString();
    st.account.last_sync_at = syncedAt;
    saveLocal(st);
    const totalMessages = Object.values(st.messages).reduce((acc, arr) => acc + arr.length, 0);
    return {
      conversations_synced: st.conversations.length,
      messages_synced: totalMessages,
      synced_at: syncedAt,
      adp_warning:
        st.account.adp_status === 'enabled'
          ? 'Advanced Data Protection is enabled; history sync is blocked until turned off.'
          : null,
    };
  },

  async listConversations(): Promise<Conversation[]> {
    if (isTauri()) return tauriInvoke<Conversation[]>('list_conversations');
    const st = loadLocal();
    return [...st.conversations].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime();
    });
  },

  async getMessages(conversationId: string): Promise<Message[]> {
    if (isTauri()) return tauriInvoke<Message[]>('get_messages', { conversationId });
    const st = loadLocal();
    st.conversations = st.conversations.map((c) =>
      c.id === conversationId ? { ...c, unread_count: 0 } : c,
    );
    saveLocal(st);
    return st.messages[conversationId] ?? [];
  },

  async sendMessage(
    conversationId: string,
    text: string,
    replyToId: string | null,
    attachments: Attachment[],
  ): Promise<Message> {
    if (isTauri()) {
      return tauriInvoke<Message>('send_message', {
        conversationId,
        text,
        replyToId,
        attachments,
      });
    }
    const st = loadLocal();
    const msg: Message = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversation_id: conversationId,
      sender_handle: st.account.apple_id || 'me@icloud.com',
      sender_name: 'You',
      is_me: true,
      text,
      timestamp: new Date().toISOString(),
      status: 'delivered',
      edited: false,
      unsent: false,
      reply_to_id: replyToId,
      reactions: [],
      attachments,
    };
    st.messages[conversationId] = [...(st.messages[conversationId] ?? []), msg];
    st.conversations = st.conversations.map((c) =>
      c.id === conversationId
        ? {
            ...c,
            last_message_preview: messagePreview(msg),
            last_message_at: msg.timestamp,
          }
        : c,
    );
    saveLocal(st);
    return msg;
  },

  async createConversation(title: string, handles: string[]): Promise<Conversation> {
    if (isTauri()) return tauriInvoke<Conversation>('create_conversation', { title, handles });
    const colors = ['#2563eb', '#0d9488', '#d97706', '#db2777', '#4f46e5'];
    const participants = handles.map((h, i) => {
      const clean = h.trim();
      const initials = clean
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join('');
      return {
        handle: clean,
        display_name: clean,
        initials: initials || '?',
        avatar_color: colors[i % colors.length],
      };
    });
    const conv: Conversation = {
      id: `conv-${Date.now()}`,
      title: title.trim() || handles.join(', '),
      is_group: participants.length > 1,
      pinned: false,
      unread_count: 0,
      muted: false,
      participants,
      last_message_preview: 'New conversation',
      last_message_at: new Date().toISOString(),
      typing: false,
    };
    const st = loadLocal();
    st.conversations = [conv, ...st.conversations];
    st.messages[conv.id] = [];
    saveLocal(st);
    return conv;
  },

  async toggleReaction(messageId: string, emojiType: ReactionType): Promise<Message | null> {
    if (isTauri()) return tauriInvoke<Message | null>('toggle_reaction', { messageId, emojiType });
    const st = loadLocal();
    const me = st.account.apple_id || 'me@icloud.com';
    let updated: Message | null = null;
    for (const cid of Object.keys(st.messages)) {
      st.messages[cid] = st.messages[cid].map((m) => {
        if (m.id !== messageId) return m;
        const idx = m.reactions.findIndex(
          (r) => r.emoji_type === emojiType && (r.is_me || r.from_handle === me),
        );
        const reactions = [...m.reactions];
        if (idx >= 0) reactions.splice(idx, 1);
        else reactions.push({ emoji_type: emojiType, from_handle: me, is_me: true });
        updated = { ...m, reactions };
        return updated;
      });
    }
    saveLocal(st);
    return updated;
  },

  async editMessage(messageId: string, newText: string): Promise<void> {
    if (isTauri()) return tauriInvoke<void>('edit_message', { messageId, newText });
    const st = loadLocal();
    for (const cid of Object.keys(st.messages)) {
      st.messages[cid] = st.messages[cid].map((m) =>
        m.id === messageId ? { ...m, text: newText, edited: true } : m,
      );
    }
    refreshPreviews(st);
    saveLocal(st);
  },

  async unsendMessage(messageId: string): Promise<void> {
    if (isTauri()) return tauriInvoke<void>('unsend_message', { messageId });
    const st = loadLocal();
    for (const cid of Object.keys(st.messages)) {
      st.messages[cid] = st.messages[cid].map((m) =>
        m.id === messageId ? { ...m, text: '', unsent: true, reactions: [], attachments: [] } : m,
      );
    }
    refreshPreviews(st);
    saveLocal(st);
  },
};
