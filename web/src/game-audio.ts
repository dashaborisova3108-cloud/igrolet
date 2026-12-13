const preferencesKey = "igrolet.audio.v1";

type Preference = "music" | "clicks";
type Preferences = Record<Preference, number>;
const defaults: Preferences = { music: 80, clicks: 72 };

function percent(value: unknown, fallback: number) {
  if (value === false) return 0;
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function loadPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
    return {
      music: percent(saved?.music, defaults.music),
      clicks: percent(saved?.clicks, defaults.clicks),
    };
  } catch {
    return { ...defaults };
  }
}

export const preferences = loadPreferences();
let track: HTMLAudioElement | null = null;
let audioContext: AudioContext | undefined;
let musicGain: GainNode | undefined;
let musicSource: MediaElementAudioSourceNode | undefined;
let lastClick = -Infinity;

function getAudioContext() {
  const safari = window as Window & { webkitAudioContext?: typeof AudioContext };
  const Context = window.AudioContext ?? safari.webkitAudioContext;
  if (!Context) return;
  if (!audioContext || audioContext.state === "closed") {
    audioContext = new Context();
    lastClick = -Infinity;
  }
  return audioContext;
}

function applyMusicVolume(fromControl = false) {
  if (!track) return;
  const level = preferences.music / 100;
  if (musicGain) {
    musicGain.gain.value = level;
    return;
  }
  track.volume = level;
  // Some mobile browsers ignore the media element volume setter.
  if (!fromControl || Math.abs(track.volume - level) < 0.005) return;
  const element = track;
  try {
    const audio = getAudioContext();
    if (!audio) return;
    const connect = () => {
      if (track !== element || musicGain || audio.state !== "running") return;
      const gain = audio.createGain();
      element.volume = 1;
      gain.gain.value = preferences.music / 100;
      musicSource = audio.createMediaElementSource(element);
      musicSource.connect(gain).connect(audio.destination);
      musicGain = gain;
    };
    if (audio.state === "running") connect();
    else void audio.resume().then(connect).catch(() => {});
  } catch {
    // Keep media playback available if volume routing is unsupported.
  }
}

function startMusic() {
  if (!preferences.music || document.hidden) return;
  if (!track) {
    track = new Audio();
    track.preload = "none";
    track.loop = true;
    track.src = `${import.meta.env.BASE_URL}audio/overworld-alt.mp3`;
    applyMusicVolume();
  }
  if (track.paused) void track.play().catch(() => {
    // Autoplay restrictions or a missing file must never break the game.
  });
}

function syncMusic() {
  // Keep an already playing track when another tab takes focus.
  if (!preferences.music) track?.pause();
  else startMusic();
}

export function setSoundPreference(name: Preference, level: number) {
  preferences[name] = percent(level, preferences[name]);
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(preferences));
  } catch {
    // Still keep the setting for this session when storage is disabled.
  }
  if (name === "music") {
    syncMusic();
    applyMusicVolume(true);
  }
}

export function previewButtonSound() {
  if (!preferences.clicks || document.hidden) return;

  try {
    const audio = getAudioContext();
    if (!audio) return;

    const play = () => {
      if (!preferences.clicks || document.hidden || audio.state !== "running") return;
      const t = audio.currentTime;
      if (t - lastClick < 0.028) return;
      lastClick = t;

      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(740, t);
      oscillator.frequency.exponentialRampToValueAtTime(310, t + 0.048);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(Math.max(0.0011, 0.09 * preferences.clicks / 100), t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.addEventListener("ended", () => {
        oscillator.disconnect();
        gain.disconnect();
      }, { once: true });
      oscillator.start(t);
      oscillator.stop(t + 0.056);
    };

    if (audio.state === "running") play();
    else void audio.resume().then(play).catch(() => {});
  } catch {
    // Some WebViews have no usable audio context.
  }
}

function handleClick(event: MouseEvent) {
  if (!event.isTrusted || event.button !== 0 || !(event.target instanceof Element)) return;
  if (event.target.closest("[data-no-app-sound]")) return;
  const button = event.target.closest('button, [role="button"], input[type="button"], input[type="submit"], summary');
  if (button?.closest(':disabled, [aria-disabled="true"]')) return;
  startMusic();
  if (button) previewButtonSound();
}

export function installGameAudio() {
  document.addEventListener("click", handleClick, true);
  document.addEventListener("visibilitychange", syncMusic);
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", syncMusic);
  startMusic();

  function pause() { track?.pause(); }

  return () => {
    document.removeEventListener("click", handleClick, true);
    document.removeEventListener("visibilitychange", syncMusic);
    window.removeEventListener("pagehide", pause);
    window.removeEventListener("pageshow", syncMusic);
    pause();
    track = null;
    musicSource?.disconnect();
    musicGain?.disconnect();
    musicSource = undefined;
    musicGain = undefined;
    void audioContext?.close().catch(() => {});
    audioContext = undefined;
    lastClick = -Infinity;
  };
}
