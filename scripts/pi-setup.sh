#!/usr/bin/env bash
# Sonic Stage – Raspberry Pi einrichten (Kiosk, Pi-Bridge, Schriften, Mikrofon, Display-Zeitplan).
#
#   sudo bash scripts/pi-setup.sh --url https://dein-projekt.vercel.app
#
# Optionen:
#   --url <adresse>      Adresse des Dashboards (Pflicht)
#   --user <name>        Benutzer, unter dem Kiosk und Bridge laufen (Standard: der Aufrufer von sudo, sonst „pi“)
#   --ausgang <name>     Bildschirm-Ausgang für den Display-Zeitplan (Standard: HDMI-A-1, siehe „wlr-randr“)
#   --ohne-bridge        nur Kiosk und Schriften, keine Pi-Bridge (Lampen, Eventim, Watchdog, Display-Zeitplan)
#   --trocken            nur anzeigen, was passieren würde – nichts wird verändert
#
# Das Skript ist wiederholbar: Ein zweiter Lauf bringt alles auf denselben Stand (z. B. nach einer neuen Adresse).
# Die Lampen werden nicht hier zugeordnet – dafür danach einmal `node bridge/setup.ts` (lässt jede Lampe blinken).
set -euo pipefail

URL=""
KIOSK_USER="${SUDO_USER:-pi}"
OUTPUT="HDMI-A-1"
BRIDGE=1
DRY=0
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

while [ $# -gt 0 ]; do
  case "$1" in
    --url) URL="${2:-}"; shift 2 ;;
    --user) KIOSK_USER="${2:-}"; shift 2 ;;
    --ausgang) OUTPUT="${2:-}"; shift 2 ;;
    --ohne-bridge) BRIDGE=0; shift ;;
    --trocken) DRY=1; shift ;;
    -h|--help) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unbekannte Option: $1 (Hilfe: --help)" >&2; exit 2 ;;
  esac
done

fail() { echo "✖ $*" >&2; exit 1; }
step() { echo; echo "▶ $*"; }
run() {
  echo "  \$ $*"
  [ "$DRY" = 1 ] || "$@"
}
as_user() { run sudo -u "$KIOSK_USER" -H "$@"; }
# Datei schreiben (Inhalt von stdin), nur wenn sie sich ändert
put() {
  local path="$1" mode="${2:-644}" content
  content="$(cat)"
  if [ -f "$path" ] && [ "$(cat "$path")" = "$content" ]; then echo "  = $path (unverändert)"; return; fi
  echo "  ✎ $path"
  if [ "$DRY" = 1 ]; then printf '%s\n' "$content" | sed 's/^/      /'; return; fi
  mkdir -p "$(dirname "$path")"
  printf '%s\n' "$content" > "$path"
  chmod "$mode" "$path"
}

[[ "$URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?/?$ ]] || fail "--url fehlt oder ist keine https-Adresse ohne Pfad (z. B. https://dein-projekt.vercel.app)"
URL="${URL%/}"
[[ "$KIOSK_USER" =~ ^[a-z_][a-z0-9_-]*$ ]] || fail "--user: ungültiger Benutzername"
[[ "$OUTPUT" =~ ^[A-Za-z0-9-]+$ ]] || fail "--ausgang: ungültiger Name"
if [ "$DRY" = 0 ]; then
  [ "$(id -u)" = 0 ] || fail "bitte mit sudo starten"
  id "$KIOSK_USER" >/dev/null 2>&1 || fail "Benutzer $KIOSK_USER gibt es nicht"
  command -v apt-get >/dev/null || fail "nur für Raspberry Pi OS / Debian (apt)"
fi
HOME_DIR="$(getent passwd "$KIOSK_USER" 2>/dev/null | cut -d: -f6 || true)"
HOME_DIR="${HOME_DIR:-/home/$KIOSK_USER}"
echo "Sonic Stage einrichten: $URL · Benutzer $KIOSK_USER · Projekt $DIR$([ "$DRY" = 1 ] && echo ' · TROCKENLAUF')"

step "Pakete: Chromium, Schriften (Japanisch/Chinesisch/Koreanisch, Emoji), Bildschirmsteuerung"
CHROMIUM_PKG=chromium
if [ "$DRY" = 0 ] && ! apt-cache show chromium >/dev/null 2>&1; then CHROMIUM_PKG=chromium-browser; fi
run apt-get update -qq
run apt-get install -y -qq "$CHROMIUM_PKG" fonts-noto-cjk fonts-noto-color-emoji wlr-randr
CHROMIUM_BIN="$(command -v chromium || command -v chromium-browser || echo /usr/bin/chromium)"

step "Chromium-Richtlinie: Mikrofon und Autoplay für das Dashboard ohne Nachfrage"
put /etc/chromium/policies/managed/sonic-stage.json <<JSON
{
  "AudioCaptureAllowedUrls": ["$URL"],
  "AutoplayAllowed": true,
  "TranslateEnabled": false,
  "PasswordManagerEnabled": false,
  "DefaultNotificationsSetting": 1,
  "NotificationsAllowedForUrls": ["$URL"]
}
JSON

step "Bildschirmschoner aus (Ruhezeit und Einbrennschutz übernimmt das Dashboard)"
if command -v raspi-config >/dev/null 2>&1 || [ "$DRY" = 1 ]; then run raspi-config nonint do_blanking 1; fi

step "Kiosk als Benutzerdienst (startet mit der Sitzung, bei Absturz neu)"
put "$HOME_DIR/.config/systemd/user/sonic-kiosk.service" <<UNIT
# erzeugt von scripts/pi-setup.sh – bei neuer Adresse das Skript erneut starten
[Unit]
Description=Sonic Stage Kiosk (Chromium)
After=graphical-session.target

[Service]
ExecStart=$CHROMIUM_BIN --kiosk --noerrdialogs --disable-infobars --ignore-gpu-blocklist --enable-gpu-rasterization --autoplay-policy=no-user-gesture-required --check-for-update-interval=31536000 $URL
Restart=always
RestartSec=5

[Install]
WantedBy=graphical-session.target
UNIT
[ "$DRY" = 1 ] || chown -R "$KIOSK_USER:" "$HOME_DIR/.config/systemd"
run loginctl enable-linger "$KIOSK_USER"
as_user XDG_RUNTIME_DIR="/run/user/$(id -u "$KIOSK_USER" 2>/dev/null || echo 1000)" systemctl --user daemon-reload || true
as_user XDG_RUNTIME_DIR="/run/user/$(id -u "$KIOSK_USER" 2>/dev/null || echo 1000)" systemctl --user enable sonic-kiosk.service || true

if [ "$BRIDGE" = 1 ]; then
  step "Pi-Bridge: Abhängigkeiten (Node ≥ 22.18 nötig)"
  if [ "$DRY" = 0 ]; then
    command -v node >/dev/null || fail "Node.js fehlt – z. B. „sudo apt install nodejs“ (Version ≥ 22.18) oder von nodejs.org"
    node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' \
      || fail "Node $(node -v) ist zu alt – mindestens 22.18 (führt TypeScript direkt aus)"
  fi
  as_user bash -c "cd '$DIR' && npm ci --omit=dev --ignore-scripts --no-audit --no-fund"

  step "Pi-Bridge: Konfiguration (Adresse, Watchdog, Display-Zeitplan)"
  CONFIG="$DIR/bridge/config.json"
  # bestehende Lampen-Zuordnung bleibt; nur Adresse, Watchdog und Display werden gesetzt
  as_user node -e '
    const fs = require("node:fs");
    const [path, url, output] = process.argv.slice(1);
    let c = {};
    try { c = JSON.parse(fs.readFileSync(path, "utf8")); } catch {}
    c.allowedOrigins = [...new Set([url, ...(c.allowedOrigins ?? []).filter((o) => o !== "https://dein-projekt.vercel.app")])];
    c.port ??= 8787;
    c.lamps ??= [];
    c.watchdog ??= { command: "systemctl --user restart sonic-kiosk.service", timeoutS: 60, frameStallS: 30, cooldownS: 300 };
    c.display = { off: `wlr-randr --output ${output} --off`, on: `wlr-randr --output ${output} --on` };
    fs.writeFileSync(path, JSON.stringify(c, null, 2) + "\n");
    console.log(`  ✎ ${path} (${c.lamps.length} Lampe(n) zugeordnet)`);
  ' "$CONFIG" "$URL" "$OUTPUT"

  step "Pi-Bridge als Systemdienst"
  NODE_BIN="$(command -v node || echo /usr/bin/node)"
  put /etc/systemd/system/sonic-bridge.service <<UNIT
# erzeugt von scripts/pi-setup.sh
[Unit]
Description=Sonic Stage Pi-Bridge (Govee-Lampen, Eventim, Watchdog, Display)
After=network-online.target
Wants=network-online.target

[Service]
User=$KIOSK_USER
WorkingDirectory=$DIR
Environment=XDG_RUNTIME_DIR=/run/user/$(id -u "$KIOSK_USER" 2>/dev/null || echo 1000)
Environment=WAYLAND_DISPLAY=wayland-0
Environment=DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u "$KIOSK_USER" 2>/dev/null || echo 1000)/bus
ExecStart=$NODE_BIN bridge/main.ts bridge/config.json
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=$DIR/bridge
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
  run systemctl daemon-reload
  run systemctl enable --now sonic-bridge.service
  run systemctl restart sonic-bridge.service
fi

step "Fertig"
echo "  • Neu starten (sudo reboot) – danach startet das Dashboard im Vollbild."
[ "$BRIDGE" = 1 ] && echo "  • Lampen zuordnen: cd $DIR && node bridge/setup.ts   ·   Status: http://127.0.0.1:8787/status"
echo "  • Ruhezeit (Bildschirm nachts aus): Einstellungen → Display-Zeitplan im Dashboard"
echo "  • Mikrofon: USB-Mikrofon anschließen – die Freigabe ist per Richtlinie schon erteilt"
