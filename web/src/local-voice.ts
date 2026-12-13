const prefix = "/api/local-dictation";
const maxSeconds = 12;
const sampleRate = 16000;

export function localSpeechEnabled() {
  return import.meta.env.DEV && import.meta.env.VITE_LOCAL_DICTATION === "true"
    && location.hostname === "127.0.0.1" && window.isSecureContext
    && typeof navigator.mediaDevices?.getUserMedia === "function";
}

export async function localSpeechReady() {
  if (!localSpeechEnabled()) return false;
  try {
    const res = await fetch(prefix + "/health", { cache: "no-store", signal: AbortSignal.timeout(1800) });
    return res.ok && (await res.json()).engine === "vosk-local";
  } catch { return false; }
}

export function asPcm16(samples: Float32Array): ArrayBuffer {
  const pcm = new ArrayBuffer(samples.length * 2);
  const bytes = new DataView(pcm);
  samples.forEach((value,i) => {
    const sample = Math.max(-1, Math.min(1, value));
    bytes.setInt16(i * 2, sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767), true);
  });
  return pcm;
}

export type LocalRecording = { stop: () => void; cancel: () => void };

export async function startLocalRecording(
  onTranscribing: () => void,
  onTranscript: (text: string) => void,
  onError: (message: string) => void,
  signal: AbortSignal,
): Promise<LocalRecording> {
  if (!localSpeechEnabled()) throw new Error("Локальная диктовка недоступна.");
  const audio = new AudioContext();
  let stream: MediaStream | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let processor: ScriptProcessorNode | undefined;
  const chunks: Float32Array[] = [];
  let count = 0;
  let timer: number | undefined;
  let stopped = false;

  function disconnect() {
    window.clearTimeout(timer);
    if (processor) processor.onaudioprocess = null;
    source?.disconnect();
    processor?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    if (audio.state !== "closed") void audio.close().catch(() => {});
  }

  function cancel() {
    if (stopped) return;
    stopped = true;
    disconnect();
  }
  signal.addEventListener("abort", cancel, { once: true });
  const cleanListener = () => signal.removeEventListener("abort", cancel);
  const rate = audio.sampleRate;

  async function stop() {
    if (stopped) return;
    stopped = true;
    cleanListener();
    disconnect(); // Stop the physical microphone as soon as the user stops.
    if (signal.aborted) return;
    onTranscribing();
    try {
      if (count < rate * 0.18) throw new Error("Запись слишком короткая. Попробуй ещё раз.");
      const size = Math.floor(count * sampleRate / rate);
      const converter = new OfflineAudioContext(1, size, sampleRate);
      const from = converter.createBuffer(1, count, rate);
      const channel = from.getChannelData(0);
      let offset = 0;
      for (const chunk of chunks) {
        channel.set(chunk, offset);
        offset += chunk.length;
      }
      const node = converter.createBufferSource();
      node.buffer = from;
      node.connect(converter.destination);
      node.start();
      const rendered = await converter.startRendering();
      signal.throwIfAborted();
      const r = await fetch(prefix + "/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-Igrolet-Local-Dictation": "1" },
        body: asPcm16(rendered.getChannelData(0)),
        cache: "no-store",
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });
      if (!r.ok) throw new Error("Локальный диктофон не ответил. Проверь окно Vosk.");
      const data = await r.json();
      const text = typeof data.text === "string" ? data.text.trim() : "";
      if (!text) throw new Error("Не удалось расслышать слова. Попробуй ещё раз.");
      if (!signal.aborted) onTranscript(text);
    } catch (problem) {
      if (!signal.aborted) onError(problem instanceof Error ? problem.message : "Не удалось распознать речь.");
    }
  }

  try {
    void audio.resume().catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      video: false,
    });
    if (stopped || signal.aborted) {
      stream.getTracks().forEach((track) => track.stop());
      throw new DOMException("Aborted", "AbortError");
    }
    source = audio.createMediaStreamSource(stream);
    processor = audio.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = ({ inputBuffer }) => {
      if (stopped) return;
      const frame = inputBuffer.getChannelData(0);
      const length = Math.min(frame.length, Math.max(0, Math.floor(rate * maxSeconds) - count));
      if (length > 0) chunks.push(frame.slice(0, length));
      count += length;
      if (count >= rate * maxSeconds) void stop();
    };
    source.connect(processor);
    // Keep processing alive without playing back the microphone.
    const muted = audio.createGain();
    muted.gain.value = 0;
    processor.connect(muted).connect(audio.destination);
    timer = window.setTimeout(() => void stop(), maxSeconds * 1000);
    return { stop: () => void stop(), cancel: () => { cleanListener(); cancel(); } };
  } catch (problem) {
    cleanListener();
    cancel();
    if (problem instanceof DOMException && problem.name === "NotAllowedError")
      throw new Error("Разреши микрофон для этой страницы или напиши текст вручную.");
    throw problem;
  }
}
