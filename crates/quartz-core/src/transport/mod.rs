pub mod mock;
pub mod rustpush_adapter;

use crate::models::{
    AccountState, ActivationData, Attachment, Conversation, Message, ReactionType, SyncResult,
};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum TransportError {
    #[error("Invalid activation data: {0}")]
    InvalidActivation(String),
    #[error("Not authenticated")]
    NotAuthenticated,
    #[error("Two-factor authentication code required")]
    TwoFactorRequired,
    #[error("Advanced Data Protection is enabled; Messages in iCloud sync is unavailable until ADP is turned off")]
    AdpBlocked,
    #[error("Backend not enabled in this build: {0}")]
    FeatureDisabled(String),
    #[error("Transport error: {0}")]
    Other(String),
}

/// Unified transport boundary so the UI and SQLite cache work identically across
/// Mock mode (local dev/testing) and real Apple protocol mode (`rustpush`).
pub trait TransportBackend: Send + Sync {
    fn import_activation(&self, data: ActivationData) -> Result<ActivationData, TransportError>;
    fn begin_login(&self, apple_id: &str, password: &str) -> Result<AccountState, TransportError>;
    fn submit_2fa(&self, code: &str) -> Result<AccountState, TransportError>;
    fn logout(&self) -> Result<(), TransportError>;
    fn sync_cloudkit(&self) -> Result<(Vec<Conversation>, Vec<Message>, SyncResult), TransportError>;
    fn send_message(
        &self,
        conversation_id: &str,
        text: &str,
        reply_to_id: Option<String>,
        attachments: Vec<Attachment>,
    ) -> Result<Message, TransportError>;
    fn toggle_reaction(
        &self,
        message_id: &str,
        emoji_type: ReactionType,
    ) -> Result<(), TransportError>;
    fn edit_message(&self, message_id: &str, new_text: &str) -> Result<(), TransportError>;
    fn unsend_message(&self, message_id: &str) -> Result<(), TransportError>;
}
