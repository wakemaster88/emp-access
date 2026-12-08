import SwiftUI

/// Neues Abo im Kundenkonto, das noch keiner Person gehört: „Für wen ist es?“
struct ForWhomCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let abo: Konto.OpenAbo
    let persons: [Konto.Person]

    private enum Choice: Hashable {
        case person(Int)
        case new
    }

    @State private var choice: Choice?
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var birthDate = gregorian.date(byAdding: .year, value: -12, to: Date()) ?? Date()
    @State private var birthChosen = false
    @State private var busy = false
    @State private var error: String?

    private var ready: Bool {
        switch choice {
        case .none: return false
        case .person: return true
        case .new: return !firstName.trimmingCharacters(in: .whitespaces).isEmpty && birthChosen
        }
    }

    var body: some View {
        Card(spacing: 10) {
            Text("Neues Abo").eyebrowStyle(palette.muted)
            HStack(alignment: .firstTextBaseline) {
                Text(abo.aboName)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                Text(abo.runtime)
                    .font(.system(size: 13))
                    .foregroundStyle(palette.muted)
            }
            Text("Für wen ist es?")
                .font(.system(size: 14))
                .foregroundStyle(palette.soft)
            ForEach(persons) { person in
                RadioRow(title: person.label, detail: nil, selected: choice == .person(person.id)) {
                    choice = .person(person.id)
                }
            }
            RadioRow(title: "Jemand anderes", detail: nil, selected: choice == .new) {
                choice = .new
            }
            if choice == .new {
                LabeledField(title: "Vorname") {
                    TextField("", text: $firstName)
                        .textContentType(.givenName)
                        .appField()
                }
                LabeledField(title: "Nachname") {
                    TextField("", text: $lastName)
                        .textContentType(.familyName)
                        .appField()
                }
                DatePicker("Geburtsdatum", selection: $birthDate, in: ...Date(), displayedComponents: .date)
                    .font(.system(size: 14))
                    .foregroundStyle(palette.soft)
                    .environment(\.locale, Locale(identifier: "de_DE"))
                    .environment(\.calendar, gregorian)
                    .onChange(of: birthDate) { _, _ in
                        birthChosen = true
                    }
            }
            if let error {
                MessageView(text: error, isError: true)
            }
            Button(busy ? "Einen Moment …" : "Speichern") {
                submit()
            }
            .buttonStyle(.app)
            .disabled(busy || !ready)
        }
        .onAppear {
            if lastName.isEmpty { lastName = abo.lastName ?? "" }
        }
    }

    private struct Payload: Encodable {
        let ticketId: Int
        var personId: Int?
        var firstName: String?
        var lastName: String?
        var birthDate: String?
    }

    private func submit() {
        guard let choice, ready, !busy else { return }
        var payload = Payload(ticketId: abo.ticketId)
        switch choice {
        case .person(let id):
            payload.personId = id
        case .new:
            payload.firstName = firstName
            payload.lastName = lastName
            payload.birthDate = ymd(birthDate)
        }
        busy = true
        error = nil
        Task {
            do {
                try await model.api.run("POST", model.path("rider"), body: payload)
                await model.refreshHome(force: true)
            } catch let failure as APIError where failure.status == 409 {
                // Schon zugeordnet (z. B. auf einem anderen Gerät): einfach neu laden.
                await model.refreshHome(force: true)
            } catch let failure as APIError where !failure.needsLogin {
                error = failure.message
            } catch {
                await model.report(error)
            }
            busy = false
        }
    }
}

/// Gregorianischer Kalender in der Zeitzone des Geräts (unabhängig vom eingestellten Kalender).
let gregorian = Calendar(identifier: .gregorian)

/// Datum als `YYYY-MM-DD`, wie es der Server erwartet.
func ymd(_ date: Date) -> String {
    let parts = gregorian.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 2000, parts.month ?? 1, parts.day ?? 1)
}

/// `YYYY-MM-DD` als Datum im Kalender des Geräts.
func dateFromYmd(_ value: String?) -> Date? {
    guard let value else { return nil }
    let parts = value.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return gregorian.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
}

/// Auswahlzeile mit Punkt (eine von mehreren).
struct RadioRow: View {
    @Environment(\.palette) private var palette
    let title: String
    let detail: String?
    let selected: Bool
    var multiple = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundStyle(palette.text)
                        .multilineTextAlignment(.leading)
                    if let detail, !detail.isEmpty {
                        Text(detail)
                            .font(.system(size: 13))
                            .foregroundStyle(palette.muted)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 8)
                Image(systemName: symbol)
                    .font(.system(size: 22))
                    .foregroundStyle(selected ? palette.accent : palette.lineStrong)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private var symbol: String {
        if multiple { return selected ? "checkmark.square.fill" : "square" }
        return selected ? "largecircle.fill.circle" : "circle"
    }
}

/// Eingabefeld mit Beschriftung darüber.
struct LabeledField<Content: View>: View {
    @Environment(\.palette) private var palette
    let title: String
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(palette.soft)
            content()
        }
    }
}
