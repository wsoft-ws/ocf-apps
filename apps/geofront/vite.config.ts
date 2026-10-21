import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// mantleは外部公開しない内部APIなので、mccと同じく/apiをプロキシして同一オリジンで叩く。
// 本番はk8sの`mantle` Service、ローカルは`go run .`したmantle(デフォルトPORT 8081)を向く。
const apiProxy = {
  "/api": {
    target: process.env.GEOFRONT_API_PROXY ?? "http://localhost:8081",
    changeOrigin: true,
  },
};

export default defineConfig({
  plugins: [tanstackStart(), viteReact()],
  server: {
    proxy: apiProxy,
  },
  preview: {
    allowedHosts: true,
    proxy: apiProxy,
  },
});
