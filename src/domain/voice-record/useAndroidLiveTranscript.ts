import { useCallback, useEffect, useRef, useState } from "react";

type Listener = { remove: () => Promise<void> };
type NativeCaption = {
  start: (options: { sampleRate: number }) => Promise<void>;
  stop: () => Promise<void>;
  write: (options: { audio: string }) => Promise<void>;
  addListener: (event: string, callback: (data: { text?: string; isFinal?: boolean }) => void) => Promise<Listener>;
};

type CaptionWindow = Window & { Capacitor?: { getPlatform?: () => string; Plugins?: { LiveCaption?: NativeCaption } } };

export function supportsAndroidCaption() {
  const capacitor = (window as CaptionWindow).Capacitor;
  return capacitor?.getPlatform?.() === "android" && !!capacitor.Plugins?.LiveCaption;
}

export default function useAndroidLiveTranscript() {
  const [transcript, setTranscript] = useState("");
  const session = useRef(0);
  const resources = useRef<{ context: AudioContext; source: MediaStreamAudioSourceNode; processor: ScriptProcessorNode; listeners: Listener[] } | null>(null);

  const stopListening = useCallback(() => {
    session.current++;
    const plugin = (window as CaptionWindow).Capacitor?.Plugins?.LiveCaption;
    const active = resources.current;
    resources.current = null;
    if (active) {
      active.processor.onaudioprocess = null;
      active.processor.disconnect();
      active.source.disconnect();
      void active.context.close().catch(() => {});
      active.listeners.forEach((listener) => { void listener.remove().catch(() => {}); });
    }
    void plugin?.stop().catch(() => {});
  }, []);
  useEffect(() => stopListening, [stopListening]);
  const prepare = useCallback(() => { stopListening(); setTranscript(""); }, [stopListening]);
  const startListening = useCallback((track: MediaStreamTrack) => {
    const plugin = (window as CaptionWindow).Capacitor?.Plugins?.LiveCaption;
    if (!plugin) return;
    const id = ++session.current;
    void (async () => {
      let context: AudioContext | undefined;
      const listeners: Listener[] = [];
      try {
        context = new AudioContext();
        const source = context.createMediaStreamSource(new MediaStream([track]));
        const processor = context.createScriptProcessor(4096, 1, 1);
        let saved = "";
        let acceptingAudio = false;
        const begin = async () => {
          if (session.current !== id || track.readyState !== "live") return;
          await plugin.start({ sampleRate: context!.sampleRate });
          if (session.current === id) acceptingAudio = true;
          else await plugin.stop();
        };
        listeners.push(await plugin.addListener("caption", (event) => {
          if (session.current !== id || !event.text) return;
          setTranscript([saved, event.text].filter(Boolean).join(" "));
          if (event.isFinal) {
            saved = [saved, event.text].filter(Boolean).join(" ");
            acceptingAudio = false;
            window.setTimeout(() => { void begin().catch(() => {}); }, 250);
          }
        }));
        listeners.push(await plugin.addListener("captionError", () => { acceptingAudio = false; }));
        if (session.current !== id) { await Promise.all(listeners.map((listener) => listener.remove())); await context.close(); return; }
        resources.current = { context, source, processor, listeners };
        processor.onaudioprocess = (event) => {
          if (!acceptingAudio || session.current !== id) return;
          const samples = event.inputBuffer.getChannelData(0);
          const bytes = new Uint8Array(samples.length * 2);
          const view = new DataView(bytes.buffer);
          for (let i = 0; i < samples.length; i++) {
            const value = Math.max(-1, Math.min(1, samples[i]));
            view.setInt16(i * 2, value < 0 ? value * 32768 : value * 32767, true);
          }
          let binary = "";
          for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
          void plugin.write({ audio: btoa(binary) }).catch(() => {});
        };
        source.connect(processor);
        processor.connect(context.destination);
        await context.resume();
        await begin();
      } catch {
        if (session.current === id) stopListening();
        else { await Promise.all(listeners.map((listener) => listener.remove().catch(() => {}))); if (context && context.state !== "closed") await context.close(); }
      }
    })();
  }, [stopListening]);
  return { transcript, prepare, startListening, stopListening };
}
