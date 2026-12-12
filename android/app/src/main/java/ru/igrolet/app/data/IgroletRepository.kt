package ru.igrolet.app.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import ru.igrolet.app.model.ApiErrorEnvelope
import ru.igrolet.app.model.DraftGame
import ru.igrolet.app.model.GenerateGameRequest
import ru.igrolet.app.model.GenerateGameResponse
import ru.igrolet.app.model.PublishedGame
import ru.igrolet.app.model.PublishedGamesEnvelope
import ru.igrolet.app.model.PublishGameResponse
import ru.igrolet.app.model.SaveDraftRequest
import ru.igrolet.app.model.SaveDraftResponse
import ru.igrolet.app.model.ThemeItem
import ru.igrolet.app.model.WalkGame
import java.io.BufferedReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant

class IgroletRepository(private val context: Context) {
    private val prefs = context.getSharedPreferences("igrolet_prefs", Context.MODE_PRIVATE)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    val themes: List<ThemeItem> by lazy {
        val raw = readAssetText("shared_data/themes.json")
        json.decodeFromString(raw)
    }

    val demoWalk: WalkGame by lazy {
        val raw = readAssetText("shared_data/walk-example.json")
        json.decodeFromString(raw)
    }

    private val mockTemplate: WalkGame by lazy {
        val raw = readAssetText("shared_data/generate-success.json")
        json.decodeFromString<GenerateGameResponse>(raw).game
    }

    fun loadNickname(): String = prefs.getString("nickname", "") ?: ""

    fun saveNickname(nickname: String) {
        prefs.edit().putString("nickname", nickname).apply()
    }

    fun loadServerUrl(): String = prefs.getString("server_url", "") ?: ""

    fun saveServerUrl(url: String) {
        prefs.edit().putString("server_url", url.trim().trimEnd('/')).apply()
    }

    fun isOnboardingDone(): Boolean = prefs.getBoolean("onboarding_done_v1", false)

    fun setOnboardingDone(done: Boolean) {
        prefs.edit().putBoolean("onboarding_done_v1", done).apply()
    }

    fun loadDraft(): DraftGame {
        val raw = prefs.getString("draft_v1", null)
        if (raw != null) {
            runCatching { return json.decodeFromString<DraftGame>(raw) }
        }
        return DraftGame(
            id = "draft-local",
            templateId = "walk-v1",
            idea = "",
            themeId = null,
            title = "Тропа светлячка",
            game = demoWalk,
            updatedAt = Instant.now().toString(),
        )
    }

    fun saveDraft(draft: DraftGame) {
        prefs.edit().putString("draft_v1", json.encodeToString(draft)).apply()
    }

    fun loadCatalog(): List<PublishedGame> {
        val raw = prefs.getString("catalog_v1", null)
        if (raw != null) {
            runCatching {
                val list = json.decodeFromString<List<PublishedGame>>(raw)
                if (list.isNotEmpty()) return list
            }
        }
        return seedCatalog()
    }

    fun saveCatalog(items: List<PublishedGame>) {
        prefs.edit().putString("catalog_v1", json.encodeToString(items)).apply()
    }

    private fun seedCatalog(): List<PublishedGame> = listOf(
        PublishedGame(
            id = "demo-firefly",
            templateId = "walk-v1",
            title = "Тропа светлячка",
            idea = "Помоги мишке добраться до домика за озером.",
            themeId = "forest",
            authorNickname = "Лисёнок Лёт",
            heroName = demoWalk.hero.name,
            publishedAt = "2026-12-10T10:00:00Z",
            game = demoWalk,
        ),
        PublishedGame(
            id = "demo-garden",
            templateId = "walk-v1",
            title = "Кот и пропуск в сад",
            idea = "Кот ищет пропуск в сад, чтобы вырастить редкий цветок.",
            themeId = "garden",
            authorNickname = "Даша",
            heroName = mockTemplate.hero.name,
            publishedAt = "2026-12-10T12:00:00Z",
            game = mockTemplate,
        ),
    )

    suspend fun generateGame(idea: String, themeId: String?): GenerateGameResponse = withContext(Dispatchers.IO) {
        val baseUrl = loadServerUrl()
        if (baseUrl.isNotEmpty()) {
            val reqBody = json.encodeToString(GenerateGameRequest(idea = idea, themeId = themeId))
            val responseText = postJson("$baseUrl/api/games/generate", reqBody)
            return@withContext json.decodeFromString<GenerateGameResponse>(responseText)
        }

        // Offline mock mode when server URL is not configured yet
        delay(800)
        if (Regex("ошибка|сбой|error", RegexOption.IGNORE_CASE).containsMatchIn(idea)) {
            throw IllegalStateException("Не получилось создать игру. Попробуй ещё раз.")
        }
        GenerateGameResponse(
            templateId = "walk-v1",
            game = buildMockGameFromIdea(idea, themeId),
        )
    }

    suspend fun syncCatalogFromServer(): List<PublishedGame> = withContext(Dispatchers.IO) {
        val baseUrl = loadServerUrl()
        if (baseUrl.isEmpty()) return@withContext loadCatalog()
        return@withContext runCatching {
            val text = getJson("$baseUrl/api/games")
            val remote = json.decodeFromString<PublishedGamesEnvelope>(text).games
            if (remote.isNotEmpty()) {
                saveCatalog(remote)
                remote
            } else {
                loadCatalog()
            }
        }.getOrElse { loadCatalog() }
    }

    suspend fun publishGame(draft: DraftGame, authorNickname: String): PublishedGame = withContext(Dispatchers.IO) {
        val snapshot = PublishedGame(
            id = "game-${System.currentTimeMillis()}",
            templateId = draft.templateId,
            title = draft.title.ifBlank { draft.game.stages.firstOrNull()?.title ?: "Новая игра" },
            idea = draft.idea.trim().ifBlank { "Авторский квест" },
            themeId = draft.themeId,
            authorNickname = authorNickname,
            heroName = draft.game.hero.name,
            publishedAt = Instant.now().toString(),
            game = draft.game,
        )

        val baseUrl = loadServerUrl()
        if (baseUrl.isNotEmpty()) {
            runCatching {
                val saveBody = json.encodeToString(
                    SaveDraftRequest(
                        templateId = draft.templateId,
                        idea = draft.idea.trim().ifBlank { "Авторский квест" },
                        themeId = draft.themeId,
                        title = snapshot.title,
                        authorNickname = authorNickname,
                        game = draft.game,
                    )
                )
                var draftId = draft.id
                var editToken = draft.editToken

                if (draftId == "draft-local" || editToken.isNullOrBlank()) {
                    val created = json.decodeFromString<SaveDraftResponse>(postJson("$baseUrl/api/drafts", saveBody))
                    draftId = created.draft?.id ?: created.id ?: draftId
                    editToken = created.editToken ?: created.draft?.editToken
                } else {
                    putJson("$baseUrl/api/drafts/$draftId", saveBody, editToken)
                }

                val headers = if (!editToken.isNullOrBlank()) mapOf("X-Edit-Token" to editToken) else emptyMap()
                val publishedRaw = postJson("$baseUrl/api/drafts/$draftId/publish", "{}", headers)
                return@withContext json.decodeFromString<PublishGameResponse>(publishedRaw).game
            }
        }
        snapshot
    }

    suspend fun getPublishedGame(id: String): PublishedGame? = withContext(Dispatchers.IO) {
        val baseUrl = loadServerUrl()
        if (baseUrl.isEmpty()) return@withContext loadCatalog().find { it.id == id }
        runCatching {
            val raw = getJson("$baseUrl/api/games/$id")
            json.decodeFromString<PublishGameResponse>(raw).game
        }.getOrNull()
    }

    fun previewHeroName(game: WalkGame, newHeroName: String): WalkGame {
        val trimmed = newHeroName.trim().take(32)
        if (trimmed.isEmpty()) return game
        return game.copy(hero = game.hero.copy(name = trimmed))
    }

    private fun buildMockGameFromIdea(idea: String, themeId: String?): WalkGame {
        val clean = idea.trim()
        val theme = themes.find { it.id == themeId }
        val words = clean.split(Regex("\\s+")).filter { it.isNotBlank() }
        val heroName = words.take(2).joinToString(" ").let { if (it.length >= 3) it else "Герой Лёт" }
        val stages = mockTemplate.stages.mapIndexed { idx, stage ->
            when (idx) {
                0 -> stage.copy(
                    title = if (theme != null) "${theme.badge}: начало" else "Первая сцена",
                    messages = stage.messages?.copy(start = "Задача: ${clean.take(72)}"),
                )
                1 -> stage.copy(
                    title = if (theme != null) "${theme.badge}: финал" else "Финальная сцена",
                )
                else -> stage
            }
        }
        return mockTemplate.copy(
            hero = mockTemplate.hero.copy(name = heroName),
            stages = stages,
        )
    }

    private fun getJson(urlStr: String): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8_000
            readTimeout = 12_000
        }
        return readHttpResponse(conn)
    }

    private fun postJson(urlStr: String, body: String, extraHeaders: Map<String, String> = emptyMap()): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 8_000
            readTimeout = 16_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            extraHeaders.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
        return readHttpResponse(conn)
    }

    private fun putJson(urlStr: String, body: String, editToken: String?): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "PUT"
            connectTimeout = 8_000
            readTimeout = 16_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            if (!editToken.isNullOrBlank()) setRequestProperty("X-Edit-Token", editToken)
        }
        OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
        return readHttpResponse(conn)
    }

    private fun readHttpResponse(conn: HttpURLConnection): String {
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val text = stream?.bufferedReader(Charsets.UTF_8)?.use(BufferedReader::readText) ?: ""
        if (code !in 200..299) {
            val apiMsg = runCatching {
                json.decodeFromString<ApiErrorEnvelope>(text).error.message
            }.getOrNull()
            throw IllegalStateException(apiMsg ?: "Сервер вернул ошибку ($code). Попробуй ещё раз.")
        }
        return text
    }

    private fun readAssetText(path: String): String =
        context.assets.open(path).bufferedReader(Charsets.UTF_8).use(BufferedReader::readText)
}
