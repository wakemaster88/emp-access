import SwiftUI

// MARK: Abo

/// Abo auf der Startseite: Restlaufzeit, offene Zahlung oder der Weg zum Abo-Shop.
struct AboCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let home: Home

    private var abo: Abo { home.abo }

    var body: some View {
        switch abo.kind {
        case "active":
            active
        case "unlimited", "paymentOpen":
            Card(spacing: 6) {
                Text("Dein Abo").eyebrowStyle(palette.muted)
                Text(abo.title)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.text)
                if let text = abo.text {
                    Text(text)
                        .font(.system(size: 14))
                        .foregroundStyle(abo.kind == "paymentOpen" ? palette.soft : palette.muted)
                }
            }
        default:
            offer
        }
    }

    private var active: some View {
        Card(highlighted: abo.soon, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Dein Abo").eyebrowStyle(palette.muted)
                Spacer(minLength: 8)
                if let pill = abo.pill {
                    PillView(text: pill.text, tone: pill.tone)
                }
            }
            Text(abo.name ?? abo.title)
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(palette.text)
            HStack(alignment: .lastTextBaseline, spacing: 8) {
                if let days = abo.daysLeft, days > 0 {
                    Text(String(days))
                        .displayStyle(52, heavy: true)
                        .foregroundStyle(abo.soon ? palette.accent : palette.text)
                }
                if let text = abo.daysText {
                    Text(text)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(palette.soft)
                }
            }
            .accessibilityElement(children: .combine)
            if let percent = abo.percentLeft {
                ProgressBar(percent: percent, height: 8, color: abo.soon ? palette.accent : palette.offer)
            }
            HStack {
                if let since = abo.sinceText {
                    Text(since)
                }
                Spacer(minLength: 8)
                if let until = abo.untilText {
                    Text(until)
                }
            }
            .font(.system(size: 12))
            .foregroundStyle(palette.muted)
            if !abo.areas.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("Gilt für").foregroundStyle(palette.muted)
                    Text(abo.areas.joined(separator: ", ")).foregroundStyle(palette.soft)
                }
                .font(.system(size: 13))
            }
            if let action = abo.action, home.isSelf {
                NavigationLink(action, value: Route.abos)
                    .buttonStyle(.appAccent)
            }
        }
    }

    private var offer: some View {
        Card(spacing: 6) {
            Text(abo.title)
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(palette.text)
            if let text = abo.text {
                Text(text)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.soft)
            }
            if let action = abo.action, home.isSelf {
                NavigationLink(action, value: Route.abos)
                    .buttonStyle(.app)
                    .padding(.top, 6)
            }
            if let hint = abo.hint, home.isSelf {
                Button {
                    model.tab = .profile
                } label: {
                    Text(hint)
                        .font(.system(size: 13))
                        .foregroundStyle(palette.muted)
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                }
                .buttonStyle(.plain)
            }
        }
        .overlay(alignment: .leading) {
            palette.offer.frame(width: 3)
        }
    }
}

// MARK: Betrieb

/// Auslastung am Lift, Öffnungszeit von heute und die Musik-Abstimmung.
struct OccupancyCard: View {
    @Environment(\.palette) private var palette
    let occupancy: Occupancy
    let opening: Opening?
    let vote: MusicVote?
    let hours: Int

    var body: some View {
        Card(spacing: 10) {
            OccupancyBlock(occupancy: occupancy)
            if let opening {
                OpeningRow(opening: opening)
            }
            if let vote {
                MusicVoteView(initial: vote, hours: hours)
            }
        }
    }
}

struct OccupancyBlock: View {
    @Environment(\.palette) private var palette
    let occupancy: Occupancy

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(occupancy.title).eyebrowStyle(palette.muted)
                Spacer(minLength: 8)
                Text(occupancy.standText)
                    .font(.system(size: 12))
                    .foregroundStyle(palette.muted)
            }
            HStack(alignment: .firstTextBaseline) {
                Text(occupancy.label)
                    .displayStyle(30)
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                if let side = occupancy.sideText {
                    Text(side)
                        .font(.system(size: 14))
                        .foregroundStyle(palette.muted)
                }
            }
            if occupancy.level != "closed" {
                ProgressBar(percent: occupancy.percent, color: color)
            }
            if let note = occupancy.note {
                Text(note)
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var color: Color {
        switch occupancy.level {
        case "low": return palette.accentSoft
        case "medium": return palette.offer
        default: return palette.accent
        }
    }
}

/// Öffnungszeit von heute, führt zum Kalender.
struct OpeningRow: View {
    @Environment(\.palette) private var palette
    let opening: Opening

    var body: some View {
        NavigationLink(value: Route.times) {
            HStack(spacing: 10) {
                Image(systemName: "clock")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(opening.open ? palette.accentSoft : palette.muted)
                Text(opening.text)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(opening.open ? palette.text : palette.soft)
                    .multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                HStack(spacing: 3) {
                    Text("Kalender")
                    Image(systemName: "chevron.right").font(.system(size: 11, weight: .bold))
                }
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(palette.link)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 44)
            .background(opening.open ? palette.accentBg : palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Strandbad: Auslastung und Öffnungszeit.
struct BeachCard: View {
    @Environment(\.palette) private var palette
    let beach: Occupancy?
    let opening: Opening?

    var body: some View {
        Card(spacing: 10) {
            if let beach {
                OccupancyBlock(occupancy: beach)
            } else if let name = opening?.scheduleName {
                Text(name).eyebrowStyle(palette.muted)
            }
            if let opening {
                OpeningRow(opening: opening)
            }
        }
    }
}

// MARK: Angebote

struct OfferCard: View {
    @Environment(\.palette) private var palette
    let offer: Offer

    var body: some View {
        Card(spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(offer.title)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                if let until = offer.untilText {
                    Text(until)
                        .font(.system(size: 12))
                        .foregroundStyle(palette.muted)
                }
            }
            if let text = offer.text, !text.isEmpty {
                Text(text)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.soft)
            }
        }
        .overlay(alignment: .leading) {
            palette.offer.frame(width: 3)
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: Challenge

/// Die wichtigste laufende Challenge; führt zum Reiter „Challenges“.
struct ChallengeTeaser: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let challenge: Challenge

    var body: some View {
        Button {
            model.tab = .challenges
        } label: {
            Card(spacing: 8) {
                HStack(alignment: .firstTextBaseline) {
                    Text(challenge.name)
                        .displayStyle(24)
                        .foregroundStyle(palette.text)
                        .multilineTextAlignment(.leading)
                    Spacer(minLength: 8)
                    PillView(text: challenge.pill.text, tone: challenge.pill.tone)
                }
                Text(challenge.standText)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.text)
                if let task = challenge.task {
                    ProgressBar(percent: task.percent, height: 8)
                }
                Text(challenge.ruleText)
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
                    .multilineTextAlignment(.leading)
            }
        }
        .buttonStyle(.plain)
    }
}

// MARK: Gutscheine

struct VoucherTeasers: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let home: Home

    private var open: [Voucher] { home.vouchers.filter { $0.isOpen } }

    var body: some View {
        SectionHeader(title: "Gutscheine") {
            Button("alle ansehen") { model.tab = .vouchers }
        }
        if open.isEmpty {
            if !home.nextVoucherText.isEmpty {
                Card {
                    Text(home.nextVoucherText)
                        .font(.system(size: 14))
                        .foregroundStyle(palette.muted)
                }
            }
        } else {
            ForEach(open.prefix(3)) { voucher in
                NavigationLink(value: Route.voucher(voucher.id)) {
                    Card {
                        HStack(spacing: 12) {
                            if let award = voucher.award {
                                BadgeView(badge: award.badge, size: 44)
                            } else {
                                Image(systemName: "gift.fill")
                                    .font(.system(size: 20))
                                    .foregroundStyle(palette.accent)
                                    .frame(width: 44)
                            }
                            VStack(alignment: .leading, spacing: 2) {
                                Text(voucher.label)
                                    .font(.system(size: 15, weight: .bold))
                                    .foregroundStyle(palette.text)
                                    .multilineTextAlignment(.leading)
                                Text(voucher.validity)
                                    .font(.system(size: 12))
                                    .foregroundStyle(palette.muted)
                            }
                            Spacer(minLength: 8)
                            SmallAction(text: "Zeigen")
                        }
                    }
                }
                .buttonStyle(.plain)
            }
        }
    }
}

// MARK: Awards

struct AwardsTeaser: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let home: Home

    private var earned: [Award] { home.earnedAwardIds.compactMap { home.award($0) } }

    var body: some View {
        if !home.awards.isEmpty {
            SectionHeader(title: "Awards · \(home.awardsSummary.unlocked) von \(home.awardsSummary.total)") {
                Button("alle ansehen") { model.tab = .awards }
            }
            if !earned.isEmpty {
                Button {
                    model.tab = .awards
                } label: {
                    Card {
                        HStack(spacing: 6) {
                            ForEach(earned.prefix(5)) { award in
                                BadgeView(badge: award.badge, size: 54)
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "chevron.right")
                                .font(.system(size: 13, weight: .bold))
                                .foregroundStyle(palette.muted)
                        }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(home.awardsSummary.unlocked) Awards freigeschaltet, alle ansehen")
            }
            if let next = home.award(home.nextAwardId) {
                NextAwardCard(award: next)
            }
        }
    }
}

/// „Nächster Award“ mit Fortschritt, auf Start und im Trophy Case.
struct NextAwardCard: View {
    @Environment(\.palette) private var palette
    let award: Award

    private var text: String {
        var parts = award.remainingText
        if let voucher = award.voucherLabel { parts += " Dafür gibt es: \(voucher)." }
        if let skill = award.skillLabel { parts += " Dazu der Skill: \(skill)." }
        return parts
    }

    var body: some View {
        NavigationLink(value: Route.award(award.id)) {
            Card {
                HStack(alignment: .top, spacing: 14) {
                    BadgeView(badge: award.badge, size: 84)
                        .saturation(0.25)
                        .opacity(0.8)
                    VStack(alignment: .leading, spacing: 5) {
                        Text("Nächster Award · \(award.tierLabel)").eyebrowStyle(palette.muted)
                        Text(award.name)
                            .displayStyle(24)
                            .foregroundStyle(palette.text)
                            .multilineTextAlignment(.leading)
                        Text(text)
                            .font(.system(size: 13))
                            .foregroundStyle(palette.muted)
                            .multilineTextAlignment(.leading)
                        if award.countable {
                            ProgressBar(percent: award.percent, height: 8)
                            Text(award.progressText)
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(palette.soft)
                        }
                    }
                }
            }
        }
        .buttonStyle(.plain)
    }
}

// MARK: Saison

struct SeasonCard: View {
    @Environment(\.palette) private var palette
    let home: Home

    private var season: Season { home.season }

    var body: some View {
        SectionHeader(title: "Deine Saison \(String(season.year))") {
            if season.showRecap {
                NavigationLink("Rückblick", value: Route.recap)
            }
        }
        Card(spacing: 8) {
            if let level = season.levelName {
                HStack(alignment: .firstTextBaseline) {
                    Text(level)
                        .displayStyle(28)
                        .foregroundStyle(palette.text)
                    Spacer(minLength: 8)
                    if let next = season.nextText {
                        Text(next)
                            .font(.system(size: 13))
                            .foregroundStyle(palette.muted)
                    }
                }
            }
            if let percent = season.percent {
                ProgressBar(percent: percent, height: 8)
            }
            Text(season.summary)
                .font(.system(size: 14))
                .foregroundStyle(palette.soft)
        }
        .accessibilityElement(children: .combine)
    }
}
