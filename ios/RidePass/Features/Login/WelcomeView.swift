import SwiftUI

/// Einstieg ohne Anmeldung, wie `/app` der Web-App: Anmeldung per E-Mail-Link,
/// mit oder ohne Abo. Der Link aus der Mail öffnet die App direkt (sobald die
/// Domain verknüpft ist) oder wird hier eingefügt.
struct WelcomeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    @State private var email = ""
    @State private var sent = false
    @State private var busy = false
    @State private var error: String?
    @State private var showPaste = false

    private struct Showcase: Identifiable {
        let badge: BadgeSpec
        let size: CGFloat

        var id: String { badge.name }
    }

    private struct Perk: Identifiable {
        let icon: String
        let title: String
        let text: String

        var id: String { title }
    }

    /// Drei Abzeichen als Schaufenster: Einstieg, Fernziel, Ziel der Saison.
    private static let showcase: [Showcase] = [
        Showcase(badge: BadgeSpec(name: "First Splash", tier: "BRONZE", tierLabel: "Bronze", shape: "hex", face: BadgeFace(big: "1", sub: "START", icon: nil, mark: nil)), size: 84),
        Showcase(badge: BadgeSpec(name: "Tuttenbrock Legend", tier: "LEGENDARY", tierLabel: "Legendary", shape: "hex", face: BadgeFace(big: "2.5K", sub: "STARTS", icon: nil, mark: nil)), size: 112),
        Showcase(badge: BadgeSpec(name: "Lake Local", tier: "GOLD", tierLabel: "Gold", shape: "circle", face: BadgeFace(big: "30", sub: "TAGE", icon: nil, mark: nil)), size: 84),
    ]

    private static let perks: [Perk] = [
        Perk(icon: "ticket", title: "Dein Abo immer dabei", text: "Laufzeit, Besuchstage und Starts auf einen Blick."),
        Perk(icon: "trophy", title: "Awards zum Freischalten", text: "Vom ersten Start bis zur Legende am Lift."),
        Perk(icon: "gift", title: "Zu jedem Award ein Gutschein", text: "Drinks, Eis und Pommes bis zur Private Session."),
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                hero
                HStack(alignment: .bottom, spacing: 6) {
                    ForEach(Self.showcase) { item in
                        BadgeView(badge: item.badge, size: item.size)
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.top, -34)

                VStack(alignment: .leading, spacing: 12) {
                    ForEach(Self.perks) { perk in
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: perk.icon)
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(palette.accent)
                                .frame(width: 36, height: 36)
                                .background(palette.accentBg)
                                .clipShape(RoundedRectangle(cornerRadius: 6))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(perk.title).font(.system(size: 15, weight: .bold)).foregroundStyle(palette.text)
                                Text(perk.text).font(.system(size: 14)).foregroundStyle(palette.muted)
                            }
                        }
                    }
                }
                .padding(.horizontal, 16)

                Group {
                    if sent {
                        sentCard
                    } else {
                        mailCard
                    }
                    if AppConfig.associatedDomainsEnabled {
                        Button("Mit Passkey anmelden") {
                            passkey()
                        }
                        .buttonStyle(.appGhost)
                        .disabled(busy)
                    }
                    Button(showPaste ? "Link einfügen ausblenden" : "Ich habe schon einen Link") {
                        withAnimation { showPaste.toggle() }
                    }
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(palette.link)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    if showPaste && !sent {
                        PasteLinkCard()
                    }
                }
                .padding(.horizontal, 16)
            }
            .padding(.bottom, 32)
        }
        .scrollDismissesKeyboard(.interactively)
        .ignoresSafeArea(edges: .top)
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: 6) {
            HeroLine(text: "Tuttenbrocksee")
            Text("Deine Saison")
                .displayStyle(52, heavy: true)
                .foregroundStyle(.white)
            Text("Starts sammeln, Awards holen, Gutscheine einlösen.")
                .font(.system(size: 15))
                .foregroundStyle(.white.opacity(0.88))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16)
        .padding(.top, 70)
        .padding(.bottom, 64)
        .background(HeroBackground())
    }

    private var mailCard: some View {
        Card(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("Los geht’s").displayStyle(23).foregroundStyle(palette.text)
                Text("Kein Passwort nötig: Wir schicken dir einen Link, mit dem du direkt drin bist.")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.muted)
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("E-Mail-Adresse").font(.system(size: 13, weight: .semibold)).foregroundStyle(palette.soft)
                TextField("", text: $email, prompt: Text("name@beispiel.de").foregroundStyle(palette.muted.opacity(0.7)))
                    .textContentType(.emailAddress)
                    .keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.send)
                    .onSubmit { send() }
                    .appField()
                Text("Am besten die, mit der du dein Abo oder Ticket gebucht hast.")
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
            }
            if let error {
                MessageView(text: error, isError: true)
            }
            Button(busy ? "Einen Moment …" : "Link zur App schicken") {
                send()
            }
            .buttonStyle(.appAccent)
            .disabled(busy)
        }
    }

    private var sentCard: some View {
        Card(spacing: 12) {
            Text("Schau in dein Postfach").displayStyle(23).foregroundStyle(palette.text)
            Text("Wenn es zu \(email) einen Zugang gibt oder du dich neu anmeldest, ist der Link gleich da. Tippe ihn auf diesem iPhone an oder kopiere ihn und füge ihn hier ein.")
                .font(.system(size: 14))
                .foregroundStyle(palette.soft)
            PasteLinkField()
            Text("Nichts da? Schau im Spam-Ordner nach.")
                .font(.system(size: 13))
                .foregroundStyle(palette.muted)
            Button("Andere Adresse eingeben") {
                sent = false
            }
            .buttonStyle(.appGhost)
        }
    }

    private func send() {
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !busy else { return }
        guard address.contains("@"), address.contains(".") else {
            error = "Bitte eine gültige E-Mail-Adresse eingeben."
            return
        }
        busy = true
        error = nil
        Task {
            do {
                try await model.requestMailLink(email: address)
                sent = true
            } catch let failure as APIError {
                error = failure.message
            } catch {
                self.error = APIError.offline.message
            }
            busy = false
        }
    }

    private func passkey() {
        busy = true
        Task {
            do {
                try await model.signInWithPasskey()
            } catch {
                await model.report(error)
            }
            busy = false
        }
    }
}

/// Zeile mit gelbem Schrägstrich über der Überschrift im Kopf (Standort).
struct HeroLine: View {
    @Environment(\.palette) private var palette
    let text: String

    var body: some View {
        HStack(spacing: 8) {
            Skew(angle: 20, radius: 0)
                .fill(palette.accent)
                .frame(width: 28, height: 6)
            Image(systemName: "mappin.and.ellipse")
                .font(.system(size: 11, weight: .bold))
            Text(text)
                .font(.system(size: 11, weight: .bold))
                .tracking(1.3)
                .textCase(.uppercase)
        }
        .foregroundStyle(.white.opacity(0.86))
    }
}

/// Karte „Link einfügen“ auf der Startseite.
struct PasteLinkCard: View {
    @Environment(\.palette) private var palette

    var body: some View {
        Card(spacing: 10) {
            Text("Link einfügen").font(.system(size: 15, weight: .bold)).foregroundStyle(palette.text)
            Text("Den Link aus der Anmelde-Mail oder deinen persönlichen Link zur App (aus der Einladung oder von der Kasse).")
                .font(.system(size: 14))
                .foregroundStyle(palette.muted)
            PasteLinkField()
        }
    }
}

/// Feld für den Link aus der Mail, mit Taste zum Einfügen aus der Zwischenablage.
struct PasteLinkField: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var text = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            TextField("", text: $text, prompt: Text("https://…").foregroundStyle(palette.muted.opacity(0.7)))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .keyboardType(.URL)
                .submitLabel(.go)
                .onSubmit { open(text) }
                .appField()
            if let error {
                MessageView(text: error, isError: true)
            }
            HStack(spacing: 10) {
                PasteButton(payloadType: String.self) { strings in
                    guard let first = strings.first else { return }
                    Task { @MainActor in
                        text = first
                        open(first)
                    }
                }
                .labelStyle(.titleAndIcon)
                .tint(palette.brand)
                Button(busy ? "Einen Moment …" : "Öffnen") {
                    open(text)
                }
                .buttonStyle(.app)
                .disabled(busy || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
        }
    }

    private func open(_ value: String) {
        guard !busy else { return }
        guard let link = AppLink.parse(value) else {
            error = "Das ist kein Link zur App. Kopiere den ganzen Link aus der Mail."
            return
        }
        busy = true
        error = nil
        Task {
            do {
                try await model.open(link)
            } catch let failure as APIError {
                error = failure.message
            } catch {
                self.error = APIError.offline.message
            }
            busy = false
        }
    }
}
