import SwiftUI

/// Abzeichen eines Awards, gezeichnet wie `award-badge.tsx` der Web-App: Die
/// Form zeigt die Reihe (Sechseck = Starts, Kreis = Besuchstage, Stern =
/// Specials, Kranz = Treue), das Metall die Seltenheit. Silver trägt einen
/// Stern, Gold drei, Legendary Krone und Regenbogen-Siegel. Gesperrt ist alles
/// grau mit Schloss.
struct BadgeView: View {
    let badge: BadgeSpec
    var locked = false
    /// Breite in Punkten; die Höhe folgt (144 zu 154).
    var size: CGFloat = 96
    /// Banderole mit der Seltenheit (Freischalt-Moment).
    var ribbon = false
    /// Gesperrt, aber ohne Schloss (kleine Darstellung).
    var noLock = false

    var body: some View {
        let tone = locked ? BadgeTone.lock : BadgeTone.tier(badge.tier)
        let legendary = badge.tier == "LEGENDARY"
        Canvas { context, canvasSize in
            var ctx = context
            let scale = canvasSize.width / 144
            ctx.scaleBy(x: scale, y: scale)
            ctx.translateBy(x: 12, y: 20)
            BadgePainter(badge: badge, tone: tone, locked: locked, ribbon: ribbon, noLock: noLock).draw(in: &ctx)
        }
        .frame(width: size, height: (size * 154 / 144).rounded())
        .shadow(
            color: locked ? .clear : tone.glow.opacity(legendary ? 0.6 : 0.35),
            radius: locked ? 0 : (legendary ? 5.5 : 3) * size / 144
        )
        .accessibilityElement()
        .accessibilityLabel("\(badge.name), \(badge.tierLabel)\(locked ? ", noch gesperrt" : "")")
    }
}

/// Farben eines Metalls: Kegelverlauf rund um das Abzeichen, Schriftfarbe, Verlauf der Sterne und Schein.
struct BadgeTone {
    let conic: [Color]
    let ink: [Color]
    let lin: [Color]
    let glow: Color
    let face: [Color]

    private static func colors(_ hex: [UInt32]) -> [Color] {
        hex.map { Color(hex: $0) }
    }

    private static let liveFace: [UInt32] = [0x22919A, 0x0A3438]

    static let bronze = BadgeTone(
        conic: colors([0xF1B57E, 0xC9803F, 0x7A3F17, 0xF6C595, 0xB76E35, 0x693510, 0xC47C3E, 0xFFE6CC, 0xF1B57E]),
        ink: colors([0xFFF0E0, 0xEAA56A]),
        lin: colors([0xFFD9B0, 0xD08A4C, 0x8A4A1C]),
        glow: Color(hex: 0xD08A4C),
        face: colors(liveFace)
    )
    static let silver = BadgeTone(
        conic: colors([0xEEF2F5, 0xB4C0C9, 0x6F7D87, 0xF4F7F9, 0xA9B6C0, 0x5F6D77, 0xB9C4CC, 0xFFFFFF, 0xEEF2F5]),
        ink: colors([0xFFFFFF, 0xC3CED6]),
        lin: colors([0xFFFFFF, 0xC9D3DA, 0x7D8B94]),
        glow: Color(hex: 0xC9D3DA),
        face: colors(liveFace)
    )
    static let gold = BadgeTone(
        conic: colors([0xFFE27A, 0xF6B91C, 0xA8660A, 0xFFE894, 0xE9A713, 0x8F5206, 0xF0B01A, 0xFFFBE0, 0xFFE27A]),
        ink: colors([0xFFF8CC, 0xFBBF24]),
        lin: colors([0xFFF4B8, 0xFBBF24, 0xA8640C]),
        glow: Color(hex: 0xFBBF24),
        face: colors(liveFace)
    )
    static let legendary = BadgeTone(
        conic: colors([0xFDE68A, 0xFBBF24, 0xFB7185, 0xF0ABFC, 0xA78BFA, 0x60A5FA, 0x7FD6DB, 0xFFFBE0, 0xFDE68A]),
        ink: colors([0xFFFBE6, 0xFCD34D]),
        lin: colors([0x7FD6DB, 0xFBBF24, 0xF472B6, 0xA78BFA]),
        glow: Color(hex: 0xF472B6),
        face: colors(liveFace)
    )
    static let lock = BadgeTone(
        conic: colors([0x3D4D50, 0x2C393B, 0x1A2325, 0x415356, 0x2A3638, 0x172022, 0x2B383A, 0x4D6064, 0x3D4D50]),
        ink: colors([0x6B8083, 0x52666A]),
        lin: colors([0x3B4B4E, 0x2A3638, 0x1D2729]),
        glow: .black,
        face: colors([0x1C2729, 0x121A1C])
    )

    static func tier(_ tier: String) -> BadgeTone {
        switch tier {
        case "SILVER": return silver
        case "GOLD": return gold
        case "LEGENDARY": return legendary
        default: return bronze
        }
    }
}

/// Maße je Form: Radien der vier Ringe, Oberkante, Bahn der Sterne,
/// Unterkante der Fläche und Maßstab des Aufdrucks.
private struct BadgeGeometry {
    let outer: CGFloat
    let bevel: CGFloat
    let face: CGFloat
    let ring: CGFloat
    let top: CGFloat
    let stars: CGFloat
    let faceBottom: CGFloat
    let scale: CGFloat

    static func of(_ shape: String) -> BadgeGeometry {
        switch shape {
        case "circle":
            return BadgeGeometry(outer: 55, bevel: 48.5, face: 43, ring: 39.5, top: 54, stars: 54, faceBottom: 101, scale: 1)
        case "star":
            return BadgeGeometry(outer: 58, bevel: 45, face: 39.5, ring: 36, top: 56, stars: 49.5, faceBottom: 98, scale: 0.92)
        case "crest":
            return BadgeGeometry(outer: 46, bevel: 40.5, face: 35.5, ring: 32.5, top: 45, stars: 45, faceBottom: 94, scale: 0.84)
        default:
            return BadgeGeometry(outer: 56, bevel: 49.5, face: 43.5, ring: 39.5, top: 55, stars: 49, faceBottom: 97, scale: 1)
        }
    }
}

private func pt(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
    CGPoint(x: x, y: y)
}

private func polar(_ radius: CGFloat, _ radians: CGFloat, cx: CGFloat = 60, cy: CGFloat = 60) -> CGPoint {
    CGPoint(x: cx + radius * cos(radians), y: cy + radius * sin(radians))
}

private func polygon(_ points: [CGPoint]) -> Path {
    var path = Path()
    guard let first = points.first else { return path }
    path.move(to: first)
    for point in points.dropFirst() {
        path.addLine(to: point)
    }
    path.closeSubpath()
    return path
}

/// Stern mit `count` Zacken um die Mitte (außen `outer`, innen `inner`).
private func starPolygon(outer: CGFloat, inner: CGFloat, count: Int, cx: CGFloat = 60, cy: CGFloat = 60) -> Path {
    var points: [CGPoint] = []
    for index in 0..<(count * 2) {
        let radius = index % 2 == 1 ? inner : outer
        let angle = CGFloat.pi / CGFloat(count) * CGFloat(index) - CGFloat.pi / 2
        points.append(polar(radius, angle, cx: cx, cy: cy))
    }
    return polygon(points)
}

private struct BadgePainter {
    let badge: BadgeSpec
    let tone: BadgeTone
    let locked: Bool
    let ribbon: Bool
    let noLock: Bool

    private var geo: BadgeGeometry { BadgeGeometry.of(badge.shape) }
    private var legendary: Bool { badge.tier == "LEGENDARY" }
    private var live: Bool { !locked }

    private var ink: GraphicsContext.Shading {
        .linearGradient(Gradient(colors: tone.ink), startPoint: pt(60, 14), endPoint: pt(60, 106))
    }

    private var metal: GraphicsContext.Shading {
        .linearGradient(Gradient(colors: tone.lin), startPoint: pt(4, 4), endPoint: pt(116, 116))
    }

    private func shapePath(_ radius: CGFloat, outerPart: Bool = false) -> Path {
        if badge.shape == "hex" {
            var points: [CGPoint] = []
            for index in 0..<6 {
                points.append(polar(radius, CGFloat.pi / 180 * CGFloat(60 * index - 90)))
            }
            return polygon(points)
        }
        if badge.shape == "star" && outerPart {
            return starPolygon(outer: 58, inner: 49, count: 8)
        }
        return Path(ellipseIn: CGRect(x: 60 - radius, y: 60 - radius, width: radius * 2, height: radius * 2))
    }

    func draw(in ctx: inout GraphicsContext) {
        let outer = shapePath(geo.outer, outerPart: true)
        let bevel = shapePath(geo.bevel)
        let face = shapePath(geo.face)
        let ring = shapePath(geo.ring)

        if legendary {
            let seal = starPolygon(outer: geo.top + 12, inner: geo.top + 5, count: 22)
            if live {
                let rainbow = Gradient(colors: [Color(hex: 0x7FD6DB), Color(hex: 0xFDE68A), Color(hex: 0xF472B6), Color(hex: 0xA78BFA)])
                ctx.fill(seal, with: .linearGradient(rainbow, startPoint: pt(-8, -8), endPoint: pt(128, 128)))
            } else {
                ctx.opacity = 0.75
                ctx.fill(seal, with: metal)
                ctx.opacity = 1
            }
            ctx.stroke(seal, with: .color(.black.opacity(live ? 0.35 : 0.2)), style: StrokeStyle(lineWidth: 1, lineJoin: .round))
        }
        if badge.shape == "crest" {
            drawLaurel(&ctx)
        }

        // Metallrand: Kegelverlauf, Start oben, hellster Punkt oben links.
        ctx.fill(outer, with: .conicGradient(Gradient(colors: tone.conic), center: pt(60, 60), angle: .degrees(-90)))
        ctx.stroke(outer, with: .color(.black.opacity(locked ? 0.15 : 0.38)), lineWidth: 1.2)
        if badge.shape == "hex" {
            var edges = Path()
            for index in 0..<6 {
                let angle = CGFloat.pi / 180 * CGFloat(60 * index - 90)
                edges.move(to: polar(56, angle))
                edges.addLine(to: polar(49.5, angle))
            }
            ctx.stroke(edges, with: .color(.white.opacity(locked ? 0.12 : 0.45)), lineWidth: 0.9)
        }
        ctx.fill(bevel, with: .conicGradient(Gradient(colors: tone.conic), center: pt(60, 60), angle: .degrees(90)))
        ctx.stroke(bevel, with: .color(.white.opacity(locked ? 0.1 : 0.35)), lineWidth: 0.8)

        // Fläche mit Wasserlinie.
        let faceCenter = pt(60 - geo.face + geo.face * 2 * 0.36, 60 - geo.face + geo.face * 2 * 0.26)
        ctx.fill(face, with: .radialGradient(Gradient(colors: tone.face), center: faceCenter, startRadius: 0, endRadius: geo.face * 2 * 0.95))
        ctx.stroke(face, with: .color(.black.opacity(locked ? 0.25 : 0.55)), lineWidth: 1.6)
        var water = ctx
        water.clip(to: face)
        let waveColor = locked ? Color(hex: 0xA0B3B5, opacity: 0.07) : Color(hex: 0x7FD6DB, opacity: 0.2)
        water.fill(wave(y: geo.faceBottom - 12, x0: -10), with: .color(waveColor))
        water.fill(wave(y: geo.faceBottom - 5, x0: -20), with: .color(waveColor))

        var ringContext = ctx
        ringContext.opacity = locked ? 0.35 : 0.5
        ringContext.stroke(ring, with: ink, lineWidth: 1.1)

        // Aufdruck: Symbol oder Zahl mit Einheit.
        var print = ctx
        print.translateBy(x: 60, y: 60)
        print.scaleBy(x: geo.scale, y: geo.scale)
        print.translateBy(x: -60, y: -60)
        if let icon = badge.face.icon {
            drawIcon(icon, &print)
        } else {
            drawNumber(&print)
        }

        // Glanzstreifen quer über das Abzeichen.
        let sheen = Gradient(stops: [
            .init(color: .white.opacity(0), location: 0),
            .init(color: .white.opacity(0), location: 0.4),
            .init(color: .white.opacity(locked ? 0.05 : 0.3), location: 0.5),
            .init(color: .white.opacity(0), location: 0.6),
            .init(color: .white.opacity(0), location: 1),
        ])
        ctx.fill(outer, with: .linearGradient(sheen, startPoint: pt(-20, -20), endPoint: pt(140, 140)))

        drawTierMarks(&ctx)
        if legendary && live {
            drawSparkles(&ctx)
        }
        if ribbon && live {
            drawRibbon(&ctx)
        }
        if locked && !noLock {
            drawLock(&ctx)
        }
    }

    // MARK: Teile

    private func wave(y: CGFloat, x0: CGFloat) -> Path {
        var path = Path()
        path.move(to: pt(x0, y))
        var x = x0
        for index in 0..<6 {
            let dy: CGFloat = index % 2 == 0 ? -6 : 6
            path.addQuadCurve(to: pt(x + 20, y), control: pt(x + 10, y + dy))
            x += 20
        }
        path.addLine(to: pt(x, 130))
        path.addLine(to: pt(x0, 130))
        path.closeSubpath()
        return path
    }

    private func drawLaurel(_ ctx: inout GraphicsContext) {
        for side in [CGFloat(-1), CGFloat(1)] {
            for index in 0..<6 {
                for k in [CGFloat(-1), CGFloat(1)] {
                    let degrees = 28 + CGFloat(index) * 21 + (k > 0 ? 7 : 0)
                    let a = degrees * CGFloat.pi / 180
                    let r = 53 + k * 2.5
                    let x = 60 + side * sin(a) * r
                    let y = 60 + cos(a) * r
                    let tx = side * cos(a)
                    let ty = -sin(a)
                    let rotation = atan2(-tx, ty) + side * k * 22 * CGFloat.pi / 180
                    let transform = CGAffineTransform(translationX: x, y: y).rotated(by: rotation)
                    let leaf = Path(ellipseIn: CGRect(x: -3.6, y: -8.5, width: 7.2, height: 17)).applying(transform)
                    ctx.fill(leaf, with: metal)
                    ctx.stroke(leaf, with: .color(.black.opacity(0.25)), lineWidth: 0.6)
                }
            }
        }
    }

    private func drawNumber(_ ctx: inout GraphicsContext) {
        let big = badge.face.big ?? ""
        let fontSize: CGFloat = big.count <= 1 ? 54 : big.count == 2 ? 47 : big.count == 3 ? 38 : 31
        let font = AppFont.display(fontSize, heavy: true)
        var shadow = ctx.resolve(Text(big).font(font).tracking(-0.5))
        shadow.shading = .color(Color(hex: locked ? 0x0B1214 : 0x052326, opacity: locked ? 0.5 : 0.75))
        drawText(shadow, baseline: 69.2, in: &ctx)
        var main = ctx.resolve(Text(big).font(font).tracking(-0.5))
        main.shading = ink
        drawText(main, baseline: 67, in: &ctx)
        if let sub = badge.face.sub {
            var label = ctx.resolve(Text(sub).font(.system(size: 8.5, weight: .heavy)).tracking(1.7))
            label.shading = ink
            drawText(label, baseline: 83, in: &ctx)
        }
    }

    /// Text mittig bei x = 60 auf die Grundlinie `baseline` setzen (wie `text-anchor: middle` im SVG).
    private func drawText(_ text: GraphicsContext.ResolvedText, baseline: CGFloat, centerX: CGFloat = 60, in ctx: inout GraphicsContext) {
        let box = CGSize(width: 400, height: 200)
        let size = text.measure(in: box)
        let first = text.firstBaseline(in: box)
        ctx.draw(text, in: CGRect(x: centerX - size.width / 2, y: baseline - first, width: size.width, height: size.height))
    }

    private func drawIcon(_ name: String, _ ctx: inout GraphicsContext) {
        let stroke = StrokeStyle(lineWidth: 4.4, lineCap: .round, lineJoin: .round)
        let dark = Color(hex: 0x0E474C)
        switch name {
        case "sun":
            // Sonnenaufgang über spiegelglattem Wasser
            var disc = Path()
            disc.move(to: pt(43, 67))
            disc.addArc(center: pt(60, 67), radius: 17, startAngle: .degrees(180), endAngle: .degrees(360), clockwise: false)
            disc.closeSubpath()
            ctx.fill(disc, with: ink)
            var lines = Path()
            for degrees in [CGFloat(-150), -120, -90, -60, -30] {
                let a = degrees * CGFloat.pi / 180
                lines.move(to: polar(23, a, cx: 60, cy: 67))
                lines.addLine(to: polar(29, a, cx: 60, cy: 67))
            }
            lines.move(to: pt(35, 76))
            lines.addLine(to: pt(85, 76))
            lines.move(to: pt(43, 85))
            lines.addLine(to: pt(77, 85))
            ctx.stroke(lines, with: ink, style: stroke)
        case "flame":
            var flame = Path()
            flame.move(to: pt(60, 31))
            flame.addCurve(to: pt(78, 68), control1: pt(72, 44), control2: pt(80, 54))
            flame.addCurve(to: pt(60, 88), control1: pt(77, 80), control2: pt(69, 88))
            flame.addCurve(to: pt(43, 69), control1: pt(51, 88), control2: pt(43, 81))
            flame.addCurve(to: pt(52, 48), control1: pt(43, 60), control2: pt(48, 55))
            flame.addCurve(to: pt(60, 59), control1: pt(54, 55), control2: pt(57, 58))
            flame.addCurve(to: pt(60, 31), control1: pt(62, 51), control2: pt(62, 41))
            flame.closeSubpath()
            ctx.fill(flame, with: ink)
            var core = Path()
            core.move(to: pt(60, 65))
            core.addCurve(to: pt(65, 80), control1: pt(66, 70), control2: pt(67, 76))
            core.addCurve(to: pt(60, 84), control1: pt(64, 83), control2: pt(62, 84))
            core.addCurve(to: pt(54, 78), control1: pt(57, 84), control2: pt(54, 82))
            core.addCurve(to: pt(60, 65), control1: pt(54, 73), control2: pt(58, 71))
            core.closeSubpath()
            ctx.fill(core, with: .color(dark))
        case "snow":
            var flake = Path()
            for k in 0..<6 {
                let a = CGFloat(k) * CGFloat.pi / 3 - CGFloat.pi / 2
                flake.move(to: pt(60, 60))
                flake.addLine(to: polar(27, a))
                flake.move(to: polar(17, a))
                flake.addLine(to: polar(25, a + 0.33))
                flake.move(to: polar(17, a))
                flake.addLine(to: polar(25, a - 0.33))
            }
            ctx.stroke(flake, with: ink, style: StrokeStyle(lineWidth: 3.8, lineCap: .round, lineJoin: .round))
        default:
            // Flagge, auf Wunsch mit Ziffer
            let pole = Path(roundedRect: CGRect(x: 39.5, y: 31, width: 4.6, height: 59), cornerRadius: 2.3)
            ctx.fill(pole, with: ink)
            var flag = Path()
            flag.move(to: pt(46, 34))
            flag.addCurve(to: pt(82, 32), control1: pt(56, 28), control2: pt(65, 40))
            flag.addLine(to: pt(82, 60))
            flag.addCurve(to: pt(46, 62), control1: pt(65, 68), control2: pt(56, 56))
            flag.closeSubpath()
            ctx.fill(flag, with: ink)
            if let mark = badge.face.mark {
                var text = ctx.resolve(Text(mark).font(AppFont.display(25, heavy: true)))
                text.shading = .color(dark)
                drawText(text, baseline: 56, centerX: 63, in: &ctx)
            }
        }
    }

    private func smallStar(_ cx: CGFloat, _ cy: CGFloat, _ r: CGFloat) -> Path {
        starPolygon(outer: r, inner: r * 0.46, count: 5, cx: cx, cy: cy)
    }

    private var starStroke: Color {
        if locked { return Color(hex: 0x111A1C) }
        switch badge.tier {
        case "LEGENDARY": return Color(hex: 0x7A3D06)
        case "GOLD": return Color(hex: 0x7A4A05)
        default: return Color(hex: 0x3D4A52)
        }
    }

    private func drawStar(_ path: Path, _ ctx: inout GraphicsContext) {
        ctx.fill(path, with: locked ? metal : ink)
        ctx.stroke(path, with: .color(starStroke), style: StrokeStyle(lineWidth: 1.3, lineJoin: .round))
    }

    /// Schmuck oben auf dem Rand: Sterne und Krone.
    private func drawTierMarks(_ ctx: inout GraphicsContext) {
        let sx = geo.stars * sin(25 * CGFloat.pi / 180)
        let sy = 60 - geo.stars * cos(25 * CGFloat.pi / 180)
        let top = 60 - geo.top
        switch badge.tier {
        case "SILVER":
            drawStar(smallStar(60, top + 2, 8.5), &ctx)
        case "GOLD":
            drawStar(smallStar(60 - sx, sy, 6.5), &ctx)
            drawStar(smallStar(60 + sx, sy, 6.5), &ctx)
            drawStar(smallStar(60, top + 2, 9), &ctx)
        case "LEGENDARY":
            drawStar(smallStar(60 - sx - 3, sy + 3, 5.5), &ctx)
            drawStar(smallStar(60 + sx + 3, sy + 3, 5.5), &ctx)
            let by = top + 10
            let crownColors = locked ? tone.lin : [Color(hex: 0xFFF8CC), Color(hex: 0xFBBF24), Color(hex: 0xD18A0A)]
            let crownFill = GraphicsContext.Shading.linearGradient(Gradient(colors: crownColors), startPoint: pt(60, by - 21), endPoint: pt(60, by))
            let crown = polygon([
                pt(45, by), pt(41.5, by - 16), pt(51.5, by - 9), pt(60, by - 21), pt(68.5, by - 9), pt(78.5, by - 16), pt(75, by),
            ])
            ctx.fill(crown, with: crownFill)
            ctx.stroke(crown, with: .color(starStroke), style: StrokeStyle(lineWidth: 1.3, lineJoin: .round))
            for (x, y, r) in [(CGFloat(41.5), by - 16, CGFloat(2.3)), (60, by - 21, 2.6), (78.5, by - 16, 2.3)] {
                let dot = Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
                ctx.fill(dot, with: crownFill)
                ctx.stroke(dot, with: .color(starStroke), lineWidth: 1)
            }
            if live {
                for (x, y, r, hex) in [(CGFloat(60), by - 5, CGFloat(2.6), UInt32(0xF472B6)), (50.5, by - 3.5, 1.9, 0x7FD6DB), (69.5, by - 3.5, 1.9, 0xA78BFA)] {
                    ctx.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(Color(hex: hex)))
                }
            }
        default:
            break
        }
    }

    private func drawSparkles(_ ctx: inout GraphicsContext) {
        for (x, y, r) in [(CGFloat(8), CGFloat(22), CGFloat(4.5)), (112, 30, 3.5), (114, 92, 4.5), (5, 88, 3.2)] {
            var spark = Path()
            spark.move(to: pt(x, y - r * 2))
            spark.addQuadCurve(to: pt(x + r * 2, y), control: pt(x, y))
            spark.addQuadCurve(to: pt(x, y + r * 2), control: pt(x, y))
            spark.addQuadCurve(to: pt(x - r * 2, y), control: pt(x, y))
            spark.addQuadCurve(to: pt(x, y - r * 2), control: pt(x, y))
            spark.closeSubpath()
            ctx.fill(spark, with: .color(Color(hex: 0xFFFBE6)))
        }
    }

    private func drawRibbon(_ ctx: inout GraphicsContext) {
        let band = legendary ? [Color(hex: 0xFBBF24), Color(hex: 0xFEF3C7), Color(hex: 0xFBBF24)] : [tone.lin[1], tone.lin[0], tone.lin[1]]
        let tail = legendary ? [Color(hex: 0xD99A0C), Color(hex: 0x9A6A05)] : [tone.lin[1], tone.lin[2]]
        let tailFill = GraphicsContext.Shading.linearGradient(Gradient(colors: tail), startPoint: pt(60, 106), endPoint: pt(60, 124))
        ctx.fill(polygon([pt(9, 106), pt(26, 106), pt(26, 124), pt(9, 124), pt(14.5, 115)]), with: tailFill)
        ctx.fill(polygon([pt(111, 106), pt(94, 106), pt(94, 124), pt(111, 124), pt(105.5, 115)]), with: tailFill)
        ctx.fill(polygon([pt(20, 108), pt(26, 103), pt(26, 108)]), with: .color(.black.opacity(0.55)))
        ctx.fill(polygon([pt(100, 108), pt(94, 103), pt(94, 108)]), with: .color(.black.opacity(0.55)))
        let bandPath = Path(CGRect(x: 20, y: 103, width: 80, height: 18))
        ctx.fill(bandPath, with: .linearGradient(Gradient(colors: band), startPoint: pt(20, 112), endPoint: pt(100, 112)))
        ctx.stroke(bandPath, with: .color(.black.opacity(0.28)), lineWidth: 0.8)
        var label = ctx.resolve(Text(badge.tierLabel.uppercased()).font(.system(size: 8, weight: .heavy)).tracking(1.9))
        label.shading = .color(Color(hex: 0x1F1503))
        drawText(label, baseline: 115.3, in: &ctx)
    }

    private func drawLock(_ ctx: inout GraphicsContext) {
        let grey = Color(hex: 0xA0B3B5)
        let circle = Path(ellipseIn: CGRect(x: 99 - 13, y: 101 - 13, width: 26, height: 26))
        ctx.fill(circle, with: .color(Color(hex: 0x0B1214)))
        ctx.stroke(circle, with: .color(Color(hex: 0x36555A)), lineWidth: 2)
        ctx.fill(Path(roundedRect: CGRect(x: 93, y: 99, width: 12, height: 9), cornerRadius: 2), with: .color(grey))
        var shackle = Path()
        shackle.move(to: pt(95.5, 99))
        shackle.addLine(to: pt(95.5, 96))
        shackle.addArc(center: pt(99, 96), radius: 3.5, startAngle: .degrees(180), endAngle: .degrees(360), clockwise: false)
        shackle.addLine(to: pt(102.5, 99))
        ctx.stroke(shackle, with: .color(grey), lineWidth: 2)
    }
}
