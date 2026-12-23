/**
 * Single-shot mic recording, and Azure pronunciation scoring on top of it.
 *
 * Used by the Finish quiz cards so none of them re-implements the recorder
 * lifecycle. The Sentence view uses the lower-level startMicRecording
 * directly because its UX is richer (hold-to-talk with M key, ESC cancel,
 * evaluating state shared with the parent).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { PronunciationScoreResponse, WordScore } from "../api/types";
import { onAppPause } from "./native";
import {
  bandsByTokenIndex,
  scoreAudio,
  startMicRecording,
  type MicRecorder,
  type PronunciationError,
  type ScoreBand,
} from "./pronunciation";
import { startSilenceDetector, type MicLevel } from "./silenceDetector";
import { stop as stopTTS } from "./tts";

export type MicScorerPhase = "idle" | "recording" | "scoring" | "scored" | "error";

export interface MicScorerResult {
  overallScore: number;
  recognizedText: string;
  words: WordScore[];
  bands: Record<number, ScoreBand>;
  raw: PronunciationScoreResponse;
}

export interface UseMicTake<T> {
  /** A take settles in "scored" or in "error": a card has to offer a way on from both. */
  phase: MicScorerPhase;
  analyser: AnalyserNode | null;
  /** Live capture-quality verdict while recording (issue #120, point 1). */
  level: MicLevel;
  result: T | null;
  error: PronunciationError | null;
  /** Start recording. No-op if already recording or scoring. */
  start: () => Promise<void>;
  /** Stop recording and hand the audio over for scoring. */
  stop: () => Promise<void>;
  /** Cancel without scoring. */
  cancel: () => void;
  /** Reset to idle (clears result + error). For "try again" affordances. */
  reset: () => void;
}

// Safety net only — the silence detector usually stops well before this.
// Set high enough that even slow speakers reciting a full sentence finish
// inside it, but bounded so the recorder doesn't leak when something
// upstream of the detector misbehaves.
const HARD_TIMEOUT_MS = 20_000;

/** One recording at a time, handed to `score`, which must reject with a PronunciationError. */
export function useMicTake<T>(score: (audio: Blob) => Promise<T>): UseMicTake<T> {
  const [phase, setPhase] = useState<MicScorerPhase>("idle");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [level, setLevel] = useState<MicLevel>("silent");
  const [result, setResult] = useState<T | null>(null);
  const [error, setError] = useState<PronunciationError | null>(null);
  const recorderRef = useRef<MicRecorder | null>(null);
  const epochRef = useRef(0);
  const startingRef = useRef(false);
  const autoStopRef = useRef<number | null>(null);
  const silenceCleanupRef = useRef<(() => void) | null>(null);
  const phaseRef = useRef<MicScorerPhase>("idle");
  phaseRef.current = phase;

  const clearTimers = useCallback(() => {
    if (autoStopRef.current !== null) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (silenceCleanupRef.current !== null) {
      silenceCleanupRef.current();
      silenceCleanupRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    epochRef.current += 1;
    clearTimers();
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setAnalyser(null);
    setPhase("idle");
  }, [clearTimers]);

  const stop = useCallback(async () => {
    if (phaseRef.current !== "recording" || recorderRef.current === null) return;
    clearTimers();
    const rec = recorderRef.current;
    recorderRef.current = null;
    setAnalyser(null);
    setPhase("scoring");
    try {
      const blob = await rec.stop();
      if (!blob || blob.size === 0) {
        setError({ kind: "no_speech" });
        setPhase("error");
        return;
      }
      setResult(await score(blob));
      setError(null);
      setPhase("scored");
    } catch (e) {
      setError(e as PronunciationError);
      setPhase("error");
    }
  }, [clearTimers, score]);

  const start = useCallback(async () => {
    if (
      startingRef.current ||
      phaseRef.current === "recording" ||
      phaseRef.current === "scoring"
    ) return;
    startingRef.current = true;
    const epoch = epochRef.current;
    setError(null);
    setResult(null);
    stopTTS(); // never record over Klara's voice
    try {
      const rec = await startMicRecording();
      if (epoch !== epochRef.current) {
        rec.cancel();
        return;
      }
      stopTTS(); // nor over what she was asked to say while the mic was opening
      recorderRef.current = rec;
      setAnalyser(rec.analyser);
      setPhase("recording");
      // Primary stop trigger: 1.5s of silence after the user has had at
      // least 800ms to start speaking. Wrapped as a ref so cancel() /
      // stop() can tear it down without depending on this closure.
      setLevel("silent");
      silenceCleanupRef.current = startSilenceDetector(
        rec.analyser,
        () => {
          silenceCleanupRef.current = null;
          void stop();
        },
        { onLevel: setLevel },
      );
      // Safety net in case the detector misbehaves on a flaky mic.
      autoStopRef.current = window.setTimeout(() => {
        void stop();
      }, HARD_TIMEOUT_MS);
    } catch (e) {
      setError(e as PronunciationError);
      setPhase("error");
    } finally {
      startingRef.current = false;
    }
  }, [stop]);

  const reset = useCallback(() => {
    cancel();
    setResult(null);
    setError(null);
    setPhase("idle");
  }, [cancel]);

  useEffect(
    () => onAppPause(() => {
      // Always invalidate a pending start: going to the background must make
      // any in-flight getUserMedia unusable, whatever phase we are in.
      epochRef.current += 1;
      // Tearing down is the conditional half. Cancelling an already-scored
      // turn would reset the phase while keeping the bands, and StoryFinish
      // then shows neither the mic nor Next.
      if (phaseRef.current === "recording") cancel();
    }),
    [cancel],
  );

  useEffect(() => {
    return () => cancel();
  }, [cancel]);

  return {
    phase,
    analyser,
    level: phase === "recording" ? level : "silent",
    result,
    error,
    start,
    stop,
    cancel,
    reset,
  };
}

/** A take scored against the text the learner had to say. */
export function useMicScorer(
  referenceText: string,
  language: string,
): UseMicTake<MicScorerResult> {
  const score = useCallback(
    async (audio: Blob): Promise<MicScorerResult> => {
      const resp = await scoreAudio(audio, referenceText, language);
      return {
        // Use pure phoneme accuracy, not Azure's `pronunciation` compositum
        // (which blends accuracy + fluency + completeness). Compositum was
        // penalising slow learners who paused between words — the user said
        // the right phonemes but the score said otherwise. Issue #40.
        overallScore: resp.scores.accuracy,
        recognizedText: resp.recognized_text,
        words: resp.words,
        bands: bandsByTokenIndex(referenceText, resp.words),
        raw: resp,
      };
    },
    [language, referenceText],
  );
  return useMicTake(score);
}
