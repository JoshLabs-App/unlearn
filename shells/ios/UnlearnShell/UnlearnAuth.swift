import AuthenticationServices
import Foundation
import UIKit

/// 原生 Apple 登录（ASAuthorizationController）
final class UnlearnAuth: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    static let shared = UnlearnAuth()
    private var appleCompletion: ((Result<[String: Any], Error>) -> Void)?

    func signInWithApple(completion: @escaping (Result<[String: Any], Error>) -> Void) {
        self.appleCompletion = completion
        let provider = ASAuthorizationAppleIDProvider()
        let request = provider.createRequest()
        request.requestedScopes = [.email]
        let ctrl = ASAuthorizationController(authorizationRequests: [request])
        ctrl.delegate = self
        ctrl.presentationContextProvider = self
        ctrl.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first { $0.isKeyWindow } ?? UIWindow()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = cred.identityToken,
              let idToken = String(data: tokenData, encoding: .utf8) else {
            appleCompletion?(.failure(NSError(domain: "UnlearnAuth", code: -2, userInfo: [NSLocalizedDescriptionKey: "missing_apple_token"])))
            appleCompletion = nil
            return
        }
        var payload: [String: Any] = ["idToken": idToken]
        if let email = cred.email { payload["email"] = email }
        appleCompletion?(.success(payload))
        appleCompletion = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        appleCompletion?(.failure(error))
        appleCompletion = nil
    }
}
