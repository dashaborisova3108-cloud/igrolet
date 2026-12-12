package ru.igrolet.app.model

import kotlinx.serialization.Serializable

@Serializable
data class ThemeItem(
    val id: String,
    val label: String,
    val idea: String,
    val badge: String,
)

@Serializable
data class CoverSource(
    val author: String,
    val url: String,
    val license: String,
)

@Serializable
data class GameCover(
    val image: String,
    val desktopImage: String? = null,
    val source: CoverSource? = null,
    val desktopSource: CoverSource? = null,
)

@Serializable
data class WalkHero(
    val name: String,
    val walkSheet: String,
    val neutralFace: String? = null,
    val blinkSheet: String? = null,
    val crouchPose: String? = null,
    val happyPose: String? = null,
    val portrait: String? = null,
)

@Serializable
data class WalkPlatform(
    val left: Float,
    val right: Float,
    val height: Float,
    val image: String,
    val inspectLabel: String,
)

@Serializable
data class WalkItem(
    val id: String,
    val name: String,
    val x: Float,
    val y: Float,
    val image: String,
)

@Serializable
data class WalkTarget(
    val x: Float,
    val closedLabel: String,
    val openLabel: String,
    val closedImage: String? = null,
    val openImage: String? = null,
    val actionLabel: String,
)

@Serializable
data class WalkMessages(
    val start: String,
    val revealed: String? = null,
    val carrying: String,
    val completed: String,
    val inspectTip: String? = null,
    val collectTip: String,
    val applyTip: String,
    val exitTip: String? = null,
)

@Serializable
data class WalkStage(
    val kind: String? = null,
    val title: String,
    val background: String = "",
    val floorY: Float = 364f,
    val spawnX: Float = 139f,
    val platform: WalkPlatform? = null,
    val item: WalkItem? = null,
    val target: WalkTarget? = null,
    val messages: WalkMessages? = null,
)

@Serializable
data class WalkGame(
    val version: Int = 1,
    val hero: WalkHero,
    val stages: List<WalkStage>,
    val cover: GameCover? = null,
)

@Serializable
data class GenerateGameRequest(
    val idea: String,
    val themeId: String? = null,
)

@Serializable
data class GenerateGameResponse(
    val templateId: String? = null,
    val game: WalkGame,
)

@Serializable
data class ApiErrorDetail(
    val code: String,
    val message: String,
    val retryable: Boolean = false,
)

@Serializable
data class ApiErrorEnvelope(
    val error: ApiErrorDetail,
)

@Serializable
data class DraftGame(
    val id: String,
    val templateId: String = "walk-v1",
    val idea: String,
    val themeId: String? = null,
    val title: String,
    val game: WalkGame,
    val editToken: String? = null,
    val updatedAt: String,
)

@Serializable
data class PublishedGame(
    val id: String,
    val templateId: String = "walk-v1",
    val title: String,
    val idea: String,
    val themeId: String? = null,
    val authorNickname: String,
    val heroName: String,
    val publishedAt: String,
    val game: WalkGame,
)

@Serializable
data class PublishedGamesEnvelope(
    val games: List<PublishedGame>,
)

@Serializable
data class PublishGameRequest(
    val title: String,
    val idea: String,
    val themeId: String? = null,
    val authorNickname: String,
    val heroName: String,
    val templateId: String = "walk-v1",
    val game: WalkGame,
)

@Serializable
data class PublishGameResponse(
    val game: PublishedGame,
)

@Serializable
data class SaveDraftRequest(
    val templateId: String = "walk-v1",
    val idea: String,
    val themeId: String? = null,
    val title: String,
    val authorNickname: String,
    val game: WalkGame,
)

@Serializable
data class SaveDraftResponse(
    val draft: DraftGame? = null,
    val id: String? = null,
    val editToken: String? = null,
)
