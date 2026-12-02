# Entscheidungen

Grundsatzentscheidungen, die man aus dem Code allein nicht ablesen kann.
Neueste unten in jedem Abschnitt.

## Cloud führt, Hub spiegelt (03.11.2026)

Räume, Geräte, Regeln, Klima und Zeitpläne werden nur in der Web-App
(Cloud) gepflegt: `KeyRoom`, `Device`, `RoomRule`, `RoomClimate`. Der Hub
holt sich die Konfiguration, zeigt „Räume“ an, schaltet Geräte im LAN,
führt Regeln weiter aus, wenn die Cloud nicht erreichbar ist, und ändert
Regeln nur über einen Proxy zur Cloud (PR #20–#22).

**Warum:** Konfiguration nicht doppelt pflegen, trotzdem schnell und
offline-fähig. **Folge:** Keinen eigenen Konfigurationsspeicher im Hub
anlegen, immer aus der Cloud synchronisieren.

## Hub bleibt im Management-VLAN (03.11.2026)

Der Hub hängt nur in VLAN 1 und erreicht Kameras, IoT und Anlage über das
Inter-VLAN-Routing des Routers. Die isolierten VLANs lassen per
Traffic-Regel nur die Hub-Adresse herein. Der ursprünglich geplante
Trunk-Port mit macOS-VLAN-Interfaces (`hub/install/setup-vlans.sh`) ist nur
noch eine Option. Kameras und DoorBird findet der Hub über ihre MAC wieder,
wenn sich die IP ändert (PR #10).

## Netzwerk konfiguriert Insight, der Hub liest nur

NETGEAR Insight hat keine offizielle Konfigurations-API. Der Hub schreibt
deshalb keine Router-, Switch- oder WLAN-Konfiguration, sondern liest per
SNMP mit (Ports, VLANs, MAC-Tabellen, Fehlerzähler). Auch die Sperrliste
für Geräte (PR #92) dokumentiert nur und warnt; das eigentliche Sperren
passiert von Hand in Insight (SSID → MAC-ACL, Richtlinie „Verbieten“).
Das Nachspielen von Insight-Sitzungstokens wurde bewusst abgelehnt.

## Eigener Telegram-Bot für den Hub-Assistenten (05.11.2026)

Der Hub-Assistent (lokales Modell über Ollama) hat einen eigenen Bot, nicht
den Alarm-Bot der Cloud, weil ein Bot nur einen Empfangsweg haben kann.
Lesende Werkzeuge laufen sofort; alles, was schaltet, braucht einen Knopf
„Ausführen“. Netzwerk-Änderungen und freie Shell-Befehle bekommt der
Assistent nie.

## Lieferdienste erst melden, dann öffnen (04.11.2026)

Die Lieferdienst-Erkennung an der Einfahrt läuft zuerst im Modus „Melden“,
nicht „Tor öffnen“. Grund: Fälschungsgefahr und Subunternehmer-Transporter
ohne Aufschrift. Vor dem Umschalten Treffer und Fehltreffer mit Aaron
durchsehen (Hub-Log „Lieferdienst“, `VehicleSighting.deliveryBrand`).

## Lieferdienste öffnen das Tor beim Klingeln (02.12.2026)

Aaron will, dass DHL und Deutsche Post das Tor automatisch öffnen. Die
Durchsicht der Treffer (09.11.–02.12.: 9 × DHL, 2 × GLS, 1 × DPD, keine
Fehltreffer bekannt) zeigt: Die Aufschrift allein reicht oft nicht (2 von 3
Ankünften nur auf einem Bild), der Fahrer klingelt aber immer kurz nach der
Erkennung. Deshalb öffnet der Hub standardmäßig erst beim Klingeln und auch
am bekannten Kennzeichen. Eingeschaltet wird je Kamera vom Betreiber
(„Erkennen und Tor öffnen“), ab Werk bleibt es beim Melden.

## Mammotion nur über ein Zweitkonto mit Sitzungs-Cache (04.11.2026)

Mammotion sperrt Konten bei wiederholten Passwort-Logins. Der Mäher-Dienst
meldet sich einmal an, hält die Sitzung in `hub/mower/.cache/session.json`,
merkt sich abgelehnte Zugangsdaten und probiert sie nie wieder. Die Mäher
sind für das Zweitkonto freigegeben, nicht daran gebunden. Die
Mäher-Kamera kommt nur in der Großansicht der Zentrale, weil jede
Verbindung die Kamera am Mäher einschaltet.

## emp-control nur über den Live-Monitor-Link (05.11.2026)

emp-control (Personal, Zeiterfassung, Schichten) ist eine eigene App mit
eigener Datenbank. Die Cloud liest nur deren Live-Monitor
(`/api/monitor/live?token=…`, Link in Einstellungen → emp-control); der Hub
fragt die Cloud über `/api/hub/staff`. **Keinen** direkten Datenbankzugriff
vom Hub auf emp-control einbauen, sondern `/api/hub/staff` erweitern.

## Ein Design-Regelwerk, schlichte Optik (04./05.11.2026, neu 14.11.2026)

Aaron wollte die Oberfläche zuerst „cleaner, Richtung iOS 26/27 Liquid Glass“.
Am 14.11.2026 hat er das abgelöst: „das ganze Design überarbeiten und schlichter
gestalten. Heller Hintergrund und Dark-, Light-Mode. Clean, modern und sexy.“
Seitdem: deckende Flächen mit Haarlinie statt Glas, kein Weichzeichner, keine
Farbverläufe, Hell als Standard, Dunkel gleichwertig.
Einziges Regelwerk ist [`docs/design-regeln.md`](../design-regeln.md); kein
zweites anlegen. Auf dem Handy scrollt nichts seitlich (keine Seite, keine
Tab-Leiste, keine Tabelle bei 360 px). Seiten nur mit den Bausteinen aus
`src/components/ui` umbauen, keine eigenen Grautöne oder Karten.

## Gesichtserkennung und Datenschutz

Keine Kameras in Umkleiden und WCs; Belegung dort nur über Türzähler oder
Bewegungsmelder. Wiedererkennung über Kameras hinweg merkt sich nur eine
Kleidungsbeschreibung für 8 Stunden, kein Bild und kein Gesichtsmerkmal.
Gesichtserkennung läuft auch auf gezoomten Nahaufnahmen (optischer Zoom
der Kamera und digitale Kopf-Ausschnitte), Aarons Entscheidung vom
13.11.2026. Abgeglichen wird weiter nur gegen die gepflegte Gesichtsliste.

## Hub-Maschine: frisch aufgesetzt statt migriert (05.11.2026)

Der Mac Studio wurde ohne Migrationsassistent eingerichtet. Übernommen
wurden gezielt `hub/.env`, `hub/.tls` (damit iPhones der lokalen CA weiter
vertrauen), `hub/.cache`, `hub/mower/.cache`, `webcams/config.json` und
`webcams/infra/go2rtc.yaml`. Er hat die Adresse des iMac übernommen und
behält den bisherigen `HUB_NAME`, damit der Hub-Eintrag in der Cloud samt
Verlauf bleibt. Nie zwei Hubs mit demselben Namen gleichzeitig laufen
lassen; sie nehmen sich gegenseitig die Aufgaben weg.

## Indizes auf Ticket und Scan nur mit CONCURRENTLY (24.11.2026)

Der Production-Build führt `prisma migrate deploy` während des laufenden
Betriebs aus. Ein einfaches `CREATE INDEX` sperrt die Tabelle für
Schreibzugriffe, bis der Index gebaut ist; auf `Scan` und `Ticket` stehen in
der Zeit Scans am Drehkreuz und das Einlösen von Tickets. Deshalb bekommt
jeder neue Index auf `Ticket` oder `Scan` eine eigene Migration mit genau
einer Anweisung `CREATE INDEX CONCURRENTLY IF NOT EXISTS ...`. Nur eine
Migration mit genau einer Anweisung läuft ohne umschließende Transaktion,
und nur dann ist `CONCURRENTLY` erlaubt. Der Indexname muss genau der sein, den Prisma aus
dem Schema ableitet (`<Modell>_<Spalten>_idx`), sonst meldet
`prisma migrate diff` eine Abweichung. Ersetzt ein neuer Index einen alten,
wird der alte erst in einer späteren Migration entfernt, ebenfalls einzeln mit
`DROP INDEX CONCURRENTLY IF EXISTS ...`. Mehrere Anweisungen in einer Datei
laufen in einer gemeinsamen Transaktion; ein einfaches `DROP INDEX` hält dort
die Sperre auf der Tabelle bis zum Ende der ganzen Migration. Beispiel:
`prisma/migrations/20261124220000_*` bis `20261124220447_*`.
