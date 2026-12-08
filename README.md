# EMP Access

Zutritts- und Betriebssystem für einen Freizeitstandort: Drehkreuze und Türen
mit Ticket-Scan, Kassen-Kiosk, Schließanlage, Kameras mit Personen- und
Kennzeichenerkennung, Beschallung, Bewässerung, Netzwerkinventar und
Raumregeln – als Multi-Mandanten-Cloud auf Vercel mit Neon Postgres.

Projektwissen (Entscheidungen, Netzwerk, Hub-Betrieb, offene Punkte):
[`docs/projektwissen/`](docs/projektwissen/README.md).

## Architektur

Vier Laufzeitumgebungen in einem Repository:

| Teil | Ordner | Läuft wo | Aufgabe |
| --- | --- | --- | --- |
| Cloud | `src/` | Vercel (Region `fra1`), Neon Postgres | Dashboard, öffentliche Token-Seiten (Monitor, Kiosk, Scanner), API für Geräte und Integrationen, Crons |
| Hub | `hub/` | Mac vor Ort (launchd) | Kameras, DoorBird, Gesichter, Kennzeichen, Netzwerkscan; verbindet sich nur ausgehend |
| Scanner-Pi | `raspberry-pi/emp_scanner` | Raspberry Pi am Drehkreuz | USB-Scanner, Relais, Heartbeat |
| Audio-Pi | `raspberry-pi/emp_audio` | Raspberry Pi am Verstärker | Musik, Durchsagen, Snapcast |

Hub und Pis aktualisieren sich selbst aus `origin/main`; neu gestartet wird
nur, wenn sich ihr eigener Ordner geändert hat.

**Mandantentrennung.** Jede Anfrage bekommt über `tenantClient(accountId)`
(`src/lib/prisma.ts`) einen Prisma-Client, der jede Query auf den Account
einschränkt und beim Anlegen den `accountId` setzt. Der rohe Client ist Cron,
Super-Admin und den öffentlichen Token-Endpunkten vorbehalten, die den Account
selbst mitgeben. Die RLS-Policies in der Datenbank bleiben bestehen, greifen
für die Owner-Rolle der App aber nicht – `npx tsx scripts/db-rls-check.ts`
zeigt den Ist-Zustand.

**Auth.** Dashboard per E-Mail/Passwort (bcrypt, Sperre nach zehn
Fehlversuchen je E-Mail und Client-IP, über alle IPs nur Verlangsamung und Takt, optional TOTP) oder per Passkey (WebAuthn), JWT-Sitzung eine Woche mit Revalidierung gegen
die Datenbank alle fünf Minuten. Maschinen nutzen das Account-API-Token
(Hub, Integrationen) oder ein Geräte-Token pro Pi (nur Geräte-Endpunkte,
Gerätedetail → *Geräte-Token*). Öffentliche Seiten (Monitor, Kiosk, Scanner,
Mitarbeiter-PWA, Schlüsselprotokoll) laufen über zufällige URL-Token; die
schreibenden Endpunkte sind pro Token gebremst.

**Bilder und PDFs** liegen im Vercel-Blob-Speicher (privat), die Datenbank
hält nur den Pfad. Altbestand in den Bytes-Spalten zieht
`npx tsx scripts/migrate-images-to-blob.ts` um; der nächtliche Cron räumt
verwaiste Dateien weg.

## Entwicklung

```bash
npm install
npx prisma generate
npm run dev          # http://localhost:3000
npm run typecheck    # tsc --noEmit
npm run lint
npm test             # node:test in src/lib/*.test.ts
```

Umgebungsvariablen (lokal in `.env`, auf Vercel unter Settings → Environment
Variables): `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (Migrationen),
`AUTH_SECRET`, `AUTH_URL`, `CRON_SECRET`, `BLOB_READ_WRITE_TOKEN`, optional
`BLOB_PRIVATE_READ_WRITE_TOKEN` oder `BLOB_PRIVATE_STORE_ID` (privater
Bilder-Speicher), `XAI_API_KEY` (TTS), `NEXT_PUBLIC_VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`/
`VAPID_SUBJECT` (Web-Push), `TWO_FACTOR_KEY`, `WEBSITE_DATABASE_URL`
(Nur-Lese-Zugang `emp_access_reader` auf die Datenbank der Website, für den
Abgleich unter Betriebszeiten; gilt nur für Mandant `WEBSITE_ACCOUNT_ID`,
Standard 1).

**Datenbank.** Schema in `prisma/schema.prisma`, Migrationen in
`prisma/migrations`. Der Vercel-Build (`scripts/vercel-build.mjs`) führt
`prisma migrate deploy` nur für Production aus; Preview-Deployments migrieren
nur mit `PREVIEW_MIGRATE=1` (setzen, wenn die Neon-Integration pro Preview
eine eigene Branch anlegt). Nach Schema-Änderungen `npm run tenant-models`
ausführen, damit die Liste der Mandanten-Modelle stimmt (CI prüft das).

**Crons** (`vercel.json`): `audio-schedules` minütlich, `tick-5min`
(Raumregeln, Bewässerung, Geräte-Offline-Check, Telegram-Tagesbericht),
`anny-sync` stündlich, `email-automations` täglich, `cleanup` nachts
(abgelaufene Tickets, Löschfristen, Blob-GC). Alle verlangen
`Authorization: Bearer <CRON_SECRET>`.

**Skripte** in `scripts/`: Prüf- und Wartungswerkzeuge; einmalige
Datenkorrekturen liegen in `scripts/archive/`.

## Telegram Tagesbericht (Vercel Cron)

1. **Umgebungsvariable `CRON_SECRET`** in Vercel anlegen (z. B. 32 Zeichen Zufall), **Production** (und ggf. Preview) aktivieren, danach **Redeploy**.
2. Ohne `CRON_SECRET` antwortet `/api/cron/tick-5min` mit **503** – der Job läuft dann nicht sichtbar „erfolgreich“.
3. Vercel sendet bei Cron-Aufrufen `Authorization: Bearer <CRON_SECRET>`. Der Wert muss **exakt** mit der Variable übereinstimmen.
4. Der Bericht wird gesendet, sobald der 5-Minuten-Tick die in den Einstellungen gewählte **Berliner Uhrzeit** erreicht hat; pro Tag genau einmal (`dailyReportLastSentAt`), ein verspäteter Tick holt ihn bis 20 Minuten nach.
5. Test manuell:  
   `curl -s -H "Authorization: Bearer DEIN_CRON_SECRET" "https://deine-domain.vercel.app/api/cron/tick-5min"`

## Push-Benachrichtigung „Gerät offline" (PWA / Web-Push)

Alle 5 Minuten prüft `/api/cron/tick-5min`, ob Geräte offline gegangen
(oder wieder online gekommen) sind, und sendet Web-Push an alle im Dashboard
registrierten Browser/PWA-Geräte. Pro Offline-Episode gibt es genau eine
Benachrichtigung (Zustandsübergang, kein Spam).

**Einrichtung:**

1. VAPID-Schlüsselpaar erzeugen: `npx web-push generate-vapid-keys`
2. In Vercel als Umgebungsvariablen anlegen (Production, danach Redeploy):
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` – Public Key
   - `VAPID_PRIVATE_KEY` – Private Key
   - `VAPID_SUBJECT` – Kontakt, z. B. `mailto:admin@deine-domain.de`
3. `CRON_SECRET` muss gesetzt sein (siehe Telegram-Abschnitt) – der Cron nutzt dieselbe Auth.
4. Im Dashboard unter **Einstellungen → Push-Benachrichtigungen** auf jedem
   gewünschten Gerät „Auf diesem Gerät aktivieren" drücken.
   - **iPhone/iPad:** Die Seite muss zuerst über Safari **zum Home-Bildschirm
     hinzugefügt** und von dort geöffnet werden, sonst erlaubt iOS kein Web-Push.
5. Pro Gerät die Überwachung einschalten: Gerätedetail → **Bearbeiten** →
   **Offline-Benachrichtigung** (Opt-in, Standard: aus). Nur Geräte mit
   aktiviertem Schalter lösen Push-Meldungen aus.
5. Test manuell:  
   `curl -s -H "Authorization: Bearer DEIN_CRON_SECRET" "https://deine-domain.vercel.app/api/cron/tick-5min"`

**Erkennung je Gerätetyp:** Raspberry Pi über Heartbeat (`lastUpdate` älter als
5 Min = offline), Shelly über die Shelly Cloud, GARDENA über die GARDENA Cloud.
Nuki wird nicht geprüft. Shelly-Geräte ohne Cloud-Anbindung (nur lokale IP)
können von Vercel aus nicht erreicht und daher nicht überwacht werden.

## Audio (Musik & Durchsagen)

Zentrale Beschallung über Zonen-Abspieler. Jede **Zone** ist ein Raspberry Pi
mit angeschlossenem Verstärker; gesteuert wird alles im Dashboard unter
**Audio**. Musik und Ansagen liegen im Blob-Storage, die Pis halten die Dateien
lokal vor und spielen auch ohne Internetverbindung weiter.

**Umgebungsvariablen (Vercel → Settings → Environment Variables):**

- `BLOB_READ_WRITE_TOKEN` – öffentlicher Vercel-Blob-Speicher für Audio und
  Newsletter-Bilder. Ohne den Token schlagen Uploads und das Rendern von
  Sprachansagen fehl. Der Code übergibt ihn immer ausdrücklich.
- `BLOB_PRIVATE_READ_WRITE_TOKEN` oder `BLOB_PRIVATE_STORE_ID` – zweiter,
  privater Vercel-Blob-Speicher für Scan-, Personen- und Fahrzeugbilder,
  Alarmbilder, PDFs und Challenge-Fotos (`src/lib/blob-store.ts`). Im
  Dashboard mit dem Präfix `BLOB_PRIVATE` anbinden, nie ohne Präfix. Mit
  statischem Token entsteht `BLOB_PRIVATE_READ_WRITE_TOKEN`, bei OIDC die
  Store-ID; den OIDC-Token gibt der Code dann ausdrücklich mit. Das Skript
  `scripts/migrate-images-to-blob.ts` braucht den statischen Token. Der Audio-Speicher ist öffentlich und nimmt diese Dateien
  nicht an. Ohne privaten Speicher bleiben sie als Bytes in der Datenbank. Den
  Speicher nicht wieder abkoppeln, sobald Dateien darin liegen.
- `XAI_API_KEY` – Text-zu-Sprache für Durchsagen (xAI, `POST /v1/tts`, deutsch).
  Gleicher Text mit gleicher Stimme wird gecacht, es fällt also nur beim ersten
  Mal ein Aufruf an. Die Stimmenauswahl im Dialog kommt aus
  `GET /v1/tts/voices`, damit dort nichts steht, was die API ablehnt.
- `CRON_SECRET` – wird von `/api/cron/audio-schedules` mitgenutzt (minütlich).

**Zone einrichten:**

1. Unter **Geräte → Gerät hinzufügen** die Hardware **Audio-Player** wählen
   (Typ `AUDIO_PLAYER`). Die Gerätedetails zeigen danach das Konfigurations-JSON
   für den Pi.
2. Unter **Audio → Zonen** eine Zone anlegen und das Gerät zuordnen. Dazu den
   **Raum**, den die Zone beschallt: über ihn erbt sie die Betriebszeit des
   Raums (siehe **Betriebszeiten** und **Räume**), und sie erscheint mit
   Start/Stopp auf der Raumkarte. Die Zuordnung geht auch im Raum-Dialog unter
   **Räume** („Beschallung in diesem Raum“).
3. **Quelle** wählen – das ist, was der Start-Knopf abspielt:
   - *Playlist* → die eingestellte Standard-Playlist
   - *Webradio* → die eingetragene Stream-URL, z. B.
     `https://stream.bigfm.de/sunsetlounge/mp3-128/homepage/`. Immer die
     Sender-URL eintragen, nicht die Adresse, auf die sie weiterleitet – die
     enthält einen Sitzungsschlüssel und läuft ab.
   - *Keine Musik* → Zone macht ausschließlich Durchsagen
4. Lautstärken setzen: *Musik* (Grundpegel), *Durchsage* und *Ducking*
   (Musikpegel während einer Ansage). Der Pi hebt Ansagen vor der Wiedergabe auf
   einen einheitlichen Pegel an, weil Sprachdateien von Natur aus leiser sind als
   gemasterte Musik. Setzt sich eine Ansage trotzdem nicht durch, gehört der
   Ducking-Pegel weiter herunter – nicht die Durchsage weiter hoch.
5. Überlappen sich Zonen akustisch, bei allen dieselbe **Sync-Gruppe**
   eintragen – die Abspieler laufen dann über Snapcast synchron.
6. **Musik automatisch an und aus**: Zur Startzeit spielt die Zone ihre
   Quelle, zur Endzeit stoppt sie. Drei Möglichkeiten:
   - *Aus* – keine Automatik, Musik läuft, bis jemand stoppt.
   - *Eigene Zeiten* – je Wochentag Start und Ende direkt an der Zone, z. B.
     Di–Fr 12:00–20:00, Sa+So 10:00–20:00, Montag aus. Ende vor Start läuft
     über Mitternacht. Der einfachste Weg für eine Zone wie das Restaurant.
   - *Betriebszeit des Raums* – Start und Ende aus der Betriebszeit, je Ende
     mit Versatz in Minuten („Beginn −30, Ende +30“ heißt: eine halbe Stunde
     vorher an, eine halbe Stunde später aus), samt Saison und Ausnahmetagen.
     Endet die letzte Saison, bleibt die Zone stumm – Dialog und Zonenkarte
     warnen dann.

   Außerhalb startet keine eigene Musik – auch nicht per Hand, Zeitplan oder
   Regel. Durchsagen laufen immer, und wer per AirPlay oder Bluetooth sendet,
   wird nicht ausgebremst. Die Zonenkarte zeigt den Stand („Musik aus bis
   morgen 12:00“).

Die Quelle bleibt beim Stoppen erhalten; `sourceKind` in der Datenbank ist
dagegen der Ist-Zustand, den der Pi nach Neustart, Durchsage oder zum Beginn
der Musikzeit wieder aufnimmt. Ein Stopp gilt nur bis zum Ende der Musikzeit:
danach setzt der Server `sourceKind` wieder auf die Quelle der Zone, damit die
Musik am nächsten Tag von selbst startet.

**Mithören:** Der Kopfhörer-Knopf auf einer Zonenkarte spielt deren Quelle auf
dem eigenen Gerät – bei Webradio denselben Stream, bei einer Playlist deren
Titel, beginnend beim zuletzt gemeldeten. Es läuft immer nur eine Zone.

Das ist kein Abhören des Verstärkerausgangs: ob am Lautsprecher wirklich Ton
ankommt, sagt das Mithören nicht. Durchsagen sind nicht dabei, die laufen als
eigener Job auf dem Pi. Bei Playlists ist es außerdem nicht taktgleich, weil der
Pi keine Wiedergabeposition meldet, sondern nur alle 60 Sekunden einen Titel.

**Zeitpläne** (Tab **Zeitpläne**): Ein Zeitplan besteht aus Aktion, Zeitpunkt
und Wochentagen. Der Zeitpunkt ist entweder eine **Uhrzeit** oder
**Betriebsbeginn** bzw. **Betriebsende** mit Verschiebung in Minuten („Stopp,
Betriebsende −15 Min.“). Welche Betriebszeit gilt, entscheidet der Zeitplan
selbst oder – Vorgabe – der Raum der jeweiligen Zielzone; Zonen in
verschiedenen Räumen sind dann zu verschiedenen Zeiten dran. Eine Zone ohne
Raum mit Betriebszeit bekommt bei Betriebsbeginn/-ende nichts, die Karte warnt
davor. Dazu eine **Bedingung** wie bei den Regeln: nur während oder nur
außerhalb der Betriebszeit der Zone.

Für *Durchsage abspielen* muss die Ansage vorher unter **Vorlagen** gespeichert
sein – nur Vorlagen stehen in der Auswahl. Mehrere Zeiten am Tag sind mehrere
Zeitpläne; eine Zeitplanzeile ist ein Termin. Neben `ANNOUNCE` gibt es `PLAY`
(Playlist starten, z. B. zum Betriebsbeginn), `STOP` (Betriebsschluss) und
`VOLUME`.

Ausgewertet wird minütlich per Cron, und zwar in der Zeitzone des Accounts
(`Account.timezone`, ohne Eintrag Europe/Berlin) – Sommerzeit wird also
mitgenommen. Verzögerte oder ausgefallene Cron-Ticks holt ein Fenster von fünf
Minuten nach, `lastRunAt` verhindert dabei die Wiederholung: pro Tag löst ein
Termin genau einmal aus. Kommt der Tick über fünf Minuten hinaus nicht, fällt der
Termin bewusst aus, statt deutlich zu spät zu kommen. Prüfen lässt sich die
Zeitrechnung mit `npx tsx scripts/audio-schedule-check.ts`.

Jede Zeitplankarte zeigt den nächsten Termin („heute 18:30") und den letzten Lauf.
Dazu warnt sie, wenn der Termin nichts bewirken wird: Zielzone ohne Abspieler,
Abspieler offline, gelöschte oder leere Playlist, oder ein `PLAY` außerhalb der
Betriebszeit einer Zone, die Musik nur dann spielt. Diese Fälle fallen sonst
erst zur Uhrzeit auf – und dann merkt sie niemand, weil ja gerade nichts
passiert.

Steht nach dem ersten Termin noch „noch nie ausgeführt", liegt es am Cron oder an
`CRON_SECRET`. Lief er, hinterlässt er einen Eintrag im Tab **Verlauf**, dort mit
dem Etikett *Zeitplan*. Befehle an Zonen ohne Abspieler holt niemand ab; sie
werden nach fünf Minuten als *hängt* markiert und zählen zum Filter „Nur
Probleme".

**Geräte-Schnittstelle** (Auth wie bei den Scanner-Pis über das Account-Token):

- `GET /api/devices/audio?id=<deviceId>` – Zonenkonfiguration und offene Jobs
- `POST /api/devices/audio` – Heartbeat mit Ist-Zustand und Job-Rückmeldungen

**Pi-Client:** `raspberry-pi/emp_audio` spricht diese Schnittstelle. Installation
und Fehlerbehebung stehen in [raspberry-pi/README-audio.md](raspberry-pi/README-audio.md).

**Monitor als Abspieler:** Statt eines Pi kann ein dauerhaft laufender Monitor
(Check-in, Scan-Monitor, Auslastung) die Zone über die Lautsprecher seines
Geräts spielen: in der Zone unter *Abspieler* „Monitor im Browser“ wählen, am
Gerät einmal „Hier abspielen“ tippen (oder den Link mit `?ton=an` öffnen).
Browser geben Ton erst nach einem Tippen frei; nach jedem Neuladen zeigt der
Monitor „Ton gesperrt“, bis jemand tippt oder scannt. Ein Mac, der den Monitor
dauerhaft zeigt, startet ihn mit `scripts/kiosk/monitor-autostart.sh` beim
Anmelden in Chrome im Vollbild mit freigegebenem Ton. Schnittstelle über das
Monitor-Token: `GET/POST /api/monitor-audio/<token>` und
`GET /api/monitor-audio/<token>/live`. Nicht am Monitor: Sync-Gruppe, AirPlay,
Bluetooth.

**Taste „Audio“ am Check-in-Monitor:** Spielt der Monitor eine Zone, steht im
Kopf die Taste *Audio* (sonst unsichtbar): Start/Stopp, Lautstärke und *Musik
stumm*. Stumm lässt die Musik lautlos weiterlaufen, Durchsagen klingen wie
immer; es gilt bis Mitternacht (`AudioZone.musicMutedUntil`), die Taste zeigt
dann „Stumm“ in Gelb. Gesteuert wird über den Server, also von jedem Gerät mit
dem Link (`GET/POST /api/monitor-audio/<token>/control`). Stumm setzt nur der
Monitor um, der Pi nicht; in *Audio › Zonen* steht „Musik stumm“ an der Karte
und unter *Mehr*.

**Zone folgt einer anderen:** In der Zone unter *Folgt Zone* eine andere wählen
(z. B. Shop folgt Insel). Die Zone spielt dann dieselbe Quelle und startet und
stoppt mit ihr; Lautstärke und Durchsagen bleiben je Zone, eigene Quelle und
Musik-Automatik ruhen. Maßgeblich ist, was die gefolgte Zone meldet: Startet
ihr Pi zum Fensterbeginn von selbst, folgt die Zone nach gut einer Minute
(Heartbeat des Pi).
Webradio klingt gleich, eine Playlist beginnt beim selben Titel, läuft aber
nicht taktgleich (dafür Sync-Gruppe). Stopp an der folgenden Zone gilt, bis sich
die gefolgte ändert oder dort jemand Start drückt. Keine Ketten: Wem andere
folgen, der folgt selbst niemandem. Abgleich in `src/lib/audio-follow.ts`.

## Soundweb London (BSS) steuern

DSP-Prozessoren der BLU-Serie lassen sich im Dashboard unter **Audio →
Soundweb** bedienen: Pegel, Stummschaltungen, Quellenwahl und Presets aus dem
Audio-Architect-Design – als Ersatz für den Windows-Rechner mit Custom Panel.
Das Design selbst entsteht weiter in Audio Architect; im Dashboard stehen nur
die Regler, die im Alltag gebraucht werden.

**So läuft es:** Die Cloud kennt die Prozessoren und Regler, der lokale Hub
(`hub/`) hält je Prozessor eine Verbindung über das London-DI-Protokoll
(TCP 1023), abonniert beim Verbinden alle eingerichteten State Variables und
meldet Werte und Verbindungszustand zurück. Befehle laufen als Hub-Task
(`SOUNDWEB_SET`) und kommen bestätigt zurück, sobald der Prozessor den neuen
Wert echot – meist unter zwei Sekunden. Ändert jemand einen Wert am Wandpanel
oder in Audio Architect, steht er wenige Sekunden später auch im Dashboard.
Ohne Hub geht nichts, das sagt die Karte deutlich.

**Einrichten:**

1. **Soundweb hinzufügen:** Name, IP-Adresse (Port 1023) und HiQnet-Node. Der
   Node steht in Audio Architect im Netzwerkfenster beim Gerät und bildet die
   ersten vier Hex-Stellen jeder Objektadresse (`0x0001…`). Ein Passwort braucht
   die DI-Schnittstelle nicht; der Prozessor muss nur aus dem Netz des Hubs
   erreichbar sein.
2. **Regler hinzufügen:** Name, optional ein Abschnitt (gruppiert die Karte),
   die Art und die Adresse.
   - **HiQnet-Adresse**: In Audio Architect das Objekt anklicken und aus den
     Eigenschaften die Adresse `0xNNNNvvoooooo` kopieren (Node, Virtual Device
     03, Objekt). Nur die sechs Objektstellen (`0x000100`) heißen: Node dieses
     Geräts. Auch `Node, VD, Objekt[, SV]` in Hex oder Dezimal wird verstanden.
   - **State Variable**: Nummer des Parameters im Objekt. Beim Gain-Objekt
     0 = Gain, 1 = Mute, 2 = Polarität; mehrkanalige Objekte zählen je Kanal
     weiter (siehe Objektbeschreibung bzw. Appendix des DI Kit).
   - **Arten**: *Pegel (dB)* für Gain-Fader mit dem London-Fader-Law
     (linear zwischen −10 und +10 dB, darunter logarithmisch; der untere
     Anschlag zeigt −∞), *Stummschaltung*, *Regler (Prozent)* für alles ohne
     dB-Anzeige (`DI_SETSVPERCENT`), *Auswahl* für ganzzahlige Werte wie den
     Eingang eines Source Selectors (eine Zeile je Wert: `1=Mikrofon`), und
     *Preset* für Parameter-Presets (die Zahl in eckigen Klammern im
     Design-Baum; Preset-Abrufe sind Broadcast, brauchen also keine Adresse).
   - Der dB-Bereich eines Pegels darf enger sein als der Fader im Design,
     etwa bis 0 dB, damit niemand versehentlich anhebt.
3. Nach jeder Änderung holt der Hub die Konfiguration sofort neu
   (`SOUNDWEB_SYNC`), sonst alle fünf Minuten.

**Zustand und Fehler:** *Verbunden* heißt, der Hub hat in den letzten drei
Minuten eine stehende DI-Verbindung gemeldet. *Getrennt* nennt den Grund
(Verbindung abgelehnt, vom Gerät geschlossen, keine Antwort). Weil ein Soundweb
von sich aus nichts sendet, abonniert der Hub alle zwei Minuten eine State
Variable erneut und wertet die Antwort als Lebenszeichen; bleibt sie aus, baut
er die Verbindung neu auf. Ein Befehl an ein getrenntes Gerät wird sofort mit
Grund abgelehnt, statt zehn Sekunden auf den Hub zu warten.

**Über die API** (Session): `GET/POST /api/audio/soundweb`,
`PUT/DELETE /api/audio/soundweb/[id]`, `POST /api/audio/soundweb/[id]/controls`,
`PUT/DELETE /api/audio/soundweb/controls/[id]`,
`POST /api/audio/soundweb/controls/[id]/set` mit `{ "value": … }` (dB, true/false,
Prozent oder Auswahlwert; Preset ohne Wert) und `GET /api/audio/soundweb/status`.
Der Hub nutzt `GET /api/hub/soundweb` (Konfiguration) und
`POST /api/hub/soundweb/state` (Zustand und Werte), beides mit Account-Token.
Die Umrechnungen (Gain-Law, Prozent, Adressen) liegen in `src/lib/soundweb.ts`,
das Byte-Protokoll in `hub/src/soundweb-protocol.ts`.

## Markisen und Rolltore (Antriebe mit zwei Fahrtrichtungen)

Geräte der Funktion **Markise** oder **Rolltor** werden nicht als Relais
geschaltet, sondern gefahren: Auf, Stopp, Zu. Dahinter steckt ein Shelly mit
zwei getrennten Relais – ein Kanal je Fahrtrichtung.

**Einrichten:** Beim Anlegen oder Bearbeiten des Geräts die Funktion *Markise*
bzw. *Rolltor* wählen und im Abschnitt **Antrieb** hinterlegen, welcher
Shelly-Kanal auf-, welcher zufährt, sowie die volle Fahrzeit in Sekunden.

**Wichtig zur Sicherheit:** Beide Relais dürfen nie gleichzeitig anziehen, sonst
arbeitet der Motor gegen sich selbst. Die Steuerung schaltet deshalb vor jeder
Fahrt zuerst die Gegenrichtung ab, wartet eine halbe Sekunde und zieht erst dann
das Zielrelais an. Lässt sich die Gegenrichtung nicht abschalten, startet die
Fahrt gar nicht erst. Deshalb müssen Auf und Zu zwingend auf unterschiedlichen
Kanälen liegen; das prüfen Formular und API.

Die Fahrzeit geht als Shelly-eigener Auto-Off-Timer mit. Das Relais fällt damit
auch dann wieder ab, wenn die Verbindung mitten in der Fahrt abreißt. Eine
zusätzliche Absicherung im Gerät selbst (Auto-Off in den Shelly-Einstellungen)
schadet trotzdem nicht.

Antriebe lassen sich auch in **Szenen und Automationen** verwenden – dort stehen
statt Ein/Aus/Toggle die Aktionen Auf, Stopp und Zu zur Auswahl.

**Über die API** (Account-Token, siehe Einstellungen → Eigene API):

- `GET /api/devices` und `GET /api/devices/[id]` liefern bei Antrieben
  zusätzlich `coverUpChannel`, `coverDownChannel` und `coverRuntimeSec`.
- `POST /api/devices/[id]/action` mit `{"action":"close"}` bzw. `"stop"` fährt
  zu oder hält an. Passt die Aktion nicht zum Gerät, antwortet die API mit 400.
- Antwortet sie mit `"sent": false`, wurde der Befehl angenommen, aber nicht
  zugestellt; das Feld `error` nennt den Grund.

## Taster (schaltet für eine feste Dauer ein)

Ein Gerät der Funktion **Taster** bleibt nicht an, bis jemand ausschaltet: Ein
Druck schaltet das Relais ein, nach der eingestellten **Einschaltdauer** fällt es
von selbst wieder ab. Gedacht für alles, was nur kurz laufen soll – Außendusche,
Wasserhahn, Torimpuls.

**Einrichten:** Beim Anlegen oder Bearbeiten die Funktion *Taster* wählen und im
Abschnitt **Taster** die Einschaltdauer in Sekunden hinterlegen (1 bis 1800,
Vorgabe 30). Ohne eigenen Wert gilt die Vorgabe – ein Taster bliebe sonst
dauerhaft an.

Den Timer übernimmt der Shelly selbst (`toggle_after` bzw. `timer`), nicht der
Server. Das Relais fällt deshalb auch dann wieder ab, wenn die Verbindung direkt
nach dem Einschalten abreißt. Aus demselben Grund gibt es einen Taster nur mit
einem Shelly, nicht mit einem Raspberry Pi.

Bedient wird er mit **Betätigen** (startet den Impuls) und **Ausschalten**
(bricht ihn vorzeitig ab), über die API mit `{"action":"open"}` bzw.
`{"action":"reset"}`.

**Abgrenzung zum Schalter:** Ein *Schalter* und eine *Beleuchtung* bleiben nach
dem Einschalten an, bis jemand ausschaltet. Nur *Taster* und Zugangsgeräte
(Tür, Drehkreuz – kurzer Türöffner-Impuls) bekommen einen Auto-Off-Timer.

## Geräte über die API steuern

Damit ein fremdes System die richtigen Knöpfe anbieten kann, liefert jedes
Gerät aus `GET /api/devices` und `GET /api/devices/[id]` seine Bedienung mit:

```json
{
  "id": 12, "name": "Markise Terrasse", "type": "SHELLY", "category": "MARKISE",
  "control": "COVER",
  "controls": [
    { "action": "open",  "label": "Ausfahren", "role": "primary" },
    { "action": "stop",  "label": "Stopp",     "role": "secondary" },
    { "action": "close", "label": "Einfahren", "role": "secondary" }
  ],
  "actions": ["open", "stop", "close"]
}
```

- **`control`** ist das Bedienmodell: `DOOR`, `TURNSTILE`, `LOCK`, `SWITCH`,
  `LIGHT`, `PULSE`, `COVER`, `VALVE`, `SENSOR` oder `AUDIO`.
- **`controls`** sind die Knöpfe in Anzeigereihenfolge – der Hauptbefehl steht
  vorn (`role: "primary"`), `role: "danger"` markiert Eingriffe wie NOT-AUF.
  Eine leere Liste heißt: Das Gerät wird nicht über Aktionen gesteuert
  (Sensor). Audio-Zonen haben Start/Stopp; Lautstärke und Quelle kommen über
  `POST /api/devices/[id]/audio`.
- **`actions`** ist die weiter gefasste Liste der Befehle, die der Endpunkt
  annimmt. Ein Schalter versteht z. B. auch `emergency`, ein Antrieb nimmt
  `reset` als Synonym für `stop`. Für eine Oberfläche ist `controls` richtig.

Ein Auszug, wie sich die Gerätetypen unterscheiden:

| Gerät | `control` | Knöpfe |
| --- | --- | --- |
| Tür (Pi) | `DOOR` | Öffnen |
| Drehkreuz | `TURNSTILE` | Öffnen, NOT-AUF |
| Nuki Smart Lock | `LOCK` | Tür öffnen, Abschließen |
| Shelly-Schalter | `SWITCH` | Einschalten, Ausschalten |
| Beleuchtung | `LIGHT` | Anschalten, Ausschalten |
| Taster | `PULSE` | Betätigen, Ausschalten |
| Markise | `COVER` | Ausfahren, Stopp, Einfahren |
| Rolltor | `COVER` | Öffnen, Stopp, Schließen |
| GARDENA-Ventil | `VALVE` | Bewässern, Stopp |
| Sensor | `SENSOR` | keine |
| Audio-Zone | `AUDIO` | Start, Stopp |

Abspieler (`AUDIO_PLAYER`) liefern zusätzlich `audio` (Zone, Titel, Lautstärke,
aktuelle Quelle). Lautstärke, Playlist, einzelner Titel oder Stream-URL gehen
über `POST /api/devices/[id]/audio` mit `{ "action": "PLAY"|"STOP"|"VOLUME", ... }`.
Die Mediathek steht unter `GET /api/audio/library` (Playlists und Musiktitel).

Die Zuordnung liegt in `src/lib/device-controls.ts` und wird von der
Mitarbeiter-PWA und der API gemeinsam genutzt – die App zeigt also genau die
Knöpfe, die auch die API meldet. `npx tsx scripts/device-controls-check.ts`
prüft, dass jeder gemeldete Knopf vom Action-Endpunkt angenommen wird.

## MCP-Schnittstelle für KI-Assistenten

Claude und andere KI-Assistenten können EMP-Access über `POST /api/mcp` (Model Context Protocol)
abfragen und je nach Token-Stufe Raumgeräte schalten. Tokens unter Einstellungen →
MCP-Schnittstelle; Details in [docs/mcp.md](docs/mcp.md).

## Zwei-Faktor-Anmeldung (Admin-Login)

Jeder Admin kann seine Anmeldung unter **Konto & Sicherheit** (Benutzerblock unten in der Seitenleiste) um
einen Einmalcode aus einer Authenticator-App absichern (TOTP nach RFC 6238,
sechs Stellen, 30 Sekunden – Google Authenticator, Microsoft Authenticator,
1Password, Aegis und alle anderen gängigen Apps).

**Einrichten:** Passwort bestätigen, QR-Code scannen (oder das Secret abtippen),
einen Code aus der App eingeben. Danach erscheinen einmalig zehn
**Wiederherstellungscodes** – die Rückfalltür, wenn das Handy weg ist. Jeder
davon funktioniert genau einmal.

**Anmeldung:** Nach E-Mail und Passwort fragt der Login nach dem Code. An dieser
Stelle wird auch ein Wiederherstellungscode akzeptiert.

**Wenn niemand mehr hineinkommt:**

- Mandanten-Benutzer: Der SUPER_ADMIN setzt den zweiten Faktor unter
  *Mandanten → Benutzer* zurück (Schild-Symbol in der Zeile).
- Der SUPER_ADMIN selbst: `npx tsx scripts/reset-2fa.ts admin@example.de`
  direkt am Server. `--list` zeigt vorher, wer 2FA aktiv hat.

**Was die Umsetzung absichert:**

- Nach fünf Fehlversuchen ist das Konto 15 Minuten gesperrt – sonst wären eine
  Million mögliche Codes schnell durchprobiert.
- Ein akzeptierter Code gilt nur ein einziges Mal, auch innerhalb seiner
  30 Sekunden.
- Das TOTP-Secret liegt mit AES-256-GCM verschlüsselt in der Datenbank; der
  Schlüssel kommt aus `AUTH_SECRET` (oder `TWO_FACTOR_KEY`, falls gesetzt). Ein
  Datenbank-Dump allein genügt also nicht, um fremde Codes zu erzeugen.
- Ändert sich `AUTH_SECRET`, sind bestehende Secrets unlesbar. Betroffene müssen
  ihre 2FA neu einrichten (Reset wie oben).

`npx tsx scripts/two-factor-check.ts` prüft die Umsetzung gegen die Testvektoren
aus RFC 6238 sowie Sperre, Einmaligkeit und Wiederherstellungscodes.

## Passkeys (Admin-Login)

Statt E-Mail und Passwort geht die Anmeldung auch per **Passkey**: Face ID,
Fingerabdruck oder Geräte-PIN, der Schlüssel liegt im Gerät bzw. im
Schlüsselbund (iCloud, Google, 1Password …). Ein Passkey ersetzt Passwort und
zweiten Faktor zugleich, weil er an die Domain gebunden ist und die
Nutzerverifikation am Gerät verlangt.

**Einrichten:** *Konto & Sicherheit → Passkeys → Passkey hinzufügen*, Passwort
bestätigen, am Gerät freigeben. Bis zu zehn Passkeys je Admin; umbenennen und
löschen in derselben Liste.

**Anmelden:** Auf der Login-Seite *Mit Passkey anmelden* – ohne E-Mail-Eingabe,
der Browser bietet die Passkeys für diese Adresse an.

**Technik:**

- `@simplewebauthn/server` prüft Registrierung und Anmeldung; gespeichert wird
  nur der öffentliche Schlüssel (Tabelle `Passkey`).
- Jede Challenge liegt in `PasskeyChallenge`, gilt fünf Minuten und genau
  einmal (auch über mehrere Vercel-Instanzen hinweg).
- Ein Passkey gilt nur für die Domain, auf der er angelegt wurde. Standard ist
  der Host der Anfrage; `WEBAUTHN_RP_ID` und `WEBAUTHN_ORIGIN` legen das bei
  Bedarf fest (z. B. damit Passkeys auf einer Subdomain mitgelten). Ist nur
  `WEBAUTHN_RP_ID` gesetzt, gilt `https://<RP_ID>` als Origin. Läuft die App
  auf einem anderen Host als `WEBAUTHN_RP_ID` (etwa RP_ID = übergeordnete
  Domain, App auf einer Subdomain), muss `WEBAUTHN_ORIGIN` mit der Adresse der
  App gesetzt sein, sonst scheitert die Passkey-Anmeldung.
- Ein gelöschter Admin verliert seine Passkeys mit; ein deaktivierter Mandant
  kann sich auch per Passkey nicht anmelden.

## Mobile und PWA

Jede Oberfläche lässt sich als App auf den Home-Bildschirm legen; erst so gibt
es auf iPhone und iPad Push-Nachrichten, Vollbild und ein Startbild.

- **Dashboard** (`/manifest.json`): Einstellungen → *App auf dem Handy* zeigt
  die passenden Schritte (Android: Installieren-Knopf, iOS: Teilen → Zum
  Home-Bildschirm). Auf Handys gibt es unten eine Tab-Leiste, offene Warnungen
  erscheinen als Zähler auf dem App-Symbol.
- **Kiosk, Scan-Monitor, Auslastung, Scanner** haben je Token ein eigenes
  Manifest (`/api/pwa-manifest/<art>/<token>`) mit dem Monitornamen; Kiosk und
  Monitore starten im Vollbild und halten den Bildschirm wach (Wake Lock).
- **Mitarbeiter-PWA** (`/m/<token>`): Manifest pro Person, Installationshinweis
  unten auf der Seite.
- **Offline**: Der Service Worker (`public/sw.js`) zeigt ohne Netz `/offline`
  statt der Browser-Fehlerseite und hält statische Dateien im Cache. Die
  Kunden-App (`/app`, `/beach`) hat ihre eigene Offline-Seite im Look der App
  (`public/offline-app.html`), mit Taste zur gespeicherten Startseite. `/api`
  wird nie gecacht. Bei Änderungen an `sw.js` die `VERSION`-Konstante anheben.
- **Startbilder und Maskable-Icons** liegen unter `public/splash` bzw.
  `public/icon-*-maskable.png` und werden mit `npm run pwa-assets` aus
  `logo.png`/`logo-dark.png` erzeugt (Geräteliste in `src/lib/pwa-splash.ts`).
