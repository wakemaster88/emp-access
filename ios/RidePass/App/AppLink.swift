import Foundation

/// Links zur Kunden-App, die die native App versteht: der Link aus der
/// Anmelde-Mail (`/app/mail/<schlüssel>`) und der persönliche Link (`/app/<token>`).
enum AppLink: Equatable {
    case mail(key: String)
    case token(String)

    private static let reserved: Set<String> = ["mail", "willkommen", "familie"]

    /// Aus eingefügtem Text den Link lesen; nil, wenn es keiner zur App ist.
    static func parse(_ text: String) -> AppLink? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        // In eingefügtem Text den ersten Link suchen (Mails kopieren oft mehr als die Adresse).
        var candidate = trimmed
        if let range = trimmed.range(of: "https://") {
            let rest = trimmed[range.lowerBound...]
            candidate = String(rest.prefix { !$0.isWhitespace && $0 != ">" && $0 != "\"" })
        }
        guard let url = URL(string: candidate) else { return nil }
        return parse(url)
    }

    static func parse(_ url: URL) -> AppLink? {
        let parts = url.path.split(separator: "/").map(String.init)
        guard parts.count >= 2, parts[0] == "app" || parts[0] == "beach" else { return nil }
        if parts[1] == "mail" || parts[1] == "willkommen" {
            guard parts.count >= 3, parts[2].count >= 10 else { return nil }
            return .mail(key: parts[2])
        }
        if reserved.contains(parts[1]) || parts[1].count < 16 { return nil }
        return .token(parts[1])
    }
}
