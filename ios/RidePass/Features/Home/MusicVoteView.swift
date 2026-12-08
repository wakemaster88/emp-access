import SwiftUI

/// Musik-Abstimmung der Fahrer: eingeklappt eine Zeile unter dem Betrieb,
/// aufgeklappt die Liste mit Stimmen. Texte wie `rider-music-vote.tsx`.
struct MusicVoteView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let initial: MusicVote
    /// So viele Stunden nach dem letzten Start zählt eine Stimme.
    let hours: Int

    @State private var fresh: MusicVote?
    @State private var expanded = false
    @State private var busy: String?
    @State private var error: String?

    private var view: MusicVote { fresh ?? initial }
    private var total: Int { view.options.reduce(0) { $0 + $1.votes } }
    private var canVote: Bool { view.canVote && model.home?.isSelf == true }

    private var summary: String {
        if let name = view.playingName { return "Läuft: \(name)" }
        return "Musik wählen"
    }

    private var status: String? {
        if let hold = parseServerDate(view.holdUntil) {
            return view.holdBy == "rider"
                ? "Gerade läuft ein Musik-Joker. Eure Wahl gilt wieder ab \(berlinClock(hold)) Uhr."
                : "Das Team hat gerade selbst gewählt. Eure Wahl gilt wieder ab \(berlinClock(hold)) Uhr."
        }
        guard let playing = view.playingName else {
            return "Gerade läuft keine Musik. Eure Wahl gilt, sobald sie startet."
        }
        return view.playingOption == nil ? "Gerade läuft \(playing)." : nil
    }

    private var footer: String {
        if !canVote {
            return "Abstimmen kann, wer in den letzten \(hours) Stunden am Lift gestartet ist."
        }
        if view.myOption != nil {
            return "Deine Stimme zählt, bis du \(hours) Stunden nicht mehr am Lift gestartet bist. Nochmal tippen nimmt sie zurück."
        }
        return view.nextSwitchAt != nil
            ? "Am Rundenende läuft, was die meisten Stimmen hat. Du kannst jederzeit umentscheiden."
            : "Die meisten Stimmen gewinnen. Du kannst jederzeit umentscheiden."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            toggle
            if expanded {
                panel
            }
        }
        .onChange(of: model.home?.generatedAt) { _, _ in
            // Neue Startseite geladen: deren Stand gilt.
            fresh = nil
        }
        .task(id: view.nextSwitchAt) {
            await reloadAfterSwitch()
        }
    }

    private var toggle: some View {
        Button {
            withAnimation(.easeInOut(duration: 0.2)) { expanded.toggle() }
        } label: {
            HStack(spacing: 10) {
                Image(systemName: "music.note")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(palette.accentSoft)
                Text(summary)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(palette.text)
                    .lineLimit(1)
                Spacer(minLength: 8)
                HStack(spacing: 4) {
                    Text(view.myOption != nil ? "Deine Wahl" : (canVote ? "Abstimmen" : "Ansehen"))
                    Image(systemName: "chevron.down")
                        .font(.system(size: 11, weight: .bold))
                        .rotationEffect(.degrees(expanded ? 180 : 0))
                }
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(palette.link)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 44)
            .background(palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Musik \(view.place). \(summary). \(canVote ? "Abstimmen" : "Ansehen")")
    }

    private var panel: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(canVote ? "Was soll laufen?" : "Die Fahrer wählen die Musik")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                Text(view.voters == 1 ? "1 Stimme" : "\(view.voters) Stimmen")
                    .font(.system(size: 12))
                    .foregroundStyle(palette.muted)
            }
            if let next = parseServerDate(view.nextSwitchAt) {
                TimelineView(.periodic(from: Date(), by: 1)) { timeline in
                    Text(roundText(next: next, now: timeline.date))
                        .font(.system(size: 14))
                        .foregroundStyle(palette.soft)
                }
            }
            ForEach(view.options) { item in
                optionRow(item)
            }
            if let error {
                MessageView(text: error, isError: true)
            }
            if let status {
                Text(status)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.soft)
            }
            Text(footer)
                .font(.system(size: 12))
                .foregroundStyle(palette.muted)
        }
    }

    private func optionRow(_ item: MusicVote.Option) -> some View {
        let mine = view.myOption == item.key
        let playing = view.playingOption == item.key
        let percent = total > 0 ? Double(item.votes) / Double(total) * 100 : 0
        return Button {
            vote(item.key)
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark")
                        .font(.system(size: 12, weight: .heavy))
                        .foregroundStyle(palette.accent)
                        .opacity(mine ? 1 : 0)
                    Text(item.name)
                        .font(.system(size: 15, weight: mine ? .bold : .medium))
                        .foregroundStyle(palette.text)
                        .lineLimit(1)
                    Spacer(minLength: 8)
                    if playing {
                        PillView(text: "läuft")
                    }
                    Text(String(item.votes))
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(palette.soft)
                }
                ProgressBar(percent: percent, height: 6, color: mine ? palette.accent : palette.offer)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .frame(minHeight: 48)
            .background(palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(mine ? palette.accent : palette.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!canVote || busy != nil)
        .accessibilityLabel("\(item.name), \(item.votes) Stimmen\(mine ? ", deine Wahl" : "")\(playing ? ", läuft" : "")")
    }

    private func roundText(next: Date, now: Date) -> String {
        let left = Int(next.timeIntervalSince(now).rounded(.up))
        guard left > 0 else { return "Die Runde ist vorbei, gleich läuft die Mehrheit." }
        let countdown = "\(left / 60):" + String(format: "%02d", left % 60)
        return "Nächster Wechsel um \(berlinClock(next)) Uhr, noch \(countdown) Min. Bis dahin zählt jede Stimme."
    }

    private struct VoteBody: Encodable {
        let option: String?

        func encode(to encoder: Encoder) throws {
            var container = encoder.container(keyedBy: CodingKeys.self)
            // Stimme zurücknehmen heißt ausdrücklich `null`.
            try container.encode(option, forKey: .option)
        }

        enum CodingKeys: String, CodingKey {
            case option
        }
    }

    private func vote(_ key: String) {
        let next: String? = view.myOption == key ? nil : key
        busy = key
        error = nil
        Task {
            do {
                let result: MusicVoteResponse = try await model.api.send("POST", model.path("music-vote"), body: VoteBody(option: next))
                if let updated = result.view { fresh = updated }
            } catch let failure as APIError where !failure.needsLogin {
                error = failure.status == 0 ? "Keine Verbindung. Versuch es gleich nochmal." : failure.message
            } catch {
                await model.report(error)
            }
            busy = nil
        }
    }

    /// Runde vorbei: kurz warten (der Wechsel läuft im Minutentakt), dann den neuen Stand holen.
    private func reloadAfterSwitch() async {
        guard let next = parseServerDate(view.nextSwitchAt) else { return }
        let wait = max(5, next.timeIntervalSinceNow + 65)
        try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
        guard !Task.isCancelled else { return }
        if let result: MusicVoteResponse = try? await model.api.get(model.path("music-vote")), let updated = result.view {
            fresh = updated
        }
    }
}
