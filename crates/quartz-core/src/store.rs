use crate::models::{
    AccountState, Attachment, Conversation, DeliveryStatus, Message, Participant, Reaction,
    ReactionType,
};
use chrono::{DateTime, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StoreError {
    #[error("SQLite error: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("Serialization error: {0}")]
    Json(#[from] serde_json::Error),
}

pub struct Store {
    conn: Connection,
}

impl Store {
    pub fn open<P: AsRef<Path>>(path: P) -> Result<Self, StoreError> {
        let conn = Connection::open(path)?;
        let store = Self { conn };
        store.init_schema()?;
        Ok(store)
    }

    pub fn open_in_memory() -> Result<Self, StoreError> {
        let conn = Connection::open_in_memory()?;
        let store = Self { conn };
        store.init_schema()?;
        Ok(store)
    }

    fn init_schema(&self) -> Result<(), StoreError> {
        self.conn.execute_batch(
            r#"
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS kv (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                is_group INTEGER NOT NULL DEFAULT 0,
                pinned INTEGER NOT NULL DEFAULT 0,
                unread_count INTEGER NOT NULL DEFAULT 0,
                muted INTEGER NOT NULL DEFAULT 0,
                participants_json TEXT NOT NULL,
                last_message_preview TEXT NOT NULL,
                last_message_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                sender_handle TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                is_me INTEGER NOT NULL,
                text TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                status TEXT NOT NULL,
                edited INTEGER NOT NULL DEFAULT 0,
                unsent INTEGER NOT NULL DEFAULT 0,
                reply_to_id TEXT,
                reactions_json TEXT NOT NULL,
                attachments_json TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_messages_conv_ts
                ON messages (conversation_id, timestamp ASC);
            "#,
        )?;
        Ok(())
    }

    pub fn get_account(&self) -> Result<AccountState, StoreError> {
        let raw: Option<String> = self
            .conn
            .query_row("SELECT value FROM kv WHERE key = 'account'", [], |r| {
                r.get(0)
            })
            .optional()?;
        match raw {
            Some(json) => Ok(serde_json::from_str(&json)?),
            None => Ok(AccountState::default()),
        }
    }

    pub fn save_account(&self, account: &AccountState) -> Result<(), StoreError> {
        let json = serde_json::to_string(account)?;
        self.conn.execute(
            "INSERT INTO kv (key, value) VALUES ('account', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![json],
        )?;
        Ok(())
    }

    pub fn upsert_conversation(&self, conv: &Conversation) -> Result<(), StoreError> {
        let participants_json = serde_json::to_string(&conv.participants)?;
        self.conn.execute(
            r#"
            INSERT INTO conversations (
                id, title, is_group, pinned, unread_count, muted,
                participants_json, last_message_preview, last_message_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                is_group = excluded.is_group,
                pinned = excluded.pinned,
                unread_count = excluded.unread_count,
                muted = excluded.muted,
                participants_json = excluded.participants_json,
                last_message_preview = excluded.last_message_preview,
                last_message_at = excluded.last_message_at
            "#,
            params![
                conv.id,
                conv.title,
                conv.is_group as i32,
                conv.pinned as i32,
                conv.unread_count,
                conv.muted as i32,
                participants_json,
                conv.last_message_preview,
                conv.last_message_at.to_rfc3339(),
            ],
        )?;
        Ok(())
    }

    pub fn list_conversations(&self) -> Result<Vec<Conversation>, StoreError> {
        let mut stmt = self.conn.prepare(
            r#"
            SELECT id, title, is_group, pinned, unread_count, muted,
                   participants_json, last_message_preview, last_message_at
            FROM conversations
            ORDER BY pinned DESC, last_message_at DESC
            "#,
        )?;
        let rows = stmt.query_map([], |row| {
            let participants_json: String = row.get(6)?;
            let ts_str: String = row.get(8)?;
            let participants: Vec<Participant> =
                serde_json::from_str(&participants_json).unwrap_or_default();
            let last_message_at = DateTime::parse_from_rfc3339(&ts_str)
                .map(|d| d.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            Ok(Conversation {
                id: row.get(0)?,
                title: row.get(1)?,
                is_group: row.get::<_, i32>(2)? != 0,
                pinned: row.get::<_, i32>(3)? != 0,
                unread_count: row.get(4)?,
                muted: row.get::<_, i32>(5)? != 0,
                participants,
                last_message_preview: row.get(7)?,
                last_message_at,
                typing: false,
            })
        })?;

        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn upsert_message(&self, msg: &Message) -> Result<(), StoreError> {
        let status_json = serde_json::to_string(&msg.status)?;
        let reactions_json = serde_json::to_string(&msg.reactions)?;
        let attachments_json = serde_json::to_string(&msg.attachments)?;

        self.conn.execute(
            r#"
            INSERT INTO messages (
                id, conversation_id, sender_handle, sender_name, is_me,
                text, timestamp, status, edited, unsent, reply_to_id,
                reactions_json, attachments_json
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
            ON CONFLICT(id) DO UPDATE SET
                text = excluded.text,
                status = excluded.status,
                edited = excluded.edited,
                unsent = excluded.unsent,
                reactions_json = excluded.reactions_json,
                attachments_json = excluded.attachments_json
            "#,
            params![
                msg.id,
                msg.conversation_id,
                msg.sender_handle,
                msg.sender_name,
                msg.is_me as i32,
                msg.text,
                msg.timestamp.to_rfc3339(),
                status_json,
                msg.edited as i32,
                msg.unsent as i32,
                msg.reply_to_id,
                reactions_json,
                attachments_json,
            ],
        )?;

        self.conn.execute(
            r#"
            UPDATE conversations
            SET last_message_preview = ?1, last_message_at = ?2
            WHERE id = ?3 AND last_message_at <= ?2
            "#,
            params![message_preview(msg), msg.timestamp.to_rfc3339(), msg.conversation_id],
        )?;
        Ok(())
    }

    /// Rebuild the preview of the conversation containing `message_id` from its latest message.
    fn refresh_preview(&self, message_id: &str) -> Result<(), StoreError> {
        let conversation_id: Option<String> = self
            .conn
            .query_row(
                "SELECT conversation_id FROM messages WHERE id = ?1",
                params![message_id],
                |r| r.get(0),
            )
            .optional()?;
        let Some(conversation_id) = conversation_id else {
            return Ok(());
        };
        if let Some(latest) = self.get_messages(&conversation_id)?.last() {
            self.conn.execute(
                "UPDATE conversations SET last_message_preview = ?1 WHERE id = ?2",
                params![message_preview(latest), conversation_id],
            )?;
        }
        Ok(())
    }

    pub fn get_messages(&self, conversation_id: &str) -> Result<Vec<Message>, StoreError> {
        let mut stmt = self.conn.prepare(
            r#"
            SELECT id, conversation_id, sender_handle, sender_name, is_me,
                   text, timestamp, status, edited, unsent, reply_to_id,
                   reactions_json, attachments_json
            FROM messages
            WHERE conversation_id = ?1
            ORDER BY timestamp ASC
            "#,
        )?;
        let rows = stmt.query_map(params![conversation_id], |row| {
            let ts_str: String = row.get(6)?;
            let status_json: String = row.get(7)?;
            let reactions_json: String = row.get(11)?;
            let attachments_json: String = row.get(12)?;

            let timestamp = DateTime::parse_from_rfc3339(&ts_str)
                .map(|d| d.with_timezone(&Utc))
                .unwrap_or_else(|_| Utc::now());
            let status: DeliveryStatus =
                serde_json::from_str(&status_json).unwrap_or(DeliveryStatus::Sent);
            let reactions: Vec<Reaction> =
                serde_json::from_str(&reactions_json).unwrap_or_default();
            let attachments: Vec<Attachment> =
                serde_json::from_str(&attachments_json).unwrap_or_default();

            Ok(Message {
                id: row.get(0)?,
                conversation_id: row.get(1)?,
                sender_handle: row.get(2)?,
                sender_name: row.get(3)?,
                is_me: row.get::<_, i32>(4)? != 0,
                text: row.get(5)?,
                timestamp,
                status,
                edited: row.get::<_, i32>(8)? != 0,
                unsent: row.get::<_, i32>(9)? != 0,
                reply_to_id: row.get(10)?,
                reactions,
                attachments,
            })
        })?;

        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn toggle_reaction(
        &self,
        message_id: &str,
        emoji_type: ReactionType,
        from_handle: &str,
        is_me: bool,
    ) -> Result<Option<Message>, StoreError> {
        let mut stmt = self.conn.prepare(
            "SELECT conversation_id, reactions_json FROM messages WHERE id = ?1",
        )?;
        let row: Option<(String, String)> = stmt
            .query_row(params![message_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?;
        let Some((conversation_id, reactions_json)) = row else {
            return Ok(None);
        };

        let mut reactions: Vec<Reaction> =
            serde_json::from_str(&reactions_json).unwrap_or_default();
        if let Some(pos) = reactions
            .iter()
            .position(|r| r.from_handle == from_handle && r.emoji_type == emoji_type)
        {
            reactions.remove(pos);
        } else {
            reactions.push(Reaction {
                emoji_type,
                from_handle: from_handle.to_string(),
                is_me,
            });
        }
        let updated = serde_json::to_string(&reactions)?;
        self.conn.execute(
            "UPDATE messages SET reactions_json = ?1 WHERE id = ?2",
            params![updated, message_id],
        )?;

        Ok(self
            .get_messages(&conversation_id)?
            .into_iter()
            .find(|m| m.id == message_id))
    }

    pub fn mark_conversation_read(&self, conversation_id: &str) -> Result<(), StoreError> {
        self.conn.execute(
            "UPDATE conversations SET unread_count = 0 WHERE id = ?1",
            params![conversation_id],
        )?;
        Ok(())
    }

    pub fn edit_message(&self, message_id: &str, new_text: &str) -> Result<(), StoreError> {
        self.conn.execute(
            "UPDATE messages SET text = ?1, edited = 1 WHERE id = ?2 AND unsent = 0",
            params![new_text, message_id],
        )?;
        self.refresh_preview(message_id)
    }

    pub fn unsend_message(&self, message_id: &str) -> Result<(), StoreError> {
        self.conn.execute(
            "UPDATE messages
             SET text = '', unsent = 1, reactions_json = '[]', attachments_json = '[]'
             WHERE id = ?1",
            params![message_id],
        )?;
        self.refresh_preview(message_id)
    }

    pub fn clear_all(&self) -> Result<(), StoreError> {
        self.conn.execute_batch(
            r#"
            DELETE FROM messages;
            DELETE FROM conversations;
            DELETE FROM kv;
            "#,
        )?;
        Ok(())
    }
}

fn message_preview(msg: &Message) -> String {
    if msg.unsent {
        "Message unsent".to_string()
    } else if !msg.text.is_empty() {
        msg.text.clone()
    } else if let Some(att) = msg.attachments.first() {
        format!("Attachment: {}", att.filename)
    } else {
        String::new()
    }
}
