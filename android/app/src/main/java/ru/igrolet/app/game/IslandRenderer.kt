package ru.igrolet.app.game

import android.opengl.GLES20.*
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

internal class IslandRenderer : GLSurfaceView.Renderer {
    private data class Input(val x: Float, val z: Float)

    @Volatile private var input = Input(0f, 0f)
    private var x = 0f
    private var z = 1.65f
    private var heading = 0f
    private var stride = 0f
    private var lastFrame = 0L

    private val projection = FloatArray(16)
    private val view = FloatArray(16)
    private val model = FloatArray(16)
    private val camera = FloatArray(16)
    private val matrix = FloatArray(16)

    private var program = 0
    private var vertex = 0
    private var transform = 0
    private var tint = 0

    private val cube = prism(4, 1f, 1f)
    private val island = prism(12, 0.60f, 1f)
    private val grass = prism(12, 1f, 1f)
    private val tree = prism(6, 1f, 0.08f)

    fun setInput(horizontal: Float, vertical: Float) {
        input = Input(horizontal, vertical)
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        lastFrame = 0L
        glClearColor(0.61f, 0.80f, 0.91f, 1f)
        glEnable(GL_DEPTH_TEST)
        val vs = compile(GL_VERTEX_SHADER, """
            attribute vec4 aVertex;
            uniform mat4 uMatrix;
            varying mediump float shade;
            void main() {
                gl_Position = uMatrix * vec4(aVertex.xyz, 1.0);
                shade = aVertex.w;
            }
        """.trimIndent())
        val fs = compile(GL_FRAGMENT_SHADER, """
            precision mediump float;
            uniform vec3 uTint;
            varying mediump float shade;
            void main() { gl_FragColor = vec4(uTint * shade, 1.0); }
        """.trimIndent())
        program = glCreateProgram()
        glAttachShader(program, vs)
        glAttachShader(program, fs)
        glLinkProgram(program)
        val linked = IntArray(1)
        glGetProgramiv(program, GL_LINK_STATUS, linked, 0)
        check(linked[0] == GL_TRUE) { glGetProgramInfoLog(program) }
        glDeleteShader(vs)
        glDeleteShader(fs)
        vertex = glGetAttribLocation(program, "aVertex")
        transform = glGetUniformLocation(program, "uMatrix")
        tint = glGetUniformLocation(program, "uTint")
        Matrix.setLookAtM(view, 0, 0f, 8.6f, 12.5f, 0f, -0.5f, 0f, 0f, 1f, 0f)
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        glViewport(0, 0, width, height)
        val aspect = width.coerceAtLeast(1).toFloat() / height.coerceAtLeast(1)
        val halfHeight = maxOf(0.34f, 0.33f / aspect)
        Matrix.frustumM(projection, 0, -halfHeight * aspect, halfHeight * aspect,
            -halfHeight, halfHeight, 1f, 60f)
        Matrix.multiplyMM(camera, 0, projection, 0, view, 0)
    }

    override fun onDrawFrame(gl: GL10?) {
        val now = System.nanoTime()
        val dt = if (lastFrame == 0L) 0f else ((now - lastFrame) / 1e9f).coerceIn(0f, .05f)
        lastFrame = now
        val stick = input
        val moving = stick.x * stick.x + stick.z * stick.z > 0.02f
        if (moving) {
            x += stick.x * 2.45f * dt
            z += stick.z * 2.45f * dt
            val distance = sqrt(x * x + z * z)
            if (distance > 4f) {
                x *= 4f / distance
                z *= 4f / distance
            }
            heading = Math.toDegrees(atan2(stick.x, stick.z).toDouble()).toFloat()
            stride += dt * 13f
        }

        glClear(GL_COLOR_BUFFER_BIT or GL_DEPTH_BUFFER_BIT)
        glUseProgram(program)
        glEnableVertexAttribArray(vertex)
        draw(island, 0f, -1.05f, 0f, 4.65f, 1.6f, 4.65f, 0xAD7D68)
        draw(grass, 0f, -0.13f, 0f, 4.65f, 0.26f, 4.65f, 0x79B75D)

        plant(-3.4f, -2.25f, 1.1f)
        plant(3.35f, -2.05f, 1f)
        plant(2.15f, -3.55f, .83f)

        draw(cube, -1.25f, .14f, -3.1f, .35f, .28f, .27f, 0xDDD0AA, 32f)
        draw(cube, .7f, .11f, -3.35f, .27f, .22f, .28f, 0xE2D9B6, 20f)
        draw(cube, 3.45f, .13f, 1.9f, .26f, .26f, .26f, 0xDBCFB5, 33f)

        cloud(-6f, -3.25f, -2f)
        cloud(6.6f, -3.4f, 1.5f)
        cloud(-1f, -3.6f, -7.5f)
        drawHero(if (moving) sin(stride) * 0.10f else 0f)
        glDisableVertexAttribArray(vertex)
    }

    private fun plant(x: Float, z: Float, size: Float) {
        draw(cube, x, .42f * size, z, .14f * size, .84f * size, .14f * size, 0x846348)
        draw(tree, x, 1.05f * size, z, .62f * size, 1.15f * size, .62f * size, 0x4D986F)
        draw(tree, x, 1.58f * size, z, .49f * size, 1.02f * size, .49f * size, 0x62AC76)
    }

    private fun cloud(x: Float, y: Float, z: Float) {
        draw(grass, x, y, z, 1.8f, .40f, 1.1f, 0xECF8FF)
        draw(grass, x - .5f, y + .25f, z, 1.05f, .65f, .8f, 0xF5FCFF)
        draw(grass, x + .55f, y + .15f, z, .85f, .5f, .8f, 0xE3F3FC)
    }

    private fun drawHero(step: Float) {
        val angle = Math.toRadians(heading.toDouble())
        val directionX = sin(angle).toFloat()
        val directionZ = cos(angle).toFloat()
        fun part(right: Float, up: Float, forward: Float, w: Float, h: Float, d: Float, color: Int) {
            draw(cube, x + right * directionZ + forward * directionX, up,
                z - right * directionX + forward * directionZ, w, h, d, color, heading + 45f)
        }
        part(-.18f, .15f, step, .15f, .30f, .18f, 0x39314B)
        part(.18f, .15f, -step, .15f, .30f, .18f, 0x39314B)
        part(0f, .49f, 0f, .33f, .46f, .22f, 0x554281)
        part(-.30f, .48f, -step * .7f, .11f, .31f, .11f, 0xDF823A)
        part(.30f, .48f, step * .7f, .11f, .31f, .11f, 0xDF823A)
        part(0f, .91f, .02f, .30f, .41f, .26f, 0xF5A44F)
        part(-.19f, 1.17f, 0f, .115f, .28f, .115f, 0xDB7436)
        part(.19f, 1.17f, 0f, .115f, .28f, .115f, 0xDB7436)
        part(0f, .84f, .195f, .15f, .14f, .11f, 0xFFF0C9)
        part(-.12f, .97f, .194f, .044f, .08f, .04f, 0x332640)
        part(.12f, .97f, .194f, .044f, .08f, .04f, 0x332640)
    }

    private fun draw(mesh: Mesh, x: Float, y: Float, z: Float, sx: Float, sy: Float, sz: Float,
                     color: Int, rotation: Float = 0f) {
        Matrix.setIdentityM(model, 0)
        Matrix.translateM(model, 0, x, y, z)
        Matrix.rotateM(model, 0, rotation, 0f, 1f, 0f)
        Matrix.scaleM(model, 0, sx, sy, sz)
        Matrix.multiplyMM(matrix, 0, camera, 0, model, 0)
        glUniformMatrix4fv(transform, 1, false, matrix, 0)
        glUniform3f(tint, ((color shr 16) and 255) / 255f,
            ((color shr 8) and 255) / 255f, (color and 255) / 255f)
        glVertexAttribPointer(vertex, 4, GL_FLOAT, false, 0, mesh.vertices)
        glDrawArrays(GL_TRIANGLES, 0, mesh.count)
    }

    private fun compile(kind: Int, source: String): Int {
        val shader = glCreateShader(kind)
        glShaderSource(shader, source)
        glCompileShader(shader)
        val compiled = IntArray(1)
        glGetShaderiv(shader, GL_COMPILE_STATUS, compiled, 0)
        check(compiled[0] == GL_TRUE) { glGetShaderInfoLog(shader) }
        return shader
    }

    private data class Mesh(val vertices: FloatBuffer, val count: Int)

    private fun prism(sides: Int, bottom: Float, top: Float): Mesh {
        val data = ByteBuffer.allocateDirect(sides * 12 * 4 * Float.SIZE_BYTES)
            .order(ByteOrder.nativeOrder()).asFloatBuffer()
        fun point(i: Int, r: Float, y: Float, shade: Float) {
            val a = i * 2 * Math.PI / sides
            data.put(cos(a).toFloat() * r).put(y).put(sin(a).toFloat() * r).put(shade)
        }
        for (i in 0 until sides) {
            val shade = (0.74 + 0.17 * cos((i + 0.8) * 2 * Math.PI / sides)).toFloat()
            point(i, bottom, -.5f, shade)
            point(i + 1, bottom, -.5f, shade)
            point(i + 1, top, .5f, shade)
            point(i, bottom, -.5f, shade)
            point(i + 1, top, .5f, shade)
            point(i, top, .5f, shade)
            point(0, 0f, .5f, 1f)
            point(i, top, .5f, 1f)
            point(i + 1, top, .5f, 1f)
            point(0, 0f, -.5f, .62f)
            point(i + 1, bottom, -.5f, .62f)
            point(i, bottom, -.5f, .62f)
        }
        data.flip()
        return Mesh(data, sides * 12)
    }
}
