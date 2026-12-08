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
    if home.vouchers.contains(where: { $0.expiresSoon == nil || $0.validityLine == nil }) { return "Angaben zum Ablauf der Gutscheine fehlen" }
    if !home.vouchers.contains(where: { $0.soon }) { return "kein Gutschein, der bald abläuft" }
    if home.vouchersSoonText == nil { return "Hinweis auf bald ablaufende Gutscheine fehlt" }
    return nil
}
check("home-beach", as: Home.self) { $0.isBeach ? nil : "kein Beach Pass" }
check("home-guest", as: Home.self)
check("challenges", as: ChallengeList.self) { list in
    if list.challenges.isEmpty { return "keine Challenges" }
    let rankings = list.challenges.compactMap { $0.ranking }
    if !rankings.contains(where: { $0.gapText != nil }) { return "Abstand zum Gewinnplatz fehlt" }
    if !rankings.contains(where: { $0.rows.contains(where: { $0.apart == true }) }) { return "eigene Zeile mit Auslassung fehlt" }
    return nil
}
check("profile", as: Profile.self) { profile in
    guard let family = profile.family else { return "Familie fehlt" }
    if family.members.contains(where: { $0.detail == nil || $0.removable == nil }) { return "Angaben der Mitglieder fehlen" }
    if family.canLeave == nil { return "canLeave fehlt" }
    let ids = (profile.links ?? []).map { $0.id }
    if !ids.contains("privacy") || !ids.contains("imprint") || !ids.contains("help") { return "Rechtliches und Hilfe fehlen" }
    guard let delete = profile.deleteAccount else { return "App-Konto löschen fehlt" }
    return delete.deletes.isEmpty || delete.keeps.isEmpty ? "Listen zu App-Konto löschen fehlen" : nil
}
check("recap", as: Recap.self) { $0.stats.isEmpty ? "keine Kennzahlen" : nil }
check("times", as: Times.self) { times in
    guard let month = times.month, !month.days.isEmpty else { return "kein Monat" }
    return month.todayText == nil ? "Satz zu heute fehlt" : nil
}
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
