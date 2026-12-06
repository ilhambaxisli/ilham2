import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SupabaseConfig, MarketData, BannerData, UpcomingCampaign } from '../types';
import { normalizeUpcomingCampaignList } from '../utils/upcomingCampaigns';

let supabase: SupabaseClient | null = null;
let activeSupabaseUrl = '';
let activeSupabaseKey = '';

const isTransientFetchError = (err: unknown): boolean => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  const msg =
    typeof err === 'string'
      ? err
      : `${(err as any)?.message || ''} ${(err as any)?.details || ''}`;
  const lower = msg.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('aborted')
  );
};

export const initializeSupabase = (config: SupabaseConfig) => {
  try {
    if (!config.supabaseUrl || !config.supabaseKey) return false;
    const nextUrl = config.supabaseUrl.trim().replace(/\/+$/, '');
    const nextKey = config.supabaseKey.trim();
    if (supabase && activeSupabaseUrl === nextUrl && activeSupabaseKey === nextKey) {
      return true;
    }
    activeSupabaseUrl = nextUrl;
    activeSupabaseKey = nextKey;
    supabase = createClient(activeSupabaseUrl, activeSupabaseKey);
    return true;
  } catch (error) {
    console.warn("Supabase initialization warning:", error);
    return false;
  }
};

export const isSupabaseInitialized = () => !!supabase;

export const getActiveSupabaseEndpointConfig = (): { url: string; key: string } | null => {
  if (!activeSupabaseUrl || !activeSupabaseKey) return null;
  return { url: activeSupabaseUrl, key: activeSupabaseKey };
};

// --- Markets ---

export const subscribeToMarkets = (callback: (markets: MarketData[]) => void) => {
  if (!supabase) return () => {};

  let disposed = false;
  let retryTimer: number | null = null;
  let retryAttempt = 0;
  let hasDeliveredSnapshot = false;

  const fetchInitial = async () => {
    if (disposed || !supabase) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('data')
        .eq('id', 'markets')
        .single();

      if (disposed) return;

      if (!error && Array.isArray(data?.data)) {
        hasDeliveredSnapshot = true;
        callback(data.data as MarketData[]);
        return;
      }

      if (error) {
        if (isTransientFetchError(error) && retryAttempt < 2) {
          retryAttempt += 1;
          retryTimer = window.setTimeout(() => {
            void fetchInitial();
          }, retryAttempt === 1 ? 600 : 1800);
          return;
        }
        console.warn("Markets sync delayed:", error?.message || error);
      }
    } catch (err) {
      if (disposed) return;
      if (isTransientFetchError(err) && retryAttempt < 2) {
        retryAttempt += 1;
        retryTimer = window.setTimeout(() => {
          void fetchInitial();
        }, retryAttempt === 1 ? 600 : 1800);
        return;
      }
      console.warn("Markets sync delayed:", err);
    }
  };

  void fetchInitial();

  const handleOnline = () => {
    if (!disposed && !hasDeliveredSnapshot) {
      retryAttempt = 0;
      void fetchInitial();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
  }

  // Realtime Subscription
  const channel = supabase
    .channel('public:app_settings')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_settings', filter: 'id=eq.markets' },
      (payload) => {
        const nextData = (payload.new as any)?.data;
        if (Array.isArray(nextData)) {
          hasDeliveredSnapshot = true;
          callback(nextData as MarketData[]);
        }
      }
    )
    .subscribe();

  return () => {
    disposed = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
    }
    supabase?.removeChannel(channel);
  };
};

export const fetchLatestMarkets = async (): Promise<MarketData[] | null> => {
  if (!supabase) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('data')
      .eq('id', 'markets')
      .single();

    if (error || !Array.isArray(data?.data)) {
      console.warn("Unable to fetch latest markets from Supabase:", error?.message || error);
      return null;
    }

    return data.data as MarketData[];
  } catch (err) {
    console.warn("Unable to fetch latest markets from Supabase:", err);
    return null;
  }
};

export const saveMarkets = async (markets: MarketData[]): Promise<boolean> => {
  if (!supabase || !Array.isArray(markets)) return false;

  const { error } = await supabase
    .from('app_settings')
    .upsert({ id: 'markets', data: markets }, { onConflict: 'id' });

  if (error) {
    console.error("Error saving markets:", error);
    return false;
  }
  return true;
};

// --- Banners & Ads ---

export interface StoredAdsPayload {
  banner1?: BannerData;
  banner2?: BannerData;
  featuredAds?: BannerData[];
  swipeAds?: BannerData[];
  upcomingCampaigns?: UpcomingCampaign[];
}

const normalizeBannerList = (raw: unknown): BannerData[] => {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  return raw
    .filter((item): item is BannerData => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const baseId = (item.id || `ad-${idx + 1}`).trim() || `ad-${idx + 1}`;
      let uniqueId = baseId;
      if (seenIds.has(uniqueId)) {
        uniqueId = `${baseId}-${idx + 1}`;
        while (seenIds.has(uniqueId)) {
          uniqueId = `${uniqueId}-${Math.random().toString(36).slice(2, 5)}`;
        }
      }
      seenIds.add(uniqueId);
      return {
        id: uniqueId,
        imageUrl: (item.imageUrl || '').trim(),
        htmlContent: (item.htmlContent || '').trim(),
        title: (item.title || '').trim(),
        link: (item.link || '').trim(),
        isVisible: Boolean(item.isVisible),
        fitMode: item.fitMode === 'contain' ? 'contain' : 'cover',
      };
    });
};

const extractAdsFromPayload = (
  raw: StoredAdsPayload | null | undefined
): {
  featuredAds: BannerData[];
  swipeAds: BannerData[];
  upcomingCampaigns: UpcomingCampaign[];
  hasUpcomingField: boolean;
} => {
  if (!raw || typeof raw !== 'object') {
    return { featuredAds: [], swipeAds: [], upcomingCampaigns: [], hasUpcomingField: false };
  }

  let featuredAds = normalizeBannerList(raw.featuredAds);
  if (featuredAds.length === 0) {
    const legacy = [raw.banner1, raw.banner2].filter(
      (b): b is BannerData => Boolean(b && typeof b === 'object' && ((b.htmlContent || '').trim() || (b.imageUrl || '').trim() || (b.title || '').trim() || b.isVisible))
    );
    featuredAds = normalizeBannerList(legacy);
  }

  const swipeAds = normalizeBannerList(raw.swipeAds);
  const hasUpcomingField = Array.isArray(raw.upcomingCampaigns);
  const upcomingCampaigns = hasUpcomingField ? normalizeUpcomingCampaignList(raw.upcomingCampaigns) : [];
  return { featuredAds, swipeAds, upcomingCampaigns, hasUpcomingField };
};

export const subscribeToBanners = (
  callback: (
    b1: BannerData,
    b2: BannerData,
    featuredAds?: BannerData[],
    swipeAds?: BannerData[],
    upcomingCampaigns?: UpcomingCampaign[],
    hasUpcomingField?: boolean
  ) => void
) => {
  if (!supabase) return () => {};

  let disposed = false;
  let retryTimer: number | null = null;
  let retryAttempt = 0;
  let hasDeliveredSnapshot = false;

  const emit = (payloadData: StoredAdsPayload | null | undefined) => {
    hasDeliveredSnapshot = true;
    const { featuredAds, swipeAds, upcomingCampaigns, hasUpcomingField } = extractAdsFromPayload(payloadData);
    const empty: BannerData = { id: 'empty', imageUrl: '', htmlContent: '', title: '', link: '', isVisible: false, fitMode: 'cover' };
    callback(
      featuredAds[0] || payloadData?.banner1 || empty,
      featuredAds[1] || payloadData?.banner2 || empty,
      featuredAds,
      swipeAds,
      upcomingCampaigns,
      hasUpcomingField
    );
  };

  const fetchInitialBanners = async () => {
    if (disposed || !supabase) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('data')
        .eq('id', 'banners')
        .single();

      if (disposed) return;

      if (!error && data?.data) {
        emit(data.data as StoredAdsPayload);
        return;
      }

      if (error && isTransientFetchError(error) && retryAttempt < 2) {
        retryAttempt += 1;
        retryTimer = window.setTimeout(() => {
          void fetchInitialBanners();
        }, retryAttempt === 1 ? 650 : 1900);
      }
    } catch (err) {
      if (disposed) return;
      if (isTransientFetchError(err) && retryAttempt < 2) {
        retryAttempt += 1;
        retryTimer = window.setTimeout(() => {
          void fetchInitialBanners();
        }, retryAttempt === 1 ? 650 : 1900);
      }
    }
  };

  void fetchInitialBanners();

  const handleOnline = () => {
    if (!disposed && !hasDeliveredSnapshot) {
      retryAttempt = 0;
      void fetchInitialBanners();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
  }

  // Realtime Subscription
  const channel = supabase
    .channel('public:app_settings_banners')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'app_settings', filter: 'id=eq.banners' },
      (payload) => {
        if (payload.new && (payload.new as any).data) {
          emit((payload.new as any).data as StoredAdsPayload);
        }
      }
    )
    .subscribe();

  return () => {
    disposed = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
    }
    supabase?.removeChannel(channel);
  };
};

export const saveBanners = async (banner1: BannerData, banner2: BannerData) => {
  if (!supabase) return;
  
  const { error } = await supabase
    .from('app_settings')
    .upsert({ id: 'banners', data: { banner1, banner2 } }, { onConflict: 'id' });

  if (error) console.error("Error saving banners:", error);
};

export const saveAllAds = async (
  featuredAds: BannerData[],
  swipeAds: BannerData[],
  upcomingCampaigns?: UpcomingCampaign[]
): Promise<boolean> => {
  if (!supabase) return false;

  const payload: StoredAdsPayload = {
    featuredAds,
    swipeAds,
    ...(Array.isArray(upcomingCampaigns) ? { upcomingCampaigns } : {}),
  };

  const { error } = await supabase
    .from('app_settings')
    .upsert({ id: 'banners', data: payload }, { onConflict: 'id' });

  if (error) {
    console.error("Error saving ads:", error);
    return false;
  }
  return true;
};

// --- Web Push (Supabase Edge Function & Subscriptions) ---

export interface PushSubscriptionRecord {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  marketIds?: string[] | null;
  tomorrowAlerts?: boolean;
  isStandalone?: boolean;
}

export interface PushMarketBreakdownItem {
  id: string;
  name: string;
  path: string;
  count: number;
}

export interface SendBroadcastPushParams {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  adminSecret: string;
  marketIds?: string[] | null;
  marketBreakdown?: PushMarketBreakdownItem[];
  isTomorrowAlert?: boolean;
  onlyStandalone?: boolean;
}

export interface SendBroadcastPushResult {
  ok: boolean;
  total?: number;
  sent?: number;
  failed?: number;
  removed?: number;
  error?: string;
  statusCode?: number;
}

export const fetchVapidPublicKey = async (): Promise<{ configured: boolean; publicKey: string | null }> => {
  if (!activeSupabaseUrl || !activeSupabaseKey) {
    return { configured: false, publicKey: null };
  }

  try {
    const res = await fetch(`${activeSupabaseUrl}/functions/v1/send-push`, {
      method: 'GET',
      headers: {
        apikey: activeSupabaseKey,
        Authorization: `Bearer ${activeSupabaseKey}`,
      },
    });
    if (!res.ok) {
      return { configured: false, publicKey: null };
    }
    const json = await res.json();
    const key = typeof json?.publicKey === 'string' && json.publicKey.trim() ? json.publicKey.trim() : null;
    return {
      configured: Boolean(json?.configured && key),
      publicKey: key,
    };
  } catch {
    return { configured: false, publicKey: null };
  }
};

export const savePushSubscription = async (record: PushSubscriptionRecord): Promise<boolean> => {
  if (!supabase || !record.endpoint || !record.p256dh || !record.auth) return false;

  try {
    const { error } = await supabase.rpc('upsert_push_subscription', {
      p_endpoint: record.endpoint,
      p_p256dh: record.p256dh,
      p_auth: record.auth,
      p_user_agent: record.userAgent || null,
      p_market_ids: record.marketIds === undefined ? null : record.marketIds,
      p_tomorrow_alerts: record.tomorrowAlerts ?? true,
      p_is_standalone: record.isStandalone ?? false,
    });

    if (error) {
      const msg = `${error.code || ''} ${error.message || ''}`.toLowerCase();
      const isMissingExtendedSignature =
        msg.includes('pgrst202') ||
        msg.includes('could not find the function') ||
        msg.includes('p_market_ids');

      if (isMissingExtendedSignature) {
        const fallback = await supabase.rpc('upsert_push_subscription', {
          p_endpoint: record.endpoint,
          p_p256dh: record.p256dh,
          p_auth: record.auth,
          p_user_agent: record.userAgent || null,
        });
        if (fallback.error) {
          console.error('Error saving push subscription:', fallback.error);
          return false;
        }
        return true;
      }

      console.error('Error saving push subscription:', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error saving push subscription:', error);
    return false;
  }
};

export const removePushSubscription = async (endpoint: string): Promise<boolean> => {
  if (!supabase || !endpoint) return false;

  try {
    const { error } = await supabase.rpc('delete_push_subscription', {
      p_endpoint: endpoint,
    });
    if (error) {
      console.error('Error removing push subscription:', error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('Error removing push subscription:', error);
    return false;
  }
};

export const sendBroadcastPush = async ({
  title,
  body,
  url = '/',
  tag,
  adminSecret,
  marketIds = null,
  marketBreakdown,
  isTomorrowAlert = false,
  onlyStandalone = true,
}: SendBroadcastPushParams): Promise<SendBroadcastPushResult> => {
  if (!activeSupabaseUrl || !activeSupabaseKey) {
    return { ok: false, error: 'Supabase bağlantısı aktiv deyil.' };
  }

  try {
    const res = await fetch(`${activeSupabaseUrl}/functions/v1/send-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: activeSupabaseKey,
        Authorization: `Bearer ${activeSupabaseKey}`,
        'x-push-secret': adminSecret.trim(),
      },
      body: JSON.stringify({
        title: title.trim(),
        body: body.trim(),
        url: url.trim() || '/',
        tag: tag || `endirim-${Date.now()}`,
        marketIds,
        ...(Array.isArray(marketBreakdown) && marketBreakdown.length > 0 ? { marketBreakdown } : {}),
        isTomorrowAlert,
        onlyStandalone,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        statusCode: res.status,
        error:
          res.status === 401
            ? 'Push Admin Şifrəsi yanlışdır.'
            : typeof data?.error === 'string'
              ? data.error
              : `Xəta baş verdi (${res.status}).`,
      };
    }

    return {
      ok: true,
      total: Number(data?.total ?? 0),
      sent: Number(data?.sent ?? 0),
      failed: Number(data?.failed ?? 0),
      removed: Number(data?.removed ?? 0),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Edge Function ilə əlaqə qurulmadı.',
    };
  }
};