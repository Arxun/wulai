/*
 * @Author: dongxun dongxun@quicktron.com
 * @Date: 2026-10-28 16:57:39
 * @LastEditors: dongxun dongxun@quicktron.com
 * @LastEditTime: 2026-10-28 17:38:08
 * @Description:
 */
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // 默认 '/wulai/' 线上子路径不变；未来打 APK/EXE 离线壳包时用 `VITE_BASE=./ npm run build` 切相对路径
  base: process.env.VITE_BASE || '/wulai/',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
    // 多张地图冷启动动态 import 首次加载较重；并行测试/构建时放宽超时，避免 5s 冷加载超时引发后续用例连锁失败
    testTimeout: 20000,
    hookTimeout: 20000,
  },
  build: {
    rollupOptions: {
      output: {
        // 只把 manualChunks 明确指定的包放进对应 chunk：避免 React/jsx-runtime 被并入 r3f/drei 块导致纯首页被迫预载 Three
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          // 业务代码交给 Rollup 按动态 import 自动拆：game 和 lowpoly/person 互相引用，
          // 按目录硬拆会形成循环包，生产环境报 "Cannot access ... before initialization"
          // 纯剧情台词 JSON（零 import、纯数据导出，不存在执行顺序依赖，绝无 TDZ 风险）单独成数据块：
          // 与高频改动的 chapter1 业务代码分离缓存——代码热更发布时玩家无需重下几百 KB 台词包，并随静态依赖并行预载。
          if (id.includes('/src/scenes/game/story/lines/') && id.endsWith('.json')) return 'storyLines';
          if (!id.includes('node_modules')) return undefined;
          // 勿用 includes('three')：会误匹配 @react-three/fiber
          if (/\/node_modules\/three\//.test(id)) return 'three';
          if (id.includes('@react-three/fiber')) return 'r3f';
          if (id.includes('@react-three/drei')) return 'drei';
          return undefined;
        },
      },
    },
  },
});
