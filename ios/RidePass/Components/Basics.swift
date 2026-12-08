import SwiftUI

/// Karte: deckende Fläche mit feiner Linie, wie `.rd-card`.
struct Card<Content: View>: View {
    @Environment(\.palette) private var palette
    var highlighted = false
    var spacing: CGFloat = 8
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: spacing) {
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 16)
        .padding(.vertical, 14)
        .background(palette.card)
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .overlay(
            RoundedRectangle(cornerRadius: 6)
                .stroke(highlighted ? palette.accent : palette.line, lineWidth: 1)
        )
    }
}

/// Zeile mit zwei Teilen: links der Haupttext, rechts eine Angabe. Bei sehr großer Schrift
/// (Bedienungshilfen-Größen) stehen beide untereinander, sonst bricht ein langes Wort mitten
/// im Wort um.
struct SplitRow<Leading: View, Trailing: View>: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    private let alignment: VerticalAlignment
    private let gap: CGFloat
    private let trailingFirst: Bool
    private let leading: Leading
    private let trailing: Trailing

    /// `gap` ist der Mindestabstand nebeneinander; `trailingFirst` stellt die Angabe im Stapel
    /// über den Haupttext (für Marken wie „noch 6 Tage“).
    init(
        alignment: VerticalAlignment = .firstTextBaseline,
        gap: CGFloat = 8,
        trailingFirst: Bool = false,
        @ViewBuilder leading: () -> Leading,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.alignment = alignment
        self.gap = gap
        self.trailingFirst = trailingFirst
        self.leading = leading()
        self.trailing = trailing()
    }

    var body: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 4) {
                if trailingFirst {
                    trailing
                }
                leading
                if !trailingFirst {
                    trailing
                }
            }
        } else {
            HStack(alignment: alignment, spacing: 0) {
                leading
                Spacer(minLength: gap)
                trailing
            }
        }
    }
}

extension String {
    /// Hält Uhrzeiten zusammen: kein Umbruch nach dem Bis-Strich und vor „Uhr“
    /// („12–16 Uhr“ bleibt in einer Zeile).
    var keepingTimesTogether: String {
        replacingOccurrences(of: "–", with: "–\u{2060}")
            .replacingOccurrences(of: " Uhr", with: "\u{00A0}Uhr")
    }
}

/// Überschrift eines Abschnitts zwischen den Karten.
struct SectionLabel: View {
    @Environment(\.palette) private var palette
    let text: String

    init(_ text: String) {
        self.text = text
    }

    var body: some View {
        Text(text)
            .eyebrowStyle(palette.muted)
            .padding(.top, 6)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Marke mit Zustand („aktiv“, „noch 6 Tage“, „gewonnen“).
struct PillView: View {
    @Environment(\.palette) private var palette
    let text: String
    /// "open", "off", "win", "soon" oder "offer".
    var tone: String = "open"

    var body: some View {
        Text(text)
            .appFont(12, .semibold)
            .lineLimit(1)
            .padding(.horizontal, 10)
            .padding(.vertical, 3)
            .foregroundStyle(foreground)
            .background(background)
            .clipShape(Capsule())
    }

    private var foreground: Color {
        switch tone {
        case "win", "soon": return palette.onAccent
        case "offer": return palette.onBrand
        case "off": return palette.muted
        default: return palette.accentSoft
        }
    }

    private var background: Color {
        switch tone {
        case "win", "soon": return palette.accent
        case "offer": return palette.brand
        case "off": return palette.line
        default: return palette.accentBg
        }
    }
}

/// Schräger Fortschrittsbalken, wie `.rd-bar`.
struct ProgressBar: View {
    @Environment(\.palette) private var palette
    /// 0 bis 100.
    let percent: Double
    var height: CGFloat = 10
    var color: Color?

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                palette.line
                (color ?? palette.accent)
                    .frame(width: geo.size.width * CGFloat(min(100, max(0, percent)) / 100))
            }
        }
        .frame(height: height)
        .clipShape(Skew(angle: 20, radius: 2))
        .accessibilityHidden(true)
    }
}

/// Parallelogramm: die schrägen Kanten der Tasten und Balken.
struct Skew: Shape {
    /// Neigung in Grad.
    var angle: Double = 10
    var radius: CGFloat = 4

    func path(in rect: CGRect) -> Path {
        let offset = rect.height * CGFloat(tan(angle * .pi / 180))
        var path = Path()
        path.move(to: CGPoint(x: rect.minX + offset, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX - offset, y: rect.maxY))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

/// Tasten der App: schräg, Tippfläche mindestens 44 Punkt hoch. `kind` wie die Klassen der Web-App.
struct AppButtonStyle: ButtonStyle {
    enum Kind {
        case primary, ghost, accent, danger
    }

    var kind: Kind = .primary
    var wide = true
    var small = false

    func makeBody(configuration: Configuration) -> some View {
        AppButtonBody(configuration: configuration, kind: kind, wide: wide, small: small)
    }
}

/// Eigene Ansicht, damit Farben und „deaktiviert“ aus der Umgebung gelesen werden.
private struct AppButtonBody: View {
    @Environment(\.palette) private var palette
    @Environment(\.isEnabled) private var isEnabled
    let configuration: ButtonStyleConfiguration
    let kind: AppButtonStyle.Kind
    let wide: Bool
    let small: Bool

    var body: some View {
        configuration.label
            .appFont(kind == .accent ? 16 : 15, .bold)
            .multilineTextAlignment(.center)
            .foregroundStyle(foreground)
            .padding(.horizontal, small ? 14 : 18)
            .frame(maxWidth: wide ? .infinity : nil)
            .frame(minHeight: small ? 34 : (kind == .accent ? 52 : 46))
            .background(Skew(angle: 10).fill(background))
            .overlay(Skew(angle: 10).stroke(border, lineWidth: 1))
            .opacity(isEnabled ? (configuration.isPressed ? 0.75 : 1) : 0.5)
            // Kleine Tasten bleiben optisch klein, die Tippfläche ist trotzdem 44 Punkt hoch.
            .frame(minHeight: 44)
            .contentShape(Rectangle())
    }

    private var foreground: Color {
        switch kind {
        case .primary: return palette.onBrand
        case .ghost: return palette.text
        case .accent: return palette.onAccent
        case .danger: return palette.danger
        }
    }

    private var background: Color {
        switch kind {
        case .primary: return palette.brand
        case .ghost: return palette.card
        case .accent: return palette.accent
        case .danger: return .clear
        }
    }

    private var border: Color {
        switch kind {
        case .primary, .accent: return .clear
        case .ghost: return palette.lineStrong
        case .danger: return palette.danger
        }
    }
}

extension ButtonStyle where Self == AppButtonStyle {
    static var app: AppButtonStyle { AppButtonStyle() }
    static var appGhost: AppButtonStyle { AppButtonStyle(kind: .ghost) }
    static var appAccent: AppButtonStyle { AppButtonStyle(kind: .accent) }
    static var appDanger: AppButtonStyle { AppButtonStyle(kind: .danger) }
    static var appSmall: AppButtonStyle { AppButtonStyle(kind: .ghost, wide: false, small: true) }
}

/// Eingabefeld im Stil der App.
struct AppFieldStyle: ViewModifier {
    @Environment(\.palette) private var palette

    func body(content: Content) -> some View {
        content
            .appFont(16)
            .foregroundStyle(palette.text)
            .tint(palette.accent)
            .padding(.horizontal, 14)
            .frame(minHeight: 48)
            .background(palette.bg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(palette.lineStrong, lineWidth: 1))
    }
}

extension View {
    func appField() -> some View {
        modifier(AppFieldStyle())
    }
}

/// Hinweis- oder Fehlermeldung in einer Zeile.
struct MessageView: View {
    @Environment(\.palette) private var palette
    let text: String
    var isError = false

    var body: some View {
        Text(text)
            .appFont(14)
            .foregroundStyle(isError ? palette.danger : palette.accentSoft)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .background(isError ? palette.danger.opacity(0.12) : palette.accentBg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
    }
}

/// Zeile einer Liste mit Pfeil rechts.
struct ChevronRow<Content: View>: View {
    @Environment(\.palette) private var palette
    @ViewBuilder var content: () -> Content

    var body: some View {
        HStack(spacing: 12) {
            content()
            Spacer(minLength: 8)
            Image(systemName: "chevron.right")
                .appFont(13, .bold)
                .foregroundStyle(palette.muted)
        }
        .frame(minHeight: 44)
        .contentShape(Rectangle())
    }
}

/// Kopf der Seiten: Petrol mit schräger Unterkante und Wellen, wie `.rd-hero`.
struct HeroBackground: View {
    @Environment(\.palette) private var palette

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            ZStack {
                LinearGradient(colors: [palette.brand, palette.brandDark], startPoint: .top, endPoint: .bottom)
                Path { path in
                    for base in [CGFloat(0.52), CGFloat(0.70), CGFloat(0.88)] {
                        let y = h * base
                        let amp = h * 0.16
                        path.move(to: CGPoint(x: -10, y: y))
                        path.addCurve(
                            to: CGPoint(x: w / 2, y: y),
                            control1: CGPoint(x: w * 0.16, y: y - amp),
                            control2: CGPoint(x: w * 0.31, y: y + amp)
                        )
                        path.addCurve(
                            to: CGPoint(x: w + 10, y: y),
                            control1: CGPoint(x: w * 0.69, y: y - amp),
                            control2: CGPoint(x: w * 0.85, y: y + amp)
                        )
                    }
                }
                .stroke(Color.white.opacity(0.14), style: StrokeStyle(lineWidth: 3, lineCap: .round))
            }
            .clipShape(HeroShape())
        }
    }
}

struct HeroShape: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY + rect.height * 0.78))
        path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

/// Chips, die umbrechen statt seitlich zu scrollen.
struct FlowLayout: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0
        var maxX: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > 0 && x + size.width > width {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
            maxX = max(maxX, x - spacing)
        }
        return CGSize(width: proposal.width ?? maxX, height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > bounds.minX && x + size.width > bounds.maxX {
                x = bounds.minX
                y += rowHeight + spacing
                rowHeight = 0
            }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

struct Chip: View {
    @Environment(\.palette) private var palette
    let text: String

    var body: some View {
        Text(text)
            .appFont(13, .medium)
            .foregroundStyle(palette.text)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(palette.line)
            .clipShape(Capsule())
    }
}
