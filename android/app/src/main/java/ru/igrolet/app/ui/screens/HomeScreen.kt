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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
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
    onOpenIslandProbe: () -> Unit,
) {
    var quipIndex by remember { mutableIntStateOf(0) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Surface(
            shape = RoundedCornerShape(28.dp),
            color = IgroletColors.Moss,
            shadowElevation = 4.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Box {
                AssetImage(
                    path = "firefly-cover-scene.webp",
                    contentDescription = null,
                    modifier = Modifier.matchParentSize(),
                    contentScale = ContentScale.Crop,
                )
                Box(
                    Modifier.matchParentSize().background(
                        Brush.horizontalGradient(listOf(Color(0xDC102D22), Color(0x26124B24))),
                    ),
                )
                AssetImage(
                    path = "workshop-rainbow.webp",
                    contentDescription = null,
                    modifier = Modifier.align(Alignment.BottomEnd).fillMaxWidth(0.82f).height(180.dp),
                    contentScale = ContentScale.FillBounds,
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 245.dp)
                        .padding(horizontal = 18.dp, vertical = 20.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "✦ Мастерская игр",
                            color = IgroletColors.MeadowAccent,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = buildAnnotatedString {
                                withStyle(SpanStyle(color = Color.White)) { append("Какую игру\n") }
                                withStyle(SpanStyle(color = IgroletColors.MeadowAccent)) { append("придумаем?") }
                            },
                            fontSize = 30.sp,
                            lineHeight = 32.sp,
                            fontWeight = FontWeight.ExtraBold,
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(
                            text = HOME_QUIPS[quipIndex],
                            color = IgroletColors.CardBg,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    FoxMascotCanvas(
                        mood = FoxMood.HAPPY,
                        size = 132.dp,
                        onTap = { quipIndex = (quipIndex + 1) % HOME_QUIPS.size },
                    )
                }
            }
        }

        TactileButton(
            onClick = onCreateClick,
            modifier = Modifier.fillMaxWidth(),
            cornerRadius = 32,
        ) {
            Text("Создать игру", fontWeight = FontWeight.ExtraBold, fontSize = 23.sp)
        }
        OutlinedButton(
            onClick = onCatalogClick,
            modifier = Modifier.fillMaxWidth(),
            border = BorderStroke(2.dp, IgroletColors.Ink),
        ) {
            Text("Открыть каталог", fontSize = 17.sp, fontWeight = FontWeight.Bold, color = IgroletColors.Ink)
        }

        // Featured Quest Card
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(IgroletColors.CardBg)
                .border(BorderStroke(1.5.dp, IgroletColors.Line), RoundedCornerShape(22.dp))
                .clickable { onPlayDemoClick() }
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            AssetImage(
                path = "firefly-cover-scene.webp",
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
        OutlinedButton(onClick = onOpenIslandProbe, modifier = Modifier.fillMaxWidth()) {
            Text("Остров в облаках")
        }
    }
}
