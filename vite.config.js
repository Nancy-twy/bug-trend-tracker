import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Forwards browser calls to /api/* to the local backend in server/index.js
      "/api": "http://localhost:8787",
    },
  },
});
