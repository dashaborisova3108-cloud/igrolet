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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import ru.igrolet.app.data.ContentSafety
import ru.igrolet.app.data.IgroletRepository
import ru.igrolet.app.game.IslandProbeActivity
import ru.igrolet.app.game.WalkPlayerScreen
import ru.igrolet.app.model.WalkGame
import ru.igrolet.app.ui.screens.CatalogScreen
import ru.igrolet.app.ui.screens.CreateScreen
import ru.igrolet.app.ui.screens.CreateStep
import ru.igrolet.app.ui.screens.HomeScreen
import ru.igrolet.app.ui.theme.IgroletColors
import ru.igrolet.app.ui.theme.IgroletTheme
import ru.igrolet.app.ui.theme.TactileButton
import java.time.Instant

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

@Composable
private fun IgroletApp(repo: IgroletRepository) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val drawerState = rememberDrawerState(DrawerValue.Closed)

    var tab by remember { mutableStateOf(AppTab.HOME) }
    var createStep by remember { mutableStateOf(CreateStep.IDEA) }
    var nickname by remember { mutableStateOf(repo.loadNickname()) }
    var serverUrl by remember { mutableStateOf(repo.loadServerUrl()) }
    var profileDialogOpen by remember { mutableStateOf(false) }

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

    ModalNavigationDrawer(
        drawerState = drawerState,
        gesturesEnabled = tab == AppTab.CATALOG,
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
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.clickable { tab = AppTab.HOME },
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
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                        .clip(RoundedCornerShape(22.dp))
                        .background(IgroletColors.CardBg)
                        .border(BorderStroke(1.5.dp, IgroletColors.LineDepth), RoundedCornerShape(22.dp))
                        .padding(6.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    BottomTabButton("⌂", "Главная", selected = tab == AppTab.HOME, Modifier.weight(1f)) {
                        tab = AppTab.HOME
                    }
                    BottomTabButton("＋", "Создать", selected = tab == AppTab.CREATE, Modifier.weight(1f)) {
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
                        onOpenIslandProbe = {
                            context.startActivity(Intent(context, IslandProbeActivity::class.java))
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
        ProfileAndServerDialog(
            initialNickname = nickname,
            initialServerUrl = serverUrl,
            onDismiss = { profileDialogOpen = false },
            onSave = { newNick, newUrl ->
                nickname = newNick
                serverUrl = newUrl
                repo.saveNickname(newNick)
                repo.saveServerUrl(newUrl)
                profileDialogOpen = false
            },
        )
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
            .background(if (selected) IgroletColors.Moss else Color.Transparent)
            .clickable { onClick() }
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(icon, fontSize = 16.sp, color = if (selected) IgroletColors.CardBg else IgroletColors.Muted)
        Text(
            label,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = if (selected) IgroletColors.CardBg else IgroletColors.Muted,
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
private fun ProfileAndServerDialog(
    initialNickname: String,
    initialServerUrl: String,
    onDismiss: () -> Unit,
    onSave: (String, String) -> Unit,
) {
    var nick by remember { mutableStateOf(initialNickname) }
    var url by remember { mutableStateOf(initialServerUrl) }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Color.White,
        title = { Text("Профиль и сервер", fontWeight = FontWeight.ExtraBold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Введи игровой никнейм. Телефон и почта не нужны.", fontSize = 13.sp, color = IgroletColors.Muted)
                OutlinedTextField(
                    value = nick,
                    onValueChange = { nick = it; error = null },
                    label = { Text("Никнейм") },
                    placeholder = { Text("Например, ЛётчикМакс") },
                    singleLine = true,
                )
                OutlinedTextField(
                    value = url,
                    onValueChange = { url = it },
                    label = { Text("Адрес сервера (необязательно)") },
                    placeholder = { Text("http://192.168.0.177:3001") },
                    singleLine = true,
                )
                if (error != null) {
                    Text(error!!, color = IgroletColors.ErrorInk, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }
        },
        confirmButton = {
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
                    onSave(trimmed, url.trim())
                },
                modifier = Modifier.width(140.dp),
            ) {
                Text("Сохранить", fontWeight = FontWeight.ExtraBold)
            }
        },
        dismissButton = {
            Text(
                "Отмена",
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .clickable { onDismiss() }
                    .padding(12.dp),
            )
        },
    )
}
