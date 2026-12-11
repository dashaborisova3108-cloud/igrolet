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

    sourceSets["main"].assets.srcDirs("src/main/assets")

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

val generatedAssetsDir = layout.projectDirectory.dir("src/main/assets/_generated")

val syncSharedAssets by tasks.registering {
    val repoRoot = rootProject.projectDir.parentFile
    val themesFile = File(repoRoot, "shared/themes.json")
    val walkMockFile = File(repoRoot, "shared/mocks/generate-success.json")
    val walkExampleFile = File(repoRoot, "shared/walk/walk-example.json")
    val spaceExampleFile = File(repoRoot, "shared/space/space-v1-example.json")
    val questArtDir = File(repoRoot, "web/public/quest-art")
    val playerSrcDir = File(repoRoot, "quest-player/src")

    outputs.dir(generatedAssetsDir)

    doLast {
        val outDir = generatedAssetsDir.asFile
        outDir.deleteRecursively()
        outDir.mkdirs()

        if (themesFile.exists()) themesFile.copyTo(File(outDir, "themes.json"), overwrite = true)
        if (walkMockFile.exists()) walkMockFile.copyTo(File(outDir, "generate-success.json"), overwrite = true)
        if (walkExampleFile.exists()) walkExampleFile.copyTo(File(outDir, "walk-example.json"), overwrite = true)
        if (spaceExampleFile.exists()) spaceExampleFile.copyTo(File(outDir, "space-v1-example.json"), overwrite = true)

        val artOut = File(outDir, "quest-art")
        artOut.mkdirs()
        if (questArtDir.exists()) {
            questArtDir.listFiles()?.filter { it.isFile }?.forEach { file ->
                file.copyTo(File(artOut, file.name), overwrite = true)
            }
        }
        listOf("moon-lake.png", "lake-lily.png", "white-bear-crouch.webp").forEach { name ->
            val src = File(playerSrcDir, name)
            if (src.exists()) src.copyTo(File(artOut, name), overwrite = true)
        }
    }
}

tasks.named("preBuild").configure {
    dependsOn(syncSharedAssets)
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
