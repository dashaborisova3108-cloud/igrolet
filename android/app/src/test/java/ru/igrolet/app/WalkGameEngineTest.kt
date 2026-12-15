package ru.igrolet.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import ru.igrolet.app.data.ContentSafety
import ru.igrolet.app.game.ItemTargetKind
import ru.igrolet.app.game.LakePhase
import ru.igrolet.app.game.WalkGameEngine
import ru.igrolet.app.game.WalkLevel
import ru.igrolet.app.model.WalkGame
import ru.igrolet.app.model.WalkHero
import ru.igrolet.app.model.WalkItem
import ru.igrolet.app.model.WalkMessages
import ru.igrolet.app.model.WalkPlatform
import ru.igrolet.app.model.WalkStage
import ru.igrolet.app.model.WalkTarget

class WalkGameEngineTest {
    private val sampleGame = WalkGame(
        version = 1,
        hero = WalkHero(name = "Мишка", walkSheet = "/quest-art/white-bear-walk.png"),
        stages = listOf(
            WalkStage(
                title = "У кадки",
                background = "/quest-art/greenhouse-side-view.jpg",
                floorY = 380f,
                spawnX = 139f,
                platform = WalkPlatform(373f, 543f, 33f, "/quest-art/terracotta-planter.png", "Осмотреть кадку"),
                item = WalkItem("key", "Ключ", 452f, 100f, "/quest-art/brass-key.png"),
                target = WalkTarget(850f, "Закрытая дверь", "Открытая дверь", actionLabel = "Открыть дверь"),
                messages = WalkMessages("Старт", "Ключ наверху", "Ключ в рюкзаке", "Открыто", "Осмотри", "Прыгни", "Примени", "Иди"),
            ),
            WalkStage(
                title = "На поляне",
                background = "/quest-art/forest-clearing.jpg",
                floorY = 364f,
                spawnX = 139f,
                item = WalkItem("spark", "Огонёк", 458f, 115f, "/quest-art/forest-spark.png"),
                target = WalkTarget(774f, "Костёр", "Горящий костёр", actionLabel = "Зажечь костёр"),
                messages = WalkMessages("Старт", null, "Огонёк в рюкзаке", "Горит!", null, "Прыгни", "Зажги", null),
            ),
        ),
    )

    @Test
    fun `bear inspects planter, collects key, opens door, and enters forest`() {
        var state = WalkGameEngine.startWalk(WalkLevel.GREENHOUSE, sampleGame)
        assertFalse(WalkGameEngine.canInspectPlanter(state, sampleGame))

        // Walk right toward planter
        repeat(60) {
            state = WalkGameEngine.step(state, 1f, jump = false, duck = false, dt = 1f / 60f, game = sampleGame)
        }
        assertTrue(WalkGameEngine.canInspectPlanter(state, sampleGame))

        state = WalkGameEngine.inspectPlanter(state, sampleGame)
        assertTrue(state.planterInspected)

        // Jump up to collect key
        state = WalkGameEngine.step(state, 1f, jump = true, duck = false, dt = 1f / 60f, game = sampleGame)
        repeat(45) {
            state = WalkGameEngine.step(state, 0.35f, jump = false, duck = false, dt = 1f / 60f, game = sampleGame)
        }
        assertTrue(state.inventory.contains("key"))

        // Apply key to door and walk through
        state = WalkGameEngine.applyItem(state, "key", ItemTargetKind.DOOR, sampleGame)
        assertTrue(state.won)
        assertFalse(WalkGameEngine.isComplete(state, sampleGame))
        assertEquals(WalkLevel.GREENHOUSE, state.level)
        assertTrue(state.inventory.isEmpty())
        repeat(90) {
            state = WalkGameEngine.step(state, 1f, jump = false, duck = false, dt = 1f / 60f, game = sampleGame)
        }
        assertEquals(WalkLevel.FOREST, state.level)
        assertFalse(state.won)
    }

    @Test
    fun `lit campfire ends old games and leads to a playable lake in three-scene games`() {
        val gameWithLake = sampleGame.copy(stages = sampleGame.stages + WalkStage(kind = "lake", title = "Озеро"))
        val atFire = WalkGameEngine.startWalk(WalkLevel.FOREST, sampleGame).copy(inventory = listOf("spark"))
        val litFire = WalkGameEngine.applyItem(atFire, "spark", ItemTargetKind.CAMPFIRE, sampleGame)
        assertTrue(WalkGameEngine.isComplete(litFire, sampleGame))
        assertFalse(WalkGameEngine.isComplete(litFire, gameWithLake))

        for (fps in listOf(30, 60, 120)) {
            var state = litFire
            fun step(direction: Float = 0f, jump: Boolean = false, duck: Boolean = false) {
                state = WalkGameEngine.step(state, direction, jump, duck, 1f / fps, gameWithLake)
            }
            repeat(fps * 2) { step() }
            assertEquals(LakePhase.SEARCH, state.lake)
            repeat(fps) { step(direction = 1f) }
            step(duck = true)
            assertEquals(LakePhase.CARRY, state.lake)
            state = WalkGameEngine.plantLake(state)
            assertEquals(LakePhase.CROSS, state.lake)
            repeat(fps) { if (state.x < 260f) step(direction = 1f) }
            repeat(fps * 3) { step(direction = 1f, jump = state.grounded) }
            assertEquals("Lake at $fps fps", LakePhase.FINISH, state.lake)
            assertTrue(WalkGameEngine.isComplete(state, gameWithLake))
        }
    }

    @Test
    fun `content safety blocks links, phones, handles, and allows clean kid text`() {
        assertNull(ContentSafety.check("Кот ищет пропуск в волшебный сад"))
        assertNotNull(ContentSafety.check("Заходи на https://example.com"))
        assertNotNull(ContentSafety.check("Пиши мне в @telegram_user"))
        assertNotNull(ContentSafety.check("Мой номер +7 999 123 45 67"))
    }
}
