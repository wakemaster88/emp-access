import SwiftUI

/// Profil › „Abo fehlt?“: QR-Code, mit dem die Kasse ein Abo mit dieser App
/// verknüpft. Der Code gilt 15 Minuten und kommt erst auf Knopfdruck.
struct KasseCodeCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let reload: () async -> Void

    @State private var shown: KasseCode?
    @State private var expired = false
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        Card(spacing: 10) {
            Text("Abo fehlt?")
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(palette.text)
            Text("Steht ein Abo nicht in deiner App, etwa weil es unter einer anderen E-Mail-Adresse läuft, oder fährt dein Kind mit einem Abo? Zeig an der Kasse diesen Code, dann verknüpfen wir das Abo mit deiner App.")
                .font(.system(size: 14))
                .foregroundStyle(palette.muted)
            if let shown, !expired {
                code(shown)
            } else {
                if shown != nil {
                    Text("Der Code ist abgelaufen.")
                        .font(.system(size: 14))
                        .foregroundStyle(palette.muted)
                }
                Button(shown != nil ? "Neuen Code zeigen" : "Code für die Kasse zeigen") {
                    show()
                }
                .buttonStyle(.app)
                .disabled(busy)
            }
            if let error {
                MessageView(text: error, isError: true)
            }
        }
    }

    private func code(_ shown: KasseCode) -> some View {
        VStack(spacing: 8) {
            QRCodeView(text: shown.code, size: 200)
                .accessibilityLabel("QR-Code für die Kasse")
            Text(shown.code)
                .font(.system(size: 22, weight: .bold, design: .monospaced))
                .tracking(2)
                .foregroundStyle(palette.text)
            Text("Gilt bis \(parseServerDate(shown.expiresAt).map { berlinClock($0) } ?? "gleich") Uhr. Hat die Kasse verknüpft, tipp auf Fertig, dann erscheint das Abo.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
                .multilineTextAlignment(.center)
            Button("Fertig") {
                self.shown = nil
                Task { await reload() }
            }
            .buttonStyle(.appGhost)
        }
        .frame(maxWidth: .infinity)
        .keepAwake()
        .task(id: shown.expiresAt) {
            guard let until = parseServerDate(shown.expiresAt) else { return }
            let wait = max(0, until.timeIntervalSinceNow)
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            if !Task.isCancelled { expired = true }
        }
    }

    private func show() {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                let fresh: KasseCode = try await model.api.send("POST", model.path("kasse-code"), body: [String: String]())
                expired = false
                shown = fresh
            } catch let failure as APIError where !failure.needsLogin {
                error = failure.status == 0 ? "Keine Verbindung. Bitte versuch es noch einmal." : failure.message
            } catch {
                await model.report(error)
            }
            busy = false
        }
    }
}

/// Anmeldung: Passkey und Passwort.
struct SecurityCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let security: Profile.Security
    let reload: () async -> Void

    @State private var editing = false
    @State private var current = ""
    @State private var password = ""
    @State private var busy = false
    @State private var message: String?
    @State private var failed = false

    private struct PasswordPayload: Encodable {
        let password: String
        let current: String?
    }

    var body: some View {
        Card(spacing: 0) {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Passkey")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text(security.passkeys > 0 ? "\(security.passkeys) eingerichtet" : "Einrichten geht zurzeit in der Web-App, mit Face ID oder Fingerabdruck")
                        .font(.system(size: 13))
                        .foregroundStyle(palette.muted)
                }
                Spacer(minLength: 8)
            }
            .frame(minHeight: 52)
            Divider().overlay(palette.line)
            if editing {
                form.padding(.top, 12)
            } else {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Passwort")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(palette.text)
                        Text(security.hasPassword ? "gesetzt" : "nicht gesetzt")
                            .font(.system(size: 13))
                            .foregroundStyle(palette.muted)
                    }
                    Spacer(minLength: 8)
                    Button(security.hasPassword ? "Ändern" : "Festlegen") {
                        editing = true
                        message = nil
                    }
                    .buttonStyle(.appSmall)
                    .disabled(busy)
                }
                .frame(minHeight: 52)
            }
            if let message {
                MessageView(text: message, isError: failed).padding(.top, 10)
            }
        }
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 12) {
            if security.hasPassword {
                PasswordField(title: "Bisheriges Passwort", text: $current)
            }
            PasswordField(title: "Neues Passwort", text: $password, isNew: true)
            Text("Mindestens 8 Zeichen.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
            HStack(spacing: 8) {
                Button("Speichern") {
                    save()
                }
                .buttonStyle(.app)
                .disabled(busy || password.count < 8)
                Button("Abbrechen") {
                    editing = false
                }
                .buttonStyle(.appGhost)
                .disabled(busy)
            }
        }
    }

    private func save() {
        busy = true
        message = nil
        Task {
            do {
                try await model.api.run(
                    "POST", model.path("auth/password"),
                    body: PasswordPayload(password: password, current: security.hasPassword ? current : nil)
                )
                // Das neue Passwort meldet andere Geräte ab; dieses bekommt ein frisches Cookie.
                model.sessionRenewed()
                editing = false
                current = ""
                password = ""
                message = "Passwort gespeichert."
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

/// Abmelden auf diesem Gerät oder überall.
struct LogoutSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var confirm = false
    @State private var busy = false

    var body: some View {
        VStack(spacing: 8) {
            Button("Abmelden") {
                run(everywhere: false)
            }
            .buttonStyle(.appGhost)
            .disabled(busy)
            if confirm {
                Card(spacing: 10) {
                    Text("Auf allen Geräten abmelden?")
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(palette.text)
                    Text("Alle Handys und Browser mit deinem Zugang werden abgemeldet, auch dieses. Danach meldest du dich mit Passkey oder Passwort neu an.")
                        .font(.system(size: 14))
                        .foregroundStyle(palette.muted)
                    HStack(spacing: 8) {
                        Button(busy ? "Einen Moment …" : "Überall abmelden") {
                            run(everywhere: true)
                        }
                        .buttonStyle(.appDanger)
                        .disabled(busy)
                        Button("Abbrechen") {
                            confirm = false
                        }
                        .buttonStyle(.appGhost)
                        .disabled(busy)
                    }
                }
            } else {
                Button("Auf allen Geräten abmelden") {
                    confirm = true
                }
                .buttonStyle(.appGhost)
                .disabled(busy)
            }
            Text("Ride Pass für iOS \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                .font(.system(size: 12))
                .foregroundStyle(palette.muted)
                .padding(.top, 8)
        }
        .padding(.top, 12)
    }

    private func run(everywhere: Bool) {
        busy = true
        Task {
            await model.signOut(everywhere: everywhere)
            busy = false
        }
    }
}
