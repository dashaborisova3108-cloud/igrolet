package ru.igrolet.app.ui.screens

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ru.igrolet.app.ui.components.FoxMascotCanvas
import ru.igrolet.app.ui.components.FoxMood
import ru.igrolet.app.ui.theme.AssetImage
import ru.igrolet.app.ui.theme.IgroletColors
import ru.igrolet.app.ui.theme.TactileButton

private val HOME_QUIPS = listOf(
    "Привет! Я Лисёнок Лёт. В моём звёздном плаще живёт твоя будущая игра!",
    "Хи-хи, щекотно! Нажимай «Создать игру» — полетели придумывать!",
    "Слышишь, как звенят звёздочки? Какого героя сделаем сегодня?",
)

@Composable
fun HomeScreen(
    onCreateClick: () -> Unit,
    onCatalogClick: () -> Unit,
    onPlayDemoClick: () -> Unit,
) {
    var quipIndex by remember { mutableIntStateOf(0) }
    var capeTrigger by remember { mutableIntStateOf(0) }
    var showingCapeStars by remember { mutableIntStateOf(0) }

    LaunchedEffect(capeTrigger) {
        if (capeTrigger == 0) return@LaunchedEffect
        showingCapeStars = 1
        delay(5200L)
        showingCapeStars = 0
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Space Indigo Hero Banner
        Surface(
            shape = RoundedCornerShape(28.dp),
            color = IgroletColors.SpaceIndigo,
            shadowElevation = 4.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 18.dp),
            ) {
                Text(
                    text = "✦ Мастерская игр",
                    color = IgroletColors.Lime,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = buildAnnotatedString {
                        withStyle(SpanStyle(color = Color.White)) { append("Какую игру ") }
                        withStyle(SpanStyle(color = IgroletColors.Lime)) { append("придумаем?") }
                    },
                    fontSize = 27.sp,
                    lineHeight = 31.sp,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 2,
                )
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = HOME_QUIPS[quipIndex],
                        color = Color(0xFFE2E7F5),
                        fontSize = 14.sp,
                        lineHeight = 20.sp,
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.width(8.dp))
                    FoxMascotCanvas(
                        mood = if (showingCapeStars > 0) FoxMood.CAPE_STARS else FoxMood.HAPPY,
                        size = 212.dp,
                        aspectRatioOverride = 317f / 512f,
                        preloadMoods = listOf(FoxMood.CAPE_STARS),
                        onTap = {
                            quipIndex = (quipIndex + 1) % HOME_QUIPS.size
                            capeTrigger++
                        },
                    )
                }
            }
        }

        // Tactile Primary Actions
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            TactileButton(
                onClick = onCreateClick,
                modifier = Modifier.weight(1f),
                fillColor = IgroletColors.Lime,
                edgeColor = IgroletColors.LimeEdge,
            ) {
                Text("✦ Создать игру", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, color = IgroletColors.Ink)
            }
            TactileButton(
                onClick = onCatalogClick,
                modifier = Modifier.weight(1f),
                fillColor = IgroletColors.Blue,
                edgeColor = IgroletColors.BlueEdge,
            ) {
                Text("▦ Каталог", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, color = IgroletColors.BlueInk)
            }
        }

        // Featured Quest Card
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(Color.White)
                .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(22.dp))
                .clickable { onPlayDemoClick() }
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            AssetImage(
                path = "greenhouse-side-view.jpg",
                contentDescription = "Тропа светлячка",
                modifier = Modifier
                    .size(width = 96.dp, height = 76.dp)
                    .clip(RoundedCornerShape(14.dp)),
                contentScale = ContentScale.Crop,
            )
            Column(modifier = Modifier.weight(1f)) {
                Text("● Пробный квест", color = Color(0xFF426045), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text("Тропа светлячка", color = IgroletColors.Ink, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
                Text("Помоги мишке зажечь костёр и перейти озеро.", color = IgroletColors.Muted, fontSize = 13.sp)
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
