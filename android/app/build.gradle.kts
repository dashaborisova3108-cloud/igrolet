plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

android {
    namespace = "ru.igrolet.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "ru.igrolet.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".island3d"
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

abstract class SyncSharedAssetsTask : DefaultTask() {
    @get:InputDirectory
    @get:Optional
    abstract val questArtDir: DirectoryProperty

    @get:InputDirectory
    @get:Optional
    abstract val playerSrcDir: DirectoryProperty

    @get:InputFile
    @get:Optional
    abstract val themesFile: RegularFileProperty

    @get:InputFile
    @get:Optional
    abstract val walkMockFile: RegularFileProperty

    @get:InputFile
    @get:Optional
    abstract val walkExampleFile: RegularFileProperty

    @get:InputFile
    @get:Optional
    abstract val spaceExampleFile: RegularFileProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun sync() {
        val outDir = File(outputDir.get().asFile, "shared_data")
        outDir.deleteRecursively()
        outDir.mkdirs()

        themesFile.orNull?.asFile?.takeIf { it.exists() }?.copyTo(File(outDir, "themes.json"), overwrite = true)
        walkMockFile.orNull?.asFile?.takeIf { it.exists() }?.copyTo(File(outDir, "generate-success.json"), overwrite = true)
        walkExampleFile.orNull?.asFile?.takeIf { it.exists() }?.copyTo(File(outDir, "walk-example.json"), overwrite = true)
        spaceExampleFile.orNull?.asFile?.takeIf { it.exists() }?.copyTo(File(outDir, "space-v1-example.json"), overwrite = true)

        val artOut = File(outDir, "quest-art")
        artOut.mkdirs()
        questArtDir.orNull?.asFile?.takeIf { it.exists() }?.listFiles()?.filter { it.isFile }?.forEach { file ->
            file.copyTo(File(artOut, file.name), overwrite = true)
        }
        val pSrc = playerSrcDir.orNull?.asFile
        if (pSrc != null && pSrc.exists()) {
            listOf("moon-lake.png", "lake-lily.png", "white-bear-crouch.webp").forEach { name ->
                val src = File(pSrc, name)
                if (src.exists()) src.copyTo(File(artOut, name), overwrite = true)
            }
        }
    }
}

val repoRoot = rootProject.projectDir.parentFile

androidComponents {
    onVariants { variant ->
        val syncTask = tasks.register<SyncSharedAssetsTask>("sync${variant.name.replaceFirstChar { it.uppercase() }}SharedAssets") {
            themesFile.set(File(repoRoot, "shared/themes.json"))
            walkMockFile.set(File(repoRoot, "shared/mocks/generate-success.json"))
            walkExampleFile.set(File(repoRoot, "shared/walk/walk-example.json"))
            spaceExampleFile.set(File(repoRoot, "shared/space/space-v1-example.json"))
            questArtDir.set(File(repoRoot, "web/public/quest-art"))
            playerSrcDir.set(File(repoRoot, "quest-player/src"))
        }
        variant.sources.assets?.addGeneratedSourceDirectory(syncTask, SyncSharedAssetsTask::outputDir)
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    testImplementation("junit:junit:4.13.2")
}
