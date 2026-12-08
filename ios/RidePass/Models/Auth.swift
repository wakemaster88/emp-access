import Foundation

/// `GET /api/rider/<token>/native/access`: hinein, anmelden oder Zugang einrichten.
struct Access: Decodable {
    struct Holder: Decodable {
        let token: String
        let name: String
    }

    let version: Int
    let token: String
    /// "ok", "login", "setup" oder "held".
    let access: String
    let label: String
    let title: String
    let text: String
    let hasPassword: Bool
    let hasPasskey: Bool
    let maskedEmail: String?
    let holder: Holder?
}

/// `POST /api/rider/native/mail`: Link aus der Anmelde-Mail einlösen.
struct MailLinkResult: Decodable {
    struct Person: Decodable, Identifiable, Hashable {
        let id: Int
        let name: String
        let detail: String
    }

    struct AboChoice: Decodable, Identifiable, Hashable {
        let ticketId: Int
        let holder: String
        let aboName: String
        let runtime: String
        let expired: Bool

        var id: Int { ticketId }
    }

    let version: Int
    /// "ready" oder "choose".
    let state: String
    // state == "ready"
    let token: String?
    let signedIn: Bool?
    // state == "choose"
    let kind: String?
    let title: String?
    let text: String?
    let persons: [Person]?
    let guess: Int?
    let noneLabel: String?
    let noneDetail: String?
    let abos: [AboChoice]?
    let hint: String?
}

/// `POST /api/rider/onboarding` und `POST /api/rider/passkey/login`.
struct TokenResult: Decodable {
    let token: String?
    let signedIn: Bool?
    let url: String?
}

struct OkResult: Decodable {
    let ok: Bool?
}

struct SkillResult: Decodable {
    let ok: Bool?
    let text: String?
}

struct KasseCode: Decodable {
    let code: String
    let expiresAt: String
}

struct FamilyResult: Decodable {
    let ok: Bool?
    /// Aktion "invite": Pfad des Einladungslinks.
    let path: String?
    /// Aktion "mail": was mit der Einladung geschah.
    let result: String?
}

struct ErrorBody: Decodable {
    let error: String?
    let access: String?
}
