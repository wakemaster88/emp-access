import Foundation
import Observation

enum AppTab: Hashable {
    case start, awards, challenges, vouchers, profile
}

/// Zustand der App: wer angemeldet ist, wen man gerade ansieht (Familie) und
/// die Daten der Startseite, die sich Start, Awards und Gutscheine teilen.
@MainActor
@Observable
final class AppModel {
    enum Phase: Equatable {
        case loading
        /// Niemand angemeldet: Startseite mit Mail-Link, Passkey, Link einfügen.
        case signedOut
        /// Nach dem Mail-Link: Wer bist du? Welche Abos gehören dir?
        case choose
        /// Link einer Person ohne Sitzung: einrichten, anmelden oder „gehört schon zu einem Konto“.
        case access
        case signedIn
    }

    let api = APIClient.shared

    var phase: Phase = .loading
    /// Angemeldete Person auf diesem Gerät.
    private(set) var session: StoredSession?
    /// Angezeigte Person (in der Familie auch ein Kind oder der Partner).
    private(set) var viewToken: String?
    var access: Access?
    var choice: MailLinkResult?
    private(set) var choiceKey: String?

    var home: Home?
    var homeError: String?
    var isLoadingHome = false
    var tab: AppTab = .start
    /// Geöffnete Seiten je Reiter (für „Gutschein zeigen“ aus einem anderen Reiter).
    var paths: [AppTab: [Route]] = [:]
    /// Freischalt-Momente, die noch gezeigt werden.
    var unlockQueue: [Unlock] = []
    /// Kurze Meldung unten am Rand.
    var notice: String?

    private var homeLoadedAt: Date?
    private var started = false

    var currentToken: String? { viewToken ?? session?.token }
    var isViewingOther: Bool { viewToken != nil && viewToken != session?.token }
    var palette: Palette { home?.isBeach == true ? .beach : .ride }

    func path(_ suffix: String) -> String {
        "/api/rider/\(pathToken(currentToken ?? ""))/\(suffix)"
    }

    // MARK: Start

    func start() async {
        guard !started else { return }
        started = true
        #if DEBUG
        if DemoMode.isOn {
            await startDemo()
            return
        }
        #endif
        guard let stored = SessionStore.load() else {
            phase = .signedOut
            return
        }
        session = stored
        viewToken = stored.token
        api.cookie = stored.cookie
        if stored.cookie != nil {
            home = HomeCache.load(token: stored.token, api: api)
            phase = .signedIn
            await refreshHome(force: true)
        } else {
            await openToken(stored.token)
        }
    }

    #if DEBUG
    /// Vorschau mit den Vertragsdateien statt des Servers, siehe `DemoMode`.
    /// Im Schlüsselbund und im Vorrat der Startseite landet dabei nichts.
    private func startDemo() async {
        switch DemoMode.screen {
        case "welcome":
            phase = .signedOut
        case "access-setup", "access-login":
            await openToken("vorschau")
        case "choose-persons", "choose-abos":
            try? await open(.mail(key: "vorschau"))
            if phase == .loading { phase = .signedOut }
        default:
            guard let data = DemoMode.file(DemoMode.home), let fresh = try? api.decode(Home.self, from: data) else {
                notice = "Die Vertragsdatei der Vorschau fehlt."
                phase = .signedOut
                return
            }
            session = StoredSession(token: fresh.token, cookie: "vorschau")
            viewToken = fresh.token
            api.cookie = "vorschau"
            home = fresh
            homeLoadedAt = Date()
            phase = .signedIn
            switch DemoMode.screen {
            case "awards": tab = .awards
            case "award":
                if let id = DemoMode.id ?? fresh.awards.first(where: { $0.unlocked })?.id { show(.award(id), in: .awards) }
            case "challenges": tab = .challenges
            case "vouchers": tab = .vouchers
            case "voucher":
                if let id = DemoMode.id ?? fresh.vouchers.first?.id { show(.voucher(id), in: .vouchers) }
            case "profile", "profile-delete": tab = .profile
            case "times": show(.times, in: .start)
            case "recap": show(.recap, in: .start)
            case "unlock": unlockQueue = fresh.unlocks
            default: break
            }
        }
    }
    #endif

    // MARK: Daten

    func refreshHome(force: Bool = false) async {
        #if DEBUG
        // Die Vorschau zeigt feste Daten; neu laden würde nur die Freischalt-Momente wiederholen.
        if DemoMode.isOn { return }
        #endif
        guard phase == .signedIn, let token = currentToken, !isLoadingHome else { return }
        if !force, let at = homeLoadedAt, Date().timeIntervalSince(at) < 20 { return }
        isLoadingHome = true
        var failure: APIError?
        do {
            let data = try await api.data("/api/rider/\(pathToken(token))/native/home")
            let fresh = try api.decode(Home.self, from: data)
            guard token == currentToken else {
                isLoadingHome = false
                return
            }
            home = fresh
            homeError = nil
            homeLoadedAt = Date()
            if token == session?.token { HomeCache.save(data, token: token) }
            sessionRenewed()
            if !fresh.unlocks.isEmpty && unlockQueue.isEmpty { unlockQueue = fresh.unlocks }
        } catch let error as APIError {
            failure = error
        } catch {
            failure = .offline
        }
        isLoadingHome = false
        if let failure { await handleLoadFailure(failure, token: token) }
    }

    /// 401 oder 404 beim Laden: zurück zur eigenen Ansicht bzw. zur Anmeldung.
    private func handleLoadFailure(_ error: APIError, token: String) async {
        guard error.status == 401 || error.status == 404 else {
            homeError = error.message
            return
        }
        if let own = session?.token, token != own {
            viewToken = own
            home = nil
            homeLoadedAt = nil
            await refreshHome(force: true)
            return
        }
        if error.status == 404 {
            forget()
            return
        }
        await sessionExpired()
    }

    /// Der Server hat ein neues Sitzungs-Cookie geschickt (z. B. nach dem
    /// Passwortwechsel): im Schlüsselbund ablegen, sonst wäre man beim nächsten Start abgemeldet.
    func sessionRenewed() {
        guard var stored = session, let cookie = api.cookie, cookie != stored.cookie else { return }
        stored.cookie = cookie
        session = stored
        SessionStore.save(stored)
    }

    /// Die Sitzung gilt nicht mehr (abgelaufen, überall abgemeldet, Passwort geändert).
    func sessionExpired() async {
        guard let token = session?.token else {
            forget()
            return
        }
        clearSessionCookie()
        notice = "Bitte melde dich neu an."
        await openToken(token)
    }

    /// Nach einer Änderung: Fehler zeigen; bei abgelaufener Sitzung zur Anmeldung.
    func report(_ error: Error) async {
        if error is UserCancelled { return }
        guard let failure = error as? APIError else {
            notice = APIError.offline.message
            return
        }
        if failure.needsLogin && phase == .signedIn && !isViewingOther {
            await sessionExpired()
        } else {
            notice = failure.message
        }
    }

    // MARK: Wege

    /// Reiter öffnen, auf Wunsch direkt mit einer Seite darin.
    func show(_ route: Route?, in tab: AppTab) {
        paths[tab] = route.map { [$0] } ?? []
        self.tab = tab
    }

    // MARK: Familie

    func switchPerson(to token: String) async {
        guard token != currentToken else { return }
        viewToken = token
        home = nil
        homeLoadedAt = nil
        unlockQueue = []
        paths = [:]
        await refreshHome(force: true)
    }

    // MARK: Anmelden

    func requestMailLink(email: String) async throws {
        try await api.run("POST", "/api/rider/mail-link", body: ["email": email])
    }

    /// Eingefügter oder aus der Mail geöffneter Link.
    func open(_ link: AppLink) async throws {
        switch link {
        case .mail(let key):
            let result: MailLinkResult = try await api.send("POST", "/api/rider/native/mail", body: ["key": key])
            if result.state == "choose" {
                choice = result
                choiceKey = key
                phase = .choose
                return
            }
            guard let token = result.token else { throw APIError.unreadable }
            if result.signedIn == true {
                completeSignIn(token: token)
            } else {
                await openToken(token)
            }
        case .token(let token):
            await openToken(token)
        }
    }

    /// Auswahl nach dem Mail-Link abschließen.
    func finishChoice(personId: Int?) async throws {
        try await finishChoice(OnboardingBody(key: choiceKey ?? "", mode: .person(personId)))
    }

    func finishChoice(ticketIds: [Int]) async throws {
        try await finishChoice(OnboardingBody(key: choiceKey ?? "", mode: .abos(ticketIds)))
    }

    private func finishChoice(_ body: OnboardingBody) async throws {
        let result: TokenResult = try await api.send("POST", "/api/rider/onboarding", body: body)
        guard let token = result.token else { throw APIError.unreadable }
        if result.signedIn == true {
            completeSignIn(token: token)
        } else {
            await openToken(token)
        }
    }

    /// Link einer Person: hinein, anmelden oder einrichten.
    func openToken(_ token: String) async {
        do {
            let result: Access = try await api.get("/api/rider/\(pathToken(token))/native/access")
            if result.access == "ok" {
                completeSignIn(token: token)
            } else {
                access = result
                phase = .access
            }
        } catch {
            let message = (error as? APIError)?.status == 404
                ? "Diesen Link kennen wir nicht. Lass dir einfach einen neuen schicken."
                : ((error as? APIError)?.message ?? APIError.offline.message)
            notice = message
            if phase == .loading || phase == .signedIn { phase = .signedOut }
        }
    }

    /// Zugang einrichten: erstes Passwort setzen.
    func setUpPassword(_ password: String) async throws {
        guard let token = access?.token else { return }
        try await api.run("POST", "/api/rider/\(pathToken(token))/auth/password", body: ["password": password])
        completeSignIn(token: token)
    }

    func signIn(password: String) async throws {
        guard let token = access?.token else { return }
        try await api.run("POST", "/api/rider/\(pathToken(token))/auth/login", body: ["password": password])
        completeSignIn(token: token)
    }

    func requestPasswordReset() async throws {
        guard let token = access?.token else { return }
        try await api.run("POST", "/api/rider/\(pathToken(token))/auth/reset")
    }

    /// Anmeldung mit Passkey ohne Link (braucht „Associated Domains“, siehe `AppConfig`).
    func signInWithPasskey() async throws {
        let token = try await PasskeyAuth(api: api).signIn()
        completeSignIn(token: token)
    }

    func completeSignIn(token: String) {
        let stored = StoredSession(token: token, cookie: api.cookie)
        session = stored
        SessionStore.save(stored)
        viewToken = token
        access = nil
        choice = nil
        choiceKey = nil
        home = nil
        homeError = nil
        homeLoadedAt = nil
        unlockQueue = []
        paths = [:]
        tab = .start
        phase = .signedIn
        Task { await refreshHome(force: true) }
    }

    // MARK: Abmelden

    /// Auf diesem Gerät abmelden. Danach steht die Anmeldung dieser Person bereit.
    func signOut(everywhere: Bool = false) async {
        guard let token = session?.token else {
            forget()
            return
        }
        do {
            try await api.run("POST", "/api/rider/\(pathToken(token))/auth/\(everywhere ? "logout-all" : "logout")")
        } catch {
            if everywhere {
                await report(error)
                return
            }
        }
        clearSessionCookie()
        await openToken(token)
    }

    /// App-Konto löschen: Der Server löscht, was in der App angelegt wurde
    /// (Abo und Statistik bleiben), danach ist auf diesem Gerät nichts mehr von
    /// der Person. Scheitert die Anfrage, bleibt alles, wie es war.
    func deleteAccount(password: String?, doneText: String) async throws {
        guard let token = session?.token else { return }
        try await api.run(
            "POST", "/api/rider/\(pathToken(token))/auth/delete-account",
            body: DeleteAccountBody(confirm: true, password: password)
        )
        ImageCache.shared.clear()
        forget()
        notice = doneText
    }

    /// Alles auf diesem Gerät vergessen („Anderes Konto“).
    func forget() {
        if let token = session?.token { HomeCache.clear(token: token) }
        NewsRead.clear()
        SessionStore.clear()
        api.cookie = nil
        session = nil
        viewToken = nil
        access = nil
        choice = nil
        choiceKey = nil
        home = nil
        homeLoadedAt = nil
        unlockQueue = []
        paths = [:]
        tab = .start
        phase = .signedOut
    }

    private func clearSessionCookie() {
        guard var stored = session else { return }
        HomeCache.clear(token: stored.token)
        stored.cookie = nil
        session = stored
        SessionStore.save(stored)
        api.cookie = nil
        viewToken = stored.token
        home = nil
        homeLoadedAt = nil
        unlockQueue = []
    }

    // MARK: Freischalt-Momente

    /// Alle offenen Momente sind gezeigt (oder übersprungen): beim Server merken.
    func unlocksSeen() async {
        unlockQueue = []
        guard home?.canManage == true else { return }
        try? await api.run("POST", path("awards/seen"))
    }
}

private struct DeleteAccountBody: Encodable {
    let confirm: Bool
    /// Nur, wenn ein Passwort gesetzt ist.
    let password: String?
}

private struct OnboardingBody: Encodable {
    enum Mode {
        /// Kundenkonto: wer man ist; nil = fährt selbst nicht.
        case person(Int?)
        case abos([Int])
    }

    let key: String
    let mode: Mode

    enum CodingKeys: String, CodingKey {
        case key, personId, ticketIds
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        try container.encode(key, forKey: .key)
        switch mode {
        case .person(let id):
            if let id {
                try container.encode(id, forKey: .personId)
            } else {
                try container.encodeNil(forKey: .personId)
            }
        case .abos(let ids):
            try container.encode(ids, forKey: .ticketIds)
        }
    }
}

/// Letzte Startseite der angemeldeten Person auf dem Gerät: Die App zeigt sie
/// sofort und gleicht im Hintergrund ab. Beim Abmelden wird sie gelöscht.
enum HomeCache {
    private static func file(token: String) -> URL? {
        guard let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let name = String(token.filter { $0.isLetter || $0.isNumber }.prefix(12))
        return dir.appendingPathComponent("home-\(name).json")
    }

    static func load(token: String, api: APIClient) -> Home? {
        guard let url = file(token: token), let data = try? Data(contentsOf: url) else { return nil }
        guard let home = try? api.decode(Home.self, from: data), home.token == token else { return nil }
        return home
    }

    static func save(_ data: Data, token: String) {
        guard let url = file(token: token) else { return }
        try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    static func clear(token: String) {
        guard let url = file(token: token) else { return }
        try? FileManager.default.removeItem(at: url)
    }
}
