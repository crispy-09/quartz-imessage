use super::{TransportBackend, TransportError};
use crate::models::{
    AccountState, ActivationData, AdpStatus, Attachment, BackendMode, Conversation,
    DeliveryStatus, HandleType, Message, Participant, ReactionType, SyncResult, UserHandle,
};
use chrono::{Duration, Utc};
use std::sync::Mutex;
use uuid::Uuid;

pub struct MockTransport {
    state: Mutex<AccountState>,
}

impl Default for MockTransport {
    fn default() -> Self {
        Self::new()
    }
}

impl MockTransport {
    pub fn new() -> Self {
        Self::with_account(AccountState::default())
    }

    /// Resume from a saved account, so a restart keeps the sign-in state.
    pub fn with_account(account: AccountState) -> Self {
        Self {
            state: Mutex::new(account),
        }
    }

    pub fn seed_conversations() -> (Vec<Conversation>, Vec<Message>) {
        let now = Utc::now();

        let alex = Participant {
            handle: "alex.rivera@icloud.com".into(),
            display_name: "Alex Rivera".into(),
            initials: "AR".into(),
            avatar_color: "#2563eb".into(),
        };
        let maya = Participant {
            handle: "+14155550142".into(),
            display_name: "Maya Chen".into(),
            initials: "MC".into(),
            avatar_color: "#0d9488".into(),
        };
        let sam = Participant {
            handle: "sam.k@icloud.com".into(),
            display_name: "Sam Kim".into(),
            initials: "SK".into(),
            avatar_color: "#d97706".into(),
        };

        let c1 = Conversation {
            id: "conv-alex".into(),
            title: "Alex Rivera".into(),
            is_group: false,
            pinned: true,
            unread_count: 1,
            muted: false,
            participants: vec![alex.clone()],
            last_message_preview: "Wait did you really get iMessage running without leaving the Mac on?".into(),
            last_message_at: now - Duration::minutes(4),
            typing: false,
        };
        let c2 = Conversation {
            id: "conv-weekend".into(),
            title: "Weekend Crew".into(),
            is_group: true,
            pinned: false,
            unread_count: 0,
            muted: false,
            participants: vec![alex.clone(), maya.clone(), sam.clone()],
            last_message_preview: "Bringing the pour-over kettle and beans!".into(),
            last_message_at: now - Duration::minutes(52),
            typing: false,
        };

        let msgs = vec![
            Message {
                id: "m-1".into(),
                conversation_id: "conv-alex".into(),
                sender_handle: alex.handle.clone(),
                sender_name: alex.display_name.clone(),
                is_me: false,
                text: "Hey, are you switching your main desktop to Linux this week?".into(),
                timestamp: now - Duration::minutes(12),
                status: DeliveryStatus::Read,
                edited: false,
                unsent: false,
                reply_to_id: None,
                reactions: vec![],
                attachments: vec![],
            },
            Message {
                id: "m-2".into(),
                conversation_id: "conv-alex".into(),
                sender_handle: "me@icloud.com".into(),
                sender_name: "You".into(),
                is_me: true,
                text: "Already did! Grabbed the hardware identifiers once from my old Intel Mac and shut it back off.".into(),
                timestamp: now - Duration::minutes(9),
                status: DeliveryStatus::Read,
                edited: false,
                unsent: false,
                reply_to_id: Some("m-1".into()),
                reactions: vec![],
                attachments: vec![],
            },
            Message {
                id: "m-3".into(),
                conversation_id: "conv-alex".into(),
                sender_handle: alex.handle.clone(),
                sender_name: alex.display_name.clone(),
                is_me: false,
                text: "Wait did you really get iMessage running without leaving the Mac on?".into(),
                timestamp: now - Duration::minutes(4),
                status: DeliveryStatus::Delivered,
                edited: false,
                unsent: false,
                reply_to_id: None,
                reactions: vec![],
                attachments: vec![],
            },
            Message {
                id: "m-4".into(),
                conversation_id: "conv-weekend".into(),
                sender_handle: maya.handle.clone(),
                sender_name: maya.display_name.clone(),
                is_me: false,
                text: "Cabin check-in is 3pm Saturday. Who wants to handle coffee?".into(),
                timestamp: now - Duration::hours(2),
                status: DeliveryStatus::Read,
                edited: false,
                unsent: false,
                reply_to_id: None,
                reactions: vec![],
                attachments: vec![],
            },
            Message {
                id: "m-5".into(),
                conversation_id: "conv-weekend".into(),
                sender_handle: sam.handle.clone(),
                sender_name: sam.display_name.clone(),
                is_me: false,
                text: "Bringing the pour-over kettle and beans!".into(),
                timestamp: now - Duration::minutes(52),
                status: DeliveryStatus::Read,
                edited: false,
                unsent: false,
                reply_to_id: None,
                reactions: vec![],
                attachments: vec![],
            },
        ];

        (vec![c1, c2], msgs)
    }
}

impl TransportBackend for MockTransport {
    fn import_activation(&self, data: ActivationData) -> Result<ActivationData, TransportError> {
        data.validate().map_err(TransportError::InvalidActivation)?;
        let mut st = self.state.lock().unwrap();
        st.activation = Some(data.clone());
        Ok(data)
    }

    fn begin_login(&self, apple_id: &str, password: &str) -> Result<AccountState, TransportError> {
        if apple_id.trim().is_empty() || password.is_empty() {
            return Err(TransportError::Other(
                "Apple Account email and password are required.".into(),
            ));
        }
        let mut st = self.state.lock().unwrap();
        st.apple_id = Some(apple_id.trim().to_string());
        st.awaiting_2fa = true;
        st.logged_in = false;
        st.backend_mode = BackendMode::Mock;
        Ok(st.clone())
    }

    fn submit_2fa(&self, code: &str) -> Result<AccountState, TransportError> {
        let trimmed = code.trim();
        if trimmed.len() != 6 || !trimmed.chars().all(|c| c.is_ascii_digit()) {
            return Err(TransportError::Other(
                "Enter the 6-digit verification code.".into(),
            ));
        }
        let mut st = self.state.lock().unwrap();
        let email = st
            .apple_id
            .clone()
            .unwrap_or_else(|| "user@icloud.com".into());
        st.awaiting_2fa = false;
        st.logged_in = true;
        st.adp_status = AdpStatus::Disabled;
        st.display_name = email.split('@').next().map(|s| s.to_string());
        st.handles = vec![
            UserHandle {
                value: email,
                handle_type: HandleType::Email,
                verified: true,
                active: true,
            },
            UserHandle {
                value: "+1 (555) 010-9921 (needs PNR)".into(),
                handle_type: HandleType::Phone,
                verified: false,
                active: false,
            },
        ];
        Ok(st.clone())
    }

    fn logout(&self) -> Result<(), TransportError> {
        let mut st = self.state.lock().unwrap();
        *st = AccountState::default();
        Ok(())
    }

    fn sync_cloudkit(&self) -> Result<(Vec<Conversation>, Vec<Message>, SyncResult), TransportError> {
        let mut st = self.state.lock().unwrap();
        let now = Utc::now();
        // The demo history is delivered once; later syncs have nothing new.
        let (convs, msgs) = if st.last_sync_at.is_none() {
            Self::seed_conversations()
        } else {
            (vec![], vec![])
        };
        st.last_sync_at = Some(now);
        let res = SyncResult {
            conversations_synced: convs.len(),
            messages_synced: msgs.len(),
            synced_at: now,
            adp_warning: None,
        };
        Ok((convs, msgs, res))
    }

    fn send_message(
        &self,
        conversation_id: &str,
        text: &str,
        reply_to_id: Option<String>,
        attachments: Vec<Attachment>,
    ) -> Result<Message, TransportError> {
        let st = self.state.lock().unwrap();
        let sender = st
            .apple_id
            .clone()
            .unwrap_or_else(|| "me@icloud.com".into());
        Ok(Message {
            id: format!("m-{}", Uuid::new_v4()),
            conversation_id: conversation_id.to_string(),
            sender_handle: sender,
            sender_name: "You".into(),
            is_me: true,
            text: text.to_string(),
            timestamp: Utc::now(),
            status: DeliveryStatus::Delivered,
            edited: false,
            unsent: false,
            reply_to_id,
            reactions: vec![],
            attachments,
        })
    }

    fn toggle_reaction(
        &self,
        _message_id: &str,
        _emoji_type: ReactionType,
    ) -> Result<(), TransportError> {
        Ok(())
    }

    fn edit_message(&self, _message_id: &str, _new_text: &str) -> Result<(), TransportError> {
        Ok(())
    }

    fn unsend_message(&self, _message_id: &str) -> Result<(), TransportError> {
        Ok(())
    }
}
