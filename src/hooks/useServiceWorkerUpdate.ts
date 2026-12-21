import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';

export function useServiceWorkerUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (Capacitor.isNativePlatform() || !('serviceWorker' in navigator)) return;

    let active = true;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let registration: ServiceWorkerRegistration | undefined;

    const controllerChanged = () => {
      if (!navigator.serviceWorker.controller) return;
      if (hadController) setUpdateAvailable(true);
      hadController = true;
    };
    const checkForUpdate = () => {
      if (!registration || !navigator.onLine || document.visibilityState !== 'visible') return;
      registration.update().catch(error => console.warn('Service worker update check failed', error));
    };

    navigator.serviceWorker.addEventListener('controllerchange', controllerChanged);
    window.addEventListener('online', checkForUpdate);
    document.addEventListener('visibilitychange', checkForUpdate);
    navigator.serviceWorker.register('/sw.js').then(result => {
      if (active) registration = result;
    }).catch(error => {
      console.error('Service worker registration failed', error);
      if (active) window.dispatchEvent(new Event('offline-package-error'));
    });

    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener('controllerchange', controllerChanged);
      window.removeEventListener('online', checkForUpdate);
      document.removeEventListener('visibilitychange', checkForUpdate);
    };
  }, []);

  return updateAvailable;
}
