import Foundation

struct Profile: Decodable {
    struct Person: Decodable {
        let firstName: String
        let lastName: String
        /// `YYYY-MM-DD` oder nil.
        let birthDate: String?
        /// Pfad des Profilbilds (mit Sitzung abrufbar).
        let photo: String?
        let email: String?
        let birthDateLocked: Bool
        let editable: Bool
        let managed: Bool
    }

    struct AboCard: Decodable {
        let title: String
        let name: String
        let active: Bool
        let pillText: String
        let text: String
        let areas: [String]
    }

    struct Family: Decodable {
        struct Member: Decodable, Identifiable, Hashable {
            let profileId: Int
            let token: String
            let name: String
            let adult: Bool
            let hasLogin: Bool
            let isSelf: Bool
            /// Unterzeile, z. B. „Kind, ohne eigenen Zugang“.
            let detail: String?
            /// Darf aus der Familie entfernt werden.
            let removable: Bool?

            var id: Int { profileId }

            enum CodingKeys: String, CodingKey {
                case profileId, token, name, adult, hasLogin, detail, removable
                case isSelf = "self"
            }
        }

        let members: [Member]
        let childOfFamily: Bool
        let canLeave: Bool?
        /// Hinweis vor dem Verlassen: Wer aus dem eigenen Kundenkonto mitkommt.
        let leaveNote: String?

        var others: [Member] { members.filter { !$0.isSelf } }
    }

    struct Security: Decodable {
        let hasPassword: Bool
        let passkeys: Int
    }

    /// Verweis unter „Rechtliches und Hilfe“: `help` (Mail oder Website), `privacy`, `imprint`.
    struct Link: Decodable, Identifiable, Hashable {
        let id: String
        let label: String
        let url: String
    }

    /// Sätze zu „App-Konto löschen“; der Server liefert sie nur im eigenen Profil.
    struct DeleteAccount: Decodable {
        let title: String
        let question: String
        let intro: String
        let deletesTitle: String
        let deletes: [String]
        let keepsTitle: String
        let keeps: [String]
        /// Hinweis für Erwachsene einer Familie.
        let familyNote: String?
        let after: String
        let passwordLabel: String
        let confirmLabel: String
        let cancelLabel: String
        let doneText: String
        let needsPassword: Bool
    }

    let version: Int
    let relation: String
    let person: Person
    let subtitle: String?
    let abo: AboCard?
    let kasseCode: Bool
    let nickname: String?
    let showInRanking: Bool
    let canEditNickname: Bool
    let family: Family?
    let security: Security?
    let note: String?
    /// Neuere Felder sind optional, damit die App auch ältere Antworten liest.
    let links: [Link]?
    let deleteAccount: DeleteAccount?

    var isSelf: Bool { relation == "self" }
}

struct Recap: Decodable {
    struct Stat: Decodable, Hashable {
        let value: String
        let title: String
        let note: String?
        let word: Bool
    }

    struct Level: Decodable {
        let name: String
        let nextText: String?
    }

    let version: Int
    let year: Int
    let eyebrow: String
    let number: String
    let unit: String
    let lines: [String]
    let emptyText: String?
    let stats: [Stat]
    let level: Level?
    let otherYear: Int?
    let backYear: Int?
}

struct Times: Decodable {
    struct Schedule: Decodable, Identifiable, Hashable {
        let id: Int
        let name: String
    }

    struct Day: Decodable, Identifiable, Hashable {
        let ymd: String
        let day: Int
        let inMonth: Bool
        let open: Bool
        let hours: String?
        let exception: Bool
        let today: Bool
        let past: Bool
        let label: String

        var id: String { ymd }
    }

    struct ListDay: Decodable, Identifiable, Hashable {
        let ymd: String
        let label: String
        let note: String?
        let hoursText: String
        let open: Bool
        let today: Bool

        var id: String { ymd }
    }

    struct Month: Decodable {
        let key: String
        let title: String
        let prev: String?
        let next: String?
        let days: [Day]
        let listTitle: String
        let list: [ListDay]
        let listEmptyText: String?
        /// „Heute geschlossen. Nächster Tag: …“, nur wenn heute zu ist.
        let todayText: String?
    }

    let version: Int
    let schedules: [Schedule]
    let scheduleId: Int?
    let scheduleName: String?
    let emptyText: String?
    let weekdays: [String]
    let month: Month?
}
