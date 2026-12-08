import SwiftUI

/// Challenges: laufende, kommende und beendete, mit Rangliste, Aufgabe,
/// Foto-Wettbewerb und Abstimmung.
struct ChallengesView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var list: ChallengeList?
    @State private var error: String?

    var body: some View {
        Screen(refresh: { await load() }) {
            ViewingBanner()
            Text("Challenges")
                .displayStyle(40, heavy: true)
                .foregroundStyle(palette.text)
            if let list {
                content(list)
            } else {
                LoadingState(error: error) {
                    await load()
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .task(id: model.currentToken) {
            list = nil
            await load()
        }
        .onChange(of: model.tab) { _, tab in
            if tab == .challenges { Task { await load() } }
        }
    }

    @ViewBuilder private func content(_ list: ChallengeList) -> some View {
        let running = list.challenges.filter { $0.phase == "running" }
        let upcoming = list.challenges.filter { $0.phase == "upcoming" }
        let ended = list.challenges.filter { $0.phase == "ended" }
        if list.challenges.isEmpty {
            Card {
                Text(list.emptyText)
                    .appFont(14)
                    .foregroundStyle(palette.muted)
            }
        }
        ForEach(running) { challenge in
            ChallengeCard(challenge: challenge, list: list, reload: load)
        }
        if !upcoming.isEmpty {
            SectionLabel("Demnächst")
            ForEach(upcoming) { challenge in
                ChallengeCard(challenge: challenge, list: list, reload: load)
            }
        }
        if !ended.isEmpty {
            SectionLabel("Beendet")
            ForEach(ended) { challenge in
                ChallengeCard(challenge: challenge, list: list, reload: load)
            }
        }
        if let hint = list.anonymousHint {
            Card {
                Text(hint)
                    .appFont(14)
                    .foregroundStyle(palette.muted)
                if model.home?.isSelf == true {
                    Button("Zum Profil") { model.tab = .profile }
                        .buttonStyle(.appSmall)
                }
            }
        }
    }

    private func load() async {
        guard let token = model.currentToken else { return }
        do {
            let fresh: ChallengeList = try await model.api.get(model.path("native/challenges"))
            guard token == model.currentToken else { return }
            list = fresh
            error = nil
        } catch let failure as APIError where !failure.needsLogin {
            if list == nil { error = failure.message }
        } catch {
            await model.report(error)
        }
    }
}

private struct ChallengeCard: View {
    @Environment(\.palette) private var palette
    let challenge: Challenge
    let list: ChallengeList
    let reload: () async -> Void

    var body: some View {
        Card(spacing: 10) {
            SplitRow(alignment: .top, gap: 28, trailingFirst: true) {
                Text(challenge.name)
                    .displayStyle(28)
                    .foregroundStyle(palette.text)
                    .multilineTextAlignment(.leading)
            } trailing: {
                PillView(text: challenge.pill.text, tone: challenge.pill.tone)
            }
            if let description = challenge.description, !description.isEmpty {
                Text(description)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
            prize
            if let task = challenge.task {
                ProgressBar(percent: task.percent)
                HStack(alignment: .firstTextBaseline) {
                    Text(task.text)
                        .appFont(15, .bold)
                        .foregroundStyle(palette.text)
                    Spacer(minLength: 8)
                    if let side = task.sideText {
                        Text(side)
                            .appFont(13)
                            .foregroundStyle(palette.muted)
                    }
                }
            }
            if let ranking = challenge.ranking {
                rankingBlock(ranking)
            }
            if let voting = challenge.voting {
                ChallengeVoting(challenge: challenge, voting: voting, list: list, reload: reload)
            }
        }
    }

    @ViewBuilder private var prize: some View {
        if let prize = challenge.prize {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "gift.fill")
                    .appFont(18)
                    .foregroundStyle(palette.accent)
                    .frame(width: 26)
                VStack(alignment: .leading, spacing: 2) {
                    Text(prize.label).eyebrowStyle(palette.muted)
                    if let voucher = prize.voucher {
                        Text(voucher)
                            .appFont(15, .bold)
                            .foregroundStyle(palette.text)
                    }
                    if let skill = prize.skill {
                        Text(skill)
                            .appFont(15, .bold)
                            .foregroundStyle(palette.text)
                    }
                    Text(challenge.ruleText)
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                }
                Spacer(minLength: 0)
            }
            .padding(10)
            .background(palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
        } else {
            Text(challenge.ruleText)
                .appFont(13)
                .foregroundStyle(palette.muted)
        }
    }

    private func rankingBlock(_ ranking: Challenge.Ranking) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            // Der eigene Stand zuerst und groß, darunter der Abstand nach vorn.
            VStack(alignment: .leading, spacing: 3) {
                Text(ranking.text)
                    .appFont(16, .bold)
                    .foregroundStyle(palette.text)
                if let gap = ranking.gapText, !gap.isEmpty {
                    Text(gap)
                        .appFont(14, .semibold)
                        .foregroundStyle(palette.accent)
                }
                if ranking.gapText != ranking.participantsText {
                    Text(ranking.participantsText)
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                }
            }
            .accessibilityElement(children: .combine)
            VStack(spacing: 0) {
                ForEach(ranking.rows.indices, id: \.self) { index in
                    let row = ranking.rows[index]
                    if row.apart == true {
                        Text("⋮")
                            .appFont(14, .bold)
                            .foregroundStyle(palette.muted)
                            .frame(maxWidth: .infinity)
                            .accessibilityHidden(true)
                    }
                    HStack(spacing: 10) {
                        Text(String(row.rank))
                            .displayStyle(18)
                            .foregroundStyle(row.me ? palette.accent : palette.muted)
                            .frame(minWidth: 26, alignment: .leading)
                        Text(row.name)
                            .appFont(14, row.me ? .bold : .regular)
                            .foregroundStyle(palette.text)
                            .lineLimit(1)
                        Spacer(minLength: 8)
                        Text(String(row.value))
                            .appFont(14, .bold)
                            .foregroundStyle(row.me ? palette.accent : palette.soft)
                    }
                    .padding(.horizontal, 10)
                    .frame(minHeight: 36)
                    .background(row.me ? palette.accentBg : Color.clear)
                    .clipShape(RoundedRectangle(cornerRadius: 4))
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("Platz \(row.rank), \(row.name), \(row.value)")
                }
            }
        }
    }
}
