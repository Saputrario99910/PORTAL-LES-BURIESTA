import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { registerSW } from 'virtual:pwa-register';

// Registrasi Service Worker PWA dengan autoUpdate
// Chrome mengirim izin pasang sekali di awal, sebelum kotak pasang tampil: simpan dulu
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as any).__installPrompt = e;
  window.dispatchEvent(new Event('install-prompt-ready'));
});

registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('Versi baru portal tersedia.');
  },
  onOfflineReady() {
    console.log('Portal siap dibuka secara offline.');
  },
});

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <App />
  </ThemeProvider>
);
