import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './style.css';

let updateSW: (reloadPage?: boolean) => Promise<void>;

updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    (window as any).__malimoneyUpdatePending = true;
    window.dispatchEvent(new Event('malimoney:pwa-update'));
  }
});

(window as any).__malimoneyApplyUpdate = () => updateSW(true);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
