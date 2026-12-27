pub mod models;
pub mod store;
pub mod transport;

pub use models::*;
pub use store::{Store, StoreError};
pub use transport::{mock::MockTransport, rustpush_adapter::RustPushAdapter, TransportBackend, TransportError};

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn activation_validation_checks_required_fields() {
        let valid = ActivationData {
            serial_number: "C02YW123LVCG".into(),
            board_id: "Mac-937A206F2EE63C01".into(),
            mlb: "C0291234567J1GN1H".into(),
            rom: "A1B2C3D4E5F6".into(),
            model: "MacBookPro15,1".into(),
            os_version: "14.7".into(),
            validation_data_b64: None,
            imported_at: Utc::now(),
            expires_hint: None,
        };
        assert!(valid.validate().is_ok());

        let mut bad = valid.clone();
        bad.serial_number = "123".into();
        assert!(bad.validate().is_err());
    }

    #[cfg(unix)]
    #[test]
    fn database_files_are_private() {
        use std::os::unix::fs::PermissionsExt;

        let dir = std::env::temp_dir().join(format!("quartz-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let db_path = dir.join("quartz.db");
        let mode = |name: &str| {
            std::fs::metadata(dir.join(name)).unwrap().permissions().mode() & 0o777
        };
        let files = ["quartz.db", "quartz.db-wal", "quartz.db-shm"];

        let store = Store::open(&db_path).unwrap();
        for name in files {
            assert_eq!(mode(name), 0o600, "{name}");
        }

        // Files left readable by an earlier version are tightened on open.
        for name in files {
            std::fs::set_permissions(dir.join(name), std::fs::Permissions::from_mode(0o644))
                .unwrap();
        }
        let reopened = Store::open(&db_path).unwrap();
        for name in files {
            assert_eq!(mode(name), 0o600, "{name}");
        }

        drop((store, reopened));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn mock_login_sync_and_sqlite_persistence() {
        let store = Store::open_in_memory().unwrap();
        let transport = MockTransport::new();

        let pending = transport.begin_login("alex@icloud.com", "secret").unwrap();
        assert!(pending.awaiting_2fa);
        assert!(!pending.logged_in);

        let authed = transport.submit_2fa("123456").unwrap();
        assert!(authed.logged_in);
        assert_eq!(authed.handles[0].value, "alex@icloud.com");
        store.save_account(&authed).unwrap();

        let loaded = store.get_account().unwrap();
        assert!(loaded.logged_in);
        assert_eq!(loaded.apple_id.as_deref(), Some("alex@icloud.com"));

        let (convs, msgs, sync_res) = transport.sync_cloudkit().unwrap();
        assert_eq!(sync_res.conversations_synced, convs.len());
        for c in &convs {
            store.upsert_conversation(c).unwrap();
        }
        for m in &msgs {
            store.upsert_message(m).unwrap();
        }

        let stored_convs = store.list_conversations().unwrap();
        assert_eq!(stored_convs.len(), 2);

        let sent = transport
            .send_message("conv-alex", "Hello from Quartz!", None, vec![])
            .unwrap();
        store.upsert_message(&sent).unwrap();

        let updated = store
            .toggle_reaction(&sent.id, ReactionType::Heart, "me", true)
            .unwrap()
            .unwrap();
        assert_eq!(updated.reactions.len(), 1);
        assert_eq!(updated.reactions[0].emoji_type, ReactionType::Heart);

        store.edit_message(&sent.id, "Hello edited!").unwrap();
        let thread = store.get_messages("conv-alex").unwrap();
        let edited_msg = thread.iter().find(|m| m.id == sent.id).unwrap();
        assert!(edited_msg.edited);
        assert_eq!(edited_msg.text, "Hello edited!");

        store.unsend_message(&sent.id).unwrap();
        let thread = store.get_messages("conv-alex").unwrap();
        let unsent_msg = thread.iter().find(|m| m.id == sent.id).unwrap();
        assert!(unsent_msg.unsent);
    }
}
