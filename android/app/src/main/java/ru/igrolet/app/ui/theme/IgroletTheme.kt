package ru.igrolet.app.ui.theme

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.concurrent.ConcurrentHashMap

object IgroletColors {
    val PaperBg = Color(0xFFFFF4D8)
    val CardBg = Color(0xFFFFFAE9)
    val Line = Color(0xFFE4CE9B)
    val LineDepth = Color(0xFFD7BC83)
    val Ink = Color(0xFF271B43)
    val Muted = Color(0xFF53615E)
    val SpaceIndigo = Color(0xFF292F56)
    val SpaceDark = Color(0xFF1C203E)
    val Lime = Color(0xFFFFCE3C)
    val Moss = Color(0xFF4E702D)
    val MeadowAccent = Color(0xFFDCEF82)
    val LimeEdge = Color(0xFFD99611)
    val Blue = Color(0xFFEEF4CE)
    val BlueEdge = Color(0xFFA4B873)
    val BlueInk = Color(0xFF304D36)
    val Coral = Color(0xFFFFE5DC)
    val CoralEdge = Color(0xFFE86F52)
    val CoralInk = Color(0xFF7C2A19)
    val ErrorBg = Color(0xFFFDECEC)
    val ErrorInk = Color(0xFF9C2B23)
}

private val IgroletColorScheme = lightColorScheme(
    primary = IgroletColors.Moss,
    onPrimary = Color.White,
    secondary = IgroletColors.Lime,
    onSecondary = IgroletColors.Ink,
    background = IgroletColors.PaperBg,
    onBackground = IgroletColors.Ink,
    surface = IgroletColors.CardBg,
    onSurface = IgroletColors.Ink,
)

@Composable
fun IgroletTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = IgroletColorScheme,
        typography = Typography(
            headlineLarge = TextStyle(fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.8).sp),
            headlineMedium = TextStyle(fontSize = 24.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp),
            titleMedium = TextStyle(fontSize = 18.sp, fontWeight = FontWeight.Bold),
            bodyMedium = TextStyle(fontSize = 15.sp, lineHeight = 21.sp),
        ),
        content = content,
    )
}

@Composable
fun TactileButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    fillColor: Color = IgroletColors.Lime,
    edgeColor: Color = IgroletColors.LimeEdge,
    contentColor: Color = IgroletColors.Ink,
    cornerRadius: Int = 18,
    content: @Composable RowScope.() -> Unit,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val shiftY = if (pressed && enabled) 3.dp else 0.dp
    val shape = RoundedCornerShape(cornerRadius.dp)

    Box(modifier = modifier) {
        // Bottom 3D lip
        Box(
            modifier = Modifier
                .matchParentSize()
                .offset(y = 4.dp)
                .clip(shape)
                .background(if (enabled) edgeColor else IgroletColors.LineDepth),
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .offset(y = shiftY)
                .heightIn(min = 52.dp)
                .clip(shape)
                .background(if (enabled) fillColor else IgroletColors.Line)
                .border(BorderStroke(1.5.dp, if (enabled) edgeColor else IgroletColors.LineDepth), shape)
                .clickable(
                    interactionSource = interactionSource,
                    indication = null,
                    enabled = enabled,
                    onClick = onClick,
                )
                .padding(horizontal = 18.dp, vertical = 12.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
            content = content,
        )
    }
}

object AssetBitmapCache {
    private val cache = ConcurrentHashMap<String, Bitmap>()

    fun loadBitmap(context: Context, rawPath: String): Bitmap? {
        val assetPath = normalizeAssetPath(rawPath)
        cache[assetPath]?.let { return it }
        return runCatching {
            context.assets.open(assetPath).use { stream ->
                BitmapFactory.decodeStream(stream)?.also { bmp -> cache[assetPath] = bmp }
            }
        }.getOrNull()
    }

    fun normalizeAssetPath(rawPath: String): String {
        val clean = rawPath.trim().removePrefix("/")
        return when {
            clean.startsWith("shared_data/") -> clean
            clean.startsWith("quest-art/") -> "shared_data/$clean"
            else -> "shared_data/quest-art/${clean.substringAfterLast('/')}"
        }
    }
}

@Composable
fun rememberAssetImage(path: String?): ImageBitmap? {
    if (path.isNullOrBlank()) return null
    val context = LocalContext.current
    return remember(path) {
        AssetBitmapCache.loadBitmap(context, path)?.asImageBitmap()
    }
}

@Composable
fun AssetImage(
    path: String?,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop,
) {
    val img = rememberAssetImage(path)
    if (img != null) {
        Image(
            bitmap = img,
            contentDescription = contentDescription,
            modifier = modifier,
            contentScale = contentScale,
        )
    } else {
        Box(modifier = modifier.background(IgroletColors.SpaceIndigo))
    }
}
