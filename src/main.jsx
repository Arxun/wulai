import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { installPlatformRuntime } from './lib/platformUtils';

// 统一安装网页默认事件治理与 APK/EXE 平台桥（幂等，开发模式默认放行 F5 刷新快捷键）
installPlatformRuntime();

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
