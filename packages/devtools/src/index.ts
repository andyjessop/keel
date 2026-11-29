/**
 * Developer tools for Keel apps. The recorder sits outside Redux and React:
 * its store enhancer taps the actions the reducers see, and it never
 * dispatches, subscribes or renders.
 *
 * ```ts
 * export const recorder = createReduxRecorder({ storageKey: "notes-recorder" });
 * // store.ts:  enhancers: (getDefault) => getDefault().concat(recorder.enhancer)
 * // main.tsx:  installRecorderHotkeys(recorder);
 * //            if (import.meta.env.DEV) installDevtoolsGlobal(recorder);
 * ```
 */
export {
  domToJade,
  type JadeDomNode,
  type JadeOptions,
} from "./dom-to-jade.ts";
export {
  actionTypes,
  installDevtoolsGlobal,
  type KeelDevtoolsGlobal,
} from "./global.ts";
export { installRecorderHotkeys } from "./recorder-hotkeys.ts";
export {
  createReduxRecorder,
  type RecorderExport,
  type RecorderLimits,
  type ReduxRecorder,
  type ReduxRecorderOptions,
  type StorageLike,
} from "./redux-recorder.ts";
