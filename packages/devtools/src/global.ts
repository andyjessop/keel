/**
 * Exposes the recorder on `globalThis` in development builds, so an agent
 * driving a real browser can read the app's Redux events directly:
 *
 * ```js
 * keel.actions()   // every action type the store has seen, oldest first
 * keel.capture()   // JSON Lines: legend, actions with payloads, and current state
 * keel.state()     // the store's current state
 * ```
 *
 * Only install it in development (`import.meta.env.DEV`).
 */
import type { ReduxRecorder } from "./redux-recorder.ts";

export interface KeelDevtoolsGlobal {
  /** Every action type the recorder still holds, oldest first. */
  actions(): string[];
  /** The recent window as JSON Lines, ending with the current state. */
  capture(): string;
  /** The store's current state. */
  state(): unknown;
  /** Starts a recording that survives reloads. */
  start(): void;
  /** Stops the recording and returns it as JSON Lines, or null if none was running. */
  stop(): string | null;
  /** Forgets everything recorded so far. */
  clear(): void;
}

/** Parses the action types out of a capture's JSON Lines. */
export function actionTypes(capture: string): string[] {
  return capture.split("\n").flatMap((line) => {
    if (line.length === 0) {
      return [];
    }
    try {
      const parsed = JSON.parse(line) as { a?: unknown };
      return typeof parsed.a === "string" ? [parsed.a] : [];
    } catch {
      return [];
    }
  });
}

export function installDevtoolsGlobal(
  recorder: ReduxRecorder,
  name = "keel",
): KeelDevtoolsGlobal {
  const api: KeelDevtoolsGlobal = {
    actions: () => actionTypes(recorder.captureNow().text),
    capture: () => recorder.captureNow().text,
    state: () => recorder.currentState(),
    start: () => {
      recorder.startRecording();
    },
    stop: () => recorder.stopRecording()?.text ?? null,
    clear: () => recorder.clear(),
  };
  (globalThis as Record<string, unknown>)[name] = api;
  return api;
}
