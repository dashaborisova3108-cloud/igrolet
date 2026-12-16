import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import WebView, { type WebViewNavigation } from 'react-native-webview';

const APP_URL = 'https://varsity-crewman-collage.ngrok-free.dev/?v=5101636';
const MOBILE_CHROME_UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const READY_WATCHDOG_MS = 20_000;
const ROOT_READY_SCRIPT = `
  (function () {
    function checkRoot() {
      var root = document.getElementById('root');
      if (root && root.childElementCount > 0) {
        window.ReactNativeWebView.postMessage('igrolet-ready');
        return true;
      }
      return false;
    }
    if (!checkRoot()) {
      var observer = new MutationObserver(function () {
        if (checkRoot()) observer.disconnect();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  })();
  true;
`;

export default function App() {
  const browser = useRef<WebView<{}>>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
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
    const timeout = setTimeout(() => {
      setLoadError('Сайт не отобразился за 20 секунд. Проверь интернет и доступность сервера.');
    }, READY_WATCHDOG_MS);
    return () => clearTimeout(timeout);
  }, [loading, loadError, reloadId]);

  function onNavigationChange(state: WebViewNavigation) {
    setCanGoBack(state.canGoBack);
  }

  function retry() {
    setLoadError('');
    setLoading(true);
    setReloadId((current) => current + 1);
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
            'User-Agent': MOBILE_CHROME_UA,
          },
        }}
        userAgent={MOBILE_CHROME_UA}
        style={styles.web}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        cacheEnabled={false}
        mixedContentMode="compatibility"
        setSupportMultipleWindows={false}
        injectedJavaScript={ROOT_READY_SCRIPT}
        onLoadStart={() => {
          setLoading(true);
          setLoadError('');
        }}
        onMessage={(event) => {
          if (event.nativeEvent.data === 'igrolet-ready') {
            setLoading(false);
            setLoadError('');
          }
        }}
        onError={(event) => setLoadError(event.nativeEvent.description || 'Не удалось загрузить сайт.')}
        onHttpError={(event) => setLoadError(`Сервер ответил ошибкой ${event.nativeEvent.statusCode}.`)}
        onNavigationStateChange={onNavigationChange}
      />
      {loading && !loadError && (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#702589" />
          <Text style={styles.loadingText}>Загружаем Игролёт…</Text>
        </View>
      )}
      {!!loadError && (
        <View style={styles.errorScreen}>
          <Text style={styles.errorTitle}>Игролёт не загрузился</Text>
          <Text style={styles.errorText}>{loadError}</Text>
          <Text style={styles.hintText}>Убедись, что сервер Игролёта запущен и интернет работает.</Text>
          <Pressable accessibilityRole="button" style={styles.retryButton} onPress={retry}>
            <Text style={styles.retryText}>Повторить</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fcfaff' },
  web: { flex: 1, backgroundColor: '#fcfaff' },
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

