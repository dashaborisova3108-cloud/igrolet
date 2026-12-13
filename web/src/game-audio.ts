const preferencesKey = "igrolet.audio.v1";

type Preference = "music" | "clicks";
type Preferences = Record<Preference, boolean>;

function loadPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
    return { music: saved?.music !== false, clicks: saved?.clicks !== false };
  } catch {
    return { music: true, clicks: true };
  }
}

export const preferences = loadPreferences();
let track: HTMLAudioElement | null = null;
let audioContext: AudioContext | undefined;
let unlocked = false;
let lastClick = -Infinity;

function startMusic() {
  if (!unlocked || !preferences.music || document.hidden) return;
  if (!track) {
    track = new Audio();
    track.preload = "none";
    track.loop = true;
    track.volume = 0.8;
    track.src = `${import.meta.env.BASE_URL}audio/overworld-alt.mp3`;
  }
  if (track.paused) void track.play().catch(() => {
    // Autoplay restrictions or a missing file must never break the game.
  });
}

function syncMusic() {
  if (document.hidden || !preferences.music) track?.pause();
  else startMusic();
}

export function setSoundPreference(name: Preference, enabled: boolean) {
  preferences[name] = enabled;
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(preferences));
  } catch {
    // Still keep the setting for this session when storage is disabled.
  }
  if (name === "music") {
    if (enabled) unlocked = true;
    syncMusic();
  }
}

function buttonClick() {
  if (!preferences.clicks || document.hidden) return;

  try {
    const safari = window as Window & { webkitAudioContext?: typeof AudioContext };
    const Context = window.AudioContext ?? safari.webkitAudioContext;
    if (!Context) return;
    if (!audioContext || audioContext.state === "closed") {
      audioContext = new Context();
      lastClick = -Infinity;
    }
    const audio = audioContext;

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
      gain.gain.linearRampToValueAtTime(0.065, t + 0.003);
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
  unlocked = true;
  startMusic();
  if (button) buttonClick();
}

export function installGameAudio() {
  document.addEventListener("click", handleClick, true);
  document.addEventListener("visibilitychange", syncMusic);
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", syncMusic);

  function pause() { track?.pause(); }

  return () => {
    document.removeEventListener("click", handleClick, true);
    document.removeEventListener("visibilitychange", syncMusic);
    window.removeEventListener("pagehide", pause);
    window.removeEventListener("pageshow", syncMusic);
    pause();
    track = null;
    unlocked = false;
    void audioContext?.close().catch(() => {});
    audioContext = undefined;
    lastClick = -Infinity;
  };
}
