import SwiftUI
import UIKit

/// Profil: persönliche Daten mit Bild, Abo, Spitzname und Rangliste, Familie,
/// Anmeldung und Abmelden. Dieselben Regeln wie `/app/<token>/profil`.
struct ProfileView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var profile: Profile?
    @State private var error: String?

    var body: some View {
        Screen(refresh: { await reload() }) {
            if let persons = model.home?.persons, persons.count > 1 {
                PersonSwitch(persons: persons)
            }
            if let profile {
                content(profile)
            } else {
                LoadingState(error: error) {
                    await load()
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
        .scrollDismissesKeyboard(.interactively)
        .task(id: model.currentToken) {
            profile = nil
            await load()
        }
    }

    @ViewBuilder private func content(_ profile: Profile) -> some View {
        PersonSection(profile: profile, reload: reload)
        if let abo = profile.abo {
            SectionLabel(abo.title)
            Card {
                HStack(alignment: .firstTextBaseline) {
                    Text(abo.name)
                        .appFont(16, .bold)
                        .foregroundStyle(palette.text)
                    Spacer(minLength: 8)
                    PillView(text: abo.pillText, tone: abo.active ? "open" : "off")
                }
                Text(abo.text)
                    .appFont(14)
                    .foregroundStyle(palette.muted)
                if !abo.areas.isEmpty {
                    FlowLayout(spacing: 6) {
                        ForEach(abo.areas, id: \.self) { area in
                            Chip(text: area)
                        }
                    }
                }
            }
        }
        // „Abo fehlt?“ steht ohne aktives Abo oben, mit aktivem Abo am Ende.
        let aboActive = profile.abo?.active == true
        if profile.kasseCode && !aboActive {
            KasseCodeCard(reload: reload)
        }
        if profile.canEditNickname {
            SectionLabel("Spitzname und Rangliste")
            NicknameForm(profile: profile, reload: reload)
        }
        if let family = profile.family {
            FamilyCard(family: family, reload: reload)
        }
        if let security = profile.security {
            SectionLabel("Anmeldung")
            SecurityCard(security: security, reload: reload)
        }
        if let note = profile.note {
            Text(note)
                .appFont(13)
                .foregroundStyle(palette.muted)
        }
        if profile.kasseCode && aboActive {
            KasseCodeCard(reload: reload)
        }
        if profile.isSelf {
            LogoutSection()
        }
        Group {
            if let links = profile.links, !links.isEmpty {
                LegalSection(links: links)
            }
            if profile.isSelf, let info = profile.deleteAccount {
                DeleteAccountSection(info: info)
            }
            Text("Ride Pass für iOS \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                .appFont(12)
                .foregroundStyle(palette.muted)
                .frame(maxWidth: .infinity)
                .padding(.top, 4)
        }
    }

    private func load() async {
        guard let token = model.currentToken else { return }
        do {
            let fresh: Profile = try await model.api.get(model.path("native/profile"))
            guard token == model.currentToken else { return }
            profile = fresh
            error = nil
        } catch let failure as APIError where !failure.needsLogin {
            if profile == nil { error = failure.message }
        } catch {
            await model.report(error)
        }
    }

    /// Nach einer Änderung: Profil und Startseite neu holen (Name, Spitzname, Familie).
    private func reload() async {
        await load()
        await model.refreshHome(force: true)
    }
}

// MARK: Person

private struct PersonSection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let profile: Profile
    let reload: () async -> Void

    @State private var editing = false
    @State private var picking = false
    @State private var busy = false
    @State private var checking = false
    @State private var message: String?
    @State private var failed = false
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var birthSet = false
    @State private var birth = Date()

    private var person: Profile.Person { profile.person }
    private var name: String { "\(person.firstName) \(person.lastName)".trimmingCharacters(in: .whitespaces) }

    private var initials: String {
        let first = person.firstName.prefix(1)
        let last = person.lastName.prefix(1)
        let both = "\(first)\(last)".uppercased()
        return both.isEmpty ? "?" : both
    }

    var body: some View {
        HStack(spacing: 14) {
            avatar
            VStack(alignment: .leading, spacing: 3) {
                Text(name.isEmpty ? "Profil" : name)
                    .displayStyle(34, heavy: true)
                    .foregroundStyle(palette.text)
                    .minimumScaleFactor(0.6)
                    .lineLimit(2)
                if let subtitle = profile.subtitle {
                    Text(subtitle)
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.top, 4)
        if person.editable {
            Text("Ein neues Profilbild prüft vorher automatisch ein KI-Dienst (xAI), erst danach erscheint es.")
                .appFont(12)
                .foregroundStyle(palette.muted)
        }
        if editing {
            form
        } else {
            summary
        }
    }

    @ViewBuilder private var avatar: some View {
        let picture = ZStack {
            palette.accentBg
            RemoteImage(path: person.photo) {
                Text(initials)
                    .displayStyle(30)
                    .foregroundStyle(palette.accentSoft)
            }
        }
        .frame(width: 84, height: 84)
        .clipShape(Circle())
        .overlay(Circle().stroke(palette.lineStrong, lineWidth: 1))
        if person.editable {
            Button {
                picking = true
            } label: {
                picture.overlay(alignment: .bottomTrailing) {
                    Image(systemName: "camera.fill")
                        .appFont(12, .bold)
                        .foregroundStyle(palette.onAccent)
                        .frame(width: 28, height: 28)
                        .background(palette.accent)
                        .clipShape(Circle())
                }
            }
            .buttonStyle(.plain)
            .disabled(busy)
            .accessibilityLabel(person.photo != nil ? "Profilbild ändern" : "Profilbild wählen")
            .photoPick(isPresented: $picking) { image in
                savePhoto(image)
            }
        } else {
            picture
        }
    }

    private var summary: some View {
        Card(spacing: 0) {
            row("Vorname", person.firstName.isEmpty ? "–" : person.firstName)
            Divider().overlay(palette.line)
            row("Nachname", person.lastName.isEmpty ? "–" : person.lastName)
            Divider().overlay(palette.line)
            row("Geburtsdatum", birthText(person.birthDate))
            if person.editable {
                HStack(spacing: 8) {
                    Button {
                        startEdit()
                    } label: {
                        Label("Daten ändern", systemImage: "pencil")
                    }
                    .buttonStyle(AppButtonStyle(kind: .ghost, wide: true, small: true))
                    if person.photo != nil {
                        Button("Bild entfernen") {
                            removePhoto()
                        }
                        .buttonStyle(AppButtonStyle(kind: .ghost, wide: true, small: true))
                    }
                }
                .disabled(busy)
                .padding(.top, 10)
            }
            if checking {
                MessageView(text: "Bild wird geprüft …").padding(.top, 10)
            }
            if let message {
                MessageView(text: message, isError: failed).padding(.top, 10)
            }
        }
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(label)
                .appFont(14)
                .foregroundStyle(palette.muted)
            Spacer(minLength: 12)
            Text(value)
                .appFont(15, .bold)
                .foregroundStyle(palette.text)
                .multilineTextAlignment(.trailing)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
    }

    private var form: some View {
        Card(spacing: 12) {
            Text(person.managed ? "Daten deines Kindes" : "Persönliche Daten")
                .appFont(15, .bold)
                .foregroundStyle(palette.text)
            LabeledField(title: "Vorname") {
                TextField("", text: $firstName)
                    .textContentType(person.managed ? nil : .givenName)
                    .appField()
            }
            LabeledField(title: "Nachname") {
                TextField("", text: $lastName)
                    .textContentType(person.managed ? nil : .familyName)
                    .appField()
            }
            LabeledField(title: "Geburtsdatum") {
                if birthSet {
                    DatePicker("Geburtsdatum", selection: $birth, in: ...Date(), displayedComponents: .date)
                        .labelsHidden()
                        .environment(\.locale, Locale(identifier: "de_DE"))
                        .environment(\.calendar, gregorian)
                        .disabled(person.birthDateLocked)
                } else {
                    Button("Geburtsdatum eintragen") {
                        birthSet = true
                    }
                    .buttonStyle(.appSmall)
                    .disabled(person.birthDateLocked)
                }
                if person.birthDateLocked {
                    Text("Das Geburtsdatum wurde in der App schon geändert. Ändern kann es jetzt die Kasse.")
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                } else if person.birthDate != nil {
                    Text("Ein eingetragenes Geburtsdatum kannst du hier einmal im Jahr ändern, sonst an der Kasse.")
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                }
            }
            Text((person.managed ? "So steht dein Kind an der Kasse und auf seinen Abos." : "So stehst du an der Kasse und auf deinen Abos.") + " Für andere bleibt nur der Spitzname sichtbar.")
                .appFont(13)
                .foregroundStyle(palette.muted)
            if let message {
                MessageView(text: message, isError: failed)
            }
            HStack(spacing: 8) {
                Button("Speichern") {
                    save()
                }
                .buttonStyle(.app)
                .disabled(busy || firstName.trimmingCharacters(in: .whitespaces).isEmpty || lastName.trimmingCharacters(in: .whitespaces).isEmpty)
                Button("Abbrechen") {
                    editing = false
                    message = nil
                }
                .buttonStyle(.appGhost)
                .disabled(busy)
            }
        }
    }

    private func birthText(_ value: String?) -> String {
        guard let value else { return "nicht eingetragen" }
        let parts = value.split(separator: "-")
        guard parts.count == 3 else { return value }
        return "\(parts[2]).\(parts[1]).\(parts[0])"
    }

    private func startEdit() {
        firstName = person.firstName
        lastName = person.lastName
        if let date = dateFromYmd(person.birthDate) {
            birth = date
            birthSet = true
        } else {
            birthSet = false
        }
        message = nil
        editing = true
    }

    private struct PersonPayload: Encodable {
        let firstName: String
        let lastName: String
        let birthDate: String?

        enum CodingKeys: String, CodingKey {
            case firstName, lastName, birthDate
        }

        func encode(to encoder: Encoder) throws {
            var container = encoder.container(keyedBy: CodingKeys.self)
            try container.encode(firstName, forKey: .firstName)
            try container.encode(lastName, forKey: .lastName)
            // Leer heißt ausdrücklich `null`.
            try container.encode(birthDate, forKey: .birthDate)
        }
    }

    private func save() {
        let payload = PersonPayload(firstName: firstName, lastName: lastName, birthDate: birthSet ? ymd(birth) : nil)
        send(done: "Gespeichert.") {
            try await model.api.run("PATCH", model.path("person"), body: payload)
            editing = false
        }
    }

    private func savePhoto(_ image: UIImage?) {
        guard let image, let photo = PhotoEncoder.square(image) else {
            message = "Das Bild lässt sich nicht öffnen. Bitte ein anderes wählen."
            failed = true
            return
        }
        checking = true
        send(done: "Profilbild gespeichert.") {
            try await model.api.run("PATCH", model.path("person"), body: ["photo": photo])
        }
    }

    private func removePhoto() {
        send(done: "Profilbild entfernt.") {
            try await model.api.run("PATCH", model.path("person"), body: ["photo": String?.none])
        }
    }

    private func send(done: String, _ action: @escaping () async throws -> Void) {
        guard !busy else { return }
        busy = true
        message = nil
        Task {
            do {
                try await action()
                ImageCache.shared.clear()
                await reload()
                message = done
                failed = false
            } catch let failure as APIError where !failure.needsLogin {
                message = failure.status == 0 ? "Keine Verbindung." : failure.message
                failed = true
            } catch {
                await model.report(error)
            }
            busy = false
            checking = false
        }
    }
}

// MARK: Spitzname und Rangliste

private struct NicknameForm: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let profile: Profile
    let reload: () async -> Void

    @State private var nickname = ""
    @State private var ranking = false
    @State private var loaded = false
    @State private var busy = false
    @State private var message: String?
    @State private var failed = false

    private struct NicknameResult: Decodable {
        let nickname: String?
    }

    private struct NicknamePayload: Encodable {
        let nickname: String
        let showInRanking: Bool
    }

    var body: some View {
        Card(spacing: 12) {
            LabeledField(title: "Spitzname") {
                TextField("", text: $nickname)
                    .textInputAutocapitalization(.words)
                    .autocorrectionDisabled()
                    .appField()
                    .onChange(of: nickname) { _, value in
                        if value.count > 20 { nickname = String(value.prefix(20)) }
                    }
                Text(profile.person.managed ? "Für andere sichtbar, nie der Name oder ein Foto." : "Für andere sichtbar, nie dein Name oder Foto.")
                    .appFont(13)
                    .foregroundStyle(palette.muted)
            }
            Toggle(isOn: $ranking) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Rangliste")
                        .appFont(15, .bold)
                        .foregroundStyle(palette.text)
                    Text("Mit Spitznamen in Ranglisten und Challenges stehen")
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                }
            }
            .tint(palette.brand)
            if let message {
                MessageView(text: message, isError: failed)
            }
            Button("Speichern") {
                save()
            }
            .buttonStyle(.app)
            .disabled(busy)
        }
        .onAppear {
            guard !loaded else { return }
            loaded = true
            nickname = profile.nickname ?? ""
            ranking = profile.showInRanking
        }
    }

    private func save() {
        busy = true
        message = nil
        Task {
            do {
                let result: NicknameResult = try await model.api.send(
                    "PATCH", model.path("profile"), body: NicknamePayload(nickname: nickname, showInRanking: ranking)
                )
                nickname = result.nickname ?? ""
                message = "Gespeichert."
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
