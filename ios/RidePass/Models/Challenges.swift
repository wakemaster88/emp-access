import Foundation

struct ChallengeList: Decodable {
    let version: Int
    let challenges: [Challenge]
    let canVote: Bool
    let canUpload: Bool
    let noVoteText: String
    let emptyText: String
    let anonymousHint: String?
}

struct Challenge: Decodable, Identifiable {
    struct Prize: Decodable {
        let label: String
        let voucher: String?
        let skill: String?
    }

    struct Task: Decodable {
        let percent: Double
        let text: String
        let sideText: String?
    }

    struct Ranking: Decodable {
        struct Row: Decodable, Identifiable, Hashable {
            let rank: Int
            let name: String
            let value: Int
            let me: Bool
            /// Die eigene Zeile steht weiter hinten: davor eine Auslassung zeigen.
            let apart: Bool?

            var id: Int { rank }
        }

        let text: String
        /// Abstand nach vorn, z. B. „Noch 26 Starts bis zum Gewinnplatz“.
        let gapText: String?
        let participantsText: String
        let rows: [Row]
    }

    struct Voting: Decodable {
        struct MyEntry: Decodable {
            let id: Int
            let hidden: Bool
        }

        struct Entry: Decodable, Identifiable, Hashable {
            let id: Int
            let name: String
            let mine: Bool
            let votes: Int?
            let rank: Int?
            let winner: Bool
            let voted: Bool
            let hidden: Bool
            let photo: String
            let thumb: String
        }

        struct Option: Decodable, Identifiable, Hashable {
            let id: Int
            let label: String
            let votes: Int?
            let percent: Double?
            let voted: Bool
        }

        let running: Bool
        let ended: Bool
        let totalVotes: Int
        let myVoted: Bool
        let showResults: Bool
        let myEntry: MyEntry?
        let entries: [Entry]
        let options: [Option]
    }

    let id: Int
    let name: String
    let description: String?
    let kind: String
    let phase: String
    let won: Bool
    let pill: Pill
    let timeText: String
    let ruleText: String
    let standText: String
    let prize: Prize?
    let task: Task?
    let ranking: Ranking?
    let voting: Voting?
}
