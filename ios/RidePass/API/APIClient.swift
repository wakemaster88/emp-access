import Foundation

/// Fehler einer Anfrage, mit dem Satz für die Anzeige.
struct APIError: Error, LocalizedError {
    let status: Int
    let message: String
    /// Bei 401 der lesenden Schnittstellen: "login", "setup" oder "held".
    let access: String?

    var errorDescription: String? { message }

    /// Die Sitzung gilt nicht mehr: zurück zur Anmeldung.
    var needsLogin: Bool { status == 401 }

    static let offline = APIError(status: 0, message: "Keine Verbindung. Bitte noch einmal versuchen.", access: nil)
    static let unreadable = APIError(status: -1, message: "Die Antwort war nicht lesbar. Bitte die App aktualisieren.", access: nil)
}

private struct EmptyBody: Encodable {}

/// Spricht mit dem Server der Kunden-App. Die Sitzung ist dasselbe Cookie wie
/// im Browser (`rider_session`): Die App liest es aus der Antwort der Anmeldung,
/// legt es im Schlüsselbund ab und schickt es bei jeder Anfrage selbst mit.
/// Der Cookie-Speicher von URLSession bleibt aus, damit nichts daneben liegt.
final class APIClient {
    static let shared = APIClient()

    private let session: URLSession
    private let decoder = JSONDecoder()
    private let encoder = JSONEncoder()

    /// Wert des Sitzungs-Cookies; nil ohne Anmeldung. Die Anmeldung setzt ihn
    /// aus der Antwort des Servers, `AppModel` legt ihn danach im Schlüsselbund ab.
    var cookie: String?

    init() {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCache = nil
        config.timeoutIntervalForRequest = 20
        config.waitsForConnectivity = false
        session = URLSession(configuration: config)
    }

    func url(_ path: String) -> URL {
        URL(string: path, relativeTo: AppConfig.baseURL)?.absoluteURL ?? AppConfig.baseURL
    }

    // MARK: Anfragen

    func get<T: Decodable>(_ path: String, as type: T.Type = T.self) async throws -> T {
        let data = try await perform(request(path, method: "GET", body: nil))
        return try decode(data)
    }

    func send<B: Encodable, T: Decodable>(_ method: String, _ path: String, body: B, as type: T.Type = T.self) async throws -> T {
        let data = try await perform(request(path, method: method, body: try encoder.encode(body)))
        return try decode(data)
    }

    /// Wie `send`, aber die Antwort interessiert nicht (nur Erfolg oder Fehler).
    func run<B: Encodable>(_ method: String, _ path: String, body: B) async throws {
        _ = try await perform(request(path, method: method, body: try encoder.encode(body)))
    }

    func run(_ method: String, _ path: String) async throws {
        try await run(method, path, body: EmptyBody())
    }

    /// Rohe Antwort laden: Bilder mit Sitzung (Profilbild, Fotos der Challenges) und JSON für den lokalen Vorrat.
    func data(_ path: String) async throws -> Data {
        try await perform(request(path, method: "GET", body: nil))
    }

    func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        try decode(data)
    }

    // MARK: Intern

    private func request(_ path: String, method: String, body: Data?) -> URLRequest {
        var req = URLRequest(url: url(path))
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue("RidePass-iOS", forHTTPHeaderField: "User-Agent")
        if let cookie {
            req.setValue("\(AppConfig.sessionCookieName)=\(cookie)", forHTTPHeaderField: "Cookie")
        }
        if let body {
            req.httpBody = body
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return req
    }

    private func perform(_ req: URLRequest) async throws -> Data {
        #if DEBUG
        if DemoMode.isOn { return try DemoMode.respond(to: req) }
        #endif
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: req)
        } catch {
            throw APIError.offline
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.offline }
        readCookie(http)
        guard (200..<300).contains(http.statusCode) else {
            let body = try? decoder.decode(ErrorBody.self, from: data)
            let fallback = http.statusCode == 429 ? "Zu viele Anfragen. Bitte kurz warten." : "Das hat nicht geklappt."
            throw APIError(status: http.statusCode, message: body?.error ?? fallback, access: body?.access)
        }
        return data
    }

    private func decode<T: Decodable>(_ data: Data) throws -> T {
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            #if DEBUG
            print("Antwort nicht lesbar:", error)
            #endif
            throw APIError.unreadable
        }
    }

    /// `Set-Cookie: rider_session=…` der Antwort übernehmen (leer = abgemeldet).
    private func readCookie(_ http: HTTPURLResponse) {
        guard let url = http.url else { return }
        var headers: [String: String] = [:]
        for (key, value) in http.allHeaderFields {
            if let k = key as? String, let v = value as? String { headers[k] = v }
        }
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: headers, for: url)
        guard let found = cookies.first(where: { $0.name == AppConfig.sessionCookieName }) else { return }
        cookie = found.value.isEmpty ? nil : found.value
    }
}

/// Pfad eines Tokens für die Adresse (Tokens sind base64url, das Kodieren schadet nicht).
func pathToken(_ token: String) -> String {
    token.addingPercentEncoding(withAllowedCharacters: CharacterSet.urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))) ?? token
}
