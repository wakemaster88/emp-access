import AuthenticationServices
import UIKit

/// Die Person hat einen Dialog abgebrochen: kein Fehler, nichts anzeigen.
struct UserCancelled: Error {}

extension Data {
    /// base64url ohne Füllzeichen, wie WebAuthn es verlangt.
    var base64URL: String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    init?(base64URL value: String) {
        var text = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while text.count % 4 != 0 {
            text += "="
        }
        self.init(base64Encoded: text)
    }
}

/// Anmeldung mit Passkey ohne Link, wie „Mit Passkey anmelden“ auf `/app`.
/// Derselbe Passkey wie im Browser: Die Domain ist die der Web-App. Das geht
/// nur, wenn die App über „Associated Domains“ mit ihr verknüpft ist
/// (`webcredentials:`, siehe `ios/README.md`).
@MainActor
final class PasskeyAuth: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private struct Options: Decodable {
        let challenge: String
    }

    private struct LoginBody: Encodable {
        struct Assertion: Encodable {
            struct Inner: Encodable {
                let clientDataJSON: String
                let authenticatorData: String
                let signature: String
                let userHandle: String?
            }

            let id: String
            let rawId: String
            let response: Inner
            let type: String
            let clientExtensionResults: [String: String]
            let authenticatorAttachment: String
        }

        let response: Assertion
    }

    private let api: APIClient
    private var continuation: CheckedContinuation<ASAuthorization, Error>?

    init(api: APIClient) {
        self.api = api
    }

    /// Liefert den Link-Token der angemeldeten Person; die Sitzung steht danach in `api.cookie`.
    func signIn() async throws -> String {
        let options: Options = try await api.send("POST", "/api/rider/passkey/options", body: [String: String]())
        guard let challenge = Data(base64URL: options.challenge) else { throw APIError.unreadable }

        let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: AppConfig.passkeyDomain)
        let request = provider.createCredentialAssertionRequest(challenge: challenge)
        let authorization = try await perform(request)
        guard let credential = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion else {
            throw APIError.unreadable
        }

        let id = credential.credentialID.base64URL
        let userHandle: Data? = credential.userID
        let body = LoginBody(
            response: .init(
                id: id,
                rawId: id,
                response: .init(
                    clientDataJSON: credential.rawClientDataJSON.base64URL,
                    authenticatorData: credential.rawAuthenticatorData.base64URL,
                    signature: credential.signature.base64URL,
                    userHandle: userHandle?.base64URL
                ),
                type: "public-key",
                clientExtensionResults: [:],
                authenticatorAttachment: "platform"
            )
        )
        let result: TokenResult = try await api.send("POST", "/api/rider/passkey/login", body: body)
        guard let token = result.token else { throw APIError.unreadable }
        return token
    }

    private func perform(_ request: ASAuthorizationRequest) async throws -> ASAuthorization {
        try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        continuation?.resume(returning: authorization)
        continuation = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let cancelled = (error as? ASAuthorizationError)?.code == .canceled
        let failure: Error = cancelled
            ? UserCancelled()
            : APIError(status: -2, message: "Die Anmeldung mit Passkey hat nicht geklappt. Lass dir einen Link schicken.", access: nil)
        continuation?.resume(throwing: failure)
        continuation = nil
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let windows = scenes.flatMap { $0.windows }
        return windows.first { $0.isKeyWindow } ?? windows.first ?? ASPresentationAnchor()
    }
}
