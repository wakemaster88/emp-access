import SwiftUI

/// Rückblick auf eine Saison: die große Zahl, Kennzahlen und die erreichte Stufe.
struct RecapView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var recap: Recap?
    @State private var error: String?
    @State private var year: Int?

    var body: some View {
        Screen(refresh: { await load() }) {
            if let recap {
                content(recap)
            } else {
                LoadingState(error: error) {
                    await load()
                }
            }
        }
        .navigationTitle("Rückblick")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            await load()
        }
    }

    @ViewBuilder private func content(_ recap: Recap) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(recap.eyebrow)
                .appFont(12, .semibold)
                .tracking(1)
                .textCase(.uppercase)
                .foregroundStyle(Color.white.opacity(0.85))
            Text(recap.number)
                .displayStyle(110, heavy: true)
                .foregroundStyle(palette.accent)
                .minimumScaleFactor(0.5)
                .lineLimit(1)
            Text(recap.unit)
                .displayStyle(26)
                .foregroundStyle(Color.white)
            ForEach(recap.lines, id: \.self) { line in
                Text(line)
                    .appFont(14)
                    .foregroundStyle(Color.white.opacity(0.9))
                    .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .padding(.bottom, 26)
        .background(HeroBackground())
        .accessibilityElement(children: .combine)
        if let empty = recap.emptyText {
            Card {
                Text(empty)
                    .appFont(14)
                    .foregroundStyle(palette.muted)
            }
        } else {
            // Zwei Spalten; bleibt eine Kachel übrig, geht sie über die ganze Breite.
            let stats = recap.stats
            let paired = stats.count % 2 == 0 ? stats : Array(stats.dropLast())
            if !paired.isEmpty {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
                    ForEach(paired, id: \.self) { stat in
                        statTile(stat)
                    }
                }
            }
            if stats.count % 2 == 1, let last = stats.last {
                statTile(last)
            }
        }
        if let level = recap.level {
            Card {
                Text("Erreichte Stufe").eyebrowStyle(palette.muted)
                Text(level.name)
                    .displayStyle(40, heavy: true)
                    .foregroundStyle(palette.text)
                if let next = level.nextText {
                    Text(next)
                        .appFont(14)
                        .foregroundStyle(palette.muted)
                }
            }
        }
        if let other = recap.otherYear {
            Button("Saison \(String(other)) ansehen") {
                show(other)
            }
            .buttonStyle(.appGhost)
        }
        if let back = recap.backYear {
            Button("Zurück zur Saison \(String(back))") {
                show(nil)
            }
            .buttonStyle(.appGhost)
        }
    }

    private func statTile(_ stat: Recap.Stat) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(stat.value)
                .displayStyle(stat.word ? 28 : 40, heavy: true)
                .foregroundStyle(palette.accent)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text(stat.title)
                .appFont(14, .bold)
                .foregroundStyle(palette.text)
            if let note = stat.note {
                Text(note)
                    .appFont(12)
                    .foregroundStyle(palette.muted)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 96, alignment: .topLeading)
        .padding(12)
        .background(palette.card)
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .overlay(RoundedRectangle(cornerRadius: 6).stroke(palette.line, lineWidth: 1))
        .accessibilityElement(children: .combine)
    }

    private func show(_ target: Int?) {
        year = target
        Task { await load() }
    }

    private func load() async {
        let suffix = year.map { "?jahr=\($0)" } ?? ""
        do {
            let fresh: Recap = try await model.api.get(model.path("native/recap") + suffix)
            recap = fresh
            error = nil
        } catch let failure as APIError where !failure.needsLogin {
            if recap == nil {
                error = failure.message
            } else {
                model.notice = failure.message
            }
        } catch {
            await model.report(error)
        }
    }
}
