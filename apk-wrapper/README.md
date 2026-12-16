# Игролёт для Android

Это отдельное Expo-приложение с нативным Android WebView. Оно открывает актуальный Игролёт внутри APK, без панели браузера. Исходный `mobile-game/` остаётся отдельным прототипом.

## APK

Коммит в `main`, изменивший `apk-wrapper/`, запускает GitHub Actions workflow `Build Android APK`. Сборка публикуется как артефакт `igrolet-android-apk`.

Для ручной локальной сборки нужны Node.js 22.13+, Java 17 и Android SDK API 37:

```bash
npm ci
CI=1 npx expo prebuild --platform android --no-install
cd android
./gradlew -PreactNativeArchitectures=arm64-v8a,armeabi-v7a app:assembleRelease
```

APK для прямой установки: `android/app/build/outputs/apk/release/app-release.apk`. APK подписан отладочным ключом Android; для публикации в Google Play потребуется отдельная подпись.

## Сервер

Приложение загружает страницу с `https://varsity-crewman-collage.ngrok-free.dev`. Для создания игр и каталога сервер и туннель должны быть доступны. APK — нативная оболочка с WebView, сайт не встраивается в файл.
