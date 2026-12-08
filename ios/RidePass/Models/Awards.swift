import Foundation

/// Aufdruck in der Mitte eines Abzeichens: Zahl mit Einheit oder ein Symbol.
struct BadgeFace: Decodable, Hashable {
    let big: String?
    let sub: String?
    let icon: String?
    let mark: String?
}

/// Alles, was `BadgeView` zum Zeichnen braucht.
struct BadgeSpec: Hashable {
    let name: String
    let tier: String
    let tierLabel: String
    let shape: String
    let face: BadgeFace
}

struct Award: Decodable, Identifiable, Hashable {
    struct VoucherRef: Decodable, Hashable {
        let id: Int
        let state: String
    }

    let id: Int
    let name: String
    let tier: String
    let tierLabel: String
    let metric: String
    let threshold: Int
    let key: String?
    let shape: String
    let face: BadgeFace
    let period: String
    let category: String
    let categoryLabel: String
    let value: Int
    let unlocked: Bool
    /// Zeitstempel der Vergabe (ISO), für „Zuletzt freigeschaltet“.
    let awardedAt: String?
    let awardedDay: String?
    let lastPeriod: String?
    let text: String
    let countable: Bool
    let percent: Double
    let progressText: String
    let lockedFoot: String
    let remainingText: String
    let progressNote: String?
    let howText: String?
    let goalText: String?
    let voucherLabel: String?
    let voucherShort: String?
    let skillLabel: String?
    let bonus: String?
    let voucher: VoucherRef?
    let rewardNote: String?
    let skillNote: String?

    var badge: BadgeSpec { BadgeSpec(name: name, tier: tier, tierLabel: tierLabel, shape: shape, face: face) }
}

struct AwardGroup: Decodable, Identifiable {
    struct Stat: Decodable {
        let value: String
        let text: String
    }

    struct Tile: Decodable, Identifiable, Hashable {
        let id: Int
        let span: Int
    }

    let category: String
    let label: String
    let chip: String
    let unlocked: Int
    let total: Int
    let stat: Stat?
    let tiles: [Tile]

    var id: String { category }
}

struct AwardsSummary: Decodable {
    struct TierCount: Decodable, Identifiable {
        let tier: String
        let label: String
        let count: Int

        var id: String { tier }
    }

    let unlocked: Int
    let total: Int
    let tiers: [TierCount]
}

/// Frisch vergebener Award, dessen Freischalt-Moment die App noch zeigen soll.
struct Unlock: Decodable, Identifiable, Hashable {
    let awardId: Int
    let milestoneId: Int
    let name: String
    let tier: String
    let tierLabel: String
    let shape: String
    let face: BadgeFace
    let text: String
    let voucherLabel: String?
    let skillLabel: String?
    let bonus: String?
    let voucherId: Int?

    var id: Int { awardId }
    var badge: BadgeSpec { BadgeSpec(name: name, tier: tier, tierLabel: tierLabel, shape: shape, face: face) }
}

struct Voucher: Decodable, Identifiable, Hashable {
    struct AwardRef: Decodable, Hashable {
        let id: Int
        let name: String
        let tier: String
        let tierLabel: String
        let shape: String
        let face: BadgeFace
        let voucherShort: String?

        var badge: BadgeSpec { BadgeSpec(name: name, tier: tier, tierLabel: tierLabel, shape: shape, face: face) }
    }

    let id: Int
    let code: String
    let label: String
    let head: String
    let detail: String?
    let source: String?
    let state: String
    let stateLabel: String
    let validity: String
    /// Läuft in den nächsten 14 Tagen ab.
    let expiresSoon: Bool?
    /// Ganzer Satz zur Gültigkeit, z. B. „Gültig noch 9 Tage“.
    let validityLine: String?
    let stateText: String
    let pastText: String?
    let award: AwardRef?

    var isOpen: Bool { state == "open" }
    var soon: Bool { isOpen && expiresSoon == true }
    var validityText: String { validityLine ?? "Gültig \(validity)" }
}
