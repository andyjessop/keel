import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** The demo page (demo/) is the package's own smoke target: `npm run dev` serves it and `npm run build` bundles it. */
export default defineConfig({
  root: "demo",
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true },
});
