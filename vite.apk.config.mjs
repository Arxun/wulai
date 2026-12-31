import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import baseConfig from './vite.config.js';

// 离线 APK / 原生壳专用构建配置：
// - base '/'：Capacitor Android 内置本地服务源为 https://localhost，根绝对路径 /<asset> 天然落回包内，不受页面路径/query 影响；
// - publicDir: false：不让 Vite 把 293MB public 原样复制进来，随后由 tools/apk/prepare_offline_dist.py 精选精简拷贝。
export default defineConfig({
  ...baseConfig,
  base: '/',
  publicDir: false,
  plugins: baseConfig.plugins || [react()],
  build: {
    ...(baseConfig.build || {}),
    outDir: 'dist-apk-web',
    emptyOutDir: true,
    sourcemap: false,
  },
});
