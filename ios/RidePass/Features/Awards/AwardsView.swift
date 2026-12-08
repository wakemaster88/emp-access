import SwiftUI

/// Trophy Case: alle Awards mit Stand, der nächste Award und offene Gutscheine.
struct AwardsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        Screen(topPadding: 0, statusBar: model.home == nil ? nil : palette.brand) {
            if let home = model.home {
                AwardsHero(summary: home.awardsSummary)
                ViewingBanner()
                AwardsOverview(home: home)
                ForEach(home.awardGroups) { group in
                    AwardGroupSection(group: group, home: home)
                        .id("aw-\(group.category)")
                }
            } else {
                LoadingState(error: model.homeError) {
                    await model.refreshHome(force: true)
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }
}

/// Farbe einer Seltenheit (Bronze, Silver, Gold, Legendary).
func tierColor(_ tier: String) -> Color {
    BadgeTone.tier(tier).glow
}

/// Seltenheit als farbiges Wort.
struct TierTag: View {
    let tier: String
    let label: String

    var body: some View {
        Text(label)
            .font(.system(size: 11, weight: .heavy))
            .tracking(0.8)
            .textCase(.uppercase)
            .foregroundStyle(tierColor(tier))
    }
}

private struct AwardsHero: View {
    @Environment(\.palette) private var palette
    let summary: AwardsSummary

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Deine Awards")
                .font(.system(size: 12, weight: .semibold))
                .tracking(1)
                .textCase(.uppercase)
                .foregroundStyle(Color.white.opacity(0.85))
            Text("Trophy Case")
                .displayStyle(48, heavy: true)
                .foregroundStyle(Color.white)
            HStack(alignment: .center, spacing: 16) {
                HStack(alignment: .lastTextBaseline, spacing: 2) {
                    Text(String(summary.unlocked))
                        .displayStyle(56, heavy: true)
                        .foregroundStyle(palette.accent)
                    Text("/\(summary.total)")
                        .displayStyle(26)
                        .foregroundStyle(Color.white.opacity(0.8))
                }
                FlowLayout(spacing: 10) {
                    ForEach(summary.tiers) { tier in
                        HStack(spacing: 5) {
                            Circle()
                                .fill(tierColor(tier.tier))
                                .frame(width: 9, height: 9)
                            Text("\(tier.count) \(tier.label)")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(Color.white.opacity(0.9))
                        }
                    }
                }
            }
            ProgressBar(percent: summary.total > 0 ? Double(summary.unlocked) / Double(summary.total) * 100 : 0, height: 8)
                .accessibilityHidden(true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16)
        .padding(.top, 14)
        .padding(.bottom, 50)
        .background(HeroBackground())
        .padding(.horizontal, -16)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Trophy Case. \(summary.unlocked) von \(summary.total) Awards freigeschaltet")
    }
}

/// Oben im Trophy Case: Hinweise, nächster Award, offene Gutscheine, Sprungmarken, zuletzt freigeschaltet.
private struct AwardsOverview: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @Environment(\.scrollProxy) private var scrollProxy
    let home: Home

    private var openVouchers: [Voucher] { home.vouchers.filter { $0.isOpen } }

    private var recent: [Award] {
        home.awards
            .filter { $0.unlocked }
            .sorted { ($0.awardedAt ?? "") > ($1.awardedAt ?? "") }
            .prefix(3)
            .map { $0 }
    }

    var body: some View {
        if home.awards.isEmpty {
            Card {
                Text("Hier stehen bald deine Awards. Schau später noch einmal rein.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.muted)
            }
        } else if !home.enabled {
            Card {
                Text("Die Zählung ist gerade pausiert. Deine bisherigen Awards bleiben erhalten.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.muted)
            }
        }
        if let next = home.award(home.nextAwardId) {
            NextAwardCard(award: next)
        }
        if !openVouchers.isEmpty {
            vouchersCard
        }
        if home.awardGroups.count > 1 {
            FlowLayout(spacing: 6) {
                ForEach(home.awardGroups) { group in
                    Button {
                        withAnimation { scrollProxy?.scrollTo("aw-\(group.category)", anchor: .top) }
                    } label: {
                        Text(group.chip)
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(palette.text)
                            .padding(.horizontal, 13)
                            .frame(minHeight: 36)
                            .background(palette.line)
                            .clipShape(Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        if !recent.isEmpty {
            SectionLabel("Zuletzt freigeschaltet")
            HStack(alignment: .top, spacing: 8) {
                ForEach(recent) { award in
                    NavigationLink(value: Route.award(award.id)) {
                        VStack(spacing: 4) {
                            BadgeView(badge: award.badge, size: 68)
                            Text(award.name)
                                .font(.system(size: 13, weight: .bold))
                                .foregroundStyle(palette.text)
                                .multilineTextAlignment(.center)
                                .lineLimit(2)
                            if let day = award.awardedDay {
                                Text(day)
                                    .font(.system(size: 11))
                                    .foregroundStyle(palette.muted)
                            }
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    private var vouchersCard: some View {
        Button {
            model.tab = .vouchers
        } label: {
            Card {
                HStack(spacing: 12) {
                    Image(systemName: "gift.fill")
                        .font(.system(size: 20))
                        .foregroundStyle(palette.accent)
                        .frame(width: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(openVouchers.count == 1 ? "1 Gutschein offen" : "\(openVouchers.count) Gutscheine offen")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(palette.text)
                        Text(openVouchers.prefix(3).map { $0.award?.voucherShort ?? $0.label }.joined(separator: " · "))
                            .font(.system(size: 12.5))
                            .foregroundStyle(palette.muted)
                            .multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 8)
                    Text("Einlösen ›")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(palette.accent)
                }
            }
        }
        .buttonStyle(.plain)
    }
}

/// Eine Reihe (Starts, Besuchstage, Specials, Treue) als Raster mit drei Spalten.
private struct AwardGroupSection: View {
    @Environment(\.palette) private var palette
    let group: AwardGroup
    let home: Home

    /// Kacheln zeilenweise packen: je Zeile höchstens drei Spalten.
    private var rows: [[AwardGroup.Tile]] {
        var rows: [[AwardGroup.Tile]] = []
        var current: [AwardGroup.Tile] = []
        var used = 0
        for tile in group.tiles {
            let span = min(3, max(1, tile.span))
            if used + span > 3 {
                rows.append(current)
                current = []
                used = 0
            }
            current.append(tile)
            used += span
        }
        if !current.isEmpty { rows.append(current) }
        return rows
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(group.label).eyebrowStyle(palette.muted)
                Spacer(minLength: 8)
                Text("\(group.unlocked) / \(group.total)")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(palette.muted)
            }
            .padding(.top, 6)
            if let stat = group.stat {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(stat.value)
                        .displayStyle(24)
                        .foregroundStyle(palette.text)
                    Text(stat.text)
                        .font(.system(size: 13))
                        .foregroundStyle(palette.muted)
                }
            }
            ForEach(rows.indices, id: \.self) { index in
                SpanRow(spacing: 8) {
                    ForEach(rows[index]) { tile in
                        if let award = home.award(tile.id) {
                            AwardTile(award: award, span: min(3, max(1, tile.span)))
                                .span(min(3, max(1, tile.span)))
                        }
                    }
                }
            }
        }
    }
}

/// Zeile im Dreier-Raster: Kacheln sind eine, zwei oder drei Spalten breit und gleich hoch.
struct SpanRow: Layout {
    var columns = 3
    var spacing: CGFloat = 8

    private func width(of view: LayoutSubview, total: CGFloat) -> CGFloat {
        let unit = (total - spacing * CGFloat(columns - 1)) / CGFloat(columns)
        let span = CGFloat(min(columns, max(1, view[SpanKey.self])))
        return unit * span + spacing * (span - 1)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let total = proposal.width ?? 320
        var height: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(ProposedViewSize(width: width(of: view, total: total), height: nil))
            height = max(height, size.height)
        }
        return CGSize(width: total, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        for view in subviews {
            let w = width(of: view, total: bounds.width)
            view.place(at: CGPoint(x: x, y: bounds.minY), proposal: ProposedViewSize(width: w, height: bounds.height))
            x += w + spacing
        }
    }
}

private struct SpanKey: LayoutValueKey {
    static let defaultValue = 1
}

extension View {
    /// Breite einer Kachel in Spalten (für `SpanRow`).
    func span(_ columns: Int) -> some View {
        layoutValue(key: SpanKey.self, value: columns)
    }
}

/// Kachel eines Awards im Trophy Case.
private struct AwardTile: View {
    @Environment(\.palette) private var palette
    let award: Award
    let span: Int

    var body: some View {
        NavigationLink(value: Route.award(award.id)) {
            Group {
                if span > 1 {
                    wide
                } else {
                    narrow
                }
            }
            .padding(10)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: span > 1 ? .leading : .top)
            .background(palette.card)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(
                RoundedRectangle(cornerRadius: 6)
                    .stroke(award.unlocked ? tierColor(award.tier).opacity(0.55) : palette.line, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }

    private var narrow: some View {
        VStack(spacing: 5) {
            BadgeView(badge: award.badge, locked: !award.unlocked, size: 78)
            name.multilineTextAlignment(.center)
            if award.unlocked {
                TierTag(tier: award.tier, label: award.tierLabel)
            } else {
                if award.countable {
                    ProgressBar(percent: award.percent, height: 5)
                }
                foot
            }
            RewardLine(award: award)
        }
    }

    private var wide: some View {
        HStack(alignment: .center, spacing: 12) {
            BadgeView(badge: award.badge, locked: !award.unlocked, size: span == 2 ? 80 : 96)
            VStack(alignment: .leading, spacing: 5) {
                TierTag(tier: award.tier, label: award.tierLabel)
                name.multilineTextAlignment(.leading)
                if span == 3 {
                    Text(award.text)
                        .font(.system(size: 13))
                        .foregroundStyle(palette.muted)
                        .multilineTextAlignment(.leading)
                }
                if !award.unlocked {
                    if award.countable {
                        HStack(spacing: 8) {
                            ProgressBar(percent: award.percent, height: 5)
                            foot
                        }
                    } else {
                        foot
                    }
                }
                if award.voucherShort != nil {
                    HStack(spacing: 8) {
                        RewardLine(award: award)
                        if span == 3, let bonus = award.bonus {
                            Text("+ \(bonus)")
                                .font(.system(size: 12))
                                .foregroundStyle(palette.muted)
                                .lineLimit(1)
                        }
                    }
                }
            }
        }
    }

    private var name: some View {
        Text(award.name)
            .font(.system(size: 13, weight: .bold))
            .foregroundStyle(award.unlocked ? palette.text : palette.soft)
            .lineLimit(2)
            .minimumScaleFactor(0.85)
    }

    private var foot: some View {
        Text(award.lockedFoot)
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(palette.muted)
            .lineLimit(1)
            .fixedSize(horizontal: true, vertical: false)
    }
}

/// Zeile unter einer Kachel: gelb = Gutschein wartet, Haken = eingelöst, grau = gibt es beim Freischalten.
struct RewardLine: View {
    @Environment(\.palette) private var palette
    let award: Award

    private var state: String {
        guard award.unlocked else { return "locked" }
        switch award.voucher?.state {
        case "open": return "open"
        case "redeemed": return "done"
        default: return "locked"
        }
    }

    var body: some View {
        if let short = award.voucherShort {
            HStack(spacing: 4) {
                Image(systemName: state == "done" ? "checkmark" : "gift")
                    .font(.system(size: 10, weight: .bold))
                Text(short)
                    .font(.system(size: 11, weight: .bold))
                    .lineLimit(1)
            }
            .foregroundStyle(state == "open" ? palette.accent : palette.muted)
        }
    }
}
