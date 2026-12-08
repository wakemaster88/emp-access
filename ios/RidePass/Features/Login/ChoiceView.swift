import SwiftUI

/// Nach dem Mail-Link: Wer bist du im Kundenkonto? Oder: Welche der gefundenen
/// Abos gehören dir? Wie `/app/willkommen/<schlüssel>` der Web-App.
struct ChoiceView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    /// Gewählte Person; -1 = „Ich fahre selbst nicht“.
    @State private var personId: Int = -1
    @State private var ticketIds: Set<Int> = []
    @State private var prepared = false
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let choice = model.choice {
                    Text("Willkommen")
                        .eyebrowStyle(palette.muted)
                        .padding(.top, 24)
                    Text(choice.title ?? "Fast geschafft")
                        .displayStyle(44)
                        .foregroundStyle(palette.text)
                    if let text = choice.text {
                        Text(text).font(.system(size: 15)).foregroundStyle(palette.soft)
                    }
                    Card(spacing: 4) {
                        if choice.kind == "persons" {
                            Text("Wer bist du?").eyebrowStyle(palette.muted).padding(.bottom, 4)
                            ForEach(choice.persons ?? []) { person in
                                ChoiceRow(title: person.name, detail: person.detail, selected: personId == person.id, round: true) {
                                    personId = person.id
                                }
                            }
                            if let none = choice.noneLabel {
                                ChoiceRow(title: none, detail: choice.noneDetail ?? "", selected: personId == -1, round: true) {
                                    personId = -1
                                }
                            }
                        } else {
                            ForEach(choice.abos ?? []) { abo in
                                ChoiceRow(title: abo.aboName, detail: "\(abo.holder) · \(abo.runtime)", selected: ticketIds.contains(abo.ticketId), round: false) {
                                    if ticketIds.contains(abo.ticketId) {
                                        ticketIds.remove(abo.ticketId)
                                    } else {
                                        ticketIds.insert(abo.ticketId)
                                    }
                                }
                            }
                        }
                        if let error {
                            MessageView(text: error, isError: true).padding(.top, 6)
                        }
                        Button(busy ? "Einen Moment …" : buttonTitle(choice)) {
                            submit(choice)
                        }
                        .buttonStyle(.app)
                        .disabled(busy)
                        .padding(.top, 8)
                    }
                    if let hint = choice.hint {
                        Text(hint).font(.system(size: 13)).foregroundStyle(palette.muted)
                    }
                }
                Button("Abbrechen") {
                    model.forget()
                }
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(palette.link)
                .frame(maxWidth: .infinity, minHeight: 44)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 32)
        }
        .onAppear { prepare() }
    }

    private func buttonTitle(_ choice: MailLinkResult) -> String {
        if choice.kind == "abos" && ticketIds.isEmpty && !(choice.abos ?? []).isEmpty { return "Ohne Abo weiter" }
        return "Weiter"
    }

    /// Vorauswahl wie im Browser: der Vorschlag des Kontos bzw. das einzige laufende Abo.
    private func prepare() {
        guard !prepared, let choice = model.choice else { return }
        prepared = true
        personId = choice.guess ?? -1
        let running = (choice.abos ?? []).filter { !$0.expired }
        if running.count == 1 { ticketIds = [running[0].ticketId] }
    }

    private func submit(_ choice: MailLinkResult) {
        guard !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                if choice.kind == "persons" {
                    try await model.finishChoice(personId: personId == -1 ? nil : personId)
                } else {
                    try await model.finishChoice(ticketIds: Array(ticketIds))
                }
            } catch let failure as APIError {
                error = failure.message
            } catch {
                self.error = APIError.offline.message
            }
            busy = false
        }
    }
}

/// Zeile der Auswahl: Name, Unterzeile und Marke (rund = eine Wahl, eckig = mehrere).
private struct ChoiceRow: View {
    @Environment(\.palette) private var palette
    let title: String
    let detail: String
    let selected: Bool
    let round: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.system(size: 15, weight: .bold)).foregroundStyle(palette.text)
                    if !detail.isEmpty {
                        Text(detail).font(.system(size: 14)).foregroundStyle(palette.muted)
                    }
                }
                Spacer(minLength: 8)
                Image(systemName: symbol)
                    .font(.system(size: 22))
                    .foregroundStyle(selected ? palette.accent : palette.lineStrong)
            }
            .frame(minHeight: 52)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private var symbol: String {
        if round { return selected ? "largecircle.fill.circle" : "circle" }
        return selected ? "checkmark.square.fill" : "square"
    }
}
