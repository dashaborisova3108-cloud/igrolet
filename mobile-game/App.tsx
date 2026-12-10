import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MakeGame } from './src/MakeGame';

type Screen = 'home' | 'create' | 'catalog';

const screenTitles: Record<Screen, string> = {
  home: 'Главная',
  create: 'Создание игры',
  catalog: 'Каталог игр',
};

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        {screen !== 'home' && (
          <Pressable onPress={() => setScreen('home')} style={styles.backButton}>
            <Text style={styles.backText}>← Назад</Text>
          </Pressable>
        )}

        <Text style={styles.brand}>ИГРОЛЁТ</Text>
        <Text style={styles.title}>{screenTitles[screen]}</Text>

        {screen === 'home' ? (
          <View style={styles.actions}>
            <ActionButton label="Создать игру" onPress={() => setScreen('create')} />
            <ActionButton label="Открыть каталог" onPress={() => setScreen('catalog')} secondary />
          </View>
        ) : screen === 'create' ? (
          <MakeGame />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.placeholderTitle}>Экран будет здесь</Text>
            <Text style={styles.placeholderText}>
              Пока это каркас приложения. Содержимое добавим по частям.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionButton({
  label,
  onPress,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.button, secondary && styles.secondaryButton]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F4FF' },
  container: { flexGrow: 1, padding: 24, paddingTop: 32 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12 },
  backText: { color: '#6555B7', fontSize: 16, fontWeight: '700' },
  brand: { color: '#7765D8', fontSize: 14, fontWeight: '900', letterSpacing: 2, marginTop: 18 },
  title: { color: '#25213B', fontSize: 30, fontWeight: '900', marginTop: 8 },
  actions: { gap: 14, marginTop: 36 },
  button: {
    backgroundColor: '#7765D8',
    borderRadius: 18,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  secondaryButton: { backgroundColor: '#E8E4FA' },
  secondaryButtonText: { color: '#51449A' },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 32,
    minHeight: 250,
    padding: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
  },
  placeholderTitle: { color: '#25213B', fontSize: 20, fontWeight: '800' },
  placeholderText: { color: '#77738B', fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
