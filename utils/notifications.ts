import {
  fetchVapidPublicKey,
  getActiveSupabaseEndpointConfig,
  isSupabaseInitialized,
  removePushSubscription,
  savePushSubscription,
} from '../services/supabase';

export type NotificationPermissionStatus = 'granted' | 'denied' | 'default' | 'unsupported';

export interface NotificationPreferences {
  enabled: boolean;
  newDiscounts: boolean;
  favoriteAlerts: boolean;
  /** null means all markets are selected; array restricts notifications to listed market IDs */
  selectedMarketIds: string[] | null;
  /** true when user explicitly customized markets inside notification settings */
  manualMarketSelection?: boolean;
}

export interface WebPushSyncResult {
  supported: boolean;
  subscribed: boolean;
  error?: string;
}

const PREFS_STORAGE_KEY = 'endirim_notification_prefs_v1';
const PROMPT_DISMISSED_KEY = 'endirim_notification_prompt_dismissed_v1';
const PROMPT_CADENCE_KEY = 'endirim_notification_prompt_cadence_v1';
const PROMPT_LAUNCH_INTERVAL = 5;

interface PromptCadenceState {
  launchCount: number;
  nextPromptLaunch: number;
  hasShownFirstNativePrompt: boolean;
}

let sessionStandaloneLaunchRecorded = false;

const DEFAULT_PREFS: NotificationPreferences = {
  enabled: true,
  newDiscounts: true,
  favoriteAlerts: true,
  selectedMarketIds: null,
  manualMarketSelection: false,
};

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let inFlightPushSyncPromise: Promise<WebPushSyncResult> | null = null;
const PUSH_META_CACHE = 'endirim-push-meta-v1';

const writeSwPushMetaCache = async (meta: Record<string, unknown> | null): Promise<void> => {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(PUSH_META_CACHE);
    if (!meta) {
      await cache.delete('/__push_meta');
      return;
    }
    await cache.put(
      '/__push_meta',
      new Response(JSON.stringify(meta), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // Ignore cache storage errors
  }
};

export const isNotificationSupported = (): boolean => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const isWebPushSupported = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
};

export const isEmbeddedPreviewFrame = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export const getNotificationPermissionStatus = (): NotificationPermissionStatus => {
  if (!isNotificationSupported()) return 'unsupported';
  const perm = window.Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'default';
};

const normalizeSelectedMarketIds = (raw: unknown): string[] | null => {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
};

export const loadNotificationPreferences = (): NotificationPreferences => {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : true,
      newDiscounts: typeof parsed?.newDiscounts === 'boolean' ? parsed.newDiscounts : true,
      favoriteAlerts: typeof parsed?.favoriteAlerts === 'boolean' ? parsed.favoriteAlerts : true,
      selectedMarketIds: normalizeSelectedMarketIds(parsed?.selectedMarketIds),
      manualMarketSelection: typeof parsed?.manualMarketSelection === 'boolean' ? parsed.manualMarketSelection : false,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
};

export const saveNotificationPreferences = (prefs: NotificationPreferences): void => {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
};

export const isMarketSelectedForNotifications = (
  marketId: string,
  prefs: NotificationPreferences
): boolean => {
  if (prefs.selectedMarketIds === null) return true;
  return prefs.selectedMarketIds.includes(marketId);
};

export const formatCombinedMarketSummary = (
  items: Array<{ name: string; count: number }>,
  maxListed: number = 4
): string => {
  const valid = items
    .filter((item) => item.count > 0 && item.name.trim().length > 0)
    .sort((a, b) => b.count - a.count);
  if (valid.length === 0) return '';
  const head = valid.slice(0, maxListed).map((item) => `${item.name.trim()} ${item.count}`);
  const remaining = valid.length - head.length;
  if (remaining > 0) {
    return `${head.join(', ')} və daha ${remaining} market`;
  }
  return head.join(', ');
};

const readPromptCadence = (): PromptCadenceState => {
  try {
    const raw = localStorage.getItem(PROMPT_CADENCE_KEY);
    if (!raw) return { launchCount: 0, nextPromptLaunch: 1, hasShownFirstNativePrompt: false };
    const parsed = JSON.parse(raw);
    const launchCount = Number(parsed?.launchCount);
    const nextPromptLaunch = Number(parsed?.nextPromptLaunch);
    return {
      launchCount: Number.isFinite(launchCount) && launchCount >= 0 ? Math.floor(launchCount) : 0,
      nextPromptLaunch: Number.isFinite(nextPromptLaunch) && nextPromptLaunch >= 1 ? Math.floor(nextPromptLaunch) : 1,
      hasShownFirstNativePrompt: Boolean(parsed?.hasShownFirstNativePrompt),
    };
  } catch {
    return { launchCount: 0, nextPromptLaunch: 1, hasShownFirstNativePrompt: false };
  }
};

const writePromptCadence = (state: PromptCadenceState): void => {
  try {
    localStorage.setItem(PROMPT_CADENCE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
};

export const recordStandaloneNotificationLaunch = (): PromptCadenceState => {
  const current = readPromptCadence();
  if (sessionStandaloneLaunchRecorded) {
    return current;
  }
  sessionStandaloneLaunchRecorded = true;
  const next: PromptCadenceState = {
    launchCount: current.launchCount + 1,
    nextPromptLaunch: Math.max(1, current.nextPromptLaunch),
    hasShownFirstNativePrompt: current.hasShownFirstNativePrompt,
  };
  writePromptCadence(next);
  return next;
};

export const hasCompletedFirstNativePrompt = (): boolean => {
  return readPromptCadence().hasShownFirstNativePrompt;
};

export const markFirstNativePromptShown = (): void => {
  const current = recordStandaloneNotificationLaunch();
  if (!current.hasShownFirstNativePrompt) {
    writePromptCadence({
      ...current,
      hasShownFirstNativePrompt: true,
    });
  }
};

export const isNotificationPromptDismissed = (): boolean => {
  if (!loadNotificationPreferences().enabled) return true;
  const { launchCount, nextPromptLaunch } = readPromptCadence();
  const effectiveLaunch = launchCount > 0 ? launchCount : 1;
  return effectiveLaunch < nextPromptLaunch;
};

export const dismissNotificationPrompt = (): void => {
  const current = recordStandaloneNotificationLaunch();
  const launchCount = Math.max(1, current.launchCount);
  writePromptCadence({
    launchCount,
    nextPromptLaunch: launchCount + PROMPT_LAUNCH_INTERVAL,
    hasShownFirstNativePrompt: true,
  });
  try {
    localStorage.removeItem(PROMPT_DISMISSED_KEY);
  } catch {
    // Ignore storage errors
  }
};

export const resetNotificationPromptDismissal = (): void => {
  sessionStandaloneLaunchRecorded = false;
  try {
    localStorage.removeItem(PROMPT_CADENCE_KEY);
    localStorage.removeItem(PROMPT_DISMISSED_KEY);
  } catch {
    // Ignore storage errors
  }
};

export const registerNotificationServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(async (reg) => {
        try {
          const readyReg = await navigator.serviceWorker.ready;
          return readyReg || reg;
        } catch {
          return reg;
        }
      })
      .catch(() => {
        swRegistrationPromise = null;
        return null;
      });
  }
  const reg = await swRegistrationPromise;
  if (reg && !reg.active) {
    try {
      const readyReg = await navigator.serviceWorker.ready;
      return readyReg || reg;
    } catch {
      return reg;
    }
  }
  return reg;
};

const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const extractSubscriptionKeys = (sub: PushSubscription): { p256dh: string; auth: string } | null => {
  const json = sub.toJSON();
  const p256dh = json?.keys?.p256dh;
  const auth = json?.keys?.auth;
  if (!p256dh || !auth) return null;
  return { p256dh, auth };
};

export const getWebPushSubscriptionStatus = async (): Promise<boolean> => {
  if (!isWebPushSupported() || getNotificationPermissionStatus() !== 'granted') {
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return false;
    const sub = await reg.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
};

const isStandaloneDisplayMode = (): boolean => {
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

const runSyncDeviceWebPushSubscription = async (
  prefsOverride?: NotificationPreferences,
  isStandaloneOverride?: boolean
): Promise<WebPushSyncResult> => {
  if (!isWebPushSupported()) {
    return { supported: false, subscribed: false, error: 'PushManager dəstəklənmir' };
  }
  if (getNotificationPermissionStatus() !== 'granted') {
    return { supported: true, subscribed: false, error: 'İcazə verilməyib' };
  }
  if (!isSupabaseInitialized()) {
    return { supported: true, subscribed: false, error: 'Supabase hazır deyil' };
  }

  const standaloneFlag = isStandaloneOverride ?? isStandaloneDisplayMode();
  if (!standaloneFlag) {
    return { supported: true, subscribed: false, error: 'Yalnız yüklənmiş tətbiq rejimində aktivdir' };
  }
  const initialPrefs = prefsOverride ?? loadNotificationPreferences();
  if (!initialPrefs.enabled) {
    return { supported: true, subscribed: false, error: 'Bildirişlər istifadəçi tərəfindən söndürülüb' };
  }

  try {
    const reg = await registerNotificationServiceWorker();
    if (!reg) {
      return { supported: true, subscribed: false, error: 'Service Worker qeydiyyatı uğursuz oldu' };
    }

    const { configured, publicKey } = await fetchVapidPublicKey();
    if (!configured || !publicKey) {
      return { supported: true, subscribed: false, error: 'VAPID açarı tapılmadı' };
    }

    const expectedAppKey = urlBase64ToUint8Array(publicKey);
    let sub = await reg.pushManager.getSubscription();

    // If subscription exists with an outdated VAPID key, rotate cleanly
    if (sub && sub.options?.applicationServerKey) {
      const currentKeyBytes = new Uint8Array(sub.options.applicationServerKey);
      const isSameKey =
        currentKeyBytes.length === expectedAppKey.length &&
        currentKeyBytes.every((b, idx) => b === expectedAppKey[idx]);
      if (!isSameKey) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe().catch(() => false);
        sub = null;
      }
    }

    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedAppKey.buffer as ArrayBuffer,
      });
    }

    const keys = extractSubscriptionKeys(sub);
    if (!keys) {
      return { supported: true, subscribed: false, error: 'Push açarları oxunmadı' };
    }

    const effectivePrefs = prefsOverride ?? loadNotificationPreferences();
    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 220) : undefined;
    const saved = await savePushSubscription({
      endpoint: sub.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      userAgent,
      marketIds: effectivePrefs.selectedMarketIds,
      tomorrowAlerts: effectivePrefs.favoriteAlerts,
      isStandalone: standaloneFlag,
    });

    const supaEndpoint = getActiveSupabaseEndpointConfig();
    if (saved && supaEndpoint) {
      void writeSwPushMetaCache({
        supabaseUrl: supaEndpoint.url,
        supabaseKey: supaEndpoint.key,
        publicKey,
        userAgent: userAgent || null,
        marketIds: effectivePrefs.selectedMarketIds,
        tomorrowAlerts: effectivePrefs.favoriteAlerts,
        isStandalone: standaloneFlag,
      });
    }

    return {
      supported: true,
      subscribed: saved,
      error: saved ? undefined : 'Abonelik bazaya yazılmadı',
    };
  } catch (err) {
    return {
      supported: true,
      subscribed: false,
      error: err instanceof Error ? err.message : 'Push abunəliyi uğursuz oldu',
    };
  }
};

export const syncDeviceWebPushSubscription = (
  prefsOverride?: NotificationPreferences,
  isStandaloneOverride?: boolean
): Promise<WebPushSyncResult> => {
  if (inFlightPushSyncPromise) {
    return inFlightPushSyncPromise;
  }
  const runPromise = runSyncDeviceWebPushSubscription(prefsOverride, isStandaloneOverride).finally(() => {
    if (inFlightPushSyncPromise === runPromise) {
      inFlightPushSyncPromise = null;
    }
  });
  inFlightPushSyncPromise = runPromise;
  return runPromise;
};

export const unsubscribeDeviceFromWebPush = async (): Promise<boolean> => {
  void writeSwPushMetaCache(null);
  if (!isWebPushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return false;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return true;
    await removePushSubscription(sub.endpoint);
    return await sub.unsubscribe().catch(() => false);
  } catch {
    return false;
  }
};

export const requestAppNotificationPermission = async (): Promise<NotificationPermissionStatus> => {
  if (!isNotificationSupported()) return 'unsupported';

  let result: NotificationPermission = window.Notification.permission;
  if (result === 'default') {
    try {
      result = await window.Notification.requestPermission();
    } catch {
      const fallback = getNotificationPermissionStatus();
      result = fallback === 'unsupported' ? 'denied' : fallback;
    }
  }

  if (result === 'granted') {
    const current = loadNotificationPreferences();
    if (!current.enabled) {
      saveNotificationPreferences({ ...current, enabled: true });
    }
    void syncDeviceWebPushSubscription();
  }

  if (result === 'granted' || result === 'denied' || result === 'default') {
    return result;
  }
  return 'default';
};

export interface AzerbaijanTimeInfo {
  hour: number;
  minute: number;
  timeString: string;
  isQuietHours: boolean;
}

export const getAzerbaijanTimeInfo = (now: Date = new Date()): AzerbaijanTimeInfo => {
  let hour = -1;
  let minute = 0;

  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Baku',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hourVal = Number(parts.find((p) => p.type === 'hour')?.value);
    const minuteVal = Number(parts.find((p) => p.type === 'minute')?.value);
    if (Number.isFinite(hourVal) && hourVal >= 0 && hourVal <= 24) {
      hour = hourVal === 24 ? 0 : hourVal;
    }
    if (Number.isFinite(minuteVal) && minuteVal >= 0 && minuteVal <= 59) {
      minute = minuteVal;
    }
  } catch {
    // Fallback to UTC+4
  }

  if (hour < 0) {
    const utcPlus4 = new Date(now.getTime() + 4 * 60 * 60 * 1000);
    hour = utcPlus4.getUTCHours();
    minute = utcPlus4.getUTCMinutes();
  }

  const timeString = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return {
    hour,
    minute,
    timeString,
    isQuietHours: hour >= 22 || hour < 10,
  };
};

export const isAzerbaijanQuietHours = (): boolean => getAzerbaijanTimeInfo().isQuietHours;

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  icon?: string;
}

export const sendBrowserNotification = async ({
  title,
  body,
  tag,
  url = '/',
  icon = '/favicon-192x192.png',
}: BrowserNotificationPayload): Promise<boolean> => {
  if (getNotificationPermissionStatus() !== 'granted') return false;
  if (!loadNotificationPreferences().enabled) return false;
  if (isAzerbaijanQuietHours()) return false;

  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon,
    badge: '/badge-96x96.png',
    tag: tag || `endirim-local-${Date.now()}`,
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    data: { url },
  };

  try {
    if ('serviceWorker' in navigator) {
      const existingReg = await navigator.serviceWorker.getRegistration('/');
      const reg = existingReg || (await registerNotificationServiceWorker());
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor on desktop if SW fails
  }

  try {
    const notif = new window.Notification(title, options);
    notif.onclick = () => {
      window.focus();
      window.dispatchEvent(new CustomEvent('endirim:notification-navigate', { detail: { url } }));
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
};
