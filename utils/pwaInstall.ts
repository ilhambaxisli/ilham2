import { useCallback, useEffect, useState } from 'react';
import {
  registerNotificationServiceWorker,
  resetNotificationPromptDismissal,
} from './notifications';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALL_PROMPT_DISMISSED_KEY = 'endirim_pwa_install_dismissed_v1';
const PWA_INSTALLED_STORAGE_KEY = 'endirim_pwa_installed_v1';

export const isInstallPromptDismissed = (): boolean => {
  try {
    const raw = localStorage.getItem(INSTALL_PROMPT_DISMISSED_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || ts <= 0) return false;
    return Date.now() - ts < 14 * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
};

export const dismissInstallPrompt = (): void => {
  try {
    localStorage.setItem(INSTALL_PROMPT_DISMISSED_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
};

const checkIsStandalone = (): boolean => {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    (typeof document !== 'undefined' && document.referrer.startsWith('android-app://'))
  );
};

const readStoredInstalledFlag = (): boolean => {
  try {
    return localStorage.getItem(PWA_INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

const writeStoredInstalledFlag = (installed: boolean): void => {
  try {
    if (installed) {
      localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PWA_INSTALLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => checkIsStandalone());
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone() || readStoredInstalledFlag());
  const [isIOS, setIsIOS] = useState<boolean>(false);

  useEffect(() => {
    // Ensure Service Worker is registered for all visitors so Chrome enables PWA installability
    void registerNotificationServiceWorker();

    let lastSwUpdateCheckAt = Date.now();
    const handleVisibilityUpdateCheck = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastSwUpdateCheckAt < 5 * 60 * 1000) return;
      lastSwUpdateCheckAt = now;
      void registerNotificationServiceWorker().then((reg) => reg?.update().catch(() => undefined));
    };
    document.addEventListener('visibilitychange', handleVisibilityUpdateCheck);

    const standaloneNow = checkIsStandalone();
    setIsStandalone(standaloneNow);
    if (standaloneNow) {
      writeStoredInstalledFlag(true);
      setIsInstalled(true);
    } else {
      setIsInstalled(readStoredInstalledFlag());
    }

    const ua = typeof window !== 'undefined' ? window.navigator.userAgent.toLowerCase() : '';
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (ua.includes('macintosh') && typeof document !== 'undefined' && 'ontouchend' in document);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // Browser only fires beforeinstallprompt when the PWA is not currently installed
      writeStoredInstalledFlag(false);
      setIsInstalled(false);
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      writeStoredInstalledFlag(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
      dismissInstallPrompt();
      resetNotificationPromptDismissal();
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsStandalone(true);
        writeStoredInstalledFlag(true);
        setIsInstalled(true);
        setDeferredPrompt(null);
      } else {
        setIsStandalone(checkIsStandalone());
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleDisplayModeChange);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityUpdateCheck);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleDisplayModeChange);
      }
    };
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        writeStoredInstalledFlag(true);
        setIsInstalled(true);
        setDeferredPrompt(null);
        dismissInstallPrompt();
        resetNotificationPromptDismissal();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isStandalone,
    isIOS,
    install,
  };
}
