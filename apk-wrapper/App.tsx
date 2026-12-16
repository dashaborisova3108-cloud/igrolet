import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import WebView, { type WebViewNavigation } from 'react-native-webview';

const APP_URL = 'https://varsity-crewman-collage.ngrok-free.dev/';
const LOADING_INDICATOR_MS = 8_000;
// Identify WebView requests for API calls and media loaded outside the JS/CSS hook.
const APP_USER_AGENT = 'Igrolet/1.0.4 (Android)';
// Some Android WebViews expose on-device recognition but crash the renderer on
// SpeechRecognition.available(). Hide that unsupported probe before site JS runs.
const DISABLE_UNSUPPORTED_SPEECH = `
  try {
    for (const key of ['SpeechRecognition', 'webkitSpeechRecognition']) {
      const recognition = window[key];
      if (recognition && typeof recognition.available === 'function') {
        recognition.available = undefined;
      }
    }
  } catch (_) {}
  true;
`;

export default function App() {
  const browser = useRef<WebView<{}>>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [slowLoad, setSlowLoad] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reloadId, setReloadId] = useState(0);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack) return false;
      browser.current?.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  useEffect(() => {
    if (!loading || loadError) return;
    const timeout = setTimeout(() => setSlowLoad(true), LOADING_INDICATOR_MS);
    return () => clearTimeout(timeout);
  }, [loading, loadError, reloadId]);

  function onNavigationChange(state: WebViewNavigation) {
    setCanGoBack(state.canGoBack);
  }

  function retry() {
    setLoadError('');
    setLoading(true);
    setSlowLoad(false);
    setReloadId((current) => current + 1);
  }

  function openInBrowser() {
    void Linking.openURL(APP_URL).catch(() => {
      setLoadError('Не удалось открыть браузер. Попробуй загрузить сайт ещё раз.');
    });
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <WebView<{}>
        key={reloadId}
        ref={browser}
        source={{
          uri: APP_URL,
          headers: {
            'ngrok-skip-browser-warning': 'true',
            'User-Agent': APP_USER_AGENT,
          },
        }}
        userAgent={APP_USER_AGENT}
        style={styles.web}
        originWhitelist={['https://*']}
        javaScriptEnabled
        injectedJavaScriptBeforeContentLoaded={DISABLE_UNSUPPORTED_SPEECH}
        onMessage={() => {}}
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled={false}
        mixedContentMode="compatibility"
        setSupportMultipleWindows={false}
        onLoadStart={() => {
          setLoading(true);
          setSlowLoad(false);
          setLoadError('');
        }}
        onLoad={() => setLoading(false)}
        onError={(event) => setLoadError(event.nativeEvent.description || 'Не удалось загрузить сайт.')}
        onHttpError={(event) => setLoadError(`Сервер ответил ошибкой ${event.nativeEvent.statusCode}.`)}
        onNavigationStateChange={onNavigationChange}
      />
      {loading && !slowLoad && !loadError && (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#702589" />
          <Text style={styles.loadingText}>Загружаем Игролёт…</Text>
        </View>
      )}
      {loading && slowLoad && !loadError && (
        <Pressable accessibilityRole="button" onPress={openInBrowser} style={styles.browserLink}>
          <Text style={styles.browserText}>Открыть в браузере</Text>
        </Pressable>
      )}
      {!!loadError && (
        <View style={styles.errorScreen}>
          <Text style={styles.errorTitle}>Игролёт не загрузился</Text>
          <Text style={styles.errorText}>{loadError}</Text>
          <Text style={styles.hintText}>Убедись, что сервер Игролёта запущен и интернет работает.</Text>
          <Pressable accessibilityRole="button" style={styles.retryButton} onPress={retry}>
            <Text style={styles.retryText}>Повторить</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={openInBrowser}>
            <Text style={styles.browserText}>Открыть в браузере</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fcfaff' },
  web: { flex: 1, backgroundColor: '#fcfaff' },
  browserLink: { alignItems: 'center', backgroundColor: '#fcfaff' },
  browserText: { padding: 10, color: '#702589', fontSize: 14, fontWeight: '700' },
  loading: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: '#fcfaff',
  },
  loadingText: { color: '#351e4d', fontSize: 16, fontWeight: '700' },
  errorScreen: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#fcfaff',
  },
  errorTitle: { color: '#351e4d', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  errorText: { marginTop: 10, color: '#715983', fontSize: 16, lineHeight: 23, textAlign: 'center' },
  hintText: { marginTop: 10, color: '#715983', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  retryButton: {
    minHeight: 48,
    marginTop: 20,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#8739a7',
  },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '900' },
});

