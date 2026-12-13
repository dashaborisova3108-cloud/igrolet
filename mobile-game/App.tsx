import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import WebView from 'react-native-webview';
import { releaseUrl, shouldLoad } from './src/release-url';

const url = releaseUrl(process.env.EXPO_PUBLIC_IGROLET_URL);

export default function App() {
  // WebView 14 defaults its extra-props type to undefined in its declarations.
  // unknown keeps the library's standard props without adding any custom ones.
  const view = useRef<WebView<unknown>>(null);
  const canGoBack = useRef(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current || !view.current) return false;
      view.current.goBack();
      return true;
    });
    return () => back.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        {url ? (
          <WebView<unknown>
            key={attempt}
            ref={view}
            style={styles.web}
            source={{ uri: url }}
            mediaPlaybackRequiresUserAction={false}
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={(request) => shouldLoad(request.url, url)}
            onNavigationStateChange={(state) => { canGoBack.current = state.canGoBack; }}
            onOpenWindow={() => {}}
            onContentProcessDidTerminate={() => setAttempt((n) => n + 1)}
            onRenderProcessGone={() => setAttempt((n) => n + 1)}
            startInLoadingState
            renderLoading={() => (
              <View accessibilityLiveRegion="polite" style={styles.loader}>
                <ActivityIndicator size="large" color="#596e25" />
                <Text style={styles.text}>Открываем Игролёт…</Text>
              </View>
            )}
            renderError={() => (
              <Message
                title="Игролёт пока не открылся"
                text="Проверь, есть ли интернет, и попробуй ещё раз."
                onRetry={() => { canGoBack.current = false; setAttempt((n) => n + 1); }}
              />
            )}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            mixedContentMode="never"
            thirdPartyCookiesEnabled={false}
            sharedCookiesEnabled={false}
            javaScriptCanOpenWindowsAutomatically={false}
            geolocationEnabled={false}
            allowsLinkPreview={false}
            dataDetectorTypes="none"
            contentInsetAdjustmentBehavior="never"
          />
        ) : (
          <Message
            title="Игролёт ещё не подключён"
            text="В этой сборке не указан HTTPS-адрес сервера Игролёта. Попроси установить готовую версию приложения."
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Message({ title, text, onRetry }: { title: string; text: string; onRetry?: () => void }) {
  return (
    <View style={styles.message}>
      <Text style={styles.brand}>ИГРОЛЁТ</Text>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.button}>
          <Text style={styles.buttonText}>Повторить</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f5f6ef' },
  web: { flex: 1, backgroundColor: '#f5f6ef' },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#f5f6ef' },
  message: { flex: 1, justifyContent: 'center', gap: 16, padding: 28 },
  brand: { fontSize: 14, fontWeight: '900', letterSpacing: 2, color: '#596e25' },
  title: { fontSize: 29, fontWeight: '800', color: '#212938' },
  text: { fontSize: 17, lineHeight: 25, color: '#394439' },
  button: { minHeight: 50, backgroundColor: '#ccf57d', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 17, fontWeight: '800', color: '#212938' },
});
