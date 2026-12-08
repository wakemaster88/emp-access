import SwiftUI

/// Ziele innerhalb eines Reiters.
enum Route: Hashable {
    case award(Int)
    case voucher(Int)
    case times
    case recap
    case abos
}

/// Angemeldeter Teil der App: fünf Reiter wie in der Web-App.
struct MainView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.tab) {
            tab(.start, "Start", "house") { HomeView() }
            tab(.awards, "Awards", "medal") { AwardsView() }
            tab(.challenges, "Challenges", "trophy") { ChallengesView() }
            tab(.vouchers, "Gutscheine", "qrcode") { VouchersView() }
            tab(.profile, "Profil", "person") { ProfileView() }
        }
        .fullScreenCover(isPresented: unlockPresented) {
            UnlockView()
                .environment(model)
                .environment(\.palette, palette)
                .preferredColorScheme(.dark)
        }
    }

    private func tab<Content: View>(_ tag: AppTab, _ title: String, _ icon: String, @ViewBuilder content: () -> Content) -> some View {
        NavigationStack(path: path(tag)) {
            content()
                .navigationDestination(for: Route.self) { route in
                    destination(route)
                }
                .toolbarBackground(palette.bg, for: .navigationBar)
        }
        .tabItem {
            Label(title, systemImage: icon)
        }
        .tag(tag)
    }

    @ViewBuilder private func destination(_ route: Route) -> some View {
        switch route {
        case .award(let id):
            AwardDetailView(awardId: id)
        case .voucher(let id):
            VoucherDetailView(voucherId: id)
        case .times:
            TimesView()
        case .recap:
            RecapView()
        case .abos:
            AboShopView()
        }
    }

    private func path(_ tag: AppTab) -> Binding<[Route]> {
        Binding(
            get: { model.paths[tag] ?? [] },
            set: { model.paths[tag] = $0 }
        )
    }

    private var unlockPresented: Binding<Bool> {
        Binding(
            get: { !model.unlockQueue.isEmpty },
            set: { shown in
                if !shown && !model.unlockQueue.isEmpty {
                    Task { await model.unlocksSeen() }
                }
            }
        )
    }
}

/// Gerüst einer Seite: scrollt, lädt beim Herunterziehen neu und zeigt oben,
/// wenn gerade eine andere Person der Familie angezeigt wird.
struct Screen<Content: View>: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette
    var topPadding: CGFloat = 12
    /// Farbe hinter der Statusleiste; ohne Angabe der Seitengrund.
    var statusBar: Color?
    var refresh: (() async -> Void)?
    @ViewBuilder var content: () -> Content

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    content()
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16)
                .padding(.top, topPadding)
                .padding(.bottom, 28)
                .environment(\.scrollProxy, proxy)
            }
            #if DEBUG
            .defaultScrollAnchor(DemoMode.scrollAnchor)
            #endif
        }
        .background(palette.bg.ignoresSafeArea())
        .overlay(alignment: .top) {
            // Deckt die Statusleiste ab, damit beim Scrollen nichts darunter durchläuft.
            Color.clear
                .frame(maxWidth: .infinity)
                .frame(height: 0)
                .background(statusBar ?? palette.bg)
        }
        .refreshable {
            if let refresh {
                await refresh()
            } else {
                await model.refreshHome(force: true)
            }
        }
    }
}

private struct ScrollProxyKey: EnvironmentKey {
    static let defaultValue: ScrollViewProxy? = nil
}

extension EnvironmentValues {
    /// Zum Springen innerhalb einer `Screen` (Sprungmarken der Awards).
    var scrollProxy: ScrollViewProxy? {
        get { self[ScrollProxyKey.self] }
        set { self[ScrollProxyKey.self] = newValue }
    }
}

/// Hinweis oben: Es wird eine andere Person der Familie angezeigt.
struct ViewingBanner: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        if model.isViewingOther, let name = model.home?.viewingName, let own = model.session?.token {
            HStack(spacing: 10) {
                Text("Du siehst **\(name)**")
                    .font(.system(size: 14))
                    .foregroundStyle(palette.text)
                Spacer(minLength: 8)
                Button("Zurück zu mir") {
                    Task { await model.switchPerson(to: own) }
                }
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(palette.link)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 44)
            .background(palette.accentBg)
            .clipShape(RoundedRectangle(cornerRadius: 6))
        }
    }
}

/// Seite, solange die Daten fehlen: Ladezeichen oder Fehler mit „Nochmal“.
struct LoadingState: View {
    @Environment(\.palette) private var palette
    let error: String?
    let retry: () async -> Void

    var body: some View {
        VStack(spacing: 14) {
            if let error {
                Text(error)
                    .font(.system(size: 15))
                    .foregroundStyle(palette.soft)
                    .multilineTextAlignment(.center)
                Button("Nochmal versuchen") {
                    Task { await retry() }
                }
                .buttonStyle(AppButtonStyle(kind: .ghost, wide: false))
            } else {
                ProgressView().tint(palette.accent)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 80)
    }
}

/// Überschrift mit Verweis rechts („alle ansehen“).
struct SectionHeader<Trailing: View>: View {
    @Environment(\.palette) private var palette
    let title: String
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).eyebrowStyle(palette.muted)
            Spacer(minLength: 8)
            trailing()
                .buttonStyle(.plain)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(palette.link)
        }
        .padding(.top, 6)
    }
}

/// Zeitstempel des Servers lesen (`2026-12-08T13:45:00.000Z`).
func parseServerDate(_ value: String?) -> Date? {
    guard let value else { return nil }
    let withFraction = ISO8601DateFormatter()
    withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = withFraction.date(from: value) { return date }
    return ISO8601DateFormatter().date(from: value)
}

/// Uhrzeit in Beckum, „14:30“.
func berlinClock(_ date: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "de_DE")
    formatter.timeZone = TimeZone(identifier: "Europe/Berlin")
    formatter.dateFormat = "HH:mm"
    return formatter.string(from: date)
}
