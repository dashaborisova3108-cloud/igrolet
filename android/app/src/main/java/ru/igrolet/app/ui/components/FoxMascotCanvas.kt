package ru.igrolet.app.ui.components

import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.drawable.AnimatedImageDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.provider.Settings
import android.widget.ImageView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import ru.igrolet.app.ui.theme.IgroletColors
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

enum class FoxMood {
    HAPPY,
    CAPE_STARS,
    HEAD_ONLY,
    HEAD_NOD,
    PONDER,
    FLIGHT,
    PEEK,
    THINKING,
    RETRY,
    CELEBRATE,
}

private object MascotPosterCache {
    private val cache = ConcurrentHashMap<String, ImageBitmap>()

    fun get(context: android.content.Context, assetPath: String): ImageBitmap? {
        cache[assetPath]?.let { return it }
        return runCatching {
            context.assets.open(assetPath).use { stream ->
                BitmapFactory.decodeStream(stream)?.asImageBitmap()
            }
        }.getOrNull()?.also { bmp ->
            cache[assetPath] = bmp
        }
    }
}

private data class MascotClipSpec(
    val webpPath: String?,
    val posterPath: String,
    val loop: Boolean,
    val springMode: SpringMode = SpringMode.NONE,
)

private enum class SpringMode { NONE, RETRY_WOBBLE, CELEBRATE_HOP }

private fun resolveClip(mood: FoxMood, headOnly: Boolean): MascotClipSpec {
    if (headOnly) {
        return when (mood) {
            FoxMood.HEAD_NOD -> MascotClipSpec(
                webpPath = "mascot/webp/head-nod.webp",
                posterPath = "mascot/static/head-nod.png",
                loop = false,
            )
            FoxMood.RETRY -> MascotClipSpec(
                webpPath = null,
                posterPath = "mascot/static/retry-head.png",
                loop = true,
                springMode = SpringMode.RETRY_WOBBLE,
            )
            FoxMood.CELEBRATE -> MascotClipSpec(
                webpPath = null,
                posterPath = "mascot/static/celebrate-head.png",
                loop = true,
                springMode = SpringMode.CELEBRATE_HOP,
            )
            else -> MascotClipSpec(
                webpPath = "mascot/webp/head-only.webp",
                posterPath = "mascot/static/head-only.png",
                loop = true,
            )
        }
    }

    return when (mood) {
        FoxMood.CAPE_STARS -> MascotClipSpec(
            webpPath = "mascot/webp/cape-stars.webp",
            posterPath = "mascot/static/cape-stars.png",
            loop = true,
        )
        FoxMood.PONDER -> MascotClipSpec(
            webpPath = "mascot/webp/ponder.webp",
            posterPath = "mascot/static/ponder.png",
            loop = true,
        )
        FoxMood.FLIGHT, FoxMood.THINKING -> MascotClipSpec(
            webpPath = "mascot/webp/flight.webp",
            posterPath = "mascot/static/flight.png",
            loop = true,
        )
        FoxMood.HEAD_ONLY, FoxMood.PEEK -> MascotClipSpec(
            webpPath = "mascot/webp/head-only.webp",
            posterPath = "mascot/static/head-only.png",
            loop = true,
        )
        FoxMood.HEAD_NOD -> MascotClipSpec(
            webpPath = "mascot/webp/head-nod.webp",
            posterPath = "mascot/static/head-nod.png",
            loop = false,
        )
        FoxMood.RETRY -> MascotClipSpec(
            webpPath = null,
            posterPath = "mascot/static/retry.png",
            loop = true,
            springMode = SpringMode.RETRY_WOBBLE,
        )
        FoxMood.CELEBRATE -> MascotClipSpec(
            webpPath = null,
            posterPath = "mascot/static/celebrate.png",
            loop = true,
            springMode = SpringMode.CELEBRATE_HOP,
        )
        FoxMood.HAPPY -> MascotClipSpec(
            webpPath = "mascot/webp/happy.webp",
            posterPath = "mascot/static/happy.png",
            loop = true,
        )
    }
}

@Composable
fun FoxMascotCanvas(
    mood: FoxMood,
    size: Dp,
    headOnly: Boolean = false,
    mirror: Boolean = false,
    preloadMoods: List<FoxMood> = emptyList(),
    aspectRatioOverride: Float? = null,
    onTap: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val reducedMotion = remember(context) {
        runCatching {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f,
            ) == 0f
        }.getOrDefault(false)
    }

    val spec = remember(mood, headOnly) { resolveClip(mood, headOnly) }

    val clickableMod = if (onTap != null) {
        Modifier.clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
        ) { onTap() }
    } else {
        Modifier
    }

    val containerMod = if (headOnly) {
        modifier
            .width(size)
            .aspectRatio(384f / 304f)
            .clip(RoundedCornerShape(20.dp))
            .background(IgroletColors.SpaceIndigo)
            .padding(4.dp)
            .then(clickableMod)
    } else if (aspectRatioOverride != null) {
        modifier
            .size(width = size * aspectRatioOverride, height = size)
            .then(clickableMod)
    } else {
        modifier
            .size(size)
            .then(clickableMod)
    }

    val preloadSpecs = remember(preloadMoods, headOnly) {
        preloadMoods.map { resolveClip(it, headOnly) }.filter { it.webpPath != null }
    }

    Box(
        modifier = containerMod,
        contentAlignment = Alignment.Center,
    ) {
        val canAnimateWebp = spec.webpPath != null &&
            !reducedMotion &&
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

        if (canAnimateWebp) {
            AnimatedWebpAsset(
                webpPath = spec.webpPath!!,
                posterPath = spec.posterPath,
                loop = spec.loop,
                mirror = mirror,
                preloadPaths = preloadSpecs,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            SpringSpriteAsset(
                posterPath = spec.posterPath,
                springMode = if (reducedMotion) SpringMode.NONE else spec.springMode,
                mirror = mirror,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

@Composable
private fun AnimatedWebpAsset(
    webpPath: String,
    posterPath: String,
    loop: Boolean,
    mirror: Boolean = false,
    preloadPaths: List<MascotClipSpec> = emptyList(),
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val poster = remember(posterPath) { MascotPosterCache.get(context, posterPath) }
    val drawablePool = remember { mutableMapOf<String, Drawable>() }
    var activeDrawable by remember { mutableStateOf<Drawable?>(null) }

    LaunchedEffect(preloadPaths) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            preloadPaths.forEach { clip ->
                val path = clip.webpPath ?: return@forEach
                if (!drawablePool.containsKey(path)) {
                    val decoded = withContext(Dispatchers.IO) {
                        runCatching {
                            val source = ImageDecoder.createSource(context.assets, path)
                            ImageDecoder.decodeDrawable(source).also { d ->
                                if (d is AnimatedImageDrawable) {
                                    d.repeatCount = if (clip.loop) AnimatedImageDrawable.REPEAT_INFINITE else 0
                                }
                            }
                        }.getOrNull()
                    }
                    if (decoded != null) {
                        drawablePool[path] = decoded
                    }
                }
            }
        }
    }

    LaunchedEffect(webpPath, loop) {
        val cached = drawablePool[webpPath]
        if (cached != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && cached is AnimatedImageDrawable) {
                cached.repeatCount = if (loop) AnimatedImageDrawable.REPEAT_INFINITE else 0
                cached.stop()
                cached.start()
            }
            activeDrawable = cached
            return@LaunchedEffect
        }

        val decoded = withContext(Dispatchers.IO) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                runCatching {
                    val source = ImageDecoder.createSource(context.assets, webpPath)
                    ImageDecoder.decodeDrawable(source).also { d ->
                        if (d is AnimatedImageDrawable) {
                            d.repeatCount = if (loop) AnimatedImageDrawable.REPEAT_INFINITE else 0
                        }
                    }
                }.getOrNull()
            } else {
                null
            }
        }
        if (decoded != null) {
            drawablePool[webpPath] = decoded
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && decoded is AnimatedImageDrawable) {
                decoded.start()
            }
            activeDrawable = decoded
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                drawablePool.values.forEach { d ->
                    (d as? AnimatedImageDrawable)?.stop()
                }
            }
            drawablePool.clear()
        }
    }

    val currentDrawable = activeDrawable
    if (currentDrawable != null) {
        AndroidView(
            modifier = modifier,
            factory = { ctx ->
                ImageView(ctx).apply {
                    scaleType = ImageView.ScaleType.FIT_CENTER
                    adjustViewBounds = false
                    scaleX = if (mirror) -1f else 1f
                    setImageDrawable(currentDrawable)
                }
            },
            update = { view ->
                view.scaleX = if (mirror) -1f else 1f
                if (view.drawable !== currentDrawable) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        (view.drawable as? AnimatedImageDrawable)?.stop()
                    }
                    view.setImageDrawable(currentDrawable)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && currentDrawable is AnimatedImageDrawable) {
                    if (!currentDrawable.isRunning && loop) {
                        currentDrawable.start()
                    }
                }
            },
        )
    } else if (poster != null) {
        Image(
            bitmap = poster,
            contentDescription = null,
            contentScale = ContentScale.Fit,
            modifier = modifier.graphicsLayer { scaleX = if (mirror) -1f else 1f },
        )
    }
}

@Composable
private fun SpringSpriteAsset(
    posterPath: String,
    springMode: SpringMode,
    mirror: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val bitmap = remember(posterPath) { MascotPosterCache.get(context, posterPath) }
    var timeSec by remember(springMode) { mutableFloatStateOf(0f) }

    if (springMode != SpringMode.NONE) {
        LaunchedEffect(springMode) {
            var lastMs = 0L
            while (true) {
                withFrameMillis { ms ->
                    if (lastMs != 0L) {
                        timeSec += ((ms - lastMs).coerceAtMost(50L)) / 1000f
                    }
                    lastMs = ms
                }
            }
        }
    }

    val mirrorSign = if (mirror) -1f else 1f
    val animModifier = when (springMode) {
        SpringMode.NONE -> modifier.graphicsLayer { scaleX = mirrorSign }
        SpringMode.RETRY_WOBBLE -> {
            val phase = timeSec * (2f * PI.toFloat() / 2.4f)
            val rot = sin(phase) * -3.2f
            val sy = 1f - abs(sin(phase)) * 0.025f
            val sx = (1f + abs(sin(phase)) * 0.018f) * mirrorSign
            modifier.graphicsLayer {
                transformOrigin = TransformOrigin(0.5f, 0.96f)
                rotationZ = rot
                scaleX = sx
                scaleY = sy
                translationY = abs(sin(phase)) * 2f * density
            }
        }
        SpringMode.CELEBRATE_HOP -> {
            val phase = timeSec * (PI.toFloat() / 0.72f)
            val jump = abs(sin(phase))
            val squash = 1f - jump
            modifier.graphicsLayer {
                transformOrigin = TransformOrigin(0.5f, 0.96f)
                translationY = -jump * 16f * density
                scaleX = (0.95f + squash * 0.11f) * mirrorSign
                scaleY = 1.06f - squash * 0.12f
                rotationZ = sin(phase) * -4f
            }
        }
    }

    if (bitmap != null) {
        Image(
            bitmap = bitmap,
            contentDescription = null,
            contentScale = ContentScale.Fit,
            modifier = animModifier,
        )
    }
}
