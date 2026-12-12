package ru.igrolet.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import ru.igrolet.app.model.DraftGame
import ru.igrolet.app.model.ThemeItem
import ru.igrolet.app.model.WalkGame
import ru.igrolet.app.ui.components.FoxMascotCanvas
import ru.igrolet.app.ui.components.FoxMood
import ru.igrolet.app.ui.theme.AssetImage
import ru.igrolet.app.ui.theme.IgroletColors
import ru.igrolet.app.ui.theme.TactileButton

private val HERO_PRESETS = listOf("Котёнок Мурзик", "Космо-мишка", "Отважный лис", "Лисёнок Лёт")
private val LOADER_STEPS = listOf(
    "Надеваю лётные очки — вжух! Собираем две волшебные сцены…",
    "Рассыпаем звёздочки и прячем секретный предмет…",
    "Настраиваем прыжки, подсказки и рюкзак героя…",
)

enum class CreateStep { IDEA, WORKSHOP }

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CreateScreen(
    draft: DraftGame,
    themes: List<ThemeItem>,
    generating: Boolean,
    genError: String?,
    publishNotice: String?,
    publishError: String?,
    heroPreview: WalkGame?,
    step: CreateStep,
    onStepChange: (CreateStep) -> Unit,
    onIdeaChange: (String, String?) -> Unit,
    onGenerate: () -> Unit,
    onPlayDraft: () -> Unit,
    onPreviewHero: (String) -> Unit,
    onAcceptHero: () -> Unit,
    onCancelHero: () -> Unit,
    onPublish: () -> Unit,
    onOpenCatalog: () -> Unit,
    onVoiceInputClick: (() -> Unit)? = null,
) {
    var openHints by remember { mutableStateOf(true) }
    var heroInput by remember { mutableStateOf("") }
    var loaderStepIdx by remember { mutableIntStateOf(0) }
    var genFlightStarted by remember { mutableStateOf(false) }
    var wasIdeaEmpty by remember { mutableStateOf(draft.idea.isBlank()) }
    var nodTrigger by remember { mutableIntStateOf(0) }
    var isNodding by remember { mutableStateOf(false) }

    LaunchedEffect(draft.idea) {
        val nowBlank = draft.idea.isBlank()
        if (nowBlank) {
            wasIdeaEmpty = true
        } else if (wasIdeaEmpty) {
            wasIdeaEmpty = false
            nodTrigger++
        }
    }

    LaunchedEffect(nodTrigger) {
        if (nodTrigger == 0) return@LaunchedEffect
        isNodding = true
        delay(600L)
        isNodding = false
    }

    LaunchedEffect(generating) {
        if (!generating) {
            loaderStepIdx = 0
            genFlightStarted = false
            return@LaunchedEffect
        }
        genFlightStarted = false
        delay(600L)
        genFlightStarted = true
        while (true) {
            delay(1500L)
            loaderStepIdx = (loaderStepIdx + 1) % LOADER_STEPS.size
        }
    }

    val mascotMood = when {
        generating -> if (genFlightStarted) FoxMood.FLIGHT else FoxMood.PONDER
        genError != null -> FoxMood.RETRY
        publishNotice != null -> FoxMood.CELEBRATE
        isNodding -> FoxMood.HEAD_NOD
        else -> FoxMood.HEAD_ONLY
    }

    val mascotSpeech = when {
        genError != null -> "Ой, звёздочка ускользнула! Твоя идея на месте — попробуем ещё раз?"
        step == CreateStep.IDEA -> "Придумай героя и цель — или нажми на любую тему ниже!"
        publishNotice != null -> publishNotice
        else -> "Игра готова! Сначала проверь её, по желанию смени героя и публикуй."
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Step Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (step == CreateStep.WORKSHOP) {
                Text(
                    text = "← Изменить идею",
                    fontWeight = FontWeight.Bold,
                    color = IgroletColors.Ink,
                    modifier = Modifier
                        .clickable { onStepChange(CreateStep.IDEA) }
                        .padding(vertical = 6.dp),
                )
            } else {
                Text("Мастерская", fontWeight = FontWeight.Bold, color = IgroletColors.Muted)
            }

            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                StepBadge("1. Идея", active = step == CreateStep.IDEA)
                StepBadge("2. Мастерская", active = step == CreateStep.WORKSHOP)
            }
        }

        if (generating) {
            Surface(
                shape = RoundedCornerShape(28.dp),
                color = IgroletColors.SpaceIndigo,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    FoxMascotCanvas(
                        mood = if (genFlightStarted) FoxMood.FLIGHT else FoxMood.PONDER,
                        size = 188.dp,
                        preloadMoods = listOf(FoxMood.FLIGHT),
                    )
                    Text(
                        "Лисёнок Лёт собирает игру…",
                        color = Color.White,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    Text(
                        LOADER_STEPS[loaderStepIdx],
                        color = Color(0xFFE2E9FC),
                        fontSize = 14.sp,
                    )
                    LinearProgressIndicator(
                        color = IgroletColors.Lime,
                        trackColor = Color.White.copy(alpha = 0.2f),
                        modifier = Modifier
                            .fillMaxWidth(0.75f)
                            .height(8.dp)
                            .clip(RoundedCornerShape(999.dp)),
                    )
                }
            }
            return@Column
        }

        // Mascot Banner (Head-only avatar + speech bubble)
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            FoxMascotCanvas(
                mood = mascotMood,
                size = 88.dp,
                headOnly = true,
                mirror = true,
                preloadMoods = listOf(FoxMood.HEAD_NOD),
            )
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color.White)
                    .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(18.dp))
                    .padding(12.dp),
            ) {
                Text(mascotSpeech, color = IgroletColors.Ink, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
        }

        if (step == CreateStep.IDEA) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(26.dp))
                    .background(Color.White)
                    .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(26.dp))
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text("Твоя идея", fontSize = 28.sp, fontWeight = FontWeight.ExtraBold, color = IgroletColors.Ink)

                OutlinedTextField(
                    value = draft.idea,
                    onValueChange = { onIdeaChange(it, null) },
                    label = { Text("Опиши игру") },
                    placeholder = { Text("Например, кот ищет пропуск в волшебный сад…") },
                    minLines = 3,
                    maxLines = 5,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (openHints) "✦ Скрыть подсказки тем" else "✦ Помоги придумать",
                        color = IgroletColors.BlueInk,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp,
                        modifier = Modifier
                            .clickable { openHints = !openHints }
                            .padding(vertical = 6.dp),
                    )
                    if (onVoiceInputClick != null) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(IgroletColors.Blue)
                                .border(1.dp, IgroletColors.BlueEdge, RoundedCornerShape(999.dp))
                                .clickable { onVoiceInputClick() }
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                        ) {
                            Text("🎤 Диктовка", color = IgroletColors.BlueInk, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                if (openHints) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        themes.forEach { theme ->
                            val selected = draft.themeId == theme.id
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(if (selected) IgroletColors.SpaceIndigo else IgroletColors.Blue)
                                    .border(
                                        1.dp,
                                        if (selected) IgroletColors.SpaceIndigo else IgroletColors.BlueEdge,
                                        RoundedCornerShape(14.dp),
                                    )
                                    .clickable { onIdeaChange(theme.idea, theme.id) }
                                    .padding(horizontal = 12.dp, vertical = 9.dp),
                            ) {
                                Text(
                                    text = theme.label,
                                    color = if (selected) Color.White else IgroletColors.BlueInk,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                }

                if (genError != null) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(IgroletColors.ErrorBg)
                            .border(1.5.dp, Color(0xFFE07B77), RoundedCornerShape(16.dp))
                            .padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(genError, color = IgroletColors.ErrorInk, fontSize = 13.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "Повторить",
                            color = IgroletColors.Ink,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color.White)
                                .clickable { onGenerate() }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                        )
                    }
                }

                TactileButton(onClick = onGenerate) {
                    Text("✦ Создать игру", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold)
                }

                Text(
                    text = "Открыть текущий черновик («${draft.title}») →",
                    color = IgroletColors.Muted,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    textDecoration = TextDecoration.Underline,
                    modifier = Modifier
                        .align(Alignment.CenterHorizontally)
                        .clickable { onStepChange(CreateStep.WORKSHOP) }
                        .padding(vertical = 6.dp),
                )
            }
        } else {
            // STEP 2: WORKSHOP
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(26.dp))
                    .background(Color.White)
                    .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(26.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                AssetImage(
                    path = draft.game.cover?.image ?: draft.game.stages.firstOrNull()?.background ?: "greenhouse-side-view.jpg",
                    contentDescription = draft.title,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(145.dp)
                        .clip(RoundedCornerShape(18.dp)),
                    contentScale = ContentScale.Crop,
                )
                Text("● Черновик готов", color = Color(0xFF426045), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text(draft.title, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, color = IgroletColors.Ink)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    AssetImage(
                        path = draft.game.hero.neutralFace ?: draft.game.hero.portrait ?: "white-bear-neutral.png",
                        contentDescription = draft.game.hero.name,
                        modifier = Modifier
                            .size(40.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFEEF3E7)),
                        contentScale = ContentScale.Fit,
                    )
                    Text("Герой: ${draft.game.hero.name}", fontSize = 15.sp, fontWeight = FontWeight.Bold)
                }

                TactileButton(onClick = onPlayDraft) {
                    Text("Попробовать игру ▶", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold)
                }
            }

            // Coral Hero Editor
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(26.dp))
                    .background(IgroletColors.Coral)
                    .border(BorderStroke(1.5.dp, IgroletColors.CoralEdge), RoundedCornerShape(26.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("🐾 РЕДАКТОР ГЕРОЯ", color = IgroletColors.CoralInk, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
                Text("Поменять героя", color = IgroletColors.CoralInk, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    HERO_PRESETS.forEach { preset ->
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color.White)
                                .border(1.dp, Color(0xFFF4B7A7), RoundedCornerShape(999.dp))
                                .clickable {
                                    heroInput = preset
                                    onPreviewHero(preset)
                                }
                                .padding(horizontal = 12.dp, vertical = 7.dp),
                        ) {
                            Text(preset, color = IgroletColors.CoralInk, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                OutlinedTextField(
                    value = heroInput,
                    onValueChange = { heroInput = it },
                    placeholder = { Text("Или впиши своё имя героя…") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(14.dp)),
                )

                TactileButton(
                    onClick = { onPreviewHero(heroInput) },
                    fillColor = Color(0xFFE86F52),
                    edgeColor = Color(0xFFC65338),
                    contentColor = Color.White,
                ) {
                    Text("Примерить героя", color = Color.White, fontWeight = FontWeight.ExtraBold)
                }

                if (heroPreview != null) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(18.dp))
                            .background(Color.White)
                            .border(1.5.dp, Color(0xFFF4B7A7), RoundedCornerShape(18.dp))
                            .padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            AssetImage(
                                path = heroPreview.hero.happyPose ?: heroPreview.hero.neutralFace ?: "white-bear-happy.png",
                                contentDescription = heroPreview.hero.name,
                                modifier = Modifier.size(48.dp).clip(RoundedCornerShape(12.dp)),
                                contentScale = ContentScale.Fit,
                            )
                            Column {
                                Text("Новый герой: ${heroPreview.hero.name}", fontWeight = FontWeight.ExtraBold)
                                Text("Оставить в черновике?", color = IgroletColors.Muted, fontSize = 13.sp)
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            TactileButton(
                                onClick = {
                                    onAcceptHero()
                                    heroInput = ""
                                },
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Оставить", fontWeight = FontWeight.ExtraBold)
                            }
                            TactileButton(
                                onClick = onCancelHero,
                                modifier = Modifier.weight(1f),
                                fillColor = Color.White,
                                edgeColor = IgroletColors.LineDepth,
                            ) {
                                Text("Отменить", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }

            // Publish Card
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color.White)
                    .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(24.dp))
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (publishError != null) {
                    Text(publishError, color = IgroletColors.ErrorInk, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                }
                if (publishNotice != null) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(Color(0xFFEEF7E3))
                            .border(1.5.dp, IgroletColors.LimeEdge, RoundedCornerShape(16.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(publishNotice, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                        TactileButton(
                            onClick = onOpenCatalog,
                            fillColor = IgroletColors.Blue,
                            edgeColor = IgroletColors.BlueEdge,
                        ) {
                            Text("Открыть в каталоге →", color = IgroletColors.BlueInk, fontWeight = FontWeight.ExtraBold)
                        }
                    }
                }
                TactileButton(
                    onClick = onPublish,
                    fillColor = IgroletColors.SpaceIndigo,
                    edgeColor = IgroletColors.SpaceDark,
                    contentColor = Color.White,
                ) {
                    Text("Опубликовать игру в каталог", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                }
            }
        }
    }
}

@Composable
private fun StepBadge(text: String, active: Boolean) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(if (active) IgroletColors.SpaceIndigo else Color(0xFFE8ECE0))
            .padding(horizontal = 12.dp, vertical = 5.dp),
    ) {
        Text(
            text = text,
            color = if (active) Color.White else IgroletColors.Muted,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
        )
    }
}
