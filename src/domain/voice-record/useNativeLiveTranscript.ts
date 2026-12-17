import { useCallback, useEffect, useRef, useState } from "react";

type Listener = { remove: () => Promise<void> };
type CaptionEvent = { text?: string; isFinal?: boolean; sessionId?: string };
type NativeCaption = {
  start: (options: { sampleRate: number; sessionId: string }) => Promise<void>;
  stop: (options: { sessionId: string }) => Promise<void>;
  write: (options: { audio: string; sessionId: string }) => Promise<void>;
  addListener: (event: string, callback: (data: CaptionEvent) => void) => Promise<Listener>;
};

type CaptionWindow = Window & { Capacitor?: { getPlatform?: () => string; Plugins?: { LiveCaption?: NativeCaption } } };

type CaptionSession = {
  id: string;
  plugin: NativeCaption;
  context: AudioContext;
  source?: MediaStreamAudioSourceNode;
  processor?: ScriptProcessorNode;
  listeners: Listener[];
  restartTimer?: number;
};

function getCapacitor() {
  return (window as CaptionWindow).Capacitor;
}

export function usesNativeCaption() {
  const capacitor = getCapacitor();
  const platform = capacitor?.getPlatform?.();
  return platform === "ios" || (platform === "android" && !!capacitor?.Plugins?.LiveCaption);
}

function encodePcm(samples: Float32Array) {
  const bytes = new Uint8Array(samples.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, value < 0 ? value * 32768 : value * 32767, true);
  }
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export default function useNativeLiveTranscript() {
  const [transcript, setTranscript] = useState("");
  const [captionMessage, setCaptionMessage] = useState("");
  const resources = useRef<CaptionSession | null>(null);

  const stopListening = useCallback(() => {
    const active = resources.current;
    resources.current = null;
    if (!active) return;
    window.clearTimeout(active.restartTimer);
    if (active.processor) {
      active.processor.onaudioprocess = null;
      active.processor.disconnect();
    }
    active.source?.disconnect();
    void active.context.close().catch(() => {});
    active.listeners.forEach((listener) => { void listener.remove().catch(() => {}); });
    void active.plugin.stop({ sessionId: active.id }).catch(() => {});
  }, []);

  useEffect(() => stopListening, [stopListening]);

  const prepare = useCallback(() => {
    stopListening();
    setTranscript("");
    setCaptionMessage("");
    const plugin = getCapacitor()?.Plugins?.LiveCaption;
    const isIOS = getCapacitor()?.getPlatform?.() === "ios";
    if (!plugin) {
      if (isIOS) setCaptionMessage("실시간 자막을 사용하려면 앱을 다시 설치해주세요.");
      return;
    }
    try {
      // iOS requires audio playback to be unlocked during the user's recording gesture.
      const id = crypto.randomUUID();
      const context = new AudioContext();
      resources.current = { id, plugin, context, listeners: [] };
      void context.resume().catch(() => {});
    } catch {
      if (isIOS) setCaptionMessage("실시간 자막을 사용할 수 없어요. 녹음 후 분석할게요.");
    }
  }, [stopListening]);

  const startListening = useCallback((track: MediaStreamTrack) => {
    const session = resources.current;
    if (!session) return;
    const active = session;
    const { plugin, context, id } = active;
    const isIOS = getCapacitor()?.getPlatform?.() === "ios";
    const isActive = () => resources.current === active;
    let saved = "";
    let acceptingAudio = false;
    let pendingWrites = 0;

    const fail = () => {
      if (!isActive()) return;
      stopListening();
      if (isIOS) setCaptionMessage("실시간 자막을 사용할 수 없어요. 녹음 후 분석할게요.");
    };

    const begin = async () => {
      if (!isActive() || track.readyState !== "live") return;
      await plugin.start({ sampleRate: context.sampleRate, sessionId: id });
      if (isActive() && track.readyState === "live") acceptingAudio = true;
      else if (isIOS) await plugin.stop({ sessionId: id });
    };

    async function listen(event: string, callback: (data: CaptionEvent) => void) {
      const listener = await plugin.addListener(event, (data) => {
        if (isActive() && (!data.sessionId || data.sessionId === id)) callback(data);
      });
      if (isActive()) active.listeners.push(listener);
      else await listener.remove();
    }

    void (async () => {
      try {
        await listen("caption", (event) => {
          if (!event.text) return;
          const text = [saved, event.text].filter(Boolean).join(" ");
          setTranscript(text);
          if (event.isFinal && acceptingAudio) {
            saved = text;
            acceptingAudio = false;
            active.restartTimer = window.setTimeout(() => { void begin().catch(fail); }, 250);
          }
        });
        if (!isActive()) return;
        await listen("captionError", () => {
          acceptingAudio = false;
          if (isIOS) fail();
        });
        if (!isActive() || track.readyState !== "live") return;
        const source = active.source = context.createMediaStreamSource(new MediaStream([track]));
        const processor = active.processor = context.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (event) => {
          // Keep microphone audio inaudible and bound outstanding native writes.
          event.outputBuffer.getChannelData(0).fill(0);
          if (!acceptingAudio || !isActive() || pendingWrites >= 4) return;
          pendingWrites++;
          void plugin.write({ audio: encodePcm(event.inputBuffer.getChannelData(0)), sessionId: id })
            .catch(() => { if (isIOS) fail(); })
            .finally(() => { pendingWrites--; });
        };
        source.connect(processor);
        processor.connect(context.destination);
        await context.resume();
        await begin();
      } catch {
        fail();
      }
    })();
  }, [stopListening]);

  return { transcript, captionMessage, prepare, startListening, stopListening };
}
