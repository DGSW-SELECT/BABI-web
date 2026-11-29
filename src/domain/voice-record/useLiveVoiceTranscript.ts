import { useCallback, useEffect, useRef, useState } from "react";

type LocalSpeechOptions = { langs: string[]; processLocally: true };
type PackStatus = "unavailable" | "downloadable" | "downloading" | "available";
type RecognitionResult = ArrayLike<{ transcript: string }>;

interface LocalRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: (track?: MediaStreamTrack) => void;
  abort: () => void;
}

interface RecognitionConstructor {
  new (): LocalRecognition;
  available?: (options: LocalSpeechOptions) => Promise<PackStatus>;
}

const language = "ko-KR";

type RecognitionMode = {
  Recognition: RecognitionConstructor;
  onDevice: boolean;
};

async function prepareKoreanRecognition(): Promise<RecognitionMode | null> {
  const speechWindow = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  const browserRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
  if (!browserRecognition) return null;

  const localRecognition = [speechWindow.SpeechRecognition, speechWindow.webkitSpeechRecognition]
    .find((candidate) => candidate?.available && "processLocally" in candidate.prototype);
  if (localRecognition?.available) {
    try {
      const status = await localRecognition.available({ langs: [language], processLocally: true });
      if (status === "available") return { Recognition: localRecognition, onDevice: true };
    } catch {
      // Availability of optional language packs varies by browser.
    }
  }
  return { Recognition: browserRecognition, onDevice: false };
}

export default function useLiveVoiceTranscript() {
  const [transcript, setTranscript] = useState("");
  const pendingRef = useRef<Promise<RecognitionMode | null> | null>(null);
  const recognitionRef = useRef<LocalRecognition | null>(null);
  const restartRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stopListening = useCallback(() => {
    pendingRef.current = null;
    clearTimeout(restartRef.current);
    restartRef.current = undefined;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (!recognition) return;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition.abort();
  }, []);

  useEffect(() => stopListening, [stopListening]);

  const prepare = useCallback(() => {
    stopListening();
    setTranscript("");
    pendingRef.current = prepareKoreanRecognition();
  }, [stopListening]);

  const startListening = useCallback((track: MediaStreamTrack) => {
    const pending = pendingRef.current;
    if (!pending) return;
    void pending.then((mode) => {
      if (!mode) return;
      const { Recognition } = mode;
      let previousText = "";
      let onDevice = mode.onDevice;

      function listen() {
        if (pendingRef.current !== pending || track.readyState !== "live") return;

        try {
          const recognition = new Recognition();
          recognition.lang = language;
          recognition.continuous = true;
          recognition.interimResults = true;
          if ("processLocally" in recognition) recognition.processLocally = onDevice;

          let currentText = "";
          let hadError = false;
          let retry = false;
          recognitionRef.current = recognition;
          recognition.onresult = ({ results }) => {
            if (recognitionRef.current !== recognition) return;
            currentText = Array.from(results, (result) => result[0]?.transcript.trim())
              .filter(Boolean)
              .join(" ");
            setTranscript([previousText, currentText].filter(Boolean).join(" "));
          };
          recognition.onerror = ({ error }) => {
            hadError = true;
            if (onDevice && error === "language-not-supported") {
              onDevice = false;
              retry = true;
            } else if (error === "no-speech") {
              retry = true;
            }
          };
          recognition.onend = () => {
            if (recognitionRef.current !== recognition) return;
            recognitionRef.current = null;
            previousText = [previousText, currentText].filter(Boolean).join(" ");
            if (retry || (!hadError && currentText)) {
              restartRef.current = setTimeout(listen, 250);
            }
          };

          if (onDevice) {
            try {
              recognition.start(track);
            } catch {
              recognition.start();
            }
          } else {
            recognition.start();
          }
        } catch {
          stopListening();
        }
      }

      listen();
    });
  }, [stopListening]);

  return { transcript, prepare, startListening, stopListening };
}
