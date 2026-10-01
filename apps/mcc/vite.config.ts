import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    // ローカル開発時はホストで起動したmantle(go run .)にプロキシする。
    // k8s/Dockerではapps/mcc/nginx.confが同じ役割を担う。
    proxy: {
      "/api": {
        target: process.env.MCC_API_PROXY ?? "http://localhost:8081",
        changeOrigin: true,
      },
    },
  },
});
