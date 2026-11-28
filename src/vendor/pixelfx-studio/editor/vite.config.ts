import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";

export default defineConfig({
  // 相对 base：dist 以 iframe 子路径（/api/mini-apps/<id>/src/file/vendor/pixelfx-studio/editor/dist/）服务
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@fx": resolve(__dirname, "../src"),
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: [resolve(__dirname, "..")],
    },
  },
});
