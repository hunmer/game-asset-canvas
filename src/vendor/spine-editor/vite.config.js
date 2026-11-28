import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// 相对路径产物：dist/index.html 经宿主 src/file 路由同源加载（--base=./）
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // pixi/pixi-spine 等本地 dist 在 public/vendor/，不参与打包
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1500,
  },
});
