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

export default function App() {
  const browser = useRef<WebView<{}>>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadId, setReloadId] = useState(0);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack) return false;
      browser.current?.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack]);

  function onNavigationChange(state: WebViewNavigation) {
    setCanGoBack(state.canGoBack);
  }

  function retry() {
    setLoadError(false);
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
          headers: { 'ngrok-skip-browser-warning': 'true' },
        }}
        style={styles.web}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        sharedCookiesEnabled
        thirdPartyCookiesEnabled
        startInLoadingState
        setSupportMultipleWindows={false}
        onLoadStart={() => setLoadError(false)}
        onError={() => setLoadError(true)}
        onNavigationStateChange={onNavigationChange}
        onShouldStartLoadWithRequest={({ url }) => url === 'about:blank' || url.startsWith('https://')}
        renderLoading={() => (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color="#702589" />
            <Text style={styles.loadingText}>Загружаем Игролёт…</Text>
          </View>
        )}
      />
      {loadError && (
        <View style={styles.errorScreen}>
          <Text style={styles.errorTitle}>Игролёт пока не отвечает</Text>
          <Text style={styles.errorText}>Проверь интернет и доступность сервера, затем попробуй ещё раз.</Text>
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
