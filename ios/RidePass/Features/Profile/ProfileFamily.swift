import SwiftUI

/// Familie im eigenen Profil: Mitglieder, per E-Mail einladen, Einladungslink
/// teilen, verlassen. Texte und Regeln wie `rider-family.tsx`.
struct FamilyCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let family: Profile.Family
    let reload: () async -> Void

    private enum Confirm: Equatable {
        case remove(Int)
        case leave
    }

    private struct FamilyPayload: Encodable {
        let action: String
        var email: String?
        var memberId: Int?
    }

    @State private var busy = false
    @State private var message: String?
    @State private var failed = false
    @State private var adding = false
    @State private var email = ""
    @State private var adult = true
    @State private var invite: URL?
    @State private var confirm: Confirm?

    var body: some View {
        Card(spacing: 12) {
            Text("Familie")
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(palette.text)
            if family.childOfFamily {
                child
            } else {
                adultContent
            }
        }
    }

    // MARK: Kind einer Familie

    @ViewBuilder private var child: some View {
        Text("Du gehörst zu einer Familie. Die Erwachsenen der Familie sehen dein Abo, deine Statistik und deine Gutscheine.")
            .font(.system(size: 14))
            .foregroundStyle(palette.muted)
        messageView
        leaveButtons(note: nil, danger: false)
    }

    // MARK: Erwachsene

    @ViewBuilder private var adultContent: some View {
        if family.others.isEmpty {
            Text("Verwalte die Abos deiner Familie in einer App. Lade Erwachsene per E-Mail ein, sie behalten ihren eigenen Zugang; Kinder brauchen keinen. Abos, die du mit deiner Adresse für andere buchst, kommen von selbst dazu.")
                .font(.system(size: 14))
                .foregroundStyle(palette.muted)
        } else {
            VStack(spacing: 0) {
                ForEach(family.others) { member in
                    memberRow(member)
                }
            }
        }
        messageView
        if adding {
            addForm
        } else {
            Button("Per E-Mail einladen") {
                adding = true
                message = nil
            }
            .buttonStyle(.app)
        }
        if let invite {
            VStack(alignment: .leading, spacing: 8) {
                Text("Einladungslink")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(palette.soft)
                Text(invite.absoluteString)
                    .font(.system(size: 13, design: .monospaced))
                    .foregroundStyle(palette.text)
                    .textSelection(.enabled)
                    .lineLimit(2)
                Text("Gilt 7 Tage. Wer den Link öffnet, meldet sich mit seinem eigenen Zugang an und tritt bei. Ein neuer Link ersetzt ältere Einladungen.")
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
                ShareLink(item: invite, subject: Text("Einladung in unsere Familie")) {
                    Text("Link teilen")
                }
                .buttonStyle(.appGhost)
            }
        } else {
            Button("Stattdessen Link teilen") {
                makeInvite()
            }
            .buttonStyle(.appGhost)
            .disabled(busy)
        }
        if family.canLeave == true {
            leaveButtons(note: family.leaveNote, danger: true)
        }
    }

    private func memberRow(_ member: Profile.Family.Member) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(member.name)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.text)
                Text(member.detail ?? (member.adult ? "Partner, eigener Zugang" : (member.hasLogin ? "Kind, mit eigenem Zugang" : "Kind, ohne eigenen Zugang")))
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
            }
            Spacer(minLength: 8)
            if member.removable ?? !member.adult {
                if confirm == .remove(member.profileId) {
                    Button("Ja") {
                        remove(member)
                    }
                    .buttonStyle(AppButtonStyle(kind: .danger, wide: false, small: true))
                    .disabled(busy)
                    Button("Nein") {
                        confirm = nil
                    }
                    .buttonStyle(.appSmall)
                    .disabled(busy)
                } else {
                    Button("Entfernen") {
                        confirm = .remove(member.profileId)
                    }
                    .buttonStyle(.appSmall)
                    .accessibilityLabel("\(member.name) aus der Familie entfernen")
                }
            }
        }
        .frame(minHeight: 52)
    }

    private var addForm: some View {
        VStack(alignment: .leading, spacing: 12) {
            LabeledField(title: "E-Mail-Adresse") {
                TextField("", text: $email)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .appField()
            }
            Text("Wen lädst du ein?")
                .font(.system(size: 14))
                .foregroundStyle(palette.soft)
            RadioRow(title: "Erwachsene Person", detail: "Partner oder andere Erwachsene, mit eigenem Zugang zur App", selected: adult) {
                adult = true
            }
            RadioRow(title: "Kind mit eigener Adresse", detail: "Das Abo ist mit dieser Adresse gebucht", selected: !adult) {
                adult = false
            }
            Text(adult
                ? "Wir schicken eine Einladung an die Adresse. Wer den Link öffnet, ist angemeldet und bestätigt den Beitritt in der App."
                : "Dorthin schicken wir einen Link; erst wenn er bestätigt ist, gehört das Abo zur Familie. Kinder ohne eigene Adresse verknüpft die Kasse: zeig dort den Code unter „Abo fehlt?“.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
            HStack(spacing: 8) {
                Button(busy ? "Einen Moment …" : (adult ? "Einladung schicken" : "Link schicken")) {
                    add()
                }
                .buttonStyle(.app)
                .disabled(busy || !email.contains("@"))
                Button("Abbrechen") {
                    adding = false
                }
                .buttonStyle(.appGhost)
                .disabled(busy)
            }
        }
    }

    @ViewBuilder private func leaveButtons(note: String?, danger: Bool) -> some View {
        if confirm == .leave {
            if let note {
                Text(note)
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
            }
            HStack(spacing: 8) {
                Button("Wirklich verlassen") {
                    leave()
                }
                .buttonStyle(.appDanger)
                .disabled(busy)
                Button("Abbrechen") {
                    confirm = nil
                }
                .buttonStyle(.appGhost)
                .disabled(busy)
            }
        } else {
            Button("Familie verlassen") {
                confirm = .leave
            }
            .buttonStyle(AppButtonStyle(kind: danger ? .danger : .ghost))
        }
    }

    @ViewBuilder private var messageView: some View {
        if let message {
            MessageView(text: message, isError: failed)
        }
    }

    // MARK: Aktionen

    private func add() {
        let address = email.trimmingCharacters(in: .whitespaces)
        let wasAdult = adult
        call(FamilyPayload(action: wasAdult ? "mail" : "link", email: address)) { result in
            adding = false
            email = ""
            if !wasAdult {
                return "Wenn zu der Adresse ein Abo gehört, ist dorthin jetzt ein Link unterwegs. Sobald er bestätigt ist, siehst du das Abo hier. Der Link gilt 7 Tage."
            }
            return result.result == "member"
                ? "\(address) gehört schon zu deiner Familie."
                : "Die Einladung an \(address) ist unterwegs. Wer den Link öffnet, ist in der App und kann deiner Familie dort beitreten. Er gilt 7 Tage."
        }
    }

    private func makeInvite() {
        call(FamilyPayload(action: "invite")) { result in
            if let path = result.path {
                invite = model.api.url(path)
            }
            return nil
        }
    }

    private func remove(_ member: Profile.Family.Member) {
        call(FamilyPayload(action: "remove", memberId: member.profileId)) { _ in
            confirm = nil
            return nil
        }
    }

    private func leave() {
        call(FamilyPayload(action: "leave")) { _ in
            confirm = nil
            invite = nil
            return nil
        }
    }

    /// Aktion an den Server; `done` liefert die Erfolgsmeldung (oder keine).
    private func call(_ payload: FamilyPayload, done: @escaping (FamilyResult) -> String?) {
        guard !busy else { return }
        busy = true
        message = nil
        Task {
            do {
                let result: FamilyResult = try await model.api.send("POST", model.path("family"), body: payload)
                message = done(result)
                failed = false
                await reload()
            } catch let failure as APIError where !failure.needsLogin {
                message = failure.status == 0 ? "Keine Verbindung." : failure.message
                failed = true
            } catch {
                await model.report(error)
            }
            busy = false
        }
    }
}
