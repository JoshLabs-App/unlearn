import SwiftUI
import UIKit
import WebKit

final class UnlearnSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "unlearn"

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let path = urlSchemeTask.request.url?.path ?? "/index.html"
        if let (data, mime) = PackStore.shared.resolveResource(for: path) {
            let response = HTTPURLResponse(
                url: urlSchemeTask.request.url!,
                statusCode: 200,
                httpVersion: "HTTP/1.1",
                headerFields: [
                    "Content-Type": mime,
                    "Content-Length": String(data.count),
                    "Cache-Control": "no-store, no-cache",
                ]
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(data)
            urlSchemeTask.didFinish()
        } else {
            let response = HTTPURLResponse(
                url: urlSchemeTask.request.url!,
                statusCode: 404,
                httpVersion: "HTTP/1.1",
                headerFields: ["Cache-Control": "no-store"]
            )!
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didFinish()
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}

struct UnlearnWebShell: UIViewRepresentable {
    static let startURL = URL(string: "\(UnlearnSchemeHandler.scheme)://app/")!

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(UnlearnSchemeHandler(), forURLScheme: UnlearnSchemeHandler.scheme)
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let ucc = WKUserContentController()
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.0.0"
        let bootstrap = """
        window.__UNLEARN_SHELL__ = 'ios';
        window.__UNLEARN_NATIVE_VERSION__ = '\(version)';
        """
        ucc.addUserScript(WKUserScript(source: bootstrap, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        ucc.add(context.coordinator, name: "unlearnNative")
        config.userContentController = ucc

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = true
        webView.backgroundColor = UIColor(red: 250.0 / 255.0, green: 246.0 / 255.0, blue: 240.0 / 255.0, alpha: 1.0)
        webView.scrollView.backgroundColor = webView.backgroundColor
        webView.navigationDelegate = context.coordinator
        context.coordinator.attach(webView: webView)
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        webView.load(URLRequest(url: Self.startURL))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        weak var web: WKWebView?
        private var fgObserver: NSObjectProtocol?
        private var bgObserver: NSObjectProtocol?
        private var packTimer: Timer?
        private var pendingReload = false

        deinit {
            if let fgObserver { NotificationCenter.default.removeObserver(fgObserver) }
            if let bgObserver { NotificationCenter.default.removeObserver(bgObserver) }
            packTimer?.invalidate()
        }

        func attach(webView: WKWebView) {
            self.web = webView
            let poll: () -> Void = { [weak self] in
                PackStore.shared.checkInBackground(manual: false) { _ in
                    DispatchQueue.main.async { self?.pendingReload = true }
                }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5, execute: poll)
            fgObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main
            ) { [weak self] _ in
                poll()
                self?.pushEvent(name: "app.lifecycle", payload: ["state": "foreground"])
            }
            bgObserver = NotificationCenter.default.addObserver(
                forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main
            ) { [weak self] _ in
                self?.pushEvent(name: "app.lifecycle", payload: ["state": "background"])
                guard let self, self.pendingReload else { return }
                self.pendingReload = false
                self.web?.reload()
            }
            packTimer = Timer.scheduledTimer(withTimeInterval: 30 * 60, repeats: true) { _ in poll() }
        }

        private func sendCallback(id: String, ok: Bool, payload: Any) {
            guard let data = try? JSONSerialization.data(withJSONObject: ["p": payload]),
                  let str = String(data: data, encoding: .utf8) else { return }
            let js = "window.__unlearnNativeCallback && window.__unlearnNativeCallback('\(id)', \(ok ? "true" : "false"), (\(str)).p);"
            DispatchQueue.main.async { self.web?.evaluateJavaScript(js, completionHandler: nil) }
        }

        private func pushEvent(name: String, payload: [String: Any]) {
            guard let data = try? JSONSerialization.data(withJSONObject: payload),
                  let str = String(data: data, encoding: .utf8) else { return }
            let js = "window.__unlearnNativeEvent && window.__unlearnNativeEvent('\(name)', \(str));"
            DispatchQueue.main.async { self.web?.evaluateJavaScript(js, completionHandler: nil) }
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any],
                  let id = body["id"] as? String,
                  let method = body["method"] as? String else { return }
            let params = body["params"] as? [String: Any] ?? [:]

            switch method {
            case "auth.signInWithApple":
                UnlearnAuth.shared.signInWithApple { result in
                    switch result {
                    case .success(let payload): self.sendCallback(id: id, ok: true, payload: payload)
                    case .failure(let err): self.sendCallback(id: id, ok: false, payload: err.localizedDescription)
                    }
                }
            case "system.openExternal":
                if let urlStr = params["url"] as? String, let url = URL(string: urlStr) {
                    DispatchQueue.main.async { UIApplication.shared.open(url) }
                }
                sendCallback(id: id, ok: true, payload: ["ok": true])
            case "system.haptic":
                let style = params["style"] as? String ?? "light"
                DispatchQueue.main.async {
                    switch style {
                    case "success":
                        UINotificationFeedbackGenerator().notificationOccurred(.success)
                    case "error":
                        UINotificationFeedbackGenerator().notificationOccurred(.error)
                    case "medium":
                        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                    case "selection":
                        UISelectionFeedbackGenerator().selectionChanged()
                    default:
                        UIImpactFeedbackGenerator(style: .light).impactOccurred()
                    }
                }
                sendCallback(id: id, ok: true, payload: ["ok": true])
            case "system.checkUpdate":
                PackStore.shared.checkInBackground(manual: true) { [weak self] _ in
                    DispatchQueue.main.async { self?.pendingReload = true }
                }
                let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "2.0.0"
                sendCallback(id: id, ok: true, payload: [
                    "bundleId": PackStore.shared.currentBundleId,
                    "nativeVersion": ver,
                ])
            default:
                sendCallback(id: id, ok: false, payload: "unknown_method:\(method)")
            }
        }
    }
}
