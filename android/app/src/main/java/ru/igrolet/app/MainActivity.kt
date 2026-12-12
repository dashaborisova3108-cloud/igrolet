package ru.igrolet.app

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.speech.RecognizerIntent
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import ru.igrolet.app.data.ContentSafety
import ru.igrolet.app.data.IgroletRepository
import ru.igrolet.app.game.WalkPlayerScreen
import ru.igrolet.app.model.WalkGame
import ru.igrolet.app.ui.screens.CatalogScreen
import ru.igrolet.app.ui.screens.CreateScreen
import ru.igrolet.app.ui.screens.CreateStep
import ru.igrolet.app.ui.screens.HomeScreen
import ru.igrolet.app.ui.theme.IgroletColors
import ru.igrolet.app.ui.theme.IgroletTheme
import ru.igrolet.app.ui.theme.TactileButton
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.delay
import java.time.Instant
import ru.igrolet.app.ui.components.FoxMascotCanvas
import ru.igrolet.app.ui.components.FoxMood

enum class AppTab { HOME, CREATE, CATALOG }

data class ActivePlaySession(
    val game: WalkGame,
    val title: String,
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val repo = IgroletRepository(applicationContext)
        setContent {
            IgroletTheme {
                IgroletApp(repo = repo)
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun IgroletApp(repo: IgroletRepository) {
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)

    var tab by remember { mutableStateOf(AppTab.HOME) }
    var createStep by remember { mutableStateOf(CreateStep.IDEA) }
    var nickname by remember { mutableStateOf(repo.loadNickname()) }
    var serverUrl by remember { mutableStateOf(repo.loadServerUrl()) }
    var profileDialogOpen by remember { mutableStateOf(false) }
    var devServerDialogOpen by remember { mutableStateOf(false) }
    var showSplash by remember { mutableStateOf(true) }
    var showOnboarding by remember { mutableStateOf(!repo.isOnboardingDone()) }

    LaunchedEffect(showSplash) {
        if (showSplash) {
            delay(2400L)
            showSplash = false
        }
    }

    var draft by remember { mutableStateOf(repo.loadDraft()) }
    var generating by remember { mutableStateOf(false) }
    var genError by remember { mutableStateOf<String?>(null) }
    var heroPreview by remember { mutableStateOf<WalkGame?>(null) }
    var publishNotice by remember { mutableStateOf<String?>(null) }
    var publishError by remember { mutableStateOf<String?>(null) }

    var catalog by remember { mutableStateOf(repo.loadCatalog()) }
    var selectedThemeId by remember { mutableStateOf<String?>(null) }
    var playSession by remember { mutableStateOf<ActivePlaySession?>(null) }

    val voiceLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                val updated = draft.copy(idea = spoken, themeId = null, updatedAt = Instant.now().toString())
                draft = updated
                repo.saveDraft(updated)
            }
        }
    }

    if (playSession != null) {
        WalkPlayerScreen(
            game = playSession!!.game,
            title = playSession!!.title,
            onBack = { playSession = null },
        )
        return
    }

    Box(modifier = Modifier.fillMaxSize()) {
        ModalNavigationDrawer(
            drawerState = drawerState,
            gesturesEnabled = tab == AppTab.CATALOG && !showSplash && !showOnboarding,
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = IgroletColors.PaperBg,
                modifier = Modifier.width(280.dp),
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text("Темы игр", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = IgroletColors.Ink)
                    DrawerThemeItem("Все темы", selected = selectedThemeId == null) {
                        selectedThemeId = null
                        scope.launch { drawerState.close() }
                    }
                    repo.themes.forEach { theme ->
                        DrawerThemeItem(theme.label, selected = selectedThemeId == theme.id) {
                            selectedThemeId = theme.id
                            scope.launch { drawerState.close() }
                        }
                    }
                }
            }
        },
    ) {
        Scaffold(
            containerColor = IgroletColors.PaperBg,
            topBar = {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.combinedClickable(
                            onClick = { tab = AppTab.HOME },
                            onLongClick = { devServerDialogOpen = true },
                        ),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(IgroletColors.Ink),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text("✦", color = IgroletColors.Lime, fontSize = 20.sp)
                        }
                        Text("Игролёт", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = IgroletColors.Ink)
                    }

                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(Color.White)
                            .border(1.5.dp, IgroletColors.Line, RoundedCornerShape(999.dp))
                            .clickable { profileDialogOpen = true }
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = if (nickname.isNotBlank()) "@$nickname" else "Войти",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = IgroletColors.Ink,
                        )
                    }
                }
            },
            bottomBar = {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                        .clip(RoundedCornerShape(22.dp))
                        .background(Color.White)
                        .border(BorderStroke(1.5.dp, IgroletColors.LineDepth), RoundedCornerShape(22.dp))
                        .padding(6.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    BottomTabButton("⌂", "Главная", selected = tab == AppTab.HOME, Modifier.weight(1f)) {
                        tab = AppTab.HOME
                    }
                    BottomTabButton("✦", "Создать", selected = tab == AppTab.CREATE, Modifier.weight(1f)) {
                        tab = AppTab.CREATE
                    }
                    BottomTabButton("▦", "Каталог", selected = tab == AppTab.CATALOG, Modifier.weight(1f)) {
                        tab = AppTab.CATALOG
                        scope.launch { catalog = repo.syncCatalogFromServer() }
                    }
                }
            },
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                when (tab) {
                    AppTab.HOME -> HomeScreen(
                        onCreateClick = {
                            createStep = CreateStep.IDEA
                            tab = AppTab.CREATE
                        },
                        onCatalogClick = {
                            tab = AppTab.CATALOG
                            scope.launch { catalog = repo.syncCatalogFromServer() }
                        },
                        onPlayDemoClick = {
                            playSession = ActivePlaySession(game = repo.demoWalk, title = "Тропа светлячка")
                        },
                    )

                    AppTab.CREATE -> CreateScreen(
                        draft = draft,
                        themes = repo.themes,
                        generating = generating,
                        genError = genError,
                        publishNotice = publishNotice,
                        publishError = publishError,
                        heroPreview = heroPreview,
                        step = createStep,
                        onStepChange = { createStep = it },
                        onIdeaChange = { idea, themeId ->
                            genError = null
                            publishNotice = null
                            publishError = null
                            val next = draft.copy(idea = idea, themeId = themeId, updatedAt = Instant.now().toString())
                            draft = next
                            repo.saveDraft(next)
                        },
                        onGenerate = {
                            val cleanIdea = draft.idea.trim()
                            if (cleanIdea.isEmpty()) {
                                genError = "Сначала напиши идею или выбери подсказку."
                                return@CreateScreen
                            }
                            generating = true
                            genError = null
                            publishNotice = null
                            publishError = null
                            heroPreview = null
                            scope.launch {
                                runCatching { repo.generateGame(cleanIdea, draft.themeId) }
                                    .onSuccess { res ->
                                        val next = draft.copy(
                                            templateId = res.templateId ?: "walk-v1",
                                            title = res.game.stages.firstOrNull()?.title ?: "Моя игра",
                                            game = res.game,
                                            updatedAt = Instant.now().toString(),
                                        )
                                        draft = next
                                        repo.saveDraft(next)
                                        createStep = CreateStep.WORKSHOP
                                    }
                                    .onFailure { err ->
                                        genError = err.message ?: "Не получилось создать игру. Попробуй ещё раз."
                                    }
                                generating = false
                            }
                        },
                        onPlayDraft = {
                            playSession = ActivePlaySession(game = draft.game, title = draft.title)
                        },
                        onPreviewHero = { input ->
                            if (input.isNotBlank()) {
                                heroPreview = repo.previewHeroName(draft.game, input)
                            }
                        },
                        onAcceptHero = {
                            val preview = heroPreview ?: return@CreateScreen
                            val next = draft.copy(game = preview, updatedAt = Instant.now().toString())
                            draft = next
                            repo.saveDraft(next)
                            heroPreview = null
                        },
                        onCancelHero = { heroPreview = null },
                        onPublish = {
                            publishNotice = null
                            publishError = null
                            if (nickname.isBlank()) {
                                profileDialogOpen = true
                                return@CreateScreen
                            }
                            val safety = ContentSafety.check("${draft.title} ${draft.idea} ${draft.game.hero.name}")
                            if (safety != null) {
                                publishError = safety
                                return@CreateScreen
                            }
                            scope.launch {
                                val published = repo.publishGame(draft, nickname)
                                val nextList = listOf(published) + catalog
                                catalog = nextList
                                repo.saveCatalog(nextList)
                                publishNotice = "Ура! Игра опубликована и уже ждёт друзей в каталоге."
                            }
                        },
                        onOpenCatalog = {
                            tab = AppTab.CATALOG
                            scope.launch { catalog = repo.syncCatalogFromServer() }
                        },
                        onVoiceInputClick = {
                            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU")
                                putExtra(RecognizerIntent.EXTRA_PROMPT, "Расскажи идею своей игры!")
                            }
                            runCatching { voiceLauncher.launch(intent) }
                        },
                    )

                    AppTab.CATALOG -> CatalogScreen(
                        games = catalog,
                        themes = repo.themes,
                        selectedThemeId = selectedThemeId,
                        onSelectTheme = { selectedThemeId = it },
                        onOpenDrawer = { scope.launch { drawerState.open() } },
                        onRefreshCatalog = { scope.launch { catalog = repo.syncCatalogFromServer() } },
                        onPlayGame = { item ->
                            playSession = ActivePlaySession(game = item.game, title = item.title)
                        },
                    )
                }
            }
        }
    }

    if (profileDialogOpen) {
        NicknameMentorDialog(
            initialNickname = nickname,
            onDismiss = { profileDialogOpen = false },
            onSave = { newNick ->
                nickname = newNick
                repo.saveNickname(newNick)
                profileDialogOpen = false
            },
        )
    }

        if (devServerDialogOpen) {
            DevServerDialog(
                initialServerUrl = serverUrl,
                onDismiss = { devServerDialogOpen = false },
                onSave = { newUrl ->
                    serverUrl = newUrl
                    repo.saveServerUrl(newUrl)
                    devServerDialogOpen = false
                },
                onReplayOnboarding = {
                    repo.setOnboardingDone(false)
                    devServerDialogOpen = false
                    tab = AppTab.HOME
                    showSplash = true
                    showOnboarding = true
                },
            )
        }

        AnimatedVisibility(
            visible = !showSplash && showOnboarding,
            enter = fadeIn(tween(260)) + slideInVertically(tween(320)) { it / 3 },
            exit = fadeOut(tween(220)),
        ) {
            OnboardingOverlay(
                initialNickname = nickname,
                onStepTabChange = { targetTab ->
                    tab = targetTab
                    if (targetTab == AppTab.CREATE) {
                        createStep = CreateStep.IDEA
                    }
                },
                onComplete = { chosenNick ->
                    if (!chosenNick.isNullOrBlank()) {
                        nickname = chosenNick
                        repo.saveNickname(chosenNick)
                    }
                    repo.setOnboardingDone(true)
                    tab = AppTab.HOME
                    showOnboarding = false
                },
            )
        }

        AnimatedVisibility(
            visible = showSplash,
            enter = fadeIn(tween(150)),
            exit = fadeOut(tween(420)),
        ) {
            SplashScreenOverlay(onSkip = { showSplash = false })
        }
    }
}

@Composable
private fun BottomTabButton(
    icon: String,
    label: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(if (selected) IgroletColors.Lime else Color.Transparent)
            .clickable { onClick() }
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(icon, fontSize = 16.sp, color = if (selected) IgroletColors.Ink else IgroletColors.Muted)
        Text(
            label,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = if (selected) IgroletColors.Ink else IgroletColors.Muted,
        )
    }
}

@Composable
private fun DrawerThemeItem(label: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) IgroletColors.Blue else Color.White)
            .border(1.5.dp, if (selected) IgroletColors.BlueEdge else IgroletColors.Line, RoundedCornerShape(14.dp))
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Text(
            label,
            color = if (selected) IgroletColors.BlueInk else IgroletColors.Ink,
            fontWeight = FontWeight.Bold,
        )
    }
}

@Composable
private fun NicknameMentorDialog(
    initialNickname: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit,
) {
    var nick by remember { mutableStateOf(initialNickname) }
    var error by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss) {
        AnimatedVisibility(
            visible = true,
            enter = fadeIn() + slideInVertically { it / 2 },
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(28.dp))
                    .background(Color.White)
                    .border(BorderStroke(2.dp, IgroletColors.SpaceIndigo), RoundedCornerShape(28.dp))
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                FoxMascotCanvas(mood = FoxMood.HEAD_ONLY, size = 112.dp, headOnly = true)
                Text(
                    "Привет! Как тебя звать?",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = IgroletColors.Ink,
                )
                Text(
                    "Придумай классный игровой никнейм — почта и телефон не нужны!",
                    fontSize = 14.sp,
                    color = IgroletColors.Muted,
                )
                OutlinedTextField(
                    value = nick,
                    onValueChange = { nick = it; error = null },
                    label = { Text("Твой никнейм") },
                    placeholder = { Text("Например, ЛётчикМакс") },
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (error != null) {
                    Text(error!!, color = IgroletColors.ErrorInk, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
                TactileButton(
                    onClick = {
                        val trimmed = nick.trim()
                        if (trimmed.length !in 2..20) {
                            error = "Придумай никнейм от 2 до 20 символов."
                            return@TactileButton
                        }
                        val safety = ContentSafety.check(trimmed)
                        if (safety != null) {
                            error = safety
                            return@TactileButton
                        }
                        onSave(trimmed)
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Поехали! ✦", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                }
                Text(
                    "Позже",
                    color = IgroletColors.Muted,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clickable { onDismiss() }
                        .padding(vertical = 4.dp),
                )
            }
        }
    }
}

@Composable
private fun DevServerDialog(
    initialServerUrl: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit,
    onReplayOnboarding: () -> Unit,
) {
    var url by remember { mutableStateOf(initialServerUrl) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = { Text("Адрес сервера (тест)", fontWeight = FontWeight.ExtraBold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Служебная настройка для команды. Оставь пустым для автономного режима или впиши адрес сервера (например, http://192.168.0.177:3001 или https://...).",
                    fontSize = 13.sp,
                    color = IgroletColors.Muted,
                )
                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("URL сервера") },
                    placeholder = { Text("http://192.168.0.177:3001") },
                    singleLine = true,
                )
                Text(
                    "Показать заставку и обучение ещё раз",
                    color = IgroletColors.BlueInk,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clickable { onReplayOnboarding() }
                        .padding(top = 6.dp),
                )
            }
        },
        confirmButton = {
            TactileButton(onClick = { onSave(url.trim()) }, modifier = Modifier.width(130.dp)) {
                Text("Сохранить", fontWeight = FontWeight.ExtraBold)
            }
        },
        dismissButton = {
            Text("Закрыть", fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onDismiss() }.padding(12.dp))
        },
    )
}

@Composable
private fun SplashScreenOverlay(onSkip: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(Color(0xFF333B6D), IgroletColors.SpaceIndigo, Color(0xFF1D2240)),
                ),
            )
            .clickable { onSkip() }
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            "✦",
            color = IgroletColors.Lime.copy(alpha = 0.7f),
            fontSize = 22.sp,
            modifier = Modifier.align(Alignment.TopStart).padding(top = 48.dp, start = 24.dp),
        )
        Text(
            "✧",
            color = Color(0xFFDFF1FF).copy(alpha = 0.75f),
            fontSize = 18.sp,
            modifier = Modifier.align(Alignment.TopEnd).padding(top = 96.dp, end = 34.dp),
        )
        Text(
            "✦",
            color = Color(0xFFFFE9A8).copy(alpha = 0.7f),
            fontSize = 16.sp,
            modifier = Modifier.align(Alignment.BottomStart).padding(bottom = 86.dp, start = 40.dp),
        )

        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            FoxMascotCanvas(
                mood = FoxMood.CAPE_STARS,
                size = 216.dp,
                mirror = true,
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(IgroletColors.Lime),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("✦", color = IgroletColors.Ink, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
                }
                Text(
                    "Игролёт",
                    color = Color.White,
                    fontSize = 36.sp,
                    fontWeight = FontWeight.ExtraBold,
                )
            }
            Text(
                "Придумай и собери свою игру",
                color = Color(0xFFDCE3FA),
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun OnboardingOverlay(
    initialNickname: String,
    onStepTabChange: (AppTab) -> Unit,
    onComplete: (String?) -> Unit,
) {
    var step by remember { mutableIntStateOf(0) }
    var nick by remember { mutableStateOf(initialNickname) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(step) {
        val targetTab = when (step) {
            1 -> AppTab.CREATE
            2 -> AppTab.CATALOG
            else -> AppTab.HOME
        }
        onStepTabChange(targetTab)
    }

    val titles = listOf(
        "Привет! Я Лисёнок Лёт",
        "✦ Вкладка «Создать»",
        "▦ Каталог игр",
        "Как тебя называть?",
    )
    val descriptions = listOf(
        "Помогу тебе придумать и собрать свою собственную игру за пару минут!",
        "Здесь ты описываешь идею текстом или голосом, а я собираю из неё квест!",
        "А здесь лежат игры других ребят — можно играть в них и выложить свою!",
        "Придумай игровой никнейм — почта и телефон не нужны.",
    )

    val isTabShowcase = step == 1 || step == 2

    if (isTabShowcase) {
        // Unobstructed tab showcase: screen stays in main focus, Lët + speech bubble float at the top,
        // and only a compact Back / Next arrow pill stays at the bottom.
        Box(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 14.dp, vertical = 10.dp),
        ) {
            Column(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color.White.copy(alpha = 0.97f))
                    .border(BorderStroke(2.dp, IgroletColors.SpaceIndigo), RoundedCornerShape(24.dp))
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        repeat(4) { idx ->
                            Box(
                                modifier = Modifier
                                    .height(7.dp)
                                    .width(if (idx == step) 22.dp else 7.dp)
                                    .clip(CircleShape)
                                    .background(if (idx == step) IgroletColors.SpaceIndigo else IgroletColors.Line),
                            )
                        }
                    }
                    Text(
                        "Пропустить",
                        color = IgroletColors.Muted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .clickable { onComplete(null) }
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FoxMascotCanvas(
                        mood = FoxMood.HEAD_ONLY,
                        size = 76.dp,
                        headOnly = true,
                        mirror = true,
                    )
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            titles[step],
                            color = IgroletColors.Ink,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.ExtraBold,
                        )
                        Text(
                            descriptions[step],
                            color = IgroletColors.Muted,
                            fontSize = 13.sp,
                            lineHeight = 17.sp,
                        )
                    }
                }
            }

            Row(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(bottom = 78.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TactileButton(
                    onClick = { step--; error = null },
                    modifier = Modifier.width(58.dp),
                    fillColor = Color.White,
                    edgeColor = IgroletColors.LineDepth,
                ) {
                    Text("←", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, color = IgroletColors.Ink)
                }
                TactileButton(
                    onClick = { step++ },
                    modifier = Modifier.width(136.dp),
                ) {
                    Text("Дальше →", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                }
            }
        }
        return
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0x66141830))
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .padding(horizontal = 16.dp, vertical = 16.dp),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .clip(RoundedCornerShape(28.dp))
                .background(Color.White)
                .border(BorderStroke(2.dp, IgroletColors.SpaceIndigo), RoundedCornerShape(28.dp))
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    repeat(4) { idx ->
                        Box(
                            modifier = Modifier
                                .height(8.dp)
                                .width(if (idx == step) 24.dp else 8.dp)
                                .clip(CircleShape)
                                .background(if (idx == step) IgroletColors.SpaceIndigo else IgroletColors.Line),
                        )
                    }
                }
                Text(
                    "Пропустить",
                    color = IgroletColors.Muted,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier
                        .clickable { onComplete(null) }
                        .padding(horizontal = 6.dp, vertical = 4.dp),
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                FoxMascotCanvas(
                    mood = if (step == 3 && nick.isNotBlank()) FoxMood.HEAD_NOD else FoxMood.HEAD_ONLY,
                    size = 92.dp,
                    headOnly = true,
                    mirror = true,
                )
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        titles[step],
                        color = IgroletColors.Ink,
                        fontSize = 19.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                    Text(
                        descriptions[step],
                        color = IgroletColors.Muted,
                        fontSize = 14.sp,
                        lineHeight = 19.sp,
                    )
                }
            }

            if (step == 3) {
                OutlinedTextField(
                    value = nick,
                    onValueChange = { nick = it; error = null },
                    label = { Text("Твой никнейм") },
                    placeholder = { Text("Например, ЛётчикМакс") },
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (error != null) {
                    Text(error!!, color = IgroletColors.ErrorInk, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (step > 0) {
                    TactileButton(
                        onClick = { step--; error = null },
                        modifier = Modifier.width(104.dp),
                        fillColor = Color.White,
                        edgeColor = IgroletColors.LineDepth,
                    ) {
                        Text("← Назад", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = IgroletColors.Ink)
                    }
                }
                TactileButton(
                    onClick = {
                        if (step < 3) {
                            step++
                        } else {
                            val trimmed = nick.trim()
                            if (trimmed.isEmpty()) {
                                onComplete(null)
                                return@TactileButton
                            }
                            if (trimmed.length !in 2..20) {
                                error = "Придумай никнейм от 2 до 20 символов."
                                return@TactileButton
                            }
                            val safety = ContentSafety.check(trimmed)
                            if (safety != null) {
                                error = safety
                                return@TactileButton
                            }
                            onComplete(trimmed)
                        }
                    },
                    modifier = Modifier.weight(1f),
                ) {
                    Text(
                        text = if (step < 3) "Дальше →" else "Поехали! ✦",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 16.sp,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}
