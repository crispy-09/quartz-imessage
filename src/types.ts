export type BackendMode = 'mock' | 'rust_push';
export type AdpStatus = 'unknown' | 'disabled' | 'enabled';
export type HandleType = 'email' | 'phone';
export type DeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
export type ReactionType =
  | 'heart'
  | 'thumbs_up'
  | 'thumbs_down'
  | 'haha'
  | 'exclamation'
  | 'question';

export interface UserHandle {
  value: string;
  handle_type: HandleType;
  verified: boolean;
  active: boolean;
}

export interface ActivationData {
  serial_number: string;
  board_id: string;
  mlb: string;
  rom: string;
  model: string;
  os_version: string;
  validation_data_b64?: string;
  imported_at: string;
  expires_hint?: string;
}

export interface AccountState {
  apple_id: string | null;
  display_name: string | null;
  logged_in: boolean;
  awaiting_2fa: boolean;
  backend_mode: BackendMode;
  adp_status: AdpStatus;
  icloud_sync_enabled: boolean;
  last_sync_at: string | null;
  handles: UserHandle[];
  activation: ActivationData | null;
}

export interface Participant {
  handle: string;
  display_name: string;
  initials: string;
  avatar_color: string;
}

export interface Conversation {
  id: string;
  title: string;
  is_group: boolean;
  pinned: boolean;
  unread_count: number;
  muted: boolean;
  participants: Participant[];
  last_message_preview: string;
  last_message_at: string;
  typing: boolean;
}

export interface Reaction {
  emoji_type: ReactionType;
  from_handle: string;
  is_me: boolean;
}

export interface Attachment {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  data_url?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_handle: string;
  sender_name: string;
  is_me: boolean;
  text: string;
  timestamp: string;
  status: DeliveryStatus;
  edited: boolean;
  unsent: boolean;
  reply_to_id?: string | null;
  reactions: Reaction[];
  attachments: Attachment[];
}

export interface SyncResult {
  conversations_synced: number;
  messages_synced: number;
  synced_at: string;
  adp_warning: string | null;
}

export const REACTION_EMOJI: Record<ReactionType, string> = {
  heart: '❤️',
  thumbs_up: '👍',
  thumbs_down: '👎',
  haha: '😂',
  exclamation: '‼️',
  question: '?',
};
