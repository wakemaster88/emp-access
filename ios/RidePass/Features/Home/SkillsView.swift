import SwiftUI

/// Skills: Geräte, die man mit einem Award selbst schalten darf (Dusche,
/// Musik). Steht auf der Startseite und unter „Gutscheine“.
struct SkillsSection: View {
    @Environment(\.palette) private var palette
    let skills: [Skill]

    var body: some View {
        if !skills.isEmpty {
            HStack(alignment: .firstTextBaseline) {
                Text("Deine Skills").eyebrowStyle(palette.muted)
                Spacer(minLength: 8)
                Text(String(skills.count))
                    .appFont(12, .semibold)
                    .foregroundStyle(palette.muted)
            }
            .padding(.top, 6)
            ForEach(skills) { skill in
                SkillCard(skill: skill)
            }
        }
    }
}

private struct SkillBody: Encodable {
    let skillId: Int
    let option: String?
}

private struct SkillCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let skill: Skill
    @State private var option: String?
    @State private var busy = false
    @State private var message: String?
    @State private var failed = false

    var body: some View {
        Card(spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(skill.name)
                    .displayStyle(24)
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                PillView(text: skill.leftText)
            }
            if let description = skill.description, !description.isEmpty {
                Text(description)
                    .appFont(14)
                    .foregroundStyle(palette.muted)
            }
            if skill.isMusic && !skill.options.isEmpty {
                FlowLayout(spacing: 6) {
                    ForEach(skill.options) { item in
                        Button {
                            option = item.key
                        } label: {
                            Text(item.name)
                                .appFont(13, .semibold)
                                .padding(.horizontal, 12)
                                .frame(minHeight: 36)
                                .foregroundStyle(option == item.key ? palette.onAccent : palette.text)
                                .background(option == item.key ? palette.accent : palette.line)
                                .clipShape(Capsule())
                                .frame(minHeight: 44)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(option == item.key ? "\(item.name), ausgewählt" : item.name)
                    }
                }
            }
            Button {
                run()
            } label: {
                Label(busy ? "Schaltet …" : skill.action, systemImage: "bolt.fill")
            }
            .buttonStyle(.appAccent)
            .disabled(busy || skill.blocked || model.home?.canManage != true)
            if let message {
                MessageView(text: message, isError: failed)
            } else if let block = skill.blockText {
                Text(block)
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
            Text(skill.sourceText)
                .appFont(12)
                .foregroundStyle(palette.muted)
        }
    }

    private func run() {
        if skill.isMusic && option == nil {
            message = "Wähl zuerst, was laufen soll."
            failed = true
            return
        }
        busy = true
        message = nil
        Task {
            do {
                let result: SkillResult = try await model.api.send(
                    "POST", model.path("skill"), body: SkillBody(skillId: skill.id, option: skill.isMusic ? option : nil)
                )
                message = result.text ?? "Läuft."
                failed = false
                Haptics.success()
                await model.refreshHome(force: true)
            } catch let error as APIError where !error.needsLogin {
                message = error.status == 0 ? "Keine Verbindung. Versuch es gleich noch einmal." : error.message
                failed = true
            } catch {
                await model.report(error)
            }
            busy = false
        }
    }
}
