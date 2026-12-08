import Foundation

// Antworten der Schnittstelle `/api/rider/<token>/native/…` (src/lib/rider-native.ts).
// Der Server rechnet die Texte aus, die App stellt nur dar. Neue Felder kommen
// dazu, bestehende bleiben: Unbekanntes wird überlesen. Die Dateien unter
// `ios/Tests/fixtures/` halten die Form fest; `Tests/DecodeFixtures` liest sie
// im Build mit genau diesen Modellen ein.

struct Home: Decodable {
    let version: Int
    let generatedAt: String
    let token: String
    let viewerToken: String
    let relation: String
    let viewingName: String?
    let pass: String
    let passName: String
    let passWord: String
    let accountName: String
    let location: String
    let enabled: Bool
    let dayGuest: Bool
    let greeting: String
    let firstName: String
    let nickname: String?
    let showInRanking: Bool
    let persons: [HomePerson]
    let temps: Temps
    let news: [NewsItem]
    let today: Today?
    let birthday: GreetingCard?
    let holiday: GreetingCard?
    let skills: [Skill]
    let konto: Konto?
    let abo: Abo
    let occupancy: Occupancy?
    let opening: Opening?
    let beach: Occupancy?
    let beachOpening: Opening?
    let musicVote: MusicVote?
    let musicVoteActiveHours: Int
    let calculator: TitleText?
    let offers: [Offer]
    let challenge: Challenge?
    let vouchers: [Voucher]
    /// Hinweis, wenn offene Gutscheine bald ablaufen.
    let vouchersSoonText: String?
    let nextVoucherText: String
    let soonAwardIds: [Int]
    let awards: [Award]
    let awardGroups: [AwardGroup]
    let awardsSummary: AwardsSummary
    let nextAwardId: Int?
    let earnedAwardIds: [Int]
    let unlocks: [Unlock]
    let unlockStats: [ValueLabel]
    let season: Season
    let stats: Stats
    let notes: [String]

    var isBeach: Bool { pass == "BEACH" }
    var isSelf: Bool { relation == "self" }
    var canManage: Bool { relation == "self" || relation == "manage" }

    func award(_ id: Int?) -> Award? {
        guard let id else { return nil }
        return awards.first { $0.id == id }
    }

    func voucher(_ id: Int?) -> Voucher? {
        guard let id else { return nil }
        return vouchers.first { $0.id == id }
    }
}

struct HomePerson: Decodable, Identifiable, Hashable {
    let token: String
    let name: String
    let initial: String
    let isSelf: Bool
    let current: Bool

    var id: String { token }

    enum CodingKeys: String, CodingKey {
        case token, name, initial, current
        case isSelf = "self"
    }
}

struct Temps: Decodable {
    let air: String?
    let water: String?
}

struct NewsItem: Decodable, Identifiable {
    let id: Int
    let title: String
    let text: String?
    let dateText: String?
}

struct Offer: Decodable, Identifiable {
    let id: Int
    let title: String
    let text: String?
    let untilText: String?
}

struct TitleText: Decodable {
    let title: String
    let text: String
}

struct ValueLabel: Decodable, Hashable {
    let value: String
    let label: String
}

struct Today: Decodable {
    struct Stat: Decodable, Hashable {
        let value: String
        let small: String?
        let label: String
    }

    struct Unlocked: Decodable {
        let title: String
        let names: String
        let awardIds: [Int]
    }

    struct Task: Decodable {
        let name: String
        let text: String
        let percent: Double
    }

    let header: String
    let stats: [Stat]
    let text: String
    let recordText: String?
    let coldText: String?
    let unlocked: Unlocked?
    let task: Task?
}

struct GreetingCard: Decodable {
    struct Gift: Decodable {
        let id: Int
        let title: String
        let validity: String
    }

    struct Announce: Decodable {
        let on: Bool
    }

    let label: String
    let title: String
    let text: String?
    let gift: Gift?
    let notes: [String]
    let announce: Announce?
}

struct Skill: Decodable, Identifiable {
    struct Option: Decodable, Identifiable, Hashable {
        let key: String
        let name: String

        var id: String { key }
    }

    let id: Int
    let name: String
    let description: String?
    let kind: String
    let left: Int
    let leftText: String
    let action: String
    let blocked: Bool
    let blockText: String?
    let sourceText: String
    let options: [Option]

    var isMusic: Bool { kind == "MUSIC" }
}

struct Konto: Decodable {
    struct OpenAbo: Decodable, Identifiable {
        let ticketId: Int
        let aboName: String
        let runtime: String
        let lastName: String?

        var id: Int { ticketId }
    }

    struct Person: Decodable, Identifiable, Hashable {
        let id: Int
        let label: String
    }

    let abos: [OpenAbo]
    let persons: [Person]
}

struct Pill: Decodable, Hashable {
    let text: String
    let tone: String
}

struct Abo: Decodable {
    let kind: String
    let name: String?
    let title: String
    let text: String?
    let pill: Pill?
    let soon: Bool
    let daysLeft: Int?
    let daysText: String?
    let percentLeft: Double?
    let sinceText: String?
    let untilText: String?
    let areas: [String]
    let action: String?
    let hint: String?
    let shopIntro: String
}

struct Occupancy: Decodable {
    let title: String
    let standText: String
    let label: String
    let level: String
    let percent: Double
    let sideText: String?
    let note: String?
}

struct Opening: Decodable {
    let open: Bool
    let text: String
    let scheduleName: String?
}

struct MusicVote: Decodable {
    struct Option: Decodable, Identifiable, Hashable {
        let key: String
        let kind: String
        let name: String
        let votes: Int

        var id: String { key }
    }

    /// Zonennamen, z. B. „Insel“.
    let place: String
    let options: [Option]
    let myOption: String?
    let canVote: Bool
    let playingOption: String?
    let playingName: String?
    let holdUntil: String?
    let holdBy: String?
    let nextSwitchAt: String?
    let voters: Int

    enum CodingKeys: String, CodingKey {
        case options, myOption, canVote, playingOption, playingName, holdUntil, holdBy, nextSwitchAt, voters
        case place = "where"
    }
}

/// Antwort von `GET`/`POST /api/rider/<token>/music-vote`.
struct MusicVoteResponse: Decodable {
    let view: MusicVote?
}

struct Season: Decodable {
    let year: Int
    let levelName: String?
    let nextText: String?
    let percent: Double?
    let summary: String
    let showRecap: Bool
}

struct Stats: Decodable {
    let visitDays: Int
    let starts: Int
    let startsTotal: Int
    let streakWeeks: Int
    let seasons: Int
    let seasonsSince: Int?
}
