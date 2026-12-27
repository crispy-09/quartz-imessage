# Quartz

Cross-platform **iMessage desktop client for Linux and Windows** with a single consistent UI (Tauri v2 + React + TypeScript + Vanilla CSS) and a Rust backend (`crates/quartz-core`) designed around **one-time Intel Mac hardware activation**—no always-on Mac server like BlueBubbles.

## What's Included (v1)

- **Consistent Linux & Windows UI**: Light/dark themes, pinned conversations, instant search, 1:1 & group chats, tapback reactions, reply quotes, edit/unsend, file & image attachments, and delivery status indicators.
- **Rust Core Engine (`crates/quartz-core`)**:
  - Local SQLite persistence (`rusqlite` bundled) for account state, activation data, conversations, messages, reactions, and attachments.
  - Clean `TransportBackend` trait separating UI/storage from the Apple protocol layer.
  - **`MockTransport`**: Works out of the box for local UI/feature testing without an Apple Account.
  - **`RustPushAdapter`** (`--features rustpush`): Structured integration boundary for `OpenBubbles/rustpush` (GSA 2FA login, IDS registration, APNs push messaging, and Messages in iCloud CloudKit sync).
- **One-Time Intel Mac Helper**: `scripts/extract-mac-info.sh` collects the hardware identifiers needed for activation (serial number, board ID, MLB, ROM, model, macOS version) as JSON. The Mac can be turned off afterward.
- **Built-in Guidance for Open Questions**:
  - **Phone number registration**: One-time Mac activation registers Apple Account emails. Using a phone number requires a separate PNR flow (tracked in Settings → Active Handles).
  - **Advanced Data Protection (ADP)**: Onboarding reminds the user to verify ADP is off on an Apple device if they want Messages in iCloud history sync.

## Project Structure

```
quartz/
├── crates/quartz-core/       # Pure Rust core: models, SQLite store, transport trait
├── src-tauri/                # Tauri v2 desktop wrapper (Linux & Windows)
├── src/                      # Consistent React + TypeScript + Vanilla CSS UI
└── scripts/
    └── extract-mac-info.sh   # Run once on Intel Mac to export activation JSON
```

## Quick Start

### 1. Run the UI locally (Demo / Mock Mode)
```bash
npm install
npm run dev
```

### 2. Run Rust core unit tests
```bash
npm run test:core
```

### 3. Build the Desktop App (Linux / Windows)
- **Windows**: WebView2 is built into Windows 10/11. Run `npm run tauri build`.
- **Linux (Ubuntu/Debian)**:
  ```bash
  sudo apt-get install libwebkit2gtk-4.1-dev build-essential curl wget file libssl-dev libayatana-appindicator3-dev librsvg2-dev
  npm run tauri build
  ```
- **Linux (Arch)**:
  ```bash
  sudo pacman -S --needed webkit2gtk-4.1 gtk3 librsvg base-devel openssl nodejs npm rust
  npm run tauri build
  ```

### 4. Wiring Live Apple Protocol (`rustpush`)
See [`crates/quartz-core/src/transport/rustpush_adapter.rs`](crates/quartz-core/src/transport/rustpush_adapter.rs) for the exact integration points:
1. Add `OpenBubbles/rustpush` to `crates/quartz-core/Cargo.toml` under the `rustpush` feature.
2. Load the exported Intel Mac `ActivationData` (plus Apple's validation blob if required by your target macOS version) into `rustpush`.
3. Complete GrandSlam SRP + 6-digit 2FA login, maintain the APNs TLS socket, and trigger CloudKit sync for `com.apple.messages` zones.
4. Build with `npm run tauri build -- --features rustpush`.
