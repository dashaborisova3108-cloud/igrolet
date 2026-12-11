package ru.igrolet.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import ru.igrolet.app.ui.theme.IgroletColors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

enum class FoxMood { HAPPY, PEEK, THINKING, RETRY, CELEBRATE }

@Composable
fun FoxMascotCanvas(
    mood: FoxMood,
    size: Dp,
    headOnly: Boolean = false,
    onTap: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    var timeSec by remember { mutableFloatStateOf(0f) }
    var tapBoost by remember { mutableFloatStateOf(0f) }
    var grinRemaining by remember { mutableFloatStateOf(0f) }

    LaunchedEffect(Unit) {
        var lastMs = 0L
        while (true) {
            withFrameMillis { ms ->
                if (lastMs != 0L) {
                    val dt = ((ms - lastMs).coerceAtMost(50L)) / 1000f
                    timeSec += dt
                    tapBoost = (tapBoost - dt * 2.2f).coerceAtLeast(0f)
                    grinRemaining = (grinRemaining - dt).coerceAtLeast(0f)
                }
                lastMs = ms
            }
        }
    }

    val clickableMod = if (onTap != null) {
        Modifier.clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
        ) {
            tapBoost = 1f
            grinRemaining = 0.75f
            onTap()
        }
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .size(size)
            .then(
                if (headOnly) {
                    Modifier
                        .clip(RoundedCornerShape(20.dp))
                        .background(IgroletColors.SpaceIndigo)
                } else {
                    Modifier
                }
            )
            .then(clickableMod),
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val t = timeSec
            val hop = sin(tapBoost * PI.toFloat()) * 16f
            val floatY = when (mood) {
                FoxMood.HAPPY -> sin(t * 2.4f) * 5f - hop
                FoxMood.PEEK -> -3f + sin(t * 2.4f) * 3f
                FoxMood.THINKING -> -12f + sin(t * 5.2f) * 6f
                FoxMood.RETRY -> 3f + sin(t * 2.2f) * 2.5f
                FoxMood.CELEBRATE -> -6f - abs(sin(t * 5.2f)) * 16f
            }

            val viewportSize = if (headOnly) 118f else 240f
            val scaleFactor = this.size.minDimension / viewportSize
            val originShiftX = if (headOnly) -61f else 0f
            val originShiftY = if (headOnly) -24f else 0f

            withTransform({
                scale(scaleFactor, scaleFactor, pivot = Offset.Zero)
                translate(left = originShiftX, top = originShiftY)
            }) {
                if (!headOnly) {
                    val shScale = (1f + floatY * 0.012f).coerceIn(0.6f, 1.1f)
                    drawOval(
                        color = Color(0x381B122B),
                        topLeft = Offset(120f - 34f * shScale, 222f),
                        size = Size(68f * shScale, 12f),
                    )
                }

                withTransform({
                    translate(top = floatY)
                    val tilt = when (mood) {
                        FoxMood.PEEK -> -6f
                        FoxMood.THINKING -> -7f + sin(t * 2.6f) * 3f
                        FoxMood.CELEBRATE -> sin(t * 5.2f) * 4f
                        else -> sin(t * 1.4f) * 2f
                    }
                    rotate(tilt, pivot = Offset(120f, 140f))
                }) {
                    drawFoxBodyAndCape(t, mood, tapBoost)
                    drawFoxHead(t, mood, grinRemaining > 0f)
                }
            }
        }
    }
}

private fun DrawScope.drawFoxBodyAndCape(t: Float, mood: FoxMood, tapBoost: Float) {
    val spread = when (mood) {
        FoxMood.THINKING -> 1f
        FoxMood.CELEBRATE -> 0.85f
        FoxMood.RETRY -> -0.15f
        else -> 0.15f + sin(t * 2.4f) * 0.12f
    }
    val wL = 62f - spread * 14f + sin(t * 3.1f) * 4f
    val wR = 178f + spread * 14f + cos(t * 3.1f) * 4f
    val bY = 196f + sin(t * 2.5f) * 3f - spread * 6f

    // Starry inner cape
    val innerCape = Path().apply {
        moveTo(92f, 118f)
        quadraticTo(wL - 6f, 162f, wL + 10f, bY - 8f)
        quadraticTo(120f, bY + 14f, wR - 10f, bY - 8f)
        quadraticTo(wR + 6f, 162f, 148f, 118f)
        close()
    }
    drawPath(innerCape, color = Color(0xFF48216C))

    // Cape stars
    listOf(
        Offset(82f, 162f) to IgroletColors.Lime,
        Offset(93f, 178f) to Color(0xFFFFE9B8),
        Offset(152f, 160f) to IgroletColors.Lime,
        Offset(142f, 180f) to Color(0xFFDFF1FF),
        Offset(118f, 188f) to IgroletColors.Lime,
    ).forEach { (pt, clr) ->
        drawCircle(color = clr, radius = 2.4f, center = pt)
    }

    // Tail
    val sway = sin(t * if (mood == FoxMood.THINKING) 8f else 2.8f) * 10f
    val tail = Path().apply {
        moveTo(116f, 172f)
        cubicTo(108f + sway * 0.4f, 196f, 102f + sway * 0.9f, 214f, 118f + sway * 1.4f, 222f)
        cubicTo(144f + sway * 1.4f, 226f, 154f + sway * 0.8f, 206f, 134f + sway * 0.3f, 174f)
        close()
    }
    drawPath(tail, color = Color(0xFFF05A28))
    drawCircle(color = Color(0xFFFFB65C), radius = 11f, center = Offset(128f + sway * 1.2f, 212f), alpha = 0.6f)

    // Body tunic
    val body = Path().apply {
        moveTo(100f, 124f); lineTo(140f, 124f); lineTo(142f, 152f); lineTo(98f, 152f); close()
    }
    drawPath(body, color = Color(0xFF8B2970))
    val shorts = Path().apply {
        moveTo(100f, 144f); lineTo(140f, 144f); lineTo(138f, 164f); lineTo(102f, 164f); close()
    }
    drawPath(shorts, color = Color(0xFFFF7D2E))

    // Legs & boots
    val legKick = if (mood == FoxMood.THINKING) sin(t * 7f) * 5f else 0f
    val lfx = 107f + legKick
    val lfy = 194f
    val rfx = 133f - legKick
    val rfy = 194f
    drawLine(Color(0xFFFF7D2E), Offset(111f, 158f), Offset(lfx, lfy), strokeWidth = 11f, cap = StrokeCap.Round)
    drawLine(Color(0xFFFF7D2E), Offset(129f, 158f), Offset(rfx, rfy), strokeWidth = 11f, cap = StrokeCap.Round)
    drawRoundRect(Color(0xFF231233), Offset(lfx - 8f, lfy - 4f), Size(16f, 18f), CornerRadius(6f, 6f))
    drawRoundRect(Color(0xFF231233), Offset(rfx - 8f, rfy - 4f), Size(16f, 18f), CornerRadius(6f, 6f))

    // Arms
    val (lhx, lhy, rhx, rhy) = when (mood) {
        FoxMood.CELEBRATE -> listOf(74f + sin(t * 9f) * 6f, 114f, 166f - sin(t * 9f) * 6f, 114f)
        FoxMood.THINKING -> listOf(68f, 152f + sin(t * 6f) * 7f, 172f, 150f + cos(t * 6f) * 7f)
        FoxMood.RETRY -> listOf(72f, 150f, 168f, 150f)
        else -> listOf(81f + sin(t * 2.2f) * 4f, 165f, 160f + sin(t * 2.8f) * 5f, 152f - tapBoost * 30f)
    }
    val armL = Path().apply {
        moveTo(104f, 134f); quadraticTo((104f + lhx) * 0.5f - 8f, (134f + lhy) * 0.5f + 4f, lhx, lhy)
    }
    val armR = Path().apply {
        moveTo(136f, 134f); quadraticTo((136f + rhx) * 0.5f + 8f, (134f + rhy) * 0.5f + 4f, rhx, rhy)
    }
    drawPath(armL, Color(0xFFFF7D2E), style = Stroke(width = 9.5f, cap = StrokeCap.Round))
    drawPath(armR, Color(0xFFFF7D2E), style = Stroke(width = 9.5f, cap = StrokeCap.Round))
    drawCircle(Color(0xFFFFBD69), radius = 5.6f, center = Offset(lhx, lhy))
    drawCircle(Color(0xFFFFBD69), radius = 5.6f, center = Offset(rhx, rhy))

    // Outer cloak flaps & collar
    val cloakL = Path().apply {
        moveTo(95f, 112f)
        cubicTo(74f, 128f, wL, 150f, wL + 2f, bY - 26f)
        cubicTo(wL + 22f, bY - 34f, 95f, 148f, 106f, 130f)
        close()
    }
    val cloakR = Path().apply {
        moveTo(145f, 112f)
        cubicTo(166f, 128f, wR, 150f, wR - 2f, bY - 26f)
        cubicTo(wR - 22f, bY - 34f, 145f, 148f, 134f, 130f)
        close()
    }
    drawPath(cloakL, color = Color(0xFF221233))
    drawPath(cloakR, color = Color(0xFF221233))

    val collar = Path().apply {
        moveTo(90f, 107f); quadraticTo(120f, 124f, 150f, 107f)
        lineTo(157f, 122f); quadraticTo(120f, 138f, 83f, 122f); close()
    }
    drawPath(collar, color = Color(0xFF29163D))

    // Star clasp
    val star = Path().apply {
        moveTo(120f, 116f); lineTo(122.5f, 121.5f); lineTo(128f, 124f)
        lineTo(122.5f, 126.5f); lineTo(120f, 132f); lineTo(117.5f, 126.5f)
        lineTo(112f, 124f); lineTo(117.5f, 121.5f); close()
    }
    drawPath(star, color = IgroletColors.Lime)
}

private fun DrawScope.drawFoxHead(t: Float, mood: FoxMood, grinActive: Boolean) {
    val headTilt = when (mood) {
        FoxMood.PEEK -> -5f
        FoxMood.RETRY -> 7f
        FoxMood.CELEBRATE -> -sin(t * 5.2f) * 4f
        else -> sin(t * 2.4f - 0.5f) * 2f
    }
    val earDroop = if (mood == FoxMood.RETRY) 32f else 0f

    withTransform({ rotate(headTilt, pivot = Offset(120f, 114f)) }) {
        // Left Ear
        withTransform({ rotate(-earDroop, pivot = Offset(105f, 62f)) }) {
            val earL = Path().apply {
                moveTo(89f, 68f); cubicTo(87f, 48f, 91f, 34f, 99f, 32f); cubicTo(106f, 33f, 111f, 48f, 113f, 64f); close()
            }
            drawPath(earL, Color(0xFFFF7D2E))
            val innerL = Path().apply {
                moveTo(95f, 61f); cubicTo(94f, 48f, 97f, 39f, 100f, 37f); cubicTo(103f, 39f, 106f, 49f, 107f, 59f); close()
            }
            drawPath(innerL, Color(0xFFFFD9A8))
        }

        // Right Ear
        withTransform({ rotate(earDroop, pivot = Offset(135f, 62f)) }) {
            val earR = Path().apply {
                moveTo(127f, 64f); cubicTo(129f, 48f, 134f, 33f, 141f, 32f); cubicTo(149f, 34f, 153f, 48f, 151f, 68f); close()
            }
            drawPath(earR, Color(0xFFFF7D2E))
            val innerR = Path().apply {
                moveTo(133f, 59f); cubicTo(134f, 49f, 137f, 39f, 140f, 37f); cubicTo(143f, 39f, 146f, 48f, 145f, 61f); close()
            }
            drawPath(innerR, Color(0xFFFFD9A8))
        }

        // Head Silhouette
        val head = Path().apply {
            moveTo(84f, 68f); cubicTo(90f, 48f, 150f, 48f, 156f, 68f)
            lineTo(168f, 94f); cubicTo(166f, 112f, 146f, 123f, 120f, 123f)
            cubicTo(94f, 123f, 74f, 112f, 72f, 94f); close()
        }
        drawPath(head, Color(0xFFFF7A2E))

        // Cream Fox Cheeks
        val cheeks = Path().apply {
            moveTo(72f, 95f)
            cubicTo(83f, 88f, 99f, 95f, 110f, 108f)
            quadraticTo(120f, 112f, 130f, 108f)
            cubicTo(141f, 95f, 157f, 88f, 168f, 95f)
            cubicTo(163f, 113f, 145f, 123f, 120f, 123f)
            cubicTo(95f, 123f, 77f, 113f, 72f, 95f)
            close()
        }
        drawPath(cheeks, Color(0xFFFFF4E0))

        // Rosy blush
        drawOval(Color(0x73FF7B6B), Offset(81f, 101.5f), Size(12f, 7f))
        drawOval(Color(0x73FF7B6B), Offset(147f, 101.5f), Size(12f, 7f))

        // Eyes
        val showHappy = mood == FoxMood.CELEBRATE || grinActive
        val blinkPhase = t % 4.0f
        val blinking = blinkPhase in 3.84f..3.97f

        if (showHappy) {
            val eyeL = Path().apply { moveTo(92f, 88f); quadraticTo(101f, 77f, 110f, 88f) }
            val eyeR = Path().apply { moveTo(130f, 88f); quadraticTo(139f, 77f, 148f, 88f) }
            drawPath(eyeL, Color(0xFF231026), style = Stroke(4.2f, cap = StrokeCap.Round))
            drawPath(eyeR, Color(0xFF231026), style = Stroke(4.2f, cap = StrokeCap.Round))
        } else {
            val scaleY = if (blinking) 0.1f else 1f
            withTransform({ scale(1f, scaleY, pivot = Offset(120f, 86f)) }) {
                drawCircle(Color.White, radius = 12.5f, center = Offset(101f, 86f))
                drawCircle(Color.White, radius = 12.5f, center = Offset(139f, 86f))
                val lx = if (mood == FoxMood.PEEK) -2.2f else sin(t * 0.9f) * 1.1f
                val ly = if (mood == FoxMood.PEEK) 2.0f else 0f
                drawCircle(Color(0xFF231026), radius = 7.5f, center = Offset(102f + lx, 86.5f + ly))
                drawCircle(Color.White, radius = 2.7f, center = Offset(99.5f + lx, 83.2f + ly))
                drawCircle(Color(0xFF231026), radius = 7.5f, center = Offset(138f + lx, 86.5f + ly))
                drawCircle(Color.White, radius = 2.7f, center = Offset(135.5f + lx, 83.2f + ly))
            }
        }

        // Nose
        val nose = Path().apply {
            moveTo(113f, 100f); quadraticTo(120f, 98f, 127f, 100f)
            quadraticTo(125f, 107f, 120f, 108f); quadraticTo(115f, 107f, 113f, 100f); close()
        }
        drawPath(nose, Color(0xFF231026))
        drawOval(Color(0x8CFFFFFF), Offset(116.5f, 100.5f), Size(4.4f, 2f))

        // Mouth
        when {
            showHappy -> {
                val m = Path().apply {
                    moveTo(111f, 112f); quadraticTo(120f, 123f, 129f, 112f); close()
                }
                drawPath(m, Color(0xFFE63776))
            }
            mood == FoxMood.RETRY -> {
                val m = Path().apply { moveTo(114f, 116f); quadraticTo(120f, 112f, 126f, 116f) }
                drawPath(m, Color(0xFF231026), style = Stroke(2.8f, cap = StrokeCap.Round))
            }
            else -> {
                val m = Path().apply { moveTo(113f, 113f); quadraticTo(120f, 118f, 127f, 113f) }
                drawPath(m, Color(0xFF231026), style = Stroke(2.8f, cap = StrokeCap.Round))
            }
        }

        // Pilot Goggles (drop onto eyes in THINKING mode!)
        if (mood == FoxMood.THINKING) {
            drawLine(Color(0xFF2A1640), Offset(84f, 86f), Offset(156f, 86f), strokeWidth = 7f, cap = StrokeCap.Round)
            drawCircle(Color(0xFFE9EDF5), radius = 14.5f, center = Offset(101f, 86f))
            drawCircle(IgroletColors.Lime, radius = 10.5f, center = Offset(101f, 86f))
            drawLine(Color.White, Offset(95f, 81f), Offset(101f, 78f), strokeWidth = 2.6f, cap = StrokeCap.Round)
            drawCircle(Color(0xFFE9EDF5), radius = 14.5f, center = Offset(139f, 86f))
            drawCircle(IgroletColors.Lime, radius = 10.5f, center = Offset(139f, 86f))
            drawLine(Color.White, Offset(133f, 81f), Offset(139f, 78f), strokeWidth = 2.6f, cap = StrokeCap.Round)
        }
    }
}
