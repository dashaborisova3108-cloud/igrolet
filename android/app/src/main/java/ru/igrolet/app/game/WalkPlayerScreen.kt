package ru.igrolet.app.game

import android.app.Activity
import android.content.pm.ActivityInfo
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ru.igrolet.app.model.WalkGame
import ru.igrolet.app.ui.theme.IgroletColors
import ru.igrolet.app.ui.theme.TactileButton
import ru.igrolet.app.ui.theme.rememberAssetImage
import kotlin.math.floor
import kotlin.math.roundToInt

private data class ItemDrag(val itemId: String, val position: Offset)

private const val TARGET_WIDTH = 120f
private const val TARGET_HEIGHT = 170f
private val walkingFrames = listOf(1, 0, 2, 0)

@Composable
fun WalkPlayerScreen(
    game: WalkGame,
    title: String,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    DisposableEffect(Unit) {
        val activity = context as? Activity
        val previous = activity?.requestedOrientation ?: ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        onDispose {
            activity?.requestedOrientation = previous
        }
    }

    var state by remember(game) { mutableStateOf(WalkGameEngine.startWalk(WalkLevel.GREENHOUSE, game)) }
    var selectedItemId by remember(game) { mutableStateOf<String?>(null) }
    var itemDrag by remember(game) { mutableStateOf<ItemDrag?>(null) }
    var targetBounds by remember { mutableStateOf<Rect?>(null) }
    var screenOrigin by remember { mutableStateOf(Offset.Zero) }
    var stickUi by remember { mutableStateOf(Offset.Zero) }
    val stickInputRef = remember { object { var dir = 0f; var jump = false; var duck = false; var wasUp = false } }

    LaunchedEffect(game) {
        var lastMs = 0L
        while (true) {
            withFrameMillis { ms ->
                if (lastMs != 0L) {
                    val dt = ((ms - lastMs).coerceAtMost(50L)) / 1000f
                    val next = WalkGameEngine.step(
                        state = state,
                        direction = stickInputRef.dir,
                        jump = stickInputRef.jump,
                        duck = stickInputRef.duck,
                        dt = dt,
                        game = game,
                    )
                    stickInputRef.jump = false
                    state = next
                }
                lastMs = ms
            }
        }
    }

    fun useItem(itemId: String) {
        state = WalkGameEngine.applyItem(state, itemId, WalkGameEngine.targetIdFor(state.level), game)
        selectedItemId = null
    }

    val isLake = state.lake != null
    val inFinale = WalkGameEngine.isComplete(state, game)
    val stage = WalkGameEngine.stageFor(state.level, game)
    val bgPath = if (isLake) "moon-lake.png" else stage.background
    val bgBitmap = rememberAssetImage(bgPath)
    val bearWalkBmp = rememberAssetImage(game.hero.walkSheet)
    val bearHappyBmp = rememberAssetImage(game.hero.happyPose)
    val bearNeutralBmp = rememberAssetImage(game.hero.neutralFace)
    val builtInBear = game.hero.walkSheet == "/quest-art/white-bear-walk.png"
    val bearCrouchBmp = rememberAssetImage(game.hero.crouchPose ?: if (builtInBear) "white-bear-crouch.webp" else null)
    val planterBmp = rememberAssetImage(stage.platform?.image)
    val closedTargetBmp = rememberAssetImage(stage.target?.closedImage)
    val openTargetBmp = rememberAssetImage(stage.target?.openImage)
    val lilyBmp = rememberAssetImage("lake-lily.png")

    val currentItems = WalkGameEngine.levelItems(state, game)
    val itemBitmaps = currentItems.associate { it.id to rememberAssetImage(it.image) }
    val fireflyBmp = rememberAssetImage("forest-spark.png")
    val dragBitmap = itemBitmaps[itemDrag?.itemId]

    val tipText = when (WalkGameEngine.tutorialStep(state, game)) {
        "move" -> stage.messages?.start ?: "Подойди к кадке"
        "inspect" -> stage.messages?.inspectTip ?: "Нажми «Осмотреть»"
        "jump" -> stage.messages?.revealed ?: stage.messages?.collectTip ?: "Прыгни за предметом"
        "drag" -> stage.messages?.applyTip ?: "Нажми на предмет в рюкзаке и на цель"
        "next" -> stage.messages?.exitTip ?: "Иди в открытую дверь!"
        "forest-jump" -> stage.messages?.collectTip ?: "Прыгни за огоньком"
        "forest-use" -> stage.messages?.applyTip ?: "Нажми на огонёк и на костёр"
        "lake-search" -> "Подойди к кусту слева и потяни джойстик вниз"
        "lake-carry" -> "Нажми «Посадить светлячка» у берега"
        "lake-cross" -> "Прыгай по кувшинкам на другой берег!"
        else -> stage.messages?.completed ?: "Молодец!"
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF141B2D))
            .onGloballyPositioned { screenOrigin = it.positionInRoot() },
    ) {
        // 1. 960x480 2D World Canvas
        BoxWithConstraints(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center,
        ) {
            val worldAspect = 2f // 960 / 480
            val containerW = constraints.maxWidth.toFloat()
            val containerH = constraints.maxHeight.toFloat()
            val drawW = if (containerW / containerH > worldAspect) containerH * worldAspect else containerW
            val drawH = drawW / worldAspect
            val density = LocalDensity.current
            val widthDp = with(density) { drawW.toDp() }
            val heightDp = with(density) { drawH.toDp() }

            Box(
                modifier = Modifier
                    .size(widthDp, heightDp)
                    .clip(RoundedCornerShape(12.dp)),
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val sx = size.width / WalkGameEngine.WORLD_WIDTH
                    val sy = size.height / WalkGameEngine.WORLD_HEIGHT
                    val floorFromBottom = if (isLake) 82f else (WalkGameEngine.WORLD_HEIGHT - stage.floorY)
                    val floorY = size.height - floorFromBottom * sy

                    // Background
                    bgBitmap?.let { bmp ->
                        drawImage(
                            image = bmp,
                            dstOffset = IntOffset.Zero,
                            dstSize = IntSize(size.width.roundToInt(), size.height.roundToInt()),
                        )
                    }

                    if (isLake) {
                        // Lily pads
                        lilyBmp?.let { lily ->
                            for (padX in WalkGameEngine.lakePads) {
                                val pw = (130f * sx).roundToInt()
                                val ph = (44f * sy).roundToInt()
                                drawImage(
                                    image = lily,
                                    dstOffset = IntOffset((padX * sx - pw / 2f).roundToInt(), (floorY - ph * 0.4f).roundToInt()),
                                    dstSize = IntSize(pw, ph),
                                )
                            }
                        }
                    } else {
                        // Platform (planter)
                        stage.platform?.let { plat ->
                            val left = plat.left * sx
                            val right = plat.right * sx
                            val h = plat.height * sy
                            planterBmp?.let { pb ->
                                drawImage(
                                    image = pb,
                                    dstOffset = IntOffset(left.roundToInt(), (floorY - h).roundToInt()),
                                    dstSize = IntSize((right - left).roundToInt(), h.roundToInt()),
                                )
                            }
                        }

                        // Target (Door or Campfire)
                        stage.target?.let { target ->
                            val tx = target.x * sx
                            val targetBmp = if (state.won) openTargetBmp else closedTargetBmp
                            if (targetBmp != null) {
                                val tw = (TARGET_WIDTH * sx).roundToInt()
                                val th = (TARGET_HEIGHT * sy).roundToInt()
                                drawImage(
                                    image = targetBmp,
                                    dstOffset = IntOffset((tx - tw / 2f).roundToInt(), (floorY - th).roundToInt()),
                                    dstSize = IntSize(tw, th),
                                )
                            } else {
                                // Campfire / flowerbed glow
                                val fireColor = if (state.won) Color(0xFFFFA834) else Color(0xFF6C5544)
                                drawCircle(
                                    color = fireColor,
                                    radius = if (state.won) 34f * sx else 22f * sx,
                                    center = Offset(tx, floorY - 14f * sy),
                                )
                                if (state.won) {
                                    drawCircle(
                                        color = Color(0xFFFFEE77),
                                        radius = 18f * sx,
                                        center = Offset(tx, floorY - 22f * sy),
                                    )
                                }
                            }
                        }

                        // Collectible items on map
                        if (!state.won) {
                            for (item in currentItems) {
                                if (!state.inventory.contains(item.id)) {
                                    val ib = itemBitmaps[item.id]
                                    val ix = item.x * sx
                                    val iy = floorY - item.y * sy
                                    if (ib != null) {
                                        val iw = (52f * sx).roundToInt()
                                        val ih = (52f * sy).roundToInt()
                                        drawImage(
                                            image = ib,
                                            dstOffset = IntOffset((ix - iw / 2f).roundToInt(), (iy - ih).roundToInt()),
                                            dstSize = IntSize(iw, ih),
                                        )
                                    } else {
                                        drawCircle(IgroletColors.Lime, radius = 16f * sx, center = Offset(ix, iy - 16f * sy))
                                    }
                                }
                            }
                        }
                    }

                    // Bear / Hero Sprite
                    val bearX = state.x * sx
                    val bearBottomY = floorY - state.y * sy
                    val bw = (132f * sx).roundToInt()
                    val bh = (132f * sy).roundToInt()
                    val showHappy = state.joyRemaining > 0f || (state.won && state.level == WalkLevel.FOREST) || state.lake == LakePhase.FINISH

                    withTransform({
                        if (state.facing < 0) {
                            scale(-1f, 1f, pivot = Offset(bearX, bearBottomY - bh / 2f))
                        }
                    }) {
                        when {
                            state.ducking && bearCrouchBmp != null -> {
                                drawImage(
                                    image = bearCrouchBmp,
                                    dstOffset = IntOffset((bearX - bw / 2f).roundToInt(), (bearBottomY - bh * 0.78f).roundToInt()),
                                    dstSize = IntSize(bw, (bh * 0.78f).roundToInt()),
                                )
                            }
                            showHappy && bearHappyBmp != null -> {
                                drawImage(
                                    image = bearHappyBmp,
                                    dstOffset = IntOffset((bearX - bw / 2f).roundToInt(), (bearBottomY - bh).roundToInt()),
                                    dstSize = IntSize(bw, bh),
                                )
                            }
                            bearWalkBmp != null -> {
                                val frame = when {
                                    !state.grounded -> 3
                                    state.moving -> walkingFrames[floor(state.stride / 32f).toInt() % walkingFrames.size]
                                    else -> 0
                                }
                                val frameWidth = bearWalkBmp.width / 2
                                val frameHeight = bearWalkBmp.height / 2
                                val source = IntOffset(frame % 2 * frameWidth, frame / 2 * frameHeight)
                                val sourceSize = IntSize(frameWidth, frameHeight)
                                val destination = IntOffset((bearX - bw / 2f).roundToInt(), (bearBottomY - bh).roundToInt())
                                val destinationSize = IntSize(bw, bh)
                                drawImage(bearWalkBmp, source, sourceSize, destination, destinationSize)
                                if (builtInBear && bearNeutralBmp != null &&
                                    bearNeutralBmp.width == bearWalkBmp.width && bearNeutralBmp.height == bearWalkBmp.height
                                ) {
                                    // The neutral sheet contains a soft halo. Only paint the mouth over the base frame.
                                    clipRect(
                                        left = destination.x + bw * 0.60f,
                                        top = destination.y + bh * 0.26f,
                                        right = destination.x + bw * 0.73f,
                                        bottom = destination.y + bh * 0.35f,
                                    ) {
                                        drawImage(bearNeutralBmp, source, sourceSize, destination, destinationSize)
                                    }
                                }
                            }
                        }
                    }
                }

                val target = stage.target
                if (!isLake && target != null && !state.won) {
                    Box(
                        modifier = Modifier
                            .offset {
                                IntOffset(
                                    ((target.x - TARGET_WIDTH / 2f) * drawW / WalkGameEngine.WORLD_WIDTH).roundToInt(),
                                    ((stage.floorY - TARGET_HEIGHT) * drawH / WalkGameEngine.WORLD_HEIGHT).roundToInt(),
                                )
                            }
                            .size(widthDp * (TARGET_WIDTH / WalkGameEngine.WORLD_WIDTH), heightDp * (TARGET_HEIGHT / WalkGameEngine.WORLD_HEIGHT))
                            .onGloballyPositioned { targetBounds = it.boundsInRoot() }
                            .then(
                                if (itemDrag != null || selectedItemId != null) {
                                    Modifier.border(2.dp, Color(0xFFFFE7A8), RoundedCornerShape(14.dp))
                                } else Modifier,
                            )
                            .semantics { contentDescription = target.closedLabel }
                            .clickable(enabled = selectedItemId != null) { selectedItemId?.let(::useItem) },
                    )
                }
            }
        }

        // 2. Top HUD: Back, Title, Restart, Backpack
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0xCC1E273D))
                        .border(1.dp, Color.White.copy(alpha = 0.25f), RoundedCornerShape(999.dp))
                        .clickable { onBack() }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    Text("← Назад", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0xCC1E273D))
                        .border(1.dp, Color.White.copy(alpha = 0.25f), RoundedCornerShape(999.dp))
                        .clickable {
                            state = WalkGameEngine.startWalk(WalkLevel.GREENHOUSE, game)
                            selectedItemId = null
                            itemDrag = null
                        }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Text("Заново", color = Color.White, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                }
            }

            // Backpack 3 slots
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color(0xCC1E273D))
                    .border(1.dp, Color.White.copy(alpha = 0.2f), RoundedCornerShape(16.dp))
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Рюкзак", color = Color.White.copy(alpha = 0.8f), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                for (slot in 0..2) {
                    val itemId = state.inventory.getOrNull(slot)
                    val selected = itemId != null && selectedItemId == itemId
                    var slotOrigin by remember { mutableStateOf(Offset.Zero) }
                    val itemObj = currentItems.find { it.id == itemId }
                    val slotBmp = rememberAssetImage(itemObj?.image ?: if (itemId == "firefly") "forest-spark.png" else null)

                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (selected) IgroletColors.Lime else Color(0xFF2B3654))
                            .border(
                                width = if (selected) 2.dp else 1.dp,
                                color = if (selected) Color.White else Color.White.copy(alpha = 0.2f),
                                shape = RoundedCornerShape(10.dp),
                            )
                            .onGloballyPositioned { slotOrigin = it.positionInRoot() }
                            .pointerInput(itemId, isLake) {
                                if (itemId == null || isLake) return@pointerInput
                                detectDragGestures(
                                    onDragStart = { start ->
                                        selectedItemId = null
                                        itemDrag = ItemDrag(itemId, slotOrigin + start)
                                    },
                                    onDragEnd = {
                                        val position = itemDrag?.position
                                        if (position != null && targetBounds?.contains(position) == true) useItem(itemId)
                                        itemDrag = null
                                    },
                                    onDragCancel = { itemDrag = null },
                                ) { change, _ ->
                                    change.consume()
                                    itemDrag = ItemDrag(itemId, slotOrigin + change.position)
                                }
                            }
                            .clickable(enabled = itemId != null) {
                                selectedItemId = if (selectedItemId == itemId) null else itemId
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        if (slotBmp != null) {
                            Image(
                                bitmap = slotBmp,
                                contentDescription = itemObj?.name ?: "Предмет",
                                modifier = Modifier.size(28.dp),
                                contentScale = ContentScale.Fit,
                            )
                        } else if (itemId == "firefly" && fireflyBmp != null) {
                            Image(bitmap = fireflyBmp, contentDescription = "Светлячок", modifier = Modifier.size(28.dp))
                        }
                    }
                }
            }
        }

        // 3. Bottom Controls: Virtual Joystick (left) + Tutorial Tip (center) + Context Action (right)
        Row(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Bottom,
        ) {
            // Virtual Joystick
            Box(
                modifier = Modifier
                    .size(104.dp)
                    .clip(CircleShape)
                    .background(Color(0x881E273D))
                    .border(2.dp, Color.White.copy(alpha = 0.35f), CircleShape)
                    .pointerInput(Unit) {
                        detectDragGestures(
                            onDragEnd = {
                                stickUi = Offset.Zero
                                stickInputRef.dir = 0f
                                stickInputRef.duck = false
                                stickInputRef.wasUp = false
                            },
                            onDragCancel = {
                                stickUi = Offset.Zero
                                stickInputRef.dir = 0f
                                stickInputRef.duck = false
                                stickInputRef.wasUp = false
                            },
                        ) { change, dragAmount ->
                            change.consume()
                            val next = Offset(
                                (stickUi.x + dragAmount.x).coerceIn(-36f, 36f),
                                (stickUi.y + dragAmount.y).coerceIn(-36f, 36f),
                            )
                            stickUi = next
                            val reading = WalkGameEngine.readStick(next.x / 30f, next.y / 30f, stickInputRef.wasUp)
                            stickInputRef.wasUp = reading.up
                            stickInputRef.dir = reading.direction
                            if (reading.jump) stickInputRef.jump = true
                            stickInputRef.duck = reading.y > 0.55f
                        }
                    },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .offset { IntOffset(stickUi.x.roundToInt(), stickUi.y.roundToInt()) }
                        .size(44.dp)
                        .clip(CircleShape)
                        .background(IgroletColors.Lime)
                        .border(2.dp, IgroletColors.Ink, CircleShape),
                )
            }

            // Tip Pill
            Box(
                modifier = Modifier
                    .weight(1f)
                    .padding(horizontal = 12.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(Color(0xD91E273D))
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = if (state.won && state.level == WalkLevel.FOREST && !WalkGameEngine.hasLakeStage(game)) {
                        "Победа! $title пройден!"
                    } else if (state.lake == LakePhase.FINISH) {
                        "Ура! Квест пройден до конца!"
                    } else {
                        tipText
                    },
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                )
            }

            // Action / Jump Buttons
            Column(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalAlignment = Alignment.End,
            ) {
                if (WalkGameEngine.canInspectPlanter(state, game)) {
                    TactileButton(
                        onClick = { state = WalkGameEngine.inspectPlanter(state, game) },
                        modifier = Modifier.size(width = 164.dp, height = 46.dp),
                    ) {
                        Text(stage.platform?.inspectLabel ?: "Осмотреть", fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                    }
                } else if (!isLake && !state.won && selectedItemId != null) {
                    TactileButton(
                        onClick = { selectedItemId?.let(::useItem) },
                        modifier = Modifier.size(width = 172.dp, height = 46.dp),
                    ) {
                        Text(stage.target?.actionLabel ?: "Применить", fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                    }
                } else if (state.lake == LakePhase.CARRY) {
                    TactileButton(
                        onClick = { state = WalkGameEngine.plantLake(state) },
                        modifier = Modifier.size(width = 172.dp, height = 46.dp),
                    ) {
                        Text("Посадить светлячка", fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                    }
                } else if (inFinale) {
                    TactileButton(
                        onClick = onBack,
                        modifier = Modifier.size(width = 154.dp, height = 46.dp),
                    ) {
                        Text("В мастерскую", fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                    }
                } else {
                    TactileButton(
                        onClick = { stickInputRef.jump = true },
                        fillColor = IgroletColors.Blue,
                        edgeColor = IgroletColors.BlueEdge,
                        contentColor = IgroletColors.BlueInk,
                        modifier = Modifier.size(width = 110.dp, height = 48.dp),
                    ) {
                        Text("Прыжок ↑", color = IgroletColors.BlueInk, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                    }
                }
            }
        }
        val drag = itemDrag
        if (drag != null && dragBitmap != null) {
            val dragSize = 46.dp
            val half = with(LocalDensity.current) { dragSize.toPx() / 2f }
            Image(
                bitmap = dragBitmap,
                contentDescription = null,
                modifier = Modifier
                    .offset {
                        val position = drag.position - screenOrigin
                        IntOffset((position.x - half).roundToInt(), (position.y - half).roundToInt())
                    }
                    .size(dragSize),
                contentScale = ContentScale.Fit,
            )
        }
    }
}
