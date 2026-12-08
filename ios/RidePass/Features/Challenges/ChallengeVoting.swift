import SwiftUI
import UIKit

func votesText(_ count: Int) -> String {
    count == 1 ? "1 Stimme" : "\(count) Stimmen"
}

/// Foto-Wettbewerb und Abstimmung einer Challenge, wie `rider-challenge-voting.tsx`.
struct ChallengeVoting: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let challenge: Challenge
    let voting: Challenge.Voting
    let list: ChallengeList
    let reload: () async -> Void

    @State private var busy = false
    @State private var uploading = false
    @State private var message: String?
    @State private var failed = false
    @State private var changing = false
    @State private var picking = false
    @State private var zoom: Challenge.Voting.Entry?

    private var base: String { model.path("challenges/\(challenge.id)") }
    private var running: Bool { voting.running }
    private var ended: Bool { voting.ended }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if challenge.kind == "POLL" {
                poll
            } else {
                photos
            }
        }
        .fullScreenCover(item: $zoom) { entry in
            PhotoZoom(
                entry: entry,
                canVote: running && list.canVote && !entry.mine,
                ended: ended,
                onVote: { toggleVote(entry) }
            )
            .environment(model)
            .environment(\.palette, palette)
            .preferredColorScheme(.dark)
        }
    }

    // MARK: Abstimmung

    @ViewBuilder private var poll: some View {
        let showBars = voting.showResults && !changing
        VStack(spacing: 8) {
            ForEach(voting.options) { option in
                if showBars {
                    pollResult(option)
                } else {
                    pollButton(option)
                }
            }
        }
        HStack(alignment: .firstTextBaseline) {
            Text(votesText(voting.totalVotes) + (!voting.showResults && running ? " · Ergebnis nach deiner Stimme" : ""))
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
            Spacer(minLength: 8)
            if running && list.canVote && voting.myVoted && !changing {
                Button("Stimme ändern") {
                    changing = true
                    message = nil
                }
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(palette.link)
                .buttonStyle(.plain)
                .frame(minHeight: 44)
            }
            if changing {
                Button("Ergebnis zeigen") { changing = false }
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(palette.link)
                    .buttonStyle(.plain)
                    .frame(minHeight: 44)
            }
        }
        if running && !list.canVote {
            Text(list.noVoteText)
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
        }
        messageView
    }

    private func pollResult(_ option: Challenge.Voting.Option) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                if option.voted {
                    Image(systemName: "checkmark")
                        .font(.system(size: 12, weight: .heavy))
                        .foregroundStyle(palette.accent)
                        .accessibilityLabel("Deine Stimme")
                }
                Text(option.label)
                    .font(.system(size: 15, weight: option.voted ? .bold : .regular))
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                Text("\(Int((option.percent ?? 0).rounded())) %")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(palette.text)
            }
            ProgressBar(percent: option.percent ?? 0, height: 8, color: option.voted ? palette.accent : palette.offer)
        }
        .accessibilityElement(children: .combine)
    }

    private func pollButton(_ option: Challenge.Voting.Option) -> some View {
        Button {
            vote(["optionId": option.id], done: "Danke für deine Stimme.")
        } label: {
            HStack(spacing: 8) {
                if option.voted {
                    Image(systemName: "checkmark").font(.system(size: 13, weight: .heavy))
                }
                Text(option.label)
                    .font(.system(size: 15, weight: .semibold))
                    .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .foregroundStyle(option.voted ? palette.onAccent : palette.text)
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 46, alignment: .leading)
            .background(option.voted ? palette.accent : palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(option.voted ? Color.clear : palette.lineStrong, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .disabled(busy || !running || !list.canVote)
    }

    // MARK: Fotos

    @ViewBuilder private var photos: some View {
        let mine = voting.entries.first { $0.mine }
        let shown = ended ? voting.entries : voting.entries.filter { !$0.mine }
        if running {
            ownPhoto(mine)
        }
        if running && list.canUpload {
            HStack(spacing: 8) {
                Button {
                    picking = true
                } label: {
                    Label(uploading ? "Wird geprüft …" : (mine != nil ? "Neues Foto" : "Foto hochladen"), systemImage: "camera.fill")
                }
                .buttonStyle(.app)
                .disabled(busy)
                if mine != nil {
                    Button("Zurückziehen") {
                        withdraw()
                    }
                    .buttonStyle(AppButtonStyle(kind: .ghost, wide: false))
                    .disabled(busy)
                }
            }
            .photoPick(isPresented: $picking) { image in
                upload(image)
            }
            Text("Dein Foto prüft vorher automatisch ein KI-Dienst (xAI), erst danach sehen es die anderen.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
        }
        messageView
        if shown.isEmpty {
            Text(ended ? "Es wurde kein Foto eingereicht." : "Noch keine Fotos von anderen. Schau bald wieder vorbei.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
        } else {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 10) {
                ForEach(shown) { entry in
                    photoCell(entry)
                }
            }
        }
        if running {
            Text(list.canVote
                ? (voting.myVoted ? "Du hast abgestimmt. Bis zum Ende kannst du deine Stimme ändern." : "Eine Stimme pro Person. Die Stimmen siehst du nach dem Ende.")
                : list.noVoteText)
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
        }
    }

    private func ownPhoto(_ mine: Challenge.Voting.Entry?) -> some View {
        HStack(spacing: 12) {
            if let mine {
                Button {
                    zoom = mine
                } label: {
                    PhotoThumb(path: mine.thumb)
                        .frame(width: 64, height: 64)
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Dein Foto groß ansehen")
                VStack(alignment: .leading, spacing: 2) {
                    Text(mine.hidden ? "Dein Foto wurde ausgeblendet" : "Dein Foto ist dabei")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text(mine.hidden ? "Es passt nicht zur Challenge. Lad gern ein anderes hoch." : "Ein neues Foto ersetzt es, die Stimmen dafür verfallen.")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.muted)
                }
            } else {
                Text(list.canUpload ? "Lad dein Foto hoch, dann stimmen alle ab." : "Mitmachen kannst du, sobald du ein Abo oder Ticket hast. Abstimmen geht schon jetzt.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.muted)
            }
            Spacer(minLength: 0)
        }
    }

    private func photoCell(_ entry: Challenge.Voting.Entry) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                zoom = entry
            } label: {
                PhotoThumb(path: entry.thumb)
                    .aspectRatio(1, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 6))
                    .overlay(alignment: .topLeading) {
                        if let rank = entry.rank {
                            Text(String(rank))
                                .displayStyle(18)
                                .foregroundStyle(palette.onAccent)
                                .frame(minWidth: 28, minHeight: 28)
                                .background(palette.accent)
                                .clipShape(RoundedRectangle(cornerRadius: 4))
                                .padding(6)
                        }
                    }
                    .overlay(
                        RoundedRectangle(cornerRadius: 6)
                            .stroke(entry.winner || entry.voted ? palette.accent : Color.clear, lineWidth: 2)
                    )
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Foto von \(entry.name) groß ansehen")
            Text(entry.name)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(palette.text)
                .lineLimit(1)
            if ended {
                Text(votesText(entry.votes ?? 0))
                    .font(.system(size: 12))
                    .foregroundStyle(palette.muted)
            } else if list.canVote {
                VoteButton(voted: entry.voted, disabled: busy) {
                    toggleVote(entry)
                }
            }
        }
    }

    @ViewBuilder private var messageView: some View {
        if let message {
            MessageView(text: message, isError: failed)
        }
    }

    // MARK: Aktionen

    private func toggleVote(_ entry: Challenge.Voting.Entry) {
        if entry.voted {
            vote(["entryId": nil], done: "Stimme zurückgenommen.")
        } else {
            vote(["entryId": entry.id], done: "Danke für deine Stimme.")
        }
    }

    private func vote(_ target: [String: Int?], done: String) {
        call(done: done) {
            try await model.api.run("POST", "\(base)/vote", body: target)
            changing = false
        }
    }

    private func withdraw() {
        call(done: "Dein Foto ist zurückgezogen.") {
            try await model.api.run("DELETE", "\(base)/entry")
        }
    }

    private func upload(_ image: UIImage?) {
        guard let image, let photo = PhotoEncoder.fitted(image) else {
            message = "Das Bild lässt sich nicht öffnen. Bitte ein anderes wählen."
            failed = true
            return
        }
        uploading = true
        call(done: "Foto hochgeladen.") {
            try await model.api.run("POST", "\(base)/entry", body: ["photo": photo])
        }
    }

    private func call(done: String, _ action: @escaping () async throws -> Void) {
        guard !busy else { return }
        busy = true
        message = nil
        Task {
            do {
                try await action()
                message = done
                failed = false
                await reload()
            } catch let failure as APIError where !failure.needsLogin {
                message = failure.message
                failed = true
            } catch {
                await model.report(error)
            }
            busy = false
            uploading = false
        }
    }
}

/// Taste „Stimme geben“ / „Deine Stimme“.
private struct VoteButton: View {
    @Environment(\.palette) private var palette
    let voted: Bool
    let disabled: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                if voted {
                    Image(systemName: "checkmark").font(.system(size: 11, weight: .heavy))
                }
                Text(voted ? "Deine Stimme" : "Stimme geben")
                    .font(.system(size: 13, weight: .bold))
            }
            .foregroundStyle(voted ? palette.onAccent : palette.text)
            .padding(.horizontal, 12)
            .frame(maxWidth: .infinity, minHeight: 36)
            .background(voted ? palette.accent : palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(voted ? Color.clear : palette.lineStrong, lineWidth: 1))
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(disabled)
    }
}

/// Quadratische Vorschau eines Fotos.
private struct PhotoThumb: View {
    @Environment(\.palette) private var palette
    let path: String

    var body: some View {
        Color.clear
            .overlay {
                RemoteImage(path: path) {
                    palette.line
                }
            }
            .clipped()
    }
}

/// Foto groß, mit Name und Stimme.
private struct PhotoZoom: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.palette) private var palette
    let entry: Challenge.Voting.Entry
    let canVote: Bool
    let ended: Bool
    let onVote: () -> Void

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            RemoteImage(path: entry.photo) {
                ProgressView().tint(.white)
            }
            .scaledToFit()
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .overlay(alignment: .topTrailing) {
            Button {
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(Color.black.opacity(0.55))
                    .clipShape(Circle())
            }
            .padding(12)
            .accessibilityLabel("Schließen")
        }
        .safeAreaInset(edge: .bottom) {
            HStack(spacing: 12) {
                Text(entry.name)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(.white)
                Spacer(minLength: 8)
                if canVote {
                    VoteButton(voted: entry.voted, disabled: false) {
                        dismiss()
                        onVote()
                    }
                    .frame(maxWidth: 170)
                } else if ended {
                    Text(votesText(entry.votes ?? 0))
                        .font(.system(size: 14))
                        .foregroundStyle(.white.opacity(0.8))
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .background(Color.black.opacity(0.7))
        }
        .accessibilityLabel("Foto von \(entry.name)")
    }
}
