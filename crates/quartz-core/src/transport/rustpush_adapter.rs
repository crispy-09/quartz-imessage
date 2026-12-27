//! Adapter boundary for `OpenBubbles/rustpush`.
//!
//! When compiled with `--features rustpush`, this module is where real Apple
//! protocol calls live:
//! 1. **Hardware Activation**: Load the one-time Intel Mac identifiers
//!    (`serial_number`, `board_id`, `mlb`, `rom`, `model`, `validation_data_b64`)
//!    into `rustpush::MacOSConfig` / `APSState` so the Mac does not need to stay on.
//! 2. **Apple Account Login (GSA + 2FA)**: Perform GrandSlam SRP authentication
//!    using an Anisette v3 provider, then complete 6-digit trusted-device 2FA.
//! 3. **IDS Registration & APNs**: Register email handles (and optionally phone
//!    number via PNR flow if available), maintain a direct TLS socket to Apple Push
//!    Service, and decrypt/encrypt E2EE message payloads.
//! 4. **Messages in iCloud (CloudKit)**: Fetch `com.apple.messages` zones from
//!    CloudKit to backfill conversation history. If Advanced Data Protection (ADP)
//!    is enabled, surface `TransportError::AdpBlocked` to the UI.

use super::{TransportBackend, TransportError};
use crate::models::{
    AccountState, ActivationData, Attachment, Conversation, Message, ReactionType, SyncResult,
};

pub struct RustPushAdapter;

impl RustPushAdapter {
    pub fn new() -> Self {
        Self
    }
}

impl Default for RustPushAdapter {
    fn default() -> Self {
        Self::new()
    }
}

impl TransportBackend for RustPushAdapter {
    fn import_activation(&self, data: ActivationData) -> Result<ActivationData, TransportError> {
        data.validate().map_err(TransportError::InvalidActivation)?;
        Ok(data)
    }

    fn begin_login(&self, _apple_id: &str, _password: &str) -> Result<AccountState, TransportError> {
        Err(TransportError::FeatureDisabled(
            "Compile with the `rustpush` crate dependency linked in crates/quartz-core/Cargo.toml to enable live Apple GSA login."
                .into(),
        ))
    }

    fn submit_2fa(&self, _code: &str) -> Result<AccountState, TransportError> {
        Err(TransportError::FeatureDisabled(
            "Live 2FA verification requires the `rustpush` backend.".into(),
        ))
    }

    fn logout(&self) -> Result<(), TransportError> {
        Ok(())
    }

    fn sync_cloudkit(&self) -> Result<(Vec<Conversation>, Vec<Message>, SyncResult), TransportError> {
        Err(TransportError::FeatureDisabled(
            "Live CloudKit Messages in iCloud sync requires the `rustpush` backend (and ADP disabled)."
                .into(),
        ))
    }

    fn send_message(
        &self,
        _conversation_id: &str,
        _text: &str,
        _reply_to_id: Option<String>,
        _attachments: Vec<Attachment>,
    ) -> Result<Message, TransportError> {
        Err(TransportError::FeatureDisabled(
            "Live APNs message sending requires the `rustpush` backend.".into(),
        ))
    }

    fn toggle_reaction(
        &self,
        _message_id: &str,
        _emoji_type: ReactionType,
    ) -> Result<(), TransportError> {
        Err(TransportError::FeatureDisabled(
            "Live tapback reactions require the `rustpush` backend.".into(),
        ))
    }

    fn edit_message(&self, _message_id: &str, _new_text: &str) -> Result<(), TransportError> {
        Err(TransportError::FeatureDisabled(
            "Live message editing requires the `rustpush` backend.".into(),
        ))
    }

    fn unsend_message(&self, _message_id: &str) -> Result<(), TransportError> {
        Err(TransportError::FeatureDisabled(
            "Live message unsending requires the `rustpush` backend.".into(),
        ))
    }
}
