import CryptoKit
import Foundation
import os

/// 游戏化学英语 iOS 离线包托管与静默增量热更新（与 OpenBizBooks / 榴莲英语同构）
final class PackStore {
    static let shared = PackStore()
    static let supportedHostProtocol = 1
    static let prodBase = "https://unlearn.joshlabs.app/"
    private static let checkInterval: TimeInterval = 30 * 60

    private struct ManifestFile: Decodable {
        let path: String
        let sha256: String
        let size: Int
    }

    private struct PackManifest: Decodable {
        let schemaVersion: Int
        let hostProtocol: Int?
        let bundleId: String
        let builtAt: Int64?
        let files: [ManifestFile]
    }

    private struct ActiveRecord: Codable {
        let bundleId: String
        let builtAt: Int64
        let installedOnBuiltinId: String
    }

    private let log = Logger(subsystem: "com.unlearn.decadeapart", category: "packstore")
    private let lock = NSLock()
    private let workQueue = DispatchQueue(label: "com.unlearn.decadeapart.packstore", qos: .utility)

    private let storeRoot: URL
    private let bundlesRoot: URL
    private let activeFile: URL
    private let builtinRoot: URL?
    private var builtinId: String = "builtin"
    private var builtinBuiltAt: Int64 = 0

    private var activeRoot: URL?
    private(set) var currentBundleId: String = "builtin"
    private var currentBuiltAt: Int64 = 0
    private var lastCheckAt: Date = .distantPast
    private var checking = false

    private init() {
        let fm = FileManager.default
        let appSupport = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var root = appSupport.appendingPathComponent("UnlearnShell/PackStore", isDirectory: true)
        try? fm.createDirectory(at: root, withIntermediateDirectories: true)
        var rv = URLResourceValues()
        rv.isExcludedFromBackup = true
        try? root.setResourceValues(rv)

        self.storeRoot = root
        self.bundlesRoot = root.appendingPathComponent("bundles", isDirectory: true)
        self.activeFile = root.appendingPathComponent("active.json")
        self.builtinRoot = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true)
        try? fm.createDirectory(at: bundlesRoot, withIntermediateDirectories: true)
        bootstrap()
    }

    private func bootstrap() {
        let fm = FileManager.default
        if let bRoot = builtinRoot,
           let raw = try? Data(contentsOf: bRoot.appendingPathComponent("pack-manifest.json")),
           let bm = try? JSONDecoder().decode(PackManifest.self, from: raw) {
            builtinId = bm.bundleId
            builtinBuiltAt = bm.builtAt ?? 0
        }
        currentBundleId = builtinId
        currentBuiltAt = builtinBuiltAt

        guard let raw = try? Data(contentsOf: activeFile),
              let rec = try? JSONDecoder().decode(ActiveRecord.self, from: raw),
              Self.isValidId(rec.bundleId) else {
            return
        }

        if rec.bundleId == builtinId || (rec.installedOnBuiltinId != builtinId && builtinBuiltAt >= rec.builtAt) {
            try? fm.removeItem(at: activeFile)
            pruneBundles(keeping: nil)
            return
        }

        let dir = bundlesRoot.appendingPathComponent(rec.bundleId, isDirectory: true)
        if fm.fileExists(atPath: dir.appendingPathComponent("index.html").path) {
            activeRoot = dir
            currentBundleId = rec.bundleId
            currentBuiltAt = rec.builtAt
        } else {
            try? fm.removeItem(at: activeFile)
        }
    }

    func resolveResource(for rawPath: String) -> (Data, String)? {
        var rel = rawPath
        while rel.hasPrefix("/") { rel.removeFirst() }
        if rel.isEmpty { rel = "index.html" }
        guard Self.isSafeRelPath(rel) else { return nil }

        lock.lock()
        let act = activeRoot
        let bRoot = builtinRoot
        lock.unlock()

        let candidates: [String] = rel.contains(".") ? [rel] : ["\(rel).html", "\(rel)/index.html", "index.html"]
        for root in [act, bRoot].compactMap({ $0 }) {
            for cand in candidates {
                let fileURL = root.appendingPathComponent(cand)
                if let data = try? Data(contentsOf: fileURL) {
                    return (data, Self.mimeType(for: cand))
                }
            }
        }
        return nil
    }

    func checkInBackground(manual: Bool = false, onApplied: ((String) -> Void)? = nil) {
        workQueue.async { [weak self] in
            guard let self else { return }
            self.lock.lock()
            let now = Date()
            if self.checking || (!manual && now.timeIntervalSince(self.lastCheckAt) < Self.checkInterval) {
                self.lock.unlock()
                return
            }
            self.checking = true
            self.lastCheckAt = now
            let curId = self.currentBundleId
            let actRoot = self.activeRoot
            let bRoot = self.builtinRoot
            let bId = self.builtinId
            self.lock.unlock()

            defer {
                self.lock.lock()
                self.checking = false
                self.lock.unlock()
            }

            guard let manifestURL = URL(string: "\(Self.prodBase)pack-manifest.json?t=\(Int(now.timeIntervalSince1970))"),
                  let raw = Self.downloadSync(url: manifestURL),
                  let manifest = try? JSONDecoder().decode(PackManifest.self, from: raw),
                  manifest.schemaVersion == 1,
                  (manifest.hostProtocol ?? 1) <= Self.supportedHostProtocol,
                  Self.isValidId(manifest.bundleId),
                  manifest.bundleId != curId else {
                return
            }

            let fm = FileManager.default
            let staging = self.bundlesRoot.appendingPathComponent(".staging-\(UUID().uuidString)", isDirectory: true)
            let finalDir = self.bundlesRoot.appendingPathComponent(manifest.bundleId, isDirectory: true)
            defer { try? fm.removeItem(at: staging) }

            do {
                try fm.createDirectory(at: staging, withIntermediateDirectories: true)
                for file in manifest.files {
                    guard Self.isSafeRelPath(file.path) else { return }
                    let dst = staging.appendingPathComponent(file.path)
                    try fm.createDirectory(at: dst.deletingLastPathComponent(), withIntermediateDirectories: true)

                    var reused = false
                    for localRoot in [actRoot, bRoot].compactMap({ $0 }) {
                        let cand = localRoot.appendingPathComponent(file.path)
                        if let existing = try? Data(contentsOf: cand), Self.sha256Hex(existing) == file.sha256 {
                            try existing.write(to: dst, options: .atomic)
                            reused = true
                            break
                        }
                    }
                    if !reused {
                        guard let remoteURL = URL(string: Self.prodBase + file.path),
                              let downloaded = Self.downloadSync(url: remoteURL),
                              Self.sha256Hex(downloaded) == file.sha256 else {
                            return
                        }
                        try downloaded.write(to: dst, options: .atomic)
                    }
                }
                try raw.write(to: staging.appendingPathComponent("pack-manifest.json"), options: .atomic)
                try? fm.removeItem(at: finalDir)
                try fm.moveItem(at: staging, to: finalDir)

                let rec = ActiveRecord(bundleId: manifest.bundleId, builtAt: manifest.builtAt ?? 0, installedOnBuiltinId: bId)
                try JSONEncoder().encode(rec).write(to: self.activeFile, options: .atomic)

                self.lock.lock()
                self.activeRoot = finalDir
                self.currentBundleId = manifest.bundleId
                self.currentBuiltAt = manifest.builtAt ?? 0
                self.lock.unlock()

                self.pruneBundles(keeping: manifest.bundleId)
                self.log.info("PackStore applied \(manifest.bundleId, privacy: .public)")
                onApplied?(manifest.bundleId)
            } catch {
                self.log.error("PackStore skipped: \(error.localizedDescription, privacy: .public)")
            }
        }
    }

    private func pruneBundles(keeping keepId: String?) {
        let fm = FileManager.default
        guard let items = try? fm.contentsOfDirectory(atPath: bundlesRoot.path) else { return }
        for name in items where name != keepId {
            try? fm.removeItem(at: bundlesRoot.appendingPathComponent(name))
        }
    }

    private static func downloadSync(url: URL) -> Data? {
        let sem = DispatchSemaphore(value: 0)
        var out: Data?
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 25)
        req.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            if let http = resp as? HTTPURLResponse, http.statusCode == 200 { out = data }
            sem.signal()
        }.resume()
        sem.wait()
        return out
    }

    private static func sha256Hex(_ data: Data) -> String {
        SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private static func isValidId(_ id: String) -> Bool {
        !id.isEmpty && id.count <= 64 && id.allSatisfy { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
    }

    private static func isSafeRelPath(_ p: String) -> Bool {
        !p.isEmpty && !p.contains("..") && !p.hasPrefix("/")
    }

    private static func mimeType(for path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "webp": return "image/webp"
        case "jpg", "jpeg": return "image/jpeg"
        case "ico": return "image/x-icon"
        case "webmanifest": return "application/manifest+json"
        default: return "application/octet-stream"
        }
    }
}
