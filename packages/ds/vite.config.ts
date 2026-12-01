import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { workspaceResolve } from "../../vitest.workspace.ts";

/** The demo page (demo/) is the package's own smoke target: `npm run dev` serves it and `npm run build` bundles it. */
export default defineConfig({
  root: "demo",
  resolve: { conditions: workspaceResolve.conditions },
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true },
});
