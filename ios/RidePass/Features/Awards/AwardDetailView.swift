import SwiftUI

/// Ein Award groß: Abzeichen, Fortschritt oder Weg dorthin, Gutschein, Skill
/// und die Reihe, zu der er gehört.
struct AwardDetailView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let awardId: Int

    var body: some View {
        Screen {
            if let home = model.home, let award = home.award(awardId) {
                AwardDetail(award: award, home: home)
            } else if model.home != nil {
                Card {
                    Text("Diesen Award gibt es nicht mehr.")
                        .appFont(14)
                        .foregroundStyle(palette.muted)
                }
            } else {
                LoadingState(error: model.homeError) {
                    await model.refreshHome(force: true)
                }
            }
        }
        .navigationTitle(model.home?.award(awardId)?.categoryLabel ?? "Award")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let home = model.home, let award = home.award(awardId), award.unlocked {
                ToolbarItem(placement: .topBarTrailing) {
                    ShareLink(item: "Award freigeschaltet: \(award.name) am \(home.location).") {
                        Image(systemName: "square.and.arrow.up")
                    }
                    .accessibilityLabel("Teilen")
                }
            }
        }
    }
}

private struct AwardDetail: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let award: Award
    let home: Home
    /// Breite einer Stufe der Reihe; wächst mit der Textgröße, damit die Namen Platz haben.
    @ScaledMetric(relativeTo: .body) private var ladderWidth: CGFloat = 116

    /// Die Reihe: gleiche Zählart im gleichen Zeitraum, vom kleinsten zum größten Ziel.
    private var ladder: [Award] {
        home.awards
            .filter { $0.metric == award.metric && $0.period == award.period }
            .sorted { $0.threshold < $1.threshold }
    }

    var body: some View {
        stage
        if !award.unlocked && award.countable {
            Card(spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Dein Fortschritt").eyebrowStyle(palette.muted)
                    Spacer(minLength: 8)
                    Text(award.progressText)
                        .displayStyle(24)
                        .foregroundStyle(palette.accent)
                }
                ProgressBar(percent: award.percent, height: 14)
                if let note = award.progressNote {
                    Text(note)
                        .appFont(12.5)
                        .foregroundStyle(palette.muted)
                }
            }
        }
        if !award.unlocked && !award.countable, let how = award.howText {
            Card {
                Text("So holst du ihn").eyebrowStyle(palette.muted)
                Text(how)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
        }
        if let label = award.voucherLabel {
            voucherCard(label)
        }
        if let skill = award.skillLabel {
            Card {
                Text("Dein Skill").eyebrowStyle(palette.muted)
                Text(skill)
                    .appFont(17, .bold)
                    .foregroundStyle(palette.text)
                if let note = award.skillNote {
                    Text(note)
                        .appFont(12.5)
                        .foregroundStyle(palette.muted)
                }
                if award.unlocked {
                    Button("Zum Skill") { model.show(nil, in: .vouchers) }
                        .buttonStyle(.appSmall)
                        .padding(.top, 4)
                }
            }
        }
        if award.voucherLabel == nil, let bonus = award.bonus {
            Card {
                Text("Dazu gibt es").eyebrowStyle(palette.muted)
                Text(bonus)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
        }
        if ladder.count > 1 {
            SectionLabel("Die Reihe")
            // Die Reihe beginnt beim Award dieser Seite, nicht ganz links.
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(alignment: .top, spacing: 8) {
                        ForEach(ladder) { step in
                            ladderStep(step)
                                .id(step.id)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 16)
                }
                .onAppear {
                    let current = award.id
                    DispatchQueue.main.async {
                        proxy.scrollTo(current, anchor: .center)
                    }
                }
            }
            .padding(.horizontal, -16)
        }
    }

    private var stage: some View {
        VStack(spacing: 10) {
            BadgeView(badge: award.badge, size: 200)
                .saturation(award.unlocked ? 1 : 0.38)
                .brightness(award.unlocked ? 0 : -0.14)
                .padding(.top, 8)
            HStack(spacing: 6) {
                if !award.unlocked {
                    Image(systemName: "lock.fill").appFont(12, .bold)
                }
                Text(award.unlocked ? "Freigeschaltet am \(award.awardedDay ?? "")" : "Noch gesperrt")
                    .appFont(12, .semibold)
            }
            .foregroundStyle(award.unlocked ? palette.accentSoft : palette.muted)
            .padding(.horizontal, 12)
            .frame(minHeight: 26)
            .background(award.unlocked ? palette.accentBg : palette.line)
            .clipShape(Capsule())
            TierTag(tier: award.tier, label: award.tierLabel)
                .padding(.top, 4)
            Text(award.name)
                .displayStyle(36, heavy: true)
                .foregroundStyle(palette.text)
                .multilineTextAlignment(.center)
            Text(award.text)
                .appFont(15)
                .foregroundStyle(palette.muted)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, 6)
    }

    private func voucherCard(_ label: String) -> some View {
        Card {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "gift.fill")
                    .appFont(20)
                    .foregroundStyle(palette.accent)
                    .frame(width: 30)
                VStack(alignment: .leading, spacing: 4) {
                    Text("Dein Gutschein").eyebrowStyle(palette.muted)
                    Text(label)
                        .appFont(17, .bold)
                        .foregroundStyle(palette.text)
                    if let note = award.rewardNote {
                        Text(note)
                            .appFont(12.5)
                            .foregroundStyle(palette.muted)
                    }
                    if award.unlocked, let voucher = award.voucher, voucher.state == "open" {
                        NavigationLink("Gutschein zeigen", value: Route.voucher(voucher.id))
                            .buttonStyle(.appSmall)
                            .padding(.top, 6)
                    }
                }
            }
        }
    }

    private func ladderStep(_ step: Award) -> some View {
        let current = step.id == award.id
        return NavigationLink(value: Route.award(step.id)) {
            VStack(spacing: 4) {
                BadgeView(badge: step.badge, locked: !step.unlocked, size: 58, noLock: true)
                Text(step.name)
                    .appFont(12, .bold)
                    .foregroundStyle(palette.text)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                if let goal = step.goalText {
                    Text(goal)
                        .appFont(12)
                        .foregroundStyle(palette.muted)
                        .multilineTextAlignment(.center)
                }
                if let short = step.voucherShort {
                    Text(short)
                        .appFont(12, .bold)
                        .foregroundStyle(palette.accent)
                        .lineLimit(1)
                }
            }
            .padding(8)
            .frame(width: ladderWidth)
            .frame(maxHeight: .infinity, alignment: .top)
            .background(palette.card)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(current ? palette.accent : palette.line, lineWidth: current ? 2 : 1))
            .opacity(step.unlocked || current ? 1 : 0.8)
        }
        .buttonStyle(.plain)
        .disabled(current)
        .accessibilityLabel("\(step.name)\(current ? ", dieser Award" : "")\(step.unlocked ? ", freigeschaltet" : "")")
    }
}
