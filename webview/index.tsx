import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import 'reactflow/dist/style.css';

declare const acquireVsCodeApi: () => { postMessage: (message: unknown) => void };

const rootElement = document.getElementById('root');

if (rootElement) {
  createRoot(rootElement).render(<App />);
}

if (typeof acquireVsCodeApi === 'function') {
  const vscode = acquireVsCodeApi();
  vscode.postMessage({ type: 'ready' });
}
