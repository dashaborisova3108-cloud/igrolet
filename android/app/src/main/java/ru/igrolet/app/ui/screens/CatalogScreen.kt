package ru.igrolet.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ru.igrolet.app.model.PublishedGame
import ru.igrolet.app.model.ThemeItem
import ru.igrolet.app.ui.theme.AssetImage
import ru.igrolet.app.ui.theme.IgroletColors
import ru.igrolet.app.ui.theme.TactileButton

@Composable
fun CatalogScreen(
    games: List<PublishedGame>,
    themes: List<ThemeItem>,
    selectedThemeId: String?,
    onSelectTheme: (String?) -> Unit,
    onOpenDrawer: () -> Unit,
    onRefreshCatalog: () -> Unit,
    onPlayGame: (PublishedGame) -> Unit,
) {
    var searchQuery by remember { mutableStateOf("") }

    val filtered = remember(games, searchQuery, selectedThemeId) {
        val q = searchQuery.trim().lowercase()
        games.filter { item ->
            if (selectedThemeId != null && item.themeId != selectedThemeId) return@filter false
            if (q.isEmpty()) return@filter true
            item.title.lowercase().contains(q) ||
                item.idea.lowercase().contains(q) ||
                item.authorNickname.lowercase().contains(q) ||
                item.heroName.lowercase().contains(q)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Каталог игр", fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, color = IgroletColors.Ink)
            Text(
                text = "↻ Обновить",
                color = IgroletColors.BlueInk,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(IgroletColors.Blue)
                    .clickable { onRefreshCatalog() }
                    .padding(horizontal = 12.dp, vertical = 6.dp),
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text("Поиск по названию, идее, автору…") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .weight(1f)
                    .background(Color.White, RoundedCornerShape(16.dp)),
            )
            TactileButton(
                onClick = onOpenDrawer,
                modifier = Modifier.size(width = 104.dp, height = 52.dp),
                fillColor = IgroletColors.Blue,
                edgeColor = IgroletColors.BlueEdge,
            ) {
                Text(
                    if (selectedThemeId != null) "Фильтр • 1" else "Фильтр",
                    color = IgroletColors.BlueInk,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 13.sp,
                )
            }
        }

        // Quick theme strip
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            ThemeChip("Все", selected = selectedThemeId == null) { onSelectTheme(null) }
            themes.forEach { theme ->
                ThemeChip(theme.badge, selected = selectedThemeId == theme.id) {
                    onSelectTheme(if (selectedThemeId == theme.id) null else theme.id)
                }
            }
        }

        if (filtered.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color.White)
                    .border(1.5.dp, IgroletColors.Line, RoundedCornerShape(20.dp))
                    .padding(24.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text("Пока нет игр по этому запросу.", color = IgroletColors.Muted, fontWeight = FontWeight.SemiBold)
            }
        } else {
            filtered.forEach { item ->
                val themeBadge = themes.find { it.id == item.themeId }?.badge ?: "Своя тема"
                val coverPath = item.game.cover?.image ?: item.game.stages.firstOrNull()?.background ?: "greenhouse-side-view.jpg"

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(22.dp))
                        .background(Color.White)
                        .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(22.dp))
                        .clickable { onPlayGame(item) },
                ) {
                    Box(modifier = Modifier.fillMaxWidth().height(140.dp)) {
                        AssetImage(
                            path = coverPath,
                            contentDescription = item.title,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop,
                        )
                        Box(
                            modifier = Modifier
                                .padding(10.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color.White.copy(alpha = 0.92f))
                                .border(1.dp, IgroletColors.BlueEdge, RoundedCornerShape(999.dp))
                                .padding(horizontal = 10.dp, vertical = 4.dp),
                        ) {
                            Text(themeBadge, color = IgroletColors.BlueInk, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth().padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(item.title, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = IgroletColors.Ink)
                            Spacer(Modifier.height(2.dp))
                            Text(item.idea, fontSize = 13.sp, color = IgroletColors.Muted)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "🐾 ${item.heroName}  ·  @${item.authorNickname}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF475584),
                            )
                        }
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(CircleShape)
                                .background(IgroletColors.Lime)
                                .border(1.5.dp, IgroletColors.LimeEdge, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text("▶", color = IgroletColors.Ink, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ThemeChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(if (selected) IgroletColors.Blue else Color.White)
            .border(1.5.dp, if (selected) IgroletColors.BlueEdge else IgroletColors.Line, RoundedCornerShape(999.dp))
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp),
    ) {
        Text(
            text = label,
            color = if (selected) IgroletColors.BlueInk else IgroletColors.Ink,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
        )
    }
}
