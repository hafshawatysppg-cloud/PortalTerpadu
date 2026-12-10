import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { installSafeJsonResponseGuard } from './lib/safeJson';
import { testFirestoreConnection } from './lib/firestoreHelper';
import { initOperationalFirestoreStore } from './lib/firestoreOperationalStore';

installSafeJsonResponseGuard();
initOperationalFirestoreStore();
void testFirestoreConnection();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          setInterval(() => {
            void registration.update().catch(() => {});
          }, 60 * 60 * 1000);
        }
      },
      onRegisterError(error) {
        console.warn('[PWA] Pendaftaran service worker dilewati:', error);
      },
    });
  } else {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => {
        void registration.unregister();
      });
    });
    if ('caches' in window) {
      void caches.keys().then((keys) => {
        keys
          .filter((key) => key.includes('workbox') || key.includes('sppg-'))
          .forEach((key) => {
            void caches.delete(key);
          });
      });
    }
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
