import SwiftUI
import UIKit
import CoreText

/// Farben der Kunden-App, wie in `rider.css` der Web-App: Petrol der Marke,
/// Gelb als Akzent, dunkler Grund. Der Beach Pass hat ein eigenes Blau.
struct Palette {
    let bg: Color
    let card: Color
    let line: Color
    let lineStrong: Color
    let text: Color
    let soft: Color
    let muted: Color
    let brand: Color
    let brandDark: Color
    let onBrand: Color
    let link: Color
    let accentSoft: Color
    let accentBg: Color
    let accent: Color
    let onAccent: Color
    let offer: Color
    let danger: Color

    static let ride = Palette(
        bg: Color(hex: 0x0B1214),
        card: Color(hex: 0x121A1C),
        line: Color(hex: 0x24373A),
        lineStrong: Color(hex: 0x36555A),
        text: Color(hex: 0xF3F7F7),
        soft: Color(hex: 0xC5D2D3),
        muted: Color(hex: 0xA0B3B5),
        brand: Color(hex: 0x1A6D73),
        brandDark: Color(hex: 0x155A60),
        onBrand: .white,
        link: Color(hex: 0x7FD6DB),
        accentSoft: Color(hex: 0xA9E6EA),
        accentBg: Color(hex: 0x12383B),
        accent: Color(hex: 0xFBBF24),
        onAccent: Color(hex: 0x1F1503),
        offer: Color(hex: 0x2A8F96),
        danger: Color(hex: 0xFF8A7A)
    )

    static let beach = Palette(
        bg: Color(hex: 0x0B1214),
        card: Color(hex: 0x121A1C),
        line: Color(hex: 0x24373A),
        lineStrong: Color(hex: 0x36555A),
        text: Color(hex: 0xF3F7F7),
        soft: Color(hex: 0xC5D2D3),
        muted: Color(hex: 0xA0B3B5),
        brand: Color(hex: 0x0E7490),
        brandDark: Color(hex: 0x0B5D73),
        onBrand: .white,
        link: Color(hex: 0x7DD3EA),
        accentSoft: Color(hex: 0xA5E3F2),
        accentBg: Color(hex: 0x0F3440),
        accent: Color(hex: 0xFBBF24),
        onAccent: Color(hex: 0x1F1503),
        offer: Color(hex: 0x1690AD),
        danger: Color(hex: 0xFF8A7A)
    )
}

extension Color {
    init(hex: UInt32, opacity: Double = 1) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: opacity
        )
    }
}

private struct PaletteKey: EnvironmentKey {
    static let defaultValue = Palette.ride
}

extension EnvironmentValues {
    var palette: Palette {
        get { self[PaletteKey.self] }
        set { self[PaletteKey.self] = newValue }
    }
}

/// Schriften: Überschriften und Zahlen in Barlow Condensed (kursiv, Versalien),
/// wie in der Web-App. Die Schrift liegt der App bei (`Resources/Fonts`, OFL).
enum AppFont {
    private static let displayName = "BarlowCondensed-ExtraBoldItalic"
    private static let displayBoldName = "BarlowCondensed-BoldItalic"
    private static var registered = false

    /// Einmal beim Start: die mitgelieferten Schriften anmelden.
    static func register() {
        guard !registered else { return }
        registered = true
        for name in [displayName, displayBoldName] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "ttf") else { continue }
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
    }

    /// Kursive Versalschrift für Überschriften und große Zahlen.
    static func display(_ size: CGFloat, heavy: Bool = false) -> Font {
        let name = heavy ? displayName : displayBoldName
        if UIFont(name: name, size: size) != nil {
            return Font.custom(name, size: size)
        }
        return Font.system(size: size, weight: heavy ? .heavy : .bold).width(.condensed).italic()
    }
}

extension View {
    /// Überschrift in der Versalschrift der App.
    func displayStyle(_ size: CGFloat, heavy: Bool = false) -> some View {
        self.font(AppFont.display(size, heavy: heavy))
            .textCase(.uppercase)
    }

    /// Kleine Zeile über einem Abschnitt (Versalien, gesperrt).
    func eyebrowStyle(_ color: Color) -> some View {
        self.font(.system(size: 11, weight: .semibold))
            .tracking(1.1)
            .textCase(.uppercase)
            .foregroundStyle(color)
    }
}
