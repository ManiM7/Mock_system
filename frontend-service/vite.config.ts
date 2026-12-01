import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.VITE_BACKEND_URL ?? "http://localhost:8000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  build: { chunkSizeWarningLimit: 800 },
  server: {
    port: 5173,
    // Forward API and mock calls to the backend, so the UI and the mocks share one address.
    proxy: {
      "/api": { target: backend, changeOrigin: true },
      // Only /mock and /mock/... (not the /mocks page of the UI). "\\?" = a literal "?".
      "^/mock(/|$|\\?)": { target: backend, changeOrigin: true },
    },
  },
});
