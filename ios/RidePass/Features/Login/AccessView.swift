import SwiftUI

/// Link einer Person ohne Sitzung: Zugang einrichten (erstes Passwort),
/// anmelden oder der Hinweis, dass die Person schon zu einem Konto gehört.
/// Dieselben Texte wie `/app/<token>/einrichten` und `/anmelden`.
struct AccessView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let access = model.access {
                    Text(access.label)
                        .eyebrowStyle(palette.muted)
                        .padding(.top, 24)
                    Text(access.title)
                        .displayStyle(44)
                        .foregroundStyle(palette.text)
                    if !access.text.isEmpty {
                        Text(access.text)
                            .font(.system(size: 15))
                            .foregroundStyle(palette.soft)
                    }
                    switch access.access {
                    case "setup":
                        SetupCard()
                    case "held":
                        HeldCard(access: access)
                    default:
                        SignInCard(access: access)
                    }
                }
                Button("Anderes Konto") {
                    model.forget()
                }
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(palette.link)
                .frame(maxWidth: .infinity, minHeight: 44)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 32)
        }
        .scrollDismissesKeyboard(.interactively)
    }
}

/// Passwortfeld mit Auge zum Anzeigen.
struct PasswordField: View {
    @Environment(\.palette) private var palette
    let title: String
    @Binding var text: String
    var isNew = false
    @State private var visible = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.system(size: 13, weight: .semibold)).foregroundStyle(palette.soft)
            HStack(spacing: 0) {
                Group {
                    if visible {
                        TextField("", text: $text)
                    } else {
                        SecureField("", text: $text)
                    }
                }
                .textContentType(isNew ? .newPassword : .password)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                Button {
                    visible.toggle()
                } label: {
                    Image(systemName: visible ? "eye.slash" : "eye")
                        .foregroundStyle(palette.muted)
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel(visible ? "Passwort verbergen" : "Passwort anzeigen")
            }
            .font(.system(size: 16))
            .foregroundStyle(palette.text)
            .padding(.leading, 14)
            .frame(minHeight: 48)
            .background(palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(palette.lineStrong, lineWidth: 1))
        }
    }
}

private struct SetupCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        Card(spacing: 12) {
            Text("Passwort festlegen").font(.system(size: 15, weight: .bold)).foregroundStyle(palette.text)
            PasswordField(title: "Neues Passwort", text: $password, isNew: true)
            Text("Mindestens 8 Zeichen. Später kannst du im Profil auch einen Passkey einrichten.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
            if let error {
                MessageView(text: error, isError: true)
            }
            Button(busy ? "Einen Moment …" : "Zugang einrichten") {
                submit()
            }
            .buttonStyle(.appAccent)
            .disabled(busy || password.isEmpty)
        }
    }

    private func submit() {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                try await model.setUpPassword(password)
            } catch let failure as APIError {
                error = failure.message
            } catch {
                self.error = APIError.offline.message
            }
            busy = false
        }
    }
}

private struct SignInCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let access: Access
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?
    @State private var resetSent = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if AppConfig.associatedDomainsEnabled && access.hasPasskey {
                Button("Mit Passkey anmelden") {
                    run { try await model.signInWithPasskey() }
                }
                .buttonStyle(.appAccent)
                .disabled(busy)
            }
            if access.hasPassword {
                Card(spacing: 12) {
                    PasswordField(title: "Passwort", text: $password)
                    if let error {
                        MessageView(text: error, isError: true)
                    }
                    Button(busy ? "Einen Moment …" : "Anmelden") {
                        run { try await model.signIn(password: password) }
                    }
                    .buttonStyle(.app)
                    .disabled(busy || password.isEmpty)
                }
            } else if !(AppConfig.associatedDomainsEnabled && access.hasPasskey) {
                MessageView(text: "Für diesen Zugang ist ein Passkey eingerichtet. Lass dir unten einen Link schicken, dann bist du direkt drin.")
            }
            forgot
        }
    }

    @ViewBuilder private var forgot: some View {
        Card(spacing: 10) {
            Text("Passwort vergessen?").font(.system(size: 15, weight: .bold)).foregroundStyle(palette.text)
            if resetSent {
                MessageView(text: "Der Link ist unterwegs. Leg damit ein neues Passwort fest und melde dich hier an.")
            } else if let mail = access.maskedEmail {
                Text("Wir schicken dir einen Link an \(mail). Damit legst du ein neues Passwort fest.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.muted)
                Button("Link schicken") {
                    run(clearPassword: false) {
                        try await model.requestPasswordReset()
                        resetSent = true
                    }
                }
                .buttonStyle(.appGhost)
                .disabled(busy)
            } else {
                Text("Zu diesem Zugang ist keine E-Mail-Adresse hinterlegt. An der Kasse setzen wir ihn dir gern zurück.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.muted)
            }
        }
    }

    private func run(clearPassword: Bool = true, _ action: @escaping () async throws -> Void) {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                try await action()
            } catch is UserCancelled {
                // abgebrochen: nichts anzeigen
            } catch let failure as APIError {
                error = failure.message
                if clearPassword { password = "" }
            } catch {
                self.error = APIError.offline.message
            }
            busy = false
        }
    }
}

private struct HeldCard: View {
    @Environment(AppModel.self) private var model
    let access: Access

    var body: some View {
        if let holder = access.holder {
            Button("Bei \(holder.name) anmelden") {
                Task { await model.openToken(holder.token) }
            }
            .buttonStyle(.app)
        }
    }
}
