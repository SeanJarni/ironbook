import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
createRoot(document.getElementById('root')).render(<App />);

// Offline support when running as its own website (not inside Claude).
// A new version installs quietly; the page switches to it the next time the app comes back to the front.
if ('serviceWorker' in navigator && /github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname)) {
  let reg = null;
  let updated = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    updated = true;
    if (document.hidden) location.reload();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (updated) { location.reload(); return; }
    if (reg) reg.update().catch(() => {});
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((r) => { reg = r; }).catch(() => {});
  });
}
