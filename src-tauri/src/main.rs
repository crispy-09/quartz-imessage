#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use quartz_core::{
    AccountState, ActivationData, Attachment, Conversation, Message, MockTransport, Participant,
    ReactionType, Store, SyncResult, TransportBackend,
};
use std::sync::Mutex;
use tauri::{Manager, State};
use uuid::Uuid;

struct AppState {
    store: Mutex<Store>,
    transport: Box<dyn TransportBackend>,
}

#[tauri::command]
fn get_account(state: State<AppState>) -> Result<AccountState, String> {
    state
        .store
        .lock()
        .unwrap()
        .get_account()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn import_activation(state: State<AppState>, data: ActivationData) -> Result<AccountState, String> {
    let validated = state
        .transport
        .import_activation(data)
        .map_err(|e| e.to_string())?;
    let store = state.store.lock().unwrap();
    let mut acct = store.get_account().map_err(|e| e.to_string())?;
    acct.activation = Some(validated);
    store.save_account(&acct).map_err(|e| e.to_string())?;
    Ok(acct)
}

#[tauri::command]
fn begin_login(
    state: State<AppState>,
    apple_id: String,
    password: String,
) -> Result<AccountState, String> {
    let mut acct = state
        .transport
        .begin_login(&apple_id, &password)
        .map_err(|e| e.to_string())?;
    let store = state.store.lock().unwrap();
    let existing = store.get_account().map_err(|e| e.to_string())?;
    acct.activation = existing.activation;
    store.save_account(&acct).map_err(|e| e.to_string())?;
    Ok(acct)
}

#[tauri::command]
fn submit_2fa(state: State<AppState>, code: String) -> Result<AccountState, String> {
    let mut acct = state
        .transport
        .submit_2fa(&code)
        .map_err(|e| e.to_string())?;
    let store = state.store.lock().unwrap();
    let existing = store.get_account().map_err(|e| e.to_string())?;
    acct.activation = existing.activation;
    store.save_account(&acct).map_err(|e| e.to_string())?;
    Ok(acct)
}

#[tauri::command]
fn logout(state: State<AppState>) -> Result<(), String> {
    state.transport.logout().map_err(|e| e.to_string())?;
    state.store.lock().unwrap().clear_all().map_err(|e| e.to_string())
}

#[tauri::command]
fn sync_cloudkit(state: State<AppState>) -> Result<SyncResult, String> {
    let (convs, msgs, res) = state
        .transport
        .sync_cloudkit()
        .map_err(|e| e.to_string())?;
    let store = state.store.lock().unwrap();
    for c in &convs {
        store.upsert_conversation(c).map_err(|e| e.to_string())?;
    }
    for m in &msgs {
        store.upsert_message(m).map_err(|e| e.to_string())?;
    }
    let mut acct = store.get_account().map_err(|e| e.to_string())?;
    acct.last_sync_at = Some(res.synced_at);
    store.save_account(&acct).map_err(|e| e.to_string())?;
    Ok(res)
}

#[tauri::command]
fn list_conversations(state: State<AppState>) -> Result<Vec<Conversation>, String> {
    state
        .store
        .lock()
        .unwrap()
        .list_conversations()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_messages(state: State<AppState>, conversation_id: String) -> Result<Vec<Message>, String> {
    let store = state.store.lock().unwrap();
    store
        .mark_conversation_read(&conversation_id)
        .map_err(|e| e.to_string())?;
    store
        .get_messages(&conversation_id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn send_message(
    state: State<AppState>,
    conversation_id: String,
    text: String,
    reply_to_id: Option<String>,
    attachments: Vec<Attachment>,
) -> Result<Message, String> {
    let msg = state
        .transport
        .send_message(&conversation_id, &text, reply_to_id, attachments)
        .map_err(|e| e.to_string())?;
    state
        .store
        .lock()
        .unwrap()
        .upsert_message(&msg)
        .map_err(|e| e.to_string())?;
    Ok(msg)
}

#[tauri::command]
fn create_conversation(
    state: State<AppState>,
    title: String,
    handles: Vec<String>,
) -> Result<Conversation, String> {
    let colors = ["#2563eb", "#0d9488", "#d97706", "#db2777", "#4f46e5"];
    let participants: Vec<Participant> = handles
        .iter()
        .enumerate()
        .map(|(i, h)| {
            let clean = h.trim().to_string();
            let initials = clean
                .split(|c: char| !c.is_alphanumeric())
                .filter(|p| !p.is_empty())
                .take(2)
                .map(|p| p.chars().next().unwrap_or('?').to_ascii_uppercase())
                .collect::<String>();
            Participant {
                handle: clean.clone(),
                display_name: clean,
                initials: if initials.is_empty() { "?".into() } else { initials },
                avatar_color: colors[i % colors.len()].into(),
            }
        })
        .collect();
    let conv = Conversation {
        id: format!("conv-{}", Uuid::new_v4()),
        title: if title.trim().is_empty() {
            handles.join(", ")
        } else {
            title.trim().to_string()
        },
        is_group: participants.len() > 1,
        pinned: false,
        unread_count: 0,
        muted: false,
        participants,
        last_message_preview: "New conversation".into(),
        last_message_at: chrono::Utc::now(),
        typing: false,
    };
    state
        .store
        .lock()
        .unwrap()
        .upsert_conversation(&conv)
        .map_err(|e| e.to_string())?;
    Ok(conv)
}

#[tauri::command]
fn toggle_reaction(
    state: State<AppState>,
    message_id: String,
    emoji_type: ReactionType,
) -> Result<Option<Message>, String> {
    state
        .transport
        .toggle_reaction(&message_id, emoji_type.clone())
        .map_err(|e| e.to_string())?;
    let store = state.store.lock().unwrap();
    let acct = store.get_account().map_err(|e| e.to_string())?;
    let me = acct.apple_id.unwrap_or_else(|| "me".into());
    store
        .toggle_reaction(&message_id, emoji_type, &me, true)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn edit_message(
    state: State<AppState>,
    message_id: String,
    new_text: String,
) -> Result<(), String> {
    state
        .transport
        .edit_message(&message_id, &new_text)
        .map_err(|e| e.to_string())?;
    state
        .store
        .lock()
        .unwrap()
        .edit_message(&message_id, &new_text)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn unsend_message(state: State<AppState>, message_id: String) -> Result<(), String> {
    state
        .transport
        .unsend_message(&message_id)
        .map_err(|e| e.to_string())?;
    state
        .store
        .lock()
        .unwrap()
        .unsend_message(&message_id)
        .map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir");
            std::fs::create_dir_all(&data_dir).expect("failed to create app data dir");
            let db_path = data_dir.join("quartz.db");
            let store = Store::open(&db_path).expect("failed to open SQLite store");
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(&db_path, std::fs::Permissions::from_mode(0o600));
            }

            #[cfg(feature = "rustpush")]
            let transport: Box<dyn TransportBackend> =
                Box::new(quartz_core::RustPushAdapter::new());
            #[cfg(not(feature = "rustpush"))]
            let transport: Box<dyn TransportBackend> = Box::new(MockTransport::with_account(
                store.get_account().unwrap_or_default(),
            ));

            app.manage(AppState {
                store: Mutex::new(store),
                transport,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_account,
            import_activation,
            begin_login,
            submit_2fa,
            logout,
            sync_cloudkit,
            list_conversations,
            get_messages,
            send_message,
            create_conversation,
            toggle_reaction,
            edit_message,
            unsend_message,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Quartz");
}
