#if DEBUG
import SwiftUI

/// Vorschau ohne Server, nur im Debug-Build: Die App zeigt die Vertragsdateien
/// aus `ios/Tests/fixtures` statt echter Antworten. So lässt sich jede Seite im
/// Simulator ansehen und fotografieren, ohne Anmeldung und ohne Kundendaten.
/// Änderungen (Speichern, Abstimmen, Hochladen) gibt es in der Vorschau nicht.
///
/// Start über Startargumente, zum Beispiel:
/// `xcrun simctl launch booted com.tuttenbrocksee.ridepass -RidePassDemo <Ordner> -RidePassDemoScreen awards`
/// Alle Argumente stehen in `ios/README.md`, die Bilder macht `ios/Tests/screenshots.sh`.
enum DemoMode {
    private static let defaults = UserDefaults.standard

    /// Ordner mit den Vertragsdateien; nil = normale App.
    static let directory: URL? = {
        guard let path = defaults.string(forKey: "RidePassDemo"), !path.isEmpty else { return nil }
        return URL(fileURLWithPath: path, isDirectory: true)
    }()

    static var isOn: Bool { directory != nil }

    /// Welche Startseite: `home`, `home-beach` oder `home-guest`.
    static var home: String { defaults.string(forKey: "RidePassDemoHome") ?? "home" }

    /// Welche Seite beim Start offen ist, siehe `AppModel.startDemo()`.
    static var screen: String { defaults.string(forKey: "RidePassDemoScreen") ?? "start" }

    /// Nummer des Awards oder Gutscheins für die Seiten `award` und `voucher`.
    static var id: Int? {
        defaults.object(forKey: "RidePassDemoId") == nil ? nil : defaults.integer(forKey: "RidePassDemoId")
    }

    /// Anfangsposition einer Seite von 0 (oben) bis 1 (unten), für Bilder der unteren Teile.
    static var scrollAnchor: UnitPoint? {
        guard isOn, defaults.object(forKey: "RidePassDemoScroll") != nil else { return nil }
        let y = min(1, max(0, defaults.double(forKey: "RidePassDemoScroll")))
        return UnitPoint(x: 0.5, y: y)
    }

    static func file(_ name: String) -> Data? {
        guard let directory else { return nil }
        return try? Data(contentsOf: directory.appendingPathComponent("\(name).json"))
    }

    /// Antwort auf eine Anfrage der App: die passende Vertragsdatei, sonst 404.
    static func respond(to request: URLRequest) throws -> Data {
        let path = request.url?.path ?? ""
        let method = request.httpMethod ?? "GET"
        var name: String?
        if method == "GET" {
            if path.hasSuffix("/native/home") {
                name = home
            } else if path.hasSuffix("/native/access") {
                name = screen == "access-login" ? "access-login" : "access-setup"
            } else {
                for page in ["challenges", "profile", "recap", "times"] where path.hasSuffix("/native/\(page)") {
                    name = page
                }
            }
        } else if method == "POST", path.hasSuffix("/native/mail") {
            name = screen == "choose-abos" ? "mail-abos" : "mail-persons"
        }
        guard let name, let data = file(name) else {
            throw APIError(status: 404, message: "Das gibt es in der Vorschau nicht.", access: nil)
        }
        return data
    }
}
#endif
