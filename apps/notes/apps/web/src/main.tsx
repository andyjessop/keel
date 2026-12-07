import { installDevtoolsGlobal, installRecorderHotkeys } from "@keel/devtools";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";

import { App } from "./app.tsx";
import { recorder } from "./recorder.ts";
import { router } from "./router.ts";
import { createAppStore } from "./store.ts";

// First, so a capture still works if boot fails later.
installRecorderHotkeys(recorder);
// In development, `keel.actions()`, `keel.capture()` and `keel.state()` let an agent read the store from the console.
if (import.meta.env.DEV) {
  installDevtoolsGlobal(recorder);
}

const root = document.getElementById("root");
if (root === null) {
  throw new Error("Root element #root was not found");
}

const store = createAppStore();
if (store.getState().router.current === null) {
  void store.dispatch(
    router.navigateToUrl(window.location.href, { history: "replace" }),
  );
}
createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
