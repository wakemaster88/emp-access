import SwiftUI

/// Gutscheine: offene mit Code zum Zeigen, was als Nächstes kommt, und die
/// eingelösten. Dazu die Skills, die man selbst schaltet.
struct VouchersView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        Screen {
            ViewingBanner()
            Text("Gutscheine")
                .displayStyle(40, heavy: true)
                .foregroundStyle(palette.text)
            if let home = model.home {
                VoucherList(home: home)
            } else {
                LoadingState(error: model.homeError) {
                    await model.refreshHome(force: true)
                }
            }
        }
        .toolbar(.hidden, for: .navigationBar)
    }
}

private struct VoucherList: View {
    @Environment(\.palette) private var palette
    let home: Home

    private var open: [Voucher] { home.vouchers.filter { $0.isOpen } }
    private var past: [Voucher] { home.vouchers.filter { !$0.isOpen } }
    private var soon: [Award] { home.soonAwardIds.compactMap { home.award($0) } }

    var body: some View {
        Text(home.skills.isEmpty
            ? "Awards und Challenges bringen dir Gutscheine. Zeig den Code am Imbiss oder an der Kasse."
            : "Awards und Challenges bringen dir Gutscheine und Skills. Gutscheine zeigst du am Imbiss oder an der Kasse, Skills schaltest du selbst.")
            .appFont(14)
            .foregroundStyle(palette.muted)
        SkillsSection(skills: home.skills)
        CountHeader(title: "Offen", count: open.count)
        if let soonText = home.vouchersSoonText, !soonText.isEmpty {
            SoonNote(text: soonText)
        }
        if open.isEmpty {
            Card {
                Text("Gerade kein offener Gutschein. Der nächste kommt mit deinem nächsten Award.")
                    .appFont(14)
                    .foregroundStyle(palette.muted)
            }
        } else {
            ForEach(open) { voucher in
                Ticket(voucher: voucher)
            }
        }
        if !soon.isEmpty {
            SectionLabel("Als Nächstes")
            ForEach(soon) { award in
                soonRow(award)
            }
        }
        if !past.isEmpty {
            CountHeader(title: "Eingelöst und abgelaufen", count: past.count)
            ForEach(past) { voucher in
                pastRow(voucher)
            }
        }
    }

    private func soonRow(_ award: Award) -> some View {
        NavigationLink(value: Route.award(award.id)) {
            HStack(spacing: 12) {
                BadgeView(badge: award.badge, size: 46)
                    .saturation(0.4)
                    .opacity(0.85)
                VStack(alignment: .leading, spacing: 2) {
                    Text(award.voucherLabel ?? award.name)
                        .appFont(14, .bold)
                        .foregroundStyle(palette.text)
                        .multilineTextAlignment(.leading)
                    Text("\(award.name) · \(award.remainingText)")
                        .appFont(12)
                        .foregroundStyle(palette.muted)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                Image(systemName: "lock.fill")
                    .appFont(13)
                    .foregroundStyle(palette.muted)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .frame(minHeight: 56)
            .overlay(
                RoundedRectangle(cornerRadius: 6)
                    .stroke(palette.line, style: StrokeStyle(lineWidth: 1, dash: [4, 4]))
            )
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func pastRow(_ voucher: Voucher) -> some View {
        HStack(spacing: 12) {
            if let award = voucher.award {
                BadgeView(badge: award.badge, size: 42)
                    .saturation(0.5)
            } else {
                Image(systemName: "gift")
                    .appFont(18)
                    .foregroundStyle(palette.muted)
                    .frame(width: 42)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(voucher.label)
                    .appFont(14, .bold)
                    .foregroundStyle(palette.soft)
                if let text = voucher.pastText {
                    Text(text)
                        .appFont(12)
                        .foregroundStyle(palette.muted)
                }
            }
            Spacer(minLength: 8)
            if voucher.state == "redeemed" {
                Image(systemName: "checkmark")
                    .appFont(13, .bold)
                    .foregroundStyle(palette.muted)
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .frame(minHeight: 56)
        .background(palette.card.opacity(0.6))
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .accessibilityElement(children: .combine)
    }
}

/// Hinweis, dass offene Gutscheine bald ablaufen (Start und „Gutscheine“).
struct SoonNote: View {
    @Environment(\.palette) private var palette
    let text: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: "clock.fill")
                .appFont(13, .bold)
                .accessibilityHidden(true)
            Text(text)
                .appFont(14, .semibold)
                .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
        }
        .foregroundStyle(palette.accent)
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .background(palette.accent.opacity(0.12))
        .clipShape(RoundedRectangle(cornerRadius: 6))
    }
}

/// Abschnittstitel mit Anzahl rechts.
struct CountHeader: View {
    @Environment(\.palette) private var palette
    let title: String
    let count: Int

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).eyebrowStyle(palette.muted)
            Spacer(minLength: 8)
            Text(String(count))
                .appFont(12, .semibold)
                .foregroundStyle(palette.muted)
        }
        .padding(.top, 6)
    }
}

/// Offener Gutschein als Ticket: Abzeichen, Wert groß, rechts „Zeigen“.
private struct Ticket: View {
    @Environment(\.palette) private var palette
    let voucher: Voucher

    var body: some View {
        NavigationLink(value: Route.voucher(voucher.id)) {
            HStack(spacing: 0) {
                HStack(spacing: 12) {
                    if let award = voucher.award {
                        BadgeView(badge: award.badge, size: 56)
                    } else {
                        Image(systemName: "gift.fill")
                            .appFont(22)
                            .foregroundStyle(palette.accent)
                            .frame(width: 56)
                    }
                    VStack(alignment: .leading, spacing: 2) {
                        if let award = voucher.award {
                            HStack(spacing: 4) {
                                TierTag(tier: award.tier, label: award.tierLabel)
                                Text("· \(award.name)").eyebrowStyle(palette.muted).lineLimit(1)
                            }
                        } else if let source = voucher.source {
                            Text(source).eyebrowStyle(palette.muted).lineLimit(1)
                        }
                        Text(voucher.head)
                            .displayStyle(30, heavy: true)
                            .foregroundStyle(palette.text)
                            .multilineTextAlignment(.leading)
                            .minimumScaleFactor(0.7)
                        if let detail = voucher.detail, !detail.isEmpty {
                            Text(detail)
                                .appFont(13)
                                .foregroundStyle(palette.soft)
                                .multilineTextAlignment(.leading)
                        }
                        HStack(spacing: 4) {
                            if voucher.soon {
                                Image(systemName: "clock.fill")
                                    .appFont(12, .bold)
                                    .accessibilityHidden(true)
                            }
                            Text(voucher.validityText)
                                .appFont(12, voucher.soon ? .bold : .regular)
                        }
                        .foregroundStyle(voucher.soon ? palette.accent : palette.muted)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 12)
                VStack(spacing: 4) {
                    Image(systemName: "qrcode")
                        .appFont(24)
                    Text("Zeigen")
                        .appFont(12, .bold)
                }
                .foregroundStyle(palette.onAccent)
                .padding(.horizontal, 8)
                .frame(minWidth: 72)
                .frame(maxHeight: .infinity)
                .background(palette.accent)
            }
            .background(palette.card)
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(palette.accent.opacity(0.7), lineWidth: 1))
            .fixedSize(horizontal: false, vertical: true)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Gutschein \(voucher.label). \(voucher.validityText). Zeigen")
    }
}

/// Ein Gutschein zum Vorzeigen: QR-Code und Code in Klarschrift.
struct VoucherDetailView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    let voucherId: Int

    var body: some View {
        Screen {
            if let voucher = model.home?.voucher(voucherId) {
                detail(voucher)
            } else if model.home != nil {
                Card {
                    Text("Diesen Gutschein gibt es nicht mehr.")
                        .appFont(14)
                        .foregroundStyle(palette.muted)
                }
            } else {
                LoadingState(error: model.homeError) {
                    await model.refreshHome(force: true)
                }
            }
        }
        .navigationTitle("Gutschein")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: voucherId) {
            await watch()
        }
    }

    /// Solange der Code offen gezeigt wird, alle paar Sekunden nachsehen, ob die Kasse ihn eingelöst hat.
    private func watch() async {
        while !Task.isCancelled {
            try? await Task.sleep(nanoseconds: 10_000_000_000)
            guard !Task.isCancelled, model.home?.voucher(voucherId)?.isOpen == true else { return }
            await model.refreshHome(force: true)
            // Die Kasse hat gerade eingelöst: kurz spürbar bestätigen.
            if model.home?.voucher(voucherId)?.state == "redeemed" { Haptics.success() }
        }
    }

    @ViewBuilder private func detail(_ voucher: Voucher) -> some View {
        Card(spacing: 12) {
            VStack(spacing: 12) {
                if let award = voucher.award {
                    BadgeView(badge: award.badge, size: 92)
                }
                if let source = voucher.source {
                    Text(source).eyebrowStyle(palette.muted)
                }
                Text(voucher.label)
                    .displayStyle(36, heavy: true)
                    .foregroundStyle(palette.text)
                    .multilineTextAlignment(.center)
                if voucher.isOpen {
                    QRCodeView(text: voucher.code, size: 220)
                        .accessibilityLabel("QR-Code des Gutscheins \(voucher.code)")
                }
                Text(voucher.code)
                    .appFont(20, .bold, design: .monospaced)
                    .tracking(1.5)
                    .foregroundStyle(palette.text)
                    .textSelection(.enabled)
                HStack(spacing: 8) {
                    PillView(text: voucher.stateLabel, tone: voucher.isOpen ? "open" : "off")
                    Text(voucher.stateText)
                        .appFont(14)
                        .foregroundStyle(palette.muted)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 10)
        }
        if voucher.isOpen {
            Card {
                Text("So löst du ihn ein")
                    .appFont(15, .bold)
                    .foregroundStyle(palette.text)
                Text("Zeig den Code am Imbiss oder an der Kasse. Das Personal scannt ihn, danach ist er entwertet und gilt nicht noch einmal.")
                    .appFont(14)
                    .foregroundStyle(palette.soft)
            }
            .keepAwake(bright: true)
        }
    }
}
