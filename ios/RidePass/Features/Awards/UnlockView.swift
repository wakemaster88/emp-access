import SwiftUI

/// Freischalt-Moment: Ein neuer Award füllt den Bildschirm, mit Strahlen und
/// Konfetti. Bei mehreren nacheinander; danach merkt sich der Server, dass
/// sie gezeigt wurden.
struct UnlockView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var index = 0
    @State private var shown = false

    private var queue: [Unlock] { model.unlockQueue }

    var body: some View {
        ZStack {
            palette.bg.ignoresSafeArea()
            if !queue.isEmpty {
                let unlock = queue[min(index, queue.count - 1)]
                let last = index >= queue.count - 1
                Rays(color: tierColor(unlock.tier))
                    .ignoresSafeArea()
                if !reduceMotion {
                    Confetti()
                        .id(unlock.awardId)
                        .ignoresSafeArea()
                        .allowsHitTesting(false)
                }
                // Passt der Moment nicht auf den Bildschirm (große Textgröße, kleines
                // Gerät), lässt er sich scrollen statt unten abgeschnitten zu sein.
                ViewThatFits(in: .vertical) {
                    content(unlock, last: last)
                    ScrollView {
                        content(unlock, last: last)
                    }
                }
                .id(unlock.awardId)
            }
        }
        .onAppear {
            withAnimation(.spring(response: 0.6, dampingFraction: 0.62)) { shown = true }
            Haptics.success()
        }
        .onChange(of: index) { _, _ in
            Haptics.success()
        }
    }

    private func content(_ unlock: Unlock, last: Bool) -> some View {
        VStack(spacing: 14) {
            HStack {
                Text("Award freigeschaltet")
                    .appFont(12, .semibold)
                    .tracking(1.2)
                    .textCase(.uppercase)
                    .foregroundStyle(palette.accent)
                Spacer(minLength: 8)
                if queue.count > 1 {
                    Text("\(index + 1) von \(queue.count)")
                        .appFont(12, .semibold)
                        .foregroundStyle(palette.muted)
                }
            }
            Spacer(minLength: 0)
            BadgeView(badge: unlock.badge, size: 220, ribbon: true)
                .scaleEffect(shown ? 1 : 0.4)
                .opacity(shown ? 1 : 0)
            Text(unlock.name)
                .displayStyle(44, heavy: true)
                .foregroundStyle(palette.text)
                .multilineTextAlignment(.center)
                .minimumScaleFactor(0.6)
            Text(unlock.text)
                .appFont(15)
                .foregroundStyle(palette.soft)
                .multilineTextAlignment(.center)
            stats
            if let voucher = unlock.voucherLabel {
                reward(icon: "gift.fill", label: "Dein Gutschein", title: voucher, note: unlock.bonus.map { "Dazu: \($0)." })
            }
            if let skill = unlock.skillLabel {
                reward(icon: "bolt.fill", label: "Dein Skill", title: skill, note: "Du darfst jetzt selbst schalten.")
            }
            if last, let next = model.home?.award(model.home?.nextAwardId) {
                nextGoal(next)
            }
            Spacer(minLength: 0)
            actions(unlock, last: last)
        }
        .padding(.horizontal, 20)
        .padding(.top, 18)
        .padding(.bottom, 14)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Award freigeschaltet: \(unlock.name)")
    }

    @ViewBuilder private var stats: some View {
        if let items = model.home?.unlockStats, !items.isEmpty {
            if typeSize.isAccessibilitySize {
                // Sehr große Schrift: drei Spalten sind zu schmal für „Besuchstage“, also Zeilen.
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(items, id: \.self) { item in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(item.value)
                                .displayStyle(26)
                                .foregroundStyle(palette.text)
                            Text(item.label)
                                .appFont(12)
                                .foregroundStyle(palette.muted)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.vertical, 4)
            } else {
                HStack(alignment: .top, spacing: 8) {
                    ForEach(items, id: \.self) { item in
                        VStack(spacing: 2) {
                            Text(item.value)
                                .displayStyle(26)
                                .foregroundStyle(palette.text)
                            Text(item.label)
                                .appFont(12)
                                .foregroundStyle(palette.muted)
                                .multilineTextAlignment(.center)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
                .padding(.vertical, 4)
            }
        }
    }

    private func reward(icon: String, label: String, title: String, note: String?) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon)
                .appFont(20)
                .foregroundStyle(palette.accent)
                .frame(width: 30)
            VStack(alignment: .leading, spacing: 2) {
                Text(label).eyebrowStyle(palette.muted)
                Text(title)
                    .appFont(16, .bold)
                    .foregroundStyle(palette.text)
                if let note {
                    Text(note)
                        .appFont(12.5)
                        .foregroundStyle(palette.muted)
                }
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(palette.card)
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .overlay(RoundedRectangle(cornerRadius: 6).stroke(palette.accent.opacity(0.6), lineWidth: 1))
    }

    private func nextGoal(_ next: Award) -> some View {
        // Ein Text statt zwei nebeneinander: bei großer Schrift bricht er um, statt beide zu kürzen.
        let label: Text = Text("Nächstes Ziel:").foregroundStyle(palette.muted)
        let name: Text = Text(next.name).fontWeight(.bold).foregroundStyle(palette.text)
        return HStack(spacing: 12) {
            BadgeView(badge: next.badge, size: 46)
                .saturation(0.4)
                .opacity(0.85)
            VStack(alignment: .leading, spacing: 5) {
                Text("\(label) \(name)")
                    .appFont(13)
                    .lineLimit(2)
                if next.countable {
                    ProgressBar(percent: next.percent, height: 6)
                }
            }
            if next.countable {
                Text(next.progressText)
                    .appFont(12, .semibold)
                    .foregroundStyle(palette.soft)
            }
        }
    }

    private func actions(_ unlock: Unlock, last: Bool) -> some View {
        VStack(spacing: 6) {
            if !last {
                Button("Weiter") {
                    index += 1
                }
                .buttonStyle(.appAccent)
                Button("Überspringen") { close() }
                    .buttonStyle(.appGhost)
            } else {
                Button(unlock.voucherId != nil ? "Gutschein zeigen" : "Zu den Awards") {
                    if let id = unlock.voucherId {
                        model.show(.voucher(id), in: .vouchers)
                    } else {
                        model.tab = .awards
                    }
                    close()
                }
                .buttonStyle(.appAccent)
                Button("Schließen") { close() }
                    .buttonStyle(.appGhost)
            }
        }
    }

    private func close() {
        Task { await model.unlocksSeen() }
    }
}

/// Strahlen hinter dem Abzeichen, drehen sich langsam.
private struct Rays: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let color: Color
    @State private var turning = false

    var body: some View {
        GeometryReader { geo in
            let side = max(geo.size.width, geo.size.height) * 1.5
            Canvas { context, size in
                let center = CGPoint(x: size.width / 2, y: size.height / 2)
                let radius = size.width / 2
                for step in 0..<12 {
                    let start = Angle.degrees(Double(step) * 30)
                    var path = Path()
                    path.move(to: center)
                    path.addArc(center: center, radius: radius, startAngle: start, endAngle: start + .degrees(13), clockwise: false)
                    path.closeSubpath()
                    context.fill(path, with: .color(color.opacity(0.11)))
                }
            }
            .frame(width: side, height: side)
            .mask {
                RadialGradient(colors: [Color.white, Color.white.opacity(0)], center: .center, startRadius: 0, endRadius: side / 2)
            }
            .rotationEffect(.degrees(turning ? 360 : 0))
            .position(x: geo.size.width / 2, y: geo.size.height * 0.36)
        }
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.linear(duration: 40).repeatForever(autoreverses: false)) { turning = true }
        }
        .accessibilityHidden(true)
    }
}

/// Konfetti: fällt einmal von oben durch das Bild.
private struct Confetti: View {
    private struct Piece {
        let x: Double
        let delay: Double
        let duration: Double
        let drift: Double
        let spin: Double
        let wide: Bool
        let color: Color
    }

    private static let colors: [Color] = [
        Color(hex: 0xFBBF24), Color(hex: 0x7FD6DB), Color(hex: 0xF472B6), Color(hex: 0xA78BFA), Color(hex: 0xFFFFFF), Color(hex: 0x2A8F96),
    ]

    /// Feste Zufallsfolge, damit das Bild bei jedem Award gleich fällt.
    private static let pieces: [Piece] = {
        var seed: UInt64 = 20261208
        func next() -> Double {
            seed = seed &* 6364136223846793005 &+ 1442695040888963407
            return Double((seed >> 33) % 10_000) / 10_000
        }
        return (0..<46).map { index in
            Piece(
                x: next(),
                delay: next() * 0.9,
                duration: 2.4 + next() * 1.8,
                drift: (next() - 0.5) * 120,
                spin: 240 + next() * 600,
                wide: index % 3 == 0,
                color: colors[index % colors.count]
            )
        }
    }()

    @State private var start = Date()

    var body: some View {
        TimelineView(.animation) { timeline in
            Canvas { context, size in
                let elapsed = timeline.date.timeIntervalSince(start)
                for piece in Confetti.pieces {
                    let progress = (elapsed - piece.delay) / piece.duration
                    guard progress > 0, progress < 1 else { continue }
                    let x = piece.x * size.width + piece.drift * progress
                    let y = -20 + (size.height + 40) * progress
                    var ctx = context
                    ctx.translateBy(x: x, y: y)
                    ctx.rotate(by: .degrees(piece.spin * progress))
                    ctx.opacity = progress > 0.85 ? (1 - progress) / 0.15 : 1
                    let rect = piece.wide ? CGRect(x: -5, y: -2, width: 10, height: 4) : CGRect(x: -3, y: -6, width: 6, height: 12)
                    ctx.fill(Path(rect), with: .color(piece.color))
                }
            }
        }
        .onAppear { start = Date() }
        .accessibilityHidden(true)
    }
}
