import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the browser talks to Vite, and Vite forwards /api to the
// Worker (`npm run dev -w @keel-notes/worker`). The Worker's port is
// NOTES_WORKER_PORT, 8787 by default. Vite doesn't rewrite the Origin header,
// so the Worker must list this server's origin in TRUSTED_ORIGINS; its
// .dev.vars.example already lists http://127.0.0.1:5173.
// To check the real same-origin setup, build this workspace and let
// `wrangler dev` serve the build and the API from one origin instead.
const workerPort = process.env.NOTES_WORKER_PORT ?? "8787";

export default defineConfig({
  plugins: [react()],
  resolve: {
    conditions: ["@workspace/source", "import", "module", "browser", "default"],
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // `ws` lets a notebook's live WebSocket upgrade through the same proxy.
    proxy: {
      "/api": { target: `http://127.0.0.1:${workerPort}`, ws: true },
    },
  },
});
