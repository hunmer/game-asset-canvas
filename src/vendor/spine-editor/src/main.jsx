import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { connectBridge, installAgentSpacesShim, isEmbedded, waitForInit } from './bridge.js';

// 先立桥 + AgentSpaces 垫片（port 进来的代码继续调用 window.AgentSpaces.*）
connectBridge();
installAgentSpacesShim();

const root = createRoot(document.getElementById('root'));

if (isEmbedded()) {
  // 嵌宿主：等 spine:init（assets / 换肤状态 / 设置）再挂载
  waitForInit()
    .then((payload) => {
      root.render(<App initPayload={payload} />);
    })
    .catch((err) => {
      root.render(<App initError={err?.message || String(err)} />);
    });
} else {
  // 独立打开：本地文件 + 下载导出
  root.render(<App />);
}
