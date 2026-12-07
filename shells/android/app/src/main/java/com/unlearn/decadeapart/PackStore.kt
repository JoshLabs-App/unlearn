package com.unlearn.decadeapart

import android.content.Context
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.Executors

/**
 * 游戏化学英语 Android 离线包托管与静默增量热更新（与 iOS PackStore / OpenBizBooks 同构）
 */
class PackStore(private val context: Context) : WebViewAssetLoader.PathHandler {
    companion object {
        const val SUPPORTED_HOST_PROTOCOL = 1
        const val PROD_BASE = "https://unlearn.joshlabs.app/"
        private const val CHECK_EVERY_MS = 30 * 60 * 1000L

        private val MIME = mapOf(
            "html" to "text/html",
            "js" to "text/javascript",
            "mjs" to "text/javascript",
            "css" to "text/css",
            "json" to "application/json",
            "svg" to "image/svg+xml",
            "png" to "image/png",
            "webp" to "image/webp",
            "jpg" to "image/jpeg",
            "jpeg" to "image/jpeg",
            "ico" to "image/x-icon",
            "webmanifest" to "application/manifest+json",
        )
        private val TEXT_EXTS = setOf("html", "js", "mjs", "css", "json", "svg", "webmanifest")
    }

    private val worker = Executors.newSingleThreadExecutor()
    private val storeRoot = File(context.filesDir, "pack_store").apply { mkdirs() }
    private val bundlesRoot = File(storeRoot, "bundles").apply { mkdirs() }
    private val activeFile = File(storeRoot, "active.json")

    private var builtinId = "builtin"
    private var builtinBuiltAt = 0L

    @Volatile private var activeDir: File? = null
    @Volatile var currentBundleId: String = "builtin"
        private set
    @Volatile private var lastCheckMs: Long = 0L
    @Volatile private var checking: Boolean = false

    init {
        bootstrap()
    }

    private fun bootstrap() {
        runCatching {
            val raw = context.assets.open("web/pack-manifest.json").use { it.readBytes().decodeToString() }
            val bm = JSONObject(raw)
            builtinId = bm.optString("bundleId", "builtin")
            builtinBuiltAt = bm.optLong("builtAt", 0L)
        }
        currentBundleId = builtinId

        if (!activeFile.isFile) return
        val rec = runCatching { JSONObject(activeFile.readText()) }.getOrNull() ?: return
        val recId = rec.optString("bundleId", "")
        val recBuiltAt = rec.optLong("builtAt", 0L)
        val recOnBuiltin = rec.optString("installedOnBuiltinId", "")
        if (!isValidId(recId)) return

        if (recId == builtinId || (recOnBuiltin != builtinId && builtinBuiltAt >= recBuiltAt)) {
            activeFile.delete()
            pruneBundles(null)
            return
        }

        val dir = File(bundlesRoot, recId)
        if (File(dir, "index.html").isFile) {
            activeDir = dir
            currentBundleId = recId
        } else {
            activeFile.delete()
        }
    }

    override fun handle(path: String): WebResourceResponse? {
        var rel = path
        while (rel.startsWith("/")) rel = rel.substring(1)
        if (rel.isEmpty()) rel = "index.html"
        if (!isSafeRelPath(rel)) return null

        val candidates = if (rel.contains(".")) listOf(rel) else listOf("$rel.html", "$rel/index.html", "index.html")
        val headers = mapOf("Cache-Control" to "no-store, no-cache")

        val act = activeDir
        if (act != null) {
            for (cand in candidates) {
                val f = File(act, cand)
                if (f.isFile) return buildResponse(cand, FileInputStream(f), headers)
            }
        }
        for (cand in candidates) {
            val stream = runCatching { context.assets.open("web/$cand") }.getOrNull()
            if (stream != null) return buildResponse(cand, stream, headers)
        }
        return null
    }

    fun checkInBackground(manual: Boolean = false, onApplied: (String) -> Unit = {}) {
        worker.execute {
            val now = System.currentTimeMillis()
            if (checking || (!manual && now - lastCheckMs < CHECK_EVERY_MS)) return@execute
            checking = true
            lastCheckMs = now
            try {
                val manifestBytes = download("${PROD_BASE}pack-manifest.json?t=$now") ?: return@execute
                val manifest = JSONObject(manifestBytes.decodeToString())
                if (manifest.optInt("schemaVersion", 0) != 1) return@execute
                if (manifest.optInt("hostProtocol", 1) > SUPPORTED_HOST_PROTOCOL) return@execute
                val nextId = manifest.optString("bundleId", "")
                val nextBuiltAt = manifest.optLong("builtAt", 0L)
                if (!isValidId(nextId) || nextId == currentBundleId) return@execute

                val files = manifest.optJSONArray("files") ?: return@execute
                val staging = File(bundlesRoot, ".staging-${UUID.randomUUID()}").apply { mkdirs() }
                try {
                    for (i in 0 until files.length()) {
                        val item = files.getJSONObject(i)
                        val rel = item.optString("path", "")
                        val expectedHash = item.optString("sha256", "")
                        if (!isSafeRelPath(rel) || expectedHash.isEmpty()) return@execute

                        val dst = File(staging, rel)
                        dst.parentFile?.mkdirs()
                        val localBytes = readLocalIfMatches(rel, expectedHash)
                        val bytes = localBytes ?: download("$PROD_BASE$rel") ?: return@execute
                        if (localBytes == null && sha256Hex(bytes) != expectedHash) return@execute
                        dst.writeBytes(bytes)
                    }
                    File(staging, "pack-manifest.json").writeBytes(manifestBytes)

                    val finalDir = File(bundlesRoot, nextId)
                    if (finalDir.exists()) finalDir.deleteRecursively()
                    if (!staging.renameTo(finalDir)) return@execute

                    val rec = JSONObject()
                        .put("bundleId", nextId)
                        .put("builtAt", nextBuiltAt)
                        .put("installedOnBuiltinId", builtinId)
                    val tmpActive = File(storeRoot, "active.json.tmp")
                    tmpActive.writeText(rec.toString())
                    tmpActive.renameTo(activeFile)

                    activeDir = finalDir
                    currentBundleId = nextId
                    pruneBundles(nextId)
                    onApplied(nextId)
                } finally {
                    if (staging.exists()) staging.deleteRecursively()
                }
            } catch (_: Exception) {
            } finally {
                checking = false
            }
        }
    }

    private fun readLocalIfMatches(rel: String, expectedHash: String): ByteArray? {
        activeDir?.let { dir ->
            val f = File(dir, rel)
            if (f.isFile) {
                val b = f.readBytes()
                if (sha256Hex(b) == expectedHash) return b
            }
        }
        val builtinBytes = runCatching { context.assets.open("web/$rel").use { it.readBytes() } }.getOrNull()
        if (builtinBytes != null && sha256Hex(builtinBytes) == expectedHash) return builtinBytes
        return null
    }

    private fun download(urlStr: String): ByteArray? {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15_000
            readTimeout = 25_000
            useCaches = false
            setRequestProperty("Cache-Control", "no-cache")
        }
        return try {
            if (conn.responseCode != 200) null else conn.inputStream.use { it.readBytes() }
        } finally {
            conn.disconnect()
        }
    }

    private fun pruneBundles(keepId: String?) {
        bundlesRoot.listFiles()?.forEach { f ->
            if (f.name != keepId) f.deleteRecursively()
        }
    }

    private fun buildResponse(path: String, stream: java.io.InputStream, headers: Map<String, String>): WebResourceResponse {
        val ext = path.substringAfterLast('.', "").lowercase()
        val mime = MIME[ext] ?: "application/octet-stream"
        val encoding = if (ext in TEXT_EXTS) "utf-8" else null
        return WebResourceResponse(mime, encoding, 200, "OK", headers, stream)
    }

    private fun sha256Hex(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private fun isValidId(id: String): Boolean =
        id.isNotEmpty() && id.length <= 64 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }

    private fun isSafeRelPath(p: String): Boolean =
        p.isNotEmpty() && !p.contains("..") && !p.startsWith("/")
}
