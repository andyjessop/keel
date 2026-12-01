import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { devServer } from "./dev-server.ts";

export default defineConfig({
  plugins: [react(), devServer()],
  resolve: {
    conditions: ["@workspace/source", "import", "module", "browser", "default"],
  },
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
});
