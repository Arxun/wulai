import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { installPlatformRuntime } from './lib/platformUtils';

// 统一安装网页默认事件治理与 APK/EXE 平台桥（幂等，开发模式默认放行 F5 刷新快捷键）
// 注意：不要开启全局 THREE.Cache.enabled（它会把所有加载过的 GLB 二进制与 Image 永久钉在内存里，手机切图后极易 OOM 闪退）；模型去重由 useGLTF 共享缓存负责。
installPlatformRuntime();

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
