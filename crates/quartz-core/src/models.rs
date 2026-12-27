use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BackendMode {
    Mock,
    RustPush,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AdpStatus {
    Unknown,
    Disabled,
    Enabled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum HandleType {
    Email,
    Phone,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserHandle {
    pub value: String,
    pub handle_type: HandleType,
    pub verified: bool,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivationData {
    pub serial_number: String,
    pub board_id: String,
    pub mlb: String,
    pub rom: String,
    pub model: String,
    pub os_version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub validation_data_b64: Option<String>,
    pub imported_at: DateTime<Utc>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expires_hint: Option<DateTime<Utc>>,
}

impl ActivationData {
    /// Basic structural validation for Intel Mac hardware identifiers.
    pub fn validate(&self) -> Result<(), String> {
        if self.serial_number.trim().len() < 8 {
            return Err("Serial number looks too short (expected at least 8 characters).".into());
        }
        if self.board_id.trim().is_empty() {
            return Err("Board ID (Mac-XXXX) is required.".into());
        }
        if self.mlb.trim().len() < 8 {
            return Err("MLB (Logic Board Serial) looks too short.".into());
        }
        if self.rom.trim().len() < 6 {
            return Err("ROM identifier looks too short.".into());
        }
        if self.model.trim().is_empty() {
            return Err("Mac model identifier (e.g. MacBookPro15,1) is required.".into());
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccountState {
    pub apple_id: Option<String>,
    pub display_name: Option<String>,
    pub logged_in: bool,
    pub awaiting_2fa: bool,
    pub backend_mode: BackendMode,
    pub adp_status: AdpStatus,
    pub icloud_sync_enabled: bool,
    pub last_sync_at: Option<DateTime<Utc>>,
    pub handles: Vec<UserHandle>,
    pub activation: Option<ActivationData>,
}

impl Default for AccountState {
    fn default() -> Self {
        Self {
            apple_id: None,
            display_name: None,
            logged_in: false,
            awaiting_2fa: false,
            backend_mode: BackendMode::Mock,
            adp_status: AdpStatus::Unknown,
            icloud_sync_enabled: true,
            last_sync_at: None,
            handles: Vec::new(),
            activation: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Participant {
    pub handle: String,
    pub display_name: String,
    pub initials: String,
    pub avatar_color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Conversation {
    pub id: String,
    pub title: String,
    pub is_group: bool,
    pub pinned: bool,
    pub unread_count: u32,
    pub muted: bool,
    pub participants: Vec<Participant>,
    pub last_message_preview: String,
    pub last_message_at: DateTime<Utc>,
    pub typing: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ReactionType {
    Heart,
    ThumbsUp,
    ThumbsDown,
    Haha,
    Exclamation,
    Question,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Reaction {
    pub emoji_type: ReactionType,
    pub from_handle: String,
    pub is_me: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Attachment {
    pub id: String,
    pub filename: String,
    pub mime_type: String,
    pub size_bytes: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DeliveryStatus {
    Sending,
    Sent,
    Delivered,
    Read,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Message {
    pub id: String,
    pub conversation_id: String,
    pub sender_handle: String,
    pub sender_name: String,
    pub is_me: bool,
    pub text: String,
    pub timestamp: DateTime<Utc>,
    pub status: DeliveryStatus,
    pub edited: bool,
    pub unsent: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reply_to_id: Option<String>,
    pub reactions: Vec<Reaction>,
    pub attachments: Vec<Attachment>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncResult {
    pub conversations_synced: usize,
    pub messages_synced: usize,
    pub synced_at: DateTime<Utc>,
    pub adp_warning: Option<String>,
}
