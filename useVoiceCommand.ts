
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { parseIntent } from "./intents";
import { useStore } from "./useStore";

import type {
  ClientMessage,
  VoiceIntent,
} from "./types/system";

interface SpeechRecognitionResultEvent extends Event {
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface LocalSpeechRecognition extends EventTarget {
  lang: string;
  processLocally: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionConstructor {
  new (): LocalSpeechRecognition;
  prototype: {
    processLocally?: boolean;
  };
}

export function useVoiceCommand(
  send: (message: ClientMessage) => void,
  onShowLogs: () => void
) {
  const [analyser, setAnalyser] =
    useState<AnalyserNode | null>(null);

  const rec = useRef<LocalSpeechRecognition | null>(null);

  const audio = useRef<{
    ctx: AudioContext;
    stream: MediaStream;
  } | null>(null);

  const stopAudio = useCallback(() => {
    audio.current?.stream
      .getTracks()
      .forEach((track) => track.stop());

    if (audio.current?.ctx.state !== "closed") {
      void audio.current?.ctx.close();
    }

    audio.current = null;
    setAnalyser(null);
  }, []);

  const execute = useCallback(
    (text: string) => {
      const { conn, addLog } = useStore.getState();

      useStore.setState({
        voice: "PROCESSING",
      });

      const intent: VoiceIntent | null =
        parseIntent(text);

      const fail = (notice: string) => {
        useStore.setState({
          voice: "IDLE",
          notice,
        });

        addLog({
          category: "error",
          message: notice,
        });
      };

      if (conn !== "secure") {
        fail("Unlock the session first");
        return;
      }

      if (!intent) {
        fail(`Not a known command: "${text}"`);
        return;
      }

      addLog({
        category: "voice",
        message: text,
      });

      if (intent.type === "voiceLock") {
        send({ kind: "lock" });

        useStore.setState({
          voice: "IDLE",
        });

        return;
      }

      if (intent.type === "showLogs") {
        onShowLogs();

        useStore.setState({
          voice: "IDLE",
        });

        return;
      }

      if (
        intent.type === "lockAll" &&
        !window.confirm("Lock all nodes?")
      ) {
        useStore.setState({
          voice: "IDLE",
        });

        return;
      }

      useStore.setState({
        voice: "EXECUTING",
      });

      send({
        kind: "command",
        intent,
      });
    },
    [send, onShowLogs]
  );

  const listen = useCallback(async () => {
    if (rec.current) {
      rec.current.stop();
      return;
    }

    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };

    const Speech =
      speechWindow.SpeechRecognition ??
      speechWindow.webkitSpeechRecognition;

    if (
      !Speech ||
      !("processLocally" in Speech.prototype)
    ) {
      useStore.setState({
        notice:
          "On-device speech recognition is unavailable. Type a command instead.",
      });

      return;
    }

    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true,
        });

      const ctx = new AudioContext();
      const node = ctx.createAnalyser();

      node.fftSize = 256;

      ctx
        .createMediaStreamSource(stream)
        .connect(node);

      audio.current = {
        ctx,
        stream,
      };

      setAnalyser(node);

      const recognition = new Speech();

      recognition.lang = "en-US";
      recognition.processLocally = true;

      recognition.onresult = (event) => {
        const transcript =
          event.results[0]?.[0]?.transcript;

        if (transcript) {
          execute(transcript);
        }
      };

      recognition.onerror = (event) => {
        useStore.setState({
          notice: `Voice error: ${event.error}. You can type instead.`,
        });
      };

      recognition.onend = () => {
        rec.current = null;
        stopAudio();

        if (
          useStore.getState().voice === "LISTENING"
        ) {
          useStore.setState({
            voice: "IDLE",
          });
        }
      };

      rec.current = recognition;

      recognition.start();

      useStore.setState({
        voice: "LISTENING",
        notice: "Speak a command",
      });
    } catch {
      stopAudio();

      useStore.setState({
        voice: "IDLE",
        notice:
          "Microphone unavailable. Check browser permission.",
      });
    }
  }, [execute, stopAudio]);

  useEffect(() => {
    return () => {
      rec.current?.abort();
      rec.current = null;
      stopAudio();
    };
  }, [stopAudio]);

  return {
    listen,
    execute,
    analyser,
  };
}
