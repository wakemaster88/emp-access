# Ride Pass für iOS

Die Kunden-App (Ride Pass und Beach Pass) als native iOS-App in Swift und
SwiftUI. Sie zeigt dieselben Daten und folgt denselben Regeln wie die Web-App
unter `/app`: Der Server rechnet, die App stellt dar.

## Öffnen und starten

1. `ios/RidePass.xcodeproj` in Xcode öffnen (Xcode 16 oder neuer).
2. Oben ein iPhone im Simulator wählen und auf ▶ drücken.
3. Für ein echtes iPhone: Ziel „RidePass“ › „Signing & Capabilities“ › dein
   Team wählen. Mit der kostenlosen Apple-ID läuft die App 7 Tage auf dem Gerät.

Die App spricht mit `https://www.emp-access.de` (`App/AppConfig.swift`). Es gibt
keine Geheimnisse im Projekt: Die Anmeldung liegt im Schlüsselbund des Geräts.

## Anmelden

- E-Mail-Adresse eingeben, Link kommt per Mail. Solange die App keine
  „Associated Domains“ hat (siehe unten), öffnet der Link Safari. Dann in der
  App „Ich habe schon einen Link“ wählen und den Link aus der Mail einfügen.
- Mit bekanntem persönlichen Link (`/app/<token>`) und Passwort.
- Passkey: erst mit „Associated Domains“.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `RidePass/App` | Einstieg, Zustand der App (`AppModel`), Links, feste Werte |
| `RidePass/API` | Server-Anbindung, Sitzung im Schlüsselbund, Passkey |
| `RidePass/Models` | Antworten der Schnittstelle (nur Foundation) |
| `RidePass/Theme`, `Components` | Farben, Schrift, Bausteine, Abzeichen |
| `RidePass/Features` | Anmelden, Start, Awards, Challenges, Gutscheine, Profil, Öffnungszeiten, Rückblick, Abos |
| `Tests/fixtures` | Beispiel-Antworten der Schnittstelle (schreibt der Server-Test) |
| `Tests/DecodeFixtures` | prüft im Build, dass die Modelle diese Antworten lesen |
| `Tests/screenshots.sh` | fotografiert jede Seite im Simulator (Vorschau, siehe unten) |

Xcode nimmt neue Dateien im Ordner `RidePass/` von selbst ins Projekt auf
(synchronisierter Ordner), die Projektdatei muss dafür nicht angefasst werden.

## Schnittstelle

Die App liest über `/api/rider/<token>/native/…` (`src/lib/rider-native.ts`,
Beschreibung in `docs/projektwissen/funktionen.md`) und ändert über dieselben
Endpunkte wie die Web-App. Die Sitzung ist dasselbe Cookie `rider_session`.

Der Vertrag steht in `Tests/fixtures`: `npm test` vergleicht die Ausgabe des
Servers mit diesen Dateien (`UPDATE_NATIVE_FIXTURES=1 npm test` schreibt sie
neu), der Workflow `ios.yml` liest sie mit den Swift-Modellen ein. Felder
kommen nur dazu; was die App schon liest, bleibt.

## Vorschau ohne Server und Bilder der Seiten

Im Debug-Build kann die App statt des Servers die Vertragsdateien zeigen
(`App/DemoMode.swift`). So sieht man jede Seite ohne Anmeldung und ohne
Kundendaten; Speichern, Abstimmen und Hochladen gibt es in der Vorschau nicht.

Start über Startargumente (in Xcode: Schema › „Run“ › „Arguments“, oder
`xcrun simctl launch booted com.tuttenbrocksee.ridepass …`):

| Argument | Bedeutung |
| --- | --- |
| `-RidePassDemo <Ordner>` | schaltet die Vorschau ein; Ordner mit den Dateien aus `Tests/fixtures` |
| `-RidePassDemoScreen <Seite>` | `start`, `awards`, `award`, `challenges`, `vouchers`, `voucher`, `profile`, `profile-delete` (Profil mit geöffnetem „App-Konto löschen“), `times`, `recap`, `unlock`, `welcome`, `access-setup`, `access-login`, `choose-persons`, `choose-abos` |
| `-RidePassDemoHome <Datei>` | `home` (Ride Pass), `home-beach` (Beach Pass), `home-guest` (Tagesgast) |
| `-RidePassDemoId <Nummer>` | Award oder Gutschein für `award` und `voucher` |
| `-RidePassDemoScroll <0–1>` | Anfangsposition der Seite, 0 oben, 1 unten |

`Tests/screenshots.sh <RidePass.app> <Zielordner>` startet die gebaute App im
Simulator und fotografiert so jede Seite. Der Workflow `ios.yml` macht das
in jedem Pull Request und legt die Bilder als Artefakt „ios-seiten“ am Lauf
ab (GitHub › Actions › iOS › Lauf › unten „Artifacts“). Stürzt die App beim
Start ab, scheitert der Lauf. Die Bilder stehen zusätzlich klein im Protokoll
des Laufs; `Tests/screenshots-aus-protokoll.py` liest sie dort heraus, wenn
sich das Artefakt nicht laden lässt. Der Simulator braucht auf dem Runner
rund neun Minuten zum Hochfahren, der Schritt dauert insgesamt etwa 14.
Die wichtigsten Seiten entstehen zusätzlich mit großer Schrift (`70-gross-…`
und `80-sehr-gross-…`), damit man sieht, ob bei großer Textgröße etwas
abgeschnitten wird.

## Schrift, Tippflächen, Rückmeldung

- **Schrift**: Text setzt man mit `.appFont(Größe, Gewicht)` statt
  `.font(.system(size:))` (`Theme/Theme.swift`). Die Größe gilt bei normaler
  Einstellung und wächst mit der Textgröße von iOS („Dynamic Type“), nichts
  ist kleiner als 12 Punkt. Überschriften (`displayStyle`) wachsen sanfter.
  Die App geht bis zur Stufe `AppFont.largestTextSize` mit (rund das
  Doppelte). Feste Größen bleiben nur in den Abzeichen und im Raster des
  Kalenders; dort steht dieselbe Angabe größer in der Liste darunter.
- **Sehr große Schrift**: Zeilen mit Haupttext links und Angabe rechts baut
  man mit `SplitRow` (`Components/Basics.swift`). Ab den
  Bedienungshilfen-Größen stehen beide untereinander, sonst bricht ein langes
  Wort mitten im Wort um. Die Seitenbilder in Pull Requests zeigen jede
  wichtige Seite auch mit großer und sehr großer Schrift (`70-gross-…`,
  `80-sehr-gross-…`).
- **Tippflächen**: mindestens 44 Punkt hoch, auch wenn eine Taste oder ein
  Chip kleiner aussieht (`.frame(minHeight: 44).contentShape(Rectangle())`).
- **Code zeigen**: `.keepAwake(bright: true)` hält den Bildschirm wach und
  stellt ihn ganz hell (Gutschein, Code für die Kasse); beim Verlassen kommt
  die vorige Helligkeit zurück.
- **Haptik**: `Haptics.success()` beim Freischalten eines Awards, nach einer
  Stimme, beim Schalten eines Skills und wenn die Kasse einen Gutschein
  einlöst; `Haptics.failure()` bei einem Fehler dabei.

## Rechtliches und „App-Konto löschen“

Am Ende des Profils stehen „Rechtliches und Hilfe“ und „App-Konto löschen“
(`Features/Profile/ProfileAccount.swift`). Links und alle Sätze kommen vom
Server (`native/profile`: `links`, `deleteAccount`), die Regeln stehen in
`src/lib/rider-account-delete.ts`: Gelöscht wird, was in der App angelegt
wurde; Abo, Starts, Besuchstage, Awards und Gutscheine bleiben. Nach dem
Löschen vergisst die App alles auf dem Gerät und zeigt die Startseite. Vor der
Anmeldung stehen Datenschutz und Impressum unten auf der Startseite
(`AppConfig.privacyURL`, `imprintURL`).

## Noch offen: braucht das Apple-Entwicklerkonto

Diese Punkte brauchen ein bezahltes Apple-Entwicklerkonto (Team-ID) und die
endgültige Bundle-ID (jetzt Platzhalter `com.tuttenbrocksee.ridepass`):

1. **Mail-Link öffnet die App, Passkey-Anmeldung** („Associated Domains“):
   - In Vercel `IOS_APP_IDS` auf `<Team-ID>.<Bundle-ID>` setzen. Dann liefert
     der Server `/.well-known/apple-app-site-association`.
   - In Xcode unter „Signing & Capabilities“ die Fähigkeit „Associated
     Domains“ mit `applinks:www.emp-access.de` und
     `webcredentials:www.emp-access.de` ergänzen.
   - `AppConfig.associatedDomainsEnabled` auf `true` stellen.
2. **Push-Mitteilungen** (APNs): Schlüssel aus dem Entwicklerkonto, Versand im
   Server ergänzen. Die Web-App nutzt Web Push, das gibt es nativ nicht.
3. **TestFlight und App Store**: App-Eintrag in App Store Connect, Symbol und
   Bildschirmfotos.

Noch nicht nativ: Passkey im Profil einrichten und der Beitritt über einen
Familien-Einladungslink (beides geht weiter in der Web-App).
