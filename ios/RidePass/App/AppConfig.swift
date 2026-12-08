import Foundation

/// Feste Werte der App. Geheimnisse gibt es hier keine: Die Sitzung liegt im
/// Schlüsselbund des Geräts, alles andere ist öffentlich.
enum AppConfig {
    /// Server der Kunden-App (dieselbe Adresse wie die Web-App).
    static let baseURL = URL(string: "https://www.emp-access.de")!

    /// Abo-Shop bei anny (Buchung und Bezahlung laufen dort).
    static let aboShopURL = URL(string: "https://anny.co/b/de/tuttenbrocksee")!

    /// Passkeys und der Mail-Link direkt in die App brauchen „Associated
    /// Domains“ (bezahltes Apple-Entwicklerkonto, Team-ID in `IOS_APP_IDS` auf
    /// dem Server). Erst dann auf `true` stellen, siehe `ios/README.md`.
    static let associatedDomainsEnabled = false

    /// Domain der Passkeys (Relying Party): der Host der Web-App.
    static var passkeyDomain: String { baseURL.host ?? "www.emp-access.de" }

    static let sessionCookieName = "rider_session"
}
