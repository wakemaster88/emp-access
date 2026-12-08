import Foundation

// Vertragsprüfung zwischen Server und App: Liest jede Datei unter
// `ios/Tests/fixtures` mit genau den Modellen ein, die auch die App benutzt
// (`ios/RidePass/Models`). Die Dateien schreibt der Server-Test
// `src/lib/rider-native.test.ts` aus denselben Funktionen, die die
// Schnittstelle bedienen. Ändert sich dort ein Feld, das die App braucht,
// scheitert dieser Lauf im Build (Workflow `ios.yml`), nicht erst beim Kunden.
//
// Aufruf: swiftc ios/RidePass/Models/*.swift ios/Tests/DecodeFixtures/main.swift -o decode && ./decode ios/Tests/fixtures

let directory = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "ios/Tests/fixtures")
var failures = 0
var checked = 0

func check<T: Decodable>(_ name: String, as type: T.Type, _ verify: (T) -> String? = { _ in nil }) {
    checked += 1
    let url = directory.appendingPathComponent("\(name).json")
    do {
        let value = try JSONDecoder().decode(T.self, from: Data(contentsOf: url))
        if let problem = verify(value) {
            failures += 1
            print("FEHLER \(name).json: \(problem)")
        } else {
            print("ok     \(name).json")
        }
    } catch {
        failures += 1
        print("FEHLER \(name).json: \(error)")
    }
}

check("home", as: Home.self) { home in
    if home.awards.isEmpty { return "keine Awards" }
    if home.vouchers.isEmpty { return "keine Gutscheine" }
    if home.musicVote?.place.isEmpty != false { return "Musik-Abstimmung fehlt" }
    if home.persons.first(where: { $0.isSelf }) == nil { return "eigene Person fehlt" }
    return nil
}
check("home-beach", as: Home.self) { $0.isBeach ? nil : "kein Beach Pass" }
check("home-guest", as: Home.self)
check("challenges", as: ChallengeList.self) { $0.challenges.isEmpty ? "keine Challenges" : nil }
check("profile", as: Profile.self) { profile in
    guard let family = profile.family else { return "Familie fehlt" }
    if family.members.contains(where: { $0.detail == nil || $0.removable == nil }) { return "Angaben der Mitglieder fehlen" }
    return family.canLeave == nil ? "canLeave fehlt" : nil
}
check("recap", as: Recap.self) { $0.stats.isEmpty ? "keine Kennzahlen" : nil }
check("times", as: Times.self) { $0.month?.days.isEmpty == false ? nil : "kein Monat" }
check("access-setup", as: Access.self) { $0.access == "setup" ? nil : "falscher Zustand" }
check("access-login", as: Access.self) { $0.access == "login" ? nil : "falscher Zustand" }
check("mail-persons", as: MailLinkResult.self) { $0.persons?.isEmpty == false ? nil : "keine Personen" }
check("mail-abos", as: MailLinkResult.self) { $0.abos?.isEmpty == false ? nil : "keine Abos" }

// Jede Datei im Ordner muss geprüft sein, damit eine neue nicht unbemerkt bleibt.
let files = ((try? FileManager.default.contentsOfDirectory(atPath: directory.path)) ?? []).filter { $0.hasSuffix(".json") }
if files.count != checked {
    failures += 1
    print("FEHLER: \(files.count) Dateien im Ordner, aber \(checked) geprüft. Bitte hier ergänzen.")
}

if failures > 0 {
    print("\(failures) Fehler.")
    exit(1)
}
print("Alle \(checked) Vertragsdateien passen zu den Modellen der App.")
