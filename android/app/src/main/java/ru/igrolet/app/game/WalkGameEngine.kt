package ru.igrolet.app.game

import ru.igrolet.app.model.WalkGame
import ru.igrolet.app.model.WalkItem
import ru.igrolet.app.model.WalkStage
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

enum class WalkLevel { GREENHOUSE, FOREST }
enum class LakePhase { SEARCH, CARRY, CROSS, FINISH }
enum class ItemTargetKind { DOOR, CAMPFIRE }

data class StickReading(
    val x: Float,
    val y: Float,
    val direction: Float,
    val up: Boolean,
    val jump: Boolean,
)

data class WalkState(
    val level: WalkLevel,
    val x: Float,
    val y: Float,
    val velocityY: Float,
    val grounded: Boolean,
    val facing: Int,
    val moving: Boolean,
    val stride: Float,
    val inventory: List<String>,
    val planterInspected: Boolean,
    val joyRemaining: Float,
    val won: Boolean,
    val ducking: Boolean = false,
    val lake: LakePhase? = null,
    val splash: Float = 0f,
    val celebration: Float? = null,
)

object WalkGameEngine {
    const val WORLD_WIDTH = 960f
    const val WORLD_HEIGHT = 480f

    private const val BEAR_RADIUS = 23f
    private const val SPEED = 332f
    private const val GRAVITY = 1450f
    private const val JUMP_SPEED = 640f

    val lakePads = listOf(422f, 606f)

    fun stageFor(level: WalkLevel, game: WalkGame): WalkStage =
        game.stages[if (level == WalkLevel.GREENHOUSE) 0 else 1]

    fun hasLakeStage(game: WalkGame): Boolean =
        game.stages.getOrNull(2)?.kind == "lake"

    fun isComplete(state: WalkState, game: WalkGame): Boolean =
        state.won && state.level == WalkLevel.FOREST &&
            (state.lake == LakePhase.FINISH || !hasLakeStage(game))

    fun startWalk(level: WalkLevel = WalkLevel.GREENHOUSE, game: WalkGame): WalkState =
        WalkState(
            level = level,
            x = stageFor(level, game).spawnX,
            y = 0f,
            velocityY = 0f,
            grounded = true,
            facing = 1,
            moving = false,
            stride = 0f,
            inventory = emptyList(),
            planterInspected = false,
            joyRemaining = 0f,
            won = false,
        )

    fun readStick(offsetX: Float, offsetY: Float, wasUp: Boolean): StickReading {
        val scale = max(1f, hypot(offsetX, offsetY))
        val x = offsetX / scale
        val y = offsetY / scale
        val up = y < (if (wasUp) -0.3f else -0.46f)
        val direction = if (abs(x) < 0.18f) 0f else x
        return StickReading(x = x, y = y, direction = direction, up = up, jump = up && !wasUp)
    }

    fun canInspectPlanter(state: WalkState, game: WalkGame): Boolean {
        val platform = stageFor(state.level, game).platform ?: return false
        return state.level == WalkLevel.GREENHOUSE &&
            !state.planterInspected &&
            !state.won &&
            state.y <= platform.height &&
            state.x > platform.left - 83f &&
            state.x < platform.right + 83f
    }

    fun inspectPlanter(state: WalkState, game: WalkGame): WalkState =
        if (canInspectPlanter(state, game)) state.copy(planterInspected = true) else state

    fun targetIdFor(level: WalkLevel): ItemTargetKind =
        if (level == WalkLevel.GREENHOUSE) ItemTargetKind.DOOR else ItemTargetKind.CAMPFIRE

    fun levelItems(state: WalkState, game: WalkGame): List<WalkItem> {
        val item = stageFor(state.level, game).item ?: return emptyList()
        return if (state.level == WalkLevel.FOREST || state.planterInspected) listOf(item) else emptyList()
    }

    fun applyItem(state: WalkState, itemId: String, target: ItemTargetKind, game: WalkGame): WalkState {
        val stage = stageFor(state.level, game)
        val expectedItem = stage.item?.id ?: return state
        if (state.lake != null || state.won || target != targetIdFor(state.level) || itemId != expectedItem || !state.inventory.contains(itemId)) {
            return state
        }
        return state.copy(
            inventory = state.inventory.filterNot { it == itemId },
            moving = false,
            won = true,
        )
    }

    fun tutorialStep(state: WalkState, game: WalkGame): String? {
        if (state.lake != null) {
            return when (state.lake) {
                LakePhase.SEARCH -> "lake-search"
                LakePhase.CARRY -> "lake-carry"
                LakePhase.CROSS -> "lake-cross"
                LakePhase.FINISH -> null
            }
        }
        val itemId = stageFor(state.level, game).item?.id ?: return null
        if (state.level == WalkLevel.FOREST) {
            if (state.won) return null
            return if (state.inventory.contains(itemId)) "forest-use" else "forest-jump"
        }
        if (state.won) return "next"
        if (state.inventory.contains(itemId)) return "drag"
        if (state.planterInspected) return "jump"
        return if (canInspectPlanter(state, game)) "inspect" else "move"
    }

    fun step(state: WalkState, direction: Float, jump: Boolean, duck: Boolean, dt: Float, game: WalkGame): WalkState {
        if (state.lake != null) {
            return stepLake(state, direction, jump, duck, dt)
        }
        if (state.level == WalkLevel.FOREST && state.won) {
            return if (hasLakeStage(game)) afterFire(state, dt) else state
        }
        return stepWalk(state, direction, jump, dt, game)
    }

    private fun stepWalk(state: WalkState, direction: Float, jump: Boolean, dt: Float, game: WalkGame): WalkState {
        val stage = stageFor(state.level, game)
        val platform = stage.platform
        val target = stage.target ?: return state

        val moving = abs(direction) > 0.01f
        val launching = jump && state.grounded
        if (!moving && !launching && state.grounded && !state.moving) {
            return if (state.joyRemaining > 0f) {
                state.copy(joyRemaining = max(0f, state.joyRemaining - dt))
            } else {
                state
            }
        }

        val velocity = (if (launching) JUMP_SPEED else state.velocityY) - GRAVITY * dt
        val nextY = state.y + velocity * dt
        var x = max(BEAR_RADIUS, min(WORLD_WIDTH - BEAR_RADIUS, state.x + direction * SPEED * dt))
        if (state.level == WalkLevel.GREENHOUSE && !state.won) {
            x = min(x, target.x - BEAR_RADIUS - 16f)
        }

        if (platform != null && max(state.y, nextY) < platform.height) {
            if (state.x <= platform.left - BEAR_RADIUS && x > platform.left - BEAR_RADIUS) {
                x = platform.left - BEAR_RADIUS
            }
            if (state.x >= platform.right + BEAR_RADIUS && x < platform.right + BEAR_RADIUS) {
                x = platform.right + BEAR_RADIUS
            }
        }

        val onPlanter = platform != null &&
            x + BEAR_RADIUS > platform.left &&
            x - BEAR_RADIUS < platform.right &&
            state.y >= platform.height &&
            nextY <= platform.height
        val y = max(if (onPlanter) platform!!.height else 0f, nextY)
        val grounded = onPlanter || y == 0f

        if (state.level == WalkLevel.GREENHOUSE && state.won && x >= target.x - 12f && grounded) {
            return startWalk(WalkLevel.FOREST, game)
        }

        val inventory = state.inventory.toMutableList()
        for (item in if (state.won) emptyList() else levelItems(state, game)) {
            if (inventory.size == 3) break
            if (!inventory.contains(item.id) &&
                abs(x - item.x) < 33f &&
                item.y >= y - 28f &&
                item.y <= y + 67f
            ) {
                inventory.add(item.id)
            }
        }

        return state.copy(
            x = x,
            y = y,
            grounded = grounded,
            inventory = inventory,
            joyRemaining = if (inventory.size > state.inventory.size) 1.15f else max(0f, state.joyRemaining - dt),
            velocityY = if (grounded) 0f else velocity,
            facing = if (moving) (if (direction < 0f) -1 else 1) else state.facing,
            moving = x != state.x,
            stride = if (grounded) state.stride + abs(x - state.x) else state.stride,
        )
    }

    fun enterLake(state: WalkState): WalkState = state.copy(
        lake = LakePhase.SEARCH,
        celebration = null,
        x = 85f,
        y = 0f,
        grounded = true,
        velocityY = 0f,
        inventory = emptyList(),
        won = false,
        moving = false,
        joyRemaining = 0f,
        ducking = false,
    )

    fun plantLake(state: WalkState): WalkState =
        if (state.lake == LakePhase.CARRY) state.copy(inventory = emptyList(), lake = LakePhase.CROSS) else state

    private fun afterFire(state: WalkState, dt: Float): WalkState {
        val remaining = (state.celebration ?: 1.65f) - dt
        if (remaining <= 0f) return enterLake(state)
        val velocity = state.velocityY - GRAVITY * dt
        val y = max(0f, state.y + velocity * dt)
        return state.copy(
            celebration = remaining,
            moving = false,
            y = y,
            grounded = y == 0f,
            velocityY = if (y == 0f) 0f else velocity,
            joyRemaining = remaining,
        )
    }

    private fun stepLake(state: WalkState, dir: Float, jump: Boolean, duck: Boolean, dt: Float): WalkState {
        if (state.lake == LakePhase.FINISH) return state
        if (state.splash > 0f) return state.copy(splash = max(0f, state.splash - dt))

        var joy = max(0f, state.joyRemaining - dt)
        val searching = state.lake == LakePhase.SEARCH
        val maxX = when {
            searching -> 182f
            state.lake == LakePhase.CARRY -> 303f
            else -> 875f
        }
        val moveSpeed = if (duck) 125f else 220f
        val nextX = max(30f, min(maxX, state.x + dir * moveSpeed * dt))
        val moving = nextX != state.x
        val facing = if (abs(dir) > 0.01f) (if (dir < 0f) -1 else 1) else state.facing
        val stride = state.stride + abs(nextX - state.x)

        var lake = state.lake
        var inventory = state.inventory
        if (searching && duck && nextX >= 142f) {
            lake = LakePhase.CARRY
            inventory = listOf("firefly")
            joy = 1f
        }

        val velocity = (if (jump && state.grounded && !duck) 620f else state.velocityY) - GRAVITY * dt
        var nextY = state.y + velocity * dt
        val support = nextX <= 313f || nextX >= 716f || lakePads.any { abs(nextX - it) <= 68f }
        val grounded = support && nextY <= 0f && state.y >= 0f
        if (grounded) nextY = 0f

        if (nextY < -47f) {
            return state.copy(
                x = 265f,
                y = 0f,
                grounded = true,
                moving = false,
                velocityY = 0f,
                splash = 0.55f,
                ducking = false,
            )
        }
        if (nextX >= 798f && grounded) {
            return state.copy(
                x = nextX,
                y = 0f,
                grounded = true,
                velocityY = 0f,
                facing = -1,
                moving = false,
                stride = stride,
                lake = LakePhase.FINISH,
                won = true,
                ducking = false,
                inventory = inventory,
                joyRemaining = joy,
            )
        }

        return state.copy(
            x = nextX,
            y = nextY,
            velocityY = if (grounded) 0f else velocity,
            grounded = grounded,
            facing = facing,
            moving = moving,
            stride = stride,
            lake = lake,
            inventory = inventory,
            joyRemaining = joy,
            ducking = duck,
        )
    }
}
