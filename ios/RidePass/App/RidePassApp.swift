import SwiftUI

/// Kunden-App (Ride Pass und Beach Pass) als native iOS-App. Dieselben Daten
/// und Regeln wie die Web-App unter `/app`: Der Server liefert sie über
/// `/api/rider/<token>/native/…`, die App stellt sie dar.
@main
struct RidePassApp: App {
    @State private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    init() {
        AppFont.register()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .environment(\.palette, model.palette)
                .preferredColorScheme(.dark)
                .tint(model.palette.accent)
                .dynamicTypeSize(...AppFont.largestTextSize)
                .task { await model.start() }
                .onOpenURL { url in
                    open(url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    if let url = activity.webpageURL { open(url) }
                }
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active {
                        Task { await model.refreshHome() }
                    }
                }
        }
    }

    /// Link aus der Anmelde-Mail oder persönlicher Link, den iOS an die App gibt.
    private func open(_ url: URL) {
        guard let link = AppLink.parse(url) else { return }
        Task {
            do {
                try await model.open(link)
            } catch {
                await model.report(error)
            }
        }
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        ZStack {
            palette.bg.ignoresSafeArea()
            content
        }
        .overlay(alignment: .bottom) {
            NoticeBanner()
        }
        .animation(.easeInOut(duration: 0.2), value: model.phase)
    }

    @ViewBuilder private var content: some View {
        switch model.phase {
        case .loading:
            SplashView()
        case .signedOut:
            WelcomeView()
        case .choose:
            ChoiceView()
        case .access:
            AccessView()
        case .signedIn:
            MainView()
        }
    }
}

/// Startbild, solange die gespeicherte Anmeldung geprüft wird.
struct SplashView: View {
    @Environment(\.palette) private var palette

    var body: some View {
        VStack(spacing: 4) {
            Text("Ride")
                .displayStyle(64, heavy: true)
                .foregroundStyle(palette.accent)
            Text("Pass")
                .displayStyle(64, heavy: true)
                .foregroundStyle(palette.text)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Kurze Meldung unten am Rand; verschwindet von selbst.
struct NoticeBanner: View {
    @Environment(AppModel.self) private var model
    @Environment(\.palette) private var palette

    var body: some View {
        Group {
            if let notice = model.notice {
                Text(notice)
                    .appFont(14, .medium)
                    .foregroundStyle(palette.text)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                    .frame(maxWidth: .infinity)
                    .background(palette.accentBg)
                    .clipShape(RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(palette.lineStrong, lineWidth: 1))
                    .padding(.horizontal, 16)
                    .padding(.bottom, 84)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .onTapGesture { model.notice = nil }
                    .task(id: notice) {
                        try? await Task.sleep(nanoseconds: 4_500_000_000)
                        if model.notice == notice { model.notice = nil }
                    }
                    .accessibilityAddTraits(.isStaticText)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: model.notice)
    }
}
