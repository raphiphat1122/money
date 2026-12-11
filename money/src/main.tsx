import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './style.css';

let updateSW: (reloadPage?: boolean) => Promise<void>;

updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    const accepted = window.confirm(
      'Malimoney มีเวอร์ชันใหม่พร้อมใช้งาน ต้องการอัปเดตตอนนี้หรือไม่?'
    );

    if (accepted) {
      void updateSW(true);
    }
  }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
