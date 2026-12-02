import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { pilotApi } from "./server/pilot-plugin.mjs";

export default defineConfig({
    plugins: [react(), pilotApi()],
    build: { rolldownOptions: { input: ['index.html', 'pilot/index.html'] } },
});
