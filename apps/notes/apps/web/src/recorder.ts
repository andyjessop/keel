import { createReduxRecorder } from "@keel/devtools";

export const recorder = createReduxRecorder({
  // Keep a long window, so an agent in the browser can read the whole session with keel.actions().
  limits: { memoryLines: 5000, retroActions: 2000 },
  storageKey: "notes-recorder",
});
