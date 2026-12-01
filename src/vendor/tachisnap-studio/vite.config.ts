import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // 相对路径：嵌入宿主（/api/mini-apps/<id>/src/file/vendor/tachisnap-studio/dist/）子路径时资源仍可加载
  base: './',
});
