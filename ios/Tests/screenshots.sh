#!/bin/bash
# Startet die gebaute App im Simulator im Vorschau-Modus (siehe
# RidePass/App/DemoMode.swift) und fotografiert jede Seite mit den
# Vertragsdateien aus ios/Tests/fixtures. Es geht nichts an den Server.
#
#   ios/Tests/screenshots.sh <RidePass.app> <Zielordner>
#
# Die App muss für den Simulator gebaut sein (Debug). Bricht ab, wenn die App
# beim Start abstürzt.
#
# Mit PROTOKOLL=1 stehen die Bilder zusätzlich klein (Base64) in der Ausgabe.
# So lassen sie sich aus dem Protokoll eines GitHub-Laufs lesen, wenn sich das
# Artefakt nicht laden lässt: ios/Tests/screenshots-aus-protokoll.py.
set -euo pipefail

APP="${1:?Pfad zur gebauten RidePass.app fehlt}"
OUT="${2:?Zielordner fehlt}"
FIXTURES="$(cd "$(dirname "$0")/fixtures" && pwd)"
BUNDLE="com.tuttenbrocksee.ridepass"
WAIT="${WAIT:-3}"

mkdir -p "$OUT"

# Neuestes iPhone ohne Zusatz (z. B. „iPhone 17“) der neuesten iOS-Version.
UDID="$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
runtimes = json.load(sys.stdin)["devices"]
best = None
for runtime, devices in runtimes.items():
    match = re.search(r"iOS-(\d+)-(\d+)", runtime)
    if not match:
        continue
    version = (int(match.group(1)), int(match.group(2)))
    for device in devices:
        name = device["name"]
        plain = re.fullmatch(r"iPhone (\d+)", name)
        if not name.startswith("iPhone"):
            continue
        rank = (version, 1 if plain else 0, int(plain.group(1)) if plain else 0)
        if best is None or rank > best[0]:
            best = (rank, device["udid"], name, runtime)
if best is None:
    sys.exit("Kein iPhone-Simulator gefunden")
print(best[1])
sys.stderr.write("Simulator: %s (%s)\n" % (best[2], best[3].split(".")[-1]))
')"

xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl status_bar "$UDID" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3 >/dev/null 2>&1 || true
xcrun simctl install "$UDID" "$APP"

# Erster Start ohne Vorschau: legt den Ordner der App an und dauert nach der
# Installation länger. Ohne Anmeldung zeigt die App dabei nur die Startseite.
xcrun simctl launch "$UDID" "$BUNDLE" >/dev/null
sleep 12

# Die Vertragsdateien in den Ordner der App legen, damit sie sie sicher lesen darf.
DATA="$(xcrun simctl get_app_container "$UDID" "$BUNDLE" data)"
DEMO="$DATA/tmp/vorschau"
mkdir -p "$DEMO"
cp "$FIXTURES"/*.json "$DEMO/"

count=0

# shot <Name> [Startargumente …]: App neu starten, kurz warten, Bild ablegen.
shot() {
  local name="$1"
  shift
  local started pid begin=$SECONDS
  started="$(xcrun simctl launch --terminate-running-process "$UDID" "$BUNDLE" -RidePassDemo "$DEMO" "$@")"
  pid="${started##*: }"
  local launched=$((SECONDS - begin))
  sleep "$WAIT"
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "Die App ist bei „$name“ abgestürzt." >&2
    ls -t "$HOME/Library/Logs/DiagnosticReports"/RidePass* 2>/dev/null | head -n 1 | while read -r report; do
      head -n 120 "$report" >&2
    done
    exit 1
  fi
  xcrun simctl io "$UDID" screenshot --type=png "$OUT/$name.png" >/dev/null 2>&1
  count=$((count + 1))
  echo "$name: Start ${launched} s, gesamt $((SECONDS - begin)) s"
}

# pages <Name> <Anzahl> [Startargumente …]: eine lange Seite in mehreren Bildern von oben nach unten.
pages() {
  local name="$1" steps="$2"
  shift 2
  local i
  for ((i = 0; i < steps; i++)); do
    local at="0"
    if ((steps > 1)); then at="$(awk "BEGIN { printf \"%.3f\", $i / ($steps - 1) }")"; fi
    shot "$name-$((i + 1))" "$@" -RidePassDemoScroll "$at"
  done
}

shot  "01-willkommen"        -RidePassDemoScreen welcome
shot  "02-zugang-einrichten" -RidePassDemoScreen access-setup
shot  "03-zugang-anmelden"   -RidePassDemoScreen access-login
shot  "04-auswahl-personen"  -RidePassDemoScreen choose-persons
shot  "05-auswahl-abos"      -RidePassDemoScreen choose-abos
pages "10-start" 6           -RidePassDemoScreen start
pages "11-start-beach" 5     -RidePassDemoScreen start -RidePassDemoHome home-beach
pages "12-start-tagesgast" 2 -RidePassDemoScreen start -RidePassDemoHome home-guest
shot  "13-freigeschaltet"    -RidePassDemoScreen unlock
pages "20-awards" 4          -RidePassDemoScreen awards
pages "21-award-frei" 2      -RidePassDemoScreen award -RidePassDemoId 3
pages "22-award-offen" 2     -RidePassDemoScreen award -RidePassDemoId 4
pages "30-challenges" 5      -RidePassDemoScreen challenges
shot  "40-gutscheine"        -RidePassDemoScreen vouchers
shot  "41-gutschein"         -RidePassDemoScreen voucher -RidePassDemoId 71
pages "50-profil" 5          -RidePassDemoScreen profile
shot  "51-konto-loeschen"    -RidePassDemoScreen profile-delete -RidePassDemoScroll 1
pages "60-zeiten" 3          -RidePassDemoScreen times
pages "61-rueckblick" 2      -RidePassDemoScreen recap

# Dieselben Seiten mit großer Schrift: Die App wächst mit der Textgröße von
# iOS („Dynamic Type“). Zwei Stufen: die größte normale und die größte, bis
# zu der die App mitgeht. Kann der Simulator die Größe nicht setzen, entfallen
# diese Bilder.
large() {
  local size="$1" tag="$2"
  if ! xcrun simctl ui "$UDID" content_size "$size" >/dev/null 2>&1; then
    echo "Textgröße $size lässt sich in diesem Simulator nicht setzen, Bilder dazu entfallen."
    return 0
  fi
  shot  "$tag-willkommen"    -RidePassDemoScreen welcome
  pages "$tag-start" 3       -RidePassDemoScreen start
  shot  "$tag-freigeschaltet" -RidePassDemoScreen unlock
  shot  "$tag-awards"        -RidePassDemoScreen awards
  shot  "$tag-award"         -RidePassDemoScreen award -RidePassDemoId 4 -RidePassDemoScroll 1
  pages "$tag-challenges" 2  -RidePassDemoScreen challenges
  shot  "$tag-gutscheine"    -RidePassDemoScreen vouchers
  shot  "$tag-gutschein"     -RidePassDemoScreen voucher -RidePassDemoId 71
  pages "$tag-profil" 2      -RidePassDemoScreen profile
  shot  "$tag-konto-loeschen" -RidePassDemoScreen profile-delete -RidePassDemoScroll 1
  shot  "$tag-zeiten"        -RidePassDemoScreen times
}
large extra-extra-extra-large "70-gross"
large accessibility-extra-large "80-sehr-gross"
xcrun simctl ui "$UDID" content_size large >/dev/null 2>&1 || true

xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1 || true

# Kleiner ablegen: JPEG, längste Seite 1400 px.
for png in "$OUT"/*.png; do
  sips -s format jpeg -s formatOptions 80 -Z 1400 "$png" --out "${png%.png}.jpg" >/dev/null
  rm "$png"
done

echo "$count Bilder in $OUT"

if [ "${PROTOKOLL:-}" = "1" ]; then
  small="$(mktemp -d)"
  for jpg in "$OUT"/*.jpg; do
    name="$(basename "$jpg" .jpg)"
    sips -s format jpeg -s formatOptions 60 -Z 900 "$jpg" --out "$small/$name.jpg" >/dev/null
    echo "-----BILD $name-----"
    base64 -i "$small/$name.jpg" | fold -w 160
    echo "-----ENDE $name-----"
  done
  rm -rf "$small"
fi
