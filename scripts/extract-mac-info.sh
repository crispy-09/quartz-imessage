#!/usr/bin/env bash
# One-time hardware identifier export script for Intel Macs.
# Run this once on macOS, copy the JSON into Quartz -> One-Time Intel Mac Activation,
# and then the Mac can be turned off. No always-on server is needed.
#
# Note: This reads only local hardware identifiers (no Apple Account credentials,
# no passwords, and no messages). Keep the output private.

set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "Error: Run this script on your Intel Mac (macOS)." >&2
  exit 1
fi

SERIAL="$(ioreg -rd1 -c IOPlatformExpertDevice | awk -F'"' '/IOPlatformSerialNumber/{print $4}')"
BOARD_ID="$(ioreg -rd1 -c IOPlatformExpertDevice | awk -F'"' '/board-id/{print $4}' | tr -d '<>' || true)"
MODEL="$(sysctl -n hw.model)"
OS_VERSION="$(sw_vers -productVersion)"

# MLB (Logic Board Serial) and ROM from NVRAM if accessible
MLB="$(nvram 4D1EDE05-38C7-4A6A-9CC6-4BCCA8B38C14:MLB 2>/dev/null | awk '{print $2}' || true)"
ROM_RAW="$(nvram 4D1EDE05-38C7-4A6A-9CC6-4BCCA8B38C14:ROM 2>/dev/null | awk '{print $2}' || true)"

if [[ -z "$MLB" ]]; then
  MLB="REPLACE_WITH_MLB_FROM_MAC"
fi
if [[ -z "$ROM_RAW" ]]; then
  ROM_RAW="$(ifconfig en0 2>/dev/null | awk '/ether/{print $2}' | tr -d ':' | tr '[:lower:]' '[:upper:]' || echo "REPLACE_WITH_ROM")"
fi

clean() {
  printf '%s' "$1" | tr -d '\r\n"\\'
}

cat <<EOF
{
  "serial_number": "$(clean "$SERIAL")",
  "board_id": "$(clean "$BOARD_ID")",
  "mlb": "$(clean "$MLB")",
  "rom": "$(clean "$ROM_RAW")",
  "model": "$(clean "$MODEL")",
  "os_version": "$(clean "$OS_VERSION")",
  "imported_at": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
}
EOF
