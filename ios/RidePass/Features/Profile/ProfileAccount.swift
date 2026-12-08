import SwiftUI

/// Webseite, die in der App geöffnet wird (Datenschutz, Impressum, Hilfe).
struct LegalPage: Identifiable {
    let url: URL

    var id: String { url.absoluteString }
}

/// Profil › „Rechtliches und Hilfe“: Hilfe, Datenschutz und Impressum. Die
/// Ziele kommen vom Server (`native/profile`, `links`), dieselben wie in der
/// Web-App. Webseiten öffnen in der App, die Hilfe-Mail im Mailprogramm.
struct LegalSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @Environment(\.openURL) private var openURL
    let links: [Profile.Link]
    @State private var page: LegalPage?

    var body: some View {
        SectionLabel("Rechtliches und Hilfe")
        Card(spacing: 0) {
            ForEach(links) { link in
                Button {
                    open(link)
                } label: {
                    ChevronRow {
                        Text(link.label)
                            .appFont(15, .bold)
                            .foregroundStyle(palette.text)
                            .multilineTextAlignment(.leading)
                    }
                }
                .buttonStyle(.plain)
                if link.id != links.last?.id {
                    Divider().overlay(palette.line)
                }
            }
        }
        .sheet(item: $page) { page in
            SafariView(url: page.url)
                .ignoresSafeArea()
        }
    }

    private func open(_ link: Profile.Link) {
        guard let url = URL(string: link.url) else { return }
        if url.scheme == "https" || url.scheme == "http" {
            page = LegalPage(url: url)
            return
        }
        // Mail: Ist auf dem Gerät kein Mailprogramm eingerichtet, die Adresse nennen.
        let address = URLComponents(url: url, resolvingAgainstBaseURL: false)?.path ?? ""
        openURL(url) { accepted in
            guard !accepted else { return }
            Task { @MainActor in
                model.notice = address.isEmpty ? "Das lässt sich auf diesem Gerät nicht öffnen." : "Schreib uns an \(address)."
            }
        }
    }
}

/// Datenschutz und Impressum vor der Anmeldung (Startseite der App).
struct LegalFooter: View {
    @Environment(\.palette) private var palette
    @State private var page: LegalPage?

    var body: some View {
        HStack(spacing: 20) {
            link("Datenschutz", AppConfig.privacyURL)
            link("Impressum", AppConfig.imprintURL)
        }
        .frame(maxWidth: .infinity)
        .sheet(item: $page) { page in
            SafariView(url: page.url)
                .ignoresSafeArea()
        }
    }

    private func link(_ title: String, _ url: URL) -> some View {
        Button(title) {
            page = LegalPage(url: url)
        }
        .appFont(13, .semibold)
        .foregroundStyle(palette.muted)
        .frame(minHeight: 44)
        .contentShape(Rectangle())
    }
}

/// Profil › „App-Konto löschen“: erst die Taste, dann die Erklärung, was
/// gelöscht wird und was bleibt, und die Bestätigung (mit Passwort, wenn eines
/// gesetzt ist). Gelöscht wird nur, was in der App angelegt wurde; Abo und
/// Statistik bleiben. Sätze und Regeln kommen vom Server, wie in der Web-App.
struct DeleteAccountSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @Environment(\.dynamicTypeSize) private var typeSize
    let info: Profile.DeleteAccount

    @State private var open = DeleteAccountSection.startsOpen
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?

    /// In der Vorschau lässt sich die Seite gleich geöffnet zeigen (für die Bilder der Seiten).
    private static var startsOpen: Bool {
        #if DEBUG
        return DemoMode.isOn && DemoMode.screen == "profile-delete"
        #else
        return false
        #endif
    }

    var body: some View {
        if open {
            form
        } else {
            Button(info.title) {
                open = true
            }
            .appFont(15, .semibold)
            .foregroundStyle(palette.danger)
            .frame(maxWidth: .infinity, minHeight: 44)
            .contentShape(Rectangle())
        }
    }

    private var form: some View {
        Card(spacing: 12) {
            Text(info.question)
                .appFont(17, .bold)
                .foregroundStyle(palette.text)
                .accessibilityAddTraits(.isHeader)
            Text(info.intro)
                .appFont(14)
                .foregroundStyle(palette.soft)
            list(info.deletesTitle, info.deletes)
            list(info.keepsTitle, info.keeps)
            if let note = info.familyNote, !note.isEmpty {
                Text(note)
                    .appFont(13)
                    .foregroundStyle(palette.muted)
            }
            Text(info.after)
                .appFont(13)
                .foregroundStyle(palette.muted)
            if info.needsPassword {
                PasswordField(title: info.passwordLabel, text: $password)
            }
            if let error {
                MessageView(text: error, isError: true)
            }
            // Bei sehr großer Schrift stehen die Tasten untereinander, nebeneinander bricht „Abbrechen“ um.
            if typeSize.isAccessibilitySize {
                VStack(spacing: 8) {
                    buttons
                }
            } else {
                HStack(spacing: 8) {
                    buttons
                }
            }
        }
        .overlay(RoundedRectangle(cornerRadius: 6).stroke(palette.danger.opacity(0.7), lineWidth: 1))
    }

    @ViewBuilder private var buttons: some View {
        Button(busy ? "Einen Moment …" : info.confirmLabel) {
            remove()
        }
        .buttonStyle(.appDanger)
        .disabled(busy || (info.needsPassword && password.isEmpty))
        Button(info.cancelLabel) {
            open = false
            error = nil
            password = ""
        }
        .buttonStyle(.appGhost)
        .disabled(busy)
    }

    private func list(_ title: String, _ lines: [String]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).eyebrowStyle(palette.muted)
            ForEach(lines, id: \.self) { line in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("•")
                        .appFont(14)
                        .foregroundStyle(palette.muted)
                        .accessibilityHidden(true)
                    Text(line)
                        .appFont(14)
                        .foregroundStyle(palette.soft)
                }
            }
        }
    }

    private func remove() {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                try await model.deleteAccount(password: info.needsPassword ? password : nil, doneText: info.doneText)
            } catch let failure as APIError {
                error = failure.status == 0 ? "Keine Verbindung. Bitte noch einmal versuchen." : failure.message
            } catch {
                self.error = APIError.offline.message
            }
            busy = false
        }
    }
}
