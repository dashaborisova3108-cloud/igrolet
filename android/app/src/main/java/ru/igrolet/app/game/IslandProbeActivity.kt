package ru.igrolet.app.game

import android.app.ActivityManager
import android.opengl.GLSurfaceView
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import ru.igrolet.app.ui.theme.IgroletTheme

class IslandProbeActivity : ComponentActivity() {
    private var surface: GLSurfaceView? = null
    private val island = IslandRenderer()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val activityManager = getSystemService(ActivityManager::class.java)
            val supportsGl = (activityManager?.deviceConfigurationInfo?.reqGlEsVersion ?: 0) >= 0x20000
        setContent {
            IgroletTheme {
                Box(Modifier.fillMaxSize()) {
                    if (supportsGl) {
                        AndroidView(
                            factory = { context ->
                                GLSurfaceView(context).apply {
                                    setEGLContextClientVersion(2)
                                    setEGLConfigChooser(8, 8, 8, 0, 16, 0)
                                    setRenderer(island)
                                    surface = this
                                }
                            },
                            modifier = Modifier.fillMaxSize(),
                        )
                    } else {
                        Text("На этом устройстве недоступен OpenGL ES 2.0.",
                            Modifier.align(Alignment.Center).padding(24.dp))
                    }
                    Box(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp)) {
                        Button(onClick = ::finish, modifier = Modifier.align(Alignment.TopStart)) {
                            Text("← В меню")
                        }
                        if (supportsGl) {
                            var stick by remember { mutableStateOf(Offset.Zero) }
                            Canvas(
                                Modifier.align(Alignment.BottomStart)
                                    .size(104.dp)
                                    .semantics { contentDescription = "Джойстик движения" }
                                    .pointerInput(Unit) {
                                        awaitEachGesture {
                                            val down = awaitFirstDown()
                                            val middle = Offset(size.width / 2f, size.height / 2f)
                                            val travel = minOf(size.width, size.height) * 0.32f
                                            fun move(position: Offset) {
                                                val input = (position - middle) / travel
                                                stick = input / maxOf(1f, input.getDistance())
                                                island.setInput(stick.x, stick.y)
                                            }
                                            down.consume()
                                            try {
                                                move(down.position)
                                                do {
                                                    val change = awaitPointerEvent().changes
                                                        .firstOrNull { it.id == down.id } ?: break
                                                    if (!change.pressed) break
                                                    move(change.position)
                                                    change.consume()
                                                } while (true)
                                            } finally {
                                                stick = Offset.Zero
                                                island.setInput(0f, 0f)
                                            }
                                        }
                                    },
                            ) {
                                drawCircle(Color(0xB3202541), radius = size.minDimension / 2)
                                drawCircle(Color(0xFFFADE7F), radius = size.minDimension * 0.15f,
                                    center = center + stick * (size.minDimension * 0.32f))
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        surface?.onResume()
    }

    override fun onStop() {
        island.setInput(0f, 0f)
        surface?.onPause()
        super.onStop()
    }
}
