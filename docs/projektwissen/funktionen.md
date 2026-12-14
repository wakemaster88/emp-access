# Funktionen ohne eigene Doku

Kurzbeschreibungen der Funktionen, die weder im Haupt-README noch in
`hub/README.md` stehen. Die Hub-Assistent-Funktionen (Wächter,
Früherkennung, Belegung, Energie, Mäher) beschreibt `hub/README.md`.

## Native iOS-App der Kunden-App, Teil 2: die App (08.12.2026)

Die App selbst liegt in `ios/` (Xcode-Projekt `ios/RidePass.xcodeproj`, Swift
und SwiftUI, ab iOS 17, nur iPhone, Hochformat). Wie man sie öffnet und was
noch fehlt, steht in `ios/README.md`.

- Eine App für Ride Pass und Beach Pass: Die Farben wechseln mit dem Pass der
  angezeigten Person (`Theme/Theme.swift`, Werte aus `rider.css`). Überschriften
  in Barlow Condensed, die Schrift liegt der App bei (OFL). Die Abzeichen der
  Awards sind nativ gezeichnet (`Components/BadgeView.swift`, Vorlage
  `award-badge.tsx`).
- Fünf Reiter wie in der Web-App: Start, Awards, Challenges, Gutscheine, Profil;
  dazu Öffnungszeiten, Rückblick, Abos (anny-Shop in einer Safari-Ansicht).
  Start, Awards und Gutscheine teilen sich eine Antwort (`native/home`), die
  die App für den schnellen Start auch auf dem Gerät ablegt und beim Abmelden
  löscht.
- Familie: Wechsel zwischen sich, Kindern und Partner oben auf Start und im
  Profil. Was man bei anderen darf, entscheidet weiter der Server.
- Neu in der Schnittstelle: Im Profil tragen die Mitglieder der Familie ihre
  Unterzeile (`detail`), ob man sie entfernen darf (`removable`), dazu
  `canLeave` und `leaveNote` (dieselben Regeln wie `rider-family.tsx`).
- Build: Workflow `.github/workflows/ios.yml` (macOS-Runner, nur bei Änderungen
  unter `ios/`): liest die Vertragsdateien mit den Swift-Modellen ein und baut
  die App für den Simulator, ohne Signatur. In der Cloud-Sitzung gibt es kein
  Xcode, dieser Lauf ist die Prüfung.
- Braucht das Apple-Entwicklerkonto (Team-ID, endgültige Bundle-ID; jetzt
  Platzhalter `com.tuttenbrocksee.ridepass`): Mail-Link direkt in die App und
  Passkey-Anmeldung („Associated Domains“, Env `IOS_APP_IDS`, Schalter
  `AppConfig.associatedDomainsEnabled`), Push über APNs, TestFlight. Bis dahin
  meldet man sich an, indem man den Link aus der Mail in die App einfügt.
- Noch nicht nativ: Passkey im Profil einrichten, Beitritt über einen
  Familien-Einladungslink, Push. Dafür bleibt die Web-App.
- Aus dem UI/UX-Check (08.12.2026, Einzelheiten in `ios/README.md`):
  Schrift über `.appFont(…)`, wächst mit der Textgröße von iOS bis
  `AppFont.largestTextSize`, nichts unter 12 Punkt; Tippflächen mindestens
  44 Punkt; die Reihe im Award beginnt beim gezeigten Award; Challenges mit
  eigenem Platz, Abstand nach vorn (`gapText`) und eigener Zeile weiter hinten
  (`apart`); Gutscheine mit Ablauf-Hinweis (`expiresSoon`, `validityLine`,
  `vouchersSoonText`); „Heute geschlossen …“ unter dem Kalender (`todayText`);
  Code-Seiten stellen den Bildschirm hell (`keepAwake(bright:)`); Haptik beim
  Freischalten, Abstimmen, Schalten und Einlösen (`Haptics`); am Ende des
  Profils „Rechtliches und Hilfe“ und „App-Konto löschen“
  (`ProfileAccount.swift`, Daten aus `native/profile`). Die Bilder der Seiten
  entstehen im Pull Request auch mit großer Schrift.

## Native iOS-App der Kunden-App, Teil 1: Schnittstelle (08.12.2026)

Aaron: „bau die kundenapp 100% nativ in swift für ios nach“. Die App liegt
im Ordner `ios/` dieses Repos (Aarons Wahl), gebaut wird sie über GitHub
Actions auf einem macOS-Runner. Die Web-App (`/app`, `/beach`) bleibt, wie sie
ist.

- Die Web-App rendert ihre Seiten auf dem Server, eine Daten-Schnittstelle gab
  es nur für Änderungen. Die native App liest dieselben Daten als JSON:
  `GET /api/rider/<token>/native/home` (Start, Awards, Gutscheine, Skills),
  `…/challenges`, `…/profile`, `…/recap?jahr=`, `…/times?monat=&bereich=`.
  Alle verlangen die Sitzung wie die Seiten (`riderApiView` in
  `src/lib/rider-auth.ts`: selbst, Kind der Familie oder Partner); ohne Sitzung
  401 mit `access` (einrichten, anmelden, gehört schon zu einem Konto).
- Die Texte rechnet der Server aus (`src/lib/rider-native.ts`, reine Funktionen
  ohne Datenbank): Reststand, Fristen, Öffnungssatz, Gutschein-Zustand. Die App
  stellt nur dar, beide Apps zeigen so dieselben Sätze. **Felder nur ergänzen,
  nie umbenennen oder entfernen**: ältere App-Versionen auf den Handys lesen
  dieselbe Antwort. `version` (`NATIVE_API_VERSION`) steht in jeder Antwort.
- Vertrag mit den Swift-Modellen: `src/lib/rider-native.test.ts` vergleicht die
  Antworten mit `ios/Tests/fixtures/*.json`; der iOS-Build liest dieselben
  Dateien mit den Swift-Modellen ein. Nach einer gewollten Änderung
  `UPDATE_NATIVE_FIXTURES=1 npm test` und die Swift-Modelle anpassen.
- Anmeldung wie im Browser, mit demselben Sitzungs-Cookie (`rider_session`): Die
  App liest es aus der Antwort, legt es im Schlüsselbund ab und schickt es bei
  jeder Anfrage mit. Neu sind nur JSON-Zwillinge: `GET
  /api/rider/<token>/native/access` (hinein, anmelden oder einrichten, mit
  denselben Texten wie die Seiten) und `POST /api/rider/native/mail` (Link aus
  der Anmelde-Mail einlösen: Auswahl „Wer bist du?“/Abos oder fertig, mit
  Sitzung). `POST /api/rider/onboarding` und die Passkey-Anmeldung liefern
  zusätzlich `token`. Ändern, abstimmen, hochladen: die bestehenden Endpunkte
  unter `/api/rider/<token>/…`.
- `/.well-known/apple-app-site-association` (`src/lib/ios-app-links.ts`)
  verknüpft die Domain mit der App: Der Link aus der Anmelde-Mail öffnet die
  App, Passkeys der Domain gelten in der App. Die Datei gibt es erst, wenn in
  Vercel `IOS_APP_IDS` steht (`<Team-ID>.<Bundle-ID>`, kein Geheimnis). Dafür
  braucht es Aarons Apple-Entwicklerkonto.
- Noch nicht: Push über APNs (braucht einen Apple-Schlüssel und einen zweiten
  Versandweg neben Web-Push).

## Übernachtung mit Mietverträgen (02.12.2026)

Aaron: „Modul Übernachtung, wo man Zimmer anlegen kann und dann
Einzelübernachtung und Dauerübernachtung anlegen kann mit passenden
Mietverträgen.“

- Menü *Angebot › Übernachtung* (`/uebernachtung`) mit drei Reitern:
  *Belegung* (Kennzahlen, Belegungsplan 14 Tage, Liste), *Zimmer*,
  *Einstellungen* (nur Verwaltung).
- Tabellen `LodgingRoom`, `LodgingStay`, `LodgingSettings` (Migration
  `20261202100000_lodging`, nur neue Tabellen). Regeln ohne Datenbank in
  `src/lib/lodging-rules.ts`, Server-Hilfen in `src/lib/lodging-server.ts`,
  Endpunkte unter `/api/uebernachtung/…`.
- Einzelübernachtung (`kind` „SHORT“): Anreise bis Abreise, der Abreisetag ist
  für den nächsten Gast frei. Preis je Nacht plus Endreinigung. Dauerübernachtung
  („LONG“): Mietbeginn, Mietende leer = unbefristet, das Mietende ist belegt.
  Miete plus Nebenkostenpauschale je Monat. Die Preise des Zimmers sind nur
  Vorschläge; jede Übernachtung speichert ihre Beträge.
- Belegung: ein Zimmer geht immer nur an eine Übernachtung zugleich; mit
  *Betten einzeln vergeben* (`shared`, Mehrbettzimmer) zählen die Personen
  gegen die Schlafplätze. Überschneidung lehnt der Server mit Namen und
  Zeitraum ab. Stornierte Übernachtungen belegen nichts. Absagen über
  *Storniert*, endgültig löschen nur Verwaltung. Ein Zimmer mit
  Übernachtungen lässt sich nicht löschen, nur auf inaktiv stellen.
- Mietvertrag als PDF (jsPDF, `src/lib/lodging-contract.ts`), immer frisch aus
  den gespeicherten Daten: `/api/uebernachtung/stays/<id>/contract`
  (`?download=1` lädt herunter). Nummer `E-<Jahr>-<id>` bzw. `D-<Jahr>-<id>`.
  Einzel heißt „Mietvertrag Einzelübernachtung (Beherbergungsvertrag)“, Dauer
  „Mietvertrag Dauerübernachtung (möbliertes Zimmer)“.
- Vertragstexte: Standardtexte in `src/lib/lodging-contract-text.ts`, eigene
  Texte je Art in den Einstellungen mit Platzhaltern wie `{Gast}`,
  `{Gesamtmiete}`; unbekannte Platzhalter bleiben sichtbar stehen. Ein Text
  gleich dem Standard wird nicht gespeichert (bleibt `null`), damit
  Verbesserungen am Standard ankommen. *Muster ansehen* zeigt den gespeicherten
  Stand mit Beispieldaten. Die Standardtexte sind Vorlagen und noch nicht
  rechtlich geprüft.
- Bankverbindung steht nur in der Datenbank (Einstellungen), nie im Repo.
- Unterschreiben per Link (02.12.2026, Aaron: „Mietvertrag per Link digital
  unterschreiben lassen und als PDF ablegen“): In der Übernachtung *Link
  erzeugen*; der Vertragsinhalt (Gast, Zimmer, Vermieter, Text, Hausordnung,
  Unterschrift des Vermieters) wird dabei in `LodgingSignature.snapshot`
  eingefroren, SHA-256 in `contentHash` (Migration
  `20261202120000_lodging_signatures`). Link `/mietvertrag/<token>` gilt 14
  Tage, teilen per Kopieren, Teilen, QR-Code oder *Per E-Mail* (Gmail aus
  den E-Mail-Einstellungen, nur auf Tastendruck). Ein neuer Link ersetzt den
  offenen (`revokedAt`), Stornieren zieht offene Links zurück.
- Gast liest den Vertrag auf der Seite, bestätigt den Satz, unterschreibt mit
  dem Finger. Der Server baut das PDF mit beiden Unterschriften und einer
  letzten Seite *Unterschriftsprotokoll* (bereitgestellt von/am, geöffnet,
  unterschrieben, Name, bestätigter Satz, IP, Gerät, Prüfsumme) und legt es
  privat im Blob-Speicher ab (Präfix `lodging-contracts`), ohne privaten
  Speicher als Bytes in `LodgingSignature.pdf`. Der Gast lädt es über seinen
  Link bis 30 Tage nach der Unterschrift; das Team unter
  `/api/uebernachtung/signatures/<id>/pdf`. Push „Mietvertrag unterschrieben“.
- Ändert sich Übernachtung, Zimmer oder Text danach, zeigt die Übernachtung
  „Seit dem Link/der Unterschrift geändert“ (Prüfsumme der aktuellen Daten ≠
  `contentHash`). Eine Übernachtung mit unterschriebenem Vertrag lässt sich
  nicht löschen, nur stornieren.
- Unterschrift des Vermieters einmal unter *Einstellungen* zeichnen
  (`LodgingSettings.landlordSignature`); ohne sie steht im PDF nur, wer den
  Vertrag bereitgestellt hat.
- Recht: Das ist eine einfache elektronische Signatur. Sie ersetzt keine
  gesetzliche Schriftform; ein Dauervertrag mit fester Laufzeit über ein Jahr
  gilt ohne Schriftform als unbefristet (§ 550 BGB). Gehört zur rechtlichen
  Prüfung in `offene-punkte.md`.

## Audio am Check-in-Monitor steuern, Musik stumm (28.11.2026)

Aaron: „Audio noch steuern hier mit Mute-Option für Musik, Durchsagen sollen
weiter gehen.“

- Kopftaste *Audio* im Check-in-Monitor (`src/components/checkin/audio-overlay.tsx`),
  nur wenn der Monitor Abspieler einer Zone ist. Blatt mit Zustand,
  Start/Stopp, *Musik stumm* und Lautstärke. Start/Stopp/Lautstärke gehen als
  Befehl wie im Dashboard (`AudioJob.triggerKind` „MONITOR“, im Verlauf „Am
  Monitor“); Start an einer folgenden Zone heißt wieder folgen.
- Stumm: `AudioZone.musicMutedUntil` (bis Mitternacht Kontozeit,
  `musicMuteUntil`), im Abruf als `zone.musicMuted`. Der Monitor setzt
  `muted` am Musik-Element; Gong, Durchsage, Musik unter der Geburtstagsansage
  und Live-Durchsage laufen über eigene Wege und bleiben hörbar. Musik läuft
  weiter (Titel, Folgen, gemeldeter Zustand bleiben). Der Pi kennt das Feld
  nicht, Stumm gibt es deshalb nur für Zonen mit Monitor.
- Steuerung über den Server (`/api/monitor-audio/<token>/control`): auch ein
  Gerät, das nicht spielt (iPad mit „Nicht hier“), kann stumm schalten; das
  spielende Gerät übernimmt es beim nächsten Abruf (≤ 8 s). Am spielenden Gerät
  wirken Stumm und Lautstärke sofort (`monitor-audio-registry.ts`), Start/Stopp
  holt es gleich ab.
- In *Audio › Zonen*: Badge „Musik stumm“ und unter *Mehr* „Musik stumm
  schalten“/„Musik wieder an“ (nur Monitor-Zonen).

## Audio-Zone folgt einer anderen (28.11.2026)

Aaron: „Hier auch Folge möglich, z. B. Shop folgt der Wiedergabe von Insel.“

- Zone › *Folgt Zone* (`AudioZone.followZoneId`, ab Werk leer). Die Zone spielt
  dieselbe Quelle wie die gefolgte und startet und stoppt mit ihr. Lautstärke,
  Durchsagen und Live-Durchsagen bleiben je Zone; eigene Quelle und Sync-Gruppe
  ruhen (der Dialog blendet sie aus).
- Abgleich beim Abruf des Abspielers (`syncFollower` in
  `src/lib/audio-follow.ts`, aufgerufen in `playerStateBody`, für Pi und
  Monitor): Stand der gefolgten Zone = gemeldetes `isPlaying` (online, keine
  AirPlay-/Bluetooth-Übernahme) plus `sourceKind`/Sender/Playlist. Weicht er von
  `followState` ab, bekommt die Zone einen PLAY- oder STOP-Befehl
  (Verlauf: „Folgt Zone“). Kein neuer Code am Pi nötig.
- Nur in der eigenen Musikzeit (28.11.2026, Aaron: „Soll der Shop die
  Insel-Musik nur zu den Shop-Zeiten spielen?“ → „ja“): Hat die folgende Zone
  eine Musik-Automatik (Musikzeiten oder Betriebszeit ihres Raums), folgt sie
  nur in diesem Fenster (`followTarget`), außerhalb gilt „Stopp“. Der Abspieler
  bekommt ihr eigenes Fenster (`music`), stoppt also am Fensterende auch ohne
  Verbindung. Start von Hand außerhalb setzt wie sonst `musicOverrideUntil`
  (`resumeFollowing` mit Vorrang), der Folge-Befehl trägt dann `manual: true`.
  Ohne Automatik (MANUAL) wie bisher immer. Beispiel: Shop folgt der Insel
  (Wasserski-Zeiten mit Bahnmieten), spielt aber nur zu Shop-Zeiten.
- Playlist: Die folgende Zone beginnt beim Titel, den die gefolgte meldet, und
  läuft dann eigenständig (nicht taktgleich). Webradio: derselbe Sender.
- Direkter Start/Stopp an der folgenden Zone (Dashboard, Raum, Zeitplan, Regel,
  Abstimmung) setzt `followState` auf `HOLD:<Stand>`: gilt, bis sich die
  gefolgte Zone ändert. „Start“ ohne eigene Quelle heißt wieder folgen; spielt
  die gefolgte nichts, kommt „Folgt „Insel“ – dort läuft gerade keine Musik“.
- Keine Ketten: Wem andere folgen, der folgt selbst nicht (`resolveFollowZone`).

## Monitor als Abspieler einer Audio-Zone (28.11.2026)

Aaron: „Kann der Monitor-Screen auch eine Audio-Ausgabe sein? Z. B. Shop, wo
der Monitor-Screen immer läuft.“ und „Der Monitor soll beim Start des iMacs
beim Benutzer Tuttenbrocksee automatisch im Vollbild öffnen.“

- Zone › *Abspieler*: entweder ein Audio-Pi oder ein Monitor (Typ Check-in,
  Scan-Monitor oder Auslastung, `AudioZone.monitorId`, je Monitor höchstens
  eine Zone). Ab Werk hat keine Zone einen Monitor, es ändert sich also nichts,
  bis jemand ihn wählt.
- Die Monitor-Seite fragt einmal je Gerät „Hier abspielen?“ (gemerkt im
  Browser, `?ton=an` / `?ton=aus` im Link überspringt die Frage). Danach holt
  sie alle 8 s die Befehle (`GET /api/monitor-audio/<token>?spielen=1`) und
  meldet alle 60 s den Zustand, wie der Pi. Musik, Playlist, Webradio,
  Durchsage mit Gong, Wiederholung und Musik darunter, Ducking, Live-Durchsage,
  Lautstärke, Musik-Automatik und manueller Vorrang verhalten sich wie am Pi
  (gemeinsamer Code in `src/lib/audio-player-state.ts`).
- Browser geben Ton erst nach einem Tippen frei. Nach dem Neuladen zeigt der
  Monitor unten links „Ton gesperrt“; jedes Tippen oder ein Scan gibt ihn frei.
  Befehle, die währenddessen kommen, schlagen mit „Ton am Monitor gesperrt“
  fehl, statt still verloren zu gehen. Was der Monitor länger als 2 Minuten
  nicht abholt (Seite zu), gilt als verworfen.
- Online heißt beim Monitor: Zustand in den letzten 5 Minuten gemeldet
  (`zonePlayerOnline`). Sync-Gruppe, AirPlay und Bluetooth gibt es am Monitor
  nicht.
- Shop-iMac: `scripts/kiosk/monitor-autostart.sh` einmal als der angemeldete
  Benutzer ausführen. Es legt den LaunchAgent `de.emp-access.monitor` an, der
  beim Anmelden Chrome im Kiosk-Modus mit
  `--autoplay-policy=no-user-gesture-required` und eigenem Profil öffnet; der
  Mac schläft nicht ein, solange der Monitor läuft (Bildschirm darf aus).
  Der Link liegt nur auf dem Mac. Nötig: Google Chrome und automatische
  Anmeldung (nicht mit FileVault). Beenden mit Cmd+Q, Ausbau mit
  `--entfernen`.

## Shop-Scan im Shop-Monitor (28.11.2026)

Aaron: „Im Shop-Monitor brauch ich oben einen Button ‚Shop‘, da kann ich
automatisch die QR-Codes scannen und darunter tauchen die Produkte auf, wie
ein Angebot.“

- Taste **Shop** im Kopf des Shop-Monitors (`/checkin/<token>`) öffnet ein
  Blatt mit Scanfeld, Kamera-Schalter und der Liste. Der Handscanner liest
  auch ohne Fokus im Feld. Die Kamera (`shop-camera.tsx`) startet nur auf
  Tipp, liest jedes Bild in voller Auflösung (bis 1920 × 1080) über die
  BarcodeDetector-Schnittstelle des Browsers, sonst über den ZXing-Nachbau aus
  `barcode-detector` (WebAssembly vom eigenen Server unter `/scanner`, kopiert
  von `scripts/scanner-wasm.mjs` vor `dev` und `build`). html5-qrcode las nur
  einen auf Bildschirmgröße verkleinerten Ausschnitt; der kleine Etikett-QR
  wurde darin nicht erkannt (Aaron, 28.11.2026). Ein Etikett, das vor der
  Kamera liegen bleibt, zählt einmal; erst nach 1,5 Sekunden aus dem Bild
  wieder (`cameraCodeGate`). Nach einer Minute ohne Code und wenn die Seite in
  den Hintergrund geht, schaltet sie sich aus. Laptop- und Frontkamera zeigen
  das Bild gespiegelt.
- Wird ein Preisetikett im normalen Monitor gescannt (QR mit
  `HTTPS://4WAKE.EU/A/<Artikelnummer>`), öffnet sich der Shop gleich mit
  diesem Artikel statt der Ticket-Suche. Ein Handscanner, der US-Tastatur
  sendet, während der Rechner auf Deutsch steht (`Ö` statt `:`, `-` statt
  `/`), wird erkannt und zurückübersetzt (`src/lib/shop-scan.ts`).
- Je Artikel eine Zeile mit Bild, Name, Ausprägung, Artikelnummer, Menge
  (−/+), Zeilensumme, Einzelpreis und UVP, unten die Summe inkl. MwSt.
  Derselbe Artikel noch einmal zählt hoch; passen mehrere (doppelte EAN),
  wählt das Personal. Das Angebot bleibt im Browser des Geräts
  (`localStorage`, je Monitor) bis „Leeren“. Keine Zahlung; ein echtes
  Angebot entsteht erst über die Taste **Angebot**.
- Taste **Rabatt** (28.11.2026) unter der Liste: Rabatt aufs ganze Angebot in
  Prozent (Schnellwahl 5/10/15/20 %), als Betrag oder als Endpreis. Unten
  stehen dann Zwischensumme, Rabatt mit Prozent und Euro und die neue Summe.
  Gerechnet in Cent, kaufmännisch gerundet, nie mehr als die Summe und nie
  ein Aufschlag (`applyOfferDiscount`). Der Rabatt bleibt mit dem Angebot
  gespeichert und geht mit „Leeren“.
- Taste **EK** (28.11.2026, Aaron: „toggle für ek und marge, dass man sieht
  wieviel spielraum man noch hat“) im Kopf: Einkaufspreis netto und Marge in
  Prozent je Position zum Etikettenpreis, unten EK netto, Marge nach Rabatt
  (Euro und Prozent vom Netto) und **Spielraum bis EK** mit der Untergrenze
  („Endpreis ab …“). Gerechnet wie der Deckungsbeitrag im EMP-Shop (ADR 0034):
  Netto je Steuersatz der Variante, der Rabatt anteilig auf alle Positionen,
  Positionen ohne EK zählen nicht mit und werden genannt, dann gibt es keinen
  Spielraum (`offerMargin`, `lineCostView` in `src/lib/shop-scan.ts`).
  - Jedes Einschalten fragt die **PIN** (Ziffernfeld, Tastatur geht auch). Die
    PIN (4 bis 8 Ziffern, seit Aarons Wunsch vom 28.11.2026 auch 4; keine
    Reihen wie 1234 oder 1111) legt ein Admin unter
    Einstellungen › Integrationen › EMP-Shop fest; gespeichert nur als
    bcrypt-Hash in `ShopCostPin`. Nach 5 falschen PINs ist die Anzeige für den
    Mandanten 15 Minuten gesperrt, gezählt in der Datenbank
    (`src/lib/shop-cost-pin.ts`).
  - Der Kiosk fragt `POST /api/checkin/public/[token]/shop-costs` zuerst mit
    der PIN, danach mit der Freischaltung aus der Antwort (verschlüsselt, an
    Mandant, Monitor und PIN gebunden, 30 Minuten). EK und Freischaltung stehen
    nur im Speicher der Ansicht, nie im `localStorage`; sie gehen mit „EK“,
    nach 3 Minuten ohne Bedienung, im Hintergrund und beim Schließen.
  - EMP-Shop liefert den Einstand nur mit der eigenen Berechtigung
    „Einkaufspreise lesen (Ø-EK)“ (`GET /api/v1/products/costs`, EMP-Shop
    PR #68): Ø-EK, sonst Einkaufspreis des Lieferanten. Fehlt die
    Berechtigung, sagt der Monitor das.
- Taste **Angebot** (28.11.2026, Aaron: „die Angebot erstellen Funktion. Es
  wird im System erstellt, und PDF wird gedruckt“) unter der Liste: Name und
  E-Mail freiwillig, dann „Erstellen und drucken“
  (`src/components/checkin/shop-quote-panel.tsx`).
  - Der Kiosk schickt `POST /api/checkin/public/[token]/shop-quote` mit
    Varianten, Mengen, Rabatt wie am Monitor, Name, E-Mail und der Summe vom
    Bildschirm (`src/lib/shop-quote.ts`). Der Server ruft im EMP-Shop
    `POST /api/v1/quotes` (Berechtigung „Angebote anlegen und drucken“,
    EMP-Shop PR #69) mit Idempotency-Key aus Monitor und Versuch: eine
    Wiederholung nach Netzfehler legt kein zweites Angebot an.
  - Preise rechnet der EMP-Shop (Etikettenpreis, brutto), der Rabatt wird dort
    auf die Positionen verteilt. Weicht seine Summe ab, entsteht nichts; der
    Monitor nennt die Summe des Shops und bietet „Mit … € erstellen“ an.
  - Kunde (Aaron: „Laufkunde, Name optional“): Gehört die E-Mail im Shop genau
    einem Kunden, läuft das Angebot auf ihn, sonst auf den Laufkunden mit dem
    Namen im Adressfeld. Angelegt wird nie ein Kunde. Angebote werden sofort
    „gesendet“ (Nummer AN-…, 30 Tage gültig), aber nicht per E-Mail
    verschickt.
  - Mit Rabatt fragt der Monitor dieselbe PIN wie für EK und Marge (außer EK
    ist gerade an); ohne festgelegte PIN gibt es kein Angebot mit Rabatt. Die
    Freischaltung aus dieser PIN gilt nur, solange die Ansicht offen ist.
  - Druck: Hat der EMP-Shop einen aktiven PrintNode-Dokumentdrucker
    (Einstellungen › Packplätze & Drucker, Art „Dokument“), druckt er dort.
    Sonst holt der Monitor das PDF über
    `POST /api/checkin/public/[token]/shop-quote/pdf` mit einem
    verschlüsselten Beleg (30 Minuten, an Mandant und Monitor gebunden, nie in
    der Adresse) und öffnet den Druckdialog über einen unsichtbaren Rahmen
    (`frame-src blob:` in `next.config.ts`); „PDF öffnen“ als Rückfall.
  - B-Ware, Muster und Artikel ohne Preis gehen hier nicht, die bleiben im
    Backoffice.
- Artikel und Preise kommen aus dem EMP-Shop über dessen Public API
  (`GET /api/v1/products/lookup`, Berechtigung `products.read`): Preis und
  UVP wie auf dem Etikett. Der Kiosk fragt `POST
  /api/checkin/public/[token]/shop-scan`, der API-Schlüssel bleibt auf dem
  Server (`src/lib/emp-shop-client.ts`).
- Einrichtung: Einstellungen › Integrationen › **EMP-Shop**: API-Schlüssel aus
  EMP-Shop › Einstellungen › API („Artikel und Preise lesen“, für EK und
  Marge dazu „Einkaufspreise lesen (Ø-EK)“, für die Taste Angebot „Angebote
  anlegen und drucken“; vorhandene Schlüssel lassen sich
  dort nicht ändern, also neu anlegen), Adresse leer lassen für
  `https://emp-shop-backoffice.vercel.app`. Dort lässt sich mit einem Etikett
  oder einer Artikelnummer prüfen, ob die Verbindung steht, und die PIN für EK
  und Marge festlegen.

## Newsletter mit Amazon SES, Teil 1 (27.11.2026)

Aaron hat am 27.11.2026 Amazon SES als Versand gewählt (statt Gmail-SMTP).
Der Newsletter lebt in emp-access, die Website schickt Anmeldungen hierher.
Ab Werk ist der Versand aus (`NewsletterConfig.enabled`).

- **Daten**: `NewsletterConfig` (je Mandant, Absender, SES-Konfigurationssatz,
  SNS-Thema, Link-Basis, Einwilligungstext, Schlüssel der Links),
  `NewsletterSubscriber` (Status `PENDING`/`ACTIVE`/`UNSUBSCRIBED`/`BOUNCED`/
  `COMPLAINED`, Nachweis der Einwilligung: Wortlaut, Zeit, IP, Browser der
  Anmeldung, Zeit und IP der Bestätigung), `NewsletterCampaign` (Bausteine
  als JSON) und `NewsletterSend` (Warteschlange und Protokoll je Empfänger).
- **SES ohne SDK**: `src/lib/newsletter/sigv4.ts` signiert die Aufrufe
  (Test mit dem Beispiel aus der AWS-Doku), `ses.ts` kennt Senden (Raw-MIME),
  Konto-Zustand und Domain-Zustand. Zugangsdaten nur in Vercel:
  `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY`, `SES_REGION` (Standard
  `eu-central-1`). Nicht `AWS_…`, diese Namen reserviert Vercel. Der
  IAM-Benutzer braucht `ses:SendRawEmail`, `ses:SendEmail`, `ses:GetAccount`,
  `ses:GetEmailIdentity`.
- **Anmelden**: `POST /api/newsletter/subscribe` mit einem Integrations-Token
  (Scope „Newsletter-Anmeldungen“), Server zu Server von der Website, mit IP
  und Browser der Person. Antwort immer gleich. Bestätigungsmail höchstens
  einmal je Stunde und fünfmal je Woche. Ohne fertiges SES bleibt die
  Anmeldung offen, der Cron schickt die Mail innerhalb von 7 Tagen nach.
- **Bestätigen und Abmelden**: `/nl/bestaetigen` und `/nl/abmelden`, schlichtes
  HTML ohne Skripte, damit die Website sie unter
  `tuttenbrocksee.com/newsletter/…` weiterleiten kann (Link-Basis in den
  Einstellungen). Erst die Taste (POST) bestätigt oder meldet ab, damit
  Link-Scanner nichts auslösen. Jede Aussendung hat `List-Unsubscribe` und
  `List-Unsubscribe-Post` (Ein-Klick nach RFC 8058). Links:
  `src/lib/newsletter/tokens.ts`, HMAC mit dem Schlüssel des Mandanten;
  Bestätigung gilt 30 Tage, Abmelden für immer.
- **Versand**: `POST /api/newsletter/campaigns/[id]/send` stellt alle
  Angemeldeten in die Warteschlange; `/api/cron/newsletter` (jede Minute)
  schickt höchstens 10 Mails je Sekunde (oder weniger, wenn SES weniger
  erlaubt). Übernahme mit `FOR UPDATE SKIP LOCKED`, Drosselung und Netzfehler
  werden bis zu fünfmal wiederholt, Konto- oder Domain-Fehler halten die
  Aussendung an (`lastError`, neuer Versuch nach 10 Minuten). In der
  SES-Sandbox startet keine Aussendung, Testmails gehen.
- **Rückmeldungen**: `POST /api/newsletter/ses-events` nimmt SNS-Meldungen
  an, prüft die Signatur und nur das eingetragene Thema (ARN). Dauerhafte
  Rückläufer setzen `BOUNCED`, Beschwerden `COMPLAINED`; beide bekommen
  nichts mehr.
- Die Website in `tuttenbrocksee` folgt. Die 358 Adressen der alten
  Website-Liste sind nie bestätigt worden und werden nicht übernommen, bis
  Aaron entscheidet.

## Newsletter, Teil 2: Verwaltung (27.11.2026)

Gäste › Newsletter (`/newsletter`, nur Admins) mit drei Reitern:

- **Aussendungen**: Liste mit Empfängern, Zugestellt und Status. „Aussendung
  anlegen“ fragt den Betreff und öffnet den Editor `/newsletter/<id>`.
- **Editor** (nur Entwürfe): Bausteine Überschrift (mit optionaler Dachzeile),
  Text, Bild (https-Adresse), Taste, Angebote (1–3 Kacheln mit Bild, Titel,
  Zeile und Link nebeneinander, auf dem Handy untereinander), Schritte (2–4,
  nummeriert), Hinweis-Box (Fläche in der Hauptfarbe mit gelber Taste) und
  Trennlinie, verschieben und entfernen, Vorschau rechts mit
  denselben Funktionen wie die echte Mail (`renderNewsletterHtml`, Rahmen mit
  `sandbox`). Testmail speichert vorher und geht auch bei ausgeschaltetem
  Versand. „An N senden“ speichert, startet und braucht alles bereit.
  Gestartete Aussendungen zeigen Zahlen (`campaignStats` in
  `src/lib/newsletter/stats.ts`), laden alle 10 s neu, lassen sich anhalten
  und als neuer Entwurf kopieren.
- **Abonnenten**: Kennzahlen als Filter, Suche, Tabelle (die neuesten 200),
  Fenster je Adresse mit Nachweis (Quelle, Zeit, IP, Einwilligungstext),
  Bestätigung erneut senden, Abmelden, Löschen. „Adresse eintragen“ schickt
  die Bestätigungsmail (Double-Opt-in gilt auch hier). CSV mit Einwilligungen.
- **Einstellungen**: Schalter „Versand eingeschaltet“ (wirkt sofort, geht
  erst mit Zugangsdaten und gespeicherter Absender-Adresse), Absender,
  Antwortadresse, Konfigurationssatz, SNS-Thema, Adresse der Links,
  Einwilligungstext. Daneben der Stand bei AWS (`loadSesStatus`): Zugangsdaten,
  Sandkasten oder freigegeben mit Kontingent, Domain, DKIM mit den
  CNAME-Einträgen, MAIL FROM und der Endpunkt für SNS.
- SES-Fehler erscheinen als deutscher Satz mit nächstem Schritt
  (`sesErrorText` in `src/lib/newsletter/ses.ts`), auch an der Aussendung.

### Altbestand von der Website (27.11.2026)

Die alte Liste der Website (Neon `tuttenbrocksee`, Tabelle
`newsletter_subscribers`, 358 Adressen, alle ohne Bestätigung) ist geprüft:
134 Einträge von Dezember 2025 bis August 2026 sehen echt aus, die 224 ab
September 2026 sind Bot-Einträge (US-Firmen, US-Behörden, SMS-Adressen von
US-Mobilfunkern) und dürfen nie angeschrieben werden. Auf Aarons Entscheidung
sind 133 der 134 direkt als angemeldet übernommen (`source = "import"`,
Anzeige „Alte Website-Liste“, `consentAt` = Datum der Eintragung,
Einwilligungstext nennt die Übernahme ohne Bestätigung). Weggelassen ist eine
Adresse mit Tippfehler-Domain (googlemai.com).

### AWS-Region (27.11.2026)

Das AWS-Konto erlaubt per Organisationsrichtlinie nur Stockholm: SES, SNS und
IAM liegen in `eu-north-1`, Vercel hat `SES_REGION=eu-north-1`. Frankfurt
(`eu-central-1`, Standard im Code) ist gesperrt.

## Newsletter, Teil 3: Gruppen (27.11.2026)

- **Daten**: `NewsletterGroup` (Name je Mandant eindeutig, `key` für feste
  Gruppen) und `NewsletterGroupMember` (mit `accountId`, eine Adresse kann in
  mehreren Gruppen sein). `NewsletterCampaign.groupIds`: leer heißt an alle
  angemeldeten, sonst an die angemeldeten Mitglieder dieser Gruppen (jede
  Adresse einmal, `recipientsWhere` in `src/lib/newsletter/groups.ts`).
- **Feste Gruppen**: „Website“ (`key = "website"`): jede Anmeldung über
  `/api/newsletter/subscribe` mit Quelle `website` kommt hinein; die Migration
  hat die bisherigen Website-Anmeldungen und die alte Website-Liste
  zugeordnet. „Abos aus anny“ (`key = "anny-abos"`): Inhaber laufender
  anny-Abos (Ticket mit `source = ANNY`, `subscriptionId`, Status
  VALID/REDEEMED/PAUSED, ohne oder mit künftigem Enddatum, mit E-Mail).
- **Abos aus anny** (Schalter `annyAutoSubscribe`, ab Werk aus, in der Karte
  „Gruppen“): Aarons Entscheidung 27.11.2026, Abo-Kunden als Bestandskunden
  (§ 7 Abs. 3 UWG) ohne Double-Opt-in aufzunehmen. `syncAnnyAboGroup` legt
  neue Adressen als angemeldet an (`source = "anny"`, Nachweis
  `ANNY_CONSENT_TEXT`), ordnet vorhandene nur zu (Status bleibt, wer
  abgemeldet ist, bleibt abgemeldet) und nimmt Personen ohne laufendes Abo
  aus der Gruppe (sie bleiben Abonnent). Läuft beim Einschalten, stündlich im
  Cron und vor jedem Versand. Jede Mail an sie trägt unten den Hinweis auf
  das Widerspruchsrecht (`reasonLine(…, "anny")`). Inhaltlich nur Werbung für
  eigene ähnliche Angebote.
- **Fußzeile je Herkunft**: `reasonLine(accountName, source)` – Website und
  Verwaltung „bestellt und bestätigt“, alte Website-Liste „auf der Website
  angemeldet“, Wakesys „zugestimmt“, anny mit Widerspruchshinweis.
- **Verwaltung**: Abonnenten › Karte „Gruppen“ (Zahl angemeldet und
  insgesamt, Name filtert die Liste, eigene Gruppen anlegen, umbenennen,
  löschen; feste Gruppen nicht). Löschen geht nicht, solange ein Entwurf an
  die Gruppe gehen soll. Filter „Gruppe“ neben der Suche, Spalte „Gruppen“,
  im Fenster je Adresse die Gruppen zum Abhaken (ohne „Abos aus anny“).
  Editor: Chips „Empfänger“ mit Zählung (`GET /api/newsletter/recipients`).
  CSV mit Spalte „Gruppen“.
- **APIs**: `GET/POST /api/newsletter/groups`, `PATCH/DELETE
  /api/newsletter/groups/[id]`, `PATCH /api/newsletter/subscribers/[id]` mit
  `{ action: "groups", groupIds }`, `groupIds` in den Aussendungen,
  `annyAutoSubscribe` in `PUT /api/newsletter/config`.

## Newsletter, Teil 4: Übersicht und Abmelden ohne Link (27.11.2026)

- **Übersicht** ist der erste Reiter (`/newsletter`, Aussendungen jetzt unter
  `?tab=aussendungen`): Kennzahlen Angemeldet (+neu/−gegangen in 30 Tagen),
  Aussendungen, Zugestellt und Abgemeldet über alle Mails; Linie
  „Entwicklung“ (Angemeldete je Woche, 26 Wochen, `subscriberTimeline` in
  `src/lib/newsletter/stats.ts`: Double-Opt-in ab Bestätigung, übernommene
  Adressen ab Eintrag); Gruppen mit Anteil; letzte 8 Aussendungen mit
  Empfängern, Zugestellt, Unzustellbar, Abgemeldet. Daten aus
  `loadNewsletterOverview` (`src/lib/newsletter/overview.ts`). Öffnungen und
  Klicks seit Teil 6 (anonym).
- **Abmelden ohne Link**: `/nl/abmelden` ohne Token (oder mit ungültigem)
  zeigt ein Feld für die Adresse. Ist sie angemeldet oder offen, kommt eine
  Mail mit dem Abmeldelink (`sendUnsubscribeLink`, auch bei ausgeschaltetem
  Versand). Die Seite antwortet immer gleich. Grenzen: je IP 5 in 10 Minuten,
  je Adresse 2 je Stunde (im Speicher der Instanz). Mandant über `a` im
  Formular oder, wenn nur einer einen Absender hat, dieser. Zum Verlinken auf
  der Website: `<Link-Basis>/abmelden` (steht in den Einstellungen).

## Newsletter, Teil 5: Design wie die Website (27.11.2026)

- Mails (`renderNewsletterHtml` in `src/lib/newsletter/blocks.ts`) sehen aus
  wie tuttenbrocksee.com: weißer Kopf mit Logo und 4 px Akzentlinie (Gelb),
  erste Überschrift groß (30 px, Slate-900), Fließtext Slate-700, Tasten als
  Pille in der Hauptfarbe (Petrol), dunkler Fuß mit Name, Website, Grund,
  „Newsletter abbestellen“ in Gelb und Pflichtangaben. Ist der erste Baustein
  ein Bild, steht es randlos unter dem Kopf (Titelbild).
- Handy (bis 620 px): randlos, Innenabstand 20 px, Überschrift 26 px, Tasten
  über die ganze Breite (Media Query, greift in Apple Mail, iOS, Gmail-App).
  Schrift: Inter, wo installiert, sonst Systemschrift; bewusst keine
  Web-Schrift von Google (würde die IP jedes Lesers übertragen).
- Eigene Farben und Logo je Mandant in `NewsletterConfig` (`brandColor`,
  `accentColor`, `logoUrl`), Einstellungen › Aussehen. Leer: Petrol `#1a6d73`,
  Gelb `#fbbf24`, Logo aus den E-Mail-Einstellungen. Die Brand-Farbe der
  übrigen Mails (`EmailConfig.brandColor`) gilt für den Newsletter nicht mehr.
  Schriftfarbe auf Tasten je nach Helligkeit (`textOn`).
- Eigene Hauptfarbe je Aussendung (`NewsletterCampaign.brandColor`, Editor
  „Farbe dieser Aussendung“), z. B. Weihnachtsrot `#b91c1c`. Ersetzt nur die
  Hauptfarbe (Tasten, Links, Dachzeilen, Hinweis-Box), Akzent und Logo bleiben
  (`campaignBrand` in `blocks.ts`). Leer: Farbe aus den Einstellungen. Gilt für
  Vorschau, Testmail und Versand; „Als neuen Entwurf kopieren“ übernimmt sie.
- Logo Tuttenbrocksee als PNG unter `public/brand/tuttenbrocksee-logo.png`
  (aus dem WebP der Website, Hintergrund transparent): Webp zeigt Outlook nicht.
- Seiten Bestätigen/Abmelden (`public-page.ts`) im selben Stil, nur hell.
- Editor-Vorschau mit Umschaltern „Computer“/„Handy“ (375 px) und
  „Hell“/„Dunkel“ (`forceColorScheme` ersetzt die Media Query).
- Dunkelmodus: Die Mail meldet `color-scheme: light dark` und bringt eine
  eigene dunkle Ansicht mit (`@media (prefers-color-scheme: dark)`: Seite
  `#020617`, Karte `#0f172a`, Fuß `#1e293b`, Schrift hell, Links in der
  Hauptfarbe mit 45 % Weiß), für Apple Mail, Spark und Outlook für Mac;
  Outlook.com über `[data-ogsc]`/`[data-ogsb]`. Programme, die Farben selbst
  umdrehen (Gmail-App, Outlook-Apps), lassen Bilder unverändert. Deshalb hat
  das Mail-Logo einen weißen, abgerundeten Grund im Bild
  (`public/brand/tuttenbrocksee-logo-mail.png`, 608×115, im Kopf 44 px hoch):
  hell unsichtbar, dunkel als weiße Pille lesbar.
- Bilder hochladen (Bild-Baustein, Taste „Hochladen“): `POST /api/newsletter/images`
  mit der Datei als Body (höchstens 4 MB). Der Server kodiert mit sharp neu
  (`src/lib/newsletter/image.ts`): höchstens 1200 px breit, nach EXIF gedreht,
  ohne Metadaten, JPEG (bei Transparenz PNG). So werden auch AVIF/WebP von der
  Website brauchbar, die Gmail und Outlook sonst nicht zeigen. Ablage im
  öffentlichen Blob-Speicher (`BLOB_READ_WRITE_TOKEN`) unter
  `newsletter/<accountId>/…`, weil Mailprogramme Bilder ohne Anmeldung laden.
  Größere Dateien oder HEIC verkleinert der Browser vorher auf 2400 px.

## Newsletter, Teil 6: Öffnungen und Klicks, anonym (02.12.2026)

Aaron wollte eine Öffnungsstatistik. Gezählt wird in emp-access selbst, ohne
Änderung bei AWS (kein Open/Click-Tracking von SES, keine Links über
awstrack.me).

- **Anonym**: Jede Mail einer Aussendung bekommt beim Versand ein zufälliges
  Kürzel (`mailKey`, 72 Bit), das nur in der Mail steht, nie beim Empfänger
  oder in `NewsletterSend`. emp-access weiß, wie viele Mails geöffnet wurden
  und welche Links ankamen, nicht wer. Keine IP, kein Browser gespeichert.
  Deshalb keine Liste „wer hat geöffnet“ und kein „an Nicht-Öffner nochmal“;
  das bräuchte eine Einwilligung ins Tracking je Person.
- **Zählbild**: `GET /nl/o/<Token>` liefert ein 1×1-GIF (immer, auch bei
  falschem Token), gezählt wird danach (`after`). **Klicks**: jeder
  https-Link der Mail läuft über `/nl/k/<Token>?u=<Ziel>` und wird mit 302
  weitergeleitet (das Ziel sieht laut Referrer-Policy höchstens den Rechner,
  nie das Token). Die Signatur (HMAC mit
  `NewsletterConfig.tokenSecret`) deckt beim Klick das Ziel ab, sonst wäre es
  eine offene Weiterleitung; falsches Ziel zeigt „Link ungültig“. Abmeldelink,
  mailto/tel und die eigenen Seiten unter `/nl` bleiben direkt. Testmails und
  Bestätigungsmails zählen nie. Code: `src/lib/newsletter/tracking.ts`
  (ohne DB, `applyTracking` baut beides in das fertige HTML) und
  `tracking-store.ts` (Speichern per `INSERT … ON CONFLICT`, Lesen).
- **Daten**: `NewsletterOpen` (je Aussendung und Kürzel: erstes Öffnen,
  erstes Laden durch Apple Mail, erster Klick, Zähler) und `NewsletterClick`
  (je Kürzel und Ziel). `NewsletterCampaign.tracked` merkt sich beim Start,
  ob gezählt wird; Schalter `NewsletterConfig.trackEngagement` (ab Werk an)
  unter Einstellungen „Öffnungen und Klicks zählen“.
- **Richtwert**: Apple Mail (Datenschutz-Funktion) lädt Bilder beim
  Zustellen über eigene Server mit der Kennung genau „Mozilla/5.0“; solche
  Mails stehen getrennt als „Nur Apple Mail“ und zählen nicht als geöffnet.
  Ein Klick zählt immer als geöffnet (Outlook zeigt Bilder oft erst nach
  Erlaubnis). Scanner, Link-Vorschauen und Skripte (Kennung, `HEAD`) zählen
  nicht (`classifyLoader`). Bezug der Raten: zugestellte Mails.
- **Anzeige**: Übersicht mit Kacheln Geöffnet und Geklickt (über alle
  gezählten Aussendungen) und Spalten in „Letzte Aussendungen“; Liste der
  Aussendungen mit Geöffnet/Geklickt; Detailseite mit Karte „Öffnungen und
  Klicks“: Geöffnet, Nur Apple Mail, Geklickt, Klicks der Öffner, erste
  Öffnungen je Stunde (48 h) und Klicks je Link (Beschriftung aus den
  Bausteinen, `linkLabels`). Aussendungen von vor dem 02.12.2026 (Nikolaus)
  haben keine Zahlen und stehen als „ohne Öffnungszahlen“.
- **Datenschutzerklärung**: Sie sollte sagen, dass der Newsletter über
  Amazon SES (Region Stockholm) geht und Öffnungen und Klicks anonym gezählt
  werden. Sie hat bisher gar keinen Newsletter-Abschnitt; offen in
  `offene-punkte.md`.

## Newsletter › Social Media: Kampagnen (27.11.2026)

Reiter „Social Media“ unter Gäste › Newsletter (`/newsletter?tab=social`, nur
Admins). Eine **Kampagne** (z. B. „Nikolausfahren 2026“) bündelt die Beiträge
auf den Kanälen und die Newsletter-Aussendungen zu einem Anlass. Gepostet wird
von Hand oder, für Instagram und Facebook, über die Meta-Schnittstelle (siehe
nächster Abschnitt).

- **Daten**: `SocialCampaign` (Name, Kürzel `slug` = utm_campaign, Zeitraum
  `startsOn`/`endsOn` als Kalendertage, Ziel-Link, Hashtags, Beschreibung) und
  `SocialPost` (Kanal Instagram/Facebook/TikTok/YouTube/WhatsApp-Kanal/
  Google-Profil, Format Beitrag/Story/Reel/Karussell, Text, Bilder als
  https-Adressen, Termin, Stand Idee → In Arbeit → Fertig → Veröffentlicht,
  danach Link zum Beitrag und Zahlen von Hand: Erreicht, Interaktionen,
  Link-Klicks). `externalId` ist die ID beim Kanal, wenn über Meta gepostet
  wurde.
- **Kopplung an den Newsletter**: `NewsletterCampaign.socialCampaignId`. Auf
  der Kampagnen-Seite: Aussendung für die Kampagne anlegen, vorhandene
  zuordnen oder lösen. Beim Versand (`renderFor` in
  `src/lib/newsletter/service.ts`) bekommen Links zur eigenen Website
  (Website aus E-Mail-Einstellungen und Rechner des Ziel-Links)
  `utm_source=newsletter&utm_medium=email&utm_campaign=<Kürzel>`. Links mit
  vorhandenem `utm_`, `/nl/…` und Abmelden bleiben unverändert
  (`tagNewsletterBlocks` in `src/lib/social/utm.ts`).
- **Links je Kanal**: Ziel-Link mit `utm_source=<kanal>&utm_medium=social`
  zum Kopieren; im Beitrag lässt er sich mit einem Klick einsetzen. Die
  Website wertet das mit Google Analytics aus.
- **Bilder**: `POST /api/social/media` (Body = Datei, höchstens 4 MB, der
  Browser verkleinert größere und HEIC vorher). Der Server kodiert mit sharp
  neu (JPEG, höchstens 1440 px, ohne EXIF/GPS) und legt sie im öffentlichen
  Blob-Speicher unter `social/<accountId>/` ab, immer mit ausdrücklichem
  `BLOB_READ_WRITE_TOKEN`. Gelöscht wird nichts automatisch, weil eine
  kopierte Bildadresse in einem Newsletter stehen kann.
- **Posten von Hand**: „Text kopieren“ hängt fehlende Hashtags der Kampagne
  an; auf dem Handy teilt „Teilen“ die Bilder über das Teilen-Menü (Text liegt
  dann in der Zwischenablage). Danach Stand „Veröffentlicht“ setzen.
- **Übersicht**: Kennzahlen (laufende Kampagnen, geplant in 14 Tagen,
  überfällig, veröffentlicht in 30 Tagen), Kampagnen (laufende zuerst) und
  „Nächste Beiträge“ über alle Kampagnen. `?beitrag=<id>` auf der
  Kampagnen-Seite öffnet einen Beitrag direkt.
- **Code**: `src/lib/social/` (Regeln, Links, Laden, Bilder, Tests),
  `src/components/social/`, Seiten `newsletter/social/[id]`, APIs unter
  `/api/social/…`.

## Newsletter › Social Media: Meta-Schnittstelle (27.11.2026)

Posten auf Instagram und auf der Facebook-Seite sowie Zahlen abrufen über die
Meta Graph API (kostenlos, eigene Meta-App im Entwicklungsmodus; ohne App
Review, solange nur Personen mit einer Rolle in der App sich verbinden).

- **Einrichten**: Meta-App mit Facebook Login (Rechte `pages_show_list`,
  `pages_read_engagement`, `pages_manage_posts`, `read_insights`,
  `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`,
  `business_management`). Rücksprungadresse
  `https://www.emp-access.de/api/social/meta/callback` (zeigt auch die Karte
  „Instagram und Facebook“, solange nichts eingerichtet ist). In Vercel:
  `META_APP_ID`, `META_APP_SECRET`, optional `META_CONFIG_ID` (Facebook Login
  for Business statt `scope`) und `META_GRAPH_VERSION` (Standard v25.0).
  Voraussetzung: Instagram ist ein Business- oder Creator-Konto und mit der
  Facebook-Seite verknüpft.
- **Verbinden**: Karte „Instagram und Facebook“ im Reiter Social Media →
  „Mit Facebook verbinden“ (`/api/social/meta/connect`, `state` im
  httpOnly-Cookie, Rücksprung `/api/social/meta/callback`). Code → langlebiges
  Nutzer-Token → Seiten (`/me/accounts` mit `instagram_business_account`).
  Eine Seite: sofort verbunden; mehrere: Auswahl in der Karte (das Nutzer-Token
  liegt bis dahin verschlüsselt in `SocialMetaConnection.userToken`).
  Gespeichert wird danach nur das Seiten-Token, verschlüsselt mit
  `sealSecret` (`src/lib/secret-box.ts`); es läuft nicht ab, solange die
  Rechte bestehen. Jeder Aufruf schickt `appsecret_proof` mit. „Trennen“
  löscht die Tokens und schaltet automatisches Posten aus.
- **Posten**: Im Beitrag (Kanal Instagram oder Facebook) „Jetzt posten“ (mit
  Rückfrage) oder Schalter „Zum Termin automatisch posten“ (nur Stand
  „Fertig“ mit Termin; ab Werk aus). Instagram: Bild, Karussell (2–10),
  Reel (ein Video), Story (ohne Text); höchstens 2.200 Zeichen und 30
  Hashtags, Hashtags der Kampagne kommen dazu. Facebook: Text mit Link,
  ein Bild, mehrere Bilder oder ein Video; Storys nur von Hand. Bilder müssen
  öffentlich erreichbar sein (hochgeladene liegen im öffentlichen Blob als
  JPEG). Videos verarbeitet Instagram einige Minuten: der Beitrag merkt sich
  den Container (`containerId`) und der Cron postet, sobald er fertig ist.
- **Cron** (`socialMeta` in `/api/cron/tick-5min`, höchstens 60 s je Lauf):
  fällige Beiträge mit „automatisch“ posten (höchstens 5 je Lauf, Sperre
  `publishLockedAt` gegen Doppelposts, bis zu 3 Versuche bei Netz- oder
  vorübergehenden Meta-Fehlern, bleibende Fehler schalten „automatisch“ aus
  und stehen am Beitrag). Termine, die mehr als 24 Stunden vorbei sind, werden
  nicht mehr gepostet. Zahlen: über Meta gepostete Beiträge der letzten 30 Tage
  alle 6 Stunden (Instagram `reach`, `views`, `total_interactions`, bei Storys
  `link_clicks`; Facebook Reaktionen + Kommentare + Teilen, Reichweite und
  Klicks, soweit Meta sie noch liefert). Fehlt eine Zahl, bleibt der von Hand
  eingetragene Wert.
- **Code**: `src/lib/social/meta.ts` (Graph-Client, Anmelden, Posten, Zahlen;
  ohne Datenbank, Tests mit Fake-fetch), `meta-rules.ts` (Regeln, auch im
  Browser), `meta-store.ts` (Verbindung, Sperre, Cron), `meta-state.ts`,
  `src/components/social/meta-card.tsx`, APIs unter `/api/social/meta/…` und
  `/api/social/posts/[id]/publish|stats`.

## Dashboard der Verwaltung (22.11.2026)

- Reihenfolge bleibt: 1. „Jetzt“, 2. Tracking, 3. Statistik mit Tag-Wahl und
  den Ansichten „Auswertung“ und „Buchungen“.
- **Jetzt**: je Bereich mit Betrieb eine Kachel mit derselben Auslastung wie
  die Kunden-App (Lift: Fahrer der letzten 60 Min. und Stufe aus
  `rider-occupancy`; Strandbad: „ca. … Gäste“ aus `beach-occupancy` mit Balken
  zur Kapazität; sonst „drin/Limit“ oder Einlässe in 60 Min.). Ruhige Bereiche
  nur als Zeile „Heute noch ohne Einlass“. Daneben die Karte „Technik“ (Leser,
  Kameras, Hub, Audio, Bewässerung; `OpsCard` in `ops-strip.tsx`).
- **Auswertung** (`/api/dashboard/areas`, `src/lib/dashboard-areas.ts`): Zahlen
  je Bereich statt einer Summe über alle Leser. Gezählt wird nur an Lesern,
  die in den Bereich hinein zählen (`accessIn`); die Zahl heißt Fahrten (Gerät
  mit `countsAsStart`), Eintritte (eigener Ausgang) oder Durchgänge (ein Leser
  für beide Richtungen). Kacheln je Bereich mit Vergleich zum Schnitt der 6
  Tage davor sind zugleich der Filter (Wahl bleibt im Browser, Standard
  Seilbahn A). Darunter Tagesverlauf aller Bereiche gestapelt (gewählter
  voll, andere blass), 7 Tage des gewählten Bereichs mit Ø-Linie,
  Ticket-Typen, Leser und Ablehnungsgründe.
- Farbe je Bereich hängt an seiner Position in der Antwort (meiste Leser
  zuerst), nicht am Rang des Tages (`area-colors.ts`, Reihenfolge chart-1, 3,
  5, 2, 4; mit Farbfehlsichtigkeit geprüft).
- **Buchungen**: Gebucht (Tagesbuchungen ohne Abos und Services), Eingecheckt
  (davon mit erlaubtem Scan an dem Tag), Abos da (von den aktiven), Neu
  angelegt (echte Zahl, davon über anny). Abos-Liste zeigt nur Abos, die an dem
  Tag da waren; Services nur benutzte oder neu angelegte (vorher standen alle
  unbefristeten Stundenkarten jeden Tag dort). Grüner Punkt an einer Buchung =
  eingecheckt. anny-Abgleich als leise Zeile, Hinweis nur bei Fehlern oder
  Stillstand über 2 Std.
- Entfallen (doppelt oder irreführend): Scan-Verlauf über alle Leser,
  Ring „Scan-Ergebnisse“, 7-Tage-Trend mit Verlauf, Top-Geräte, Kachel
  „Spitze“, Leiste der Technik-Kacheln, Karte „Bereiche jetzt“. Früher lag
  „Eingecheckt“ bei über 100 % (alle Scans inkl. Abos), „Neueste Tickets“ zählte
  höchstens 10.
- Anteile als dünne Leiste: `SegmentBar` (`src/components/ui/segment-bar.tsx`).

## Kalender der Betriebszeiten (20.11.2026)

- Seite `/betriebszeiten` hat zwei Tabs: „Profile“ (Karten wie bisher) und
  „Kalender“ über alle Bereiche (`src/components/betriebszeiten/operating-calendar.tsx`).
- Monat: je Tag eine Zeile pro Bereich mit Uhrzeit (Handy: nur farbige Balken),
  geschlossene Bereiche bleiben leer, Ausnahmetage gelb mit Punkt. Ein Tipp auf
  einen Tag zeigt darunter alle Bereiche mit Zeit und Saison bzw. Ausnahme.
- Woche: Zeitleiste je Tag und Bereich, Stundenbereich passt sich an die Woche an;
  Spannen über Mitternacht laufen am Folgetag ab 0 Uhr weiter.
- Farbe je Bereich aus `--chart-1` … `--chart-5` in Profil-Reihenfolge; Bereiche
  lassen sich über die Chips aus- und einblenden.
- Rechenlogik in `src/lib/operating-calendar.ts` (Monatsraster, KW, Tagesspannen),
  Öffnung je Tag weiter über `openingForDay` aus `src/lib/operating-hours.ts`.

## Öffentliche Betriebszeiten-API für die Website (22.11.2026)

- `GET /api/public/betriebszeiten` ohne Anmeldung, CORS offen, 5 Min CDN-Cache.
  Parameter: `von` (JJJJ-MM-TT, Standard heute Berlin), `bis` oder `tage`
  (Standard 14, höchstens 400), `bereich` (Schlüssel wie `wasserski`,
  `gastronomie`, Anfang davon oder Id; mehrere mit Komma).
- Antwort: `bereiche[]` mit `id`, `name`, `schluessel` und `tage[]`
  (`datum`, `geoeffnet`, `zeiten[{von,bis}]`, `text` wie „12:00 - 18:00“ oder
  „geschlossen“, `ausnahme`, `hinweis` = Notiz des Ausnahmetags).
- Nur Mandant `WEBSITE_ACCOUNT_ID` (Standard 1). Saisonnamen, Beschreibung und
  Räume bleiben intern. Logik rein in `src/lib/public-opening.ts` (Tests).
- Die Website (Repo tuttenbrocksee) fragt diese API zuerst und fällt nur bei
  Ausfall auf anny bzw. ihre eigenen Zeiten zurück.

## Unterprofile und Anlagen-Belegung (22.11.2026)

- Ein Profil kann Unterprofil eines Bereichs sein (`OperatingSchedule.parentId`,
  nur eine Ebene), z. B. Bahnmieten, Anfängerkurse und Ferienkurs unter Wasserski.
  Unterprofile erscheinen nicht in der Kunden-App, nicht in der öffentlichen API
  und zählen nicht für „Lift geöffnet“ und den Shop-Monitor.
- `facilities` = belegte Anlagen („Seilbahn A“, „Seilbahn B“, „Übungslift“).
  Zwei Profile mit gleicher Anlage dürfen sich nicht überschneiden: POST/PUT
  `/api/betriebszeiten` prüfen heute + 12 Monate und antworten sonst 409 mit
  den Tagen. Spannen sind halboffen (10–12 und 12–16 sind erlaubt). Logik rein
  in `src/lib/facility-overlap.ts` (Tests).
- `sharedTime` („Geteilte Zeit“): Zwei Profile, die beide den Haken haben,
  dürfen sich auf derselben Anlage überschneiden (Bahnmiete und Anfängerkurs am
  Wochenende, wer zuerst bucht; anny verhindert Doppelbuchungen). Die Karte
  zeigt das blau als Hinweis. Gegen Profile ohne Haken (öffentlicher Betrieb,
  Ferienkurs) bleibt es eine Überschneidung.
- `annyResourceId` legt die anny-Ressource für den Abgleich fest; Unterprofile
  werden nur darüber mit anny verglichen und nie mit der Website.
- Seite: Unterprofile als eigener Abschnitt unter dem Bereich, Karte
  „Anlagen-Belegung“ mit Jahresband je Anlage; im Kalender anfangs ausgeblendet.
- Einen Bereich mit Unterprofilen kann man erst löschen, wenn die Unterprofile
  weg oder umgehängt sind.

## Automationen zu Bahnmieten und Kursen (22.11.2026)

- Reichweite der Betriebszeit je Automation (`OperatingExtent`): an
  Raumregeln (`RoomRule.operatingExtent`), Raumklima
  (`RoomClimate.operatingExtent`) und der Musik-Automatik einer Audio-Zone
  (`AudioZone.musicExtent`, nur bei „Betriebszeit“).
  - `SELF` (Standard): nur der öffentliche Betrieb.
  - `BOOKED_SUBPROFILES`: dazu Termine, die in anny auf der Ressource eines
    Unterprofils gebucht sind (Tickets mit `annyResourceId`, nicht storniert,
    ungültig oder pausiert), beschnitten auf die Zeiten des Unterprofils. Ein
    Ferienkurs-Ticket über fünf Tage zählt so nur Mo–Fr 10–12.
  - `SUBPROFILES`: dazu alle Zeiten der Unterprofile, auch ohne Buchung.
- Rechnung in `src/lib/operating-extent.ts` (Tests), geladen in
  `operating-extent-queries.ts` (Fenster gestern bis drei Tage voraus). Die
  zusätzlichen Zeiten hängen als `ScheduleSpec.extra` am Profil und werden in
  `openingForDay` mit den eigenen Spannen zusammengelegt (`mergeWindows`).
- Anzeigen (Kunden-App, Website, Kalender, Durchsagen „Öffentlicher Betrieb“)
  nutzen das nie. Die Auswahl erscheint in Regel-, Klima- und Zonen-Dialog nur,
  wenn das Profil Unterprofile hat. Buchungen erreichen emp-access über den
  stündlichen anny-Abgleich.

## Verwendung je Profil (22.11.2026)

- `OperatingSchedule.role` (Lift, Shop, Strandbad), je Mandant höchstens ein
  Profil; wer sie setzt, nimmt sie den anderen (`clearOtherRoles`). Nur an
  eigenen Bereichen, nicht an Unterprofilen.
- `src/lib/operating-role.ts`: Kunden-App, Skills und Auslastung nehmen das
  Lift-Profil, der Check-in-Monitor das Shop-Profil, der Beach Pass das
  Strandbad-Profil (Karte und Kalender zuerst). Ohne Verwendung entscheidet wie
  bisher der Name; das Strandbad fällt nie auf die Vorbelegung zurück.

## Hinweis auf fehlende Feiertage im nächsten Jahr (22.11.2026)

- Ab September zeigt `/betriebszeiten` eine Warnung, wenn Profile im laufenden
  Jahr Ausnahmetage haben, im nächsten aber keine (`opening-next-year.ts`,
  Tests). Feiertage wandern, ohne Eintrag gilt dort der normale Wochentag.

## Veranstaltungen und Partnerzugang (20.11.2026)

Für die Rooftop Lounge und andere Räume, die für Feiern belegt werden.

- Eine Ressource wird unter Veranstaltungen · Einstellungen zum
  Veranstaltungsraum (`AccessArea.eventVenue`), mit Puffer für Auf- und Abbau
  (Standard 60 Min.) und höchster Personenzahl.
- Belegung unter `/veranstaltungen`: Termine (`VenueEvent`) nach Monat, mit
  Status Eingetragen, Bestätigt, Abgesagt und Abgerechnet. Zwei Termine im
  selben Raum dürfen sich samt Puffer nicht überschneiden; die Prüfung läuft
  serverseitig unter einer Sperre je Raum (`pg_advisory_xact_lock`). Termine
  über Mitternacht: Ende vor Beginn heißt Folgetag.
- Externe Partner (`EventPartner`) bekommen wie Vereine einen geheimen Link
  `/partner/<token>` (abschaltbar, neu erzeugbar, Anfragebremse, nicht
  indexiert). Sie sehen nur eigene Termine und deren Dokumente; fremde
  Termine nur als Zeitraum „belegt“, ohne Titel oder Veranstalter. Sie
  tragen ein, ändern und sagen ab bis `editLockHours` vor Beginn (Standard
  48 Std.) und melden die tatsächliche Personenzahl bis zur Schlussrechnung.
- Zusatzleistungen (`VenueExtra`) je Raum, pauschal, je Person oder je
  Stück, Preise netto. Gebuchte Leistungen speichern Name und Preis als
  Schnappschuss (`VenueEventExtra`); Preisänderungen gelten nur für neue
  Auswahl. Je Person zählt die tatsächliche Zahl, sonst die geplante.
- Dokumente aus DATEV (Auftragsbestätigung, Anzahlungs-, Schlussrechnung,
  Sonstiges) laden Admins als PDF bis 4 MB hoch (`VenueEventDocument`, privat
  im Blob-Speicher unter `event-docs/`, sonst in der DB). Keine
  DATEV-Schnittstelle. Eine Auftragsbestätigung bestätigt den Termin, eine
  Schlussrechnung markiert ihn als abgerechnet.
- Benachrichtigungen: Partner trägt ein, ändert, sagt ab oder meldet
  Personen → Push an alle Team-Geräte und Mail an „E-Mail an uns“. Wir
  bestätigen, sagen ab oder laden ein Dokument hoch → Mail an den Partner,
  ohne Anhang, nur mit Link. Verlauf je Termin (`VenueEventChange`).
- Raummiete und Konditionen (02.12.2026): Je Raum eine Raummiete netto je
  Person (`AccessArea.eventPricePerPersonCents`) sowie „Im Preis enthalten“
  und „Bedingungen“ als Freitext, eine Zeile je Punkt (`eventIncluded`,
  `eventTerms`). Partner-Termine speichern die Raummiete beim Eintragen als
  Schnappschuss (`VenueEvent.rentPerPersonCents`); eigene Termine haben
  keine. Abgerechnet wird nach der tatsächlichen, sonst der geplanten
  Personenzahl. Zusatzleistungen können „Preis nach Absprache“ sein
  (`priceOnRequest`, auch als Schnappschuss je Termin); sie zählen in keine
  Summe.
- Partnerzugang als Buchungsseite: Karte „Leistungen und Preise“ (Raummiete,
  Personen, Inklusivleistungen, Zusatzleistungen, Bedingungen; Sprunglink im
  Kopf), beim Eintragen voraussichtliche Kosten (Raummiete plus
  Zusatzleistungen netto) und ein Hinweis, was am gewählten Tag schon belegt
  ist. Das Feld „Titel“ heißt jetzt „Anlass“.
- Zusatzleistungen anderer Bereiche (02.12.2026): Unter Einstellungen ·
  Zusatzleistungen „Bereich hinzufügen“ (z. B. Strandbad,
  `AccessArea.eventExtras`). Dessen Leistungen (z. B. Freie Trauung je
  Person) sind zu jedem Raum buchbar und erscheinen im Formular und im
  Partnerzugang als eigene Gruppe. Der Bereich selbst wird nicht belegt;
  entfernen geht erst, wenn er keine Leistungen mehr hat.
- Rechte: Termine sehen und pflegen darf jedes Team-Konto; Räume, Preise,
  Partner-Links und Dokumente nur Admins.
- Datenschutz: Beim Termin nur Titel, optional Veranstalter (Firma) und
  Personenzahl, keine Gästelisten. Die PDFs sind Kopien; die Originale für
  die Aufbewahrung liegen in DATEV.

## Warenwirtschaft (18.11.2026)

Neue Menügruppe „Warenwirtschaft“ mit vier Seiten:

- **Artikel** (`/warenwirtschaft/artikel`): Bezeichnung, Kategorie, Einheit, EK netto (Cent), Bestand, Artikel-Nr., Lieferant, Bild. Lagerwert = Bestand × EK.
- **Inventur** (`/warenwirtschaft/inventur`): laufende Zählung jederzeit, optional nur einzelne Kategorien. Soll = Bestand beim Anlegen, Abweichung wird bewertet.
- **Stichtagsinventur** (`/warenwirtschaft/stichtag`): alle aktiven Artikel zu einem Datum (Vorschlag 31.12.), Bruch wird extra bewertet, Zusammenfassung je Kategorie wie das Excel-Blatt, CSV-Export und PDF-Inventurliste für Ablage und Steuerberater (Kopf mit Betrieb und Stichtag, Tabelle je Kategorie mit Zwischensumme, Gesamtwert netto, digitale Bestätigung statt Unterschriftszeile, Korrekturen und Protokoll im Anhang; vor dem Festschreiben als „vorläufig“ gekennzeichnet). Pro Datum gibt es nur eine Stichtagsinventur.
- **Inventar** (`/warenwirtschaft/inventar`): Inventarverzeichnis wie die Excel-Vorlage, Blätter Gastronomie, Strandbad, Wasserski, Events, Büro & Shop, Übernachtung; Menge je Jahr (`InventoryAssetCount`), Zählung direkt in der Tabelle.

„Festschreiben“ übernimmt gezählte Mengen als Artikelbestand und sperrt die Inventur. Zeilen (`StocktakeLine`) halten Name, Einheit und Preis als Momentaufnahme, damit alte Inventuren gleich bleiben.

Digitale Bestätigung statt Unterschrift (seit 20.11.2026, GoBD-orientiert, Aarons Wunsch): Zähler und Schreiber bestätigen jede Inventur mit ihrem eigenen Login (`POST /api/warenwirtschaft/stocktakes/[id]/sign`, Passkey über `sign/options`, ohne Passkey ersatzweise Passwort). Beide müssen verschiedene Personen sein. Gespeichert wird `StocktakeSignature` mit Name, E-Mail, Verfahren, Zeit und SHA-256-Prüfsumme der Liste (`src/lib/stocktake-log.ts`, `src/lib/stocktake-audit.ts`). Ändert sich danach eine Menge (App oder Zähl-Link), wird die Bestätigung aufgehoben. Festschreiben geht nur mit beiden Bestätigungen. Jede Eingabe, Bestätigung, das Festschreiben und Korrekturen stehen im Protokoll `StocktakeEvent` (wer, wann, alt, neu, über App oder Zähl-Link); es wird nur angehängt. Nach dem Festschreiben ändert nur noch eine Korrektur mit Begründung eine Zeile (`POST .../corrections`, Stift-Symbol an der Ist-Menge); der aktuelle Artikelbestand bleibt dabei unverändert. Ältere Inventuren ohne Bestätigung zeigen im PDF weiter Unterschriftszeilen für Zähler und Schreiber. Aufbewahrung: 10 Jahre (Daten und PDF).

Zählen am Handy (Zähl-Link): Beim Anlegen einer Inventur entsteht ein Link `/zaehlen/<token>` (32 Byte, `Stocktake.countToken`, 14 Tage gültig). Auf der Zählseite gibt es QR-Code, Kopieren, Teilen, „Neuer Link“ (alter wird ungültig) und „Sperren“. Mitarbeiter geben einmal ihren Namen ein (`StocktakeLine.countedBy`) und zählen ohne Login. Sie sehen nur diese Inventur, ohne EK-Preise und ohne Soll (blinde Zählung). Festschreiben macht den Link ungültig. API: `/api/zaehlen/[token]` (GET, PATCH), Verwaltung `/api/warenwirtschaft/stocktakes/[id]/link` (POST, DELETE). Die Zählseite im Büro gleicht sich alle 30 Sekunden ab. Handy-Liste kompakt (eine Zeile je Artikel, Bruch per Schalter, bei Stichtagsinventur an). Fehlende Artikel legen Mitarbeiter am Handy an (`POST /api/zaehlen/[token]/articles`, höchstens 100 je Inventur, ohne Preis, Hinweis in `Article.note`); im Büro steht dann „EK fehlt“.

Inventar zählen am Handy: ein Zähl-Link für alle Blätter `/zaehlen/inventar/<token>` (`InventoryCountLink` mit `group = "*"`, siehe `ALL_GROUPS`/`groupFilter` in `src/lib/inventory-count-link.ts`; 14 Tage, Zähljahr = `defaultAssetYear`). Karte „Zählen am Handy · Inventar“ oben auf der Inventar-Seite über den Blatt-Tabs. Am Handy: Auswahl „Blatt“ mit Stand je Blatt, neue Posten landen im gewählten Blatt. Ältere Links je Blatt funktionieren weiter. Am Handy außerdem: Menge fürs Zähljahr, Vorjahr als Hilfe, Bereich-Filter, fehlende Posten anlegen (`POST …/assets`), `InventoryAssetCount.countedBy`.

Fotos am Handy: in beiden Zählseiten öffnet das Kamera-Symbol bei Artikeln oder Posten ohne Bild die Kamera; das Foto wird auf 512 px verkleinert und als Data-URL gespeichert (`Article.image` mit `imageSource` „Foto vom Handy (Name)“, `InventoryAsset.image`). Vorhandene Bilder werden über den Link nie überschrieben (409).

Produktfotos: der Cron `tick-5min` (Job `articleImages`) sucht für Artikel ohne Bild bei Open Food Facts (höchstens 6 je Lauf wegen des Suchlimits von etwa 10 pro Minute) und übernimmt ein Foto nur, wenn alle wesentlichen Wörter des Namens passen. Bildnachweis steht in `Article.imageSource` („Open Food Facts, CC BY-SA 3.0 · Link“) und wird im Artikel angezeigt. Im Artikel-Dialog: „Bild suchen“ (Kandidaten wählen) oder eigenes Foto.

Excel-Import (`/api/warenwirtschaft/import`, Taste „Excel importieren“ auf Artikel und Inventar): eigener kleiner .xlsx-Leser ohne Fremdpaket (`src/lib/xlsx-read.ts`), Blatterkennung in `src/lib/warenwirtschaft-import.ts`. Vorhandene Einträge bleiben unverändert, eine Datei darf mehrfach geladen werden. Ein Datum im Kopf der Inventurliste („Inventur zum 31.12.2025“) wird als festgeschriebene Stichtagsinventur übernommen. Die Excel-Daten selbst (Preise, Bestände) liegen nicht im öffentlichen Repo.

## Gamification für Abo-Fahrer, Etappe 1 (15.11.2026)

- Seite Gäste › Kunden App (`/gamification`, Menüpunkt seit 20.11.2026 so benannt, nur Admins) mit den Reitern
  Auswertung, Meilensteine, Gutscheine und Einstellungen. Ab Werk aus: ohne
  `GamificationConfig.enabled` wird nichts gezählt und nichts ausgegeben.
- Ein **Start** ist ein GRANTED-Scan eines Abo-Tickets an einem Gerät mit
  `Device.countsAsStart` (z. B. Drehkreuz Seilbahn A), ein **Besuchstag** ein
  Berliner Kalendertag mit mindestens einem Start. Der Scan-Endpunkt
  (`api/devices/pi/scan`) ruft `recordStart` auf, ohne zu warten. Gespeichert
  werden nur Tagessummen je Ticket (`RiderDayStat`), keine Einzelzeiten.
- **Meilensteine** (`Milestone`): Besuchstage, Starts oder Wochen in Serie, je
  Saison (Kalenderjahr) oder Monat, optional mit Gutschein. Vergabe einmal je
  Ticket und Zeitraum (`MilestoneAward`, eindeutig). Starts zählen für
  Meilensteine nur bis zur Tagesobergrenze (Standard 10). Seit dem 20.11.2026
  heißen sie Awards und können mehr, siehe „Awards in der Kunden-App“.
- **Leistungs-Gutscheine**: `Voucher.kind = BENEFIT` mit `label`. Sie geben
  keinen Zutritt und erzeugen kein Ticket (Drehkreuz lehnt ab), sondern werden
  nur entwertet: Scan am Check-in-Monitor oder Code/Klick unter Gutscheine.
  Die bisherigen Gutscheine sind `ACCESS` und verhalten sich wie zuvor.
- „Statistik neu berechnen“ baut die Tagessummen des laufenden Jahres aus den
  Scans neu auf und vergibt dabei nichts. Verlässliche Starts gibt es erst seit
  dem Drehkreuz (21.08.2026).
- Kunden App › Übersicht: komplette Statistik je Person (Profil, sonst Ticket), ohne „TEST:“-Tickets: Award-Reichweite (Erreicht heute / Anteil / Vergeben, nachgerechnet mit `ruleValue`; Wasser und Frühstart nicht nachrechenbar), Besuchstage und Starts je Fahrer in Stufen der Award-Ziele, Saison je Monat, Top 20. Rechenlogik `src/lib/gamification-stats.ts`.
- Frühere Start-Geräte (`Device.legacyStartsUntil`): ihre GRANTED-Scans vor dem
  Stichtag zählen in der Rückrechnung als Starts, live nie (`startScanWhere`).
  Gesetzt für den alten Scanner an Seilbahn A (Gerät 6) bis 20.08.2026: bringt
  die Besuchstage ab 21.03.2026. Dort scannten Abo-Fahrer nur etwa jeden
  vierten Start, die Starts sind also eine Untergrenze. Setzen nur per SQL.
- Rechenlogik mit Tests in `src/lib/gamification.ts`, Datenbank-Seite in
  `src/lib/gamification-service.ts`.

## Kunden-App für Abo-Fahrer, Etappe 2 (15.11.2026)

- Eigene Oberfläche unter `/app` (dunkles Wassersport-Design in
  `src/app/(rider)/app/rider.css`, bewusst ohne die ui-Bausteine der Verwaltung).
  Seit 21.11.2026 eigener Wurzelrahmen `src/app/(rider)/layout.tsx` ohne
  `globals.css` (nur Preflight in `rider-base.css`); alle anderen Seiten liegen
  unter `src/app/(main)/`. Kunden-Seiten dürfen deshalb keine Tailwind-Klassen
  oder ui-Bausteine nutzen. `/app` ist statisch, hat ein eigenes Manifest
  (`/app/manifest.webmanifest`) und den Update-Hinweis `RiderUpdatePrompt`.
  Als PWA installierbar: Manifest je Fahrer, der globale Service Worker
  (`public/sw.js`) liefert Offline-Seite und Cache.
- **Sackgassen** (seit 08.12.2026, UI/UX-Check): Die Kunden-App hat eigene
  Seiten für „nicht gefunden“ und Fehler, immer mit Weg zurück.
  `app/not-found.tsx` und `app/error.tsx` (ungültiger oder zurückgesetzter
  Link: „Neuen Link anfordern“), `app/[token]/(app)/not-found.tsx` und
  `error.tsx` (innerhalb der App, die Leiste unten bleibt stehen);
  `(app)/[...rest]/page.tsx` fängt unbekannte Adressen unter dem eigenen
  Link ab. Ohne Netz zeigt der Service Worker `public/offline-app.html`
  (eigenständig, kein Skript) und blendet „Zum Start“ ein, wenn die
  Startseite lokal vorliegt. Unterseiten (Öffnungszeiten, Abos, Rückblick,
  Gutschein) beginnen mit `RiderBack` (benannt nach dem Ziel) und tragen
  einen eigenen Seitentitel (`metadata.title`, Muster „%s · Ride Pass“).
  Zählwörter mit Zahl davor immer über `metricLabelFor` („1 Start“).
- **Feinschliff aus dem UI/UX-Check** (08.12.2026, zweites Paket):
  - Schrift: alle Größen in `rem` (wächst mit der Schriftgröße des Geräts),
    nichts unter 12 px. Einzige Ausnahme sind die fünf Wörter der Leiste
    unten (wie die Tab-Leiste in iOS). Tippflächen mindestens 44 px, auch
    kleine Tasten, Chips und Textlinks (`.rd-tap`). Rahmen von Feldern und
    Tasten `--rd-line-strong` mit mindestens 3:1.
  - Tasten: schräg für Aktionen (auch im Freischalt-Moment), rund nur für
    Filter (Kategorien, Bereiche). An/Aus-Einstellungen als Schalter
    (`input.rd-toggle`), Häkchen nur für die Auswahl aus einer Liste.
  - Gutscheine: offene nach Ablauf sortiert (`compareVoucherExpiry`), ab
    14 Tagen vor Ablauf gelb markiert (`voucherExpiresSoon`), Hinweis auf
    der Startseite (`vouchersSoonText`). Offene Gutscheine speichert die
    App vorab lokal: `RiderVoucherKeep` nennt dem Service Worker die
    Seiten (Nachricht `RIDER_KEEP`, nur `/gutscheine/<nr>` der eigenen
    Herkunft), der Code ist damit auch ohne Netz da.
  - Challenges: über der Rangliste steht der eigene Platz
    (`challengeRankingText`) und der Abstand nach vorn (`challengeGapText`,
    gerechnet von `winningGap` passend zu `rankStandings`). Die eigene
    Zeile steht immer in der Liste, weiter hinten mit Auslassung davor.
    Die Fotogalerie zeigt vier Fotos, der Rest kommt mit „Alle … ansehen“.
  - Auslastung: Ist der Lift laut Betriebszeiten zu, zeigt die Karte
    „Für heute geschlossen“ bzw. „Gerade geschlossen“ statt einer Stufe,
    auch wenn in der letzten Stunde noch jemand fuhr (`occupancyCardText`,
    für Web und native App gleich).
  - Kalender: vergangene Tage gedämpft, aber mit mindestens 4,5:1; unter
    dem Kalender „Heute geschlossen. Morgen 13–17 Uhr.“ (`closedTodayText`).
  - Rückblick: „Niemand war öfter da als du.“ statt „100 %“
    (`aheadOfText`), keine Kachel ohne Wert, eine einzelne Kachel über die
    ganze Breite.
  - Profil: jeder Abschnitt hat seinen Titel über der Karte; „Abo fehlt?“
    steht mit aktivem Abo am Ende.
  - Start: der Fortschritt zum nächsten Award steht nur noch einmal (bei
    den Awards). News klappen nach dem Lesen ein: `RiderNews` merkt sich
    gelesene Nummern im Cookie `rd_news_read` (nur Nummern, kein Bezug zur
    Person), der Server liefert sie dann gleich als eine Zeile.
  - Abo-Shop: „Shop lädt …“ in der weißen Fläche, bis das Fenster von anny
    steht; darunter immer „Shop im Browser öffnen“.
  - Der Installations-Hinweis kommt erst beim zweiten Besuch.
- **Rechtliches und Hilfe** (08.12.2026): Am Ende des Profils stehen
  „Hilfe“, „Datenschutz“ und „Impressum“ (`riderLinks` in
  `lib/rider-account-text`), auf `/app` unter dem Formular Datenschutz und
  Impressum. Die Seiten liegen auf der Website (`RIDER_LEGAL`). „Hilfe“
  schreibt an die Antwort-Adresse aus den Mail-Einstellungen
  (`riderHelpUrl`: `replyTo`, sonst `fromEmail`, nie eine
  no-reply-Adresse), ohne Adresse geht es zur Website. Die native App
  bekommt dieselben Links über `native/profile` (`links`).
- **App-Konto löschen** (08.12.2026, Aaron: „das löschen beschränkt sich
  auf die in der App gesammelten Daten und nicht das Abo oder vor Ort
  gesammelten Daten“): Taste am Ende des eigenen Profils
  (`RiderAccountDelete`), `POST /api/rider/<token>/auth/delete-account`
  mit `{ confirm: true, password? }` (Passwort nötig, wenn eines gesetzt
  ist), Regeln in `lib/rider-account-delete`.
  - Gelöscht: Anmeldung (Adresse, Passwort, Passkeys, alle Sitzungen, der
    Link bekommt ein neues Token), Push-Abos, Spitzname, Zustimmung zur
    Rangliste, in der App gewähltes Profilbild, Challenge-Fotos und
    Stimmen, Stimmen für die Musik, Zugehörigkeit zur Familie; auf dem
    Gerät der lokale Speicher der App.
  - Bleibt: Abo und Tickets, Kundenkonto, Bändchen, Scans, Starts und
    Besuchstage, Awards, Gutscheine, genutzte Skills, Geschenke, Name,
    Geburtsdatum, Foto von der Kasse. Statistik löschen gibt es nicht
    (Aaron, 20.11.2026).
  - Hängt an der Person nichts von der Anlage (kein Ticket, kein
    Kundenkonto, kein Bändchen), verschwindet die ganze Zeile.
  - Geht die letzte Erwachsene einer Familie, werden auch die App-Daten
    der Kinder ohne eigenen Zugang geleert (Spitzname, Profilbild, Fotos,
    Stimmen) und ihr Link wird neu; sonst könnte sie niemand mehr ändern.
    Die Familie löst sich über `tidyFamily` auf.
  - Danach `/app?konto=geloescht` mit Hinweis. Mit dem Abo lässt sich
    jederzeit ein neuer Zugang einrichten (Mail-Link oder Kasse).
  - Die Sätze stehen einmal in `APP_ACCOUNT_DELETE`; die native App liest
    sie aus `native/profile` (`deleteAccount`, null in der Familienansicht).
- **Anmeldung** auf `/app` seit 20.11.2026 nur per E-Mail (Aaron: Karte und
  Geburtsdatum war schlecht, es soll auch ohne Abo gehen). Siehe Abschnitt
  „Anmeldung per E-Mail“ unten. Ergebnis ist der persönliche Link
  `/app/<token>`; beim ersten Öffnen werden Passkey oder Passwort eingerichtet.
- Fahrer ohne Geburtsdatum oder Kartennummer bekommen den Link an der Kasse:
  Gäste › Kunden App › Fahrer › App-Link (QR-Code und Link zum Kopieren).
- Für neue Kunden gibt es einen festen QR-Code auf `/app` mit A4-Aushang zum
  Drucken (`src/lib/app-poster.ts`, seit 20.11.2026), seit 21.11.2026 unter
  Gäste › Kunden App › Einstellungen › Aushang und Bildschirm.
- `RiderProfile` bündelt die Abo-Tickets einer Person (Vorname, Nachname und
  Geburtsdatum gleich) und trägt Spitzname und Ranglisten-Einwilligung
  (`showInRanking`, ab Werk aus).
- Seiten: Start (Abo mit Gültigkeit, offene Gutscheine, Stufe, Besuchstage,
  Starts, Serie, weitere Ziele), Gutscheine (QR-Code zum Entwerten an der
  Kasse), Profil (Abo und enthaltene Bereiche, Spitzname).
- **Aussteigen** (Statistik löschen) gab es bis 20.11.2026; Aaron hat es
  entfernt („statistik löschen darf es nicht geben“). `Ticket.gamificationOptOut`
  bleibt für frühere Ausstiege; eine neue Anmeldung hebt ihn auf.
- Datenbank-Seite in `src/lib/rider-app.ts`.

## Challenges und Angebote, Etappe 3 (15.11.2026)

- **Challenges** (Gäste › Kunden App › Aktionen; seit 21.11.2026 stehen
  Challenges und Angebote in einem Reiter) haben einen festen
  Zeitraum, eine Kennzahl (Besuchstage, Starts, Wochen in Serie) und optional
  einen Gutschein. Zwei Arten:
  - **Aufgabe erfüllt** (`TASK`): wer die Schwelle im Zeitraum erreicht,
    gewinnt sofort (beim Start am Drehkreuz oder beim Öffnen der App).
  - **Top X** (`TOP_X`): nach dem Endtag gewinnen die Besten. Bei Gleichstand
    auf dem letzten Gewinnerplatz gewinnen alle Gleichauf-Liegenden. Die
    Auswertung läuft genau einmal (`Challenge.settledAt`), ausgelöst vom
    nächsten Start, vom Reiter Aktionen oder von der Kunden-App. Danach
    sind Bedingung und Zeitraum gesperrt.
- Gezählt wird je Person: Tickets mit gemeinsamem App-Profil bilden eine
  Einheit, der Gewinn (`ChallengeAward`) hängt am jüngsten Ticket.
- In der Kunden-App: Reiter Challenges mit eigenem Fortschritt und Rangliste.
  Mit Namen erscheint nur, wer einen Spitznamen gesetzt und der Rangliste
  zugestimmt hat. Alle anderen stehen als „Anonym“ in der Liste.
- **Angebote** (`RiderOffer`, Reiter Aktionen): Titel, Text und optionaler
  Zeitraum. Höchstens drei erscheinen oben auf der Startseite der App.
- Logik in `src/lib/challenge-service.ts` und `src/lib/rider-challenges.ts`,
  Rechenregeln mit Tests in `src/lib/gamification.ts`.

### Foto-Challenges und Abstimmungen (21.11.2026)

Aaron: „challenges erweitern mit abstimmungen“ und „… mit bild upload“. Zwei
weitere Arten, angelegt wie die anderen unter Kunden App › Aktionen:

- **Foto-Challenge** (`PHOTO`): Im Zeitraum lädt jede Person ein Foto hoch
  (`ChallengeEntry`, eines je Person; ein neues ersetzt das alte, dessen
  Stimmen verfallen). Jede Person hat eine Stimme (`ChallengeVote`), nicht fürs
  eigene Foto, bis zum Ende änderbar. Stimmenzahlen erst nach dem Ende; bis
  dahin stehen die Fotos je Person in fester, anderer Reihenfolge. Nach dem
  Endtag gewinnen die `topCount` Fotos mit den meisten Stimmen (Gleichstand
  wie bei Top X, ohne Stimme kein Platz); der Gutschein hängt am jüngsten
  Ticket der Person. Hochladen nur mit Ticket.
- **Abstimmung** (`POLL`): Der Name ist die Frage, dazu 2 bis 6 Antworten
  (`ChallengeOption`). Eine Stimme je Person, bis zum Ende änderbar; das
  Ergebnis sieht, wer abgestimmt hat (alle nach dem Ende). Kein Gutschein.
  Antworten und Art sind ab der ersten Stimme fest.
- Abstimmen nur die angemeldete Person selbst (Eltern nicht für ihre Kinder);
  hochladen auch Eltern für ihr Kind. Am Foto steht für andere der Spitzname
  mit Zustimmung, sonst „Anonym“.
- Fotos verkleinert der Browser auf 1600 px. Die KI (xAI, wie beim Profilbild,
  `checkChallengePhoto` in `profile-photo-check.ts`, Log `[challenge-foto]`)
  lehnt nur Unpassendes ab; fällt sie aus, wird gespeichert. Ablage im
  Blob-Speicher (`challenge-photos/`), ohne Token als Bytes in der DB.
  Ausliefern nur an angemeldete Kunden desselben Kontos
  (`/api/rider/challenge-photo/<id>`).
- Das Personal blendet Fotos im Dialog der Challenge aus oder ein
  (`ChallengeEntry.hidden`): ausgeblendet sieht es nur die Person selbst, es
  zählt nicht.
- Code: `src/lib/challenge-voting.ts` (Laden, Abstimmen, Hochladen),
  `src/lib/challenge-voting-rules.ts` (Regeln mit Tests),
  `src/components/rider/rider-challenge-voting.tsx`.

## Saisonrückblick und Rangliste für Bildschirme, Etappe 4 (15.11.2026)

- **Saisonrückblick** in der Kunden-App (`/app/<token>/rueckblick`, mit
  `?jahr=` auch für das Vorjahr): Besuchstage, Starts mit Rekordtag, längste
  Serie, stärkster Monat, Lieblings-Wochentag, erreichte Stufe und der
  Vergleich „öfter da als x % der Abo-Fahrer“ (nur ab 10 Vergleichswerten
  und ab 50 %). Rechenregel `seasonRecap` in `src/lib/gamification.ts`.
- **Rangliste für einen Bildschirm** (`/rangliste/<token>`): Saison nach
  Besuchstagen und bis zu zwei laufende Top-X-Challenges, lädt alle fünf
  Minuten neu. Ein- und Ausschalten unter Kunden App › Einstellungen › Aushang
  und Bildschirm (`GamificationConfig.displayToken`); nach dem Abschalten gilt der Link
  nicht mehr. Gezeigt wird nur, wer Spitzname und Zustimmung gesetzt hat.
  Alle anderen zählen für die Plätze mit, erscheinen aber nicht.

## Anmeldung an der Kunden-App, Etappe 5 (15.11.2026)

- Der Link `/app/<token>` ist nur noch die **Einladung**. Beim ersten Öffnen
  richtet der Fahrer unter `/app/<token>/einrichten` einen Passkey oder ein
  Passwort (mindestens 8 Zeichen) ein. Danach öffnet der Link allein die App
  nicht mehr, sondern führt zu `/app/<token>/anmelden`.
- **Persönlich und nur bei neuem Konto** (20.11.2026, Aaron: „personalisiert.
  die seite nur funktioniert wenn konto noch nicht aktiv“): Die Seite grüßt
  mit Vornamen, nennt Betrieb und Abo („Dein Ride Abo läuft bis …“,
  `src/lib/rider-setup.ts`). Gehört die Person ohne eigene Adresse schon zu
  einem eingerichteten Zugang (Kind einer Familie, deren Erwachsene sich
  angemeldet haben, oder Person eines Kundenkontos, dessen Adresse einen
  Zugang hat; `riderHolder` in `src/lib/rider-auth.ts`), richtet der Link
  nichts mehr ein: Die Seite sagt, zu wem die Person gehört, und führt zu
  dessen Anmeldung. Auch die Schnittstellen für Passwort und Passkey lehnen
  dann ab (`mayManageCredentials`). Ist man auf dem Gerät schon angemeldet,
  heißt die Karte „Ist Lisa dein Kind?“; bei Volljährigen (Geburtsdatum der
  Person) erscheint sie nicht.
- Sitzung: signiertes Cookie `rider_session` (HMAC mit `AUTH_SECRET`, 180
  Tage, `src/lib/rider-session.ts`). Alle Seiten unter `[token]/(app)` und
  die Profil-Schnittstelle verlangen sie (`requireRider`, `riderApiSession`
  in `src/lib/rider-auth.ts`). Eine Anmeldung hinterlegen darf beim ersten
  Mal jeder mit dem Link, danach nur die angemeldete Person.
- Passkeys liegen in `RiderPasskey` und nutzen dieselben Bausteine wie die
  Admin-Passkeys (`@simplewebauthn`, Einmal-Challenges in `PasskeyChallenge`).
- Schutz: fünf falsche Passwörter sperren die Anmeldung für 15 Minuten, dazu
  die Anfragebremse je IP und je Link.
- **Zugang zurücksetzen** (Passwort vergessen, Handy weg): Gäste ›
  Gamification › Fahrer › App-Link › Zugang zurücksetzen. Löscht Passwort
  und Passkeys, beendet alle Sitzungen (`sessionVersion`) und gibt einen
  neuen Link aus; der alte gilt nicht mehr. Statistik und Gutscheine bleiben.
- **Passwort selbst zurücksetzen** (seit 20.11.2026): Auf `/anmelden` schickt
  „Passwort vergessen?“ einen Link an die Adresse des Zugangs (bestätigte
  Adresse, sonst Kundenkonto, sonst neuestes Ticket; `src/lib/rider-reset.ts`).
  `/app/<token>/neu/<schlüssel>` legt ein neues Passwort oder einen Passkey
  fest und meldet an. Der Schlüssel gilt 60 Minuten und nur einmal (Signatur
  über `sessionVersion` und Passwort-Hash, `src/lib/rider-reset-key.ts`);
  danach enden alle anderen Sitzungen. Höchstens alle 5 Minuten, 5 Mails am Tag.
  Ohne bekannte Adresse bleibt nur die Kasse.
- **Mail-Link meldet an** (seit 20.11.2026): Der Link aus „Link zur App
  schicken“ belegt die Adresse. Gehört sie dem Zugang und ist schon Passwort
  oder Passkey eingerichtet, ist man damit direkt angemeldet
  (`mailLinkSession` + `setRiderCookie`); vorher führte er zur Passwort-Abfrage.
- **Passkey ohne Link** (seit 20.11.2026): Startseite `/app` hat „Mit Passkey
  anmelden“; das Handy bietet die Passkeys der Domain an, der gewählte führt
  zur eigenen App (`/api/rider/passkey/options` und `/login`). Passkeys tragen
  im Handy-Menü den Namen der Person statt „Deine Saison“ (gilt für neue).


## Push und Verlängerungs-Hinweis in der Kunden-App, Etappe 6 (15.11.2026)

- Im Profil der App schaltet der Fahrer **Benachrichtigungen** je Gerät selbst
  ein (Karte `src/components/rider/rider-push.tsx`). Die Karte erscheint nur,
  wenn Web-Push eingerichtet ist (dieselben VAPID-Schlüssel wie für das
  Dashboard). iPhone und iPad brauchen dafür die App auf dem Home-Bildschirm.
- Abos liegen in `RiderPushSubscription`, getrennt von `PushSubscription`:
  Betriebsmeldungen für Mitarbeiter gehen nie an Fahrer. Höchstens 10 Geräte
  je Profil; als Adresse sind nur die Push-Dienste der Browser erlaubt
  (`isPushServiceUrl` in `src/lib/rider-push.ts`).
- Persönlich gesendet wird nur an die betroffene Person bei einem **neuen
  Award** (`notifyAward`, auch ohne Gutschein) oder einem **neuen Gutschein**
  aus einer Challenge (`notifyVoucher`). Der Versand läuft
  neben dem Scan her und hält ihn nicht auf. „Statistik neu berechnen“ vergibt
  keine Gutscheine und meldet deshalb auch nichts.
- Schnittstellen: `/api/rider/<token>/push` (GET, POST, DELETE, nur mit
  Sitzung) und `/api/rider/push/renew` für den Service Worker, wenn der
  Push-Dienst ein Abo austauscht. „Zugang zurücksetzen“ löscht auch die
  Push-Abos des Fahrers.
- **Verlängerungs-Hinweis**: Das Dashboard der App zeigt in den letzten 30
  Tagen der Laufzeit und nach dem Ablauf eine Karte mit dem Enddatum
  (`renewalHint` in `src/lib/gamification.ts`). Es geht keine Nachricht raus.

### Challenge-Ende mit Uhrzeit (22.11.2026)

Aaron zur Nikolaus-Foto-Challenge am 6.12.: „bis 18 uhr“. Eine Challenge kann
jetzt am Endtag zu einer Uhrzeit enden (`Challenge.endTime`, "HH:MM",
Europe/Berlin; leer = Mitternacht, Feld „Ende um“ im Dialog). Ab dieser Zeit
gilt sie als beendet (`challengeOver`/`challengePhase` in `gamification.ts`):
kein Hochladen und Abstimmen mehr, Stimmen sichtbar, und Top X/Foto werden beim
nächsten Aufruf der App oder Verwaltung bzw. beim nächsten Start ausgewertet.
Die App zeigt „heute bis 18 Uhr“, der Push „Am 06.12. bis 18 Uhr“.

### News in der Kunden-App (22.11.2026)

Aaron: „sowas wie neue öffnungszeiten als news abschnitt und nicht angebote“. News sind Mitteilungen (geänderte Öffnungszeiten, wetterbedingt geschlossen) und stehen getrennt von den Angeboten.

- Daten: `RiderOffer.kind` = `OFFER` oder `NEWS` (Migration `20261122130000_rider_news`). News teilen Zeitraum, „Für“ (Ride/Beach/beide) und Push mit den Angeboten; die Art wird nur beim Anlegen gesetzt.
- Verwaltung: Kunden App › Aktionen, Karte „News“ ganz oben (`OffersCard kind="NEWS"`). Neue News gelten ab Werk für beide Pässe.
- App: ganz oben auf der Startseite unter dem Kopf, höchstens drei, die neueste zuerst (`loadRiderOffers(…, "NEWS")`, Klasse `.rd-news`).
- Push: Titel der News ohne „Neues Angebot:“ und ohne „Gilt bis“; sonst gelten die Regeln unten (einmalig, 9–21 Uhr, nie bei „TEST:“).

### Push bei neuen Angeboten und Challenges (20.11.2026)

- Aaron: „bei neuen angeboten, challenges soll eine push nachricht an die
  kunden gehen“. Beim Anlegen in Kunden App › Angebote bzw. Challenges gibt es
  den Schalter **Push an Kunden senden** (bei neuen Einträgen an) mit Vorschau
  der Nachricht und der Zahl erreichbarer Kunden und Geräte.
- Gesendet wird **einmal** je Eintrag (`pushPlanned`, `pushedAt`, `pushSent`
  an `RiderOffer` und `Challenge`), an jedes Gerät mit eingeschalteten
  Benachrichtigungen. Bearbeiten meldet nichts erneut; ein noch nicht
  gesendeter Push lässt sich im Dialog wieder abschalten.
- Nie gesendet: Titel mit „TEST:“, ausgeschaltete Einträge, abgelaufene
  Zeiträume, Konten mit ausgeschalteter Kunden-App, ohne VAPID-Keys (lokal).
- Zeitpunkt: Angebot, sobald es in der App sichtbar ist („Sichtbar ab“),
  Challenge sofort (sie erscheint schon vor dem Start). Nur 9 bis 21 Uhr
  Berlin; sonst übernimmt der 5-Minuten-Cron (`runAnnouncementTick`) am
  Morgen. Ein ausgeschalteter Eintrag mit Push-Plan meldet sich beim
  Einschalten.
- Code: Regeln und Texte `src/lib/rider-announce-rules.ts` (mit Tests),
  Versand `src/lib/rider-announce.ts`; der Eintrag wird vor dem Senden als
  gesendet markiert, damit Speichern und Cron nie doppelt melden.


## Tagesgäste in der Kunden-App und Abo-Rechner, Etappe 7 (15.11.2026)

- Ausgangslage 2026: 3.643 Wakeboard-Tagestickets, davon 3.066 ohne Namen an
  der Kasse verkauft. Eine E-Mail-Adresse gibt es nur bei rund 165 Gästen aus
  der Online-Buchung.
- Entscheidung von Aaron (15.11.2026): Tagesgäste kommen **nur über die
  E-Mail-Adresse am Ticket** in die App. Die zuerst gebauten Wege „Ticket
  selbst scannen“ und „QR-Code an der Kasse“ sind wieder entfernt.
- Einstellungen (Gäste › Kunden App › Einstellungen): „Tagestickets in der
  App“ wählt die Ticket-Typen, optional mit Preis; dazu der Preis je Abo
  (`GamificationConfig.dayServiceIds`, `servicePrices`, `subscriptionPrices`).
  Ab Werk ist nichts gewählt.
- Woher die Adresse kommt (`Ticket.email`):
  - aus der Online-Buchung,
  - am **Shop-Monitor**: im Ticket unter dem Namen („E-Mail hinzufügen“,
    Bereich Person) und beim Verkauf als freiwilliges Feld,
  - im **Backend**: Ticket bearbeiten, oder Gamification › Fahrer, Karte
    „Tagesgäste“ (Code scannen und Adresse eintragen, Liste aller Adressen der
    Saison mit Ändern und Entfernen, Schnittstelle
    `/api/gamification/day-guests`).
- Weg in die App (`src/lib/day-guest.ts`):
  - Der Gast gibt auf `/app` seine Adresse ein (`/api/rider/mail-link`). Die
    Antwort ist immer dieselbe, damit niemand Adressen abfragen kann.
  - Steht die Adresse an einem Tagesticket dieser Saison, geht eine Mail mit
    Link `/app/mail/<schlüssel>` an genau diese Adresse (Konto, Adresse und
    Ablauf mit HMAC signiert, 48 Stunden gültig). Höchstens eine Mail in
    10 Minuten und fünf am Tag je Adresse; jede steht im Mail-Protokoll
    (`EmailSend`). Voraussetzung ist der eingerichtete E-Mail-Versand.
  - Erst beim Öffnen des Links kommen alle Tagestickets der Adresse in ein
    Profil, dann geht es wie beim Abo zum Einrichten von Passkey oder
    Passwort. Gibt es zu der Adresse schon ein Profil (auch eines Abos), wird
    dieses genutzt.
  - Spätere Tickets mit derselben Adresse zählen von selbst mit: beim Scan am
    Start-Gerät, wenn die Kasse die Adresse einträgt und beim Öffnen der App
    (`adoptDayTickets`). Wer ausgestiegen ist, wird dabei nicht wieder
    aufgenommen; das geht nur über einen neuen Link.
  - Ändert die Kasse die Adresse eines Tickets, verlässt es das Profil der
    alten Adresse (`dayTicketEmailChanged`), etwa nach einem Tippfehler.
- Gezählt wird erst, wenn der Gast den Link geöffnet hat. Jeder Tag mit
  Tagesticket ist ein Besuchstag; Starts kommen aus den Scans am Start-Gerät,
  ohne Scan zählt ein Start (`syncDayTicketStat`), weil nicht jede Bahn ein
  Drehkreuz hat. Eine Buchung für mehrere Personen zählt als ein Besuchstag,
  die Starts aller Tickets werden addiert.
- Meilensteine gelten je Person: alle Tickets eines Profils zählen zusammen
  (`awardMilestones`). Das betrifft auch Abo-Fahrer mit zwei Tickets.
- **Abo-Rechner**: Gäste ohne Abo sehen ab dem dritten Besuch „Deine Besuche
  dieser Saison haben … gekostet, das Abo … kostet …“ (`aboCalculation`).
  Je Tag zählt das teuerste Ticket. Er erscheint nur, wenn für jedes Ticket
  und mindestens ein Abo ein Preis hinterlegt ist. Verglichen wird mit dem
  günstigsten Abo.
- Noch offen: Tagesgäste erscheinen nicht in der Auswertung der Verwaltung.

## Familie in der Kunden-App, Etappe 8 (15.11.2026)

- Wunsch von Aaron: Die App muss auch als Familie gehen, Kinder ohne eigenen
  Login, Ehepartner geteilt.
- Eine Familie (`RiderFamily`) bündelt Profile eines Kontos
  (`RiderProfile.familyId`, `familyAdult`). Gezählt wird weiter **je Person**:
  Statistik, Meilensteine, Challenges und Gutscheine gehören dem Mitglied.
  Regeln in `src/lib/rider-family.ts`, höchstens 10 Mitglieder.
- **Erwachsene** haben einen eigenen Zugang, sehen alle Mitglieder und
  wechseln oben auf jeder Seite zwischen ihnen. Beim Partner sehen sie Abo,
  Statistik und Gutscheine; Einstellungen und Zugang ändert jeder nur selbst.
- **Kinder** brauchen keinen eigenen Zugang. Erwachsene ändern Spitznamen und
  Ranglisten-Einwilligung des Kindes, sonst nichts. Bekommt ein Kind einen
  Gutschein, erfahren es auch die Erwachsenen per Push.
- Kind hinzufügen: an der Kasse per App-Code (siehe „Abo an der Kasse mit der
  App verknüpfen“), oder die Eltern öffnen angemeldet den persönlichen Link
  des Kindes von der Kasse und wählen „Zu meiner Familie hinzufügen“. Der Weg
  mit Kartennummer und Geburtsdatum ist seit 20.11.2026 weg (Aaron: „geht
  nicht“). Kinder mit eigener Adresse kommen per Bestätigungslink (Etappe 4b).
- Erwachsene einladen: Profil › Familie › „Per E-Mail einladen“ (siehe
  „Per E-Mail in App und Familie einladen“) oder „Stattdessen Link teilen“:
  Link `/app/familie/<schlüssel>` (HMAC, 7 Tage), die Person meldet sich mit
  ihrem eigenen Zugang an und tritt bei.
- Jeder kann die Familie im Profil verlassen, Erwachsene können Kinder
  entfernen. Ohne Erwachsene oder mit nur einem Mitglied löst sich die
  Familie auf (`tidyFamily`).
- Zugriff: `riderRelation` in `src/lib/rider-auth.ts` ("self", "manage",
  "view"). Seiten erlauben alle drei, `riderApiManage` Eltern und die Person
  selbst, `riderApiSession` nur die Person selbst (Zugang, Push, Löschen).
- Noch offen: Die Verwaltung zeigt Familien nicht an.


## Kunden-App lokal und schnell (16.11.2026)

- Seiten angemeldeter Fahrer liegen im Service-Worker-Cache
  `emp-rider-<Version>` (`public/sw.js`): die App öffnet sofort mit dem
  letzten Stand, auch ohne Netz (Gutschein-QR an der Kasse). Der Server
  bleibt führend: der Service Worker erneuert die Seite im Hintergrund,
  `RiderSync` (`src/components/rider/rider-sync.tsx`) holt frische Daten,
  wenn die Seite älter als 15 s ist, nach 60 s im Hintergrund und wenn das
  Netz zurückkommt.
- Datenschutz: höchstens 40 Seiten, höchstens 14 Tage alt. Abmelden,
  Anmelden und Familienänderungen löschen den Cache
  (`src/lib/rider-local.ts`); leitet der Server zur Anmeldung um, fliegen
  die Seiten dieses Fahrers raus. Neue Service-Worker-Version leert ihn.
- Tabs und Gutscheine werden samt Daten vorab geladen; sonst zeigt
  `loading.tsx` sofort einen Platzhalter.
- Logo-Animation „RIDE PASS“ beim Start (`rider-intro.tsx`), gut 1 s,
  einmal je Sitzung, entfällt bei „Bewegung reduzieren“.

## Menü und Modulaufteilung (11.11.2026)

- Sieben Bereiche mit je drei bis sechs Modulen: Übersicht (Dashboard,
  Live-Monitor, Auswertung), Gäste, Angebot (inkl. Monitore), Zutritt
  (Scanner, Scan-Historie, Schließanlage), Kameras & Sicherheit (Überwachung,
  Kameras, Kontrollzentrum, Personen, Fahrzeuge), Gebäude & Technik,
  Verwaltung (Mitarbeiter, E-Mail, Einstellungen).
- Suche „Modul suchen“ oben in der Seitenleiste, Logik in
  `src/lib/nav-search.ts` (Umlaute egal, Wortanfänge, Stichworte je Eintrag
  in `nav-config.ts`).

## Update-Hinweis nach Deployments (13.11.2026)

- Jeder Build bekommt eine Kennung (`NEXT_PUBLIC_BUILD_ID` = Vercel-Deployment-ID, sonst Commit; `next.config.ts`). `/api/version` liefert die des laufenden Deployments, öffentlich und ungecacht.
- `src/components/layout/update-prompt.tsx` (Root-Layout) vergleicht beim Zurückholen in den Vordergrund, bei Fokus, nach Wiederverbinden und alle 5 Min. Weicht die Kennung ab: Dialog „Neue Version verfügbar“ mit „Jetzt aktualisieren“ / „Später“ (30 Min Pause), nie über einer schon offenen Ebene.
- Kiosk-Seiten (`/monitor/`, `/resource-monitor/`, `/scanner/`, `/checkin/`) fragen nicht, sondern laden neu, sobald 1 Min niemand getippt hat.
- Aktualisieren holt den neuen Service Worker (`SKIP_WAITING`) und lädt neu. Das hilft vor allem der installierten PWA auf iOS, die sonst beim Zurückholen den alten Stand weiterzeigt. Ein Schleifenschutz verhindert erneutes Laden für dieselbe Version innerhalb von 10 Min.
- Lokal und in der CI ist die Kennung `dev`, dort erscheint der Hinweis nie.

## MCP-Schnittstelle für KI-Assistenten (PR #100, 10.11.2026)

- `POST /api/mcp`: Claude und andere KI-Clients fragen EMP-Access ab und
  schalten je nach Token-Stufe Raumgeräte. Details in `docs/mcp.md`.
- Eigene MCP-Tokens unter Einstellungen → MCP-Schnittstelle, Stufen
  `read`, `operate`, `access`. `access` (Türen, Tore, Schlösser,
  Drehkreuze, Sirene) ist noch nicht freigeschaltet. Netzwerkänderungen
  gibt es auf keiner Stufe.
- Hub-Werkzeuge laufen als Hub-Task `AGENT_TOOL` mit eigener Freigabeliste
  auf dem Hub; schaltende Aufrufe meldet die Cloud in Telegram.

## Vereinsportal (PR #94, #96, 08.11.2026)

- Jeder Verein bekommt einen geheimen Link `/verein/<token>`, ohne Passwort.
  Backoffice unter Vereine · Buchungen: Portal einrichten,
  Monatsabrechnung, CSV, „abgerechnet“ mit Rechnungsnummer.
- Eine Buchung erzeugt einen ANNY-Blocker (`SlotBlock`, Grund „Verein
  <Name>“), ein Zeitfenster-Ticket für den Zutritt und eine
  `VereinSlotBooking` mit Preis-Schnappschuss. Preis pro Slot je Verein und
  Service (`VereinBookableService`).
- Zugang (DoorBird-Tor, Tür per Shelly) gilt nur im Slot plus Vor- und
  Nachbereitung (`portalLeadMinutes`/`portalTrailMinutes`, Standard 30/30).
  Taste „Öffnen“ im Portal; das Tor öffnet über den Hub-Task `DOORBIRD_OPEN`.
- Storno durch den Verein bis `portalCancelHours` (48 h) vorher, danach nur
  im Backoffice. Stornierte Buchungen werden nicht berechnet.
- Wunschzeit-Anfragen: Ohne freien Slot fragt der Verein eine Zeit an
  (Status `REQUESTED`). Freigabe im Backoffice (Karte „Anfragen“) oder per
  Telegram-Taste (`vreq:ok|no:<id>`); beides läuft über
  `finalizeVereinBooking`.
- „Gebucht von“ ist Pflicht, „Bemerkung“ für Teilnehmer und Hinweise.
- Slot-Logik geteilt in `src/lib/service-slots.ts` und
  `src/lib/slot-blocks.ts`.
- Seit 22.11.2026 (Little Bro für die Cable Crew): je freigegebenem Service
  „Bei Tageslicht buchbar“ (`VereinBookableService.daylight`). Dann bietet das
  Portal eigene Slots von der ersten vollen Stunde nach Sonnenaufgang bis
  Sonnenuntergang (Konto-Standort, `src/lib/verein-daylight.ts`), auch wenn
  anny an dem Tag keine Zeiten hat. Belegt ist, was sich überschneidet: alle
  Buchungen und Sperren der anny-Ressource (`fetchAnnyResourceBusy`), Sperren
  und Vereinsbuchungen in EMP. Ist anny nicht erreichbar, bietet das Portal
  nichts an. Seit 22.11.2026 zählen auch Kurse und Mieten auf Nachbar-
  Ressourcen derselben Anlage (Unterprofile mit gleicher Anlage, z. B.
  Anfängerkurse und Ferienkurs am Übungslift), live aus anny plus Tickets für
  mehrtägige Kurse, jeweils nur in den Zeiten des Unterprofils
  (`src/lib/verein-related-bookings.ts`, Tests).
- „Für wen“ (`bookedFor`) ist bei Buchung und Anfrage Pflicht und steht in
  Backoffice, Telegram und CSV.
- Inklusivmiete (22.11.2026, Aaron): je freigegebenem Service schaltbar
  (`VereinBookableService.inclusive`). Dann wählt der Verein im Buchungsblatt
  „Miete“ (Preis laut Freigabe) oder „Inklusiv“ (0 €, Vorstand, Trainer und
  Familie 1. Grades über die Jahrespauschale). Standard ist jedes Mal Miete.
  Die Buchung merkt sich `VereinSlotBooking.inclusive`; Backoffice, Telegram,
  MCP und CSV (Spalte „Art“) zeigen es. Setzt das Backoffice beim Freigeben
  einer inklusiven Anfrage einen Preis, ist sie keine Inklusivmiete mehr.
  Preisregel: `bookingPrice` in `src/lib/verein-portal-rules.ts`.
- Optik: eigener Wurzelrahmen `src/app/(verein)` im Look der Kunden-App
  (siehe docs/design-regeln.md, Abschnitt 20).

## Räume-Seite (PR #44–#50, #63, #67)

- Tabs je Raum, Lagebild, Tab „Ohne Raum“; Ansicht in der URL
  `?raum=<id>|ohne-raum`.
- Widgets: Klima, Beleuchtung, Beschallung, Überwachung, Ereignisse,
  Betriebszeit, Regeln & Abläufe, Mähroboter, Bewässerung.
- Klimaverlauf: Tabelle `ClimateSample`, Fühler im LAN liest der Hub
  (`hub/src/climate.ts`), H&T-Fühler kommen per Webhook
  `/api/climate/report`; Seite `/raeume/klima`.
- Szenen = `RoomRule` mit Auslöser `MANUAL`; Klima übersteuern mit Ablauf
  über `RoomClimate.overrideC/overrideUntil`.
- Klimaregelung je Raum (`src/lib/room-climate.ts`, Cron alle 5 min):
  Hysterese, Absenkung, Vorheizen und Nachlauf um die Betriebszeit,
  Shelly-Abschaltung nach 15 min ohne Bestätigung, Heizung aus bei altem
  Fühlerwert.
- Hue: Geräte vom Typ `HUE_LIGHT`, Schaltbefehle als Hub-Task `HUE_SET`.
  Gruppen (`hueLightId` = `g<id>`) schalten über `/groups/<id>/action`.
  Der Hub meldet gekoppelte Lampen und Gruppen alle 10 min an die Cloud
  (`/api/hub/hue-sync`, zunächst ohne Raum).
- Platzhalter in Durchsagen: `{uhrzeit}`, `{oeffnung}`, `{schluss}`,
  `{minuten}`.

## Wer arbeitet gerade (PR #76, #90)

Die Cloud liest den Live-Monitor von emp-control, der Hub fragt alle 60 s
`/api/hub/staff` und cacht es in `hub/.cache/staff.json`. Zentrale-Kachel
„Im Dienst“, Ansicht `#mitarbeiter`. Sichtungen werden einer Person nur
zugeordnet, wenn es eindeutig ist (Gesichtstreffer, bestätigtes Etikett,
oder genau eine Person eingestempelt).

## Tagesvorschau (PR #85)

`GET /api/hub/day-preview?date=` liefert ANNY-Buchungen des Tages (Gäste,
Slots, Spitzen, Gruppen ab 5, Verleih) und das Wetter von Open-Meteo. Der
Hub schickt sie um 07:30 vor dem Tagesbericht per Telegram, ergänzt um die
Schichten aus emp-control. Telegram: `/heute`, `/morgen`.

## Zentrale-Kachel „KI“ (PR #91)

`hub/src/agent/activity.ts` sammelt in einem Ringpuffer (200 Einträge,
40 Bilder) alles, was der Assistent sendet und empfängt, Werkzeugaufrufe
und Wächter-Bewertungen. API `/api/agent/activity?since=`. Was über
`sendText`/`sendPhoto` geht, landet automatisch dort; anderes mit
`recordActivity()` eintragen.

## Gesperrte Geräte (PR #92)

Netzwerk → Geräte → „Gesperrte Geräte“ (`BlockedNetworkDevice`,
`/api/network/blocked`). Sieht der Scan eine gesperrte MAC, kommt höchstens
alle 6 h eine Telegram-Meldung. Das Sperren selbst passiert in Insight,
siehe [Netzwerk](netzwerk.md#insight-fallstricke).

## Lieferdienst-Erkennung (PR #23, #24, #32)

Erkennung von DHL, UPS, GLS, DPD, Hermes und Amazon an der Aufschrift der
Transporter an der Einfahrt. Pro Kamera Modus Aus / Melden / Tor öffnen,
Zeitfenster standardmäßig Mo–Sa 07–20 Uhr. Regelaktion „Kamera steuern“
(Preset, Tracking, Rückkehr), Auslöser auch „Klingel (DoorBird)“.

### Tor öffnen beim Klingeln (02.12.2026)

Aaron: „Das DHL- und Deutsche-Post-Auto soll automatisch erkannt werden und
das Tor aufgehen.“ Kameras › Kamera bearbeiten › Lieferdienste:

- „Erkennen und Tor öffnen“ zeigt „Tor öffnen für“ (Marken als Chips; wer
  umstellt, beginnt mit DHL / Deutsche Post) und „Erst beim Klingeln öffnen“
  (Standard an). Andere erkannte Marken werden nur gemeldet.
- Erkannt wird an der Aufschrift (2 Bilder) oder an Aufschrift auf 1 Bild
  plus gemerktem Kennzeichen; das gemerkte Kennzeichen allein reicht nach 2
  früheren Besuchen, aber nur mit Klingel.
- Mit Klingel: Treffer wird 3 Minuten gemerkt, die Klingel an der DoorBird
  öffnet das Tor. Ohne Klingel: sichere Aufschrift öffnet sofort.
- Jede Öffnung: Push (ersetzt „Es hat geklingelt“), Sichtung unter
  Fahrzeuge mit „Tor geöffnet“, Geräte-Protokoll (Quelle „lieferdienst“),
  Telegram-Foto „Tor automatisch geöffnet“ ohne Knopf, Hub-Log.
- Code: `hub/src/delivery.ts`, `delivery-gate-rules.ts`, `doorbell-bus.ts`,
  `src/app/api/hub/delivery-gate`, `src/lib/delivery-gate.ts`,
  `src/lib/delivery-brands.ts`.

## Klingel-Push (DoorBird)

Klingelt jemand an einer DoorBird, geht sofort ein Web-Push an alle
PWA-Geräte des Accounts („🔔 Es hat geklingelt“). Auslöser ist die
DOORBELL-Meldung des Hubs an `/api/hub/camera-events` (Hub liest die
DoorBird per `monitor.cgi`), an der DoorBird selbst ist nichts
einzurichten. Antippen öffnet `/?doorbird=<cameraId>`, die Tor-Ansicht im
Dashboard mit Livebild und Öffnen-Knopf. Meldungen älter als 2 Minuten
werden nicht mehr gepusht. Parallel bleibt das Telegram-Foto mit „Tor
öffnen“ (`/api/hub/doorbird-gate`). Code: `src/lib/doorbell-push.ts`.

## Kunden-App: Standort, Restlaufzeit und Abo-Shop (20.11.2026)

- Kopf der Startseite zeigt den Standort „Tuttenbrocksee“ (`RIDER_LOCATION`
  in `src/lib/rider-shop.ts`).
- Karte „Dein Abo“ mit den restlichen Tagen (Kalendertage Berlin bis zum
  Enddatum, `aboStatus`). In den letzten 30 Tagen gelb umrandet mit Knopf
  „Abo verlängern“. Ersetzt die Karte aus Etappe 6 („Sprich uns an der
  Kasse an“).
- Abgelaufen, gesperrt oder kein Abo: Karte mit Knopf zu `/app/<token>/abos`.
  Dort steckt der anny-Shop als offizielles Widget (`<a-organization-page>`
  von `cdn.anny.co`, Organisation `tuttenbrocksee`, Liste „Abonnements“),
  dasselbe wie auf tuttenbrocksee.com/shop. Buchen und Bezahlen laufen bei
  anny; das neue Abo kommt wie gewohnt über den ANNY-Sync.
- CSP in `next.config.ts` erlaubt dafür `cdn.anny.co` (Skript, Stil, Schrift)
  und Frames von `embed.anny.co`/`anny.co`.
- Karte „Auslastung jetzt“ (`src/lib/rider-occupancy.ts`): verschiedene Fahrer
  und Starts an Start-Geräten (`countsAsStart`) in der letzten Stunde, nur als
  Summen. Stufen nach Fahrern: 0 „Gerade ruhig“, 1–9 „Freie Bahn“, 10–24
  „Gut besucht“, ab 25 „Viel los“. Grenzen je Mandant unter Kunden App ›
  Einstellungen (`GamificationConfig.occupancyMediumFrom/HighFrom`), gelten
  auch für das Badge an der Lift-Kachel unter „Jetzt“ im Dashboard.
  „Viel los“ soll selten erscheinen (rund 5 % der Betriebszeit), damit niemand
  wegbleibt (Aaron, 21.11.2026; Daten 21.08.–15.11.2026: Median 7, 90 % bis 18,
  Spitze 38 Fahrer je 60 Min). Ohne Start-Gerät bleibt die Karte weg.
- Karte „Strandbad jetzt“ (`src/lib/beach-occupancy.ts`): geschätzte Gäste vor
  Ort = erfolgreiche Eintritte der letzten 3 h an den Eingangs-Drehkreuzen
  (Bereich mit „Strandbad“ im Namen) × Faktor 3, weil die Tageskasse nicht
  übers Drehkreuz geht (Aaron, 21.11.2026: Top-Tage 3000 Gäste, 2/3
  Tageskasse). Stufen „Viel Platz“ / „Gut besucht“ ab 600 / „Viel los“ ab
  1200 (20 % / 40 % der 3000 Plätze), in der App ohne Zahl, Balken zur
  Kapazität. Erscheint nur an Tagen mit Eintritten. Einstellbar unter Kunden
  App › Einstellungen; Badge an der Drehkreuz-Karte, wenn „Strandbad“ gewählt.

## Anmeldung per E-Mail, auch ohne Abo (20.11.2026)

- `/app` fragt nur die E-Mail-Adresse ab (`api/rider/mail-link`, Antwort immer
  gleich). `requestAppLink` in `src/lib/rider-onboarding.ts` schickt den Link
  `/app/mail/<schlüssel>` (signiert, 48 Stunden) an das Konto, in dem die
  Adresse an einem Profil, Abo oder Tagesticket bekannt ist. Ist sie nirgends
  bekannt, geht die Mail an das einzige Konto mit eingeschalteter Kunden App.
  Höchstens alle 10 Minuten und 5 Mal am Tag je Adresse.
- Nach dem Klick: Gibt es Abos mit dieser Adresse, die in keinem Profil
  hängen, zeigt `/app/willkommen/<schlüssel>` sie zur Auswahl (ein laufendes
  Abo ist vorgewählt). `api/rider/onboarding` ordnet nur Abos mit genau dieser
  Adresse zu, dazu ältere Abo-Tickets derselben Person und Tagestickets der
  Adresse. Ohne Auswahl oder ohne gefundenes Abo geht es ohne Abo weiter.
- `RiderProfile.email` hält die bestätigte Adresse. Ein Profil mit Adresse
  gilt auch ohne Ticket (`loadRider`, `findRiderAuthProfile`, `sessionRider`);
  die App zeigt dann „Du hast noch kein Abo“ mit dem Abo-Shop.
- Die Mail (`src/lib/rider-mail-template.ts`) hat seit 20.11.2026 den Look der
  App (dunkel, Petrol, Gelb, kursive Versalien), Aaron: „im gleichen look sexy“.
- Der alte Weg mit Kartennummer und Geburtsdatum (`api/rider/login`) ist
  entfernt. Der persönliche Link von der Kasse bleibt.
- Offen: Profile ohne Ticket erscheinen nicht in der Liste Kunden App ›
  Fahrer. Ein später gekauftes Abo holt der Kunde, indem er sich erneut per
  Mail-Link anmeldet und es auswählt. (Seit Etappe 4a gilt das nur noch für
  Adressen ohne Kundenkonto, siehe unten.)

## Einladung zur App bei neuem anny-Abo (20.11.2026)

Aaron: „wenn ein neues abo gebucht wird über anny soll er eine einladungsmail
zur app bekommen“.

- Der anny-Abgleich meldet jedes neu angelegte Abo-Ticket an
  `sendAboInvites` (`src/lib/rider-invite.ts`), nach dem Zuordnen der
  Personen. Die Mail `riderInviteMail` hat den Look der Anmelde-Mail, der
  Link ist der Anmelde-Link `/app/mail/<schlüssel>`, hier 7 Tage gültig.
- Eine Mail geht nur, wenn das Abo gültig ist und höchstens 7 Tage vorher
  begonnen hat (künftiger Beginn zählt), die Adresse kein anderes Abo hat
  (Bestandskunde, Verlängerung, Reepay), unter der Adresse noch niemand in der
  App ist, die Adresse die Einladung noch nie bekommen hat (`EmailSend` mit
  Betreff „Dein Abo ist in der App“, Status SENT) und Kunden-App und
  Mailversand eingeschaltet sind. Abo-Arten wie in der App
  (`GamificationConfig.subscriptionIds`). Höchstens 25 Mails je Lauf, eine je
  Adresse (Familienkonto bekommt eine Mail, „Wer bist du?“ beim Öffnen).
- Links aus dem Hintergrund nehmen `AUTH_URL`, `NEXTAUTH_URL` oder
  `VERCEL_PROJECT_PRODUCTION_URL`; ohne alle drei geht keine Mail.
- Schalter unter Kunden App › Einstellungen, Karte „Einladung zur App“
  (Aaron: „beides im backend aktivieren und deaktivieren“):
  „Bei neuem Abo aus anny“ (`GamificationConfig.inviteNewAbos`, Standard an)
  und „An Bestandskunden“ (`inviteExistingAbos`, Standard aus, Einschalten
  mit Rückfrage und Anzahl). Bestandskunden = laufende Abos (VALID/PAUSED,
  nicht abgelaufen), Adresse nicht in der App, noch keine Einladung; Versand
  über `runInviteTick` im Cron tick-5min, 10 Mails je Lauf, 9–20 Uhr Berlin.
  Nach 3 Fehlversuchen an eine Adresse wird sie ausgelassen.
- Einzeln einladen (Aaron: „kunden einzeln individuell zur kunden app
  einladen können“): Abos › Kundenkonten › Konto öffnen, Abschnitt
  „Kunden-App“ mit Stand (wer schon in der App ist, zuletzt eingeladen am)
  und Taste „Zur App einladen“ bzw. „Erneut einladen“. `POST
  /api/customers/[id]/invite` → `inviteCustomer`, nur Admins, unabhängig von
  den beiden Schaltern; dieselbe Adresse höchstens alle 5 Minuten.

## Abos über die E-Mail, Familienkonten, Etappe 1 (20.11.2026)

Aaron, 20.11.2026: Abos aus dem eigenen System und aus anny werden immer über
die E-Mail-Adresse gespeichert, Familienkonten sauber. Plan in vier Etappen:
Kundenkonto je E-Mail mit Personen (Variante B). Etappe 1 ändert keine
Bestandsdaten.

- E-Mail-Pflicht (`src/lib/abo-email.ts`): neue Abos brauchen eine Adresse
  (`POST /api/tickets`, Shop-Monitor), bei einem Abo lässt sie sich ändern,
  aber nicht entfernen (`PUT /api/tickets/[id]`, Shop-Monitor). Ältere Abos
  ohne Adresse bleiben bearbeitbar. Die Dialoge markieren das Feld.
- Abos › „Abos ohne E-Mail“ (`src/lib/abos-without-email.ts`): laufende Abos
  ohne Adresse mit Herkunft (Reepay-Import, manuell). Vorschlag, wenn andere
  Tickets mit gleichem Vor- und Nachnamen genau eine Adresse tragen.
  Eintragen über `PATCH /api/tickets/[id]/email` (ändert nur die Adresse).
- Familienkonten in anny: ein Konto je E-Mail; Name und Geburtsdatum des
  Kontoinhabers stehen auf jedem Abo des Kontos. Deshalb:
  - Abos mit gleichem Namen und Geburtsdatum kommen nur automatisch ins
    selbe Profil, wenn alle nacheinander laufen (höchstens 31 Tage
    Überschneidung, `samePersonAbos` in `src/lib/abo-person.ts`). Laufen zwei
    gleichzeitig, ist es ein Familienkonto: dann kommt nichts automatisch mit,
    der Kunde wählt seine Abos selbst. Gilt für `ensureRiderProfile` und
    `completeOnboarding`.
  - Karte und Foto erben (`choosePredecessor` in
    `src/lib/ticket-predecessor.ts`, ANNY-Sync und Kartenhinweis): läuft unter
    der Adresse ein Abo einer anderen Art, kommen nur beendete Tickets
    derselben Art in Frage. Verschiedene Karten zur selben Zeit heißen zwei
    Personen: nichts erben, die Kasse vergibt die Karte. Ersatzkarten
    nacheinander: die neueste gilt.
- Nächste Etappen: Kundenkonto (`Customer`) und Personen mit eigenem Namen
  und Geburtsdatum samt Übernahme der Bestandsdaten (2), Kasse und
  Verwaltung (3), Kunden-App mit Familie aus dem Konto (4).

## Kundenkonto und Personen, Etappe 2 (20.11.2026)

- Tabelle `Customer`: eine E-Mail-Adresse je Mandant (klein geschrieben,
  eindeutig), Name des Kontoinhabers, anny-Kundennummern. `Ticket.customerId`
  zeigt bei Abos auf das Konto der Adresse am Ticket. Tagestickets bekommen
  kein Konto, sie finden ihr Profil weiter über die Adresse.
- Person = `RiderProfile` mit `customerId`, `firstName`, `lastName`,
  `birthDate`. `Ticket.riderProfileId` sagt, wer mit dem Abo fährt; NULL bei
  einem Abo mit Konto heißt „Fahrer offen“. Der anny-Sync schreibt Namen nur
  ans Ticket, nie an die Person.
- Regeln (`planPersons` in `src/lib/customer-person.ts`): bestehende
  Zuordnungen bleiben; Kids-Abo mit Geburtsdatum ab 18 (`KIDS_MAX_AGE`,
  Annahme) bleibt offen; gleiche Daten, nacheinander laufend = dieselbe
  Person; ein zweites Fahr-Abo (Ride, Ride + Gear, Kids, `aboCategory`) zur
  selben Zeit bleibt offen; Beach und Aqua darf dieselbe Person nebenher
  haben; gekündigte oder vorzeitig ungültige Abos zählen dabei nicht. Ein
  Profil ohne Daten und Abo (App per E-Mail) übernimmt die erste neue Person.
- Schreibwege (`src/lib/customers.ts`): anny-Sync (`customerFor`, Konto folgt
  einer Adressänderung über die anny-Kundennummer), `POST/PUT
  /api/tickets`, `PATCH /api/tickets/[id]/email`, Shop-Monitor. Der Cron
  `tick-5min` (Job `customers`) holt Abos mit Adresse ohne Konto nach, bis
  400 je Lauf. Ein Lauf je Konto zugleich (`pg_advisory_xact_lock`).
- Kunden-App: Die Anmeldung mit der Adresse eines Kontos landet beim
  Kontoinhaber (`holderPersonForEmail`, `pickHolder`). Neue Profile bekommen
  das Konto der Adresse, `ensureRiderProfile` legt die Person mit den Daten
  vom Abo an (nicht beim Kids-Abo mit Eltern-Daten).
- Probelauf auf einer Kopie der Bestandsdaten (20.11.2026): 153 Konten,
  160 Abos zugeordnet, 148 Personen neu. Von 197 laufenden Abos haben 140 eine
  Person, 9 stehen auf „Fahrer offen“ (6 Kids-Abos mit Eltern-Daten, 3
  Ride-Abos neben einem Kids-Abo mit denselben Daten), 48 haben keine Adresse.
- Noch nicht: Anzeige und Auswahl der Person an Kasse und im Backend,
  Kundenkonten-Seite, Familie aus dem Konto (Etappen 3 und 4).

## Fahrer an Kasse, Scanner und Backend, Etappe 3a (20.11.2026)

- Anzeige: Shop-Monitor (Liste, Scan), Scanner-Pi und Ticket-Liste im Backend
  zeigen bei Abos Name und Geburtsdatum der Person, die damit fährt
  (`riderView` in `src/lib/customer-person.ts`), nicht die Daten am Ticket
  (bei anny die des Kontoinhabers). Der Bearbeiten-Dialog im Backend ändert
  weiter die Daten am Ticket.
- „Fahrer offen“ (Abo mit Konto, ohne Person): Badge an Ticket-Karte und
  Ticket-Liste, Hinweis im Ticket-Overlay mit „Eintragen“. Neue Daten im
  Personen-Formular ordnen das Abo einer Person des Kontos mit genau diesen
  Daten zu oder legen sie an (`assignRider`). Unveränderte Daten (etwa beim
  Nachtragen der E-Mail) ordnen nichts zu.
- Karte ausgeben nur mit Fahrer: `PUT /api/checkin/public/[token]/update`
  lehnt eine neue RFID bei „Fahrer offen“ ab, bis Name und Geburtsdatum
  eingetragen sind; das Overlay zeigt stattdessen „Erst den Fahrer eintragen“.
- Name an der Kasse ändern: Hat das Abo eine Person, ändert das Formular die
  Person (`updatePersonData`). Bei anny-Abos bleiben die Daten am Ticket
  unangetastet, der Sync schreibt sie ohnehin neu.
- Abo ohne E-Mail: Badge „E-Mail fehlt“ und Hinweis im Overlay.
- Abos-Seite: Karte „Fahrer offen (n)“ mit Suche; der Dialog wählt eine
  Person des Kontos oder legt eine neue an (`PUT /api/tickets/[id]/rider`,
  Body `{ personId }` oder `{ firstName, lastName, birthDate }`).

## Kundenkonten bearbeiten und zusammenlegen, Etappe 3b (20.11.2026)

- Abos-Seite, Umschalter „Abos | Kundenkonten“ (`/subscriptions?ansicht=konten`,
  nicht für den Super-Admin). Tabelle aller Konten mit Suche (Name, Adresse,
  Personen), Badge „Fahrer offen“, laufende Abos. Daten:
  `loadCustomerAccounts` in `src/lib/customer-accounts.ts`.
- Konto-Dialog: Personen mit Alter und Abos, Abos mit Fahrer. Person
  bearbeiten (`PATCH /api/customers/persons/[id]`, gilt für alle Abos der
  Person), Fahrer ändern (`PUT /api/tickets/[id]/rider`, gleiches Formular wie
  „Fahrer offen“, `rider-form.tsx`).
- Zusammenlegen (nur Admin, `POST /api/customers/[id]/merge`, Body
  `{ fromId }`, `mergeCustomers`): Abos und Personen kommen ins geöffnete
  Konto, das andere Konto wird gelöscht. Seine Adressen bleiben als weitere
  Adressen (`Customer.aliasEmails`), anny-Kundennummern werden vereint, der
  Name bleibt der des Zielkontos. Personen mit gleichem Namen und
  Geburtsdatum werden eins, wenn eine davon keinen eigenen Zugang hat
  (Adresse, Passwort, Passkey, Push, Familie, Spitzname, App-Besuch). Danach
  ordnet `syncCustomerPersons` offene Abos neu zu. Nicht umkehrbar.
- Weitere Adressen: `customerIdForEmail` und `ensureCustomer` finden das Konto
  auch über `aliasEmails` (anny-Sync, Kasse, Cron, App-Anmeldung). Ändert
  anny die Adresse eines Kunden, wird die alte Adresse ebenfalls weitere
  Adresse.
- Vorschläge „Vielleicht doppelt“: Konten mit gleichem Inhabernamen (zwei
  Wörter oder mehr) oder gleicher anny-Kundennummer
  (`findDuplicateGroups`). Stand 20.11.2026: 2 Paare mit gleichem Namen,
  keine gemeinsame anny-Nummer.

## Kunden-App mit Familie aus dem Konto, Etappe 4a (20.11.2026)

- Anmeldung per Mail-Link mit der Adresse eines Kundenkontos (Haupt- oder
  weitere Adresse): Beim ersten Mal fragt `/app/willkommen/<schlüssel>`
  „Wer bist du?“ (`RiderWho`). Zur Wahl stehen die Personen des Kontos ohne
  eigenen Zugang und „Ich fahre selbst nicht“ (Eltern, die nur für Kinder
  buchen: neue Person ohne Abo). Vorschlag aus `pickHolder` (Name des
  Kontoinhabers, sonst Person mit Erwachsenen-Abo, bei nur Kinder-Abos
  keiner). Die gewählte Person bekommt die Adresse (`RiderProfile.email`),
  danach geht jede Anmeldung direkt zu ihr (`kontoLogin`,
  `completeOnboarding` in `src/lib/rider-onboarding.ts`).
- Familie aus dem Konto (`syncKontoFamily` in `src/lib/customers.ts`): Wer
  sich mit der Adresse angemeldet hat, wird Erwachsene einer Familie; die
  übrigen Personen des Kontos ohne eigenen Zugang kommen als verwaltete
  Mitglieder dazu. Personen mit eigenem Zugang nur per Einladung, wer schon
  in einer anderen Familie ist, bleibt dort. Läuft nach jeder Anmeldung,
  nach `syncCustomerPersons` (anny-Sync, Cron, Kasse, Zusammenlegen) und wenn
  `assignRider` eine Person anlegt. Ohne Anmeldung entsteht keine Familie.
- Personen aus dem eigenen Konto lassen sich nicht aus der Familie nehmen,
  „Familie verlassen“ fehlt dann; die App zeigt „Aus deinem Kundenkonto, von
  dir verwaltet“.
- „Neues Abo: Für wen ist es?“ (`RiderForWhom` auf der Startseite, nur im
  eigenen Profil der Person mit der Konto-Adresse): je Abo des Kontos mit
  „Fahrer offen“ ich, eine Person des Kontos oder jemand Neues mit Vorname,
  Nachname und Geburtsdatum (`POST /api/rider/[token]/rider`,
  `kontoRidersFor` in `src/lib/rider-konto.ts`). Neue Abos derselben Person
  (Verlängerung) landen ohne Frage im Profil.
- Name in der App: Vorname der Person vor dem am Abo (`loadRider`,
  `memberName`), damit Kinder nicht mit dem Namen der Eltern grüßen.
- Adressen ohne Konto (Tagesgäste, Abo noch nicht verknüpft) wie bisher mit
  Abo-Auswahl.
- Weiter in Etappe 4b (unten).

## Mails je Konto und Kinder mit eigener Adresse, Etappe 4b (20.11.2026)

- Automatische Mails (`src/lib/email-automation.ts`, Einstellungen › E-Mail ›
  Regeln): Empfänger ist die Adresse des Kundenkontos (`mailRecipient`),
  sonst die am Ticket. Abos mit Konto, aber ohne Adresse am Ticket, bekommen
  jetzt auch ihre Mail. `{{firstName}}`, `{{lastName}}` und `{{fullName}}`
  sind die der Person, die mit dem Abo fährt (`riderView`); am anny-Kids-Abo
  stand vorher der Name der Eltern. Der Regel-Dialog sagt das unter den
  Variablen.
- Ablauf-Mails („läuft ab“, „ist abgelaufen“) entfallen, wenn dieselbe Person
  schon ein Folge-Abo derselben Art hat, das länger läuft (`hasFollowUpAbo`
  in `src/lib/customer-person.ts`, Art nach `aboCategory`). Zählt im Lauf als
  übersprungen. Abos ohne Person werden nicht geprüft.
- Kind mit eigener Adresse (eigenes Kundenkonto) in die Familie holen: In der
  App unter Profil › Familie › „Per E-Mail einladen“, „Kind mit eigener Adresse“.
  Die App antwortet immer gleich; eine Mail „Familie in der App bestätigen“
  geht nur raus, wenn zur Adresse ein anderes Konto mit Personen unter 18
  (oder ohne Geburtsdatum) ohne Familie gehört, höchstens alle 10 Minuten und
  3-mal am Tag je Adresse. Der Link `/app/familie/kind/<schlüssel>` gilt 7
  Tage und braucht keine Anmeldung: wer ihn öffnet, wählt die Personen und
  bestätigt; sie kommen als verwaltete Mitglieder in die Familie
  (`src/lib/rider-family-link.ts`, `POST /api/rider/family/confirm`).
  Erwachsene treten weiter über den Einladungslink für Partner bei. Die
  Erwachsene kann solche Kinder wieder entfernen, sie gehören nicht zu ihrem
  Konto.
- Noch offen: Die Datenbankregel „kein Abo ohne Konto“ kommt erst, wenn die
  Liste „Abos ohne E-Mail“ leer ist.

## Abo an der Kasse mit der App verknüpfen (20.11.2026)

Für Abos, die nicht unter der Adresse der App liegen: Abo ohne Adresse (Import,
Kasse), alte oder andere Adresse, anny-Adresse anders als die in der App
(Aaron: „qr code scann an der kasse“).

- App, Profil › „Abo fehlt?“: zeigt auf Knopfdruck einen QR-Code, den
  App-Code (`APP` + Ablauf in Minuten + HMAC + Profil-ID, nur Ziffern und
  Großbuchstaben, 15 Minuten gültig). Er kommt per `POST
  /api/rider/[token]/kasse-code`, nicht mit der Seite, weil der Service Worker
  Seiten zwischenspeichert. Nur für Erwachsene, nicht für Kinder einer Familie.
- Shop-Monitor: App-Code und Abo-Karte scannen, Reihenfolge egal (ist ein Abo
  offen, kommt es gleich mit). `POST …/scan` erkennt den App-Code
  (`readAppCode`) vor der Ticketsuche und liefert `appLink`; der Dialog
  „Abo mit der App verknüpfen“ fragt, wer fährt: die Person der App selbst
  oder ein Kind. Solange er offen ist, gehören Scans ihm. Enter vom Scanner
  löst darin keine Taste aus. Verknüpft wird über `POST …/app-link`
  (`linkAboToApp` in `src/lib/rider-kasse-link.ts`).
- Seit 21.11.2026 (Aaron: „wo kann ich hier die app mit qr code verbinden?“):
  Im Kunden-Dialog eines Abos öffnet „Mit App verbinden“ den Dialog mit
  diesem Abo; dann fehlt nur der App-Code. Ohne Handscanner lässt er sich im
  Dialog eintippen (Leerzeichen und Kleinschreibung egal) oder mit der Kamera
  des Geräts lesen (`html5-qrcode`). Beides geht wie ein Scan an `POST …/scan`.
- „Selbst“: Ein Abo ohne Adresse bekommt die der App. Sonst kommt die
  App-Person ins Kundenkonto des Abos und ihre Adresse wird eine weitere
  Adresse des Kontos (Alias), so überlebt sie den anny-Abgleich. Eine
  bisherige Person am Abo ohne eigene Adresse und mit gleichem Vornamen wird
  mit der App-Person zusammengefasst (Abos, Name, Geburtsdatum, „Fährt seit“,
  Profilbild). Anderer Vorname: Hinweis auf „Kind“.
- „Kind“: Die Person am Abo (oder eine neue aus den Abo-Daten) kommt als
  verwaltetes Mitglied in die Familie der App-Person; ein Abo ohne Adresse
  bekommt die der App. Volljährige, Kinder einer anderen Familie und
  Kids-Abos mit den Daten der Eltern lehnt der Server mit Text ab.
- Zwei verschiedene Kundenkonten legt der Monitor nicht zusammen, er
  verweist auf Abos › Kundenkonten (nur Admins).
- Seit 21.11.2026 (Aaron: „das sollte man verwalten und auch wieder lösen
  können“): Die Abo-Kachel im Dialog zeigt, wo das Abo in der App steht
  („In der App: App von X“, „X, Kind in der Familie von Y“, „X, noch ohne
  eigenen Zugang“ oder „Noch in keiner App“), über `GET
  …/app-link?ticketId=` (`aboAppOwner`, `ownerText`). Steht es schon in einer
  anderen App oder Familie, kommt statt der Sperre ein Hinweis mit „Bisherige
  Verknüpfung lösen“; nach der Rückfrage („Lösen und verknüpfen“) geht
  `POST …/app-link` mit `replace: true`. Dann zieht nur dieses Abo um,
  Besuche, Starts und Awards hängen am Abo und kommen mit. Bleibt die
  bisherige Person ohne Abo, Adresse, Passwort und Passkey zurück, fällt sie
  weg; eine Familie mit nur noch einer Person löst sich auf (`tidyFamily`).
  Wer selbst eine Familie verwaltet, wird nicht zum Kind gemacht. Lösen ohne
  neue Verknüpfung gibt es nicht: Der Kundenkonto-Abgleich würde das Abo
  gleich wieder einer Person des Kundenkontos zuordnen.

## Per E-Mail in App und Familie einladen (20.11.2026)

Aaron: „hier will ich leute per email direkt zur app einladen“.

- App, Profil › Familie › „Per E-Mail einladen“: Adresse eingeben, „Erwachsene
  Person“ oder „Kind mit eigener Adresse“ (das Kind geht wie bisher über den
  Bestätigungslink, Etappe 4b). Für Erwachsene schickt `POST
  /api/rider/[token]/family` mit `action: "mail"` die Mail „Einladung in die
  App“ im Look der App (`inviteFamilyByMail` in
  `src/lib/rider-family-invite.ts`, `familyInviteMail`).
- Der Link ist der Anmelde-Link `/app/mail/<schlüssel>` (7 Tage) mit
  `?familie=<einladungsschlüssel>`: Er belegt die Adresse und meldet an (beim
  ersten Mal über das Einrichten). Gehören zur Adresse schon Abos oder ein
  Kundenkonto, wählt die Person zuerst wie bei der Anmeldung, wer sie ist.
- Beitritt nur mit Bestätigung (seit 24.11.2026): Der geöffnete Link ändert
  an der Familie nichts, denn Postfächer rufen Links zum Prüfen vorab ab. Er
  führt zur Einladungsseite `/app/familie/<einladungsschlüssel>`; dort tritt
  die Person per Knopf bei (`POST /api/rider/family/join`) oder lehnt ab
  (`DELETE`). Bis dahin wartet die Einladung einen Tag im Cookie
  `rd-family-invite` (Adresse und Schlüssel), und die App zeigt oben den
  Hinweis „… lädt dich in die Familie ein“ (`pendingFamilyInvite`, nur bei
  der Person mit dieser Adresse; Abmelden löscht das Cookie).
- Verwaltet die eingeladene Person schon eine Familie nur mit Kindern (etwa
  aus ihrem Kundenkonto), kommen die Kinder mit (`joinFamily`). Mit weiteren
  Erwachsenen muss sie die alte Familie erst verlassen; die Einladungsseite
  zeigt dann den Grund.
- Grenzen: je Adresse höchstens alle 10 Minuten und 3-mal am Tag, je Person
  10 Einladungen in der Stunde. Ist die Adresse schon in der Familie, geht
  keine Mail raus.

## Personen ohne Abo löschen (20.11.2026)

- Abos › Kundenkonten › Person bearbeiten: „Person löschen“ für Admins
  (`DELETE /api/customers/persons/[id]`, `deletePerson` in
  `src/lib/customers.ts`). Personen ohne Ticket tragen das Abzeichen „ohne
  Abo“.
- Nur, wenn mit der Person kein Ticket fährt (auch kein abgelaufenes):
  Starts, Awards und Statistik hängen an den Tickets und bleiben so immer
  erhalten. Personen mit eigenem Zugang (Adresse, Passwort, Passkey) und
  Erwachsene einer Familie bleiben ebenfalls. Doppelte Person mit Abo: erst
  beim Abo den Fahrer ändern, dann löschen.

## Gutschein-Monitor für die Kasse (21.11.2026)

- Neuer Monitor-Typ `VOUCHER` („Gutscheine“) unter Einstellungen › Monitore.
  Seite `/gutscheine/[token]`, ohne Login, wie der Scanner immer dunkel und
  als eigene App auf den Home-Bildschirm legbar (Manifest-Art `gutscheine`).
- Ablauf: Code per Handscanner (Tastatur-Eingabe ins Scanfeld, das den Fokus
  behält) oder per Kamera (Taste rechts, Wahl je Gerät gespeichert) lesen.
  Der Monitor **prüft** erst nur (`POST /api/gutscheine/public/[token]`) und
  zeigt Leistung, Fahrer, Herkunft (Award), Gültigkeit und Code. Erst die
  Taste „Einlösen“ entwertet (`POST …/redeem`). Ein Scan zum Nachsehen
  entwertet also nichts; der Check-in-Monitor entwertet weiter direkt beim Scan.
- Einlösen läuft über `redeemBenefitVoucher` (atomar) mit `redeemedVia =
  "KASSE"`; in Kunden App › Gutscheine steht dann „Gutschein-Monitor“.
- Zutritts-Gutscheine (`GS-…`) zeigt der Monitor nur an und verweist an den
  Check-in. Abgelaufene, deaktivierte und schon eingelöste Gutscheine werden
  rot mit Datum angezeigt.
- Rechts bzw. darunter: „Heute eingelöst“ (alle Leistungs-Gutscheine des
  Berlin-Tages, egal wo eingelöst), lädt jede Minute und nach jedem Einlösen neu.
- Code: `src/lib/voucher-monitor.ts`, `src/components/vouchers/voucher-scan-monitor.tsx`.

## Awards in der Kunden-App (20.11.2026)

- Ein Award ist ein Meilenstein (`Milestone`) mit Seltenheit (`tier`: Bronze,
  Silver, Gold, Legendary). Verwaltung unter Gäste › Kunden App › Awards; dort
  ist jeder Award änderbar (Name, Ziel, Gutschein, Kurztext für die Kachel,
  Zugabe ohne Gutschein, Beschreibung, Aktionstage, Grad-Grenze, aktiv).
- **Vorlage**: Die Migration `20261120190100_awards_vorlage` legt für jedes
  Konto mit eingeschalteter Kunden App 20 Awards an (Liste in
  `AWARD_DEFAULTS`, `src/lib/awards.ts`; `Milestone.key` verhindert doppeltes
  Anlegen). Meilensteine mit Namen „TEST: …“, die noch nie vergeben wurden,
  schaltet sie dort aus (nicht gelöscht).
- **Zählarten** (`GamiMetric`), immer je Person über alle ihre Tickets:
  - Starts, Besuchstage, Wochen in Serie wie bisher.
  - `EARLY_DAYS`: Tage, an denen der erste eigene Start höchstens 60 Minuten
    nach dem ersten Abo-Start des Tages lag (`EARLY_WINDOW_MS`). Eine feste
    Öffnungszeit braucht es dafür nicht.
  - `WEEKENDS`: längste Folge von Wochenenden (Samstag oder Sonntag) mit Start.
  - `EVENT_DAYS`: Start an einem Aktionstag. Die Tage trägt das Personal am
    Award ein (`Milestone.eventDays`, Taste „Heute“). Für eigene Awards; Day
    One und Ice Breaker liefen bis 21.11.2026 so.
  - `OPENING_DAY` (seit 21.11.2026, Day One): Start am ersten Tag der Saison.
    Das ist von selbst der erste Tag des Jahres, an dem ein Abo-Ticket
    gestartet ist (`loadOpeningDays`; Tagestickets zählen dafür nicht, weil
    sie ohne Scan den Beginn des Tickets als Tag tragen). Für das Jahr, in
    dem die Zählung begonnen hat, gibt es keinen automatischen Tag: 2026
    beginnen die Daten am 09.05., also mitten in der Saison, deshalb vergibt
    das System Day One erst ab 2027 von selbst. Trägt das Personal
    am Award einen Tag ein, gilt für dessen Jahr dieser Tag (`openingDayOf`),
    zum Beispiel wenn vor dem Opening jemand zur Probe gefahren ist. Die
    Schwelle ist immer 1.
  - `COLD_DAYS` (seit 21.11.2026, Ice Breaker): Besuchstage, an denen das
    Wasser kälter war als die Grenze am Award (`Milestone.tempBelow`, Vorlage
    10 °C). Quelle ist der Klimaverlauf (`ClimateSample`) des Fühlers aus
    Gäste › Kunden App › Einstellungen › „Fühler für die Wassertemperatur“
    (`GamificationConfig.waterSensorDeviceId`; die Migration wählt den
    einzigen Fühler mit dem Namen „Wasser“ vor). Es gilt der kleinste
    Mittelwert von einer Stunde vor dem ersten bis eine Stunde nach dem
    letzten Start der Person (`WATER_WINDOW_MS`, `loadWaterTemps`). Ohne
    Fühler oder ohne Messwert in dem Fenster zählt der Tag nicht. Messwerte
    gibt es seit 05.11.2026.
  - `SEASONS`: Jahre mit mindestens einem Start. Steht an der Person ein
    früheres Jahr („Fährt seit“, `RiderProfile.ridingSince`, Abos ›
    Kundenkonten › Person bearbeiten), zählen die Jahre davor lückenlos mit,
    weil Starts erst seit 2026 gezählt werden.
- **Zeitraum**: neu ist „Gesamt“ (`ALL_TIME`, `periodKey` „all“): über alle
  Jahre, einmal vergeben. Starts und Saisons der Vorlage zählen so,
  Besuchstage und Specials je Saison (jedes Jahr neu zu holen).
- **Vergabe** (`awardMilestones`): nach jedem Start und beim Öffnen der App
  (`loadRider`, dann ohne Push, damit Abzeichen und Gutschein zusammen
  erscheinen). Wer ein Ziel schon erreicht hatte, bekommt Award und Gutschein
  also beim nächsten Start oder Öffnen. Eine Sperre je Person
  (`claimAward`, `pg_advisory_xact_lock`) verhindert, dass Scan und App
  denselben Award gleichzeitig auf zwei Tickets vergeben. Push beim Scan:
  „Award freigeschaltet: …“ (`notifyAward`).
- **Kunden-App**: Reiter Awards (`/app/<token>/awards`, „Trophy Case“) mit
  Reihen Starts am Lift, Besuchstage, Specials, Treue; gesperrte Awards blass
  mit Fortschritt. Detailseite je Award mit Reihe und Gutschein. Start-Seite
  mit Abzeichen-Leiste und „Nächster Award“ (`nextAward`: größter Anteil am
  Ziel; Awards, bei denen ein einzelner Tag entscheidet, nie
  (`awardCountable`), Treue erst zuletzt). Solche Awards zeigen statt eines
  Balkens „So holst du ihn“ (`awardHowText`): bei Day One den ersten Tag der
  laufenden Saison, bei Ice Breaker die gerade gemessene Wassertemperatur
  (`loadWaterNow`). Gutscheine als Tickets mit dem Abzeichen des Awards.
- **Abzeichen** (`award-badge.tsx`): Form nach Zählart (Starts Sechseck,
  Besuchstage Kreis, Specials Stern, Treue Kranz), Metall nach Seltenheit.
  Eigene Awards aus der Verwaltung bekommen dieselben Abzeichen.
- **Freischalt-Moment** (`rider-award-unlock.tsx`): frisch vergebene Awards
  erscheinen einmal als Vollbild mit Konfetti, höchstens sechs nacheinander.
  Gemerkt am Server (`MilestoneAward.seenAt`,
  `POST /api/rider/<token>/awards/seen`) und zusätzlich im Gerät. Mit
  „Bewegung reduzieren“ ohne Animation. Der Partner in der Familienansicht
  sieht ihn nicht.
- Gutscheine aus Awards tragen die Notiz „Award <Name>“ bzw.
  „Award <Name> (<Jahr>)“ und gelten 365 Tage; Private Session, Abo-Monat und
  50 % aufs Abo laufen nicht ab. Sunset Session und Grillplatz sind im Abo
  nicht enthalten (Aaron, 21.11.2026): die Gutscheine von Thousand Club und
  Endless Summer sind also echte Belohnungen.

## Profil der Kunden-App: eigene Daten und Profilbild (20.11.2026)

- Wunsch von Aaron: Profilseite übersichtlicher; Kunden ändern Vorname,
  Nachname, Geburtsdatum und Profilbild selbst.
- Aufbau (`/app/<token>/profil`): oben Bild, Name, Spitzname und Adresse,
  darunter die persönlichen Daten; dann Abo, Spitzname und Rangliste, Familie,
  Anmeldung (Passkey und Passwort als Zeilen), Benachrichtigungen; ganz unten
  Abmelden (Statistik löschen gibt es nicht mehr). Styles in `profil/profil.css`.
- Speichern: `PATCH /api/rider/<token>/person` (`riderApiManage`): die Person
  selbst oder Eltern für ihr Kind; der Partner sieht nur. Prüfung in
  `src/lib/rider-person.ts` (Vor- und Nachname Pflicht, Geburtsdatum ab 1900
  und nicht in der Zukunft).
- Die Daten landen an der Person (`RiderProfile.firstName/lastName/birthDate`)
  und erscheinen über `riderView` auch an Kasse, Scanner und im Backend. Die
  Rohdaten am Ticket (anny) bleiben. Damit eine Verlängerung mit dem alten
  Namen aus anny trotzdem zur Person findet, merkt sich `planPersons` die
  Daten der Abos, die die Person schon hat.
- Profilbild: `RiderProfile.photo` (Data-URL, im Browser auf 320 × 320 px als
  JPEG verkleinert, höchstens 400 000 Zeichen). Nur für die App. Das Foto zum
  Abgleich an der Kasse (`Ticket.profileImage`) ändert der Kunde nicht, damit
  niemand sein Abo mit fremdem Foto weitergeben kann.

## Temperaturen im Saisonrückblick (21.11.2026)

- Wunsch von Aaron: in den Stats der Kunden-App steht, bei welchen
  Temperaturen man im Schnitt gefahren ist, Luft und Wasser. Der
  Saisonrückblick (`/app/<token>/rueckblick`) zeigt dafür zwei Kacheln:
  „Luft im Schnitt“ und „Wasser im Schnitt“.
- **Rechenweg** (`loadRideTemps` in `src/lib/gamification-service.ts`,
  `tempStat` und `tempStatNote` in `src/lib/gamification.ts`): je Besuchstag
  das Mittel über die Zeit am Lift (erster bis letzter Start der Person),
  danach das Mittel über die Tage. Jeder Tag zählt gleich, egal wie viele
  Starts er hatte. Die Unterzeile nennt die Spanne vom kältesten zum
  wärmsten Tag, oder „gemessen an x von y Tagen“, solange nicht jeder
  Besuchstag einen Messwert hat.
- **Wasser**: der Fühler der Kunden-App (derselbe wie für Ice Breaker,
  `GamificationConfig.waterSensorDeviceId`, Werte aus `ClimateSample`).
  Messwerte gibt es seit 05.11.2026, für die Saison 2026 also nur für die
  letzten Tage. Ohne Messwert an den eigenen Tagen steht ein Strich mit
  Hinweis; ohne Fühler erscheint die Kachel nicht.
- **Luft**: draußen hängt kein Fühler (die beiden Shelly-Fühler messen die
  Umkleiden). Die Werte kommen deshalb von Open-Meteo, je Stunde für den
  Standort des Kontos, und stehen in `WeatherHour`. Der 5-Minuten-Cron
  (`runWeatherHistoryTick`, `src/lib/weather-history.ts`) holt einmal je
  Stunde die neuen Stunden für jedes Konto mit eingeschalteter Kunden-App
  und Standort. Beim ersten Lauf füllt er rückwirkend ab dem ersten
  gezählten Besuchstag, höchstens ab dem Vorjahr: die letzten zehn Tage über
  die Vorhersage-API, Älteres über das Archiv
  (`archive-api.open-meteo.com`, hängt etwa fünf Tage hinterher). Die
  Vorhersage-API reicht laut Doku 92 Tage zurück, lieferte am 21.11.2026 aber
  nur 72; dadurch fehlten zuerst der 21.08. bis 09.09.2026. Fehlen Stunden
  im Bestand (Abruf gescheitert, Stunden ohne Wert), holt der Takt die erste
  Lücke einmal je Stunde nach (`firstGap`). Ohne Standort gibt es keine
  Luftwerte und die Kachel erscheint nicht.
- **Standort des Kontos** (`Account.latitude`, `Account.longitude`): war bis
  21.11.2026 leer. Die Cloud rechnete das Wetter für Bewässerung und
  Tagesvorschau sowie Sonnenauf- und -untergang für Regeln deshalb für
  Berlin. Seit 21.11.2026 steht dort mit Aarons OK der Tuttenbrocksee
  (51,756 / 8,043, dieselben Werte wie der Rückfall im Hub,
  `hub/src/weather.ts`). Ein Eingabefeld für den Standort gibt es in der
  Verwaltung nicht.
- **Aktuelle Werte im Kopf der Startseite** (Wunsch von Aaron am
  21.11.2026, „ganz oben noch Luft und Wasser“): rechts neben dem Standort
  steht „Luft 8° Wasser 9,6°“. Luft ist die jüngste Stunde aus `WeatherHour`
  (`loadAirNow`, auf ganze Grad gerundet), Wasser der jüngste Messwert des
  Fühlers (`loadWaterNow`, eine Nachkommastelle). Beide Werte dürfen höchstens
  drei Stunden alt sein, sonst fehlt der jeweilige Wert; fehlen beide, bleibt
  der Kopf wie vorher. Die Seite ruft dafür nichts von außen ab: es sind zwei
  kleine Abfragen neben den übrigen der Startseite. Unter 328 px Inhaltsbreite
  (Geräte mit 320 px) rutschen die Werte unter den Standort.

## Ride Pass im Kundenkonto (21.11.2026)

Abos › Kundenkonten › Konto öffnen: neben jeder Person (auch Kindern) führt die Taste mit dem Pokal zum Ride Pass der Person. Er zeigt dasselbe wie die Kunden-App, nur zum Ansehen:

- Kopf: zuletzt in der App, Spitzname und ob er in Ranglisten erscheint; Kacheln Besuchstage und Starts der Saison, Starts gesamt, Saisons.
- Reiter Statistik: Saisonrückblick der laufenden und der letzten Saison mit Luft- und Wassertemperatur im Schnitt.
- Reiter Awards: vergebene Awards mit Datum, die drei, denen die Person am nächsten ist, und früher geholte.
- Reiter Challenges: laufende und in den letzten 30 Tagen beendete mit dem Stand der Person.
- Reiter Gutscheine: offen, eingelöst, abgelaufen mit Code und Herkunft.

Technik: `GET /api/customers/persons/[id]/ride-pass` → `loadRidePassForStaff` (`src/lib/ride-pass-staff.ts`, Datenform in `ride-pass-staff-types.ts` ohne Datenbank-Import für die Client-Komponente). Sie nutzt `loadRider(…, readOnly)` und `loadRiderChallenges(…, readOnly)`: anders als beim Öffnen der App wird dabei nichts vergeben, ausgewertet, keine Tagestickets übernommen und kein „zuletzt in der App“ gesetzt. Oberfläche: `src/components/subscriptions/ride-pass-panel.tsx`.

## Mahnlauf für offene Abo-Zahlungen (21.11.2026)

Aaron wollte vorerst statt Inkasso einen eigenen Mahnlauf, vollautomatisch (Entscheidung 21.11.2026). Grundlage ist „Zahlung offen“ (`src/lib/payment-open.ts`): Der anny-Abgleich pausiert Abos mit überfälliger Rechnung.

- **Ablauf** (`src/lib/dunning.ts`, Stufenlogik in `src/lib/dunning-state.ts`): Cron `/api/cron/dunning` täglich 8:20 UTC (9:20 bzw. 10:20 Berlin), Mails nur 9–20 Uhr, höchstens 30 je Lauf. Je Abo höchstens eine Stufe pro Lauf, immer nacheinander:
  1. **Zahlungserinnerung** 3 Tage nach Beginn der Pause, über anny (`POST /invoices/{id}/send-payment-reminder`); scheitert das oder fehlt die Rechnungs-id, geht eine eigene Mail.
  2. **1. Mahnung** 14 Tage nach der Erinnerung, eigene Mail, Frist 14 Tage.
  3. **Letzte Mahnung** 14 Tage nach der 1. Mahnung, Frist 7 Tage, Hinweis auf Inkasso.
  4. **Bereit für Inkasso** nach Ablauf der Frist, ohne Mail. Hier soll die spätere Übergabe (Empfehlung Debtist) ansetzen.
- Keine Mahngebühr, kein automatisches erneutes Abbuchen. Mailtexte in `src/lib/dunning-mail.ts`, Protokoll in `EmailSend`.
- **Stand** in `extras.paymentPause.dunning` (Zeitpunkte, Fristen, Fehlversuche). Der Abgleich trägt ihn mit, solange die Pause besteht; nach Zahlung fällt der Vermerk weg und der Mahnlauf endet. Nach 3 Fehlversuchen einer Stufe (z. B. keine Adresse) wird nicht mehr versucht, die Abos-Seite zeigt den Grund.
- **Schalter** „Mahnlauf“ in der Karte „Zahlung offen“ auf der Abos-Seite (nur Admins), gespeichert in `ApiConfig(ANNY).extraConfig.dunning.enabled`, Standard an. Die Karte zeigt je Abo die erreichte und die nächste Stufe.
- Offen: Ob anny den Endpunkt der Zahlungserinnerung genau so erwartet, ist ungeprüft. Der Vercel-Log `[dunning] … anny-Erinnerung fehlgeschlagen` zeigt es, dann geht automatisch die eigene Mail.

## Kunden-App: Tagesauswertung und Öffnungszeiten-Kalender (21.11.2026)

- **Tagesauswertung** („Dein Tag heute“): ganz oben auf der Startseite, sobald die Person heute einen Start hat (`RiderDayStat` von heute, Feld `today` in `RiderView`, `src/lib/rider-app.ts`). Zeigt Starts, Zeit am Lift (erster bis letzter Start; bei einem Start die Uhrzeit), Wasser (kältester Wert während der Fahrt, sonst aktueller Wert, sonst Luft), Besuchstag Nr., Saisonrekord, Hinweis für den Kälte-Award, heute freigeschaltete Awards, Fortschritt zum nächsten Award und zur laufenden Aufgaben-Challenge. Kostet eine kleine Abfrage über den eindeutigen Index (ticketId, day); alles andere ist schon geladen.
- **Öffnungszeiten-Kalender** `/app/<token>/zeiten`: Tipp auf die Öffnungszeile in „Auslastung jetzt“. Monatsraster mit Zeiten je Tag, Sondertage (Ausnahmetage) mit gelbem Punkt, darunter die offenen Tage ab heute. Lift-Profil zuerst (`loadRiderSchedules`, `src/lib/rider-opening.ts`), andere Bereiche umschaltbar. Blättern ein Monat zurück, zwölf voraus (`?monat=YYYY-MM`, `?bereich=<id>`). Logik in `src/lib/rider-calendar.ts` (+ Test). Server-gerendert ohne Client-JS.

## Feiertage in der Kunden-App (21.11.2026)

Aaron: „feiertage noch in der kunden app hinzufügen. dafür im backend auswählen welche mit was angezeigt werden können. grußwort, angebot oder gutschein möglich“.

- Verwaltung: Kunden App › Aktionen › Karte „Feiertage“. Je Feiertag Aus, Gruß, Angebot oder Gutschein, dazu Überschrift (Standardgruß, falls leer), Text, beim Gutschein Leistung und Gültigkeit, „Schon vorher zeigen“ (0–14 Tage). Gilt jedes Jahr; das Datum rechnet `src/lib/holidays.ts` (NRW plus Heiligabend, Silvester, Oster- und Pfingstsonntag).
- Daten: `RiderHoliday` (je Mandant und `key` einmal), `RiderHolidayGift` (vergebener Gutschein, eindeutig je Feiertag, Jahr und Person). Speichern über `PUT /api/gamification/holidays/<key>`.
- App: Karte oben auf der Startseite (nach „Dein Tag heute“), `src/lib/rider-holiday.ts`. Überschneiden sich zwei Feiertage, zeigt die App den nächstliegenden.
- Gutschein: Leistungs-Gutschein wie bei Awards. Jede Person mit gültigem Abo bekommt ihn einmal, beim ersten Öffnen der App im Zeitraum; ohne Abo bleibt es beim Gruß.
- Push (Aaron 21.11.2026: „ja“): Schalter „Push an Kunden senden“ im Dialog, beim ersten Einschalten an. Geht jedes Jahr einmal raus, sobald der Feiertag in der App erscheint (erster Tag von „Schon vorher zeigen“), nur 9–21 Uhr, über `runAccountAnnouncements` (`pushedYear`/`pushedAt`/`pushSent`). Empfänger wie bei Angeboten: alle Geräte mit Push-Erlaubnis; beim Gutschein heißt es deshalb „Mit Abo wartet ein Geschenk …“.

## Playlist-Abstimmung der Fahrer (21.11.2026)

Aaron: „in der kunden app soll optional aktiviert werden können, dass alle aktiven fahrer die playlist auswählen können. die mehrheit ist immer aktiv“.

- Einschalten unter Kunden App › Einstellungen › „Playlist-Abstimmung“: Zonen (z. B. Insel), 2 bis 8 Playlists oder Webradios zur Wahl (seit 21.11.2026 abends auch Webradio, Aaron: „playlist abstimmung geht auch mit streams“; gespeichert als `musicVoteOptions` bzw. `RiderMusicVote.option` = "p<id>"/"s<id>"; Reihenfolge = Reihenfolge in der App), Ruhe nach Wahl des Teams (Vorgabe 60 Min, 0 = aus). Ab Werk aus.
- Aktiv ist, wer heute am Lift gestartet ist und dessen letzter Start höchstens 2 Stunden her ist (`RiderDayStat.lastStartAt`). Je Person und Tag eine Stimme (`RiderMusicVote`), jederzeit änderbar oder zurücknehmbar. Stimmen inaktiver Fahrer zählen nicht mehr.
- Mehrheit gewinnt; bei Gleichstand bleibt die laufende, sonst die vordere in der Auswahl. Ohne Stimme bleibt, was eingestellt ist.
- Umsetzung `src/lib/music-vote.ts`, Regeln `music-vote-rules.ts`: gleich nach jeder Stimme und jede Minute im Cron `audio-schedules`. Sie wechselt nur laufende eigene Musik (nicht bei AirPlay/Bluetooth, nicht ohne Abspieler), startet nie selbst und schickt `manual: false`, das Musikfenster bleibt also unberührt. Der Wechsel setzt `AudioZone.playlistId` bzw. `streamId`/`streamUrl` (nach dem Ausschalten bleibt die zuletzt gewählte Playlist als Vorgabe der Zone).
- Personal geht vor: Start/Stopp von Hand (Dashboard, Geräte-API, emp-control) setzt `AudioZone.staffChoiceAt`; danach ruht die Abstimmung für die eingestellte Zeit. Im Audio-Verlauf stehen Wechsel als „Fahrer-Abstimmung“ (`triggerKind = VOTE`).
- Kunden-App: Karte „Musik · <Zone>“ auf der Startseite, für aktive Fahrer direkt unter „Dein Tag heute“, sonst unter der Auslastung (nur zum Ansehen).
- Kunden-App (seit 21.11.2026 abends, Aaron: „die musik auswahl muss minimiert sein und oben bei betrieb … zu öffnen sein“): eingeklappte Zeile „Musik <läuft>“ in der Karte „Auslastung jetzt“ direkt unter den Öffnungszeiten (ohne Auslastung als eigene kleine Karte). Antippen klappt die Auswahl auf.
- Runden (Aaron: „auch timer anzeigen bis wann abgestimmt werden kann für den wechsel“): `GamificationConfig.musicVoteRoundMinutes` (Vorgabe 15, Auswahl 0/5/10/15/20/30/60). Runden zählen ab Mitternacht (bei 15 also :00/:15/:30/:45); der Cron wertet einmal je Rundenbeginn aus (`musicVoteRoundAt` als Guard), gewechselt wird also nur am Rundenende. Die App zeigt den Countdown bis zum nächsten Wechsel und lädt danach den neuen Stand (`GET /api/rider/<token>/music-vote`). 0 = Wechsel sofort nach jeder Stimme wie vorher.

## Skills in der Kunden-App (Geräte schalten als Belohnung)

Seit 21.11.2026 (Aaron: „anstatt gutschein, kann man auch skills gewinnen wie geräte steuern, außenduschen, heizstrahler etc“). Ein Skill ist ein zeitlich begrenztes Recht, vor Ort selbst ein Gerät zu schalten oder die Musik zu bestimmen.

- Anlegen, sperren, Protokoll: Kunden App › Gutscheine › Karte „Skills“ und „Geschaltet“. Ab Werk gibt es keinen Skill.
- Arten: `DEVICE` (Shelly-Taster, -Schalter, -Licht oder Hue; Türen, Tore, Schlösser, Ventile nie, `isSkillDevice`) und `MUSIC` (Musik-Joker: eine Auswahl der Playlist-Abstimmung läuft `minutes` lang, die Abstimmung ruht über `AudioZone.riderChoiceUntil`).
- Vergabe: an Award, Challenge und Feiertag (Feld „Skill freischalten“ mit Nutzungen und Gültigkeit), als `RiderSkillGrant` am Ticket wie ein Gutschein; Push „Neuer Skill“.
- Grenzen (`src/lib/rider-skill-rules.ts`): Nutzungen und Ablauf, nur während der Betriebszeit am Lift, nur wer heute schon am Lift gestartet ist, Pause je Skill nach jeder Nutzung, Sperre durch das Personal.
- Schalten (`src/lib/rider-skills.ts`, `POST /api/rider/[token]/skill`): Nutzung wird unter einer Sperre je Skill gebucht, dann geschaltet. Taster laufen ihre eigene Dauer, Schalter bekommen den Shelly-Auto-Off-Timer (`autoOffSec`), Hue schaltet der Minuten-Cron (`runSkillOffTick` im Audio-Cron) wieder aus. Klappt das Schalten nicht, gibt es die Nutzung zurück; das Protokoll (`RiderSkillUse`) zeigt den Fehler.

## Geburtstag in der Kunden-App (21.11.2026)

Aaron: „geburtstagsgrüße in die kunden app, im backend geschenk hinterlegen, grüße auch als push, geburtstagsoption in audio: wenn ein geburtstagskind scant kommt die ansage einmalig an dem tag“.

- Einstellung je Mandant in `RiderBirthday` (eine Zeile), Vergaben je Person und Jahr in `RiderBirthdayGift` (Geschenk `giftAt`/`voucherId`, Push `pushedAt`/`pushSent`, Durchsage `announcedAt`). Regeln ohne DB in `src/lib/birthday.ts`, Ablauf in `src/lib/rider-birthday.ts`.
- Geburtsdatum: `RiderProfile.birthDate` (die Person pflegt es im Profil). 29. Februar feiert ohne Schalttag am 28.
- App: Karte oben auf der Startseite nur am Geburtstag („Dein 25. Geburtstag“). Geschenk wie bei Feiertagen: Gutschein für Personen mit gültigem Abo, einmal je Jahr, beim ersten Öffnen der App am Geburtstag. Ohne Abo nur der Gruß mit Hinweis.
- Verwaltung: Kunden App › Aktionen › Karte „Geburtstag“ (Aus / Gruß / Mit Geschenk, Überschrift, Text, Push-Schalter mit Vorschau). `{vorname}` in Überschrift und Text wird ersetzt, sonst hängt der Vorname hinten an.
- Push: einmal am Geburtstag 9–21 Uhr über den 5-Minuten-Cron (`runAccountAnnouncements`), nur an die Geräte des Geburtstagskinds; Kind ohne eigenes Gerät: an die Erwachsenen seiner Familie („Heute hat Mia Geburtstag“). Nie, wenn die Überschrift mit „TEST:“ beginnt.
- Durchsage: Audio › Zeitpläne › Karte „Geburtstags-Ansage“ (Zonen, Text, Vorname ja/nein, Stimme, Gong, Probe nur im Browser). Beim ersten GRANTED-Scan am Gerät mit `countsAsStart` (Start-Drehkreuz) am Geburtstag rendert `announceBirthdayOnScan` den Text über xAI (gleicher Text aus dem Cache) und legt ANNOUNCE-Jobs mit `triggerKind = "BIRTHDAY"` an; läuft per `after()` hinter der Scan-Antwort. Einmal am Tag; schlägt die Sprachausgabe fehl, versucht es der nächste Scan erneut.
- Musik unter der Durchsage (22.11.2026, Aaron: „geht die geburtstagsansage auch mit geburtstagsmusik?“ → „Musik unter der Ansage“): Feld „Musik unter der Ansage“ in der Karte, `RiderBirthday.announceMusicTrackId` (Mediathek-Titel). Mitgeliefert ist `public/audio/geburtstag/happy-birthday.mp3` (Instrumental, Melodie gemeinfrei, selbst erzeugt, 20 s); beim ersten Wählen wird es ein normaler Mediathek-Titel. Der Job bekommt `payload.bed = {url, untilSec, level}`; `untilSec` = 1,5 s Vorlauf + Länge der Ansage (aus der Dateigröße, MP3 128 kbit/s) + 10 s, höchstens Länge des Titels (`birthdayBedUntil`). Der Audio-Pi mischt in einem mpv-Lauf (`bed_filter` in `player.py`: Sidechain-Kompressor senkt die Musik unter der Sprache ab, Ausblenden 2,5 s); klappt das nicht (altes ffmpeg), läuft die Ansage ohne Musik. Ältere Pis ignorieren `bed`. Die Probe im Browser mischt grob über die Lautstärke nach.
- Datenschutz: nur Vorname, nie Nachname, im Verlauf „Geburtstag Mia“. Die Person kann die Durchsage auf ihrer Geburtstagskarte abschalten (`RiderProfile.birthdayAnnounce`, PATCH `/api/rider/<token>/birthday`). Alles ab Werk aus.
- Geburtstagssong im Shop (28.11.2026, Aaron: „Geburtstagssong im shop abspielen wenn im shop am monitor ein geburtstagskind einscannt“): Audio › Zeitpläne › Karte „Geburtstagssong im Shop“ (Schalter, Song aus der Mediathek oder das mitgelieferte Happy Birthday, Zonen; ab Werk die Zone des Monitors). `RiderBirthday.monitorSongActive`/`monitorSongZoneIds`/`monitorSongTrackId`, PUT `/api/audio/birthday/song`. Beim Scan am Check-in-Monitor (`/api/checkin/public/<token>/scan`, Ticket mit App-Profil) spielt `playBirthdaySongOnMonitorScan` per `after()` den Song als Durchsage (Quelle FILE, ohne Gong, Verlauf „Geburtstagssong Mia“, `triggerKind = "BIRTHDAY"`). Einmal je Person und Jahr (`RiderBirthdayGift.monitorSongAt`), unabhängig von der Durchsage am Drehkreuz; wer die Durchsage in der App abschaltet, bekommt auch keinen Song (`birthdaySongZones`).

## Beach Pass für Strandbad-Kunden, Etappe 1 (22.11.2026)

Aaron, 21.11.2026: „jetzt das gleiche konzept als beach pass für alle strandbad kunden“. Eine App, zwei Pässe (`src/lib/rider-pass.ts`):

- **Pass der Person** (`passKindOf`): Lift-Abo aus `GamificationConfig.subscriptionIds` → Ride Pass. Nur ein Abo aus `beachSubscriptionIds` (z. B. „Beach Abo“) → Beach Pass. Zuerst zählen gültige Tickets, ein Lift-Abo geht immer vor. Tagesgäste bleiben vorerst beim Ride Pass.
- **Zählung**: Beach-Abo-Tickets zählen einen Besuchstag beim erlaubten Eintritt an einem Eingangs-Drehkreuz des Bereichs „Strandbad“ (`beachEntranceIds` in `beach-occupancy.ts`, gleiche Geräte wie „Strandbad jetzt“). `RiderDayStat.starts` zählt dort die Eintritte und wird nicht angezeigt. Ride-Tickets zählen am Strandbad-Eingang weiter nichts, Beach-Tickets am Lift nichts. `backfillYear` rechnet beides.
- **Zielgruppe** `PassAudience` (RIDE/BEACH/ALL) an `Milestone`, `Challenge`, `RiderOffer`, Vorgabe RIDE. App, Vergabe (`awardMilestones`, `awardTaskChallenges`), Ranglisten der Challenges (`challengeUnits`), Rückblick-Vergleich und Push (`rider-announce.ts`) filtern danach. Feiertage und Geburtstag gelten für beide.
- **App**: Klasse `.rd-pass-beach` (Meerblau #0e7490 statt Petrol, Gelb bleibt), Name „Beach Pass“ in Manifest, Titel, Intro und Installations-Hinweis. Ohne Lift-Auslastung und Playlist, „Dein Tag heute“ mit Besuchstag und Ankunft, Rückblick „Tage am Strand“ ohne Starts.
- **Verwaltung**: Kunden App › Einstellungen › Karte „Beach Pass“ (Schalter + Strandbad-Abos, `PUT /api/gamification/beach-pass`, zählt die Saison danach neu). Feld „Für“ in den Dialogen für Awards, Challenges und Angebote erscheint nur bei eingeschaltetem Beach Pass.
- Ab Werk aus (`beachEnabled = false`). Offen: Strandbad-Tageskarten (Tagesgäste) im Beach Pass.
- **Beach-Awards** (Aaron, 22.11.2026): Vorlage `BEACH_AWARD_DEFAULTS` in `awards.ts`, 12 Awards mit Schlüssel `beach-…` und `audience` BEACH. Angelegt von `ensureBeachAwards` (`src/lib/beach-awards.ts`), wenn der Beach Pass eingeschaltet wird (nur fehlende Schlüssel). Ziele aus den Scans 2026 der Beach-Abo-Tickets (Median 6 Tage, 24 mit 10+, 9 mit 20+, höchstens 51): 1 Tag gesamt, 5/10/20/40 Tage je Saison, 100 Tage gesamt, 3 Wochenenden und 4 Wochen in Folge, Wasser unter 16 °C, 2/3/5 Saisons. Bewusst ohne Starts, Frühstart und ersten Tag der Saison, weil diese sich nach dem Lift richten. `awardText`/`awardHowText` nehmen den Pass und sprechen im Beach Pass vom Strand statt vom Lift.

### Beach Pass als eigene App unter /beach (22.11.2026)

Aaron, 22.11.2026: „Eigene App unter eigenem Link“. Ein Code, zwei Apps (`src/lib/rider-app-kind.ts`):

- **Proxy** (`src/proxy.ts`): `/beach/…` wird intern auf `/app/…` umgeschrieben, Kopfzeile `x-rd-app: beach`, `x-rd-rest` = Pfad nach dem Token. Beide Kopfzeilen (und `x-rd-base`) löscht der Proxy bei jeder Anfrage, damit das Gerät sie nicht setzen kann.
- **Links**: `riderHome`/`riderBase` (`rider-base.ts`) liefern `/beach/<token>` in der Beach-App, auch für Familie (`/beach/<ich>/als/<person>`). Neue Links nie fest auf `/app` schreiben.
- **Richtige App**: `(app)/layout.tsx` leitet die eigene Startseite in die App des Passes um (Beach-Pass-Person auf `/app/…` → `/beach/…`, Ride-Pass-Person auf `/beach/…` → `/app/…`, Unterseite bleibt). Beach Pass aus → alle landen in `/app`. Familienansicht wird nicht umgeleitet.
- **Anmeldung**: Cookie `rider_session` gilt für `/`, also für beide Apps. Anmeldeseite `/beach` mit eigenem Text, ohne Lift-Awards im Schaufenster. Mail-Link und Einrichten führen über `/app/<token>` und werden dann umgeleitet.
- **Installation**: eigenes Manifest (Scope `/beach`, Name „Beach Pass“) und Icon `public/app-icons/beach-pass-*` (Meerblau, Sonne, „BEACH PASS / BECKUM“, Quelle wie Ride-Pass-Icon). Service Worker hält `/beach/<token>` wie `/app/<token>` vor.
- **Aushang**: Kunden App › Einstellungen › „Aushang und Bildschirm“ zeigt bei eingeschaltetem Beach Pass einen zweiten QR-Code zu `/beach` (A4 in Meerblau, `printAppPoster(url, name, "beach")`).

## Bändchen am Kunden und Kundenfenster im Shop-Monitor (23.11.2026)

Aaron, 22.11.2026: Umhängen eines Bändchens beim neuen 2-Stunden-Ticket soll die Statistik nicht verlieren, das Bändchen soll am Kunden hängen. Plan und Mockups im Projekt-Thread (Ablage `rfid-kunde-mockups/`).

- **Datenmodell**: `Chip` (eindeutig je Konto und Code) mit Eigentum `KUNDE`/`BETRIEB`/`MITARBEITER`, Person (`riderProfileId`) und Sperre; Verlauf in `ChipEvent` (ANGELEGT, PERSON, EIGENTUM, AUSGEGEBEN, GESPERRT, UEBERNOMMEN, RUECKGAENGIG). Ein Chip entsteht beim ersten Verkauf; ohne Zeile wird das Eigentum aus den Tickets abgeleitet (EMP-Control → Mitarbeiter, erstes Ticket aus einer Serie → Betrieb, sonst Kunde). Regeln rein in `src/lib/chip-rules.ts` (auch im Client nutzbar), Datenbankteil in `src/lib/chips.ts`.
- **Verkauf** (`decideSale`): gleiche Person → Code wird geteilt (alte Tickets behalten ihn, Abo bleibt dran, Barcode nur, wenn frei). Leihbändchen ohne gültiges Ticket → wird ohne Rückfrage frei (alte Tickets verlieren den Code, Verlauf im Event). Andere Person, Leihbändchen in Benutzung, Mitarbeiter-Bändchen, gesperrt oder mehrdeutig → Rückfrage (409 `CODE_CONFLICT`) mit „Für X verkaufen“, „Trotzdem verkaufen“ (teilen) oder „Übergeben“. Laufendes Abo am Bändchen wird extra gewarnt.
- **Kundenfenster** (`src/components/checkin/customer-overlay.tsx`): öffnet bei jedem Scan im Shop-Monitor. Person, Konto, Abo, Statistik des Jahres (Besuche, Starts, Awards), letzte Käufe und ein Vorschlag: aus der Historie (häufigster der letzten 8 Käufe), sonst nach Uhrzeit (Kassenverkäufe der letzten 365 Tage ±1 Stunde). Verkauf mit einem Klick (`quick-sale.ts`) für Services ohne Slot-Auswahl, sonst über das Formular. Abo → „Einchecken“. „Rückgängig“ 15 Minuten lang, solange nicht gescannt.
- **Konto anlegen** aus dem Fenster (`POST …/kunde`, `action: "konto"`): Vorname vom letzten Ticket, E-Mail Pflicht (bestehende Adresse → Person kommt in dieses Konto), alte Besuche des Bändchens übernehmen, App-Link per Mail optional.
- **anny-QR**: Der Bucher wird über die E-Mail aus anny als Person angelegt (`ensureAnnyBooker`), das Fenster zeigt die ganze Bestellung, Bändchen der Begleitung je Ticket scannbar.
- **Scanner**: Bei mehreren Tickets mit gleichem Code gewinnt das gültige Ticket, das den Bereich des Geräts abdeckt (`pickBestScanCandidate(…, deviceAreaIds)`).
- **Statistik**: Tagestickets mit Person zählen in der Kunden-App nur, wenn ihr Service in `GamificationConfig.dayServiceIds` steht.
- **Altbestand** (einmalig nach dem Merge, Sicherungszweig `sicherung-vor-chips-2026-11-23` in Neon, nichts gelöscht, keine Mails): Kassen-Abos ohne Person bekommen eine Person, wenn genau eine Person mit diesem Vor- und Nachnamen existiert und das Alter zum Abo passt (Kids-Abo unter 18). anny-Abos bleiben außen vor, weil dort der Name des Kontoinhabers am Ticket steht (bleiben „Fahrer offen“). Jeder Code, an dessen Tickets genau eine Person hängt, bekommt eine `Chip`-Zeile mit dieser Person (Event `ANGELEGT`, Quelle `ALTBESTAND`). Leih- und Mitarbeiter-Bändchen brauchen keine Zeile, ihr Eigentum folgt aus den Tickets. anny-Konten entstehen erst beim nächsten Scan. Unklare Fälle stehen auf der Prüfliste im Projekt-Thread.
