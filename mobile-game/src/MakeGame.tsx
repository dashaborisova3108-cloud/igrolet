import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ideaOptions, type Choice, type Game, type Idea } from './game';

const ideaFields = [
  { key: 'place', title: 'Где?' },
  { key: 'hero', title: 'Кто герой?' },
  { key: 'goal', title: 'Какая цель?' },
] as const;

export function MakeGame() {
  const [idea, setIdea] = useState<Partial<Idea>>({});
  const [game, setGame] = useState<Game | null>(null);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [clues, setClues] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function generateGame() {
    const apiUrl = process.env.EXPO_PUBLIC_GAME_API_URL;
    if (!apiUrl) {
      setError('Не настроен адрес сервера игры.');
      return;
    }

    setBusy(true);
    setError('');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(apiUrl.replace(/\/$/, '') + '/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(idea),
        signal: controller.signal,
      });
      if (!response.ok) {
        const failure = await response.json();
        setError(failure.error || 'Не удалось создать игру. Попробуй ещё раз.');
        return;
      }

      setGame(await response.json());
      setSceneIndex(0);
      setChoice(null);
      setClues(0);
    } catch {
      setError('Не получилось связаться с сервером игры. Попробуй ещё раз.');
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  if (game) {
    const scene = game.scenes[sceneIndex];
    return (
      <View style={styles.section}>
        <Text style={styles.heading}>{game.title}</Text>
        {scene ? (
          <>
            <Text style={styles.description}>{scene.text}</Text>
            {choice ? (
              <>
                <Text accessibilityLiveRegion="polite" style={styles.description}>
                  {choice.consequence}
                </Text>
                <GameButton
                  label={sceneIndex + 1 === game.scenes.length ? 'Узнать финал' : 'Дальше'}
                  onPress={() => {
                    if (choice.findsClue) setClues(clues + 1);
                    setChoice(null);
                    setSceneIndex(sceneIndex + 1);
                  }}
                />
              </>
            ) : scene.choices.map((option) => (
              <GameButton key={option.label} label={option.label} onPress={() => setChoice(option)} />
            ))}
          </>
        ) : (
          <>
            <Text style={styles.description}>
              {clues >= 2 ? game.endings.withClues : game.endings.withoutClues}
            </Text>
            <GameButton label="Создать ещё игру" onPress={() => setGame(null)} />
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.section}>
      {ideaFields.map(({ key, title }) => (
        <View key={key} style={styles.options}>
          <Text style={styles.heading}>{title}</Text>
          {ideaOptions[key].map((option) => (
            <GameButton
              key={option}
              label={option}
              selected={idea[key] === option}
              disabled={busy}
              onPress={() => setIdea({ ...idea, [key]: option })}
            />
          ))}
        </View>
      ))}
      <GameButton
        label={busy ? 'Придумываю игру…' : 'Создать игру'}
        disabled={busy || !idea.place || !idea.hero || !idea.goal}
        onPress={generateGame}
      />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function GameButton({ label, onPress, disabled = false, selected }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        selected === false && styles.option,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, selected === false && styles.optionText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16, marginTop: 24 },
  options: { gap: 8 },
  heading: { color: '#25213B', fontSize: 20, fontWeight: '800' },
  description: { color: '#25213B', fontSize: 20, lineHeight: 28 },
  button: { minHeight: 48, padding: 12, justifyContent: 'center', borderRadius: 14, backgroundColor: '#5946B4' },
  option: { backgroundColor: '#E8E4FA' },
  disabled: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  optionText: { color: '#423582' },
  error: { color: '#921D38', fontSize: 16 },
});
