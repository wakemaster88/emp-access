import SwiftUI

/// Öffnungszeiten als Monatskalender mit Liste der nächsten Tage, je Bereich.
struct TimesView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @State private var times: Times?
    @State private var error: String?
    @State private var monthKey: String?
    @State private var scheduleId: Int?
    @State private var loading = false

    var body: some View {
        Screen(refresh: { await load() }) {
            if let times {
                content(times)
            } else {
                LoadingState(error: error) {
                    await load()
                }
            }
        }
        .navigationTitle("Öffnungszeiten")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            await load()
        }
    }

    @ViewBuilder private func content(_ times: Times) -> some View {
        if let month = times.month {
            if times.schedules.count > 1 {
                FlowLayout(spacing: 6) {
                    ForEach(times.schedules) { schedule in
                        Button {
                            show(month: month.key, schedule: schedule.id)
                        } label: {
                            Text(schedule.name)
                                .appFont(13, .semibold)
                                .padding(.horizontal, 13)
                                .frame(minHeight: 36)
                                .foregroundStyle(schedule.id == times.scheduleId ? palette.onAccent : palette.text)
                                .background(schedule.id == times.scheduleId ? palette.accent : palette.line)
                                .clipShape(Capsule())
                                .frame(minHeight: 44)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(schedule.id == times.scheduleId ? "\(schedule.name), ausgewählt" : schedule.name)
                    }
                }
            }
            calendar(times, month)
            if let today = month.todayText, !today.isEmpty {
                Text(today.keepingTimesTogether)
                    .appFont(14, .semibold)
                    .foregroundStyle(palette.soft)
            }
            SectionLabel(month.listTitle)
            if month.list.isEmpty {
                Card {
                    Text(month.listEmptyText ?? "Kein Tag geplant.")
                        .appFont(14)
                        .foregroundStyle(palette.muted)
                    if let next = month.next {
                        Button("Nächsten Monat ansehen") {
                            show(month: next, schedule: times.scheduleId)
                        }
                        .buttonStyle(.appSmall)
                    }
                }
            } else {
                Card(spacing: 0) {
                    ForEach(month.list) { day in
                        listRow(day)
                        if day.id != month.list.last?.id {
                            Divider().overlay(palette.line)
                        }
                    }
                }
            }
        } else {
            Card {
                Text(times.emptyText ?? "Gerade sind keine Öffnungszeiten hinterlegt.")
                    .appFont(14)
                    .foregroundStyle(palette.muted)
            }
        }
    }

    private func calendar(_ times: Times, _ month: Times.Month) -> some View {
        Card(spacing: 10) {
            HStack {
                navButton("chevron.left", label: "Monat zurück", target: month.prev, schedule: times.scheduleId)
                Spacer(minLength: 8)
                Text(month.title)
                    .displayStyle(22)
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                navButton("chevron.right", label: "Monat vor", target: month.next, schedule: times.scheduleId)
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 3), count: 7), spacing: 3) {
                ForEach(times.weekdays, id: \.self) { weekday in
                    Text(weekday)
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundStyle(palette.muted)
                        .frame(maxWidth: .infinity)
                        .accessibilityHidden(true)
                }
                ForEach(month.days) { day in
                    dayCell(day)
                }
            }
            .opacity(loading ? 0.5 : 1)
            HStack(spacing: 14) {
                legend(palette.accentBg, palette.brand, "geöffnet")
                legend(palette.accent.opacity(0.22), palette.accent, "Sondertag")
            }
            .appFont(12)
            .foregroundStyle(palette.muted)
        }
    }

    private func navButton(_ icon: String, label: String, target: String?, schedule: Int?) -> some View {
        Button {
            if let target { show(month: target, schedule: schedule) }
        } label: {
            Image(systemName: icon)
                .appFont(15, .bold)
                .foregroundStyle(palette.text)
                .frame(width: 44, height: 44)
        }
        .buttonStyle(.plain)
        .opacity(target == nil ? 0 : 1)
        .disabled(target == nil || loading)
        .accessibilityLabel(label)
        .accessibilityHidden(target == nil)
    }

    private func legend(_ fill: Color, _ stroke: Color, _ text: String) -> some View {
        HStack(spacing: 5) {
            RoundedRectangle(cornerRadius: 3)
                .fill(fill)
                .overlay(RoundedRectangle(cornerRadius: 3).stroke(stroke, lineWidth: 1))
                .frame(width: 12, height: 12)
            Text(text)
        }
    }

    private func dayCell(_ day: Times.Day) -> some View {
        // Vergangene Tage sind gedämpft, bleiben aber lesbar: eigene Farben statt halber Deckkraft.
        let gone = day.inMonth && day.past && !day.today
        let fill: Color
        if !day.inMonth {
            fill = .clear
        } else if day.exception {
            fill = palette.accent.opacity(gone ? 0.10 : 0.22)
        } else if day.open {
            fill = palette.accentBg.opacity(gone ? 0.55 : 1)
        } else {
            fill = palette.bg
        }
        let stroke: Color
        if day.today {
            stroke = palette.accent
        } else if day.inMonth && day.exception {
            stroke = palette.accent.opacity(gone ? 0.35 : 0.7)
        } else if day.inMonth && day.open && !gone {
            stroke = palette.brand
        } else {
            stroke = palette.line
        }
        return VStack(spacing: 1) {
            Text(String(day.day))
                .font(.system(size: 13, weight: day.today ? .heavy : .semibold))
                .foregroundStyle(day.inMonth ? (gone ? palette.muted : palette.text) : palette.muted.opacity(0.45))
            if day.inMonth, day.open, let hours = day.hours {
                Text(hours.replacingOccurrences(of: " und ", with: " "))
                    .font(.system(size: 10, weight: .medium))
                    .foregroundStyle(gone ? palette.muted : palette.accentSoft)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
                    .minimumScaleFactor(0.7)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 44)
        .background(fill)
        .clipShape(RoundedRectangle(cornerRadius: 5))
        .overlay(RoundedRectangle(cornerRadius: 5).stroke(stroke, lineWidth: day.today ? 2 : 1).opacity(day.inMonth ? 1 : 0))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(day.label)
        .accessibilityHidden(!day.inMonth)
    }

    private func listRow(_ day: Times.ListDay) -> some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(day.today ? "Heute" : day.label)
                    .appFont(15, .bold)
                    .foregroundStyle(day.today ? palette.accent : palette.text)
                if let note = day.note, !note.isEmpty {
                    Text(note)
                        .appFont(13)
                        .foregroundStyle(palette.muted)
                }
            }
            Spacer(minLength: 8)
            Text(day.hoursText)
                .appFont(14, day.open ? .semibold : .regular)
                .foregroundStyle(day.open ? palette.accentSoft : palette.muted)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
    }

    private func show(month: String, schedule: Int?) {
        monthKey = month
        scheduleId = schedule
        Task { await load() }
    }

    private func load() async {
        var query: [String] = []
        if let monthKey { query.append("monat=\(monthKey)") }
        if let scheduleId { query.append("bereich=\(scheduleId)") }
        let suffix = query.isEmpty ? "" : "?" + query.joined(separator: "&")
        loading = true
        do {
            let fresh: Times = try await model.api.get(model.path("native/times") + suffix)
            times = fresh
            error = nil
        } catch let failure as APIError where !failure.needsLogin {
            if times == nil {
                error = failure.message
            } else {
                model.notice = failure.message
            }
        } catch {
            await model.report(error)
        }
        loading = false
    }
}
