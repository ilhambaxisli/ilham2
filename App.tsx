
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import Header from './components/Header';
import BottomSearchDock from './components/BottomSearchDock';
import ProductCard, { extractProductEndDate, calculateDaysLeft, getExplicitProductImageUrl, extractQuantityAndCleanName, formatDiscountBadge } from './components/ProductCard';
import GroupedProductCard from './components/GroupedProductCard';
import SearchMarketResultCard from './components/SearchMarketResultCard';
import HtmlAdFrame from './components/HtmlAdFrame';
import SnowfallOverlay from './components/SnowfallOverlay';
import { AdManagerTab, normalizeAdLinkUrl } from './utils/adHelpers';

const ScannerModal = lazy(() => import('./components/ScannerModal'));
const AdminLoginModal = lazy(() => import('./components/AdminLoginModal'));
const AddMarketModal = lazy(() => import('./components/AddMarketModal'));
const EditMarketModal = lazy(() => import('./components/EditMarketModal'));
const EditProductModal = lazy(() => import('./components/EditProductModal'));
const DatabaseModal = lazy(() => import('./components/DatabaseModal'));
const ProductDetailModal = lazy(() => import('./components/ProductDetailModal'));
const OpportunityDetailModal = lazy(() => import('./components/OpportunityDetailModal'));
const OpportunityInstagramModal = lazy(() => import('./components/OpportunityInstagramModal'));
const BannerEditorModal = lazy(() => import('./components/BannerEditorModal'));
const MarketOrderModal = lazy(() => import('./components/MarketOrderModal'));
const PriceGuessGameModal = lazy(() => import('./components/PriceGuessGameModal'));
const NotificationPermissionModal = lazy(() => import('./components/NotificationPermissionModal'));
const AdminPushModal = lazy(() => import('./components/AdminPushModal'));
const PwaInstallModal = lazy(() => import('./components/PwaInstallModal'));
import { MarketData, DiscountProduct, SupabaseConfig, Catalog, FavoriteItem, BannerData, UpcomingCampaign } from './types';
import {
  normalizeTextForSearch,
  normalizeProductNameForMatch,
  applyProductNameSynonyms,
  prepareProductSearchQuery,
  matchesNormalizedProductSearch,
  matchesProductSearch,
  getProductWeightSortValue,
} from './utils/productNameNormalizer';
import {
  UPCOMING_CAMPAIGNS_STORAGE_KEY,
  UPCOMING_CATEGORY_NAME,
  formatMarketLocative,
  formatSwitchedToMarketMessage,
  formatUpcomingMarketSentence,
  getLocalDateStr,
  getShortMarketLabel,
  isUpcomingCampaignBannerActive,
  isUpcomingCampaignExpired,
  normalizeUpcomingCampaignList,
  resolveMarketForCampaign,
  shouldAutoPromoteCampaign,
} from './utils/upcomingCampaigns';
import {
  NotificationPermissionStatus,
  NotificationPreferences,
  dismissNotificationPrompt,
  formatCombinedMarketSummary,
  getNotificationPermissionStatus,
  hasCompletedFirstNativePrompt,
  isAzerbaijanQuietHours,
  isMarketSelectedForNotifications,
  isNotificationPromptDismissed,
  loadNotificationPreferences,
  markFirstNativePromptShown,
  recordStandaloneNotificationLaunch,
  registerNotificationServiceWorker,
  requestAppNotificationPermission,
  saveNotificationPreferences,
  sendBrowserNotification,
  syncDeviceWebPushSubscription,
  unsubscribeDeviceFromWebPush,
} from './utils/notifications';
import {
  dismissInstallPrompt,
  isInstallPromptDismissed,
  usePWAInstall,
} from './utils/pwaInstall';
import * as supabaseService from './services/supabase';
import {
  isImageUrlLoaded,
  markImageUrlLoaded,
  isImageUrlFailed,
  markImageUrlFailed,
} from './utils/imageLoadCache';
import { RefreshCw, ShoppingBag, ArrowRight, Loader2, Plus, Trash2, Search, Database, Home, ChevronRight, Store, Grid3x3, Grid2x2, XCircle, ChevronUp, ChevronDown, Edit, Pencil, Calendar, Clock, AlertTriangle, CheckCircle2, ShoppingCart, TrendingDown, ArrowLeft, ArrowUp, Heart, X, Check, ChevronLeft, Sparkles, Tag, Percent, Download, Megaphone, Layers, BellRing, Smartphone, Package, Flame } from 'lucide-react';

const PAGE_VISIT_SEQ: number = (() => {
  try {
    const prev = parseInt(localStorage.getItem('endirim_page_visit_seq') || '-1', 10);
    const next = Number.isFinite(prev) && prev >= 0 ? (prev + 1) % 1000000 : 0;
    localStorage.setItem('endirim_page_visit_seq', String(next));
    return next;
  } catch {
    return 0;
  }
})();

const INITIAL_MARKETS: MarketData[] = [
  {
    id: 'oba',
    name: 'Oba Market',
    lastUpdated: new Date().toISOString(),
    products: [],
    catalogs: [],
    url: 'https://oba.az/endirim-jurnali/', 
    themeColor: 'green',
    logoPlaceholder: 'O',
    logoUrl: 'https://seeklogo.com/images/O/oba-market-logo-3626297371-seeklogo.com.png',
    instagramPosts: []
  },
  {
    id: 'araz',
    name: 'Araz Market',
    lastUpdated: new Date().toISOString(),
    products: [],
    catalogs: [], 
    url: 'https://b7x9kq.arazmarket.az/storage/discount-journal/file/01KADDADDGMJZ39KJDHA1R3H38.pdf',
    themeColor: 'amber', 
    logoPlaceholder: 'A',
    logoUrl: 'https://b7x9kq.arazmarket.az/storage/news/dsc_9152.jpg',
    instagramPosts: []
  }
];

const isOmidMarket = (market: MarketData): boolean => {
  const id = (market.id || '').toLowerCase().trim();
  const name = (market.name || '').toLowerCase().trim();
  return id === 'omid' || name === 'omid' || name.includes('omid');
};

// Target order: OBA, araz, bravo, al market, tamstore, bazarstore, rahat, neptun, bolmart, ..., omid
const getMarketSortRank = (market: MarketData): number => {
  const id = (market.id || '').toLowerCase().trim();
  const name = (market.name || '').toLowerCase().trim();

  // 1. OBA
  if (id === 'oba' || name.startsWith('oba') || name.includes('oba')) return 1;

  // 2. araz
  if (id === 'araz' || name.startsWith('araz') || name.includes('araz')) return 2;

  // 3. bravo
  if (id === 'bravo' || name.startsWith('bravo') || name.includes('bravo')) return 3;

  // 4. al market
  if (id === 'al' || id === 'almarket' || id === 'al_market' || name.startsWith('al ') || name === 'al' || name.includes('al market')) return 4;

  // 5. tamstore
  if (id === 'tamstore' || id === 'tam' || name.includes('tamstore') || name.includes('tam store')) return 5;

  // 6. bazarstore
  if (id === 'bazarstore' || name.includes('bazarstore') || name.includes('bazar store')) return 6;

  // 7. rahat
  if (id === 'rahat' || name.includes('rahat')) return 7;

  // 8. neptun
  if (id === 'neptun' || name.includes('neptun')) return 8;

  // 9. bolmart
  if (id === 'bolmart' || name.includes('bolmart') || name.includes('bol mart')) return 9;

  // Last: omid
  if (id === 'omid' || name === 'omid' || name.includes('omid')) return 9999;

  return 999;
};

const sortMarketsByOrder = (marketList: MarketData[]): MarketData[] => {
  return [...marketList].sort((a, b) => {
    const rankA = getMarketSortRank(a);
    const rankB = getMarketSortRank(b);
    if (rankA !== rankB) return rankA - rankB;
    return (a.name || '').localeCompare(b.name || '', 'az');
  });
};

const normalizePathSlug = (raw: string): string => {
  return (raw || '')
    .toLowerCase()
    .replace(/ə/g, 'e')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ğ/g, 'g')
    .replace(/ç/g, 'c')
    .replace(/ş/g, 's')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

const MARKET_SLUG_ALIASES: Record<string, string[]> = {
  oba: ['oba', 'oba-market', 'obamarket'],
  araz: ['araz', 'araz-market', 'arazmarket'],
  bravo: ['bravo', 'bravo-market', 'bravosupermarket', 'bravo-supermarket'],
  al: ['al', 'al-market', 'almarket', 'al_market'],
  tamstore: ['tamstore', 'tam', 'tam-store'],
  bazarstore: ['bazarstore', 'bazar-store'],
  rahat: ['rahat', 'rahat-market', 'rahatmarket'],
  neptun: ['neptun', 'neptun-market', 'neptunmarket'],
  bolmart: ['bolmart', 'bol-mart'],
  grandmart: ['grandmart', 'grand-mart'],
  megastore: ['megastore', 'mega-store'],
  omid: ['omid'],
};

const getMarketSlug = (market: MarketData): string => {
  const idSlug = normalizePathSlug(market.id || '');
  const nameRaw = (market.name || '').trim();
  const nameNoMarket = nameRaw.replace(/\s+market$/i, '').trim();
  const nameSlug = normalizePathSlug(nameNoMarket || nameRaw);

  for (const [canonicalSlug, aliases] of Object.entries(MARKET_SLUG_ALIASES)) {
    if (aliases.includes(idSlug) || aliases.includes(nameSlug) || aliases.includes(normalizePathSlug(nameRaw))) {
      return canonicalSlug;
    }
  }

  if (idSlug && !/^(market-)?\d{6,}$/.test(idSlug) && !/^[0-9a-f-]{16,}$/.test(idSlug)) {
    return idSlug;
  }
  return nameSlug || idSlug || 'market';
};

const resolveMarketFromSlug = (rawPathSlug: string, marketList: MarketData[]): MarketData | null => {
  const slug = normalizePathSlug(rawPathSlug);
  if (!slug || slug === 'secilenler' || slug === 'favorites') return null;

  const direct = marketList.find(m => getMarketSlug(m) === slug);
  if (direct) return direct;

  const byField = marketList.find(m => {
    const idS = normalizePathSlug(m.id || '');
    const nameS = normalizePathSlug(m.name || '');
    const nameShortS = normalizePathSlug((m.name || '').replace(/\s+market$/i, ''));
    return idS === slug || nameS === slug || nameShortS === slug;
  });
  if (byField) return byField;

  for (const [canonicalSlug, aliases] of Object.entries(MARKET_SLUG_ALIASES)) {
    if (canonicalSlug === slug || aliases.includes(slug)) {
      const matched = marketList.find(m => {
        const mSlug = getMarketSlug(m);
        const idS = normalizePathSlug(m.id || '');
        const nameShortS = normalizePathSlug((m.name || '').replace(/\s+market$/i, ''));
        return mSlug === canonicalSlug || aliases.includes(idS) || aliases.includes(nameShortS);
      });
      if (matched) return matched;
    }
  }

  return null;
};

const getPathnameFirstSegment = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    const trimmed = decodeURIComponent(window.location.pathname || '/').replace(/^\/+|\/+$/g, '');
    if (!trimmed) return '';
    return trimmed.split('/')[0] || '';
  } catch {
    return '';
  }
};

const getNotificationSectionQuery = (searchStr?: string): 'sabah' | 'fursetler' | null => {
  if (typeof window === 'undefined') return null;
  try {
    const rawSearch = typeof searchStr === 'string' ? searchStr : window.location.search;
    const param = new URLSearchParams(rawSearch).get('bolme')?.trim().toLowerCase();
    if (param === 'sabah' || param === 'fursetler') return param;
  } catch {}
  return null;
};

const isMarketFullyExpired = (market: MarketData): boolean => {
  const catalogs = market.catalogs || [];

  if (catalogs.length > 0) {
    let totalProducts = 0;
    for (const cat of catalogs) {
      const prods = cat.products || [];
      totalProducts += prods.length;
      for (const prod of prods) {
        const cd = calculateDaysLeft(extractProductEndDate(prod, cat.endDate));
        if (!cd || cd.daysLeft >= 0) {
          return false;
        }
      }
    }
    if (totalProducts > 0) return true;

    return catalogs.every(cat => {
      const cd = cat.endDate ? calculateDaysLeft(cat.endDate) : null;
      return Boolean(cd && cd.daysLeft < 0);
    });
  }

  const prods = market.products || [];
  if (prods.length === 0) return false;
  for (const prod of prods) {
    const cd = calculateDaysLeft(extractProductEndDate(prod, undefined));
    if (!cd || cd.daysLeft >= 0) {
      return false;
    }
  }
  return true;
};

const isMarketEmpty = (market: MarketData): boolean => {
  const catalogs = market.catalogs || [];
  if (catalogs.length > 0) {
    return catalogs.every(cat => (cat.products || []).length === 0);
  }
  return (market.products || []).length === 0;
};

const getMarketPreviewProductCount = (market: MarketData): number => {
  const catalogs = market.catalogs || [];
  if (catalogs.length > 0) {
    return (catalogs[0].products || []).length;
  }
  return (market.products || []).length;
};

const getMarketAvailabilityTier = (market: MarketData, isCustomSelected = false): number => {
  if (isMarketEmpty(market)) return 3;
  if (isMarketFullyExpired(market)) return 2;
  if (!isCustomSelected && getMarketPreviewProductCount(market) < 30) return 1;
  return 0;
};

const DEFAULT_SUPABASE_URL = "https://rnqdjdxokcpfwsqkzrfu.supabase.co";
const DEFAULT_SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJucWRqZHhva2NwZndzcWt6cmZ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwODY0NDAsImV4cCI6MjA3OTY2MjQ0MH0.d1PsO4oMCU2SWDdey5yjVmVzet2uXwKbgbEkQJ9CJFM";

const FeaturedAdImage: React.FC<{
  src: string;
  alt: string;
  fitMode: 'cover' | 'contain';
  onError: () => void;
}> = ({ src, alt, fitMode, onError }) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [isAdImgLoading, setIsAdImgLoading] = useState(true);

  useLayoutEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setIsAdImgLoading(false);
    } else {
      setIsAdImgLoading(true);
    }
  }, [src]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0) {
      setIsAdImgLoading(false);
    }
  };

  return (
    <div className={`relative flex-1 self-stretch min-h-0 w-full h-full overflow-hidden flex items-center justify-center ${fitMode === 'contain' ? 'bg-gray-100' : 'bg-gray-50'}`}>
      {isAdImgLoading && (
        <div className="absolute inset-0 z-[15] flex flex-col items-center justify-center p-2.5 bg-sky-100/80 backdrop-blur-sm animate-pulse pointer-events-none overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
          <div className="relative z-10 w-11/12 h-3/5 rounded-lg bg-white/55 blur-[2px]" />
          <div className="relative z-10 mt-2 w-3/4 h-2.5 rounded-full bg-white/60 blur-[1px]" />
        </div>
      )}
      {fitMode === 'contain' && (
        <img
          key={`bg-${src}`}
          src={src}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover blur-md scale-110 pointer-events-none select-none transition-opacity duration-300 ${
            isAdImgLoading ? 'opacity-0' : 'opacity-45'
          }`}
        />
      )}
      <img
        key={src}
        ref={imgRef}
        src={src}
        alt={alt}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={handleLoad}
        onError={() => {
          setIsAdImgLoading(false);
          onError();
        }}
        className={`absolute inset-0 w-full h-full ${fitMode === 'contain' ? 'z-10 object-contain' : 'object-cover object-center'} pointer-events-none select-none transition-[filter,transform,opacity] duration-[350ms] ease-out ${
          isAdImgLoading ? 'opacity-50 blur-md scale-[1.04]' : 'opacity-100 blur-0 scale-100'
        }`}
      />
    </div>
  );
};

const MarketPreviewThumb: React.FC<{
  product: DiscountProduct;
  dimmed?: boolean;
  deferLoad?: boolean;
  highRes?: boolean;
  className?: string;
}> = ({
  product,
  dimmed = false,
  deferLoad = false,
  highRes = false,
  className = '',
}) => {
  const explicitUrl = getExplicitProductImageUrl(product);
  const bingDim = highRes ? 360 : 150;
  const autoBingUrl = `https://tse2.mm.bing.net/th?q=${encodeURIComponent((product.productName || '') + ' product')}&w=${bingDim}&h=${bingDim}&c=7&rs=1&p=0`;
  const [useFallbackBing, setUseFallbackBing] = useState(() => Boolean(explicitUrl && isImageUrlFailed(explicitUrl)));
  const [imageError, setImageError] = useState(false);
  const initialImgSrc = (explicitUrl && !(explicitUrl && isImageUrlFailed(explicitUrl))) ? explicitUrl : autoBingUrl;
  const [isThumbLoading, setIsThumbLoading] = useState(() => !isImageUrlLoaded(initialImgSrc));
  const [shouldLoad, setShouldLoad] = useState(() => !deferLoad);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!deferLoad) {
      setShouldLoad(true);
    }
  }, [deferLoad]);

  useEffect(() => {
    if (shouldLoad) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoad]);

  useEffect(() => {
    setUseFallbackBing(Boolean(explicitUrl && isImageUrlFailed(explicitUrl)));
    setImageError(false);
  }, [explicitUrl, product.productName]);

  const imgSrc = (explicitUrl && !useFallbackBing) ? explicitUrl : autoBingUrl;

  useLayoutEffect(() => {
    if (!shouldLoad) return;
    if (imageError || isImageUrlLoaded(imgSrc)) {
      setIsThumbLoading(false);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      markImageUrlLoaded(imgSrc);
      setIsThumbLoading(false);
    } else {
      setIsThumbLoading(true);
    }
  }, [imgSrc, imageError, shouldLoad]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0) {
      markImageUrlLoaded(imgSrc);
      setIsThumbLoading(false);
    } else if (explicitUrl && !useFallbackBing) {
      markImageUrlFailed(explicitUrl);
      setUseFallbackBing(true);
      setIsThumbLoading(!isImageUrlLoaded(autoBingUrl));
    } else {
      markImageUrlFailed(imgSrc);
      setIsThumbLoading(false);
      setImageError(true);
    }
  };

  useEffect(() => {
    if (!shouldLoad || imageError || !isThumbLoading) return;
    if (isImageUrlLoaded(imgSrc)) {
      setIsThumbLoading(false);
      return;
    }
    const el = imgRef.current;
    if (!el) return;

    if (el.complete) {
      if (el.naturalWidth > 0) {
        markImageUrlLoaded(imgSrc);
        setIsThumbLoading(false);
        return;
      }
      if (explicitUrl && !useFallbackBing) {
        markImageUrlFailed(explicitUrl);
        setUseFallbackBing(true);
        setIsThumbLoading(!isImageUrlLoaded(autoBingUrl));
      } else {
        markImageUrlFailed(imgSrc);
        setIsThumbLoading(false);
        setImageError(true);
      }
      return;
    }

    const pollTimer = window.setInterval(() => {
      const cur = imgRef.current;
      if (cur && cur.complete && cur.naturalWidth > 0) {
        markImageUrlLoaded(imgSrc);
        setIsThumbLoading(false);
      }
    }, 200);

    let stallTimer: number | null = null;
    const startStallTimer = () => {
      if (stallTimer !== null) return;
      stallTimer = window.setTimeout(() => {
        stallTimer = null;
        const cur = imgRef.current;
        if (!cur) return;
        if (cur.complete && cur.naturalWidth > 0) {
          markImageUrlLoaded(imgSrc);
          setIsThumbLoading(false);
          return;
        }
        if (explicitUrl && !useFallbackBing) {
          markImageUrlFailed(explicitUrl);
          setUseFallbackBing(true);
          setIsThumbLoading(!isImageUrlLoaded(autoBingUrl));
        } else {
          markImageUrlFailed(imgSrc);
          setIsThumbLoading(false);
          setImageError(true);
        }
      }, 3500);
    };

    if (typeof IntersectionObserver === 'undefined') {
      startStallTimer();
      return () => {
        window.clearInterval(pollTimer);
        if (stallTimer !== null) window.clearTimeout(stallTimer);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          const cur = imgRef.current;
          if (cur && cur.complete && cur.naturalWidth > 0) {
            markImageUrlLoaded(imgSrc);
            setIsThumbLoading(false);
            return;
          }
          startStallTimer();
        }
      },
      { rootMargin: '150px 250px' }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      window.clearInterval(pollTimer);
      if (stallTimer !== null) window.clearTimeout(stallTimer);
    };
  }, [shouldLoad, imgSrc, imageError, isThumbLoading, explicitUrl, useFallbackBing, autoBingUrl]);

  return (
    <div ref={containerRef} className={className || 'aspect-square w-full rounded-lg bg-gray-50/70 overflow-hidden relative flex items-center justify-center'}>
      {!shouldLoad ? (
        <div className="w-full h-full bg-gray-100/75" aria-hidden="true" />
      ) : (
        <>
          {!imageError && isThumbLoading && (
            <div className="absolute inset-0 z-[4] pointer-events-none overflow-hidden bg-sky-100/80 backdrop-blur-sm animate-pulse" aria-hidden="true">
              <div className="w-full h-full bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
            </div>
          )}
          {!imageError ? (
            <img
              key={imgSrc}
              ref={imgRef}
              src={imgSrc}
              alt={product.productName || ''}
              loading={deferLoad ? 'lazy' : 'eager'}
              decoding="async"
              onLoad={handleLoad}
              onError={() => {
                if (explicitUrl && !useFallbackBing) {
                  markImageUrlFailed(explicitUrl);
                  setUseFallbackBing(true);
                  setIsThumbLoading(!isImageUrlLoaded(autoBingUrl));
                } else {
                  markImageUrlFailed(imgSrc);
                  setIsThumbLoading(false);
                  setImageError(true);
                }
              }}
              className={`w-full h-full object-contain ${highRes ? 'p-1' : 'p-0.5'} mix-blend-multiply transition-[transform,opacity,filter] duration-200 ${
                isThumbLoading ? 'opacity-0 blur-sm' : dimmed ? 'grayscale-[55%] opacity-75 blur-none' : 'opacity-100 blur-none'
              }`}
            />
          ) : (
            <Package className="w-4 h-4 text-gray-300" />
          )}
        </>
      )}
    </div>
  );
};

const BoostedCompactMiniCard: React.FC<{
  product: DiscountProduct;
  onClick: () => void;
}> = ({ product, onClick }) => {
  const explicitUrl = getExplicitProductImageUrl(product);
  const autoBingUrl = `https://tse2.mm.bing.net/th?q=${encodeURIComponent((product.productName || '') + ' product')}&w=200&h=200&c=7&rs=1&p=0`;
  const [useFallbackBing, setUseFallbackBing] = useState(() => Boolean(explicitUrl && isImageUrlFailed(explicitUrl)));
  const [imageError, setImageError] = useState(false);
  const initialImgSrc = (explicitUrl && !isImageUrlFailed(explicitUrl)) ? explicitUrl : autoBingUrl;
  const [isImgLoading, setIsImgLoading] = useState(() => !isImageUrlLoaded(initialImgSrc));
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setUseFallbackBing(Boolean(explicitUrl && isImageUrlFailed(explicitUrl)));
    setImageError(false);
  }, [explicitUrl, product.productName]);

  const imgSrc = explicitUrl && !useFallbackBing ? explicitUrl : autoBingUrl;

  useLayoutEffect(() => {
    if (imageError || isImageUrlLoaded(imgSrc)) {
      setIsImgLoading(false);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      markImageUrlLoaded(imgSrc);
      setIsImgLoading(false);
    } else {
      setIsImgLoading(true);
    }
  }, [imgSrc, imageError]);

  useEffect(() => {
    if (imageError || !isImgLoading) return;
    if (isImageUrlLoaded(imgSrc)) {
      setIsImgLoading(false);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth > 0) {
        markImageUrlLoaded(imgSrc);
        setIsImgLoading(false);
        return;
      }
      if (explicitUrl && !useFallbackBing) {
        markImageUrlFailed(explicitUrl);
        setUseFallbackBing(true);
        setIsImgLoading(!isImageUrlLoaded(autoBingUrl));
      } else {
        markImageUrlFailed(imgSrc);
        setIsImgLoading(false);
        setImageError(true);
      }
      return;
    }

    const pollTimer = window.setInterval(() => {
      const cur = imgRef.current;
      if (cur && cur.complete && cur.naturalWidth > 0) {
        markImageUrlLoaded(imgSrc);
        setIsImgLoading(false);
      }
    }, 200);

    const timer = window.setTimeout(() => {
      const cur = imgRef.current;
      if (cur && cur.complete && cur.naturalWidth > 0) {
        markImageUrlLoaded(imgSrc);
        setIsImgLoading(false);
        return;
      }
      if (explicitUrl && !useFallbackBing) {
        markImageUrlFailed(explicitUrl);
        setUseFallbackBing(true);
        setIsImgLoading(!isImageUrlLoaded(autoBingUrl));
      } else {
        markImageUrlFailed(imgSrc);
        setIsImgLoading(false);
        setImageError(true);
      }
    }, 3500);
    return () => {
      window.clearInterval(pollTimer);
      window.clearTimeout(timer);
    };
  }, [imgSrc, imageError, isImgLoading, explicitUrl, useFallbackBing, autoBingUrl]);

  const { cleanName } = extractQuantityAndCleanName(product.productName || '');
  const displayName = cleanName || product.productName || '';

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-[calc((100%-3.5rem)/4)] sm:w-28 md:w-32 shrink-0 bg-white hover:bg-gray-50/70 rounded-xl border border-gray-200/90 hover:border-emerald-300 shadow-2xs overflow-hidden flex flex-col text-left cursor-pointer active:scale-[0.98] transition-all group select-none"
    >
      <div className="w-full aspect-square bg-gray-50 flex items-center justify-center relative overflow-hidden p-1">
        {!imageError && isImgLoading && (
          <div className="absolute inset-0 z-[2] pointer-events-none overflow-hidden bg-sky-100/80 backdrop-blur-sm animate-pulse" aria-hidden="true">
            <div className="w-full h-full bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
          </div>
        )}
        {!imageError ? (
          <img
            key={imgSrc}
            ref={imgRef}
            src={imgSrc}
            alt={displayName}
            loading="eager"
            decoding="async"
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth > 0) {
                markImageUrlLoaded(imgSrc);
                setIsImgLoading(false);
              } else if (explicitUrl && !useFallbackBing) {
                markImageUrlFailed(explicitUrl);
                setUseFallbackBing(true);
                setIsImgLoading(!isImageUrlLoaded(autoBingUrl));
              } else {
                markImageUrlFailed(imgSrc);
                setIsImgLoading(false);
                setImageError(true);
              }
            }}
            onError={() => {
              if (explicitUrl && !useFallbackBing) {
                markImageUrlFailed(explicitUrl);
                setUseFallbackBing(true);
                setIsImgLoading(!isImageUrlLoaded(autoBingUrl));
              } else {
                markImageUrlFailed(imgSrc);
                setIsImgLoading(false);
                setImageError(true);
              }
            }}
            className={`w-full h-full object-contain mix-blend-multiply group-hover:scale-105 transition-[transform,opacity,filter] duration-200 ${
              isImgLoading ? 'opacity-0 blur-sm' : 'opacity-100 blur-none'
            }`}
          />
        ) : (
          <Package className="w-4 h-4 text-gray-300" />
        )}
      </div>
      <div className="px-1.5 pt-1 pb-1.5 flex-1 flex flex-col justify-between gap-0.5 w-full min-w-0">
        <div className="text-[10.5px] sm:text-xs font-bold text-gray-800 leading-[1.15] line-clamp-2 w-full">
          {displayName}
        </div>
        <div className="flex items-baseline gap-1 flex-wrap leading-none pt-0.5">
          <span className="text-[12.5px] sm:text-sm font-black text-emerald-600 whitespace-nowrap">
            {product.newPrice} <span className="text-[0.8em] font-bold">₼</span>
          </span>
          {product.oldPrice && product.oldPrice !== '---' && (
            <span className="text-[9.5px] sm:text-[10px] text-red-500 line-through font-semibold whitespace-nowrap">
              {product.oldPrice}
            </span>
          )}
        </div>
      </div>
    </button>
  );
};

const formatMarketButtonName = (name: string) => {
  const trimmed = (name || '').trim();
  if (/^al(\s+market)?$/i.test(trimmed)) {
    return 'Al Market';
  }
  return trimmed.replace(/\s+Market$/i, '') || trimmed;
};

const MARKET_COLOR_STYLES: Record<string, { unselected: string; selected: string }> = {
  araz: {
    unselected: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300/80',
    selected: 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/25'
  },
  bravo: {
    unselected: 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-300/80',
    selected: 'bg-amber-500 text-white shadow-xs ring-2 ring-amber-400/25'
  },
  bazarstore: {
    unselected: 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-300/80',
    selected: 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-500/25'
  },
  oba: {
    unselected: 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-300/80',
    selected: 'bg-teal-600 text-white shadow-xs ring-2 ring-teal-500/25'
  },
  neptun: {
    unselected: 'bg-orange-50 text-orange-800 hover:bg-orange-100 border border-orange-300/80',
    selected: 'bg-orange-600 text-white shadow-xs ring-2 ring-orange-500/25'
  },
  rahat: {
    unselected: 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-300/80',
    selected: 'bg-purple-600 text-white shadow-xs ring-2 ring-purple-500/25'
  },
  bolmart: {
    unselected: 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-300/80',
    selected: 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-500/25'
  },
  al: {
    unselected: 'bg-yellow-50 text-yellow-900 hover:bg-yellow-100 border border-yellow-300/80',
    selected: 'bg-yellow-500 text-gray-900 shadow-xs ring-2 ring-yellow-400/25'
  },
  tamstore: {
    unselected: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border border-cyan-300/80',
    selected: 'bg-cyan-600 text-white shadow-xs ring-2 ring-cyan-500/25'
  },
  grandmart: {
    unselected: 'bg-violet-50 text-violet-800 hover:bg-violet-100 border border-violet-300/80',
    selected: 'bg-violet-600 text-white shadow-xs ring-2 ring-violet-500/25'
  },
  megastore: {
    unselected: 'bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100 border border-fuchsia-300/80',
    selected: 'bg-fuchsia-600 text-white shadow-xs ring-2 ring-fuchsia-500/25'
  }
};

const FALLBACK_PALETTES = [
  { unselected: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300/80', selected: 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/25' },
  { unselected: 'bg-amber-50 text-amber-900 hover:bg-amber-100 border border-amber-300/80', selected: 'bg-amber-500 text-white shadow-xs ring-2 ring-amber-400/25' },
  { unselected: 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-indigo-300/80', selected: 'bg-indigo-600 text-white shadow-xs ring-2 ring-indigo-500/25' },
  { unselected: 'bg-orange-50 text-orange-800 hover:bg-orange-100 border border-orange-300/80', selected: 'bg-orange-600 text-white shadow-xs ring-2 ring-orange-500/25' },
  { unselected: 'bg-purple-50 text-purple-800 hover:bg-purple-100 border border-purple-300/80', selected: 'bg-purple-600 text-white shadow-xs ring-2 ring-purple-500/25' },
  { unselected: 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-300/80', selected: 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-500/25' },
  { unselected: 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-300/80', selected: 'bg-teal-600 text-white shadow-xs ring-2 ring-teal-500/25' },
  { unselected: 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border border-cyan-300/80', selected: 'bg-cyan-600 text-white shadow-xs ring-2 ring-cyan-500/25' },
  { unselected: 'bg-violet-50 text-violet-800 hover:bg-violet-100 border border-violet-300/80', selected: 'bg-violet-600 text-white shadow-xs ring-2 ring-violet-500/25' },
  { unselected: 'bg-fuchsia-50 text-fuchsia-800 hover:bg-fuchsia-100 border border-fuchsia-300/80', selected: 'bg-fuchsia-600 text-white shadow-xs ring-2 ring-fuchsia-500/25' },
  { unselected: 'bg-lime-50 text-lime-900 hover:bg-lime-100 border border-lime-300/80', selected: 'bg-lime-600 text-white shadow-xs ring-2 ring-lime-500/25' },
  { unselected: 'bg-pink-50 text-pink-800 hover:bg-pink-100 border border-pink-300/80', selected: 'bg-pink-600 text-white shadow-xs ring-2 ring-pink-500/25' },
];

const getMarketButtonStyle = (market: MarketData, index: number, isSelected: boolean) => {
  const normId = (market.id || '').toLowerCase().trim().replace(/\s+market$/i, '').replace(/\s+/g, '');
  const normName = (market.name || '').toLowerCase().trim().replace(/\s+market$/i, '').replace(/\s+/g, '');
  const theme = (market.themeColor || '').toLowerCase();

  const matched = 
    MARKET_COLOR_STYLES[normId] || 
    MARKET_COLOR_STYLES[normName] || 
    MARKET_COLOR_STYLES[theme] || 
    FALLBACK_PALETTES[index % FALLBACK_PALETTES.length];

  return isSelected ? matched.selected : matched.unselected;
};

const SEARCH_HISTORY_STORAGE_KEY = 'endirim_recent_searches';
const LAST_SUCCESSFUL_SEARCH_STORAGE_KEY = 'endirim_last_successful_search';
const DEFAULT_LAST_SUCCESSFUL_SEARCH = 'kərə';
const DEFAULT_SEARCH_HISTORY = ['kərə', 'yağ', 'kolbasa', 'cips'];

const formatSearchChipLabel = (term: string): string => {
  const clean = term.trim();
  const chars = Array.from(clean);
  if (chars.length > 7) {
    return `${chars.slice(0, 7).join('')}...`;
  }
  return clean;
};



interface ViewState {
  activeMarketId: string | null;
  searchQuery: string;
  showFavorites: boolean;
}

const getProductAddedTimestamp = (product: DiscountProduct): number => {
  const raw =
    product.addedAt ??
    (product as any).createdAt ??
    (product as any).created_at;
  if (typeof raw === 'number' && !isNaN(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw);
    if (!isNaN(parsed)) return parsed;
    const ms = Date.parse(raw);
    if (!isNaN(ms)) return ms;
  }
  return 0;
};

const getProductExpirySortWeight = (product: DiscountProduct, catalogEndDate?: string): number => {
  const cd = calculateDaysLeft(extractProductEndDate(product, catalogEndDate));
  if (cd && cd.daysLeft < 0) return 1_000_000 + Math.abs(cd.daysLeft);
  return 0;
};

const sortProductsNewestFirstWithExpiredLast = <T extends DiscountProduct>(products: T[], catalogEndDate?: string): T[] => {
  if (products.length <= 1) return products;
  return products
    .map((item, idx) => ({
      item,
      idx,
      weight: getProductExpirySortWeight(item, catalogEndDate),
      addedAt: getProductAddedTimestamp(item),
    }))
    .sort((a, b) => {
      if (a.weight !== b.weight) return a.weight - b.weight;
      if (a.weight === 0 && a.addedAt !== b.addedAt) return b.addedAt - a.addedAt;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
};

const normalizeMarketProduct = (p: DiscountProduct): DiscountProduct => {
  const exp = 
    p.expiryDate || 
    (p as any).bitis || 
    (p as any).bitisTarixi || 
    (p as any).bitis_tarixi || 
    (p as any).bitis_tarix || 
    (p as any).endDate || 
    (p as any).end_date || 
    (p as any).expiry_date || 
    (p as any).son_tarix || 
    (p as any).sonTarix;
  const rawImageUrl = typeof (p as any).imageUrl === 'string' ? (p as any).imageUrl.trim() : '';
  const rawCustomImageUrl = typeof p.customImageUrl === 'string' ? p.customImageUrl.trim() : '';
  return {
    ...p,
    imageUrl: rawImageUrl || undefined,
    customImageUrl: rawCustomImageUrl || undefined,
    expiryDate: exp ? String(exp).trim() : undefined,
    bitis: (p as any).bitis || (exp ? String(exp).trim() : undefined)
  };
};

const migrateMarketData = (incomingMarkets: MarketData[]): MarketData[] => {
  const seenById = new Map<string, MarketData>();

  for (const m of (incomingMarkets || [])) {
    if (!m || typeof m !== 'object') continue;
    const rawId = (m.id || m.name || '').trim();
    if (!rawId) continue;
    const canonId = rawId.toLowerCase();

    let overrideColor = m.themeColor;
    if (canonId === 'araz') overrideColor = 'amber';
    if (canonId === 'oba') overrideColor = 'green';

    let overrideLogoUrl = m.logoUrl;
    if (canonId === 'araz' || (m.name || '').toLowerCase().includes('araz')) {
      overrideLogoUrl = 'https://b7x9kq.arazmarket.az/storage/news/dsc_9152.jpg';
    }
    if ((m.name || '').toLowerCase().includes('rahat')) {
      overrideLogoUrl = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRTsEY6AAE18u9Y57PHT9fxiujtBzAMxNFVtZl7TgONVA&s=10';
    }
    if (canonId === 'omid' || (m.name || '').toLowerCase().includes('omid')) {
      overrideLogoUrl = overrideLogoUrl || 'https://omid.az/cdn/shop/files/logo-square-bg_b02cc3d7-332a-4af5-af81-cbe0f6b16235.png?v=1742375886';
    }

    const normProducts = Array.isArray(m.products) ? m.products.map(normalizeMarketProduct) : [];
    const rawCatalogs = Array.isArray(m.catalogs) ? m.catalogs : [];

    // Normalize products inside existing catalogs
    let normalizedCatalogs = rawCatalogs.map(c => {
      const cProds = Array.isArray(c.products) ? c.products.map(normalizeMarketProduct) : [];
      let cEndDate = c.endDate;
      if (!cEndDate) {
        const dates = cProds.map(p => p.expiryDate || (p as any).bitis).filter(Boolean) as string[];
        if (dates.length > 0) cEndDate = dates.sort()[dates.length - 1];
      }
      return {
        ...c,
        products: cProds,
        endDate: cEndDate
      };
    });

    if (normalizedCatalogs.length === 0 && normProducts.length > 0) {
      const dates = normProducts.map(p => p.expiryDate || (p as any).bitis).filter(Boolean) as string[];
      const catalogEndDate = dates.length > 0 ? dates.sort()[dates.length - 1] : undefined;
      normalizedCatalogs = [{
        id: 'main',
        name: 'Əsas Kataloq',
        products: normProducts,
        lastUpdated: m.lastUpdated || new Date().toISOString(),
        url: m.url,
        endDate: catalogEndDate
      }];
    }

    // Keep root m.products strictly mirrored to primary catalog so manual Supabase deletes
    // in either catalogs[0].products or an empty catalog cannot be resurrected by stale root products
    const canonicalProducts = normalizedCatalogs.length > 0
      ? normalizedCatalogs[0].products
      : normProducts;

    const updatedMarket: MarketData = {
      ...m,
      themeColor: overrideColor,
      logoUrl: overrideLogoUrl,
      catalogs: normalizedCatalogs,
      products: canonicalProducts
    };

    const existing = seenById.get(canonId);
    if (!existing) {
      seenById.set(canonId, updatedMarket);
    } else {
      // Deduplicate any duplicate market entry keeping the fuller/newer record
      const existingCount = (existing.catalogs || []).reduce((acc, c) => acc + (c.products?.length || 0), 0) || (existing.products?.length || 0);
      const nextCount = (updatedMarket.catalogs || []).reduce((acc, c) => acc + (c.products?.length || 0), 0) || (updatedMarket.products?.length || 0);
      const existingTs = Date.parse(existing.lastUpdated || '') || 0;
      const nextTs = Date.parse(updatedMarket.lastUpdated || '') || 0;
      if (nextTs > existingTs || (nextTs === existingTs && nextCount > existingCount)) {
        seenById.set(canonId, updatedMarket);
      }
    }
  }

  return sortMarketsByOrder(Array.from(seenById.values()));
};

const CATEGORY_TAG_COLORS = [
  { chip: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100', count: 'bg-emerald-100/90 text-emerald-800' },
  { chip: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100', count: 'bg-sky-100/90 text-sky-800' },
  { chip: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100', count: 'bg-amber-100/90 text-amber-900' },
  { chip: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100', count: 'bg-rose-100/90 text-rose-800' },
  { chip: 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100', count: 'bg-violet-100/90 text-violet-800' },
  { chip: 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100', count: 'bg-teal-100/90 text-teal-800' },
  { chip: 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100', count: 'bg-orange-100/90 text-orange-800' },
  { chip: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100', count: 'bg-indigo-100/90 text-indigo-800' },
  { chip: 'bg-pink-50 text-pink-700 border-pink-200 hover:bg-pink-100', count: 'bg-pink-100/90 text-pink-800' },
  { chip: 'bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100', count: 'bg-cyan-100/90 text-cyan-800' },
];

const App: React.FC = () => {
  const initialCachedMarkets = useMemo<MarketData[] | null>(() => {
    try {
      const saved = localStorage.getItem('marketData_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return migrateMarketData(parsed);
        }
      }
    } catch (e) {}
    return null;
  }, []);

  const [isLoading, setIsLoading] = useState(true);
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig | null>(() => {
    try {
      const saved = localStorage.getItem('supabaseConfig');
      if (saved) return JSON.parse(saved);
      return { supabaseUrl: DEFAULT_SUPABASE_URL, supabaseKey: DEFAULT_SUPABASE_KEY };
    } catch { return { supabaseUrl: DEFAULT_SUPABASE_URL, supabaseKey: DEFAULT_SUPABASE_KEY }; }
  });

  const [isCloudConnected, setIsCloudConnected] = useState(() => {
    if (supabaseConfig) return supabaseService.initializeSupabase(supabaseConfig);
    return false;
  });
  const [hasCloudMarketsArrived, setHasCloudMarketsArrived] = useState(() => !isCloudConnected);
  const [hasCloudBannersArrived, setHasCloudBannersArrived] = useState(() => !isCloudConnected);
  const [cloudWaitTimedOut, setCloudWaitTimedOut] = useState(
    () => initialCachedMarkets !== null || !isCloudConnected || (typeof navigator !== 'undefined' && navigator.onLine === false)
  );
  const hasStartedInitialAssetPreloadRef = useRef<boolean>(false);

  const [markets, setMarkets] = useState<MarketData[]>(() => initialCachedMarkets ?? INITIAL_MARKETS);
  const [favorites, setFavorites] = useState<FavoriteItem[]>(() => {
    try {
      const saved = localStorage.getItem('endirim_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch (e) { return []; }
  });
  const favoritesRef = useRef<FavoriteItem[]>(favorites);
  favoritesRef.current = favorites;

  useEffect(() => {
    try { localStorage.setItem('endirim_favorites', JSON.stringify(favorites)); }
    catch (e) {}
  }, [favorites]);

  const [customMarketOrder, setCustomMarketOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('endirim_custom_market_order');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch (e) {
      return [];
    }
  });
  const [isMarketOrderModalOpen, setIsMarketOrderModalOpen] = useState(false);
  const [isPriceGameOpen, setIsPriceGameOpen] = useState(false);
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [isAdminPushModalOpen, setIsAdminPushModalOpen] = useState(false);
  const [isPwaInstallModalOpen, setIsPwaInstallModalOpen] = useState(false);
  const [showInstallSoftPrompt, setShowInstallSoftPrompt] = useState<boolean>(false);
  const { isInstallable, isInstalled, isStandalone, isIOS, install: triggerPwaInstall } = usePWAInstall();
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionStatus>(() => getNotificationPermissionStatus());
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() => {
    const loaded = loadNotificationPreferences();
    if (customMarketOrder.length > 0 && !loaded.manualMarketSelection) {
      return { ...loaded, selectedMarketIds: [...customMarketOrder] };
    }
    return loaded;
  });
  const hasAutoRequestedStandaloneNotifRef = useRef<boolean>(false);
  const notifPermissionRef = useRef<NotificationPermissionStatus>(notifPermission);
  notifPermissionRef.current = notifPermission;
  const notifPrefsRef = useRef<NotificationPreferences>(notifPrefs);
  notifPrefsRef.current = notifPrefs;
  const isStandaloneRef = useRef<boolean>(isStandalone);
  isStandaloneRef.current = isStandalone;
  const pendingPushPrefsSyncTimerRef = useRef<number | null>(null);
  const hasInitialCloudMarketSnapshotRef = useRef<boolean>(false);
  const notifiedMarketProductBaselineRef = useRef<Map<string, number>>(new Map());
  const pendingMarketBatchNotifyTimerRef = useRef<number | null>(null);
  const hasInitialCloudBannersSnapshotRef = useRef<boolean>(false);
  const notifiedUpcomingCountBaselineRef = useRef<Map<string, number>>(new Map());
  const pendingUpcomingBatchNotifyTimerRef = useRef<number | null>(null);

  const lastPushSyncAtRef = useRef<number>(0);

  useEffect(() => {
    const attemptPushSync = async (force: boolean) => {
      if (!isStandaloneRef.current || getNotificationPermissionStatus() !== 'granted') return;
      await registerNotificationServiceWorker();
      if (!notifPrefsRef.current.enabled || !isCloudConnected) return;
      const now = Date.now();
      if (!force && now - lastPushSyncAtRef.current < 120000) return;
      lastPushSyncAtRef.current = now;
      const res = await syncDeviceWebPushSubscription(notifPrefsRef.current, isStandaloneRef.current);
      if (!res.subscribed) {
        lastPushSyncAtRef.current = 0;
      }
    };

    if (isStandalone && notifPermission === 'granted') {
      void attemptPushSync(true);
    }

    const syncPermAndResubscribe = () => {
      const nextPerm = getNotificationPermissionStatus();
      setNotifPermission(nextPerm);
      if (document.visibilityState === 'visible' && nextPerm === 'granted') {
        void attemptPushSync(false);
      }
    };
    const handleOnline = () => {
      if (getNotificationPermissionStatus() === 'granted') {
        void attemptPushSync(true);
      }
    };

    window.addEventListener('focus', syncPermAndResubscribe);
    document.addEventListener('visibilitychange', syncPermAndResubscribe);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('focus', syncPermAndResubscribe);
      document.removeEventListener('visibilitychange', syncPermAndResubscribe);
      window.removeEventListener('online', handleOnline);
    };
  }, [isStandalone, notifPermission, isCloudConnected]);

  const handleRequestNotificationPermission = useCallback(async (): Promise<NotificationPermissionStatus> => {
    const nextStatus = await requestAppNotificationPermission();
    setNotifPermission(nextStatus);
    if (nextStatus === 'granted') {
      const updatedPrefs = loadNotificationPreferences();
      if (customMarketOrder.length > 0 && !updatedPrefs.manualMarketSelection) {
        updatedPrefs.selectedMarketIds = [...customMarketOrder];
        saveNotificationPreferences(updatedPrefs);
      }
      setNotifPrefs(updatedPrefs);
      markFirstNativePromptShown();
      dismissNotificationPrompt();
      void syncDeviceWebPushSubscription(updatedPrefs, isStandaloneRef.current);
    } else if (nextStatus === 'denied') {
      markFirstNativePromptShown();
      dismissNotificationPrompt();
    }
    return nextStatus;
  }, [customMarketOrder]);

  useEffect(() => {
    if (!isStandalone || isLoading) return;
    recordStandaloneNotificationLaunch();
  }, [isStandalone, isLoading]);

  useEffect(() => {
    if (!isStandalone || isLoading) return;
    recordStandaloneNotificationLaunch();
    if (notifPermission !== 'default' || !notifPrefs.enabled || isNotificationPromptDismissed()) {
      return;
    }
    if (hasAutoRequestedStandaloneNotifRef.current) return;

    // After the initial launch prompt has already been shown, rely on the persistent top banner card instead of auto-opening the modal
    if (hasCompletedFirstNativePrompt()) {
      return;
    }

    let cancelled = false;
    let detachGestureListener: (() => void) | null = null;

    const triggerNativePrompt = async (fromGesture: boolean) => {
      if (
        cancelled ||
        getNotificationPermissionStatus() !== 'default' ||
        !notifPrefsRef.current.enabled ||
        isNotificationPromptDismissed()
      ) {
        return;
      }
      const startedAt = Date.now();
      const status = await handleRequestNotificationPermission();
      if (cancelled) return;
      const elapsed = Date.now() - startedAt;

      if (status === 'granted') {
        markFirstNativePromptShown();
        dismissNotificationPrompt();
      } else if (status === 'default') {
        if (elapsed >= 350) {
          // Native dialog was shown on first launch and dismissed by user; future 5-launch reminders will show our suggestion modal
          markFirstNativePromptShown();
          dismissNotificationPrompt();
        } else if (!fromGesture) {
          // Browser requires a user gesture (click/touchend/keydown) to show native notification prompt
          let triggered = false;
          const onFirstGesture = (e: Event) => {
            if (triggered) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest?.('[data-notif-bell="true"]')) {
              detachGestureListener?.();
              detachGestureListener = null;
              return;
            }
            triggered = true;
            detachGestureListener?.();
            detachGestureListener = null;
            void triggerNativePrompt(true);
          };
          window.addEventListener('touchend', onFirstGesture, { once: true, capture: true });
          window.addEventListener('click', onFirstGesture, { once: true, capture: true });
          window.addEventListener('keydown', onFirstGesture, { once: true, capture: true });
          detachGestureListener = () => {
            window.removeEventListener('touchend', onFirstGesture, { capture: true });
            window.removeEventListener('click', onFirstGesture, { capture: true });
            window.removeEventListener('keydown', onFirstGesture, { capture: true });
          };
        }
      }
    };

    const timer = window.setTimeout(() => {
      if (
        !cancelled &&
        !hasAutoRequestedStandaloneNotifRef.current &&
        getNotificationPermissionStatus() === 'default' &&
        notifPrefsRef.current.enabled &&
        !isNotificationPromptDismissed()
      ) {
        hasAutoRequestedStandaloneNotifRef.current = true;
        void triggerNativePrompt(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      detachGestureListener?.();
      detachGestureListener = null;
    };
  }, [isStandalone, isLoading, notifPermission, notifPrefs.enabled, handleRequestNotificationPermission]);

  useEffect(() => {
    if (isInstalled) {
      setShowInstallSoftPrompt(false);
      setIsPwaInstallModalOpen(false);
    }
  }, [isInstalled]);

  useEffect(() => {
    if (isLoading || isInstalled || !(isInstallable || isIOS) || isInstallPromptDismissed()) {
      setShowInstallSoftPrompt(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!isInstallPromptDismissed()) {
        setShowInstallSoftPrompt(true);
      }
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [isLoading, isInstalled, isInstallable, isIOS]);

  const handleHeaderInstallClick = useCallback(async () => {
    if (isInstallable) {
      const outcome = await triggerPwaInstall();
      if (outcome === 'unavailable') {
        setIsPwaInstallModalOpen(true);
      }
      return;
    }
    setIsPwaInstallModalOpen(true);
  }, [isInstallable, triggerPwaInstall]);

  const handleUpdateNotifPrefs = useCallback((next: NotificationPreferences) => {
    const prevPrefs = notifPrefsRef.current;
    const prevEnabled = prevPrefs.enabled;
    setNotifPrefs(next);
    saveNotificationPreferences(next);

    // Prevent newly re-enabled markets from firing retroactive notifications for already-loaded items
    const marketBaseline = notifiedMarketProductBaselineRef.current;
    marketsRef.current.forEach((m) => {
      if (
        !isMarketSelectedForNotifications(m.id, prevPrefs) &&
        isMarketSelectedForNotifications(m.id, next)
      ) {
        const count =
          m.catalogs && m.catalogs.length > 0
            ? m.catalogs.reduce((sum, c) => sum + (c.products?.length || 0), 0)
            : (m.products?.length || 0);
        marketBaseline.set(m.id, count);
      }
    });

    if (pendingPushPrefsSyncTimerRef.current !== null) {
      window.clearTimeout(pendingPushPrefsSyncTimerRef.current);
      pendingPushPrefsSyncTimerRef.current = null;
    }

    if (notifPermissionRef.current === 'granted' && isStandaloneRef.current) {
      if (!next.enabled) {
        if (prevEnabled) {
          void unsubscribeDeviceFromWebPush();
        }
      } else {
        const delayMs = next.enabled !== prevEnabled ? 0 : 450;
        pendingPushPrefsSyncTimerRef.current = window.setTimeout(() => {
          pendingPushPrefsSyncTimerRef.current = null;
          void syncDeviceWebPushSubscription(next, isStandaloneRef.current);
        }, delayMs);
      }
    }
  }, []);

  useEffect(() => {
    try {
      if (customMarketOrder.length > 0) {
        localStorage.setItem('endirim_custom_market_order', JSON.stringify(customMarketOrder));
      } else {
        localStorage.removeItem('endirim_custom_market_order');
      }
    } catch (e) {}
  }, [customMarketOrder]);
  
  const pendingRouteSlugRef = useRef<string | null>(null);
  const pendingRouteSectionRef = useRef<'sabah' | 'fursetler' | null>(getNotificationSectionQuery());
  const [activeMarketId, setActiveMarketId] = useState<string | null>(() => {
    const slug = normalizePathSlug(getPathnameFirstSegment());
    if (!slug || slug === 'secilenler' || slug === 'favorites') return null;
    const matched = resolveMarketFromSlug(slug, markets);
    if (matched) return matched.id;
    pendingRouteSlugRef.current = slug;
    return null;
  });
  const [pendingUpcomingScrollMarketId, setPendingUpcomingScrollMarketId] = useState<string | null>(() => {
    if (pendingRouteSectionRef.current === 'sabah') {
      const slug = normalizePathSlug(getPathnameFirstSegment());
      const matched = slug ? resolveMarketFromSlug(slug, markets) : null;
      if (matched) {
        pendingRouteSectionRef.current = null;
        return matched.id;
      }
    }
    return null;
  });
  const [pendingHomeSectionScroll, setPendingHomeSectionScroll] = useState<'fursetler' | null>(() => {
    if (pendingRouteSectionRef.current === 'fursetler') {
      const slug = normalizePathSlug(getPathnameFirstSegment());
      if (!slug) {
        pendingRouteSectionRef.current = null;
        return 'fursetler';
      }
    }
    return null;
  });
  const [activeCatalogId, setActiveCatalogId] = useState<string | null>(null);
  const [activeCatalogByMarket, setActiveCatalogByMarket] = useState<Record<string, string>>({});
  const [detailStartOffset, setDetailStartOffset] = useState(0);
  const [visibleDetailCount, setVisibleDetailCount] = useState(12);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreTopSentinelRef = useRef<HTMLDivElement | null>(null);
  const upwardPrependAnchorRef = useRef<
    | { kind: 'category'; targetId: string; beforeTop: number }
    | { kind: 'idx'; anchorIdx: number; beforeTop: number }
    | null
  >(null);
  const isUpwardLoadingRef = useRef<boolean>(false);
  const upwardCooldownUntilRef = useRef<number>(0);
  const jumpSettledAtRef = useRef<number>(0);
  const lastCategoryJumpAnchorRef = useRef<{ marketId: string; category: string; until: number } | null>(null);
  const stickyHeaderRef = useRef<HTMLDivElement>(null);
  const [stickyHeaderHeight, setStickyHeaderHeight] = useState<number>(115);
  const scrollVelocityRef = useRef<{ y: number; t: number; vy: number }>({ y: 0, t: 0, vy: 0 });
  const preserveSliceOnMarketChangeRef = useRef<boolean>(false);

  const parsePriceNumber = (val: any): number => {
    if (val === null || val === undefined) return NaN;
    if (typeof val === 'number') return isNaN(val) ? NaN : val;
    const str = String(val).replace(',', '.').replace(/[^0-9.]/g, '');
    return parseFloat(str);
  };

  const getProductDiscountPercent = (p: DiscountProduct): number => {
    if (p.discountPercentage) {
      const cleaned = String(p.discountPercentage).replace(/[^0-9.]/g, '');
      const num = parseFloat(cleaned);
      if (!isNaN(num) && num > 0) return num;
    }
    const oldP = parsePriceNumber(p.oldPrice);
    const newP = parsePriceNumber(p.newPrice);
    if (!isNaN(oldP) && !isNaN(newP) && oldP > newP && oldP > 0) {
      return Math.round(((oldP - newP) / oldP) * 100);
    }
    return 0;
  };

  const getProductDiscountSortScore = (p: DiscountProduct): { pct: number; diff: number } => {
    const oldP = parsePriceNumber(p.oldPrice);
    const newP = parsePriceNumber(p.newPrice);
    const diff = !isNaN(oldP) && !isNaN(newP) && oldP > newP ? oldP - newP : 0;
    let pct = 0;
    if (!isNaN(oldP) && !isNaN(newP) && oldP > newP && oldP > 0) {
      pct = ((oldP - newP) / oldP) * 100;
    }
    if (pct <= 0 && p.discountPercentage) {
      const parsed = parseFloat(String(p.discountPercentage).replace(/[^0-9.,]/g, '').replace(',', '.'));
      if (!isNaN(parsed) && parsed > 0) pct = parsed;
    }
    return { pct, diff };
  };

  const handleSelectMarket = (
    marketId: string | null,
    options?: { preserveSearchReturn?: boolean; focusCategory?: string | null; keepPendingScroll?: boolean }
  ) => {
    pendingRouteSlugRef.current = null;
    if (marketId !== null) {
      captureHomeScrollBeforeLeave();
    }
    if (!options?.preserveSearchReturn) {
      setSearchReturnState(null);
      preSearchMarketOriginRef.current = null;
      setPreSearchMarketOrigin(null);
      pendingMarketScrollRestoreRef.current = null;
    }
    setActiveMarketId(marketId);
    if (marketId !== null) {
      setShowUpcomingView(false);
    }
    setSelectedCategoryFilter(options?.focusCategory ?? null);
    setActiveCategoryDropdown(null);
    setIsMarketSwitcherOpen(false);
    if (!options?.keepPendingScroll) {
      upwardPrependAnchorRef.current = null;
      isUpwardLoadingRef.current = false;
      lastCategoryJumpAnchorRef.current = null;
      setDetailStartOffset(0);
      setVisibleDetailCount(24);
      if (marketId !== null) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
  };

  const handleNavigateToMarketIdUpcoming = (rawMarketId: string) => {
    const resolvedMarket =
      resolveMarketForCampaign(rawMarketId, markets) ||
      markets.find((m) => m.id === rawMarketId);
    const targetMarketId = resolvedMarket ? resolvedMarket.id : rawMarketId;
    if (resolvedMarket?.catalogs && resolvedMarket.catalogs.length > 0) {
      const primaryCatalogId = resolvedMarket.catalogs[0].id;
      setActiveCatalogByMarket(prev =>
        prev[targetMarketId] === primaryCatalogId
          ? prev
          : { ...prev, [targetMarketId]: primaryCatalogId }
      );
    }
    const mappedUpcoming =
      upcomingProductsByMarketMap.get(targetMarketId) ||
      upcomingProductsByMarketMap.get(targetMarketId.trim().toLowerCase()) ||
      [];
    if (mappedUpcoming.length > 0) {
      preserveSliceOnMarketChangeRef.current = true;
      pendingCategoryScrollRef.current = { marketId: targetMarketId, category: UPCOMING_CATEGORY_NAME };
      handleSelectMarket(targetMarketId, { keepPendingScroll: true });
    } else {
      handleSelectMarket(targetMarketId);
    }
  };
  const handleSelectMarketRef = useRef(handleSelectMarket);
  handleSelectMarketRef.current = handleSelectMarket;
  const handleNavigateToMarketIdUpcomingRef = useRef(handleNavigateToMarketIdUpcoming);
  handleNavigateToMarketIdUpcomingRef.current = handleNavigateToMarketIdUpcoming;
  const marketsRef = useRef<MarketData[]>(markets);
  marketsRef.current = markets;
  const [adminSortByDiscount, setAdminSortByDiscount] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const isAdminRef = useRef<boolean>(isAdmin);
  isAdminRef.current = isAdmin;
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const isStreamingRef = useRef<boolean>(isStreaming);
  isStreamingRef.current = isStreaming;
  const pendingStreamScanRef = useRef<{
    marketId: string;
    catalogId: string;
    catalogName: string;
    products: DiscountProduct[];
    startDate?: string;
    endDate?: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(''); 
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    let hasSavedLastSuccess = false;
    try {
      hasSavedLastSuccess = localStorage.getItem(LAST_SUCCESSFUL_SEARCH_STORAGE_KEY) !== null;
    } catch (e) {}
    try {
      const saved = localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed
            .filter((item): item is string => typeof item === 'string' && item.trim().length >= 2)
            .map(item => item.trim())
            .slice(0, 5);
          if (!hasSavedLastSuccess && !cleaned.some(item => normalizeTextForSearch(item) === 'kere')) {
            return [DEFAULT_LAST_SUCCESSFUL_SEARCH, ...cleaned].slice(0, 5);
          }
          return cleaned;
        }
      }
    } catch (e) {}
    return DEFAULT_SEARCH_HISTORY;
  });
  const [lastSuccessfulSearch, setLastSuccessfulSearch] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(LAST_SUCCESSFUL_SEARCH_STORAGE_KEY);
      if (saved !== null) {
        return saved.trim().length >= 2 ? saved.trim() : null;
      }
    } catch (e) {}
    return DEFAULT_LAST_SUCCESSFUL_SEARCH;
  });
  const activeSearchSessionTermRef = useRef<string | null>(null);
  const immediateSearchSubmitPendingRef = useRef<boolean>(false);
  const [immediateSearchSubmitTick, setImmediateSearchSubmitTick] = useState<number>(0);
  const [maxPrice, setMaxPrice] = useState<string>(''); 
  const [debouncedMaxPrice, setDebouncedMaxPrice] = useState<string>(''); 
  const [expandedSearchMarkets, setExpandedSearchMarkets] = useState<Record<string, boolean>>({});
  const [showFavorites, setShowFavorites] = useState(() => {
    const slug = normalizePathSlug(getPathnameFirstSegment());
    return slug === 'secilenler' || slug === 'favorites';
  });
  const [showUpcomingView, setShowUpcomingView] = useState(() => {
    const slug = normalizePathSlug(getPathnameFirstSegment());
    return slug === 'sabah';
  });
  const [activeUpcomingMarketId, setActiveUpcomingMarketId] = useState<string | null>(null);
  const upcomingChipsRowRef = useRef<HTMLDivElement | null>(null);
  const upcomingListScrollRef = useRef<HTMLDivElement | null>(null);
  const upcomingTopBarRef = useRef<HTMLDivElement | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [openSearchTrigger, setOpenSearchTrigger] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(recentSearches));
    } catch (e) {}
  }, [recentSearches]);

  useEffect(() => {
    try {
      if (lastSuccessfulSearch && lastSuccessfulSearch.trim().length >= 2) {
        localStorage.setItem(LAST_SUCCESSFUL_SEARCH_STORAGE_KEY, lastSuccessfulSearch.trim());
      } else {
        localStorage.setItem(LAST_SUCCESSFUL_SEARCH_STORAGE_KEY, '');
      }
    } catch (e) {}
  }, [lastSuccessfulSearch]);

  const recordRecentSearch = useCallback((rawTerm: string, isSameTypingSession = false) => {
    const clean = (rawTerm || '').trim();
    if (clean.length < 2) return;
    const normNew = normalizeTextForSearch(clean);
    if (!normNew) return;

    const sessionPrev = isSameTypingSession ? activeSearchSessionTermRef.current : null;
    const normSessionPrev = sessionPrev ? normalizeTextForSearch(sessionPrev) : null;
    activeSearchSessionTermRef.current = clean;
    setLastSuccessfulSearch(clean);

    setRecentSearches(prev => {
      const filtered = prev.filter(item => {
        const n = normalizeTextForSearch(item);
        if (n === normNew) return false;
        if (normSessionPrev && n === normSessionPrev) return false;
        return true;
      });
      const next = [clean, ...filtered].slice(0, 5);
      if (next.length === prev.length && next.every((val, idx) => val === prev[idx])) {
        return prev;
      }
      return next;
    });
  }, []);

  const removeRecentSearch = useCallback((termToRemove: string) => {
    const normRemove = normalizeTextForSearch(termToRemove);
    setRecentSearches(prev =>
      prev.filter(item => item !== termToRemove && normalizeTextForSearch(item) !== normRemove)
    );
    setLastSuccessfulSearch(prev => {
      if (!prev) return null;
      if (prev === termToRemove || normalizeTextForSearch(prev) === normRemove) {
        return null;
      }
      return prev;
    });
    if (activeSearchSessionTermRef.current && normalizeTextForSearch(activeSearchSessionTermRef.current) === normRemove) {
      activeSearchSessionTermRef.current = null;
    }
  }, []);
  const [isAddMarketModalOpen, setIsAddMarketModalOpen] = useState(false);
  const [marketToEdit, setMarketToEdit] = useState<MarketData | null>(null);
  const [productToEdit, setProductToEdit] = useState<{product: DiscountProduct, index: number, catalogId?: string} | null>(null);
  const [isDatabaseModalOpen, setIsDatabaseModalOpen] = useState(false);
  const [featuredAds, setFeaturedAds] = useState<BannerData[]>(() => {
    try {
      const savedList = localStorage.getItem('featuredAds_v2');
      if (savedList) {
        const parsed = JSON.parse(savedList);
        if (Array.isArray(parsed)) {
          return parsed.map((item: any, idx: number) => ({
            id: item?.id || `featured-ad-${idx + 1}`,
            title: item?.title || '',
            imageUrl: item?.imageUrl || '',
            htmlContent: item?.htmlContent || '',
            link: item?.link || '',
            isVisible: Boolean(item?.isVisible),
            fitMode: item?.fitMode === 'contain' ? 'contain' : 'cover',
          }));
        }
      }
      const legacy = localStorage.getItem('featuredAd_v1');
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (parsed && typeof parsed === 'object' && (parsed.htmlContent || parsed.imageUrl || parsed.title || parsed.isVisible)) {
          return [{
            id: parsed.id || 'featured-ad',
            title: parsed.title || '',
            imageUrl: parsed.imageUrl || '',
            htmlContent: parsed.htmlContent || '',
            link: parsed.link || '',
            isVisible: Boolean(parsed.isVisible),
            fitMode: parsed.fitMode === 'contain' ? 'contain' : 'cover',
          }];
        }
      }
    } catch (e) {}
    return [];
  });
  const [swipeAds, setSwipeAds] = useState<BannerData[]>(() => {
    try {
      const saved = localStorage.getItem('swipeAds_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((item: any, idx: number) => ({
            id: item?.id || `swipe-ad-${idx + 1}`,
            title: item?.title || '',
            imageUrl: item?.imageUrl || '',
            htmlContent: item?.htmlContent || '',
            link: item?.link || '',
            isVisible: Boolean(item?.isVisible),
            fitMode: item?.fitMode === 'contain' ? 'contain' : 'cover',
          }));
        }
      }
    } catch (e) {}
    return [];
  });
  const [upcomingCampaigns, setUpcomingCampaigns] = useState<UpcomingCampaign[]>(() => {
    try {
      const saved = localStorage.getItem(UPCOMING_CAMPAIGNS_STORAGE_KEY);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        return normalizeUpcomingCampaignList(parsed);
      }
    } catch (e) {}
    return [];
  });
  const featuredAdsRef = useRef<BannerData[]>(featuredAds);
  featuredAdsRef.current = featuredAds;
  const swipeAdsRef = useRef<BannerData[]>(swipeAds);
  swipeAdsRef.current = swipeAds;
  const upcomingCampaignsRef = useRef<UpcomingCampaign[]>(upcomingCampaigns);
  upcomingCampaignsRef.current = upcomingCampaigns;
  const [todayDateStr, setTodayDateStr] = useState<string>(() => getLocalDateStr(0));
  const [isFeaturedAdModalOpen, setIsFeaturedAdModalOpen] = useState(false);
  const [adManagerInitialTab, setAdManagerInitialTab] = useState<AdManagerTab>('featured');
  const [adManagerEditId, setAdManagerEditId] = useState<string | null>(null);
  const [erroredAdImgs, setErroredAdImgs] = useState<Record<string, boolean>>({});
  const sessionSwipeCountRef = useRef<number>(0);
  const getSwipeAdFirstOffset = useCallback(() => {
    const count = sessionSwipeCountRef.current;
    if (count < 5) return 5 - count;
    const rem = (count - 5) % 10;
    return rem === 0 ? 10 : 10 - rem;
  }, []);
  const handleSwipeProgress = useCallback(() => {
    sessionSwipeCountRef.current += 1;
  }, []);
  const [productViewMode, setProductViewMode] = useState<'grid' | 'two'>(() => {
    try {
      const saved = localStorage.getItem('endirim_product_view_mode');
      return saved === 'two' || saved === 'grid' ? saved : 'grid';
    } catch (e) {
      return 'grid';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('endirim_product_view_mode', productViewMode);
    } catch (e) {}
  }, [productViewMode]);

  const pendingViewModeAnchorRef = useRef<{
    attr: 'data-ordered-idx' | 'data-search-card-key';
    value: string;
    beforeTop: number;
  } | null>(null);
  const viewModeAlignCleanupRef = useRef<(() => void) | null>(null);
  const [viewProduct, setViewProduct] = useState<{
    product: DiscountProduct;
    marketName: string;
    marketId?: string;
    catalogEndDate?: string;
    productList?: { product: DiscountProduct; marketName: string; marketId?: string; catalogEndDate?: string }[];
    currentIndex?: number;
  } | null>(null);
  const [opportunityModalIndex, setOpportunityModalIndex] = useState<number | null>(null);
  const [opportunityInstagramIndex, setOpportunityInstagramIndex] = useState<number | null>(null);

  const handleSelectIndexInModal = (newIdx: number) => {
    setViewProduct(prev => {
      if (!prev || !prev.productList || newIdx < 0 || newIdx >= prev.productList.length) return prev;
      const item = prev.productList[newIdx];
      return {
        ...prev,
        product: item.product,
        marketName: item.marketName,
        marketId: item.marketId,
        catalogEndDate: item.catalogEndDate,
        currentIndex: newIdx
      };
    });
  };

  const handleNavigateToMarketFromModal = (marketId: string) => {
    const isFromSearch = searchQuery.trim().length >= 2 || debouncedSearchQuery.trim().length >= 2;
    if (isFromSearch) {
      recordRecentSearch(searchQuery || debouncedSearchQuery, true);
      const listScrollY = window.scrollY;
      setSearchReturnState({
        searchQuery: searchQuery || debouncedSearchQuery,
        maxPrice: maxPrice || debouncedMaxPrice,
        expandedSearchMarkets: { ...expandedSearchMarkets },
        activeSearchMarketId,
        searchRevealLimit: effectiveSearchRevealLimit,
        searchOriginMarketId: searchOriginMarketIdRef.current,
        hydratedDeferredIds: { ...effectiveHydratedDeferredIds },
        scrollY: listScrollY
      });
      setSearchQuery('');
      setDebouncedSearchQuery('');
      setMaxPrice('');
      setDebouncedMaxPrice('');
      setIsSearching(false);
    }
    searchOriginMarketIdRef.current = null;
    originAutoAlignRef.current = false;
    pendingHydrationAnchorRef.current = null;
    setViewProduct(null);
    setShowFavorites(false);
    setShowUpcomingView(false);
    handleSelectMarket(marketId, isFromSearch ? { preserveSearchReturn: true } : undefined);
  };
  const [previousViewState, setPreviousViewState] = useState<ViewState | null>(null);
  const [searchReturnState, setSearchReturnState] = useState<{
    searchQuery: string;
    maxPrice: string;
    expandedSearchMarkets: Record<string, boolean>;
    activeSearchMarketId?: string | null;
    searchRevealLimit?: number;
    searchOriginMarketId?: string | null;
    hydratedDeferredIds?: Record<string, true>;
    scrollY: number;
  } | null>(null);
  const skipSearchResetRef = useRef<boolean>(false);
  const skipSearchScrollResetRef = useRef<boolean>(false);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);
  const [pinnedCategoryByMarket, setPinnedCategoryByMarket] = useState<Record<string, string>>({});
  const [activeCategoryDropdown, setActiveCategoryDropdown] = useState<string | null>(null);
  const [isMarketSwitcherOpen, setIsMarketSwitcherOpen] = useState(false);
  const pendingCategoryScrollRef = useRef<{ marketId: string; category: string } | null>(null);
  const marketDetailContainerRef = useRef<HTMLDivElement | null>(null);
  const marketDetailAnimRef = useRef<Animation | null>(null);

  type PreSearchMarketOrigin = {
    marketId: string;
    scrollY: number;
    detailStartOffset: number;
    visibleDetailCount: number;
    selectedCategoryFilter: string | null;
    activeCatalogId: string | null;
  };
  const [preSearchMarketOrigin, setPreSearchMarketOrigin] = useState<PreSearchMarketOrigin | null>(null);
  const preSearchMarketOriginRef = useRef<PreSearchMarketOrigin | null>(null);
  const pendingMarketScrollRestoreRef = useRef<{ marketId: string; scrollY: number } | null>(null);

  const restorePreSearchMarketOrigin = useCallback((nextSearchQuery = '') => {
    const origin = preSearchMarketOriginRef.current;
    if (!origin) return false;
    preSearchMarketOriginRef.current = null;
    setPreSearchMarketOrigin(null);
    searchOriginMarketIdRef.current = null;
    originAutoAlignRef.current = false;
    pendingHydrationAnchorRef.current = null;
    setUpwardHydrateEnabled(false);
    setActiveSearchMarketId(null);
    setSearchReturnState(null);
    preserveSliceOnMarketChangeRef.current = true;
    upwardPrependAnchorRef.current = null;
    isUpwardLoadingRef.current = false;
    lastCategoryJumpAnchorRef.current = null;
    jumpSettledAtRef.current = Date.now() + 750;
    upwardCooldownUntilRef.current = Date.now() + 750;
    pendingMarketScrollRestoreRef.current = {
      marketId: origin.marketId,
      scrollY: origin.scrollY,
    };
    setDetailStartOffset(origin.detailStartOffset);
    setVisibleDetailCount(origin.visibleDetailCount);
    setSelectedCategoryFilter(origin.selectedCategoryFilter);
    setActiveCategoryDropdown(null);
    setIsMarketSwitcherOpen(false);
    setShowFavorites(false);
    setShowUpcomingView(false);
    if (origin.activeCatalogId) {
      setActiveCatalogByMarket(prev =>
        prev[origin.marketId] === origin.activeCatalogId
          ? prev
          : { ...prev, [origin.marketId]: origin.activeCatalogId! }
      );
    }
    setSearchQuery(nextSearchQuery);
    setDebouncedSearchQuery('');
    setMaxPrice('');
    setDebouncedMaxPrice('');
    setIsSearching(false);
    return true;
  }, []);

  const handleSearchQueryChange = (q: string) => {
    const wasSearchable = searchQuery.trim().length >= 2;
    const isNowSearchable = q.trim().length >= 2;
    const originMarketId = activeMarketId;
    if (isNowSearchable && !wasSearchable) {
      captureHomeScrollBeforeLeave();
      if (originMarketId) {
        const originSnapshot: PreSearchMarketOrigin = {
          marketId: originMarketId,
          scrollY: window.scrollY,
          detailStartOffset,
          visibleDetailCount,
          selectedCategoryFilter,
          activeCatalogId: activeCatalogByMarket[originMarketId] ?? null,
        };
        preSearchMarketOriginRef.current = originSnapshot;
        setPreSearchMarketOrigin(originSnapshot);
      } else {
        preSearchMarketOriginRef.current = null;
        setPreSearchMarketOrigin(null);
      }
      searchOriginMarketIdRef.current = originMarketId || null;
      originAutoAlignRef.current = Boolean(originMarketId);
      pendingHydrationAnchorRef.current = null;
      setUpwardHydrateEnabled(false);
      setActiveSearchMarketId(originMarketId || null);
    } else if (!isNowSearchable) {
      if (preSearchMarketOriginRef.current) {
        restorePreSearchMarketOrigin(q);
        return;
      }
      searchOriginMarketIdRef.current = null;
      originAutoAlignRef.current = false;
      pendingHydrationAnchorRef.current = null;
      setUpwardHydrateEnabled(false);
      setActiveSearchMarketId(null);
    }
    if (isNowSearchable) {
      setShowUpcomingView(false);
    }
    setSearchQuery(q);
    if (isNowSearchable) {
      setSearchReturnState(null);
      setActiveMarketId(null);
      setSelectedCategoryFilter(null);
      setActiveCategoryDropdown(null);
      setIsMarketSwitcherOpen(false);
      if (showFavorites) setShowFavorites(false);
      setIsSearching(true);
      if (!wasSearchable) {
        programmaticSearchScrollUntilRef.current = Date.now() + 380;
        lastSearchScrollSampleRef.current = { y: 0, t: performance.now() };
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } else {
      setDebouncedSearchQuery('');
      setIsSearching(false);
    }
  };

  const handleQuickSearch = (q: string) => {
    const wasSearchable = searchQuery.trim().length >= 2;
    const isNowSearchable = q.trim().length >= 2;
    const originMarketId = activeMarketId;
    if (isNowSearchable && !wasSearchable) {
      captureHomeScrollBeforeLeave();
      if (originMarketId) {
        const originSnapshot: PreSearchMarketOrigin = {
          marketId: originMarketId,
          scrollY: window.scrollY,
          detailStartOffset,
          visibleDetailCount,
          selectedCategoryFilter,
          activeCatalogId: activeCatalogByMarket[originMarketId] ?? null,
        };
        preSearchMarketOriginRef.current = originSnapshot;
        setPreSearchMarketOrigin(originSnapshot);
      } else {
        preSearchMarketOriginRef.current = null;
        setPreSearchMarketOrigin(null);
      }
      searchOriginMarketIdRef.current = originMarketId || null;
      originAutoAlignRef.current = Boolean(originMarketId);
      pendingHydrationAnchorRef.current = null;
      setUpwardHydrateEnabled(false);
      setActiveSearchMarketId(originMarketId || null);
    } else if (!isNowSearchable) {
      if (preSearchMarketOriginRef.current) {
        restorePreSearchMarketOrigin(q);
        return;
      }
      searchOriginMarketIdRef.current = null;
      originAutoAlignRef.current = false;
      pendingHydrationAnchorRef.current = null;
      setUpwardHydrateEnabled(false);
      setActiveSearchMarketId(null);
    }
    setSearchQuery(q);
    setDebouncedSearchQuery(isNowSearchable ? q : '');
    setIsSearching(false);
    if (isNowSearchable) {
      immediateSearchSubmitPendingRef.current = true;
      setImmediateSearchSubmitTick(prev => prev + 1);
      setSearchReturnState(null);
      setActiveMarketId(null);
      setSelectedCategoryFilter(null);
      setActiveCategoryDropdown(null);
      setIsMarketSwitcherOpen(false);
      if (showFavorites) setShowFavorites(false);
      if (!wasSearchable) {
        programmaticSearchScrollUntilRef.current = Date.now() + 380;
        lastSearchScrollSampleRef.current = { y: 0, t: performance.now() };
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
  };

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim().length >= 2 ? searchQuery : '');
      setDebouncedMaxPrice(maxPrice || '');
      setIsSearching(false);
    }, 600);
    return () => { clearTimeout(handler); };
  }, [searchQuery, maxPrice]);

  const handleImmediateSearchSubmit = useCallback(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length >= 2) {
      immediateSearchSubmitPendingRef.current = true;
      setImmediateSearchSubmitTick(prev => prev + 1);
      setDebouncedSearchQuery(searchQuery);
      setDebouncedMaxPrice(maxPrice || '');
      setIsSearching(false);
    } else {
      immediateSearchSubmitPendingRef.current = false;
      setDebouncedSearchQuery('');
      setDebouncedMaxPrice(maxPrice || '');
      setIsSearching(false);
    }
  }, [searchQuery, maxPrice]);

  useEffect(() => { 
    if (showFavorites) {
      window.scrollTo({ top: 0, behavior: 'auto' }); 
    }
  }, [showFavorites]);

  // Reset lazy load count & expanded search markets on market, catalog, or search query change
  useEffect(() => {
    if (preserveSliceOnMarketChangeRef.current) {
      preserveSliceOnMarketChangeRef.current = false;
      return;
    }
    upwardPrependAnchorRef.current = null;
    isUpwardLoadingRef.current = false;
    setDetailStartOffset(0);
    setVisibleDetailCount(12);
    if (skipSearchResetRef.current) {
      skipSearchResetRef.current = false;
      return;
    }
    setExpandedSearchMarkets({});
  }, [activeMarketId, activeCatalogByMarket, debouncedSearchQuery, debouncedMaxPrice]);

  // Only expand initial 12 cards on scroll via loadMoreSentinelRef IntersectionObserver (no eager offscreen bump)

  // Jump straight back to the very first product when user flicks fast upward or taps scroll-to-top
  const jumpToFirstProductInMarket = useCallback(() => {
    upwardPrependAnchorRef.current = null;
    isUpwardLoadingRef.current = false;
    upwardCooldownUntilRef.current = Date.now() + 450;
    setDetailStartOffset(0);
    setVisibleDetailCount(24);
    setScrolledCategoryInfo(null);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'auto' });
      scrollVelocityRef.current = { y: 0, t: performance.now(), vy: 0 };
    });
  }, []);

  // Anchor-based upward batch loader (scroll-locked compensation before paint, zero jump)
  const handleLoadMoreUpward = useCallback((isManualClick = false) => {
    if (detailStartOffset <= 0 || isUpwardLoadingRef.current || upwardPrependAnchorRef.current) return;
    if (!isManualClick) {
      const now = Date.now();
      if (now < jumpSettledAtRef.current || now < upwardCooldownUntilRef.current) return;
    }

    const step = Math.min(detailStartOffset, 48);
    const headerBottom = stickyHeaderRef.current?.getBoundingClientRect().bottom ?? stickyHeaderHeight;
    let anchored = false;

    if (clickedCategoryRef.current && activeMarketId) {
      const targetId = `category-section-${activeMarketId}-${encodeURIComponent(clickedCategoryRef.current)}`;
      const catEl = document.getElementById(targetId);
      if (catEl && catEl.getBoundingClientRect().bottom > headerBottom) {
        upwardPrependAnchorRef.current = {
          kind: 'category',
          targetId,
          beforeTop: catEl.getBoundingClientRect().top,
        };
        anchored = true;
      }
    }

    if (!anchored) {
      const orderedEls = Array.from(document.querySelectorAll<HTMLElement>('[data-ordered-idx]'));
      const cardEl =
        orderedEls.find(el => el.getBoundingClientRect().bottom > headerBottom + 4) ||
        document.querySelector<HTMLElement>(`[data-ordered-idx="${detailStartOffset}"]`) ||
        orderedEls[0] ||
        null;
      if (cardEl) {
        const rawIdx = cardEl.getAttribute('data-ordered-idx');
        const anchorIdx = rawIdx !== null ? Number(rawIdx) : detailStartOffset;
        upwardPrependAnchorRef.current = {
          kind: 'idx',
          anchorIdx: Number.isFinite(anchorIdx) ? anchorIdx : detailStartOffset,
          beforeTop: cardEl.getBoundingClientRect().top,
        };
      }
    }

    isUpwardLoadingRef.current = true;
    setDetailStartOffset(prev => Math.max(0, prev - step));
    setVisibleDetailCount(prev => prev + step);
  }, [detailStartOffset, activeMarketId, stickyHeaderHeight]);

  // Disable native scroll-anchoring while detailStartOffset > 0 so Chrome/Safari never double-shifts scrollY during prepends
  useLayoutEffect(() => {
    if (!activeMarketId || showFavorites || detailStartOffset <= 0) return;
    const prevAnchor = document.documentElement.style.overflowAnchor;
    document.documentElement.style.overflowAnchor = 'none';
    return () => {
      document.documentElement.style.overflowAnchor = prevAnchor;
    };
  }, [activeMarketId, showFavorites, detailStartOffset > 0]);

  // Compensate scroll position synchronously after prepending previous products above the viewport
  useLayoutEffect(() => {
    const anchor = upwardPrependAnchorRef.current;
    if (!anchor) {
      isUpwardLoadingRef.current = false;
      return;
    }
    upwardPrependAnchorRef.current = null;

    if (clickedCategoryRef.current && activeMarketId) {
      const targetId = `category-section-${activeMarketId}-${encodeURIComponent(clickedCategoryRef.current)}`;
      const catEl = document.getElementById(targetId);
      if (catEl) {
        const measuredHeader = stickyHeaderRef.current?.getBoundingClientRect().height || stickyHeaderHeight;
        const headerOffset = measuredHeader < 130 ? Math.max(measuredHeader, 140) : measuredHeader;
        const desiredY = catEl.getBoundingClientRect().top + window.scrollY - headerOffset - 8;
        window.scrollTo({ top: Math.max(0, desiredY), behavior: 'auto' });
      }
    } else if (anchor.kind === 'category') {
      const catEl = document.getElementById(anchor.targetId);
      if (catEl) {
        const delta = catEl.getBoundingClientRect().top - anchor.beforeTop;
        if (Math.abs(delta) > 1) {
          window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'auto' });
        }
      }
    } else {
      const anchorEl = document.querySelector<HTMLElement>(`[data-ordered-idx="${anchor.anchorIdx}"]`);
      if (anchorEl) {
        const afterTop = anchorEl.getBoundingClientRect().top;
        const delta = afterTop - anchor.beforeTop;
        if (Math.abs(delta) > 1) {
          window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'auto' });
        }
      }
    }

    scrollVelocityRef.current = { y: window.scrollY, t: performance.now(), vy: 0 };
    upwardCooldownUntilRef.current = Date.now() + 80;
    const releaseRaf = window.requestAnimationFrame(() => {
      isUpwardLoadingRef.current = false;
    });
    return () => window.cancelAnimationFrame(releaseRaf);
  }, [detailStartOffset, activeMarketId, stickyHeaderHeight]);

  // Gently backfill preceding products AFTER jump animation & sticky header settle so upward scrolling stays completely normal
  useEffect(() => {
    if (!activeMarketId || showFavorites || detailStartOffset <= 0) return;
    let cancelled = false;
    let timerId: number | null = null;
    const waitMs = Math.max(45, jumpSettledAtRef.current - Date.now() + 20);
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        handleLoadMoreUpward(true);
      }, waitMs);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [activeMarketId, showFavorites, detailStartOffset, handleLoadMoreUpward]);

  // Ensure smooth upward prepending if user scrolls near top while background backfill is still finishing
  useEffect(() => {
    if (!activeMarketId || showFavorites || detailStartOffset <= 0) {
      scrollVelocityRef.current = { y: window.scrollY, t: performance.now(), vy: 0 };
      return;
    }

    scrollVelocityRef.current = { y: window.scrollY, t: performance.now(), vy: 0 };

    const handleSlicedScroll = () => {
      const curY = window.scrollY;
      scrollVelocityRef.current.y = curY;

      if (
        Date.now() < jumpSettledAtRef.current ||
        isUpwardLoadingRef.current ||
        upwardPrependAnchorRef.current
      ) {
        return;
      }

      if (curY <= 360) {
        handleLoadMoreUpward(true);
      }
    };

    window.addEventListener('scroll', handleSlicedScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleSlicedScroll);
  }, [activeMarketId, showFavorites, detailStartOffset, handleLoadMoreUpward]);

  // IntersectionObserver for smooth downward lazy loading in normal product list (starts immediately at 12 items)
  useEffect(() => {
    if (!activeMarketId) return;
    const el = loadMoreSentinelRef.current;
    if (!el) return;

    let loadTimer: number | null = null;
    const scheduleMore = () => {
      if (Date.now() < jumpSettledAtRef.current || isUpwardLoadingRef.current) return;
      if (loadTimer !== null) return;
      loadTimer = window.setTimeout(() => {
        loadTimer = null;
        if (Date.now() < jumpSettledAtRef.current || isUpwardLoadingRef.current) return;
        setVisibleDetailCount((prev) => prev + 12);
      }, 24);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          scheduleMore();
        }
      },
      { rootMargin: '420px 0px' }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (loadTimer !== null) window.clearTimeout(loadTimer);
    };
  }, [activeMarketId, visibleDetailCount, activeCatalogByMarket, isLoading]);

  useEffect(() => {
    if (supabaseConfig) {
      const success = supabaseService.initializeSupabase(supabaseConfig);
      setIsCloudConnected(success);
    }
  }, [supabaseConfig]);

  useEffect(() => {
    if (initialCachedMarkets !== null || !isCloudConnected || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setCloudWaitTimedOut(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setCloudWaitTimedOut(true);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isCloudConnected, initialCachedMarkets]);

  useEffect(() => {
    if (isCloudConnected) {
      const unsubMarkets = supabaseService.subscribeToMarkets((data) => {
        setHasCloudMarketsArrived(true);
        if (Array.isArray(data) && data.length > 0) {
          const prevMarkets = marketsRef.current;
          const migrated = migrateMarketData(data);

          const getMarketProductsList = (m: MarketData) =>
            m.catalogs && m.catalogs.length > 0
              ? m.catalogs.flatMap(c => c.products || [])
              : (m.products || []);

          if (!hasInitialCloudMarketSnapshotRef.current) {
            const initialBaseline = new Map<string, number>();
            migrated.forEach((m) => {
              initialBaseline.set(m.id, getMarketProductsList(m).length);
            });
            notifiedMarketProductBaselineRef.current = initialBaseline;
          } else {
            const prevMarketMap = new Map<string, MarketData>(
              prevMarkets.map(m => [m.id, m])
            );
            const baselineMap = notifiedMarketProductBaselineRef.current;

            for (const m of migrated) {
              const nextCount = getMarketProductsList(m).length;
              if (!baselineMap.has(m.id)) {
                const fallbackPrev = prevMarketMap.has(m.id) ? getMarketProductsList(prevMarketMap.get(m.id)!).length : 0;
                baselineMap.set(m.id, fallbackPrev);
              }
              const baseline = baselineMap.get(m.id) ?? 0;

              if (!isMarketSelectedForNotifications(m.id, notifPrefsRef.current) || nextCount < baseline) {
                baselineMap.set(m.id, nextCount);
              }
            }

            if (pendingMarketBatchNotifyTimerRef.current !== null) {
              window.clearTimeout(pendingMarketBatchNotifyTimerRef.current);
            }
            pendingMarketBatchNotifyTimerRef.current = window.setTimeout(() => {
              pendingMarketBatchNotifyTimerRef.current = null;
              const currentPrefs = notifPrefsRef.current;
              const currentBaselineMap = notifiedMarketProductBaselineRef.current;
              const updates: Array<{ market: MarketData; added: number; nextCount: number }> = [];

              for (const m of marketsRef.current) {
                const nextCount = getMarketProductsList(m).length;
                if (!isMarketSelectedForNotifications(m.id, currentPrefs)) {
                  currentBaselineMap.set(m.id, nextCount);
                  continue;
                }
                const baseline = currentBaselineMap.get(m.id) ?? nextCount;
                if (nextCount < baseline) {
                  currentBaselineMap.set(m.id, nextCount);
                  continue;
                }
                const added = nextCount - baseline;
                if (added > 0) {
                  updates.push({ market: m, added, nextCount });
                }
              }

              const totalAdded = updates.reduce((sum, u) => sum + u.added, 0);
              if (totalAdded >= 100) {
                updates.forEach((u) => {
                  currentBaselineMap.set(u.market.id, u.nextCount);
                });

                if (
                  notifPermissionRef.current === 'granted' &&
                  currentPrefs.enabled &&
                  currentPrefs.newDiscounts &&
                  !isStreamingRef.current &&
                  !isAzerbaijanQuietHours()
                ) {
                  if (updates.length === 1) {
                    const only = updates[0];
                    void sendBrowserNotification({
                      title: `${only.market.name} – ${totalAdded} yeni endirim!`,
                      body: `${only.market.name}: ${totalAdded} yeni endirimli məhsul əlavə edildi.`,
                      tag: 'market-batch-update',
                      url: `/${getMarketSlug(only.market)}`,
                    });
                  } else {
                    const summaryText = formatCombinedMarketSummary(
                      updates.map((u) => ({ name: u.market.name, count: u.added })),
                      4
                    );
                    void sendBrowserNotification({
                      title: `endirim.net – ${totalAdded} yeni endirim!`,
                      body: `${summaryText} yeni endirimli məhsul əlavə edildi.`,
                      tag: 'market-batch-update',
                      url: '/',
                    });
                  }
                }
              }
            }, 3000);
          }

          hasInitialCloudMarketSnapshotRef.current = true;
          marketsRef.current = migrated;
          setMarkets(migrated);
          try { localStorage.setItem('marketData_v2', JSON.stringify(migrated)); } catch (e) {}
        } else {
          hasInitialCloudMarketSnapshotRef.current = true;
        }
      });
      const unsubBanners = supabaseService.subscribeToBanners((b1, _b2, nextFeaturedList, nextSwipeList, nextUpcomingList, hasUpcomingField) => {
        setHasCloudBannersArrived(true);
        const normalizedFeatured: BannerData[] = Array.isArray(nextFeaturedList)
          ? nextFeaturedList
          : (b1 && typeof b1 === 'object' && ((b1.htmlContent || '').trim() || (b1.imageUrl || '').trim() || (b1.title || '').trim() || b1.isVisible)
              ? [{
                  id: b1.id || 'featured-ad',
                  title: b1.title || '',
                  imageUrl: b1.imageUrl || '',
                  htmlContent: b1.htmlContent || '',
                  link: b1.link || '',
                  isVisible: Boolean(b1.isVisible),
                  fitMode: b1.fitMode === 'contain' ? 'contain' : 'cover',
                }]
              : []);
        const normalizedSwipe: BannerData[] = Array.isArray(nextSwipeList) ? nextSwipeList : [];
        setFeaturedAds(normalizedFeatured);
        setSwipeAds(normalizedSwipe);
        setErroredAdImgs({});
        try {
          localStorage.setItem('featuredAds_v2', JSON.stringify(normalizedFeatured));
          localStorage.setItem('swipeAds_v1', JSON.stringify(normalizedSwipe));
        } catch (e) {}

        if (hasUpcomingField && Array.isArray(nextUpcomingList)) {
          const normalizedUpcoming = normalizeUpcomingCampaignList(nextUpcomingList);
          const countUpcomingByMarket = (list: UpcomingCampaign[]) => {
            const counts = new Map<string, number>();
            list.forEach((camp) => {
              if (camp.isVisible === false) return;
              const resolvedMarket = camp.marketId
                ? resolveMarketForCampaign(camp.marketId, marketsRef.current)
                : null;
              const key = resolvedMarket?.id || camp.marketId?.trim() || 'global';
              const prodCount = Array.isArray(camp.products) ? camp.products.length : 0;
              counts.set(key, (counts.get(key) || 0) + prodCount);
            });
            return counts;
          };

          const isUpcomingKeySelected = (key: string, prefs: NotificationPreferences): boolean => {
            if (key === 'global') {
              return prefs.selectedMarketIds === null || prefs.selectedMarketIds.length > 0;
            }
            const resolved =
              resolveMarketForCampaign(key, marketsRef.current) ||
              marketsRef.current.find((m) => m.id === key) ||
              null;
            return isMarketSelectedForNotifications(resolved?.id || key, prefs);
          };

          const nextCounts = countUpcomingByMarket(normalizedUpcoming);
          if (!hasInitialCloudBannersSnapshotRef.current) {
            notifiedUpcomingCountBaselineRef.current = nextCounts;
          } else {
            const baselineMap = notifiedUpcomingCountBaselineRef.current;
            baselineMap.forEach((prevBase, key) => {
              const nextCount = nextCounts.get(key) ?? 0;
              if (nextCount < prevBase || !isUpcomingKeySelected(key, notifPrefsRef.current)) {
                baselineMap.set(key, nextCount);
              }
            });
            nextCounts.forEach((nextCount, key) => {
              const baseline = baselineMap.get(key) ?? 0;
              if (!isUpcomingKeySelected(key, notifPrefsRef.current) || nextCount < baseline) {
                baselineMap.set(key, nextCount);
              }
            });

            if (pendingUpcomingBatchNotifyTimerRef.current !== null) {
              window.clearTimeout(pendingUpcomingBatchNotifyTimerRef.current);
            }
            pendingUpcomingBatchNotifyTimerRef.current = window.setTimeout(() => {
              pendingUpcomingBatchNotifyTimerRef.current = null;
              const currentPrefs = notifPrefsRef.current;
              const currentBaselineMap = notifiedUpcomingCountBaselineRef.current;
              const latestCounts = countUpcomingByMarket(upcomingCampaignsRef.current);
              const upcomingUpdates: Array<{
                key: string;
                market: MarketData | null;
                added: number;
                nextCount: number;
              }> = [];

              latestCounts.forEach((nextCount, key) => {
                if (!isUpcomingKeySelected(key, currentPrefs)) {
                  currentBaselineMap.set(key, nextCount);
                  return;
                }
                const baseline = currentBaselineMap.get(key) ?? 0;
                if (nextCount < baseline) {
                  currentBaselineMap.set(key, nextCount);
                  return;
                }
                const added = nextCount - baseline;
                if (added > 0) {
                  const targetMarket =
                    key !== 'global'
                      ? resolveMarketForCampaign(key, marketsRef.current) ||
                        marketsRef.current.find((m) => m.id === key) ||
                        null
                      : null;
                  upcomingUpdates.push({ key, market: targetMarket, added, nextCount });
                }
              });

              const totalUpcomingAdded = upcomingUpdates.reduce((sum, u) => sum + u.added, 0);
              if (totalUpcomingAdded >= 10) {
                upcomingUpdates.forEach((u) => {
                  currentBaselineMap.set(u.key, u.nextCount);
                });

                if (
                  notifPermissionRef.current === 'granted' &&
                  currentPrefs.enabled &&
                  currentPrefs.favoriteAlerts &&
                  !isAzerbaijanQuietHours()
                ) {
                  const namedUpdates = upcomingUpdates.filter(
                    (u): u is { key: string; market: MarketData; added: number; nextCount: number } =>
                      u.market !== null
                  );
                  if (upcomingUpdates.length === 1 && namedUpdates.length === 1) {
                    const onlyMarket = namedUpdates[0].market;
                    void sendBrowserNotification({
                      title: `Sabah ${onlyMarket.name}-da yeni endirimlər!`,
                      body: `Sabah ${onlyMarket.name}-da ${totalUpcomingAdded} yeni endirim əlavə olunacaq.`,
                      tag: 'upcoming-batch-update',
                      url: `/${getMarketSlug(onlyMarket)}?bolme=sabah`,
                    });
                  } else if (namedUpdates.length >= 1) {
                    const summaryText = formatCombinedMarketSummary(
                      namedUpdates.map((u) => ({ name: u.market.name, count: u.added })),
                      4
                    );
                    void sendBrowserNotification({
                      title: `Sabah ${totalUpcomingAdded} yeni endirim!`,
                      body: `Sabah ${summaryText} yeni endirim əlavə olunacaq.`,
                      tag: 'upcoming-batch-update',
                      url: '/',
                    });
                  } else {
                    void sendBrowserNotification({
                      title: 'Sabahkı endirim kataloqu əlavə olundu!',
                      body: `Sabah ${totalUpcomingAdded} yeni endirim əlavə olunacaq.`,
                      tag: 'upcoming-batch-update',
                      url: '/',
                    });
                  }
                }
              }
            }, 2500);
          }

          hasInitialCloudBannersSnapshotRef.current = true;
          upcomingCampaignsRef.current = normalizedUpcoming;
          setUpcomingCampaigns(normalizedUpcoming);
          try {
            localStorage.setItem(UPCOMING_CAMPAIGNS_STORAGE_KEY, JSON.stringify(normalizedUpcoming));
          } catch (e) {}
        } else {
          hasInitialCloudBannersSnapshotRef.current = true;
        }
      });
      return () => {
        if (pendingMarketBatchNotifyTimerRef.current !== null) {
          window.clearTimeout(pendingMarketBatchNotifyTimerRef.current);
          pendingMarketBatchNotifyTimerRef.current = null;
        }
        if (pendingUpcomingBatchNotifyTimerRef.current !== null) {
          window.clearTimeout(pendingUpcomingBatchNotifyTimerRef.current);
          pendingUpcomingBatchNotifyTimerRef.current = null;
        }
        unsubMarkets();
        unsubBanners();
      };
    } else {
      try {
        const savedMarkets = localStorage.getItem('marketData_v2');
        if (savedMarkets) {
          const parsed = JSON.parse(savedMarkets);
          const migrated = migrateMarketData(parsed);
          marketsRef.current = migrated;
          setMarkets(migrated);
        }
      } catch (e) {
        console.error(e);
      } finally { 
        setHasCloudMarketsArrived(true);
        setHasCloudBannersArrived(true);
      }
    }
  }, [isCloudConnected]);

  const handleSaveAllAds = (
    nextFeatured: BannerData[],
    nextSwipe: BannerData[],
    nextUpcoming?: UpcomingCampaign[]
  ) => {
    if (!isAdminRef.current) return;

    const sanitizeList = (list: BannerData[], prefix: string): BannerData[] =>
      list
        .map((item, idx) => {
          const cleanHtml = (item.htmlContent || '').trim();
          const cleanImg = (item.imageUrl || '').trim();
          const cleanTitle = (item.title || '').trim();
          return {
            id: item.id || `${prefix}-${idx + 1}`,
            title: cleanTitle,
            imageUrl: cleanImg,
            htmlContent: cleanHtml,
            link: normalizeAdLinkUrl(item.link),
            isVisible: Boolean(item.isVisible && (cleanHtml || cleanImg || cleanTitle)),
            fitMode: (item.fitMode === 'contain' ? 'contain' : 'cover') as 'contain' | 'cover',
          };
        })
        .filter((item) => Boolean(item.htmlContent || item.imageUrl || item.title));

    const cleanFeatured = sanitizeList(nextFeatured, 'featured-ad');
    const cleanSwipe = sanitizeList(nextSwipe, 'swipe-ad');
    const cleanUpcoming = Array.isArray(nextUpcoming)
      ? normalizeUpcomingCampaignList(nextUpcoming)
      : upcomingCampaignsRef.current;

    setFeaturedAds(cleanFeatured);
    setSwipeAds(cleanSwipe);
    upcomingCampaignsRef.current = cleanUpcoming;
    setUpcomingCampaigns(cleanUpcoming);
    setErroredAdImgs({});
    try {
      localStorage.setItem('featuredAds_v2', JSON.stringify(cleanFeatured));
      localStorage.setItem('swipeAds_v1', JSON.stringify(cleanSwipe));
      localStorage.setItem(UPCOMING_CAMPAIGNS_STORAGE_KEY, JSON.stringify(cleanUpcoming));
    } catch (e) {}
    if (isCloudConnected) {
      supabaseService.saveAllAds(cleanFeatured, cleanSwipe, cleanUpcoming);
    }
  };

  // Purely local UI preview update (never writes to Supabase)
  const applyLocalMarketsPreview = (fn: (prev: MarketData[]) => MarketData[]) => {
    const rawNext = fn(marketsRef.current);
    const normalizedNext = migrateMarketData(rawNext);
    marketsRef.current = normalizedNext;
    setMarkets(normalizedNext);
  };

  const buildActiveMarketProductKeys = useCallback((market: MarketData): Set<string> => {
    const keys = new Set<string>();
    const register = (p: DiscountProduct, catEndDate?: string) => {
      if (!p || (p as any)._isUpcoming || (p as any)._dueUpcomingCampaignId) return;
      const cd = calculateDaysLeft(extractProductEndDate(p, catEndDate));
      if (cd && cd.daysLeft < 0) return;
      const normName = normalizeProductNameForMatch(p.productName);
      if (normName) keys.add(normName);
    };
    (market.catalogs || []).forEach((cat) =>
      (cat.products || []).forEach((p) => register(p, cat.endDate))
    );
    (market.products || []).forEach((p) => register(p));
    return keys;
  }, []);

  const pruneUpcomingAgainstMarkets = useCallback(
    (campaigns: UpcomingCampaign[], targetMarkets: MarketData[]) => {
      if (!Array.isArray(campaigns) || campaigns.length === 0) {
        return { next: campaigns, changed: false };
      }
      const activeKeysByMarketId = new Map<string, Set<string>>();
      targetMarkets.forEach((m) => {
        activeKeysByMarketId.set(m.id, buildActiveMarketProductKeys(m));
      });

      let changed = false;
      const next: UpcomingCampaign[] = [];

      campaigns.forEach((camp) => {
        const resolved = resolveMarketForCampaign(camp.marketId, targetMarkets);
        const activeKeys = resolved ? activeKeysByMarketId.get(resolved.id) : undefined;
        const prods = camp.products || [];
        if (!activeKeys || activeKeys.size === 0 || prods.length === 0) {
          next.push(camp);
          return;
        }
        const filteredProds = prods.filter((prod) => {
          const normName = normalizeProductNameForMatch(prod.productName);
          return !normName || !activeKeys.has(normName);
        });
        if (filteredProds.length === prods.length) {
          next.push(camp);
          return;
        }
        changed = true;
        const hasBannerContent = Boolean(
          (camp.htmlContent || '').trim() ||
            (camp.imageUrl || '').trim() ||
            (camp.title || '').trim()
        );
        if (filteredProds.length > 0 || hasBannerContent) {
          next.push({ ...camp, products: filteredProds });
        }
      });

      return { next, changed };
    },
    [buildActiveMarketProductKeys]
  );

  // Explicit admin-only commit: always fetches freshest markets from Supabase immediately before writing
  const commitAdminMarketsMutation = async (
    mutator: (freshMarkets: MarketData[]) => MarketData[]
  ): Promise<boolean> => {
    if (!isAdminRef.current) return false;

    const syncPrunedUpcoming = (savedMarkets: MarketData[]) => {
      const { next: prunedUpcoming, changed } = pruneUpcomingAgainstMarkets(
        upcomingCampaignsRef.current,
        savedMarkets
      );
      if (!changed) return;
      upcomingCampaignsRef.current = prunedUpcoming;
      setUpcomingCampaigns(prunedUpcoming);
      try {
        localStorage.setItem(UPCOMING_CAMPAIGNS_STORAGE_KEY, JSON.stringify(prunedUpcoming));
      } catch (e) {}
      if (isCloudConnected) {
        supabaseService.saveAllAds(featuredAdsRef.current, swipeAdsRef.current, prunedUpcoming);
      }
    };

    if (!isCloudConnected) {
      const rawNext = mutator(marketsRef.current);
      const normalizedNext = migrateMarketData(rawNext);
      marketsRef.current = normalizedNext;
      setMarkets(normalizedNext);
      try {
        localStorage.setItem('marketData_v2', JSON.stringify(normalizedNext));
      } catch (e) {}
      syncPrunedUpcoming(normalizedNext);
      return true;
    }

    const latestCloudMarkets = await supabaseService.fetchLatestMarkets();
    if (!latestCloudMarkets) {
      console.error('Admin save aborted: could not fetch latest markets from Supabase.');
      return false;
    }

    const freshBase = migrateMarketData(latestCloudMarkets);
    const mutated = mutator(freshBase);
    const normalizedNext = migrateMarketData(mutated);

    const saved = await supabaseService.saveMarkets(normalizedNext);
    if (!saved) {
      console.error('Admin save aborted: failed to save markets to Supabase.');
      return false;
    }

    marketsRef.current = normalizedNext;
    setMarkets(normalizedNext);
    try {
      localStorage.setItem('marketData_v2', JSON.stringify(normalizedNext));
    } catch (e) {}
    syncPrunedUpcoming(normalizedNext);
    return true;
  };

  // Read-only local date ticker so midnight rollover updates UI visibility without writing to Supabase
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = getLocalDateStr(0);
      setTodayDateStr((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeUpcomingCampaigns = useMemo(
    () => upcomingCampaigns.filter((c) => isUpcomingCampaignBannerActive(c, todayDateStr)),
    [upcomingCampaigns, todayDateStr]
  );

  // Merge due upcoming campaigns strictly in read-only UI memory (never writes back to Supabase)
  const displayMarkets = useMemo(() => {
    const dueCampaigns = upcomingCampaigns.filter((c) => shouldAutoPromoteCampaign(c, todayDateStr));
    if (dueCampaigns.length === 0) return markets;

    return markets.map((market) => {
      const matchingCampaigns = dueCampaigns.filter((c) => {
        const resolved = resolveMarketForCampaign(c.marketId, markets);
        return resolved
          ? resolved.id === market.id
          : c.marketId.trim().toLowerCase() === market.id.trim().toLowerCase();
      });
      if (matchingCampaigns.length === 0) return market;

      const incomingProducts: DiscountProduct[] = [];
      matchingCampaigns.forEach((camp) => {
        (camp.products || []).forEach((prod) => {
          const resolvedExp = prod.expiryDate || prod.bitis || camp.endDate;
          incomingProducts.push({
            ...prod,
            expiryDate: resolvedExp || undefined,
            bitis: resolvedExp || undefined,
            _dueUpcomingCampaignId: camp.id,
          } as DiscountProduct);
        });
      });
      if (incomingProducts.length === 0) return market;

      const existingKeys = new Set<string>();
      const registerProductKey = (p: DiscountProduct) => {
        existingKeys.add(
          `${normalizeTextForSearch(p.productName || '')}::${String(p.newPrice || '').trim()}`
        );
      };
      (market.catalogs || []).forEach((cat) => (cat.products || []).forEach(registerProductKey));
      (market.products || []).forEach(registerProductKey);

      const freshProducts = incomingProducts.filter((p) => {
        const key = `${normalizeTextForSearch(p.productName || '')}::${String(p.newPrice || '').trim()}`;
        if (existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });
      if (freshProducts.length === 0) return market;

      const nextCatalogs = market.catalogs ? [...market.catalogs] : [];
      if (nextCatalogs.length > 0) {
        const mergedFirstProducts = [...freshProducts, ...(nextCatalogs[0].products || [])];
        nextCatalogs[0] = {
          ...nextCatalogs[0],
          products: mergedFirstProducts,
        };
        return {
          ...market,
          catalogs: nextCatalogs,
          products: mergedFirstProducts,
        };
      }

      return {
        ...market,
        products: [...freshProducts, ...(market.products || [])],
      };
    });
  }, [markets, upcomingCampaigns, todayDateStr]);

  // Admin-only: permanently promote due upcoming campaigns into markets and delete promoted/expired entries from upcomingCampaigns
  const upcomingAutoSyncInFlightRef = useRef(false);
  const upcomingAutoSyncAttemptedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!isAdmin || !isCloudConnected || !hasCloudMarketsArrived || !hasCloudBannersArrived) {
      return;
    }
    if (upcomingAutoSyncInFlightRef.current) return;

    const currentUpcoming = upcomingCampaignsRef.current;
    if (!Array.isArray(currentUpcoming) || currentUpcoming.length === 0) return;

    const expiredToDelete = currentUpcoming.filter(
      (c) =>
        isUpcomingCampaignExpired(c, todayDateStr) &&
        !upcomingAutoSyncAttemptedRef.current.has(`exp:${c.id}:${todayDateStr}`)
    );
    const dueToPromote = currentUpcoming.filter(
      (c) =>
        shouldAutoPromoteCampaign(c, todayDateStr) &&
        !upcomingAutoSyncAttemptedRef.current.has(`due:${c.id}:${todayDateStr}`)
    );

    if (expiredToDelete.length === 0 && dueToPromote.length === 0) return;

    upcomingAutoSyncInFlightRef.current = true;
    expiredToDelete.forEach((c) => upcomingAutoSyncAttemptedRef.current.add(`exp:${c.id}:${todayDateStr}`));
    dueToPromote.forEach((c) => upcomingAutoSyncAttemptedRef.current.add(`due:${c.id}:${todayDateStr}`));

    void (async () => {
      try {
        const idsToRemove = new Set<string>(expiredToDelete.map((c) => c.id));

        if (dueToPromote.length > 0) {
          const latestCloudMarkets = await supabaseService.fetchLatestMarkets();
          if (latestCloudMarkets && isAdminRef.current) {
            const baseMarkets = migrateMarketData(latestCloudMarkets);
            let marketsChanged = false;

            const updatedMarkets = baseMarkets.map((market) => {
              const matchingCampaigns = dueToPromote.filter((c) => {
                const resolved = resolveMarketForCampaign(c.marketId, baseMarkets);
                return resolved
                  ? resolved.id === market.id
                  : c.marketId.trim().toLowerCase() === market.id.trim().toLowerCase();
              });
              if (matchingCampaigns.length === 0) return market;

              const incomingProducts: DiscountProduct[] = [];
              matchingCampaigns.forEach((camp) => {
                (camp.products || []).forEach((prod) => {
                  const resolvedExp = prod.expiryDate || (prod as any).bitis || camp.endDate;
                  incomingProducts.push({
                    ...prod,
                    expiryDate: resolvedExp || undefined,
                    bitis: resolvedExp || undefined,
                  });
                });
              });
              if (incomingProducts.length === 0) return market;

              const existingKeys = new Set<string>();
              const registerKey = (p: DiscountProduct) => {
                existingKeys.add(
                  `${normalizeTextForSearch(p.productName || '')}::${String(p.newPrice || '').trim()}`
                );
              };
              (market.catalogs || []).forEach((cat) => (cat.products || []).forEach(registerKey));
              (market.products || []).forEach(registerKey);

              const freshProducts = incomingProducts.filter((p) => {
                const key = `${normalizeTextForSearch(p.productName || '')}::${String(p.newPrice || '').trim()}`;
                if (existingKeys.has(key)) return false;
                existingKeys.add(key);
                return true;
              });
              if (freshProducts.length === 0) return market;

              marketsChanged = true;
              const nextCatalogs = market.catalogs ? [...market.catalogs] : [];
              if (nextCatalogs.length > 0) {
                const mergedFirst = [...freshProducts, ...(nextCatalogs[0].products || [])];
                nextCatalogs[0] = { ...nextCatalogs[0], products: mergedFirst };
                return { ...market, catalogs: nextCatalogs, products: mergedFirst };
              }
              return { ...market, products: [...freshProducts, ...(market.products || [])] };
            });

            if (marketsChanged) {
              const normalizedNext = migrateMarketData(updatedMarkets);
              const savedMarketsOk = await supabaseService.saveMarkets(normalizedNext);
              if (savedMarketsOk) {
                marketsRef.current = normalizedNext;
                setMarkets(normalizedNext);
                try {
                  localStorage.setItem('marketData_v2', JSON.stringify(normalizedNext));
                } catch (e) {}
                dueToPromote.forEach((c) => idsToRemove.add(c.id));
              }
            } else {
              // All products from due campaigns were already present in markets
              dueToPromote.forEach((c) => idsToRemove.add(c.id));
            }
          }
        }

        if (idsToRemove.size > 0 && isAdminRef.current) {
          const nextUpcoming = upcomingCampaignsRef.current.filter((c) => !idsToRemove.has(c.id));
          if (nextUpcoming.length !== upcomingCampaignsRef.current.length) {
            const adsSaved = await supabaseService.saveAllAds(
              featuredAdsRef.current,
              swipeAdsRef.current,
              nextUpcoming
            );
            if (adsSaved) {
              upcomingCampaignsRef.current = nextUpcoming;
              setUpcomingCampaigns(nextUpcoming);
              try {
                localStorage.setItem(UPCOMING_CAMPAIGNS_STORAGE_KEY, JSON.stringify(nextUpcoming));
              } catch (e) {}
            }
          }
        }
      } catch (err) {
        console.warn('Upcoming campaign auto-sync skipped:', err);
      } finally {
        upcomingAutoSyncInFlightRef.current = false;
      }
    })();
  }, [isAdmin, isCloudConnected, hasCloudMarketsArrived, hasCloudBannersArrived, upcomingCampaigns, todayDateStr]);

  const upcomingProductsByMarketMap = useMemo(() => {
    const map = new Map<string, DiscountProduct[]>();
    const activeKeysByMarketId = new Map<string, Set<string>>();
    displayMarkets.forEach((m) => {
      activeKeysByMarketId.set(m.id, buildActiveMarketProductKeys(m));
    });

    activeUpcomingCampaigns.forEach((camp) => {
      const resolvedMarket = resolveMarketForCampaign(camp.marketId, displayMarkets);
      const targetKey = resolvedMarket ? resolvedMarket.id : camp.marketId.trim().toLowerCase();
      if (!targetKey) return;
      const activeKeys = resolvedMarket ? activeKeysByMarketId.get(resolvedMarket.id) : undefined;
      const list = map.get(targetKey) || [];
      (camp.products || []).forEach((prod) => {
        const normName = normalizeProductNameForMatch(prod.productName);
        if (normName && activeKeys?.has(normName)) return;
        const resolvedExp = prod.expiryDate || prod.bitis || camp.endDate;
        list.push({
          ...prod,
          expiryDate: resolvedExp || undefined,
          bitis: resolvedExp || undefined,
          _isUpcoming: true,
          _upcomingActivateAt: camp.activateAt,
          _upcomingCampaignId: camp.id,
        } as DiscountProduct);
      });
      if (list.length > 0) {
        map.set(targetKey, list);
      }
    });
    return map;
  }, [activeUpcomingCampaigns, displayMarkets, buildActiveMarketProductKeys]);

  const displayMarketsRef = useRef<MarketData[]>(displayMarkets);
  displayMarketsRef.current = displayMarkets;

  const defaultSortedMarkets = useMemo(() => {
    const visibleMarkets = displayMarkets.filter(m => !isOmidMarket(m));
    const baseSorted = sortMarketsByOrder(visibleMarkets);
    return [...baseSorted].sort((a, b) => {
      return getMarketAvailabilityTier(a) - getMarketAvailabilityTier(b);
    });
  }, [displayMarkets]);

  const sortedMarkets = useMemo(() => {
    if (customMarketOrder.length === 0) return defaultSortedMarkets;
    const customRankMap = new Map<string, number>(
      customMarketOrder.map((id, idx) => [id, idx])
    );
    return [...defaultSortedMarkets].sort((a, b) => {
      const rankA = customRankMap.get(a.id) ?? -1;
      const rankB = customRankMap.get(b.id) ?? -1;

      const tierDiff =
        getMarketAvailabilityTier(a, rankA !== -1) -
        getMarketAvailabilityTier(b, rankB !== -1);
      if (tierDiff !== 0) return tierDiff;

      if (rankA !== -1 && rankB !== -1) return rankA - rankB;
      if (rankA !== -1) return -1;
      if (rankB !== -1) return 1;
      return 0;
    });
  }, [defaultSortedMarkets, customMarketOrder]);

  const upcomingMarketGroups = useMemo(() => {
    return sortedMarkets
      .map((market) => {
        const products =
          upcomingProductsByMarketMap.get(market.id) ||
          upcomingProductsByMarketMap.get(market.id.trim().toLowerCase()) ||
          [];
        return { market, products };
      })
      .filter((entry) => entry.products.length > 0);
  }, [sortedMarkets, upcomingProductsByMarketMap]);

  const totalUpcomingProductsCount = useMemo(
    () => upcomingMarketGroups.reduce((sum, entry) => sum + entry.products.length, 0),
    [upcomingMarketGroups]
  );

  const scrollToUpcomingMarket = useCallback((marketId: string, idx: number) => {
    setActiveUpcomingMarketId(marketId);
    if (idx === 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const listEl = upcomingListScrollRef.current;
    if (!listEl) return;
    const sec = listEl.querySelector(`[data-search-market-section="${marketId}"]`) as HTMLElement | null;
    if (sec) {
      const headerBottom = upcomingTopBarRef.current?.getBoundingClientRect().bottom ?? 115;
      const compactHeader = sec.querySelector('[data-search-compact-header="true"]') as HTMLElement | null;
      const targetTop = Math.max(
        0,
        window.scrollY + sec.getBoundingClientRect().top - headerBottom + (compactHeader ? compactHeader.offsetHeight : 0)
      );
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, []);

  const totalHomeProductsCount = useMemo(() => {
    return sortedMarkets.reduce((sum, m) => {
      if (isMarketFullyExpired(m)) return sum;
      const previewCat = m.catalogs && m.catalogs.length > 0 ? m.catalogs[0] : null;
      const prods = previewCat ? (previewCat.products || []) : (m.products || []);
      const activeCount = prods.reduce((acc, p) => {
        const cd = calculateDaysLeft(extractProductEndDate(p, previewCat?.endDate));
        return cd && cd.daysLeft < 0 ? acc : acc + 1;
      }, 0);
      return sum + activeCount;
    }, 0);
  }, [sortedMarkets]);

  // One consistent sample product from each active (non-expired) market, horizontally scrollable
  const sampleFeaturedProducts = useMemo(() => {
    const list: { product: DiscountProduct; market: MarketData }[] = [];
    const usedMarkets = new Set<string>();

    for (const m of sortedMarkets) {
      if (isMarketFullyExpired(m)) continue;

      const catalogsToCheck = (m.catalogs && m.catalogs.length > 0)
        ? m.catalogs
        : [{ endDate: undefined as string | undefined, products: m.products || [] }];

      const validProducts: DiscountProduct[] = [];
      for (const cat of catalogsToCheck) {
        for (const p of (cat.products || [])) {
          if (!p.productName || !p.newPrice || p.newPrice === '---') continue;
          const cd = calculateDaysLeft(extractProductEndDate(p, cat.endDate));
          if (cd && cd.daysLeft < 0) continue;
          validProducts.push(p);
        }
      }

      if (validProducts.length > 0) {
        // Pick the active product with the highest discount percentage (tiebreak: higher manat diff, then has image)
        let candidate = validProducts[0];
        let bestScore = getProductDiscountSortScore(candidate);
        let bestHasImg = Boolean(candidate.imageUrl || candidate.customImageUrl);

        for (let i = 1; i < validProducts.length; i++) {
          const prod = validProducts[i];
          const score = getProductDiscountSortScore(prod);
          const hasImg = Boolean(prod.imageUrl || prod.customImageUrl);
          if (Math.abs(score.pct - bestScore.pct) > 0.01) {
            if (score.pct > bestScore.pct) {
              candidate = prod;
              bestScore = score;
              bestHasImg = hasImg;
            }
          } else if (Math.abs(score.diff - bestScore.diff) > 0.01) {
            if (score.diff > bestScore.diff) {
              candidate = prod;
              bestScore = score;
              bestHasImg = hasImg;
            }
          } else if (!bestHasImg && hasImg) {
            candidate = prod;
            bestScore = score;
            bestHasImg = hasImg;
          }
        }

        list.push({ product: candidate, market: m });
        usedMarkets.add(m.id);
      }
    }

    const hasAnyProductsAnywhere = sortedMarkets.some(m =>
      (m.catalogs && m.catalogs.length > 0)
        ? m.catalogs.some(c => (c.products || []).length > 0)
        : (m.products || []).length > 0
    );

    // While initial cloud data is still arriving on a slow connection, keep sample list empty so empty skeleton frames render cleanly across both rows
    if (list.length === 0 && !hasAnyProductsAnywhere && isCloudConnected && !hasCloudMarketsArrived) {
      return list;
    }

    // Default sample fallbacks ONLY if no products exist at all in any market
    if (list.length === 0 && !hasAnyProductsAnywhere) {
      const fallbackSamples = [
        {
          marketId: 'oba',
          marketName: 'Oba Market',
          themeColor: 'green',
          logoUrl: 'https://seeklogo.com/images/O/oba-market-logo-3626297371-seeklogo.com.png',
          product: {
            id: 'sample-oba',
            productName: 'Tamdad gürcü xəngəli 600 q',
            category: 'Qida & Paxlalılar' as const,
            newPrice: '4.99',
            oldPrice: '7.99',
            discountPercentage: '-38%',
            customImageUrl: 'https://images.unsplash.com/photo-1541832676-9b763b0239ab?w=400&auto=format&fit=crop&q=80'
          }
        },
        {
          marketId: 'araz',
          marketName: 'Araz Market',
          themeColor: 'amber',
          logoUrl: 'https://b7x9kq.arazmarket.az/storage/news/dsc_9152.jpg',
          product: {
            id: 'sample-araz',
            productName: 'Tamdad düşbərə dana əti ilə 400 q',
            category: 'Qida & Paxlalılar' as const,
            newPrice: '3.99',
            oldPrice: '5.59',
            discountPercentage: '-29%',
            customImageUrl: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=400&auto=format&fit=crop&q=80'
          }
        },
        {
          marketId: 'bravo',
          marketName: 'Bravo',
          themeColor: 'amber',
          logoUrl: 'https://bravosupermarket.az/img/bravo-logo.png',
          product: {
            id: 'sample-bravo',
            productName: 'Tamdad gürzə dana əti ilə 400 q',
            category: 'Qida & Paxlalılar' as const,
            newPrice: '4.50',
            oldPrice: '6.25',
            discountPercentage: '-28%',
            customImageUrl: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=400&auto=format&fit=crop&q=80'
          }
        }
      ];

      for (const fallback of fallbackSamples) {
        const matchedMarket = sortedMarkets.find(m => m.id === fallback.marketId) || {
          id: fallback.marketId,
          name: fallback.marketName,
          lastUpdated: new Date().toISOString(),
          products: [],
          catalogs: [],
          url: '',
          themeColor: fallback.themeColor,
          logoPlaceholder: fallback.marketName[0],
          logoUrl: fallback.logoUrl,
          instagramPosts: []
        };
        list.push({ product: fallback.product, market: matchedMarket });
      }
    }

    return list;
  }, [sortedMarkets, isCloudConnected, hasCloudMarketsArrived]);

  // Top active discount deals for Home left dark Bento card ("ŞOK ENDİRİM")
  // Deduplicates by product name and interleaves top discounts across all markets for rich variety on each refresh.
  const dailyShockDeals = useMemo(() => {
    type ShockEntry = {
      product: DiscountProduct;
      market: MarketData;
      catalogEndDate?: string;
      pct: number;
      diff: number;
      hasExplicitImg: boolean;
    };

    const byMarket = new Map<string, ShockEntry[]>();
    const bestByProductName = new Map<string, ShockEntry>();

    for (const m of sortedMarkets) {
      if (isMarketFullyExpired(m)) continue;
      const catalogsToCheck = (m.catalogs && m.catalogs.length > 0)
        ? m.catalogs
        : [{ endDate: undefined as string | undefined, products: m.products || [] }];

      for (const cat of catalogsToCheck) {
        for (const p of (cat.products || [])) {
          if (!p.productName || !p.newPrice || p.newPrice === '---') continue;
          const resolvedEnd = extractProductEndDate(p, cat.endDate);
          const cd = calculateDaysLeft(resolvedEnd);
          if (cd && cd.daysLeft < 0) continue;
          const score = getProductDiscountSortScore(p);
          const entry: ShockEntry = {
            product: p,
            market: m,
            catalogEndDate: cat.endDate,
            pct: Math.round(score.pct),
            diff: score.diff,
            hasExplicitImg: Boolean(getExplicitProductImageUrl(p)),
          };

          const normName = (p.productName || '').trim().toLowerCase().replace(/\s+/g, ' ');
          const prev = bestByProductName.get(normName);
          if (!prev) {
            bestByProductName.set(normName, entry);
          } else {
            const isBetter =
              (entry.hasExplicitImg && !prev.hasExplicitImg) ||
              (entry.hasExplicitImg === prev.hasExplicitImg &&
                (entry.pct > prev.pct || (entry.pct === prev.pct && entry.diff > prev.diff)));
            if (isBetter) {
              bestByProductName.set(normName, entry);
            }
          }
        }
      }
    }

    for (const entry of bestByProductName.values()) {
      const list = byMarket.get(entry.market.id) || [];
      list.push(entry);
      byMarket.set(entry.market.id, list);
    }

    const sortShock = (list: ShockEntry[]) =>
      list.sort((a, b) => {
        if (a.hasExplicitImg !== b.hasExplicitImg) return a.hasExplicitImg ? -1 : 1;
        if (Math.abs(b.pct - a.pct) >= 1) return b.pct - a.pct;
        if (Math.abs(b.diff - a.diff) > 0.05) return b.diff - a.diff;
        return 0;
      });

    const marketBuckets: ShockEntry[][] = [];
    for (const list of byMarket.values()) {
      sortShock(list);
      const strong = list.filter((item) => item.pct >= 15);
      const picked = strong.length >= 4 ? strong : list;
      marketBuckets.push(picked.slice(0, 12));
    }

    // Order buckets by their strongest deal first so the very top offers lead
    marketBuckets.sort((a, b) => (b[0]?.pct || 0) - (a[0]?.pct || 0));

    // Round-robin interleave across markets so every reload rotates across both different products and different markets
    const interleaved: ShockEntry[] = [];
    let round = 0;
    while (interleaved.length < 40) {
      let addedAny = false;
      for (const bucket of marketBuckets) {
        if (round < bucket.length) {
          interleaved.push(bucket[round]);
          addedAny = true;
          if (interleaved.length >= 40) break;
        }
      }
      if (!addedAny) break;
      round += 1;
    }

    if (interleaved.length === 0 && sampleFeaturedProducts.length > 0) {
      return sampleFeaturedProducts.map(({ product, market }) => ({
        product,
        market,
        catalogEndDate: market.catalogs?.[0]?.endDate,
        pct: Math.round(getProductDiscountPercent(product)),
        diff: 0,
        hasExplicitImg: Boolean(getExplicitProductImageUrl(product)),
      }));
    }

    return interleaved;
  }, [sortedMarkets, sampleFeaturedProducts]);

  // Active products ending soonest for Home top-right coral card ("Bitməsinə az qalıb")
  const endingSoonHeroData = useMemo(() => {
    type EndingEntry = {
      product: DiscountProduct;
      market: MarketData;
      catalogEndDate?: string;
      daysLeft: number;
      pct: number;
      hasExplicitImg: boolean;
    };

    const allDated: EndingEntry[] = [];
    const seenKeys = new Set<string>();

    for (const m of sortedMarkets) {
      if (isMarketFullyExpired(m)) continue;
      const catalogsToCheck = (m.catalogs && m.catalogs.length > 0)
        ? m.catalogs
        : [{ endDate: undefined as string | undefined, products: m.products || [] }];

      for (const cat of catalogsToCheck) {
        for (const p of (cat.products || [])) {
          if (!p.productName || !p.newPrice || p.newPrice === '---') continue;
          const resolvedEnd = extractProductEndDate(p, cat.endDate);
          const cd = calculateDaysLeft(resolvedEnd);
          if (!cd || cd.daysLeft < 0) continue;
          const dedupeKey = `${m.id}::${(p.productName || '').trim().toLowerCase()}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);
          allDated.push({
            product: p,
            market: m,
            catalogEndDate: cat.endDate,
            daysLeft: cd.daysLeft,
            pct: Math.round(getProductDiscountPercent(p)),
            hasExplicitImg: Boolean(getExplicitProductImageUrl(p)),
          });
        }
      }
    }

    if (allDated.length === 0) {
      const fallback = dailyShockDeals.slice(1, 13);
      return {
        title: 'Bitməsinə az qalıb',
        badgeLabel: 'Aktiv',
        totalCount: dailyShockDeals.length,
        items: fallback,
      };
    }

    let minDays = Infinity;
    for (const item of allDated) {
      if (item.daysLeft < minDays) minDays = item.daysLeft;
    }

    const sortEndingEntries = (list: EndingEntry[]) =>
      [...list].sort((a, b) => {
        if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
        if (a.hasExplicitImg !== b.hasExplicitImg) return a.hasExplicitImg ? -1 : 1;
        if (b.pct !== a.pct) return b.pct - a.pct;
        return 0;
      });

    const endingTodayItems = sortEndingEntries(allDated.filter((item) => item.daysLeft === 1));
    const nearEndingItems = sortEndingEntries(allDated.filter((item) => item.daysLeft > 1 && item.daysLeft <= 3));

    let sortedPool: EndingEntry[] = [];
    if (endingTodayItems.length > 0) {
      sortedPool = [...endingTodayItems, ...nearEndingItems];
    } else if (nearEndingItems.length > 0) {
      sortedPool = nearEndingItems;
    } else {
      sortedPool = sortEndingEntries(allDated.filter((item) => item.daysLeft <= minDays + 1));
    }

    const badgeLabel = endingTodayItems.length > 0
      ? 'Son gün'
      : `${minDays} gün`;

    return {
      title: 'Bitməsinə az qalıb',
      badgeLabel,
      totalCount: sortedPool.length,
      items: sortedPool.slice(0, 24),
    };
  }, [sortedMarkets, dailyShockDeals]);

  const isInitialDataReady = !isCloudConnected || (hasCloudMarketsArrived && hasCloudBannersArrived) || cloudWaitTimedOut;
  const initialPreloadActiveMarketIdRef = useRef(activeMarketId);
  initialPreloadActiveMarketIdRef.current = activeMarketId;
  const initialPreloadDisplayMarketsRef = useRef(displayMarkets);
  initialPreloadDisplayMarketsRef.current = displayMarkets;
  const initialPreloadSampleFeaturedRef = useRef(sampleFeaturedProducts);
  initialPreloadSampleFeaturedRef.current = sampleFeaturedProducts;
  const initialPreloadFeaturedAdsRef = useRef(featuredAds);
  initialPreloadFeaturedAdsRef.current = featuredAds;

  const getMarketPreviewThumbUrls = useCallback((market: MarketData): string[] => {
    const previewCatalog = market.catalogs && market.catalogs.length > 0 ? market.catalogs[0] : null;
    const allMarketProducts =
      market.catalogs && market.catalogs.length > 0
        ? market.catalogs.flatMap(c => c.products || [])
        : (market.products || []);
    const previewProducts = previewCatalog ? (previewCatalog.products || []) : allMarketProducts;
    const validCandidates = (previewProducts.length > 0 ? previewProducts : allMarketProducts)
      .filter(p => p && p.productName && p.newPrice !== '---');
    const activeCandidates = validCandidates.filter(p => {
      const cd = calculateDaysLeft(extractProductEndDate(p, previewCatalog?.endDate));
      return !cd || cd.daysLeft >= 0;
    });
    const pool = activeCandidates.length > 0 ? activeCandidates : validCandidates;
    const withExplicit = pool.filter(p => Boolean(getExplicitProductImageUrl(p)));
    const withoutExplicit = pool.filter(p => !getExplicitProductImageUrl(p));
    return [...withExplicit, ...withoutExplicit].slice(0, 6).map((prod) => {
      const explicit = getExplicitProductImageUrl(prod);
      return explicit || `https://tse2.mm.bing.net/th?q=${encodeURIComponent((prod.productName || '') + ' product')}&w=150&h=150&c=7&rs=1&p=0`;
    });
  }, []);

  useEffect(() => {
    if (!isLoading || !isInitialDataReady || hasStartedInitialAssetPreloadRef.current) return;
    hasStartedInitialAssetPreloadRef.current = true;
    let cancelled = false;

    const preloadUrls = new Set<string>();
    const currentActiveMarketId = initialPreloadActiveMarketIdRef.current;
    const currentDisplayMarkets = initialPreloadDisplayMarketsRef.current;
    const currentSampleFeatured = initialPreloadSampleFeaturedRef.current;
    const currentFeaturedAds = initialPreloadFeaturedAdsRef.current;
    const targetMarket = currentActiveMarketId
      ? currentDisplayMarkets.find(m => m.id === currentActiveMarketId)
      : null;

    if (targetMarket) {
      if (targetMarket.logoUrl) preloadUrls.add(targetMarket.logoUrl);
      const mktCatalogs = targetMarket.catalogs || [];
      const primaryProds = mktCatalogs.length > 0 ? (mktCatalogs[0].products || []) : (targetMarket.products || []);
      primaryProds.slice(0, 6).forEach((p) => {
        const explicit = getExplicitProductImageUrl(p);
        const url = explicit || `https://tse2.mm.bing.net/th?q=${encodeURIComponent((p.productName || '') + ' product')}&w=200&h=200&c=7&rs=1&p=0`;
        if (url) preloadUrls.add(url);
      });
    } else {
      currentDisplayMarkets.slice(0, 6).forEach((m, idx) => {
        if (m.logoUrl) preloadUrls.add(m.logoUrl);
        if (idx < 3) {
          getMarketPreviewThumbUrls(m).forEach((url) => preloadUrls.add(url));
        }
      });
      currentSampleFeatured.slice(0, 5).forEach(({ product }) => {
        const explicit = getExplicitProductImageUrl(product);
        const url = explicit || `https://tse2.mm.bing.net/th?q=${encodeURIComponent((product.productName || '') + ' product')}&w=200&h=200&c=7&rs=1&p=0`;
        if (url) preloadUrls.add(url);
      });
      currentFeaturedAds.slice(0, 3).forEach((ad) => {
        if (ad.isVisible && (ad.imageUrl || '').trim()) {
          preloadUrls.add(ad.imageUrl.trim());
        }
      });
    }

    const keptImgs: HTMLImageElement[] = [];
    const preloadSingle = (url: string) =>
      new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        const img = new Image();
        keptImgs.push(img);
        img.decoding = 'async';
        img.onload = finish;
        img.onerror = finish;
        img.src = url;
        if (img.complete && img.naturalWidth > 0) {
          finish();
        }
      });

    const waitCapMs = preloadUrls.size > 0 ? (initialCachedMarkets !== null ? 420 : 820) : 0;
    const fontReady = typeof document !== 'undefined' && document.fonts?.ready
      ? Promise.race([
          document.fonts.ready.catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
        ])
      : Promise.resolve();
    const imagesReady = preloadUrls.size > 0
      ? Promise.allSettled(Array.from(preloadUrls).map(preloadSingle))
      : Promise.resolve();

    let finishTimer: number | null = null;
    const completeSplash = () => {
      if (cancelled) return;
      setIsLoading(false);
    };

    if (waitCapMs === 0) {
      void fontReady.finally(completeSplash);
    } else {
      finishTimer = window.setTimeout(completeSplash, waitCapMs);
      void Promise.all([imagesReady, fontReady]).finally(() => {
        if (finishTimer !== null) {
          window.clearTimeout(finishTimer);
          finishTimer = null;
        }
        completeSplash();
      });
    }

    return () => {
      cancelled = true;
      if (finishTimer !== null) {
        window.clearTimeout(finishTimer);
      }
      keptImgs.length = 0;
    };
  }, [isLoading, isInitialDataReady, initialCachedMarkets, getMarketPreviewThumbUrls]);

  // Persist Home market preview thumbnails & logos into device Cache Storage so repeat opens load instantly
  useEffect(() => {
    if (isLoading || typeof window === 'undefined' || !('caches' in window)) return;
    if (sortedMarkets.length === 0) return;

    let cancelled = false;
    const warmDeviceImageCache = async () => {
      try {
        const cache = await window.caches.open('endirim-images-v1');
        const urlsToWarm: string[] = [];
        const seen = new Set<string>();
        const pushUrl = (raw?: string) => {
          const clean = (raw || '').trim();
          if (!clean || clean.startsWith('data:') || seen.has(clean)) return;
          seen.add(clean);
          urlsToWarm.push(clean);
        };

        sortedMarkets.forEach((m) => {
          pushUrl(m.logoUrl);
          getMarketPreviewThumbUrls(m).forEach(pushUrl);
        });
        featuredAds.forEach((ad) => {
          if (ad.isVisible) pushUrl(ad.imageUrl);
        });

        for (let i = 0; i < urlsToWarm.length; i += 4) {
          if (cancelled) return;
          const batch = urlsToWarm.slice(i, i + 4);
          await Promise.allSettled(
            batch.map(async (url) => {
              if (cancelled) return;
              const existing = await cache.match(url);
              if (existing) return;
              const isSameOrigin = url.startsWith('/') || url.startsWith(window.location.origin);
              const req = new Request(url, isSameOrigin ? undefined : { mode: 'no-cors' });
              const res = await fetch(req);
              if (res && (res.ok || res.type === 'opaque')) {
                await cache.put(url, res);
              }
            })
          );
        }
      } catch {
        // Ignore storage quota or offline warm errors
      }
    };

    const timer = window.setTimeout(() => {
      void warmDeviceImageCache();
    }, 550);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLoading, sortedMarkets, featuredAds, getMarketPreviewThumbUrls]);

  // Absolute failsafe: never allow opening blur state to remain stuck beyond 2.0s
  useEffect(() => {
    if (!isLoading) return;
    const hardSafetyTimer = window.setTimeout(() => {
      setIsLoading(false);
    }, 2000);
    return () => window.clearTimeout(hardSafetyTimer);
  }, [isLoading]);

  const [homeOppLimit, setHomeOppLimit] = useState<number>(() =>
    pendingRouteSectionRef.current === 'fursetler' ? 12 : 0
  );
  const [homeOppColumnCount, setHomeOppColumnCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 2;
    if (window.innerWidth >= 1024) return 4;
    if (window.innerWidth >= 768) return 3;
    return 2;
  });
  const homeOppSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateCols = () => {
      const next = window.innerWidth >= 1024 ? 4 : window.innerWidth >= 768 ? 3 : 2;
      setHomeOppColumnCount(prev => (prev === next ? prev : next));
    };
    window.addEventListener('resize', updateCols);
    return () => window.removeEventListener('resize', updateCols);
  }, []);

  useEffect(() => {
    if (activeMarketId !== null || showFavorites || showUpcomingView || debouncedSearchQuery.trim().length >= 2) return;
    const sentinel = homeOppSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHomeOppLimit((prev) => (prev === 0 ? 12 : prev + 12));
        }
      },
      { rootMargin: '420px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeMarketId, showFavorites, showUpcomingView, debouncedSearchQuery, homeOppLimit, isLoading, hasCloudMarketsArrived]);

  const currentMarket = activeMarketId ? sortedMarkets.find(m => m.id === activeMarketId) : null;
  const currentCatalogs = currentMarket?.catalogs || [];
  const resolvedActiveCatalogId = activeCatalogId && currentCatalogs.find(c => c.id === activeCatalogId) 
      ? activeCatalogId 
      : (currentCatalogs.length > 0 ? currentCatalogs[0].id : null);
  const currentCatalog = currentCatalogs.find(c => c.id === resolvedActiveCatalogId);
  const currentProducts = currentCatalog?.products || currentMarket?.products || [];
  const accentColor = currentMarket?.themeColor || 'green';

  const productPriceIndex = useMemo(() => {
    const index = new Map<string, { price: number; priceStr: string; marketId: string; marketName: string }[]>();
    displayMarkets.forEach(m => {
        if (isOmidMarket(m)) return;
        const catalogs = m.catalogs && m.catalogs.length > 0
          ? m.catalogs
          : [{ endDate: undefined, products: m.products || [] }];
        catalogs.forEach(cat => {
            (cat.products || []).forEach(p => {
                const cd = calculateDaysLeft(extractProductEndDate(p, cat.endDate));
                if (cd && cd.daysLeft < 0) return;
                const name = normalizeProductNameForMatch(p.productName);
                const price = parsePriceNumber(p.newPrice);
                if (!isNaN(price) && name) {
                    const priceStr = String(p.newPrice ?? '').replace(/\s*₼/g, '').trim() || String(price);
                    if (!index.has(name)) index.set(name, []);
                    index.get(name)!.push({ price, priceStr, marketId: m.id, marketName: m.name });
                }
            });
        });
    });
    return index;
  }, [displayMarkets]);

  const getCheaperAlternative = (
    currentProduct: DiscountProduct,
    currentMarketId: string
  ): { marketName: string; price: string } | null => {
    const name = normalizeProductNameForMatch(currentProduct.productName);
    const currentPrice = parsePriceNumber(currentProduct.newPrice);
    if (isNaN(currentPrice) || !name) return null;
    const alternatives = productPriceIndex.get(name);
    if (!alternatives) return null;
    let best: { price: number; priceStr: string; marketId: string; marketName: string } | null = null;
    for (const alt of alternatives) {
      if (alt.marketId !== currentMarketId && alt.price < currentPrice) {
        if (!best || alt.price < best.price) {
          best = alt;
        }
      }
    }
    return best ? { marketName: best.marketName, price: best.priceStr } : null;
  };

  const checkForCheaperAlternative = (currentProduct: DiscountProduct, currentMarketId: string): boolean => {
    return Boolean(getCheaperAlternative(currentProduct, currentMarketId));
  };

  const isOpportunityExportOpen = opportunityInstagramIndex !== null;

  const groupedOpportunities = useMemo(() => {
      const groups = new Map<string, {
          productName: string,
          category: any,
          imageUrl?: string,
          variants: Array<{
              marketId: string,
              marketName: string,
              price: number,
              originalPriceStr: string,
              oldPrice?: string,
              endDate?: string,
              logoUrl?: string,
              logoPlaceholder: string,
              themeColor: string
          }>
      }>();
      displayMarkets.forEach(market => {
          if (isOmidMarket(market)) return;
          const catalogs = market.catalogs && market.catalogs.length > 0
            ? market.catalogs
            : [{ endDate: undefined, products: market.products || [] }];
          catalogs.forEach(cat => {
              (cat.products || []).forEach(p => {
                 const resolvedEndDate = extractProductEndDate(p, cat.endDate);
                 const cd = calculateDaysLeft(resolvedEndDate);
                 if (cd && cd.daysLeft < 0) return;
                 const normalizedName = normalizeProductNameForMatch(p.productName);
                 if (!normalizedName) return;
                 const priceVal = parsePriceNumber(p.newPrice);
                 if (isNaN(priceVal)) return;
                 const explicitImg = (p.imageUrl && p.imageUrl.trim()) || (p.customImageUrl && p.customImageUrl.trim()) || undefined;
                 if (!groups.has(normalizedName)) {
                     groups.set(normalizedName, {
                         productName: p.productName,
                         category: p.category,
                         imageUrl: explicitImg,
                         variants: []
                     });
                 }
                 const group = groups.get(normalizedName)!;
                 const existingVariantIndex = group.variants.findIndex(v => v.marketId === market.id);
                 const cleanOld = p.oldPrice && p.oldPrice !== '---' ? String(p.oldPrice).trim() : undefined;
                 const variantData = {
                     marketId: market.id,
                     marketName: market.name,
                     price: priceVal,
                     originalPriceStr: String(p.newPrice ?? ''),
                     oldPrice: cleanOld,
                     endDate: resolvedEndDate,
                     logoUrl: market.logoUrl,
                     logoPlaceholder: market.logoPlaceholder,
                     themeColor: market.themeColor
                 };
                 if (existingVariantIndex !== -1) {
                     if (priceVal < group.variants[existingVariantIndex].price) {
                         group.variants[existingVariantIndex] = variantData;
                     }
                 } else { group.variants.push(variantData); }
                 if (explicitImg && !group.imageUrl) group.imageUrl = explicitImg;
              });
          });
      });
      const results = Array.from(groups.values())
          .map(g => {
              if (g.variants.length < 2) return { group: g, saving: 0 };
              let minP = Infinity;
              let maxP = -Infinity;
              for (const v of g.variants) {
                  if (v.price < minP) minP = v.price;
                  if (v.price > maxP) maxP = v.price;
              }
              return { group: g, saving: maxP - minP };
          })
          .filter(item => item.saving > 0.0001);

      results.sort((a, b) => {
          if (Math.abs(b.saving - a.saving) > 0.0001) return b.saving - a.saving;
          return (a.group.productName || '').localeCompare(b.group.productName || '');
      });

      return results.map(item => item.group);
  }, [displayMarkets]);
  
  const isFavorite = useCallback((productName: string, marketId: string) => {
    const norm = (productName || '').trim().toLowerCase();
    return favorites.some(f => (f.productName || '').trim().toLowerCase() === norm && f.marketId === marketId);
  }, [favorites]);

  const toggleFavorite = useCallback((product: DiscountProduct, marketId: string) => {
    const norm = (product.productName || '').trim().toLowerCase();
    setFavorites(prev => {
      const exists = prev.find(f => (f.productName || '').trim().toLowerCase() === norm && f.marketId === marketId);
      let newFavorites;
      if (exists) newFavorites = prev.filter(f => !((f.productName || '').trim().toLowerCase() === norm && f.marketId === marketId));
      else newFavorites = [...prev, { ...product, marketId, addedAt: Date.now() }];
      return newFavorites;
    });
  }, []);

  const ensureFavorite = (product: DiscountProduct, marketId: string) => {
    const norm = (product.productName || '').trim().toLowerCase();
    setFavorites(prev => {
      const exists = prev.find(f => (f.productName || '').trim().toLowerCase() === norm && f.marketId === marketId);
      if (exists) return prev;
      return [...prev, { ...product, marketId, addedAt: Date.now() }];
    });
  };

  const indexedMarketProducts = useMemo(() => {
    return sortedMarkets.map(market => {
      const baseProductEntries = market.catalogs
        ? market.catalogs.flatMap(c => (c.products || []).map(product => ({ product, catEndDate: c.endDate })))
        : (market.products || []).map(product => ({ product, catEndDate: undefined as string | undefined }));

      const upcomingForMarket =
        upcomingProductsByMarketMap.get(market.id) ||
        upcomingProductsByMarketMap.get(market.id.trim().toLowerCase()) ||
        [];
      const upcomingEntries = upcomingForMarket.map(product => ({
        product,
        catEndDate: product.expiryDate || product.bitis,
      }));

      const allProductEntries = [...baseProductEntries, ...upcomingEntries];

      const indexed = allProductEntries
        .map((entry, idx) => {
          const normName = normalizeTextForSearch(entry.product.productName || '');
          const cheaperAlt = (entry.product as any)._isUpcoming ? null : getCheaperAlternative(entry.product, market.id);
          return {
            product: entry.product,
            productWithMeta: {
              ...entry.product,
              _hasCheaper: Boolean(cheaperAlt),
              _cheaperAlternative: cheaperAlt
            },
            normName,
            canonName: applyProductNameSynonyms(normName),
            priceNum: parsePriceNumber(entry.product.newPrice),
            weight: (entry.product as any)._isUpcoming
              ? 500_000
              : getProductExpirySortWeight(entry.product, entry.catEndDate),
            discountScore: getProductDiscountSortScore(entry.product),
            gramajWeight: getProductWeightSortValue(entry.product.productName),
            addedAt: getProductAddedTimestamp(entry.product),
            idx,
          };
        })
        .sort((a, b) => {
          if (a.weight !== b.weight) return a.weight - b.weight;
          if (Math.abs(b.discountScore.pct - a.discountScore.pct) > 0.01) {
            return b.discountScore.pct - a.discountScore.pct;
          }
          if (Math.abs(b.discountScore.diff - a.discountScore.diff) > 0.01) {
            return b.discountScore.diff - a.discountScore.diff;
          }
          if (a.weight === 0 && a.addedAt !== b.addedAt) return b.addedAt - a.addedAt;
          return a.idx - b.idx;
        });

      return { market, indexed };
    });
  }, [sortedMarkets, productPriceIndex, upcomingProductsByMarketMap]);

  const filteredMarketData = useMemo(() => {
    if (showFavorites) return [];
    const isGlobalSearch = debouncedSearchQuery.trim().length > 0;
    const hasPriceFilter = debouncedMaxPrice.length > 0;
    if (!isGlobalSearch && !hasPriceFilter) return [];

    const { qNorm, qCanon, qTokens } = isGlobalSearch
      ? prepareProductSearchQuery(debouncedSearchQuery)
      : { qNorm: '', qCanon: '', qTokens: [] as string[] };
    const maxPriceLimit = hasPriceFilter ? parsePriceNumber(debouncedMaxPrice) : NaN;
    const checkPriceLimit = hasPriceFilter && !isNaN(maxPriceLimit);

    const matchedMarkets = indexedMarketProducts
      .map(({ market, indexed }) => {
        const rawMatches = indexed.filter(item => {
          if (qNorm && !matchesNormalizedProductSearch(item.normName, item.canonName, qNorm, qCanon, qTokens)) return false;
          if (checkPriceLimit && !isNaN(item.priceNum) && item.priceNum > maxPriceLimit) return false;
          return true;
        });

        const sortedItems = isGlobalSearch
          ? [...rawMatches].sort((a, b) => {
              const tierA = a.weight >= 1_000_000 ? 2 : a.weight >= 500_000 ? 1 : 0;
              const tierB = b.weight >= 1_000_000 ? 2 : b.weight >= 500_000 ? 1 : 0;
              if (tierA !== tierB) return tierA - tierB;
              if (b.gramajWeight !== a.gramajWeight) return b.gramajWeight - a.gramajWeight;
              return 0;
            })
          : rawMatches;

        const hasActiveOrUpcoming = sortedItems.some(item => item.weight < 1_000_000);
        const expiredCap = isGlobalSearch && !hasActiveOrUpcoming ? 12 : 2;
        let expiredCount = 0;
        const cappedItems = sortedItems.filter(item => {
          if (item.weight >= 1_000_000) {
            if (expiredCount >= expiredCap) return false;
            expiredCount += 1;
          }
          return true;
        });

        return { ...market, filteredProducts: cappedItems.map(item => item.productWithMeta) };
      })
      .filter(m => m.filteredProducts.length > 0);

    // When searching from inside a specific market, always place that market first
    const originId = preSearchMarketOrigin?.marketId;
    if (originId) {
      const originIdx = matchedMarkets.findIndex(m => m.id === originId);
      if (originIdx > 0) {
        const [originMarket] = matchedMarkets.splice(originIdx, 1);
        matchedMarkets.unshift(originMarket);
      }
    }

    return matchedMarkets;
  }, [indexedMarketProducts, debouncedSearchQuery, debouncedMaxPrice, showFavorites, preSearchMarketOrigin?.marketId]);

  // Only save & pin successful searches ("sonucu cikan aramalar")
  useEffect(() => {
    const trimmed = debouncedSearchQuery.trim();
    if (trimmed.length < 2) {
      activeSearchSessionTermRef.current = null;
      immediateSearchSubmitPendingRef.current = false;
      return;
    }
    if (skipSearchResetRef.current) {
      immediateSearchSubmitPendingRef.current = false;
      return;
    }
    if (filteredMarketData.length === 0) {
      immediateSearchSubmitPendingRef.current = false;
      return;
    }
    const delayMs = immediateSearchSubmitPendingRef.current ? 40 : 850;
    immediateSearchSubmitPendingRef.current = false;
    const timer = window.setTimeout(() => {
      recordRecentSearch(trimmed, true);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [debouncedSearchQuery, filteredMarketData.length, immediateSearchSubmitTick, recordRecentSearch]);

  const filterProductForDetail = (product: DiscountProduct) => {
     if (debouncedSearchQuery.length > 0) {
       return matchesProductSearch(product.productName || '', debouncedSearchQuery);
     }
     return true;
  };
  
  const filteredProductsForDetail = currentProducts.filter(filterProductForDetail);

  const getCatalogDateStatus = (catalog?: Catalog) => {
     if (!catalog || !catalog.startDate || !catalog.endDate) return { isActive: true, label: null };
     const now = new Date();
     const start = new Date(catalog.startDate);
     const end = new Date(catalog.endDate);
     end.setHours(23, 59, 59);
     if (now > end) return { isActive: false, label: 'Endirim müddəti bitdi' };
     if (now < start) return { isActive: false, label: 'Başlamayıb' };
     const diffTime = end.getTime() - now.getTime();
     const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
     const label = diffDays <= 1 ? 'Son gün' : `${diffDays} gün qaldı`;
     return { isActive: true, label };
  };

  const handleStreamStart = () => {
    setIsStreaming(true);
    isStreamingRef.current = true;
    pendingStreamScanRef.current = null;
  };

  const handleStreamUpdate = (updatedProductsList: DiscountProduct[], catalogId: string, catalogName: string, startDate?: string, endDate?: string) => {
    if (!activeMarketId || !isAdminRef.current) return;
    const targetMarketId = activeMarketId;

    if (isStreamingRef.current) {
      pendingStreamScanRef.current = {
        marketId: targetMarketId,
        catalogId,
        catalogName,
        products: updatedProductsList,
        startDate,
        endDate,
      };
      applyLocalMarketsPreview(prev => prev.map(m => {
        if (m.id !== targetMarketId) return m;
        const newCatalogs = m.catalogs ? [...m.catalogs] : [];
        const catIndex = newCatalogs.findIndex(c => c.id === catalogId);
        if (catIndex >= 0) {
          newCatalogs[catIndex] = {
            ...newCatalogs[catIndex],
            products: updatedProductsList,
            lastUpdated: new Date().toISOString(),
            startDate: startDate || newCatalogs[catIndex].startDate,
            endDate: endDate || newCatalogs[catIndex].endDate
          };
        } else {
          newCatalogs.push({
            id: catalogId,
            name: catalogName,
            products: updatedProductsList,
            lastUpdated: new Date().toISOString(),
            startDate,
            endDate
          });
        }
        return {
          ...m,
          catalogs: newCatalogs,
          products: newCatalogs[0]?.products || updatedProductsList,
          lastUpdated: new Date().toISOString()
        };
      }));
      setActiveCatalogId(catalogId);
      return;
    }

    // Explicit "Tarixləri Yenilə" button click in ScannerModal: only update catalog dates onto freshest Supabase data
    void commitAdminMarketsMutation(prev => prev.map(m => {
      if (m.id !== targetMarketId) return m;
      const newCatalogs = m.catalogs ? [...m.catalogs] : [];
      const catIndex = newCatalogs.findIndex(c => c.id === catalogId);
      if (catIndex >= 0) {
        newCatalogs[catIndex] = {
          ...newCatalogs[catIndex],
          lastUpdated: new Date().toISOString(),
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        };
      }
      return {
        ...m,
        catalogs: newCatalogs,
        products: newCatalogs[0]?.products || m.products,
        lastUpdated: new Date().toISOString()
      };
    }));
    setActiveCatalogId(catalogId);
  };

  const handleStreamEnd = (newUrl?: string, catalogId?: string) => {
    setIsStreaming(false);
    isStreamingRef.current = false;
    const pendingScan = pendingStreamScanRef.current;
    pendingStreamScanRef.current = null;

    if (!isAdminRef.current) return;
    const targetMarketId = pendingScan?.marketId || activeMarketId;
    const targetCatalogId = pendingScan?.catalogId || catalogId;
    if (!targetMarketId || (!pendingScan && !newUrl)) return;

    void commitAdminMarketsMutation(prev => prev.map(m => {
      if (m.id !== targetMarketId) return m;
      const newCatalogs = m.catalogs ? [...m.catalogs] : [];
      if (pendingScan) {
        const catIndex = newCatalogs.findIndex(c => c.id === pendingScan.catalogId);
        if (catIndex >= 0) {
          newCatalogs[catIndex] = {
            ...newCatalogs[catIndex],
            products: pendingScan.products,
            lastUpdated: new Date().toISOString(),
            startDate: pendingScan.startDate || newCatalogs[catIndex].startDate,
            endDate: pendingScan.endDate || newCatalogs[catIndex].endDate,
            ...(newUrl ? { url: newUrl } : {}),
          };
        } else {
          newCatalogs.push({
            id: pendingScan.catalogId,
            name: pendingScan.catalogName,
            products: pendingScan.products,
            lastUpdated: new Date().toISOString(),
            startDate: pendingScan.startDate,
            endDate: pendingScan.endDate,
            ...(newUrl ? { url: newUrl } : {}),
          });
        }
        return {
          ...m,
          catalogs: newCatalogs,
          products: newCatalogs[0]?.products || pendingScan.products,
          lastUpdated: new Date().toISOString()
        };
      }

      if (newUrl && targetCatalogId) {
        const catIndex = newCatalogs.findIndex(c => c.id === targetCatalogId);
        if (catIndex >= 0) {
          newCatalogs[catIndex] = { ...newCatalogs[catIndex], url: newUrl };
        }
        return { ...m, catalogs: newCatalogs };
      }
      return m;
    }));
  };

  const handleLogoUpdate = (newLogoUrl: string) => {
    if (!activeMarketId) return;
    const targetMarketId = activeMarketId;
    void commitAdminMarketsMutation(prev => prev.map(m => {
      if (m.id === targetMarketId) return { ...m, logoUrl: newLogoUrl };
      return m;
    }));
  };

  const handleAdminClick = () => {
    if (isAdmin) { if(window.confirm("Çıxış etmək istəyirsiniz?")) setIsAdmin(false); }
    else setIsLoginModalOpen(true);
  };

  const handleAddMarket = (newMarket: MarketData) => {
    void commitAdminMarketsMutation(prev => [...prev, newMarket]);
    setActiveMarketId(newMarket.id);
  };

  const handleDeleteMarket = (marketId: string) => {
    void commitAdminMarketsMutation(prev => prev.filter(m => m.id !== marketId));
    if (activeMarketId === marketId) setActiveMarketId(null);
    setMarketToEdit(null);
  };

  const handleUpdateMarket = (updatedMarket: MarketData) => {
    void commitAdminMarketsMutation(prev => prev.map(m => {
      if (m.id === updatedMarket.id) {
        return {
          ...m,
          name: updatedMarket.name,
          url: updatedMarket.url,
          themeColor: updatedMarket.themeColor,
          logoUrl: updatedMarket.logoUrl,
          lastUpdated: new Date().toISOString()
        };
      }
      return m;
    }));
    setMarketToEdit(null);
  };

  const handleDeleteCatalog = (catalogId: string) => {
     if (!activeMarketId) return;
     const targetMarketId = activeMarketId;
     if (window.confirm("Bu kataloqu silmək istədiyinizə əminsiniz?")) {
        void commitAdminMarketsMutation(prev => prev.map(m => {
            if (m.id === targetMarketId) {
              const remainingCatalogs = m.catalogs?.filter(c => c.id !== catalogId) || [];
              return {
                ...m,
                catalogs: remainingCatalogs,
                products: remainingCatalogs[0]?.products || [],
                lastUpdated: new Date().toISOString()
              };
            }
            return m;
        }));
        setActiveCatalogId(null); 
     }
  };

  const handleUpdateProduct = (updatedProduct: DiscountProduct) => {
    if (!productToEdit || !activeMarketId) return;
    const targetMarketId = activeMarketId;
    const editingSnapshot = productToEdit;
    const origName = (editingSnapshot.product.productName || '').trim();
    const origPrice = String(editingSnapshot.product.newPrice ?? '').trim();

    const applyProductEdit = (list: DiscountProduct[]): DiscountProduct[] => {
      const products = [...list];
      if (editingSnapshot.index === -1) {
        products.unshift({
          ...updatedProduct,
          addedAt: typeof updatedProduct.addedAt === 'number' ? updatedProduct.addedAt : Date.now(),
        });
        return products;
      }

      let targetProductIdx = -1;
      if (
        editingSnapshot.index >= 0 &&
        editingSnapshot.index < products.length &&
        (products[editingSnapshot.index].productName || '').trim() === origName &&
        String(products[editingSnapshot.index].newPrice ?? '').trim() === origPrice
      ) {
        targetProductIdx = editingSnapshot.index;
      } else {
        targetProductIdx = products.findIndex(
          p => (p.productName || '').trim() === origName && String(p.newPrice ?? '').trim() === origPrice
        );
        if (targetProductIdx === -1 && origName) {
          targetProductIdx = products.findIndex(p => (p.productName || '').trim() === origName);
        }
      }

      if (targetProductIdx !== -1) {
        products[targetProductIdx] = updatedProduct;
      }
      return products;
    };

    void commitAdminMarketsMutation(prev => prev.map(m => {
      if (m.id !== targetMarketId) return m;
      const newCatalogs = m.catalogs ? [...m.catalogs] : [];
      if (newCatalogs.length === 0) {
        const products = applyProductEdit(m.products || []);
        return { ...m, products, lastUpdated: new Date().toISOString() };
      }
      const catIndex = editingSnapshot.catalogId
        ? newCatalogs.findIndex(c => c.id === editingSnapshot.catalogId)
        : 0;
      const targetIdx = catIndex >= 0 ? catIndex : 0;
      const products = applyProductEdit(newCatalogs[targetIdx].products || []);
      newCatalogs[targetIdx] = {
        ...newCatalogs[targetIdx],
        products,
        lastUpdated: new Date().toISOString()
      };
      return {
        ...m,
        catalogs: newCatalogs,
        products: newCatalogs[0]?.products || [],
        lastUpdated: new Date().toISOString()
      };
    }));
    setProductToEdit(null);
  };
  
  const handleAddProductManually = () => {
      const targetCatalogId = resolvedActiveCatalogId || currentMarket?.catalogs?.[0]?.id;
      setProductToEdit({
          product: { productName: '', oldPrice: '', newPrice: '', discountPercentage: '', category: 'Digər' },
          index: -1,
          catalogId: targetCatalogId || undefined
      });
  };

  const handleEditFromSearch = (product: DiscountProduct, marketId: string) => {
      const upcomingEditId = (product as any)._upcomingCampaignId || (product as any)._dueUpcomingCampaignId;
      if (upcomingEditId) {
          setAdManagerInitialTab('upcoming');
          setAdManagerEditId(upcomingEditId);
          setIsFeaturedAdModalOpen(true);
          return;
      }
      const market = markets.find(m => m.id === marketId);
      if(!market) return;
      if(market.catalogs && market.catalogs.length > 0) {
          for(const cat of market.catalogs) {
              const idx = (cat.products || []).findIndex(p => p.productName === product.productName && p.newPrice === product.newPrice);
              if(idx !== -1) {
                  setActiveMarketId(marketId);
                  setProductToEdit({ product, index: idx, catalogId: cat.id });
                  return;
              }
          }
      }
      const rootIdx = (market.products || []).findIndex(p => p.productName === product.productName && p.newPrice === product.newPrice);
      if (rootIdx !== -1) {
          setActiveMarketId(marketId);
          setProductToEdit({ product, index: rootIdx, catalogId: market.catalogs?.[0]?.id });
      }
  };

  const saveDatabaseConfig = (config: SupabaseConfig) => {
    localStorage.setItem('supabaseConfig', JSON.stringify(config));
    setSupabaseConfig(config);
    window.location.reload(); 
  };

  const handleCompareClick = (targetMarketId: string, productName: string) => {
    setPreviousViewState({ activeMarketId, searchQuery, showFavorites });
    setShowFavorites(false);
    setSearchQuery(productName);
    setDebouncedSearchQuery(productName);
    setActiveMarketId(targetMarketId);
    setViewProduct(null);
    setOpportunityModalIndex(null);
  };

  const handleRestorePreviousView = () => {
      if (previousViewState) {
          setActiveMarketId(previousViewState.activeMarketId);
          setShowFavorites(previousViewState.showFavorites);
          setSearchQuery(previousViewState.searchQuery);
          setDebouncedSearchQuery(previousViewState.searchQuery);
          setPreviousViewState(null);
      } else {
        setSearchQuery('');
        setDebouncedSearchQuery('');
        setActiveMarketId(null);
      }
  };

  const handleResetApp = () => {
    pendingRouteSlugRef.current = null;
    homeScrollYRef.current = 0;
    suspendHomeCaptureRef.current = true;
    setActiveMarketId(null);
    setSelectedCategoryFilter(null);
    setActiveCategoryDropdown(null);
    setSearchQuery('');
    setDebouncedSearchQuery('');
    setMaxPrice('');
    setDebouncedMaxPrice('');
    setShowFavorites(false);
    setShowUpcomingView(false);
    setIsSearching(false);
    searchOriginMarketIdRef.current = null;
    originAutoAlignRef.current = false;
    pendingHydrationAnchorRef.current = null;
    setUpwardHydrateEnabled(false);
    setViewProduct(null);
    setOpportunityModalIndex(null);
    setPreviousViewState(null);
    setSearchReturnState(null);
    preSearchMarketOriginRef.current = null;
    setPreSearchMarketOrigin(null);
    pendingMarketScrollRestoreRef.current = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- MOBILE BROWSER & HARDWARE BACK BUTTON NAVIGATION SUPPORT ---
  const currentDepthRef = useRef<number>(0);
  const isInternalNavRef = useRef<boolean>(false);

  // Dynamic sticky header height measurement uses stickyHeaderRef / stickyHeaderHeight declared above

  const performCategoryScrollAndAnimate = useCallback((
    marketId: string,
    categoryName: string,
    options?: { skipSlideAnim?: boolean }
  ) => {
    const targetId = `category-section-${marketId}-${encodeURIComponent(categoryName)}`;
    const el = document.getElementById(targetId);
    if (!el) return false;

    lastCategoryJumpAnchorRef.current = {
      marketId,
      category: categoryName,
      until: Date.now() + 950,
    };

    const alignToCategory = () => {
      const elNow = document.getElementById(targetId);
      if (!elNow) return;
      const measuredHeader = stickyHeaderRef.current?.getBoundingClientRect().height || stickyHeaderHeight;
      const headerOffset = measuredHeader;
      const targetY = elNow.getBoundingClientRect().top + window.scrollY - headerOffset - 8;
      jumpSettledAtRef.current = Date.now() + 420;
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'auto' });
      scrollVelocityRef.current = { y: window.scrollY, t: performance.now(), vy: 0 };
    };

    alignToCategory();
    requestAnimationFrame(() => {
      if (clickedCategoryRef.current === categoryName) {
        alignToCategory();
        requestAnimationFrame(() => {
          if (clickedCategoryRef.current === categoryName) {
            alignToCategory();
          }
        });
      }
    });

    const detailEl = marketDetailContainerRef.current;
    if (
      !options?.skipSlideAnim &&
      detailEl &&
      typeof detailEl.animate === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      marketDetailAnimRef.current?.cancel();
      marketDetailAnimRef.current = detailEl.animate(
        [
          { opacity: 0.45 },
          { opacity: 1 }
        ],
        {
          duration: 180,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        }
      );
    }
    return true;
  }, [stickyHeaderHeight]);

  const searchTopBarRef = useRef<HTMLDivElement | null>(null);
  const [searchTopBarHeight, setSearchTopBarHeight] = useState<number>(0);

  const [searchMarketToast, setSearchMarketToast] = useState<{
    key: number;
    marketId: string;
    marketName: string;
    logoUrl?: string;
    logoPlaceholder: string;
    themeColor: string;
    message: string;
  } | null>(null);
  const maxReachedSearchMarketIdxRef = useRef<number>(0);
  const shownSearchToastMarketIdsRef = useRef<Set<string>>(new Set());
  const searchToastSettleTimerRef = useRef<number | null>(null);
  const searchToastHideTimerRef = useRef<number | null>(null);
  const lastSearchScrollSampleRef = useRef<{ y: number; t: number }>({ y: 0, t: 0 });
  const pendingSearchToastIdxRef = useRef<number | null>(null);
  const skipToastSessionResetOnReturnRef = useRef<boolean>(false);
  const viewProductRef = useRef(viewProduct);
  viewProductRef.current = viewProduct;

  const isSearchViewActive =
    searchQuery.trim().length >= 2 ||
    debouncedSearchQuery.trim().length >= 2 ||
    debouncedMaxPrice.length > 0;

  const isSearchResultsViewportMode =
    !isLoading && !showFavorites && !showUpcomingView && activeMarketId === null && isSearchViewActive;

  useEffect(() => {
    const updateHeaderHeight = () => {
      if (stickyHeaderRef.current) {
        const h = stickyHeaderRef.current.offsetHeight;
        setStickyHeaderHeight(h);
      }
    };
    updateHeaderHeight();
    const ro = new ResizeObserver(updateHeaderHeight);
    if (stickyHeaderRef.current) ro.observe(stickyHeaderRef.current);
    window.addEventListener('resize', updateHeaderHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
    };
  }, [activeMarketId, isLoading, showFavorites, showUpcomingView, isSearchResultsViewportMode]);

  const isHomeView = !isLoading && activeMarketId === null && !showFavorites && !showUpcomingView && !isSearchViewActive;
  const homeScrollYRef = useRef<number>(0);
  const wasHomeViewRef = useRef<boolean>(false);
  const suspendHomeCaptureRef = useRef<boolean>(false);

  const [displayedHomeProductsCount, setDisplayedHomeProductsCount] = useState<number>(totalHomeProductsCount);
  const displayedHomeCountRef = useRef<number>(totalHomeProductsCount);
  const hasHomeCountBaselineRef = useRef<boolean>(totalHomeProductsCount > 0);

  useEffect(() => {
    if (isLoading) {
      hasHomeCountBaselineRef.current = false;
      return;
    }
    if (!isHomeView) return;

    const target = totalHomeProductsCount;
    const start = displayedHomeCountRef.current;

    // First real load from empty placeholder (no cached localStorage): snap immediately without 0 -> N animation
    if (!hasHomeCountBaselineRef.current) {
      hasHomeCountBaselineRef.current = true;
      if (start !== target) {
        displayedHomeCountRef.current = target;
        setDisplayedHomeProductsCount(target);
      }
      return;
    }

    // If count didn't change at all, do not run any animation
    if (start === target) return;

    const diff = Math.abs(target - start);
    const duration = diff === 1 ? 150 : Math.min(1150, Math.max(320, diff * 55));

    let rafId = 0;
    const startTimer = window.setTimeout(() => {
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = diff <= 25
          ? 1 - Math.pow(1 - progress, 1.5)
          : 1 - Math.pow(1 - progress, 2.6);

        const nextVal = progress >= 1
          ? target
          : Math.round(start + (target - start) * eased);

        if (nextVal !== displayedHomeCountRef.current) {
          displayedHomeCountRef.current = nextVal;
          setDisplayedHomeProductsCount(nextVal);
        }

        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        }
      };

      rafId = requestAnimationFrame(step);
    }, 120);

    return () => {
      window.clearTimeout(startTimer);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [totalHomeProductsCount, isLoading, isHomeView]);

  const captureHomeScrollBeforeLeave = () => {
    if (!isLoading && activeMarketId === null && !showFavorites && !showUpcomingView && !isSearchViewActive) {
      homeScrollYRef.current = window.scrollY;
      suspendHomeCaptureRef.current = true;
    }
  };

  useLayoutEffect(() => {
    const pending = pendingMarketScrollRestoreRef.current;
    if (!pending || activeMarketId !== pending.marketId || isSearchViewActive) return;
    pendingMarketScrollRestoreRef.current = null;
    const targetY = pending.scrollY || 0;
    scrollVelocityRef.current = { y: targetY, t: performance.now(), vy: 0 };
    jumpSettledAtRef.current = Date.now() + 750;
    upwardCooldownUntilRef.current = Date.now() + 750;
    window.scrollTo({ top: targetY, behavior: 'auto' });
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
      r2 = requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    });
    return () => {
      cancelAnimationFrame(r1);
      if (r2) cancelAnimationFrame(r2);
    };
  }, [activeMarketId, isSearchViewActive]);

  useLayoutEffect(() => {
    let r1 = 0;
    let r2 = 0;
    if (isHomeView && !wasHomeViewRef.current) {
      const targetY = homeScrollYRef.current || 0;
      suspendHomeCaptureRef.current = true;
      window.scrollTo({ top: targetY, behavior: 'auto' });
      r1 = requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
        r2 = requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, behavior: 'auto' });
          suspendHomeCaptureRef.current = false;
        });
      });
    } else if (isHomeView) {
      suspendHomeCaptureRef.current = false;
    }
    wasHomeViewRef.current = isHomeView;
    return () => {
      if (r1) cancelAnimationFrame(r1);
      if (r2) cancelAnimationFrame(r2);
    };
  }, [isHomeView]);

  useEffect(() => {
    if (!isHomeView) return;
    const onHomeScroll = () => {
      if (suspendHomeCaptureRef.current) return;
      homeScrollYRef.current = window.scrollY;
    };
    window.addEventListener('scroll', onHomeScroll, { passive: true });
    return () => window.removeEventListener('scroll', onHomeScroll);
  }, [isHomeView]);

  useEffect(() => {
    if (!isSearchViewActive || activeMarketId !== null || showFavorites) {
      setSearchTopBarHeight(0);
      return;
    }
    const updateSearchTopBarHeight = () => {
      if (searchTopBarRef.current) {
        const h = searchTopBarRef.current.offsetHeight;
        setSearchTopBarHeight(h > 0 ? h : 0);
      } else {
        setSearchTopBarHeight(0);
      }
    };
    updateSearchTopBarHeight();
    const ro = new ResizeObserver(updateSearchTopBarHeight);
    if (searchTopBarRef.current) ro.observe(searchTopBarRef.current);
    window.addEventListener('resize', updateSearchTopBarHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSearchTopBarHeight);
    };
  }, [isSearchViewActive, activeMarketId, showFavorites, filteredMarketData.length, debouncedSearchQuery]);


  const INITIAL_SEARCH_REVEAL = 9;
  const AUTO_SEARCH_REVEAL_TARGET = 27;
  const SEARCH_REVEAL_STEP = 15;

  const searchRevealKey = `${debouncedSearchQuery.trim()}|${debouncedMaxPrice.trim()}`;
  const searchOriginMarketIdRef = useRef<string | null>(null);
  const originAutoAlignRef = useRef<boolean>(false);
  const originLandingScrollYRef = useRef<number>(0);
  const [upwardHydrateEnabled, setUpwardHydrateEnabled] = useState<boolean>(false);
  const [hydratedDeferredState, setHydratedDeferredState] = useState<{ key: string; ids: Record<string, true> }>({
    key: '',
    ids: {}
  });
  const effectiveHydratedDeferredIds: Record<string, true> =
    hydratedDeferredState.key === searchRevealKey ? hydratedDeferredState.ids : {};
  const pendingHydrationAnchorRef = useRef<{
    sections: Array<{ marketId: string; beforeHeight: number; aboveViewportAnchor: boolean }>;
    supportsOverflowAnchor: boolean;
  } | null>(null);

  const [searchRevealState, setSearchRevealState] = useState<{ key: string; limit: number }>({
    key: '',
    limit: INITIAL_SEARCH_REVEAL
  });
  const effectiveSearchRevealLimit =
    searchRevealState.key === searchRevealKey ? searchRevealState.limit : INITIAL_SEARCH_REVEAL;

  const searchFloorMarketIdx = useMemo(() => {
    if (!isSearchResultsViewportMode || filteredMarketData.length === 0) return 0;
    const originId = searchOriginMarketIdRef.current;
    if (originId) {
      const idx = filteredMarketData.findIndex(m => m.id === originId);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [isSearchResultsViewportMode, filteredMarketData, searchRevealKey]);

  const totalSearchResultsCount = useMemo(
    () => filteredMarketData.reduce((sum, m) => sum + m.filteredProducts.length, 0),
    [filteredMarketData]
  );

  const displayedFromStartCount = useMemo(() => {
    if (searchFloorMarketIdx <= 0) return totalSearchResultsCount;
    let sum = 0;
    for (let i = searchFloorMarketIdx; i < filteredMarketData.length; i++) {
      sum += filteredMarketData[i].filteredProducts.length;
    }
    return sum;
  }, [filteredMarketData, searchFloorMarketIdx, totalSearchResultsCount]);

  const handleChangeProductViewMode = useCallback((nextMode: 'grid' | 'two') => {
    if (nextMode === productViewMode) return;

    if (window.scrollY > 4) {
      const headerBottom = activeMarketId
        ? (stickyHeaderRef.current?.getBoundingClientRect().bottom ?? stickyHeaderHeight)
        : (searchTopBarRef.current?.getBoundingClientRect().bottom ?? stickyHeaderHeight);
      const probeLine = headerBottom + 12;
      const attr: 'data-ordered-idx' | 'data-search-card-key' = activeMarketId
        ? 'data-ordered-idx'
        : 'data-search-card-key';

      const candidates = Array.from(document.querySelectorAll<HTMLElement>(`[${attr}]`));
      let bestEl: HTMLElement | null = null;
      let bestScore = Infinity;

      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.height <= 0 || rect.bottom < headerBottom - 20) continue;
        const dist = rect.top >= headerBottom - 16
          ? Math.abs(rect.top - probeLine)
          : Math.abs(rect.bottom - probeLine) + 200;
        if (dist < bestScore) {
          bestScore = dist;
          bestEl = el;
        }
      }

      const value = bestEl?.getAttribute(attr);
      if (bestEl && value !== null) {
        pendingViewModeAnchorRef.current = {
          attr,
          value,
          beforeTop: bestEl.getBoundingClientRect().top,
        };

        // Ensure enough products exist below the anchored card when compacting 2-col -> 3-col
        if (nextMode === 'grid') {
          if (attr === 'data-ordered-idx') {
            const anchorIdx = Number(value);
            if (!Number.isNaN(anchorIdx)) {
              const minNeeded = anchorIdx + 30;
              setVisibleDetailCount(prev => (prev < minNeeded ? minNeeded : prev));
            }
          } else {
            const bestDomIdx = candidates.indexOf(bestEl);
            if (bestDomIdx >= 0 && bestDomIdx + 24 > effectiveSearchRevealLimit && effectiveSearchRevealLimit < displayedFromStartCount) {
              setSearchRevealState({
                key: searchRevealKey,
                limit: Math.min(displayedFromStartCount, bestDomIdx + 24),
              });
            }
          }
        }
      } else {
        pendingViewModeAnchorRef.current = null;
      }
    } else {
      pendingViewModeAnchorRef.current = null;
    }

    setProductViewMode(nextMode);
  }, [
    productViewMode,
    activeMarketId,
    stickyHeaderHeight,
    effectiveSearchRevealLimit,
    displayedFromStartCount,
    searchRevealKey,
  ]);

  useLayoutEffect(() => {
    if (viewModeAlignCleanupRef.current) {
      viewModeAlignCleanupRef.current();
      viewModeAlignCleanupRef.current = null;
    }

    const anchor = pendingViewModeAnchorRef.current;
    if (!anchor) return;
    pendingViewModeAnchorRef.current = null;

    const findTargetEl = () => {
      const allEls = Array.from(document.querySelectorAll<HTMLElement>(`[${anchor.attr}]`));
      return allEls.find(el => el.getAttribute(anchor.attr) === anchor.value) || null;
    };

    const alignToAnchor = () => {
      const el = findTargetEl();
      if (!el) return;
      const afterTop = el.getBoundingClientRect().top;
      const delta = afterTop - anchor.beforeTop;
      if (Math.abs(delta) > 1) {
        window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'auto' });
      }
      scrollVelocityRef.current = { y: window.scrollY, t: performance.now(), vy: 0 };
    };

    const prevDocOverflowAnchor = document.documentElement.style.overflowAnchor;
    document.documentElement.style.overflowAnchor = 'none';

    jumpSettledAtRef.current = Date.now() + 550;
    upwardCooldownUntilRef.current = Date.now() + 550;

    alignToAnchor();

    let cancelled = false;
    let userScrolled = false;
    let raf1 = 0;
    let raf2 = 0;

    const markUserScrolled = () => {
      userScrolled = true;
    };

    window.addEventListener('wheel', markUserScrolled, { passive: true, once: true });
    window.addEventListener('touchmove', markUserScrolled, { passive: true, once: true });

    const cleanup = () => {
      if (cancelled) return;
      cancelled = true;
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      window.removeEventListener('wheel', markUserScrolled);
      window.removeEventListener('touchmove', markUserScrolled);
      document.documentElement.style.overflowAnchor = prevDocOverflowAnchor;
    };

    viewModeAlignCleanupRef.current = cleanup;

    raf1 = requestAnimationFrame(() => {
      if (cancelled || userScrolled) {
        cleanup();
        return;
      }
      alignToAnchor();
      raf2 = requestAnimationFrame(() => {
        if (!cancelled && !userScrolled) {
          alignToAnchor();
        }
        cleanup();
      });
    });

    return cleanup;
  }, [productViewMode]);

  const [activeSearchMarketId, setActiveSearchMarketId] = useState<string | null>(null);
  const searchChipsRowRef = useRef<HTMLDivElement | null>(null);
  const searchListScrollRef = useRef<HTMLDivElement | null>(null);
  const searchListAnimRef = useRef<Animation | null>(null);
  const searchLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const pendingSearchJumpIdxRef = useRef<number | null>(null);
  const pendingSearchJumpAnimateRef = useRef<boolean>(true);
  const programmaticSearchScrollUntilRef = useRef<number>(0);
  const searchSlideScrollRafRef = useRef<number | null>(null);
  const searchSwipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const searchWheelCooldownRef = useRef<number>(0);
  const lastCenteredChipsSessionRef = useRef<string>('');

  const [showScrollToTop, setShowScrollToTop] = useState(false);

  useEffect(() => {
    if (isLoading) {
      setShowScrollToTop(false);
      return;
    }
    const updateWindowScrollTop = () => {
      const isSlicedMarket = Boolean(activeMarketId) && !showFavorites && detailStartOffset > 0;
      setShowScrollToTop(window.scrollY > 260 || isSlicedMarket);
    };
    updateWindowScrollTop();
    window.addEventListener('scroll', updateWindowScrollTop, { passive: true });
    return () => window.removeEventListener('scroll', updateWindowScrollTop);
  }, [isLoading, isSearchResultsViewportMode, activeMarketId, showFavorites, detailStartOffset]);

  const handleScrollToTop = () => {
    setIsMarketSwitcherOpen(false);
    setActiveCategoryDropdown(null);
    setScrolledCategoryInfo(null);
    if (activeMarketId && !showFavorites && detailStartOffset > 0) {
      jumpToFirstProductInMarket();
      return;
    }
    isScrollingToTopRef.current = true;
    if (scrollToTopSafetyTimerRef.current !== null) {
      window.clearTimeout(scrollToTopSafetyTimerRef.current);
    }
    scrollToTopSafetyTimerRef.current = window.setTimeout(() => {
      isScrollingToTopRef.current = false;
      scrollToTopSafetyTimerRef.current = null;
    }, 1400);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!isSearchViewActive || activeMarketId !== null || showFavorites || filteredMarketData.length === 0) {
      setActiveSearchMarketId(null);
      return;
    }
    setActiveSearchMarketId(prev => {
      if (originAutoAlignRef.current && searchFloorMarketIdx > 0) {
        return filteredMarketData[searchFloorMarketIdx]?.id || filteredMarketData[0].id;
      }
      if (prev && filteredMarketData.some(m => m.id === prev)) return prev;
      return filteredMarketData[searchFloorMarketIdx]?.id || filteredMarketData[0].id;
    });
  }, [isSearchViewActive, activeMarketId, showFavorites, filteredMarketData, searchFloorMarketIdx]);

  useLayoutEffect(() => {
    if (!isSearchResultsViewportMode || filteredMarketData.length === 0 || !searchChipsRowRef.current) {
      if (!isSearchResultsViewportMode) {
        lastCenteredChipsSessionRef.current = '';
      }
      return;
    }
    const targetChipId =
      (originAutoAlignRef.current ? filteredMarketData[searchFloorMarketIdx]?.id : activeSearchMarketId) ||
      filteredMarketData[searchFloorMarketIdx]?.id ||
      filteredMarketData[0]?.id;
    if (!targetChipId) return;
    const row = searchChipsRowRef.current;
    const chipEl = row.querySelector<HTMLElement>(`[data-search-chip-id="${targetChipId}"]`);
    if (chipEl) {
      const targetLeft = Math.max(0, chipEl.offsetLeft - row.clientWidth / 2 + chipEl.clientWidth / 2);
      const isInitialCentering = lastCenteredChipsSessionRef.current !== searchRevealKey;
      lastCenteredChipsSessionRef.current = searchRevealKey;
      row.scrollTo({ left: targetLeft, behavior: isInitialCentering ? 'auto' : 'smooth' });
    }
  }, [isSearchResultsViewportMode, activeSearchMarketId, searchFloorMarketIdx, filteredMarketData, searchRevealKey]);

  const performSearchMarketScroll = useCallback((idx: number, options?: { animate?: boolean }) => {
    if (idx < 0 || idx >= filteredMarketData.length) return;
    const shouldAnimate = options?.animate !== false;
    const targetMarket = filteredMarketData[idx];
    const listEl = searchListScrollRef.current;

    programmaticSearchScrollUntilRef.current = Date.now() + 260;

    if (searchToastSettleTimerRef.current !== null) {
      window.clearTimeout(searchToastSettleTimerRef.current);
      searchToastSettleTimerRef.current = null;
    }
    pendingSearchToastIdxRef.current = null;
    maxReachedSearchMarketIdxRef.current = Math.max(maxReachedSearchMarketIdxRef.current, idx);
    for (let i = 0; i <= idx; i++) {
      const m = filteredMarketData[i];
      if (m) shownSearchToastMarketIdsRef.current.add(m.id);
    }

    if (idx === 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else if (listEl) {
      const sec = listEl.querySelector(`[data-search-market-section="${targetMarket.id}"]`) as HTMLElement | null;
      if (sec) {
        const headerBottom = searchTopBarRef.current?.getBoundingClientRect().bottom ?? stickyHeaderHeight;
        const compactHeader = sec.querySelector('[data-search-compact-header="true"]') as HTMLElement | null;
        const targetTop = Math.max(
          0,
          window.scrollY + sec.getBoundingClientRect().top - headerBottom + (compactHeader ? compactHeader.offsetHeight : 0)
        );
        window.scrollTo({ top: targetTop, behavior: 'auto' });
      }
    }
    lastSearchScrollSampleRef.current = { y: window.scrollY, t: performance.now() };

    if (
      shouldAnimate &&
      listEl &&
      typeof listEl.animate === 'function' &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      searchListAnimRef.current?.cancel();
      searchListAnimRef.current = listEl.animate(
        [
          { opacity: 0.28, transform: 'translate3d(0, 18px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        {
          duration: 240,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
        }
      );
    }

    setActiveSearchMarketId(targetMarket.id);
  }, [filteredMarketData, stickyHeaderHeight]);

  // Land viewport directly on the origin market's section synchronously before first paint (normal search flow)
  useLayoutEffect(() => {
    if (!isSearchResultsViewportMode || filteredMarketData.length === 0) return;
    if (!originAutoAlignRef.current || skipSearchScrollResetRef.current) return;

    const targetIdx = searchFloorMarketIdx;
    const targetMarket = filteredMarketData[targetIdx];
    const listEl = searchListScrollRef.current;

    if (targetIdx <= 0 || !targetMarket || !listEl) {
      originLandingScrollYRef.current = 0;
      programmaticSearchScrollUntilRef.current = Date.now() + 320;
      window.scrollTo({ top: 0, behavior: 'auto' });
      lastSearchScrollSampleRef.current = { y: 0, t: performance.now() };
      return;
    }

    const sec = listEl.querySelector(`[data-search-market-section="${targetMarket.id}"]`) as HTMLElement | null;
    if (!sec) return;

    const stickyH = stickyHeaderRef.current?.offsetHeight || stickyHeaderHeight;
    const topBarH = searchTopBarRef.current?.offsetHeight || 0;
    const headerBottom = stickyH + topBarH;
    const compactHeader = sec.querySelector('[data-search-compact-header="true"]') as HTMLElement | null;
    const targetTop = Math.max(
      0,
      window.scrollY + sec.getBoundingClientRect().top - headerBottom + (compactHeader ? compactHeader.offsetHeight : 0)
    );

    programmaticSearchScrollUntilRef.current = Date.now() + 120;
    window.scrollTo({ top: targetTop, behavior: 'auto' });
    originLandingScrollYRef.current = window.scrollY;
    lastSearchScrollSampleRef.current = { y: window.scrollY, t: performance.now() };
    maxReachedSearchMarketIdxRef.current = targetIdx;
    for (let i = 0; i <= targetIdx; i++) {
      const m = filteredMarketData[i];
      if (m) shownSearchToastMarketIdsRef.current.add(m.id);
    }
    setActiveSearchMarketId(targetMarket.id);
  }, [isSearchResultsViewportMode, searchFloorMarketIdx, filteredMarketData, searchRevealKey, stickyHeaderHeight]);

  // Compensate scroll only as a fallback when CSS overflow-anchor is unsupported (e.g. Safari)
  useLayoutEffect(() => {
    const anchor = pendingHydrationAnchorRef.current;
    if (!anchor) return;
    pendingHydrationAnchorRef.current = null;

    if (!anchor.supportsOverflowAnchor) {
      let deltaH = 0;
      for (const secInfo of anchor.sections) {
        if (!secInfo.aboveViewportAnchor) continue;
        const el = document.querySelector<HTMLElement>(`[data-search-market-section="${secInfo.marketId}"]`);
        if (el) {
          deltaH += el.getBoundingClientRect().height - secInfo.beforeHeight;
        }
      }
      if (Math.abs(deltaH) > 2) {
        window.scrollTo({ top: Math.max(0, window.scrollY + deltaH), behavior: 'auto' });
      }
    }
    lastSearchScrollSampleRef.current = { y: window.scrollY, t: performance.now() };
  }, [hydratedDeferredState]);

  // Hydrate deferred markets above origin only after user scrolls upward toward them (zero upfront background downloads)
  useEffect(() => {
    if (!isSearchResultsViewportMode || !upwardHydrateEnabled || searchFloorMarketIdx <= 0) return;
    const listEl = searchListScrollRef.current;
    if (!listEl) return;

    const deferredIndices = new Map<string, number>();
    for (let i = 0; i < searchFloorMarketIdx; i++) {
      const m = filteredMarketData[i];
      if (m && !effectiveHydratedDeferredIds[m.id]) {
        deferredIndices.set(m.id, i);
      }
    }
    if (deferredIndices.size === 0) return;

    const hydrateBatch = (marketIdsToHydrate: string[]) => {
      if (marketIdsToHydrate.length === 0) return;
      const supportsOverflowAnchor =
        typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('overflow-anchor', 'auto');
      const sections: Array<{ marketId: string; beforeHeight: number; aboveViewportAnchor: boolean }> = [];
      const viewportThreshold = window.innerHeight * 0.4;
      for (const id of marketIdsToHydrate) {
        const secEl = listEl.querySelector<HTMLElement>(`[data-search-market-section="${id}"]`);
        if (secEl) {
          const rect = secEl.getBoundingClientRect();
          sections.push({
            marketId: id,
            beforeHeight: rect.height,
            aboveViewportAnchor: rect.top < viewportThreshold,
          });
        }
      }
      pendingHydrationAnchorRef.current = {
        sections,
        supportsOverflowAnchor,
      };
      setHydratedDeferredState(prev => {
        const nextIds = prev.key === searchRevealKey ? { ...prev.ids } : {};
        let changed = false;
        for (const id of marketIdsToHydrate) {
          if (!nextIds[id]) {
            nextIds[id] = true;
            changed = true;
          }
        }
        return changed ? { key: searchRevealKey, ids: nextIds } : prev;
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const toHydrate: string[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const secId = (entry.target as HTMLElement).getAttribute('data-search-market-section');
          if (secId && deferredIndices.has(secId)) {
            toHydrate.push(secId);
            observer.unobserve(entry.target);
          }
        }
        if (toHydrate.length > 0) {
          hydrateBatch(toHydrate);
        }
      },
      { rootMargin: '600px 0px' }
    );

    deferredIndices.forEach((_, mId) => {
      const el = listEl.querySelector(`[data-search-market-section="${mId}"]`);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [
    isSearchResultsViewportMode,
    upwardHydrateEnabled,
    searchFloorMarketIdx,
    filteredMarketData,
    effectiveHydratedDeferredIds,
    searchRevealKey
  ]);

  const scrollToSearchMarketIndex = useCallback((idx: number, options?: { animate?: boolean }) => {
    if (idx < 0 || idx >= filteredMarketData.length) return;
    originAutoAlignRef.current = false;
    pendingHydrationAnchorRef.current = null;
    const shouldAnimate = options?.animate !== false;
    const targetMarket = filteredMarketData[idx];

    if (idx < searchFloorMarketIdx) {
      setUpwardHydrateEnabled(true);
      if (!effectiveHydratedDeferredIds[targetMarket.id]) {
        pendingSearchJumpIdxRef.current = idx;
        pendingSearchJumpAnimateRef.current = shouldAnimate;
        programmaticSearchScrollUntilRef.current = Date.now() + 360;
        setHydratedDeferredState(prev => ({
          key: searchRevealKey,
          ids: {
            ...(prev.key === searchRevealKey ? prev.ids : {}),
            [targetMarket.id]: true
          }
        }));
        setActiveSearchMarketId(targetMarket.id);
        return;
      }
      performSearchMarketScroll(idx, { animate: shouldAnimate });
      return;
    }

    let neededLimit = 0;
    for (let i = searchFloorMarketIdx; i < idx; i++) {
      neededLimit += filteredMarketData[i].filteredProducts.length;
    }
    neededLimit += Math.min(SEARCH_REVEAL_STEP, targetMarket.filteredProducts.length);

    if (neededLimit > effectiveSearchRevealLimit) {
      pendingSearchJumpIdxRef.current = idx;
      pendingSearchJumpAnimateRef.current = shouldAnimate;
      programmaticSearchScrollUntilRef.current = Date.now() + 360;
      setSearchRevealState({ key: searchRevealKey, limit: neededLimit });
      setActiveSearchMarketId(targetMarket.id);
      return;
    }

    performSearchMarketScroll(idx, { animate: shouldAnimate });
  }, [
    filteredMarketData,
    searchFloorMarketIdx,
    effectiveHydratedDeferredIds,
    effectiveSearchRevealLimit,
    searchRevealKey,
    performSearchMarketScroll
  ]);

  useLayoutEffect(() => {
    const pendingIdx = pendingSearchJumpIdxRef.current;
    if (pendingIdx === null) return;
    pendingSearchJumpIdxRef.current = null;
    const shouldAnimate = pendingSearchJumpAnimateRef.current;
    pendingSearchJumpAnimateRef.current = true;
    performSearchMarketScroll(pendingIdx, { animate: shouldAnimate });
  }, [hydratedDeferredState, effectiveSearchRevealLimit, filteredMarketData, performSearchMarketScroll]);

  // Progressive initial reveal (lightweight small batches so search opens instantly without CPU spike)
  useEffect(() => {
    if (!isSearchResultsViewportMode || displayedFromStartCount === 0) return;
    const autoTarget = Math.min(displayedFromStartCount, AUTO_SEARCH_REVEAL_TARGET);
    if (effectiveSearchRevealLimit >= autoTarget) return;

    const timer = window.setTimeout(() => {
      setSearchRevealState(prev => {
        const current = prev.key === searchRevealKey ? prev.limit : INITIAL_SEARCH_REVEAL;
        if (current >= autoTarget) return prev;
        return {
          key: searchRevealKey,
          limit: Math.min(autoTarget, current + 9)
        };
      });
    }, 95);

    return () => window.clearTimeout(timer);
  }, [isSearchResultsViewportMode, searchRevealKey, effectiveSearchRevealLimit, displayedFromStartCount]);

  // Progressive bottom-scroll reveal triggered by the spinning-cart sentinel beneath the products
  useEffect(() => {
    if (!isSearchResultsViewportMode || displayedFromStartCount === 0) return;
    const autoTarget = Math.min(displayedFromStartCount, AUTO_SEARCH_REVEAL_TARGET);
    if (effectiveSearchRevealLimit < autoTarget) return;
    if (effectiveSearchRevealLimit >= displayedFromStartCount) return;

    const sentinel = searchLoadMoreRef.current;
    if (!sentinel) return;

    let loadTimer: number | null = null;
    const scheduleNextBatch = () => {
      if (loadTimer !== null) return;
      loadTimer = window.setTimeout(() => {
        loadTimer = null;
        setSearchRevealState(prev => {
          const current = prev.key === searchRevealKey ? prev.limit : INITIAL_SEARCH_REVEAL;
          if (current >= displayedFromStartCount) return prev;
          return {
            key: searchRevealKey,
            limit: Math.min(displayedFromStartCount, current + SEARCH_REVEAL_STEP)
          };
        });
      }, 110);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          scheduleNextBatch();
        }
      },
      { rootMargin: '180px 0px' }
    );
    observer.observe(sentinel);

    return () => {
      observer.disconnect();
      if (loadTimer !== null) window.clearTimeout(loadTimer);
    };
  }, [isSearchResultsViewportMode, searchRevealKey, effectiveSearchRevealLimit, displayedFromStartCount]);

  // Reset market transition toast session when search query/filter changes or search view closes
  useEffect(() => {
    if (searchToastSettleTimerRef.current !== null) {
      window.clearTimeout(searchToastSettleTimerRef.current);
      searchToastSettleTimerRef.current = null;
    }
    pendingSearchToastIdxRef.current = null;

    if (!isSearchResultsViewportMode) {
      if (searchToastHideTimerRef.current !== null) {
        window.clearTimeout(searchToastHideTimerRef.current);
        searchToastHideTimerRef.current = null;
      }
      setSearchMarketToast(null);
      if (!isSearchViewActive && !searchReturnStateRef.current) {
        maxReachedSearchMarketIdxRef.current = 0;
        shownSearchToastMarketIdsRef.current.clear();
      }
      return;
    }

    if (skipToastSessionResetOnReturnRef.current) {
      skipToastSessionResetOnReturnRef.current = false;
      return;
    }

    if (searchToastHideTimerRef.current !== null) {
      window.clearTimeout(searchToastHideTimerRef.current);
      searchToastHideTimerRef.current = null;
    }
    setSearchMarketToast(null);
    maxReachedSearchMarketIdxRef.current = searchFloorMarketIdx;
    shownSearchToastMarketIdsRef.current.clear();
    for (let i = 0; i <= searchFloorMarketIdx; i++) {
      const m = filteredMarketData[i];
      if (m) shownSearchToastMarketIdsRef.current.add(m.id);
    }
    lastSearchScrollSampleRef.current = { y: window.scrollY, t: performance.now() };
  }, [isSearchResultsViewportMode, isSearchViewActive, searchRevealKey]);

  useEffect(() => {
    if (viewProduct) {
      if (searchToastSettleTimerRef.current !== null) {
        window.clearTimeout(searchToastSettleTimerRef.current);
        searchToastSettleTimerRef.current = null;
      }
      if (searchToastHideTimerRef.current !== null) {
        window.clearTimeout(searchToastHideTimerRef.current);
        searchToastHideTimerRef.current = null;
      }
      pendingSearchToastIdxRef.current = null;
      setSearchMarketToast(null);
    }
  }, [viewProduct]);

  // Sync active market tab & trigger one-time forward-only transition toast while scrolling search results
  useEffect(() => {
    if (!isSearchResultsViewportMode || filteredMarketData.length === 0) return;

    const resolveVisibleMarketId = (): string | null => {
      const fallbackTopMarketId =
        originAutoAlignRef.current && searchFloorMarketIdx > 0
          ? (filteredMarketData[searchFloorMarketIdx]?.id || filteredMarketData[0]?.id || null)
          : (filteredMarketData[0]?.id || null);
      const topPos = window.scrollY;
      if (topPos <= 10) {
        return fallbackTopMarketId;
      }
      const listEl = searchListScrollRef.current;
      if (!listEl) return fallbackTopMarketId;
      const headerBottom = searchTopBarRef.current?.getBoundingClientRect().bottom ?? stickyHeaderHeight;
      const viewportBottom = window.innerHeight;
      const sections = Array.from(listEl.querySelectorAll('[data-search-market-section]')) as HTMLElement[];

      // Primary check: transition to the next market as soon as none of the previous market's product images are visible
      for (const sec of sections) {
        const secId = sec.getAttribute('data-search-market-section');
        if (!secId) continue;
        const secRect = sec.getBoundingClientRect();
        if (secRect.bottom <= headerBottom + 6) continue;
        if (secRect.top >= viewportBottom) break;

        const imgNodes = sec.querySelectorAll('[data-search-product-image="true"]');
        if (imgNodes.length > 0) {
          let hasVisibleProductImage = false;
          for (let i = 0; i < imgNodes.length; i++) {
            const imgRect = (imgNodes[i] as HTMLElement).getBoundingClientRect();
            if (imgRect.height > 0 && imgRect.bottom > headerBottom + 6 && imgRect.top < viewportBottom) {
              hasVisibleProductImage = true;
              break;
            }
          }
          if (hasVisibleProductImage) {
            return secId;
          }
        }
      }

      // Fallback when scrolled past the final market's images or deferred skeleton sections
      let fallbackId = fallbackTopMarketId;
      for (const sec of sections) {
        const compactHeader = sec.querySelector('[data-search-compact-header="true"]') as HTMLElement | null;
        const triggerTop = sec.getBoundingClientRect().top + (compactHeader ? compactHeader.offsetHeight : 0) - 24;
        if (triggerTop <= headerBottom) {
          const secId = sec.getAttribute('data-search-market-section');
          if (secId) fallbackId = secId;
        } else {
          break;
        }
      }
      return fallbackId;
    };

    const clearPendingToastTimer = () => {
      if (searchToastSettleTimerRef.current !== null) {
        window.clearTimeout(searchToastSettleTimerRef.current);
        searchToastSettleTimerRef.current = null;
      }
      pendingSearchToastIdxRef.current = null;
    };

    const scheduleSettledMarketToast = (candidateIdx: number) => {
      clearPendingToastTimer();
      pendingSearchToastIdxRef.current = candidateIdx;
      searchToastSettleTimerRef.current = window.setTimeout(() => {
        searchToastSettleTimerRef.current = null;
        pendingSearchToastIdxRef.current = null;
        if (viewProductRef.current) return;

        const liveId = resolveVisibleMarketId();
        if (!liveId) return;
        const liveIdx = filteredMarketData.findIndex(m => m.id === liveId);
        if (liveIdx <= 0) return;

        // Show ONLY once on forward progression; never show if already reached/shown before
        if (
          liveIdx <= maxReachedSearchMarketIdxRef.current ||
          shownSearchToastMarketIdsRef.current.has(liveId)
        ) {
          return;
        }

        const liveMarket = filteredMarketData[liveIdx];
        if (!liveMarket) return;

        // Lock all indices up to liveIdx so going backwards and back down never re-triggers
        maxReachedSearchMarketIdxRef.current = liveIdx;
        for (let i = 0; i <= liveIdx; i++) {
          const m = filteredMarketData[i];
          if (m) shownSearchToastMarketIdsRef.current.add(m.id);
        }

        if (liveMarket.filteredProducts.length < 4) {
          return;
        }

        if (searchToastHideTimerRef.current !== null) {
          window.clearTimeout(searchToastHideTimerRef.current);
          searchToastHideTimerRef.current = null;
        }

        setSearchMarketToast({
          key: Date.now(),
          marketId: liveMarket.id,
          marketName: liveMarket.name,
          logoUrl: liveMarket.logoUrl,
          logoPlaceholder: liveMarket.logoPlaceholder,
          themeColor: liveMarket.themeColor,
          message: formatSwitchedToMarketMessage(liveMarket.name),
        });

        searchToastHideTimerRef.current = window.setTimeout(() => {
          searchToastHideTimerRef.current = null;
          setSearchMarketToast(null);
        }, 1750);
      }, 150);
    };

    const onSearchWindowScroll = () => {
      if (searchSlideScrollRafRef.current !== null) return;
      searchSlideScrollRafRef.current = requestAnimationFrame(() => {
        searchSlideScrollRafRef.current = null;
        if (Date.now() < programmaticSearchScrollUntilRef.current) {
          lastSearchScrollSampleRef.current = { y: window.scrollY, t: performance.now() };
          clearPendingToastTimer();
          return;
        }

        const now = performance.now();
        const currY = window.scrollY;
        const prevSample = lastSearchScrollSampleRef.current;
        const dtMs = Math.max(8, now - prevSample.t);
        const dy = currY - prevSample.y;
        const vyPxPerSec = (dy / dtMs) * 1000;
        lastSearchScrollSampleRef.current = { y: currY, t: now };

        if (searchFloorMarketIdx > 0 && currY < originLandingScrollYRef.current - 2) {
          setUpwardHydrateEnabled(prev => (prev ? prev : true));
        }
        if (originAutoAlignRef.current && Math.abs(currY - originLandingScrollYRef.current) > 8) {
          originAutoAlignRef.current = false;
        }

        const currentId = resolveVisibleMarketId();
        if (currentId) {
          setActiveSearchMarketId(prev => (prev === currentId ? prev : currentId));
        }

        if (!currentId || currY <= 10 || dy < -2) {
          // Scrolling backwards (upward) or back at the top: never show toast
          clearPendingToastTimer();
          return;
        }

        const currentIdx = filteredMarketData.findIndex(m => m.id === currentId);
        if (
          currentIdx <= 0 ||
          currentIdx <= maxReachedSearchMarketIdxRef.current ||
          shownSearchToastMarketIdsRef.current.has(currentId)
        ) {
          clearPendingToastTimer();
          return;
        }

        const isFastFling = vyPxPerSec > 2100;
        if (isFastFling || pendingSearchToastIdxRef.current !== currentIdx) {
          // During a fast fling or when crossing into a new market, reset settle timer so intermediate markets are skipped cleanly
          scheduleSettledMarketToast(currentIdx);
        }
      });
    };

    window.addEventListener('scroll', onSearchWindowScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onSearchWindowScroll);
      if (searchSlideScrollRafRef.current !== null) {
        cancelAnimationFrame(searchSlideScrollRafRef.current);
        searchSlideScrollRafRef.current = null;
      }
      clearPendingToastTimer();
    };
  }, [isSearchResultsViewportMode, filteredMarketData, searchFloorMarketIdx, stickyHeaderHeight]);

  // Reset vertical scroll position whenever search query changes (unless auto-aligning to origin market)
  useEffect(() => {
    if (skipSearchScrollResetRef.current) {
      skipSearchScrollResetRef.current = false;
      return;
    }
    if (isSearchResultsViewportMode && !originAutoAlignRef.current) {
      programmaticSearchScrollUntilRef.current = Date.now() + 380;
      lastSearchScrollSampleRef.current = { y: 0, t: performance.now() };
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [debouncedSearchQuery, debouncedMaxPrice]);

  const categoryStripScrollRef = useRef<HTMLDivElement | null>(null);
  const activeCategoryPillRef = useRef<HTMLButtonElement | null>(null);
  const clickedCategoryRef = useRef<string | null>(null);
  const isScrollingToTopRef = useRef<boolean>(false);
  const scrollToTopSafetyTimerRef = useRef<number | null>(null);
  const [scrolledCategoryInfo, setScrolledCategoryInfo] = useState<{
    name: string;
    count: number;
    colorIdx: number;
  } | null>(null);

  useEffect(() => {
    if (!activeMarketId || showFavorites) {
      clickedCategoryRef.current = null;
      isScrollingToTopRef.current = false;
      if (scrollToTopSafetyTimerRef.current !== null) {
        window.clearTimeout(scrollToTopSafetyTimerRef.current);
        scrollToTopSafetyTimerRef.current = null;
      }
      setScrolledCategoryInfo(null);
      return;
    }

    const clearClickedCategory = () => {
      clickedCategoryRef.current = null;
      if (isScrollingToTopRef.current) {
        isScrollingToTopRef.current = false;
        if (scrollToTopSafetyTimerRef.current !== null) {
          window.clearTimeout(scrollToTopSafetyTimerRef.current);
          scrollToTopSafetyTimerRef.current = null;
        }
      }
    };

    const updateScrolledCategory = () => {
      if (isScrollingToTopRef.current) {
        if (window.scrollY <= 4) {
          isScrollingToTopRef.current = false;
          if (scrollToTopSafetyTimerRef.current !== null) {
            window.clearTimeout(scrollToTopSafetyTimerRef.current);
            scrollToTopSafetyTimerRef.current = null;
          }
        } else {
          return;
        }
      }

      const headerEl = stickyHeaderRef.current;
      if (!headerEl) {
        setScrolledCategoryInfo(null);
        return;
      }

      const headerBottom = headerEl.getBoundingClientRect().bottom;
      const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-category-section="true"]'));
      if (sections.length === 0) {
        setScrolledCategoryInfo(null);
        return;
      }

      let activeSection = sections[0];
      for (const sec of sections) {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= headerBottom + 28) {
          activeSection = sec;
        } else {
          break;
        }
      }

      if (clickedCategoryRef.current) {
        const clickedSec = sections.find(s => s.dataset.categoryName === clickedCategoryRef.current);
        if (clickedSec) {
          const clickedRect = clickedSec.getBoundingClientRect();
          if (clickedRect.top >= headerBottom - 24 && clickedRect.top < window.innerHeight) {
            activeSection = clickedSec;
          }
        }
      }

      const catName = activeSection.dataset.categoryName || '';
      const catCount = Number(activeSection.dataset.categoryCount || '0');
      const colorIdx = Number(activeSection.dataset.categoryColorIdx || '0');

      if (!catName) {
        setScrolledCategoryInfo(null);
        return;
      }

      setScrolledCategoryInfo(prev =>
        prev && prev.name === catName && prev.count === catCount && prev.colorIdx === colorIdx
          ? prev
          : { name: catName, count: catCount, colorIdx }
      );
    };

    updateScrolledCategory();
    window.addEventListener('scroll', updateScrolledCategory, { passive: true });
    window.addEventListener('resize', updateScrolledCategory);
    window.addEventListener('wheel', clearClickedCategory, { passive: true });
    window.addEventListener('touchmove', clearClickedCategory, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScrolledCategory);
      window.removeEventListener('resize', updateScrolledCategory);
      window.removeEventListener('wheel', clearClickedCategory);
      window.removeEventListener('touchmove', clearClickedCategory);
    };
  }, [activeMarketId, showFavorites, visibleDetailCount, activeCatalogByMarket, debouncedSearchQuery, debouncedMaxPrice]);

  useEffect(() => {
    const container = categoryStripScrollRef.current;
    const pill = activeCategoryPillRef.current;
    if (!container || !pill) return;
    const targetLeft = Math.max(0, pill.offsetLeft - container.clientWidth / 2 + pill.offsetWidth / 2);
    container.scrollTo({ left: targetLeft, behavior: 'smooth' });
  }, [scrolledCategoryInfo?.name, activeMarketId]);

  useLayoutEffect(() => {
    const jumpAnchor = lastCategoryJumpAnchorRef.current;
    if (
      !jumpAnchor ||
      !activeMarketId ||
      jumpAnchor.marketId !== activeMarketId ||
      clickedCategoryRef.current !== jumpAnchor.category ||
      Date.now() > jumpAnchor.until
    ) {
      return;
    }
    const targetId = `category-section-${jumpAnchor.marketId}-${encodeURIComponent(jumpAnchor.category)}`;
    const elNow = document.getElementById(targetId);
    if (!elNow) return;
    const measuredHeader = stickyHeaderRef.current?.getBoundingClientRect().height || stickyHeaderHeight;
    const headerOffset = measuredHeader;
    const currentTop = elNow.getBoundingClientRect().top;
    const desiredTop = headerOffset + 8;
    if (Math.abs(currentTop - desiredTop) > 3) {
      const targetY = currentTop + window.scrollY - desiredTop;
      window.scrollTo({ top: Math.max(0, targetY), behavior: 'auto' });
      scrollVelocityRef.current = { y: window.scrollY, t: performance.now(), vy: 0 };
    }
  }, [stickyHeaderHeight, scrolledCategoryInfo, activeMarketId]);

  // Check if any modal is currently open
  const hasOpenModal = Boolean(
    viewProduct ||
    opportunityModalIndex !== null ||
    opportunityInstagramIndex !== null ||
    isScannerOpen ||
    isLoginModalOpen ||
    isAddMarketModalOpen ||
    marketToEdit ||
    productToEdit ||
    isDatabaseModalOpen ||
    isFeaturedAdModalOpen ||
    isMarketOrderModalOpen ||
    isPriceGameOpen ||
    isNotifModalOpen ||
    isAdminPushModalOpen ||
    isPwaInstallModalOpen
  );

  // Check if search or any subpage view is active
  const isSearchActive = searchQuery.trim().length >= 2;
  const isSubpageActive = activeMarketId !== null || showFavorites || showUpcomingView;
  const hasActiveSubpage = Boolean(isSubpageActive || isSearchActive);

  // Target history depth:
  // 0: Root Home page
  // 1: Subpage (market / favorites)
  // +1 if Search query is active
  // +1 if navigated into a market from Search (so Back returns to Search first)
  // +1 if Modal is open
  let targetDepth = 0;
  if (isSubpageActive) targetDepth += 1;
  if (isSearchActive) targetDepth += 1;
  if (searchReturnState && isSubpageActive && !isSearchActive) targetDepth += 1;
  if (preSearchMarketOrigin && (isSearchActive || (searchReturnState && isSubpageActive))) targetDepth += 1;
  if (hasOpenModal) targetDepth += 1;

  const closeAllModals = useCallback(() => {
    setViewProduct(null);
    setOpportunityModalIndex(null);
    setOpportunityInstagramIndex(null);
    setIsScannerOpen(false);
    setIsLoginModalOpen(false);
    setIsAddMarketModalOpen(false);
    setMarketToEdit(null);
    setProductToEdit(null);
    setIsDatabaseModalOpen(false);
    setIsFeaturedAdModalOpen(false);
    setIsMarketOrderModalOpen(false);
    setIsPriceGameOpen(false);
    setIsNotifModalOpen(false);
    setIsAdminPushModalOpen(false);
    setIsPwaInstallModalOpen(false);
  }, []);

  const hasOpenModalRef = useRef(hasOpenModal);
  hasOpenModalRef.current = hasOpenModal;

  const hasActiveSubpageRef = useRef(hasActiveSubpage);
  hasActiveSubpageRef.current = hasActiveSubpage;

  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  const searchReturnStateRef = useRef(searchReturnState);
  searchReturnStateRef.current = searchReturnState;

  const restoreFromSearchReturn = useCallback(() => {
    const saved = searchReturnStateRef.current;
    if (!saved) return;
    skipSearchResetRef.current = true;
    skipSearchScrollResetRef.current = true;
    skipToastSessionResetOnReturnRef.current = true;
    originAutoAlignRef.current = false;
    searchOriginMarketIdRef.current = saved.searchOriginMarketId || null;
    setSearchReturnState(null);
    setActiveMarketId(null);
    setSelectedCategoryFilter(null);
    setActiveCategoryDropdown(null);
    setIsMarketSwitcherOpen(false);
    setShowFavorites(false);
    setSearchQuery(saved.searchQuery);
    setDebouncedSearchQuery(saved.searchQuery);
    setMaxPrice(saved.maxPrice);
    setDebouncedMaxPrice(saved.maxPrice);
    setExpandedSearchMarkets(saved.expandedSearchMarkets || {});
    setActiveSearchMarketId(saved.activeSearchMarketId || null);
    const savedKey = `${(saved.searchQuery || '').trim()}|${(saved.maxPrice || '').trim()}`;
    setHydratedDeferredState({
      key: savedKey,
      ids: saved.hydratedDeferredIds || {}
    });
    setUpwardHydrateEnabled(Boolean(saved.searchOriginMarketId));
    setSearchRevealState({
      key: savedKey,
      limit: saved.searchRevealLimit || AUTO_SEARCH_REVEAL_TARGET
    });
    setIsSearching(false);
    const targetY = saved.scrollY || 0;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      });
    });
  }, []);

  const restoreFromSearchReturnRef = useRef(restoreFromSearchReturn);
  restoreFromSearchReturnRef.current = restoreFromSearchReturn;

  const restorePreSearchMarketOriginRef = useRef(restorePreSearchMarketOrigin);
  restorePreSearchMarketOriginRef.current = restorePreSearchMarketOrigin;

  const handleResetAppRef = useRef(handleResetApp);
  handleResetAppRef.current = handleResetApp;

  const closeAllModalsRef = useRef(closeAllModals);
  closeAllModalsRef.current = closeAllModals;

  const currentMarketForUrl = activeMarketId ? (displayMarkets.find(m => m.id === activeMarketId) || null) : null;
  const desiredPath = currentMarketForUrl
    ? `/${getMarketSlug(currentMarketForUrl)}`
    : showFavorites
      ? '/secilenler'
      : showUpcomingView
        ? '/sabah'
        : '/';
  const desiredPathRef = useRef(desiredPath);
  desiredPathRef.current = desiredPath;

  // Resolve deep-linked market slug once cloud markets arrive
  useEffect(() => {
    const pendingSlug = pendingRouteSlugRef.current;
    if (!pendingSlug) return;
    const matched = resolveMarketFromSlug(pendingSlug, displayMarkets);
    if (matched) {
      pendingRouteSlugRef.current = null;
      if (window.history.state && typeof window.history.state.depth === 'number' && window.history.state.depth === 0) {
        window.history.replaceState({ depth: 0 }, '', '/');
      }
      if (pendingRouteSectionRef.current === 'sabah') {
        pendingRouteSectionRef.current = null;
        setPendingUpcomingScrollMarketId(matched.id);
      }
      setActiveMarketId(matched.id);
    } else if (hasCloudMarketsArrived) {
      pendingRouteSlugRef.current = null;
      pendingRouteSectionRef.current = null;
      if (window.location.pathname !== '/') {
        window.history.replaceState(window.history.state || { depth: 0 }, '', '/');
      }
    }
  }, [displayMarkets, hasCloudMarketsArrived]);

  const scrollToActiveCategorySectionRef = useRef<(categoryName: string) => void>(() => {});

  // Execute deferred scroll to a market's "Sabahkı Endirimlər" section (from notification deep-link)
  useEffect(() => {
    if (!pendingUpcomingScrollMarketId || isLoading) return;
    if (activeMarketId !== pendingUpcomingScrollMarketId) return;

    const mappedUpcoming =
      upcomingProductsByMarketMap.get(pendingUpcomingScrollMarketId) ||
      upcomingProductsByMarketMap.get(pendingUpcomingScrollMarketId.trim().toLowerCase()) ||
      [];

    if (mappedUpcoming.length > 0) {
      const targetId = pendingUpcomingScrollMarketId;
      setPendingUpcomingScrollMarketId(null);
      handleNavigateToMarketIdUpcomingRef.current(targetId);
      window.requestAnimationFrame(() => {
        scrollToActiveCategorySectionRef.current(UPCOMING_CATEGORY_NAME);
      });
    } else if (hasCloudMarketsArrived && hasInitialCloudBannersSnapshotRef.current) {
      setPendingUpcomingScrollMarketId(null);
    }
  }, [
    pendingUpcomingScrollMarketId,
    activeMarketId,
    isLoading,
    upcomingProductsByMarketMap,
    hasCloudMarketsArrived,
  ]);

  // Execute deferred scroll to Home "Ucuzun da ucuzu" opportunities section (from notification deep-link)
  useEffect(() => {
    if (pendingHomeSectionScroll !== 'fursetler' || isLoading) return;
    if (activeMarketId !== null || showFavorites) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const el = document.getElementById('home-fursetler-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setPendingHomeSectionScroll(null);
      }
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pendingHomeSectionScroll, isLoading, activeMarketId, showFavorites, groupedOpportunities.length]);

  // Handle in-place navigation when user clicks a browser/PWA notification
  const navigateFromNotificationUrl = useCallback((rawUrl: string) => {
    try {
      const parsed = new URL(rawUrl || '/', window.location.origin);
      const seg = normalizePathSlug(parsed.pathname.split('/').filter(Boolean)[0] || '');
      const bolme = getNotificationSectionQuery(parsed.search);

      closeAllModalsRef.current();
      setSearchQuery('');
      setDebouncedSearchQuery('');
      setIsSearching(false);
      setSearchReturnState(null);
      preSearchMarketOriginRef.current = null;
      setPreSearchMarketOrigin(null);
      pendingMarketScrollRestoreRef.current = null;

      if (seg === 'secilenler' || seg === 'favorites') {
        setActiveMarketId(null);
        setShowUpcomingView(false);
        setShowFavorites(true);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (seg === 'sabah') {
        setActiveMarketId(null);
        setShowFavorites(false);
        setShowUpcomingView(true);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      const matchedMarket = seg ? resolveMarketFromSlug(seg, displayMarketsRef.current) : null;
      if (matchedMarket) {
        setShowFavorites(false);
        setShowUpcomingView(false);
        if (bolme === 'sabah') {
          setPendingUpcomingScrollMarketId(matchedMarket.id);
          handleNavigateToMarketIdUpcomingRef.current(matchedMarket.id);
        } else {
          setPendingUpcomingScrollMarketId(null);
          handleSelectMarketRef.current(matchedMarket.id);
        }
        return;
      }

      setPendingUpcomingScrollMarketId(null);
      setActiveMarketId(null);
      setShowFavorites(false);
      setShowUpcomingView(false);
      if (bolme === 'fursetler') {
        setHomeOppLimit((prev) => Math.max(prev, 12));
        setPendingHomeSectionScroll('fursetler');
      } else {
        setPendingHomeSectionScroll(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch {
      // Ignore invalid notification target URLs
    }
  }, []);

  useEffect(() => {
    const handleSwMessage = (event: MessageEvent) => {
      if (event?.data?.type === 'ENDIRIM_NOTIFICATION_NAVIGATE' && typeof event.data.url === 'string') {
        navigateFromNotificationUrl(event.data.url);
      }
    };
    const handleWindowEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ url?: string }>;
      if (customEvent?.detail?.url) {
        navigateFromNotificationUrl(customEvent.detail.url);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }
    window.addEventListener('endirim:notification-navigate', handleWindowEvent);
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
      window.removeEventListener('endirim:notification-navigate', handleWindowEvent);
    };
  }, [navigateFromNotificationUrl]);

  // Initialize and listen for popstate (mobile hardware back button / swipe back gesture)
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (!window.history.state || typeof window.history.state.depth !== 'number') {
      const initialBaseUrl = pendingRouteSlugRef.current ? window.location.pathname : '/';
      window.history.replaceState({ depth: 0 }, '', initialBaseUrl);
      currentDepthRef.current = 0;
    } else {
      currentDepthRef.current = window.history.state.depth;
    }

    const handlePopState = (event: PopStateEvent) => {
      // If navigation was triggered programmatically by in-app button, sync depth and exit
      if (isInternalNavRef.current) {
        isInternalNavRef.current = false;
        currentDepthRef.current = typeof event.state?.depth === 'number' ? event.state.depth : 0;
        return;
      }

      const newDepth = typeof event.state?.depth === 'number' ? event.state.depth : 0;
      const prevDepth = currentDepthRef.current;
      currentDepthRef.current = newDepth;

      // Browser Forward button navigation across market URLs
      if (newDepth > prevDepth) {
        const seg = normalizePathSlug(getPathnameFirstSegment());
        if (seg === 'secilenler' || seg === 'favorites') {
          setShowFavorites(true);
          setShowUpcomingView(false);
          setActiveMarketId(null);
        } else if (seg === 'sabah') {
          setShowFavorites(false);
          setShowUpcomingView(true);
          setActiveMarketId(null);
        } else if (seg) {
          const matched = resolveMarketFromSlug(seg, marketsRef.current);
          if (matched) {
            setShowFavorites(false);
            setShowUpcomingView(false);
            setActiveMarketId(matched.id);
          }
        }
        return;
      }

      // When user presses phone back button (popped from higher depth to lower depth)
      if (newDepth < prevDepth) {
        // 1. If any modal is open, close modal first
        if (hasOpenModalRef.current) {
          closeAllModalsRef.current();
          return;
        }
        // 2. If search is active, clear search (returning to origin market list if started from one) on first back click!
        if (searchQueryRef.current.trim().length >= 2) {
          if (preSearchMarketOriginRef.current) {
            restorePreSearchMarketOriginRef.current('');
          } else {
            searchOriginMarketIdRef.current = null;
            originAutoAlignRef.current = false;
            pendingHydrationAnchorRef.current = null;
            setUpwardHydrateEnabled(false);
            setActiveSearchMarketId(null);
            setSearchQuery('');
            setDebouncedSearchQuery('');
            setIsSearching(false);
          }
          return;
        }
        // 3. If user navigated to a market from Search Results, return to Search Results first!
        if (searchReturnStateRef.current) {
          restoreFromSearchReturnRef.current();
          return;
        }
        // 4. Otherwise exit market or subpage to root home
        if (hasActiveSubpageRef.current) {
          handleResetAppRef.current();
          return;
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Synchronize browser history stack with app target depth
  useEffect(() => {
    if (targetDepth > currentDepthRef.current) {
      window.history.pushState({ depth: targetDepth }, '', desiredPathRef.current);
      currentDepthRef.current = targetDepth;
    } else if (targetDepth < currentDepthRef.current) {
      const diff = currentDepthRef.current - targetDepth;
      isInternalNavRef.current = true;
      currentDepthRef.current = targetDepth;
      window.history.go(-diff);
    }
  }, [targetDepth]);

  // Keep clean market URL synced when switching directly between markets at equal depth
  useEffect(() => {
    if (pendingRouteSlugRef.current) return;
    if (isInternalNavRef.current) return;
    if (targetDepth !== currentDepthRef.current) return;
    if (window.location.pathname !== desiredPath) {
      window.history.replaceState(window.history.state || { depth: targetDepth }, '', desiredPath);
    }
  }, [desiredPath, targetDepth]);

  const activeMarketObj = activeMarketId ? (displayMarkets.find(m => m.id === activeMarketId) || null) : null;
  const activeMarketCatalogs = activeMarketObj?.catalogs || [];
  const activeSelectedCatId = activeMarketObj ? (activeCatalogByMarket[activeMarketObj.id] || (activeMarketCatalogs[0]?.id || null)) : null;
  const activeMarketCatalog = activeMarketObj ? (activeMarketCatalogs.find(c => c.id === activeSelectedCatId) || (activeMarketCatalogs[0] || null)) : null;
  const activeDateStatus = getCatalogDateStatus(activeMarketCatalog || undefined);
  const activeMarketProducts = activeMarketCatalog ? (activeMarketCatalog.products || []) : (activeMarketObj?.products || []);
  const isViewingPrimaryCatalog = !activeSelectedCatId || activeMarketCatalogs.length === 0 || activeSelectedCatId === activeMarketCatalogs[0]?.id;
  const activeMarketUpcomingProducts = useMemo(() => {
    if (!activeMarketObj || !isViewingPrimaryCatalog) return [];
    return (
      upcomingProductsByMarketMap.get(activeMarketObj.id) ||
      upcomingProductsByMarketMap.get(activeMarketObj.id.trim().toLowerCase()) ||
      []
    );
  }, [activeMarketObj, isViewingPrimaryCatalog, upcomingProductsByMarketMap]);

  const activeMarketNormalFilteredProducts = useMemo(
    () => activeMarketProducts.filter(filterProductForDetail),
    [activeMarketCatalog, activeMarketObj, debouncedSearchQuery]
  );
  const activeMarketFilteredUpcomingProducts = useMemo(
    () => activeMarketUpcomingProducts.filter(filterProductForDetail),
    [activeMarketUpcomingProducts, debouncedSearchQuery]
  );
  const activeMarketFilteredProducts = useMemo(
    () => [...activeMarketNormalFilteredProducts, ...activeMarketFilteredUpcomingProducts],
    [activeMarketNormalFilteredProducts, activeMarketFilteredUpcomingProducts]
  );

  const isDetailSearchActive = debouncedSearchQuery.trim().length > 0;

  const sortProductsByDiscountWithExpiredLast = useCallback(
    <T extends DiscountProduct>(products: T[], catalogEndDate?: string): T[] => {
      if (products.length <= 1) return products;
      return products
        .map((item, idx) => ({
          item,
          idx,
          weight: getProductExpirySortWeight(item, catalogEndDate),
          discountScore: getProductDiscountSortScore(item),
          addedAt: getProductAddedTimestamp(item),
        }))
        .sort((a, b) => {
          if (a.weight !== b.weight) return a.weight - b.weight;
          if (Math.abs(b.discountScore.pct - a.discountScore.pct) > 0.01) {
            return b.discountScore.pct - a.discountScore.pct;
          }
          if (Math.abs(b.discountScore.diff - a.discountScore.diff) > 0.01) {
            return b.discountScore.diff - a.discountScore.diff;
          }
          if (a.weight === 0 && a.addedAt !== b.addedAt) return b.addedAt - a.addedAt;
          return a.idx - b.idx;
        })
        .map(entry => entry.item);
    },
    []
  );

  const activeBoostMatch = useMemo(() => {
    if (
      !activeMarketObj ||
      isDetailSearchActive ||
      (isAdmin && adminSortByDiscount) ||
      activeMarketNormalFilteredProducts.length === 0
    ) {
      return { query: null as string | null, products: [] as DiscountProduct[] };
    }

    const candidates: string[] = [];
    const seenNorm = new Set<string>();
    const addCandidate = (term?: string | null) => {
      const clean = (term || '').trim();
      if (clean.length < 2) return;
      const norm = normalizeTextForSearch(clean);
      if (!norm || seenNorm.has(norm)) return;
      seenNorm.add(norm);
      candidates.push(clean);
    };

    addCandidate(lastSuccessfulSearch);
    recentSearches.forEach((term) => addCandidate(term));

    if (candidates.length === 0) {
      return { query: null as string | null, products: [] as DiscountProduct[] };
    }

    const catEndDate = activeMarketCatalog?.endDate;

    for (const candidateQuery of candidates) {
      const { qNorm, qCanon, qTokens } = prepareProductSearchQuery(candidateQuery);
      if (!qNorm) continue;

      const matched = activeMarketNormalFilteredProducts.filter((p) => {
        if (getProductExpirySortWeight(p, catEndDate) > 0) return false;
        const rawName = p.productName || '';
        const normName = normalizeProductNameForMatch(rawName);
        const canonName = applyProductNameSynonyms(normName);
        return matchesNormalizedProductSearch(normName, canonName, qNorm, qCanon, qTokens);
      });

      if (matched.length > 0) {
        const sorted =
          matched.length <= 1
            ? matched
            : sortProductsByDiscountWithExpiredLast(matched, catEndDate);
        return { query: candidateQuery, products: sorted };
      }
    }

    return { query: null as string | null, products: [] as DiscountProduct[] };
  }, [
    activeMarketObj,
    isDetailSearchActive,
    isAdmin,
    adminSortByDiscount,
    lastSuccessfulSearch,
    recentSearches,
    activeMarketNormalFilteredProducts,
    activeMarketCatalog?.endDate,
    sortProductsByDiscountWithExpiredLast,
  ]);

  const activeBoostSearchQuery = activeBoostMatch.query;
  const activeMarketBoostedProducts = activeBoostMatch.products;

  const orderedNormalCategoryGroups = useMemo(() => {
    const catEndDate = activeMarketCatalog?.endDate;
    const catOrderMap = new Map<string, DiscountProduct[]>();
    activeMarketNormalFilteredProducts.forEach(p => {
      const cat = (p.category || 'Digər').trim() || 'Digər';
      if (!catOrderMap.has(cat)) catOrderMap.set(cat, []);
      catOrderMap.get(cat)!.push(p);
    });

    const groups = Array.from(catOrderMap.entries()).map(([name, prods]) => {
      const sortedProds = isDetailSearchActive
        ? sortProductsByDiscountWithExpiredLast(prods, catEndDate)
        : sortProductsNewestFirstWithExpiredLast(prods, catEndDate);
      const hasActive = sortedProds.some(p => getProductExpirySortWeight(p, catEndDate) === 0);
      return { name, products: sortedProds, hasActive };
    });

    const activeGroups = groups.filter(g => g.hasActive);
    const expiredGroups = groups.filter(g => !g.hasActive);

    const rotatedActive = activeGroups.length > 1
      ? [
          ...activeGroups.slice(PAGE_VISIT_SEQ % activeGroups.length),
          ...activeGroups.slice(0, PAGE_VISIT_SEQ % activeGroups.length),
        ]
      : activeGroups;

    const baseOrdered = [...rotatedActive, ...expiredGroups];
    const pinnedCat = activeMarketId ? pinnedCategoryByMarket[activeMarketId] : undefined;
    if (pinnedCat && pinnedCat !== UPCOMING_CATEGORY_NAME) {
      const pinnedIdx = baseOrdered.findIndex(g => g.name === pinnedCat);
      if (pinnedIdx > 0) {
        const pinnedGroup = baseOrdered[pinnedIdx];
        return [pinnedGroup, ...baseOrdered.slice(0, pinnedIdx), ...baseOrdered.slice(pinnedIdx + 1)];
      }
    }
    return baseOrdered;
  }, [activeMarketNormalFilteredProducts, activeMarketCatalog?.endDate, isDetailSearchActive, sortProductsByDiscountWithExpiredLast, activeMarketId, pinnedCategoryByMarket]);

  const pinnedUpcomingFirst = Boolean(
    activeMarketId &&
    pinnedCategoryByMarket[activeMarketId] === UPCOMING_CATEGORY_NAME &&
    activeMarketFilteredUpcomingProducts.length > 0
  );

  const activeMarketCategoriesWithCounts = useMemo(() => {
    const list = orderedNormalCategoryGroups.map(g => ({ name: g.name, count: g.products.length }));
    if (activeMarketFilteredUpcomingProducts.length > 0) {
      const upcomingEntry = { name: UPCOMING_CATEGORY_NAME, count: activeMarketFilteredUpcomingProducts.length };
      if (pinnedUpcomingFirst) {
        list.unshift(upcomingEntry);
      } else {
        list.push(upcomingEntry);
      }
    }
    return list;
  }, [orderedNormalCategoryGroups, activeMarketFilteredUpcomingProducts, pinnedUpcomingFirst]);

  const activeMarketHasCategories =
    activeMarketCategoriesWithCounts.length > 0 &&
    !(activeMarketCategoriesWithCounts.length === 1 && activeMarketCategoriesWithCounts[0].name.toLowerCase() === 'digər');

  const activeMarketCategoryColorIndexMap = useMemo(
    () => new Map(activeMarketCategoriesWithCounts.map((c, idx) => [c.name, idx % CATEGORY_TAG_COLORS.length])),
    [activeMarketCategoriesWithCounts]
  );

  const activeMarketFullOrderedProducts = useMemo(() => {
    const catEndDate = activeMarketCatalog?.endDate;
    const orderedNormal: DiscountProduct[] = !activeMarketHasCategories
      ? (isDetailSearchActive
          ? sortProductsByDiscountWithExpiredLast(activeMarketNormalFilteredProducts, catEndDate)
          : sortProductsNewestFirstWithExpiredLast(activeMarketNormalFilteredProducts, catEndDate))
      : orderedNormalCategoryGroups.flatMap(g => g.products);

    if (activeMarketFilteredUpcomingProducts.length === 0) {
      return orderedNormal;
    }
    const orderedUpcoming = isDetailSearchActive
      ? sortProductsByDiscountWithExpiredLast(activeMarketFilteredUpcomingProducts, catEndDate)
      : sortProductsNewestFirstWithExpiredLast(activeMarketFilteredUpcomingProducts, catEndDate);
    return pinnedUpcomingFirst
      ? [...orderedUpcoming, ...orderedNormal]
      : [...orderedNormal, ...orderedUpcoming];
  }, [activeMarketNormalFilteredProducts, activeMarketFilteredUpcomingProducts, activeMarketHasCategories, orderedNormalCategoryGroups, activeMarketCatalog?.endDate, isDetailSearchActive, sortProductsByDiscountWithExpiredLast, pinnedUpcomingFirst]);

  const scrollToActiveCategorySection = useCallback((categoryName: string) => {
    if (!activeMarketObj) return;
    const isUpcomingTarget = categoryName === UPCOMING_CATEGORY_NAME;
    clickedCategoryRef.current = categoryName;
    pendingCategoryScrollRef.current = null;
    upwardPrependAnchorRef.current = null;
    isUpwardLoadingRef.current = false;
    jumpSettledAtRef.current = Date.now() + 300;

    setPinnedCategoryByMarket(prev => (
      prev[activeMarketObj.id] === categoryName
        ? prev
        : { ...prev, [activeMarketObj.id]: categoryName }
    ));

    setDetailStartOffset(0);
    setVisibleDetailCount(isUpcomingTarget ? Math.max(24, activeMarketFilteredUpcomingProducts.length) : 24);

    if (categoryStripScrollRef.current) {
      categoryStripScrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
    window.scrollTo({ top: 0, behavior: 'auto' });

    window.setTimeout(() => {
      if (clickedCategoryRef.current === categoryName) {
        clickedCategoryRef.current = null;
      }
    }, 350);
  }, [activeMarketObj, activeMarketFilteredUpcomingProducts.length]);
  scrollToActiveCategorySectionRef.current = scrollToActiveCategorySection;

  useLayoutEffect(() => {
    const pending = pendingCategoryScrollRef.current;
    if (!pending || pending.marketId !== activeMarketId) return;

    const isUpcomingTarget = pending.category === UPCOMING_CATEGORY_NAME;
    if (performCategoryScrollAndAnimate(pending.marketId, pending.category, { skipSlideAnim: isUpcomingTarget })) {
      pendingCategoryScrollRef.current = null;
    }
  }, [
    detailStartOffset,
    visibleDetailCount,
    activeMarketId,
    activeMarketFullOrderedProducts,
    performCategoryScrollAndAnimate,
  ]);

  // Non-visual SEO metadata, canonical URL, OpenGraph & Schema.org JSON-LD synchronization
  useEffect(() => {
    const origin = window.location.origin;
    const baseTitle = 'Endirim.net – Market Endirimləri və Qiymət Müqayisəsi';
    const baseDescription = 'Oba, Araz, Bravo, Al Market, TamStore, Bazarstore, Rahat, Bolmart market endirimləri və kataloqları. Gündəlik qiymətləri müqayisə edib qənaət edin.';
    const baseKeywords = 'market endirimləri, market endirimleri, endirim, oba market endirimləri, oba market endirimleri, araz market endirimləri, araz market endirimleri, bravo market endirimləri, bravo market endirimleri, al market endirimləri, al market endirimleri, tamstore market endirimləri, bazarstore market endirimləri, rahat market endirimləri, neptun market endirimləri, bolmart market endirimləri, grandmart market endirimləri, megastore market endirimləri, omid endirimləri, endirim kataloqu, qiymət müqayisəsi, Endirim.net';
    const defaultOgImage = 'https://endirim.net/favicon-512x512.png';
    const toSafeHttpUrl = (raw?: string | null): string | undefined => {
      if (!raw) return undefined;
      const trimmed = raw.trim();
      return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
    };
    const toIsoPrice = (raw?: string | number | null): string | undefined => {
      if (raw === null || raw === undefined) return undefined;
      const cleaned = String(raw).replace(',', '.').replace(/[^0-9.]/g, '');
      const num = parseFloat(cleaned);
      return Number.isFinite(num) && num > 0 ? num.toFixed(2) : undefined;
    };
    const toIsoDate = (raw?: string | null): string | undefined => {
      if (!raw) return undefined;
      const trimmed = raw.trim();
      return /^\d{4}-\d{2}-\d{2}/.test(trimmed) ? trimmed.slice(0, 10) : undefined;
    };
    const buildMarketEndirimPhrases = (rawName: string) => {
      const cleanName = rawName.trim();
      const hasMarketWord = /\bmarket\b/i.test(cleanName);
      const baseName = cleanName.replace(/\s+market$/i, '').trim() || cleanName;
      const azLabel = hasMarketWord ? `${cleanName} endirimləri` : `${cleanName} market endirimləri`;
      const asciiLabel = hasMarketWord ? `${cleanName} endirimleri` : `${cleanName} market endirimleri`;
      return { baseName, azLabel, asciiLabel };
    };

    let pageTitle = baseTitle;
    let pageDescription = baseDescription;
    let pageKeywords = baseKeywords;
    let ogImage = defaultOgImage;
    let ogImageAlt = 'Endirim.net – Market Endirimləri və Qiymət Müqayisəsi';
    let robotsContent = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

    if (viewProduct?.product) {
      const pName = viewProduct.product.productName;
      const mName = viewProduct.marketName;
      const { azLabel, asciiLabel } = buildMarketEndirimPhrases(mName);
      const oldP = viewProduct.product.oldPrice && viewProduct.product.oldPrice !== '---'
        ? ` (əvvəl ${viewProduct.product.oldPrice} ₼)`
        : '';
      pageTitle = `${pName} (${viewProduct.product.newPrice} ₼) – ${mName} | Endirim.net`;
      pageDescription = `${mName} mağazasında ${pName} endirimli qiyməti ${viewProduct.product.newPrice} ₼${oldP}. Digər marketlərlə qiyməti müqayisə edib qənaət edin.`;
      pageKeywords = `${pName}, ${azLabel}, ${asciiLabel}, market endirimləri, market endirimleri, Endirim.net`;
      ogImage = toSafeHttpUrl(getExplicitProductImageUrl(viewProduct.product)) || defaultOgImage;
      ogImageAlt = `${pName} – ${mName}`;
    } else if (debouncedSearchQuery.trim().length > 0) {
      const q = debouncedSearchQuery.trim();
      pageTitle = `«${q}» axtarış nəticələri – Endirim.net`;
      pageDescription = `«${q}» üzrə Oba, Araz, Bravo, Bazarstore və digər market endirimləri qiymətlərini müqayisə edin.`;
      robotsContent = 'noindex, follow';
    } else if (showFavorites) {
      pageTitle = 'Seçilənlər – Endirim.net';
      pageDescription = 'Yadda saxladığınız endirimli məhsulları bir yerdə izləyin.';
      robotsContent = 'noindex, follow';
    } else if (showUpcomingView) {
      pageTitle = 'Sabah başlayan market endirimləri – Endirim.net';
      pageDescription = 'Sabahdan etibarən marketlərdə başlayacaq yeni endirimli məhsulları və kampaniyaları əvvəlcədən izləyin.';
      pageKeywords = `sabah başlayan endirimlər, market endirimləri, market endirimleri, Endirim.net`;
    } else if (activeMarketObj) {
      const { baseName, azLabel, asciiLabel } = buildMarketEndirimPhrases(activeMarketObj.name);
      const activeCount = activeMarketFilteredProducts.length;
      const topPct = activeMarketFilteredProducts.reduce((max, p) => {
        const pct = Math.round(getProductDiscountPercent(p));
        return pct > max && pct < 100 ? pct : max;
      }, 0);
      const endDateLabel = activeMarketCatalog?.endDate ? ` Kataloq ${activeMarketCatalog.endDate} tarixinədək.` : '';
      const pctLabel = topPct > 0 ? ` ${topPct}%-dək endirimlər.` : '';
      pageTitle = `${azLabel} və Kataloqu | Endirim.net`;
      pageDescription = `${azLabel}: ${activeCount} endirimli məhsul və aktual kampaniya qiymətləri.${pctLabel}${endDateLabel}`.slice(0, 160);
      pageKeywords = `${azLabel}, ${asciiLabel}, ${baseName} endirimləri, ${baseName} endirimleri, ${baseName} kataloq, market endirimləri, market endirimleri, Endirim.net`;
      ogImage = toSafeHttpUrl(activeMarketObj.logoUrl) || defaultOgImage;
      ogImageAlt = azLabel;
    }

    document.title = pageTitle;

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const canonicalUrl = `${origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', canonicalUrl);

    upsertMeta('name', 'description', pageDescription);
    upsertMeta('name', 'keywords', pageKeywords);
    upsertMeta('name', 'robots', robotsContent);
    upsertMeta('property', 'og:site_name', 'Endirim.net');
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:title', pageTitle);
    upsertMeta('property', 'og:description', pageDescription);
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('property', 'og:image:alt', ogImageAlt);
    upsertMeta('name', 'twitter:title', pageTitle);
    upsertMeta('name', 'twitter:description', pageDescription);
    upsertMeta('name', 'twitter:image', ogImage);

    let ldScript = document.getElementById('dynamic-seo-jsonld') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'dynamic-seo-jsonld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }

    const graph: Record<string, any>[] = [];

    if (viewProduct?.product) {
      const productImg = toSafeHttpUrl(getExplicitProductImageUrl(viewProduct.product));
      const validUntil = toIsoDate(extractProductEndDate(viewProduct.product, viewProduct.catalogEndDate));
      const matchedMarket = displayMarkets.find(
        m => m.id === viewProduct.marketId || m.name.trim().toLowerCase() === (viewProduct.marketName || '').trim().toLowerCase()
      );
      const breadcrumbItems: Record<string, any>[] = [
        { '@type': 'ListItem', position: 1, name: 'Ana Səhifə', item: `${origin}/` },
      ];
      if (matchedMarket) {
        breadcrumbItems.push({
          '@type': 'ListItem',
          position: 2,
          name: matchedMarket.name,
          item: `${origin}/${getMarketSlug(matchedMarket)}`,
        });
      }
      breadcrumbItems.push({
        '@type': 'ListItem',
        position: breadcrumbItems.length + 1,
        name: viewProduct.product.productName,
        item: canonicalUrl,
      });

      graph.push({
        '@type': 'Product',
        name: viewProduct.product.productName,
        category: viewProduct.product.category || 'Digər',
        ...(productImg ? { image: productImg } : {}),
        offers: {
          '@type': 'Offer',
          url: canonicalUrl,
          price: toIsoPrice(viewProduct.product.newPrice) || '0',
          priceCurrency: 'AZN',
          availability: 'https://schema.org/InStock',
          ...(validUntil ? { priceValidUntil: validUntil } : {}),
          seller: {
            '@type': 'Organization',
            name: viewProduct.marketName,
          },
        },
      });
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      });
    } else if (activeMarketObj) {
      const { azLabel, asciiLabel } = buildMarketEndirimPhrases(activeMarketObj.name);
      const marketLogo = toSafeHttpUrl(activeMarketObj.logoUrl);
      const marketUrl = `${origin}/${getMarketSlug(activeMarketObj)}`;
      graph.push({
        '@type': 'CollectionPage',
        name: pageTitle,
        description: pageDescription,
        url: canonicalUrl,
        inLanguage: 'az',
        about: {
          '@type': 'GroceryStore',
          name: activeMarketObj.name,
          alternateName: [azLabel, asciiLabel],
          url: marketUrl,
          ...(marketLogo ? { image: marketLogo } : {}),
        },
        isPartOf: {
          '@type': 'WebSite',
          name: 'Endirim.net',
          alternateName: ['endirim.net', 'Market Endirimləri', 'market endirimleri'],
          url: `${origin}/`,
        },
      });
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Ana Səhifə', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: azLabel, item: marketUrl },
        ],
      });

      const topDeals = activeMarketFilteredProducts
        .filter(p => p && p.productName && toIsoPrice(p.newPrice))
        .slice(0, 10);
      if (topDeals.length > 0) {
        graph.push({
          '@type': 'ItemList',
          name: `${azLabel} – aktual məhsullar`,
          numberOfItems: activeMarketFilteredProducts.length,
          itemListElement: topDeals.map((p, idx) => {
            const pImg = toSafeHttpUrl(getExplicitProductImageUrl(p));
            const validUntil = toIsoDate(extractProductEndDate(p, activeMarketCatalog?.endDate));
            return {
              '@type': 'ListItem',
              position: idx + 1,
              item: {
                '@type': 'Product',
                name: p.productName,
                category: p.category || 'Digər',
                ...(pImg ? { image: pImg } : {}),
                offers: {
                  '@type': 'Offer',
                  url: marketUrl,
                  price: toIsoPrice(p.newPrice),
                  priceCurrency: 'AZN',
                  availability: 'https://schema.org/InStock',
                  ...(validUntil ? { priceValidUntil: validUntil } : {}),
                  seller: {
                    '@type': 'Organization',
                    name: activeMarketObj.name,
                  },
                },
              },
            };
          }),
        });
      }
    } else {
      graph.push({
        '@type': 'CollectionPage',
        name: pageTitle,
        description: pageDescription,
        url: canonicalUrl,
        inLanguage: 'az',
        isPartOf: {
          '@type': 'WebSite',
          name: 'Endirim.net',
          alternateName: ['endirim.net', 'Market Endirimləri', 'market endirimleri'],
          url: `${origin}/`,
        },
      });
      if (sortedMarkets.length > 0 && !showFavorites && !showUpcomingView && !debouncedSearchQuery.trim()) {
        graph.push({
          '@type': 'ItemList',
          name: 'Azərbaycan Market Endirimləri və Kataloqları',
          numberOfItems: sortedMarkets.length,
          itemListElement: sortedMarkets.map((m, idx) => {
            const mLogo = toSafeHttpUrl(m.logoUrl);
            return {
              '@type': 'ListItem',
              position: idx + 1,
              item: {
                '@type': 'GroceryStore',
                name: m.name,
                url: `${origin}/${getMarketSlug(m)}`,
                ...(mLogo ? { image: mLogo } : {}),
              },
            };
          }),
        });
      }
    }

    ldScript.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': graph,
    });
  }, [
    viewProduct,
    debouncedSearchQuery,
    showFavorites,
    showUpcomingView,
    activeMarketObj,
    activeMarketCatalog?.endDate,
    activeMarketFilteredProducts,
    sortedMarkets,
    displayMarkets,
  ]);

  const isInitialOpeningLoading =
    isLoading ||
    (isCloudConnected && !hasCloudMarketsArrived && initialCachedMarkets === null && !cloudWaitTimedOut);

  return (
    <>
      {isInitialOpeningLoading && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[200] h-[2.5px] overflow-hidden bg-blue-100/70 pointer-events-none"
        >
          <div className="h-full w-[38%] rounded-full bg-gradient-to-r from-[#1d4ed8] via-blue-500 to-emerald-600 animate-[topLoadSlide_1.15s_cubic-bezier(0.4,0,0.2,1)_infinite]" />
        </div>
      )}
      <div
        style={{ paddingBottom: 'calc(11rem + env(safe-area-inset-bottom, 0px))' }}
        className={`min-h-screen supports-[min-height:100dvh]:min-h-[100dvh] font-sans flex flex-col opacity-100 ${(isHomeView || isSearchResultsViewportMode || (!showFavorites && !showUpcomingView && activeMarketId !== null && activeMarketObj)) ? 'bg-[#f6f8f7]' : 'bg-white'}`}
      >
        <SnowfallOverlay />
        {/* --- UNIFIED STICKY HEADER & MARKET SWITCHER --- */}
        <div
          ref={stickyHeaderRef}
          className={`sticky top-0 z-50 ${
            (!showFavorites && !showUpcomingView && ((activeMarketId !== null && activeMarketObj) || isSearchResultsViewportMode))
              ? 'bg-[#f6f8f7]/95 backdrop-blur-md border-b border-gray-200/75 shadow-[0_1px_4px_rgba(0,0,0,0.03)]'
              : 'bg-white shadow-xs'
          }`}
        >
          {!(!showFavorites && !showUpcomingView && ((activeMarketId !== null && activeMarketObj) || isSearchResultsViewportMode)) && (
            <Header 
              onGameClick={() => setIsPriceGameOpen(true)} 
              onNotificationClick={isStandalone ? () => setIsNotifModalOpen(true) : undefined}
              notificationStatus={notifPermission}
              notificationsEnabled={notifPrefs.enabled}
              showInstallButton={!isInstalled}
              onInstallClick={() => { void handleHeaderInstallClick(); }}
              isAdmin={isAdmin} 
              onLogoClick={handleResetApp}
            />
          )}

          {/* --- ACTIVE MARKET HEADER (Only when a market is selected) --- */}
          {!showFavorites && !showUpcomingView && activeMarketId !== null && activeMarketObj ? (
            <>
              {(isMarketSwitcherOpen || activeCategoryDropdown === activeMarketObj.id) && (
                <div 
                  className="fixed inset-0 z-40" 
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsMarketSwitcherOpen(false);
                    setActiveCategoryDropdown(null);
                  }} 
                />
              )}
              <div className="relative z-50 pt-2.5 pb-2 px-3 sm:px-6 lg:px-8">
                <div className="max-w-6xl mx-auto flex flex-col gap-2.5">
                  {/* Top Row: Back Circle + Square Logo + Stacked Market Title/Count + View Toggle */}
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMarketSwitcherOpen(false);
                          setActiveCategoryDropdown(null);
                          if (searchQuery.trim().length >= 2) {
                            setSearchQuery('');
                            setDebouncedSearchQuery('');
                            setIsSearching(false);
                          } else if (searchReturnState) {
                            restoreFromSearchReturn();
                          } else {
                            handleSelectMarket(null);
                          }
                        }}
                        className="w-10 h-10 bg-white hover:bg-gray-50 active:scale-95 text-[#172e63] rounded-full border border-gray-200/85 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all flex items-center justify-center shrink-0 cursor-pointer"
                        title={searchReturnState ? "Axtarış nəticələrinə qayıt" : "Geri qayıt"}
                        aria-label={searchReturnState ? "Axtarış nəticələrinə qayıt" : "Geri qayıt"}
                      >
                        <ArrowLeft className="w-[18px] h-[18px] text-[#172e63]" strokeWidth={2.2} />
                      </button>

                      <div className="relative min-w-0 flex-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveCategoryDropdown(null);
                              setIsMarketSwitcherOpen(prev => !prev);
                            }}
                            title="Bütün marketləri gör və seç"
                            className="w-10 h-10 rounded-xl bg-white border border-gray-200/80 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer hover:bg-gray-50 active:scale-95 transition-all"
                          >
                            {activeMarketObj.logoUrl ? (
                              <img src={activeMarketObj.logoUrl} alt={activeMarketObj.name} className="w-full h-full object-contain p-1" />
                            ) : (
                              <span className={`text-${activeMarketObj.themeColor || 'green'}-700 font-bold text-base`}>{activeMarketObj.logoPlaceholder}</span>
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveCategoryDropdown(null);
                                  setIsMarketSwitcherOpen(prev => !prev);
                                }}
                                title="Bütün marketləri gör və seç"
                                className="flex items-center gap-1 min-w-0 text-left rounded-lg px-1 -mx-1 py-0.5 hover:bg-black/5 active:bg-black/10 transition-colors cursor-pointer group"
                              >
                                <h2 className="text-[15.5px] sm:text-lg font-extrabold text-[#172e63] truncate tracking-tight leading-tight">
                                  {activeMarketObj.name}
                                </h2>
                                <ChevronDown className={`w-4 h-4 text-gray-400 group-hover:text-[#172e63] shrink-0 transition-transform duration-200 ${isMarketSwitcherOpen ? 'rotate-180 text-[#172e63]' : ''}`} />
                              </button>
                              {activeDateStatus.label && (
                                <span className={`hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${activeDateStatus.isActive ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-gray-100 text-gray-500 border-gray-200"}`}>
                                  {activeDateStatus.label}
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-medium text-gray-500 tabular-nums leading-tight mt-0.5">
                              {activeMarketFilteredProducts.length} məhsul
                            </p>
                          </div>
                        </div>

                        {/* Market Switcher Dropdown */}
                        {isMarketSwitcherOpen && (
                          <div className="absolute left-0 top-full mt-2 w-64 sm:w-72 bg-white rounded-2xl shadow-xl border border-gray-200 py-1 z-50 max-h-80 overflow-y-auto animate-[fadeIn_0.15s_ease-out]">
                            <div className="px-3 py-1.5 border-b border-gray-100 flex items-center justify-between text-[11px] font-bold text-gray-400 uppercase tracking-wider sticky top-0 bg-white z-10">
                              <span>Marketlər</span>
                              <button 
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setIsMarketSwitcherOpen(false); }}
                                className="text-gray-400 hover:text-gray-600 p-0.5 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {sortedMarkets.map(m => {
                              const mC = m.catalogs || [];
                              const mCatId = activeCatalogByMarket[m.id] || mC[0]?.id;
                              const mCat = mC.find(c => c.id === mCatId) || mC[0];
                              const mProds = mCat ? (mCat.products || []) : (m.products || []);
                              const mCount = mProds.filter(filterProductForDetail).length;
                              const isCurrent = m.id === activeMarketId;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setIsMarketSwitcherOpen(false);
                                    handleSelectMarket(m.id);
                                  }}
                                  className={`w-full text-left px-3 py-2 text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    isCurrent 
                                      ? 'bg-gray-100 font-bold text-gray-900' 
                                      : 'text-gray-700 hover:bg-gray-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-6 h-6 rounded-lg bg-white border border-gray-200/80 flex items-center justify-center overflow-hidden shrink-0">
                                      {m.logoUrl ? (
                                        <img src={m.logoUrl} alt={m.name} className="w-full h-full object-contain p-0.5" />
                                      ) : (
                                        <span className={`text-${m.themeColor || 'green'}-700 font-bold text-[10px]`}>{m.logoPlaceholder}</span>
                                      )}
                                    </div>
                                    <span className="truncate">{m.name}</span>
                                  </div>
                                  <span className="text-[10px] text-gray-500 bg-gray-100 font-semibold px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                                    {mCount}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: View Mode Toggle (3-lü / 2-li) + Admin buttons */}
                    {(isAdmin || !isSearchViewActive) && (
                      <div className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {!isSearchViewActive && (
                          <div className="flex items-center bg-white p-0.5 rounded-full border border-gray-200/85 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0" role="group" aria-label="Görünüş rejimi">
                            <button
                              type="button"
                              onClick={() => handleChangeProductViewMode('grid')}
                              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${productViewMode === 'grid' ? 'bg-[#1d4ed8] text-white shadow-2xs' : 'text-gray-500 hover:text-[#172e63]'}`}
                              title="3-lü cərgə"
                            >
                              <Grid3x3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleChangeProductViewMode('two')}
                              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${productViewMode === 'two' ? 'bg-[#1d4ed8] text-white shadow-2xs' : 'text-gray-500 hover:text-[#172e63]'}`}
                              title="2-li cərgə"
                            >
                              <Grid2x2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            </button>
                          </div>
                        )}

                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setAdminSortByDiscount(prev => !prev);
                                setDetailStartOffset(0);
                                setVisibleDetailCount(24);
                              }}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full font-bold text-[11px] sm:text-xs border transition-all cursor-pointer active:scale-95 ${
                                adminSortByDiscount
                                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                  : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                              }`}
                              title="Məhsulları ən yüksək endirim faizinə görə sırala"
                            >
                              <Percent className="w-3.5 h-3.5" />
                              <span className="sm:hidden">Endirim</span>
                              <span className="hidden sm:inline">Ən yüksək endirim</span>
                            </button>
                            <button 
                              onClick={() => { setActiveMarketId(activeMarketObj.id); handleAddProductManually(); }} 
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full font-bold text-[11px] sm:text-xs bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> <span className="hidden md:inline">Əllə Əlavə et</span>
                            </button>
                            <button 
                              onClick={() => { setActiveMarketId(activeMarketObj.id); setIsScannerOpen(true); }} 
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full font-bold text-[11px] sm:text-xs shadow-2xs transition-all bg-${activeMarketObj.themeColor || 'green'}-600 hover:bg-${activeMarketObj.themeColor || 'green'}-700 text-white active:scale-95 cursor-pointer`}
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isStreaming && activeMarketId === activeMarketObj.id ? 'animate-spin' : ''}`} /> <span className="hidden md:inline">Kataloqu Yenilə</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Horizontal Side-by-Side Categories Strip Directly Under Market Name */}
                  {!isSearchViewActive && activeMarketHasCategories && !(isAdmin && adminSortByDiscount) && activeMarketCategoriesWithCounts.length > 0 && (() => {
                    const activeStickyCategoryName = scrolledCategoryInfo?.name || activeMarketCategoriesWithCounts[0]?.name || '';
                    return (
                      <div
                        ref={categoryStripScrollRef}
                        className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide touch-pan-x pb-0.5"
                      >
                        {activeMarketCategoriesWithCounts.map((cat) => {
                          const isUpcomingCat = cat.name === UPCOMING_CATEGORY_NAME;
                          const isActiveCat = activeStickyCategoryName === cat.name;
                          return (
                            <button
                              key={`sticky-pill-${cat.name}`}
                              ref={isActiveCat ? activeCategoryPillRef : undefined}
                              type="button"
                              onClick={() => {
                                const cIdx = activeMarketCategoryColorIndexMap.get(cat.name) ?? 0;
                                setScrolledCategoryInfo({ name: cat.name, count: cat.count, colorIdx: cIdx });
                                scrollToActiveCategorySection(cat.name);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-bold border transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                                isActiveCat
                                  ? (isUpcomingCat
                                      ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                                      : 'bg-[#1d4ed8] text-white border-[#1d4ed8] shadow-xs')
                                  : (isUpcomingCat
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/70'
                                      : 'bg-white text-[#172e63] border-gray-200/85 hover:border-gray-300 shadow-[0_1px_2px_rgba(0,0,0,0.02)]')
                              }`}
                            >
                              {isUpcomingCat && (
                                <Clock className={`w-3.5 h-3.5 shrink-0 ${isActiveCat ? 'text-white' : 'text-emerald-600'}`} />
                              )}
                              <span>{cat.name}</span>
                              <span
                                className={`text-[11px] sm:text-xs font-semibold tabular-nums leading-none ${
                                  isActiveCat
                                    ? 'text-white/75'
                                    : isUpcomingCat
                                      ? 'text-emerald-700 font-extrabold'
                                      : 'text-gray-400'
                                }`}
                              >
                                {cat.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </>
          ) : null}
        </div>
        
        {previousViewState && (
           <div className="bg-blue-600 text-white sticky top-[200px] sm:top-[190px] z-40 shadow-md">
               <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between">
                   <div className="flex items-center gap-2 text-sm font-medium">
                       <ShoppingCart className="w-4 h-4" />
                       <span>Seçilmiş məhsula baxırsınız.</span>
                   </div>
                   <button 
                     onClick={handleRestorePreviousView}
                     className="flex items-center gap-2 bg-white/20 hover:bg-white/30 px-3 py-1 rounded-lg text-sm font-bold transition-colors"
                   >
                       <ArrowLeft className="w-4 h-4" />
                       Geri Qayıt
                   </button>
               </div>
           </div>
        )}
        
        {isAdmin && (
          <div className="px-4 py-1 text-xs text-center font-bold bg-gray-900 text-white">
            {isCloudConnected ? "Supabase Canlı Bağlantı" : "Lokal Rejim"}
          </div>
        )}

        {isAdmin && (
          <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 mt-2 flex justify-end gap-2 flex-wrap">
            <button
              onClick={() => {
                setAdManagerInitialTab('featured');
                setAdManagerEditId(null);
                setIsFeaturedAdModalOpen(true);
              }}
              className="flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg hover:bg-amber-100 transition-colors border border-amber-200 shadow-sm cursor-pointer"
              title="Örnəklər sırasındakı reklamları idarə et"
            >
              <Megaphone className="w-3.5 h-3.5" />
              Reklam (Örnək){featuredAds.length > 0 ? ` (${featuredAds.length})` : ''}
            </button>
            <button
              onClick={() => {
                setAdManagerInitialTab('swipe');
                setAdManagerEditId(null);
                setIsFeaturedAdModalOpen(true);
              }}
              className="flex items-center gap-1.5 text-xs font-bold text-orange-700 bg-orange-50 px-3 py-1.5 rounded-lg hover:bg-orange-100 transition-colors border border-orange-200 shadow-sm cursor-pointer"
              title="Hər 5 və 10 sürüşdürmədə çıxan reklamları idarə et"
            >
              <Layers className="w-3.5 h-3.5" />
              Kaydırma Reklamı{swipeAds.length > 0 ? ` (${swipeAds.length})` : ''}
            </button>
            <button
              onClick={() => {
                setAdManagerInitialTab('upcoming');
                setAdManagerEditId(null);
                setIsFeaturedAdModalOpen(true);
              }}
              className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors border border-emerald-200 shadow-sm cursor-pointer"
              title="Sabahkı endirim bannerlərini və məhsullarını idarə et"
            >
              <Clock className="w-3.5 h-3.5" />
              Sabahkı Endirimlər{upcomingCampaigns.length > 0 ? ` (${upcomingCampaigns.length})` : ''}
            </button>
            <button 
              onClick={() => setOpportunityInstagramIndex(0)}
              className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition-colors border border-emerald-200 shadow-sm cursor-pointer"
              title="Fürsətlər üçün Instagram şəklini hazırla və indir"
            >
              <Download className="w-3.5 h-3.5" />
              Fürsət Şəkli (IG)
            </button>
            <button 
              onClick={() => setIsAddMarketModalOpen(true)}
              className="flex items-center gap-2 text-xs font-bold text-green-600 bg-green-50 px-3 py-1.5 rounded-lg hover:bg-green-100 transition-colors border border-green-100"
            >
              <Plus className="w-3 h-3" />
              Yeni Market
            </button>
            <button 
              onClick={() => setIsDatabaseModalOpen(true)}
              className="flex items-center gap-2 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors border border-blue-100"
            >
              <Database className="w-3 h-3" />
              Supabase Ayarları
            </button>
            <button
              type="button"
              onClick={() => setIsAdminPushModalOpen(true)}
              className="flex items-center gap-1.5 text-xs font-bold text-purple-700 bg-purple-50 px-3 py-1.5 rounded-lg hover:bg-purple-100 transition-colors border border-purple-200 shadow-sm cursor-pointer"
              title="Bildirişə icazə verən bütün cihazlara Web Push göndər"
            >
              <BellRing className="w-3.5 h-3.5" />
              Bildiriş Göndər
            </button>
          </div>
        )}

        {isStreaming && (
          <div className={`bg-${accentColor}-600 text-white px-4 py-3 shadow-md sticky top-[200px] md:top-[190px] z-50 transition-all`}>
            <div className="max-w-6xl mx-auto flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="font-medium">Kataloq Taranır...</span>
              </div>
            </div>
          </div>
        )}

        <div className={`max-w-6xl mx-auto w-full px-2.5 sm:px-6 lg:px-8 ${isSearchResultsViewportMode ? 'pt-0 pb-6 md:pb-8' : 'pt-1.5 pb-6 md:pt-3 md:pb-8'}`}>
          <main className="w-full">
            <h1 className="sr-only">endirim.net – Market Endirimləri və Qiymət Müqayisəsi</h1>

            {isStandalone && !isSearchResultsViewportMode && (notifPermission !== 'granted' || !notifPrefs.enabled) && (
              <div className="mb-3 sm:mb-4 bg-gradient-to-r from-emerald-50 via-white to-emerald-50/80 border border-emerald-200/90 rounded-2xl px-3 sm:px-4 py-2.5 sm:py-3 shadow-xs flex items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <BellRing className="w-4 h-4" />
                  </div>
                  <p className="text-xs sm:text-sm font-extrabold text-gray-900 leading-snug">
                    Endirimlərdən xəbərdar olmaq üçün bildirişləri açın
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (notifPermission === 'granted') {
                      handleUpdateNotifPrefs({ ...notifPrefs, enabled: true, newDiscounts: true });
                      return;
                    }
                    if (notifPermission === 'default') {
                      if (!notifPrefs.enabled) {
                        handleUpdateNotifPrefs({ ...notifPrefs, enabled: true, newDiscounts: true });
                      }
                      const nextStatus = await handleRequestNotificationPermission();
                      if (nextStatus !== 'granted') {
                        setIsNotifModalOpen(true);
                      }
                      return;
                    }
                    setIsNotifModalOpen(true);
                  }}
                  className="shrink-0 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-extrabold shadow-2xs transition-all cursor-pointer whitespace-nowrap"
                >
                  Bildirişləri aç
                </button>
              </div>
            )}

            {showFavorites ? (
               <div className={`max-w-3xl md:max-w-4xl mx-auto ${favorites.length > 0 ? 'pb-32 sm:pb-36' : ''}`}>
                  <div
                    style={{ top: `${stickyHeaderHeight}px` }}
                    className="sticky z-30 bg-white/95 backdrop-blur-md border border-gray-200/90 rounded-xl px-2.5 sm:px-3.5 py-2 mb-4 sm:mb-6 shadow-xs flex items-center justify-between gap-2 transition-[top] duration-150"
                  >
                    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setShowFavorites(false)}
                        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gray-700 hover:text-green-700 active:scale-95 transition-all cursor-pointer shrink-0"
                        title="Ana səhifəyə qayıt"
                      >
                        <div className="w-6 h-6 rounded-lg bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-600 shadow-2xs shrink-0">
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </div>
                        <span>Geri</span>
                      </button>
                      <span className="h-4 w-px bg-gray-200 shrink-0" aria-hidden="true" />
                      <h2 className="text-sm sm:text-base font-bold text-gray-900 flex items-center gap-1.5 truncate">
                         <Heart className="w-4 h-4 text-red-500 fill-current shrink-0" />
                         <span className="truncate">Seçilənlər</span>
                      </h2>
                    </div>
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <span className="text-[11px] sm:text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full whitespace-nowrap">{favorites.length} məhsul</span>
                      <button
                        type="button"
                        onClick={handleAdminClick}
                        className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                          isAdmin
                            ? 'bg-red-100 text-red-600 hover:bg-red-200'
                            : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100'
                        }`}
                        title={isAdmin ? "Admin Çıxışı" : "Admin Girişi"}
                        aria-label={isAdmin ? "Admin Çıxışı" : "Admin Girişi"}
                      >
                        <Plus className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                      </button>
                    </div>
                  </div>
                  {favorites.length > 0 ? (
                      <div className={`grid grid-cols-2 gap-2.5 sm:gap-4 transition-all duration-300 ${isSearching ? 'blur-sm opacity-60' : ''}`}>
                         {favorites.map((product, index) => {
                            const market = displayMarkets.find(m => m.id === product.marketId);
                            const marketName = market?.name || 'Naməlum Market';
                            const cheaperAlt = market ? getCheaperAlternative(product, market.id) : null;
                            return (
                              <div key={`${product.marketId}-${product.productName}-${index}`} className="relative h-full">
                                 <div className="absolute top-0 left-0 right-0 bg-gray-900/5 text-[10px] font-bold text-center py-0.5 rounded-t-xl z-0 text-gray-500 truncate px-2">{marketName}</div>
                                 <div className="pt-4 h-full">
                                    <ProductCard 
                                      product={product} 
                                      accentColor={market?.themeColor || 'gray'}
                                      catalogEndDate={market?.catalogs?.[0]?.endDate}
                                      isAdmin={isAdmin}
                                      variant="compact"
                                      isListMode={false}
                                      isThreeColMobile={false}
                                      hasCheaperAlternative={Boolean(cheaperAlt)}
                                      cheaperAlternative={cheaperAlt}
                                      onClick={() => {
                                        if (!isAdmin) {
                                          const favList = favorites.map(f => {
                                            const fMkt = displayMarkets.find(m => m.id === f.marketId);
                                            return {
                                              product: f,
                                              marketName: fMkt?.name || 'Naməlum Market',
                                              marketId: f.marketId,
                                              catalogEndDate: fMkt?.catalogs?.[0]?.endDate
                                            };
                                          });
                                          setViewProduct({
                                            product,
                                            marketName,
                                            marketId: product.marketId,
                                            catalogEndDate: market?.catalogs?.[0]?.endDate,
                                            productList: favList,
                                            currentIndex: index
                                          });
                                        }
                                      }}
                                      isFavorite={true}
                                      onToggleFavorite={() => toggleFavorite(product, product.marketId)}
                                      onExportInstagram={isAdmin ? () => {
                                        void import('./components/OpportunityInstagramModal').then((m) =>
                                          m.exportGeneralProductPosterPng(
                                            product,
                                            {
                                              id: market?.id || product.marketId,
                                              name: marketName,
                                              logoUrl: market?.logoUrl,
                                              logoPlaceholder: market?.logoPlaceholder || marketName[0] || 'M'
                                            },
                                            market?.catalogs?.[0]?.endDate
                                          )
                                        );
                                      } : undefined}
                                    />
                                 </div>
                              </div>
                            );
                         })}
                      </div>
                  ) : (
                    <div className="text-center py-24 bg-white rounded-3xl border-2 border-dashed border-gray-100">
                      <Heart className="w-16 h-16 mx-auto text-gray-100 mb-4" />
                      <h3 className="text-lg font-bold text-gray-900 mb-2">Heç bir məhsul seçilməyib</h3>
                      <button onClick={handleResetApp} className="mt-4 bg-green-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-green-700 transition-colors">Kəşf et</button>
                    </div>
                  )}
               </div>
            ) : showUpcomingView ? (
                <div className="relative pb-28 sm:pb-32">
                  {(() => {
                    const effectiveActiveUpcomingId =
                      activeUpcomingMarketId && upcomingMarketGroups.some(g => g.market.id === activeUpcomingMarketId)
                        ? activeUpcomingMarketId
                        : (upcomingMarketGroups[0]?.market.id ?? null);

                    const modalUpcomingList = upcomingMarketGroups.flatMap(({ market, products }) => {
                      const mEndDate = market.catalogs?.[0]?.endDate;
                      return products.map(p => ({
                        product: p,
                        marketName: market.name,
                        marketId: market.id,
                        catalogEndDate: mEndDate,
                      }));
                    });

                    return (
                      <>
                        <div
                          ref={upcomingTopBarRef}
                          style={{ top: `${stickyHeaderHeight}px` }}
                          className={`sticky z-30 -mx-2.5 sm:-mx-6 lg:-mx-8 bg-gray-100/95 backdrop-blur-md border-t border-gray-200/70 pt-2 transition-[top] duration-150 ${
                            upcomingMarketGroups.length > 0 ? 'pb-0 space-y-1.5' : 'pb-2 border-b border-gray-200/90'
                          }`}
                        >
                          <div className="px-2.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => setShowUpcomingView(false)}
                                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gray-700 hover:text-green-700 active:scale-95 transition-colors cursor-pointer shrink-0"
                                title="Ana səhifəyə qayıt"
                              >
                                <div className="w-6 h-6 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-600 shadow-2xs shrink-0">
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </div>
                                <span>Geri</span>
                              </button>
                              <span className="h-4 w-px bg-gray-300/80 shrink-0" aria-hidden="true" />
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
                                <span className="text-xs sm:text-sm font-black text-gray-900 truncate">
                                  Sabah başlayan endirimlər
                                </span>
                                <span className="inline-flex items-center text-[11px] sm:text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200/90 px-2 py-0.5 rounded-full shrink-0 tabular-nums leading-none whitespace-nowrap">
                                  {totalUpcomingProductsCount}<span className="hidden min-[380px]:inline">&nbsp;nəticə</span>
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center bg-white/80 p-0.5 rounded-lg border border-gray-200/90 shrink-0" role="group" aria-label="Görünüş rejimi">
                              <button
                                type="button"
                                onClick={() => handleChangeProductViewMode('grid')}
                                className={`p-1 sm:p-1.5 rounded-md transition-colors cursor-pointer ${productViewMode === 'grid' ? 'bg-emerald-50 text-emerald-600 shadow-2xs' : 'text-gray-500 hover:text-gray-700'}`}
                                title="3-lü cərgə"
                              >
                                <Grid3x3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChangeProductViewMode('two')}
                                className={`p-1 sm:p-1.5 rounded-md transition-colors cursor-pointer ${productViewMode === 'two' ? 'bg-emerald-50 text-emerald-600 shadow-2xs' : 'text-gray-500 hover:text-gray-700'}`}
                                title="2-li cərgə"
                              >
                                <Grid2x2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                              </button>
                            </div>
                          </div>

                          {upcomingMarketGroups.length > 0 && (
                            <div
                              ref={upcomingChipsRowRef}
                              style={{ boxShadow: 'inset 0 -1px 0 0 rgba(209, 213, 219, 0.9)' }}
                              className="px-2.5 sm:px-6 lg:px-8 flex items-end gap-1 sm:gap-1.5 overflow-x-auto scrollbar-hide pt-1"
                            >
                              {upcomingMarketGroups.map(({ market, products }, idx) => {
                                const shortName = getShortMarketLabel(market.name);
                                const isActiveChip = effectiveActiveUpcomingId === market.id;
                                return (
                                  <button
                                    key={`upcoming-jump-${market.id}`}
                                    type="button"
                                    onClick={() => scrollToUpcomingMarket(market.id, idx)}
                                    aria-label={formatUpcomingMarketSentence(market.name, products.length)}
                                    title={formatUpcomingMarketSentence(market.name, products.length)}
                                    className={
                                      isActiveChip
                                        ? 'relative z-20 inline-flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-t-xl border bg-white text-gray-900 border-gray-200/90 border-b-white shrink-0 cursor-pointer select-none transition-colors duration-150'
                                        : 'relative z-10 inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-t-xl border border-transparent bg-white/60 hover:bg-white/95 text-gray-600 hover:text-gray-900 shrink-0 cursor-pointer select-none transition-colors duration-150'
                                    }
                                  >
                                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-gray-200/90 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                                      {market.logoUrl ? (
                                        <img src={market.logoUrl} alt={market.name} className="w-full h-full object-contain p-0.5" />
                                      ) : (
                                        <span className={`text-${market.themeColor || 'green'}-700 font-black text-sm sm:text-base`}>
                                          {market.logoPlaceholder}
                                        </span>
                                      )}
                                    </div>
                                    {isActiveChip && (
                                      <>
                                        <span className="text-sm sm:text-base font-extrabold tracking-tight text-gray-900">
                                          {shortName}
                                        </span>
                                        <span className="inline-flex items-center justify-center min-w-[22px] px-1.5 sm:px-2 py-0.5 rounded-full text-[11px] sm:text-xs font-extrabold leading-none bg-emerald-600 text-white">
                                          {products.length}
                                        </span>
                                      </>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="pt-2.5 sm:pt-3">
                          {upcomingMarketGroups.length === 0 ? (
                            <div className="flex items-center justify-center py-16 px-4">
                              <div className="text-center py-12 px-6 bg-gray-50/80 rounded-2xl border border-gray-200/80 max-w-sm w-full">
                                <Clock className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                                <p className="text-sm sm:text-base font-bold text-gray-700">Sabah başlayan endirim tapılmadı</p>
                                <button
                                  type="button"
                                  onClick={() => setShowUpcomingView(false)}
                                  className="mt-4 bg-emerald-600 text-white px-5 py-2 rounded-xl text-sm font-bold hover:bg-emerald-700 transition-colors cursor-pointer"
                                >
                                  Ana səhifəyə qayıt
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div ref={upcomingListScrollRef} className="relative [overflow-anchor:none]">
                              {upcomingMarketGroups.map(({ market, products }) => {
                                const marketEndDate = market.catalogs?.[0]?.endDate;
                                return (
                                  <SearchMarketResultCard
                                    key={`upcoming-group-${market.id}`}
                                    market={market}
                                    filteredProducts={products}
                                    productViewMode={productViewMode}
                                    isAdmin={isAdmin}
                                    isFavorite={isFavorite}
                                    onToggleFavorite={toggleFavorite}
                                    headerMode="compact-name"
                                    compactSublabel={formatUpcomingMarketSentence(market.name, products.length)}
                                    onProductClick={(product) => {
                                      if (!isAdmin) {
                                        const clickedIdx = modalUpcomingList.findIndex(
                                          item => item.product === product && item.marketId === market.id
                                        );
                                        setViewProduct({
                                          product,
                                          marketName: market.name,
                                          marketId: market.id,
                                          catalogEndDate: marketEndDate,
                                          productList: modalUpcomingList,
                                          currentIndex: clickedIdx >= 0 ? clickedIdx : 0,
                                        });
                                      }
                                    }}
                                    onEditProduct={(product) => handleEditFromSearch(product, market.id)}
                                  />
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
            ) : (
              <>
                 {(searchQuery.trim().length >= 2 || debouncedSearchQuery.trim().length >= 2 || debouncedMaxPrice.length > 0) ? (
                  <div className="relative">
                    <div>
                        {/* Sabit Top Bar: Geri düyməsi, Görünüş seçimi və bərabər hizalı Market tabları */}
                        {(() => {
                          const matchedActiveIdx = activeSearchMarketId
                            ? filteredMarketData.findIndex(m => m.id === activeSearchMarketId)
                            : -1;
                          const effectiveActiveIdx =
                            matchedActiveIdx >= 0
                              ? matchedActiveIdx
                              : Math.min(searchFloorMarketIdx, Math.max(0, filteredMarketData.length - 1));
                          const effectiveActiveId = filteredMarketData[effectiveActiveIdx]?.id;
                          const isSearchPending =
                            isSearching ||
                            (searchQuery.trim().length >= 2 && searchQuery.trim() !== debouncedSearchQuery.trim());
                          const displayedQueryText = (isSearchPending ? searchQuery : debouncedSearchQuery).trim();

                          return (
                            <>
                              <div
                                ref={searchTopBarRef}
                                style={{ top: `${isSearchResultsViewportMode ? 0 : stickyHeaderHeight}px` }}
                                className={`sticky z-30 -mx-2.5 sm:-mx-6 lg:-mx-8 bg-[#f6f8f7]/95 backdrop-blur-md pt-2.5 transition-[top] duration-150 ${
                                  !isSearchPending && filteredMarketData.length > 0 ? 'pb-0 space-y-2' : 'pb-2.5 border-b border-gray-200/80'
                                }`}
                              >
                                <div className="px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
                                  {displayedQueryText.length > 0 ? (
                                      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (preSearchMarketOriginRef.current) {
                                              restorePreSearchMarketOrigin('');
                                              return;
                                            }
                                            searchOriginMarketIdRef.current = null;
                                            originAutoAlignRef.current = false;
                                            pendingHydrationAnchorRef.current = null;
                                            setUpwardHydrateEnabled(false);
                                            setActiveSearchMarketId(null);
                                            setSearchQuery('');
                                            setDebouncedSearchQuery('');
                                            setIsSearching(false);
                                          }}
                                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-gray-50 active:scale-95 text-[#172e63] border border-gray-200/85 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex items-center justify-center transition-all cursor-pointer shrink-0"
                                          title="Axtarışı təmizlə və geri qayıt"
                                          aria-label="Axtarışı təmizlə və geri qayıt"
                                        >
                                          <ArrowLeft className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#172e63]" strokeWidth={2.2} />
                                        </button>
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
                                          <span className="text-sm sm:text-base font-extrabold text-[#172e63] truncate">
                                            {displayedQueryText}
                                          </span>
                                          {!isSearchPending && (
                                            <span className="inline-flex items-center text-[11px] sm:text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200/90 px-2 py-0.5 rounded-full shrink-0 tabular-nums leading-none whitespace-nowrap">
                                              {totalSearchResultsCount}<span className="hidden min-[380px]:inline">&nbsp;nəticə</span>
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-sm sm:text-base font-extrabold text-[#172e63]">Nəticələr</span>
                                        {!isSearchPending && (
                                          <span className="inline-flex items-center text-[11px] sm:text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200/90 px-2 py-0.5 rounded-full shrink-0 tabular-nums leading-none">
                                            {totalSearchResultsCount} nəticə
                                          </span>
                                        )}
                                      </div>
                                    )}

                                  <div className="flex items-center bg-white p-0.5 rounded-full border border-gray-200/85 shadow-[0_1px_2px_rgba(0,0,0,0.04)] shrink-0" role="group" aria-label="Görünüş rejimi">
                                    <button
                                      type="button"
                                      onClick={() => handleChangeProductViewMode('grid')}
                                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${productViewMode === 'grid' ? 'bg-[#1d4ed8] text-white shadow-2xs' : 'text-gray-500 hover:text-[#172e63]'}`}
                                      title="3-lü cərgə"
                                    >
                                      <Grid3x3 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleChangeProductViewMode('two')}
                                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${productViewMode === 'two' ? 'bg-[#1d4ed8] text-white shadow-2xs' : 'text-gray-500 hover:text-[#172e63]'}`}
                                      title="2-li cərgə"
                                    >
                                      <Grid2x2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                                    </button>
                                  </div>
                                </div>

                                {!isSearchPending && filteredMarketData.length > 0 && (
                                  <div
                                    ref={searchChipsRowRef}
                                    style={{ boxShadow: 'inset 0 -1px 0 0 #000000' }}
                                    className="px-2.5 sm:px-6 lg:px-8 flex items-end gap-1 sm:gap-1.5 overflow-x-auto scrollbar-hide pt-1"
                                  >
                                    {filteredMarketData.map((m, idx) => {
                                      const shortName = m.name.replace(/\s+market$/i, '').trim().split(/\s+/)[0] || m.name;
                                      const isActiveChip = effectiveActiveId === m.id;
                                      return (
                                        <button
                                          key={`search-jump-${m.id}`}
                                          data-search-chip-id={m.id}
                                          type="button"
                                          onClick={() => scrollToSearchMarketIndex(idx)}
                                          aria-label={`${m.name} (${m.filteredProducts.length} məhsul)`}
                                          className={
                                            isActiveChip
                                              ? 'relative z-20 inline-flex items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-t-xl border bg-white text-gray-900 border-black border-b-white shrink-0 cursor-pointer select-none transition-colors duration-150'
                                              : 'relative z-10 inline-flex items-center justify-center px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-t-xl border border-transparent bg-white/60 hover:bg-white/95 text-gray-600 hover:text-gray-900 shrink-0 cursor-pointer select-none transition-colors duration-150'
                                          }
                                          title={`${m.name} (${m.filteredProducts.length} məhsul)`}
                                        >
                                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-gray-200/90 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                                            {m.logoUrl ? (
                                              <img src={m.logoUrl} alt={m.name} className="w-full h-full object-contain p-0.5" />
                                            ) : (
                                              <span className={`text-${m.themeColor || 'green'}-700 font-black text-sm sm:text-base`}>
                                                {m.logoPlaceholder}
                                              </span>
                                            )}
                                          </div>
                                          {isActiveChip && (
                                            <>
                                              <span className="text-sm sm:text-base font-extrabold tracking-tight text-gray-900">
                                                {shortName}
                                              </span>
                                              <span className="inline-flex items-center justify-center min-w-[22px] px-1.5 sm:px-2 py-0.5 rounded-full text-[11px] sm:text-xs font-extrabold leading-none bg-emerald-600 text-white">
                                                {m.filteredProducts.length}
                                              </span>
                                            </>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {searchMarketToast && (
                                <div
                                  key={searchMarketToast.key}
                                  className="fixed inset-x-0 top-1/2 -translate-y-1/2 z-50 pointer-events-none px-4 flex justify-center"
                                  aria-live="polite"
                                >
                                  <div className="inline-flex items-center gap-3 bg-white text-black px-4 py-2.5 rounded-2xl shadow-2xl border border-gray-200/90 animate-[fadeIn_0.18s_ease-out] max-w-xs sm:max-w-sm">
                                    <div className="w-8 h-8 rounded-xl bg-gray-50 border border-gray-200/90 flex items-center justify-center overflow-hidden shrink-0">
                                      {searchMarketToast.logoUrl ? (
                                        <img
                                          src={searchMarketToast.logoUrl}
                                          alt={searchMarketToast.marketName}
                                          className="w-full h-full object-contain p-0.5"
                                        />
                                      ) : (
                                        <span className={`text-${searchMarketToast.themeColor || 'green'}-700 font-black text-sm`}>
                                          {searchMarketToast.logoPlaceholder}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-sm sm:text-base font-black tracking-tight text-black truncate">
                                      {searchMarketToast.message}
                                    </span>
                                  </div>
                                </div>
                              )}

                              <div className="pt-2.5 sm:pt-3">
                                {isSearchPending ? (
                                  <div className="flex flex-col items-center justify-center py-20 px-4 select-none">
                                    <div className="relative flex items-center justify-center">
                                      <div className="absolute inset-0 bg-emerald-100 rounded-full blur-md opacity-70 animate-pulse" />
                                      <ShoppingCart className="relative w-10 h-10 text-emerald-600 animate-spin" strokeWidth={1.8} />
                                    </div>
                                    <span className="mt-2.5 text-xs sm:text-sm font-bold text-gray-500 animate-pulse">Məhsullar axtarılır...</span>
                                  </div>
                                ) : filteredMarketData.length === 0 ? (
                                    <div className="flex items-center justify-center py-16 px-4">
                                      <div className="text-center py-10 px-6 bg-gray-50/80 rounded-2xl border border-gray-200/80 max-w-md w-full">
                                        <Search className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                                        <p className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight break-words leading-tight">
                                          {(debouncedSearchQuery || searchQuery).trim()}
                                        </p>
                                        <p className="text-xs sm:text-sm font-medium text-gray-500 mt-2">
                                          Hərf səhvi ola bilər — yazılışı yoxlayın
                                        </p>
                                      </div>
                                    </div>
                                ) : (
                                      <div
                                        ref={searchListScrollRef}
                                        data-search-list-scroll="true"
                                        onTouchStart={(e) => {
                                          programmaticSearchScrollUntilRef.current = 0;
                                          const t = e.touches[0];
                                          if (!t) return;
                                          searchSwipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
                                        }}
                                        onTouchMove={(e) => {
                                          const start = searchSwipeStartRef.current;
                                          const t = e.touches[0];
                                          if (start && t && searchFloorMarketIdx > 0 && !upwardHydrateEnabled && t.clientY - start.y > 4 && window.scrollY <= originLandingScrollYRef.current + 40) {
                                            originAutoAlignRef.current = false;
                                            setUpwardHydrateEnabled(true);
                                          }
                                        }}
                                        onTouchEnd={(e) => {
                                          const start = searchSwipeStartRef.current;
                                          searchSwipeStartRef.current = null;
                                          if (!start || filteredMarketData.length <= 1) return;
                                          const t = e.changedTouches[0];
                                          if (!t) return;
                                          const dx = t.clientX - start.x;
                                          const dy = t.clientY - start.y;
                                          const dt = Date.now() - start.time;
                                          if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.8 && dt < 550) {
                                            if (dx < 0 && effectiveActiveIdx < filteredMarketData.length - 1) {
                                              scrollToSearchMarketIndex(effectiveActiveIdx + 1);
                                            } else if (dx > 0 && effectiveActiveIdx > 0) {
                                              scrollToSearchMarketIndex(effectiveActiveIdx - 1);
                                            }
                                          }
                                        }}
                                        onWheel={(e) => {
                                          programmaticSearchScrollUntilRef.current = 0;
                                          if (searchFloorMarketIdx > 0 && !upwardHydrateEnabled && e.deltaY < 0 && window.scrollY <= originLandingScrollYRef.current + 40) {
                                            originAutoAlignRef.current = false;
                                            setUpwardHydrateEnabled(true);
                                          }
                                          if (filteredMarketData.length <= 1) return;
                                          const now = Date.now();
                                          if (now < searchWheelCooldownRef.current) return;
                                          if (Math.abs(e.deltaX) > 28 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.6) {
                                            searchWheelCooldownRef.current = now + 380;
                                            if (e.deltaX > 0 && effectiveActiveIdx < filteredMarketData.length - 1) {
                                              scrollToSearchMarketIndex(effectiveActiveIdx + 1);
                                            } else if (e.deltaX < 0 && effectiveActiveIdx > 0) {
                                              scrollToSearchMarketIndex(effectiveActiveIdx - 1);
                                            }
                                          }
                                        }}
                                        className="relative"
                                      >
                                      {(() => {
                                        let remainingBudget = effectiveSearchRevealLimit;
                                        return filteredMarketData.map((market, idx) => {
                                          const isAboveOrigin = idx < searchFloorMarketIdx;
                                          let marketLimit: number | undefined;
                                          if (!isAboveOrigin) {
                                            if (remainingBudget <= 0) return null;
                                            marketLimit = Math.min(market.filteredProducts.length, remainingBudget);
                                            remainingBudget -= marketLimit;
                                          }
                                          const marketEndDate = market.catalogs?.[0]?.endDate;
                                          return (
                                            <SearchMarketResultCard
                                              key={`search-unified-${market.id}`}
                                              market={market}
                                              filteredProducts={market.filteredProducts}
                                              productViewMode={productViewMode}
                                              isAdmin={isAdmin}
                                              isFavorite={isFavorite}
                                              onToggleFavorite={toggleFavorite}
                                              headerMode="compact-name"
                                              maxProductsToShow={marketLimit}
                                              deferProducts={isAboveOrigin && !effectiveHydratedDeferredIds[market.id]}
                                              disableCardAnimation={isAboveOrigin}
                                            onProductClick={(product) => {
                                              if ((searchQuery || debouncedSearchQuery).trim().length >= 2) {
                                                recordRecentSearch(searchQuery || debouncedSearchQuery, true);
                                              }
                                              if (!isAdmin) {
                                                const modalList = filteredMarketData.flatMap(m => {
                                                  const mEndDate = m.catalogs?.[0]?.endDate;
                                                  return m.filteredProducts.map(p => ({
                                                    product: p,
                                                    marketName: m.name,
                                                    marketId: m.id,
                                                    catalogEndDate: mEndDate
                                                  }));
                                                });
                                                const clickedIdx = modalList.findIndex(
                                                  item => item.product === product && item.marketId === market.id
                                                );
                                                setViewProduct({
                                                  product,
                                                  marketName: market.name,
                                                  marketId: market.id,
                                                  catalogEndDate: marketEndDate,
                                                  productList: modalList,
                                                  currentIndex: clickedIdx >= 0 ? clickedIdx : 0
                                                });
                                              }
                                            }}
                                            onEditProduct={(product) => handleEditFromSearch(product, market.id)}
                                          />
                                        );
                                      });
                                    })()}

                                    {effectiveSearchRevealLimit < displayedFromStartCount && (
                                      <div
                                        ref={searchLoadMoreRef}
                                        className="flex flex-col items-center justify-center py-6 sm:py-8 select-none"
                                      >
                                        <div className="relative flex items-center justify-center">
                                          <div className="absolute inset-0 bg-emerald-100 rounded-full blur-md opacity-70 animate-pulse" />
                                          <ShoppingCart className="relative w-7 h-7 sm:w-8 sm:h-8 text-emerald-600 animate-spin" strokeWidth={1.8} />
                                        </div>
                                        <span className="mt-2 text-[11px] sm:text-xs font-bold text-gray-500 animate-pulse">
                                          Məhsullar yüklənir...
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </>
                          );
                        })()}
                    </div>
                  </div>
                ) : (
                  <>
                    {activeMarketId === null ? (
                      <div className="w-full space-y-3.5 sm:space-y-5">
                        {/* 1. Market Logos Strip with Top-Right Red Product Count Bubbles */}
                        {sortedMarkets.length === 0 && isCloudConnected && !hasCloudMarketsArrived ? (
                          <div className="flex items-start gap-2.5 sm:gap-3.5 md:gap-4 overflow-hidden pt-2.5 pb-1 px-0.5" aria-hidden="true">
                            {Array.from({ length: 6 }).map((_, idx) => (
                              <div key={`logo-skel-${idx}`} className="w-[62px] sm:w-[70px] md:w-[76px] shrink-0 flex flex-col items-center gap-1.5">
                                <div className="w-[56px] h-[56px] sm:w-[64px] sm:h-[64px] md:w-[68px] md:h-[68px] rounded-[18px] bg-slate-200/80 animate-pulse" />
                                <div className="w-10 h-2.5 rounded bg-slate-200/80 animate-pulse" />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="-mx-1 px-1.5 pt-2.5 pb-1 flex items-start gap-2.5 sm:gap-3.5 md:gap-4 overflow-x-auto scrollbar-hide touch-pan-x select-none">
                            {sortedMarkets.map((market) => {
                              const previewCat = market.catalogs && market.catalogs.length > 0 ? market.catalogs[0] : null;
                              const allProds = (market.catalogs && market.catalogs.length > 0)
                                ? market.catalogs.flatMap(c => c.products || [])
                                : (market.products || []);
                              const activeCount = (previewCat ? (previewCat.products || []) : allProds).length;
                              const isExpired = isMarketFullyExpired(market) || (activeCount === 0 && (hasCloudMarketsArrived || totalHomeProductsCount > 0));
                              const mSlug = (market.id || '').toLowerCase();
                              const mName = (market.name || '').toLowerCase();
                              const ringClass = isExpired
                                ? 'border-gray-300 bg-gray-100'
                                : mSlug.includes('oba') || mName.includes('oba')
                                  ? 'border-emerald-600 bg-emerald-50/40'
                                  : mSlug.includes('araz') || mName.includes('araz')
                                    ? 'border-amber-500 bg-amber-50/40'
                                    : mSlug.includes('bravo') || mName.includes('bravo')
                                      ? 'border-lime-500 bg-lime-50/40'
                                      : mSlug.includes('neptun') || mName.includes('neptun')
                                        ? 'border-orange-500 bg-orange-50/40'
                                        : mSlug.includes('bazar') || mName.includes('bazar')
                                          ? 'border-purple-600 bg-purple-50/40'
                                          : mSlug.includes('rahat') || mName.includes('rahat')
                                            ? 'border-rose-500 bg-rose-50/40'
                                            : mSlug.includes('bolmart') || mName.includes('bolmart') || mSlug.includes('al')
                                              ? 'border-red-500 bg-red-50/40'
                                              : 'border-emerald-500 bg-emerald-50/40';
                              const shortName = getShortMarketLabel(market.name);

                              return (
                                <button
                                  key={`story-logo-${market.id}`}
                                  type="button"
                                  onClick={() => handleSelectMarket(market.id)}
                                  className="relative w-[62px] sm:w-[70px] md:w-[76px] shrink-0 flex flex-col items-center gap-1.5 group cursor-pointer active:scale-95 transition-transform"
                                  title={`${market.name}: ${activeCount} məhsul`}
                                >
                                  <div className={`relative w-[56px] h-[56px] sm:w-[64px] sm:h-[64px] md:w-[68px] md:h-[68px] rounded-[18px] p-[2px] border-2 shadow-2xs transition-transform group-hover:scale-105 ${ringClass}`}>
                                    <div className="w-full h-full rounded-[14px] bg-white flex items-center justify-center overflow-hidden">
                                      {market.logoUrl ? (
                                        <img
                                          src={market.logoUrl}
                                          alt={market.name}
                                          className={`w-full h-full object-contain p-1.5 ${isExpired ? 'grayscale-[60%] opacity-75' : ''}`}
                                        />
                                      ) : (
                                        <span className={`font-black text-lg ${isExpired ? 'text-gray-400' : 'text-emerald-700'}`}>
                                          {market.logoPlaceholder}
                                        </span>
                                      )}
                                    </div>
                                    <span
                                      className={`absolute -top-1.5 -right-1.5 min-w-[21px] h-[18px] px-1 rounded-full text-[10px] font-black leading-none flex items-center justify-center border-2 border-[#f6f8f7] shadow-xs tabular-nums ${
                                        activeCount > 0 && !isExpired
                                          ? 'bg-red-600 text-white'
                                          : 'bg-gray-400 text-white'
                                      }`}
                                    >
                                      {activeCount}
                                    </span>
                                  </div>
                                  <span className={`text-[11px] sm:text-xs font-bold leading-tight truncate w-full text-center ${isExpired ? 'text-gray-400' : 'text-gray-800 group-hover:text-emerald-700'}`}>
                                    {shortName}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* 2. Fixed-Height 2-Column Hero Row (never resizes based on image aspect ratio) */}
                        {dailyShockDeals.length === 0 && isCloudConnected && !hasCloudMarketsArrived ? (
                          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:gap-4 h-[112px] min-[400px]:h-[120px] sm:h-[146px] md:h-[164px] items-stretch" aria-hidden="true">
                            <div className="h-full min-h-0 overflow-hidden rounded-[20px] sm:rounded-[26px] bg-gradient-to-br from-[#1d4ed8]/90 to-[#1e3a8a]/90 p-1 sm:p-1.5 pr-2.5 sm:pr-4 md:pr-5 animate-pulse flex items-stretch gap-2 sm:gap-3.5 md:gap-4">
                              <div className="h-full w-[46%] sm:w-[44%] md:w-[42%] max-w-[190px] rounded-[16px] sm:rounded-[20px] bg-white/15 shrink-0" />
                              <div className="flex-1 flex flex-col justify-center gap-2">
                                <div className="h-3 w-24 rounded bg-white/15" />
                                <div className="h-5 w-20 rounded bg-[#ef4444]/40" />
                                <div className="h-4 w-14 rounded bg-white/15" />
                              </div>
                            </div>
                            <div className="h-full min-h-0 overflow-hidden rounded-[20px] sm:rounded-[26px] bg-gradient-to-br from-[#ff5e3a]/85 to-[#e6331a]/85 p-2 sm:p-3 md:p-3.5 animate-pulse" />
                          </div>
                        ) : dailyShockDeals.length > 0 ? (
                          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:gap-4 h-[112px] min-[400px]:h-[120px] sm:h-[146px] md:h-[164px] items-stretch select-none">
                            {/* LEFT HERO: Featured Top Deal (rotates sequentially across diverse top-% deals on each page refresh) */}
                            {(() => {
                              const shockTopPoolCount = dailyShockDeals.length;
                              const leadIndex = shockTopPoolCount > 0 ? (PAGE_VISIT_SEQ % shockTopPoolCount) : 0;
                              const leadDeal = dailyShockDeals[leadIndex] || dailyShockDeals[0];
                              const leadNewPrice = String(leadDeal.product.newPrice ?? '').replace(/\s*₼/g, '').trim();
                              const leadOldPrice = leadDeal.product.oldPrice && leadDeal.product.oldPrice !== '---'
                                ? String(leadDeal.product.oldPrice).replace(/\s*₼/g, '').trim()
                                : '';
                              const leadShortMarket = getShortMarketLabel(leadDeal.market.name);
                              const shockModalList = dailyShockDeals.map((d) => ({
                                product: d.product,
                                marketName: d.market.name,
                                marketId: d.market.id,
                                catalogEndDate: d.catalogEndDate,
                              }));

                              return (
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => {
                                    setViewProduct({
                                      product: leadDeal.product,
                                      marketName: leadDeal.market.name,
                                      marketId: leadDeal.market.id,
                                      catalogEndDate: leadDeal.catalogEndDate,
                                      productList: shockModalList,
                                      currentIndex: leadIndex,
                                    });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setViewProduct({
                                        product: leadDeal.product,
                                        marketName: leadDeal.market.name,
                                        marketId: leadDeal.market.id,
                                        catalogEndDate: leadDeal.catalogEndDate,
                                        productList: shockModalList,
                                        currentIndex: leadIndex,
                                      });
                                    }
                                  }}
                                  className="relative h-full min-h-0 overflow-hidden bg-gradient-to-br from-[#1d4ed8] to-[#1e3a8a] hover:from-[#2563eb] hover:to-[#1d4ed8] rounded-[20px] sm:rounded-[26px] p-1 sm:p-1.5 pr-2.5 sm:pr-4 md:pr-5 text-white flex items-stretch gap-2 sm:gap-3.5 md:gap-4 shadow-md cursor-pointer group transition-all"
                                >
                                  {/* Product image filling nearly full fixed height & left edge with discount badge overlay */}
                                  <div className="relative h-full min-h-0 w-[46%] sm:w-[44%] md:w-[42%] max-w-[190px] bg-white rounded-[16px] sm:rounded-[20px] overflow-hidden shadow-xs shrink-0">
                                    {leadDeal.pct > 0 && (
                                      <span className="absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-10 bg-red-600 text-white text-[9px] sm:text-[10.5px] font-black px-1.5 py-0.5 rounded-full tabular-nums leading-none shadow-sm">
                                        -{leadDeal.pct}%
                                      </span>
                                    )}
                                    <MarketPreviewThumb
                                      product={leadDeal.product}
                                      highRes={true}
                                      className="absolute inset-0 w-full h-full bg-white p-0.5 sm:p-1 flex items-center justify-center overflow-hidden group-hover:scale-105 transition-transform duration-300"
                                    />
                                  </div>

                                  {/* Right info stack: product name + smaller price + market name */}
                                  <div className="min-w-0 flex-1 py-1 sm:py-2 flex flex-col justify-center gap-1 sm:gap-1.5 md:gap-2">
                                    <h3
                                      title={leadDeal.product.productName}
                                      className="text-[11px] min-[380px]:text-[12px] sm:text-sm md:text-base lg:text-[17px] font-extrabold text-white leading-[1.22] sm:leading-snug line-clamp-2 break-words"
                                    >
                                      {leadDeal.product.productName}
                                    </h3>

                                    <div className="flex items-baseline gap-1.5 sm:gap-2 min-w-0 flex-wrap">
                                      <span className="text-[14.5px] min-[380px]:text-[15.5px] sm:text-lg md:text-xl lg:text-[22px] font-black text-white tabular-nums leading-none">
                                        {leadNewPrice} ₼
                                      </span>
                                      {leadOldPrice && (
                                        <span className="text-[10px] sm:text-xs md:text-[13px] font-semibold text-blue-100/70 line-through tabular-nums leading-none">
                                          {leadOldPrice} ₼
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center">
                                      <span className="inline-flex items-center rounded-md sm:rounded-lg bg-white/95 text-[#1d4ed8] px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-extrabold leading-none whitespace-nowrap shadow-2xs truncate max-w-full">
                                        {leadShortMarket}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* RIGHT HERO: Bitməsinə az qalıb */}
                            {(() => {
                              const endingModalList = endingSoonHeroData.items.map((item) => ({
                                product: item.product,
                                marketName: item.market.name,
                                marketId: item.market.id,
                                catalogEndDate: item.catalogEndDate,
                              }));
                              const miniThumbs = endingSoonHeroData.items.slice(0, 3);

                              return (
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => {
                                    const first = endingSoonHeroData.items[0];
                                    if (!first) return;
                                    setViewProduct({
                                      product: first.product,
                                      marketName: first.market.name,
                                      marketId: first.market.id,
                                      catalogEndDate: first.catalogEndDate,
                                      productList: endingModalList,
                                      currentIndex: 0,
                                    });
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      const first = endingSoonHeroData.items[0];
                                      if (!first) return;
                                      setViewProduct({
                                        product: first.product,
                                        marketName: first.market.name,
                                        marketId: first.market.id,
                                        catalogEndDate: first.catalogEndDate,
                                        productList: endingModalList,
                                        currentIndex: 0,
                                      });
                                    }
                                  }}
                                  className="h-full min-h-0 overflow-hidden bg-gradient-to-br from-[#ff5e3a] to-[#e6331a] hover:from-[#ff6846] hover:to-[#eb3920] rounded-[20px] sm:rounded-[26px] p-2 sm:p-3 md:p-3.5 text-white flex flex-col justify-between gap-1.5 sm:gap-2 shadow-md cursor-pointer transition-all group"
                                >
                                  <div className="flex items-center gap-1 min-w-0 px-0.5 shrink-0">
                                    <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-200 fill-amber-200 shrink-0" />
                                    <h3 className="text-[11.5px] sm:text-sm md:text-base font-black tracking-tight truncate leading-tight">
                                      {endingSoonHeroData.title}
                                    </h3>
                                  </div>

                                  {miniThumbs.length > 0 && (
                                    <div className="grid grid-cols-3 gap-1 sm:gap-2 md:gap-2.5 flex-1 min-h-0 overflow-hidden">
                                      {miniThumbs.map((item, idx) => {
                                        const cleanEndingPrice = String(item.product.newPrice ?? '').replace(/\s*₼/g, '').trim();
                                        return (
                                          <button
                                            key={`ending-thumb-${item.market.id}-${idx}`}
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setViewProduct({
                                                product: item.product,
                                                marketName: item.market.name,
                                                marketId: item.market.id,
                                                catalogEndDate: item.catalogEndDate,
                                                productList: endingModalList,
                                                currentIndex: idx,
                                              });
                                            }}
                                            title={`${item.product.productName} (${cleanEndingPrice} ₼)`}
                                            className="h-full min-h-0 w-full bg-white rounded-[12px] sm:rounded-[16px] p-1 sm:p-1.5 flex flex-col items-center gap-0.5 sm:gap-1 overflow-hidden shadow-xs hover:scale-[1.03] active:scale-95 transition-transform cursor-pointer"
                                          >
                                            <div className="relative w-full flex-1 min-h-0 rounded-[8px] sm:rounded-[10px] overflow-hidden bg-white">
                                              <MarketPreviewThumb
                                                product={item.product}
                                                className="absolute inset-0 w-full h-full bg-white flex items-center justify-center overflow-hidden"
                                              />
                                            </div>
                                            {cleanEndingPrice && (
                                              <span className="shrink-0 text-[9.5px] min-[380px]:text-[10.5px] sm:text-xs md:text-[13px] font-black text-[#172e63] tabular-nums leading-none pb-0.5 truncate max-w-full">
                                                {cleanEndingPrice} ₼
                                              </span>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        ) : null}

                        {/* Total product count above the Markets List */}
                        <div
                          className="flex items-center justify-between px-1 pt-0.5 select-none"
                          style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="text-sm sm:text-base font-black text-[#172e63] tracking-tight select-none"
                              style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                            >
                              Marketlər
                            </span>
                            <button
                              type="button"
                              onClick={() => setIsMarketOrderModalOpen(true)}
                              title="Ən yaxın market sırasını düzəlt"
                              aria-label="Ən yaxın market sırasını düzəlt"
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-xl border transition-all active:scale-90 cursor-pointer ${
                                customMarketOrder.length > 0
                                  ? 'bg-red-100 border-red-400 text-red-700 hover:bg-red-200/70 shadow-2xs'
                                  : 'bg-white border-gray-200 text-gray-500 hover:text-gray-900 hover:bg-gray-50 shadow-2xs'
                              }`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-emerald-700 tabular-nums select-none"
                            style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                          >
                            Cəmi {displayedHomeProductsCount} məhsul
                          </span>
                        </div>

                        {/* Redesigned Markets List - Clean white rounded cards matching Bento + Royal Blue/Red theme */}
                        <div
                          className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 items-stretch select-none"
                          style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                        >
                          {(() => {
                            const marketEntries = sortedMarkets.map((market, marketIdx) => {
                              const previewCatalog = market.catalogs && market.catalogs.length > 0 ? market.catalogs[0] : null;
                              const catEndDate = previewCatalog?.endDate;
                              const allMarketProducts = (market.catalogs && market.catalogs.length > 0)
                                ? market.catalogs.flatMap(c => c.products || [])
                                : (market.products || []);
                              const previewProducts = previewCatalog ? (previewCatalog.products || []) : allMarketProducts;
                              const sourceForCategories = previewProducts.length > 0 ? previewProducts : allMarketProducts;
                              const catalogProductsCount = previewProducts.length;
                              const isMarketExpired = isMarketFullyExpired(market);
                              const activeProductsCount = isMarketExpired
                                ? 0
                                : previewProducts.reduce((acc, p) => {
                                    const cd = calculateDaysLeft(extractProductEndDate(p, catEndDate));
                                    return cd && cd.daysLeft < 0 ? acc : acc + 1;
                                  }, 0);
                              const isMarketGrayed =
                                isMarketExpired ||
                                (catalogProductsCount === 0 && (hasCloudMarketsArrived || totalHomeProductsCount > 0));

                              // Match exact category rotation used inside the market's product list (orderedNormalCategoryGroups)
                              const catOrderMap = new Map<string, DiscountProduct[]>();
                              sourceForCategories.forEach(p => {
                                const cat = (p?.category || 'Digər').trim() || 'Digər';
                                if (!catOrderMap.has(cat)) catOrderMap.set(cat, []);
                                catOrderMap.get(cat)!.push(p);
                              });
                              const categoryGroups = Array.from(catOrderMap.entries()).map(([name, prods]) => {
                                const sortedProds = sortProductsNewestFirstWithExpiredLast(prods, catEndDate);
                                const hasActive = sortedProds.some(p => getProductExpirySortWeight(p, catEndDate) === 0);
                                return { name, products: sortedProds, hasActive };
                              });
                              const activeCategoryGroups = categoryGroups.filter(g => g.hasActive);
                              const expiredCategoryGroups = categoryGroups.filter(g => !g.hasActive);
                              const rotatedActiveGroups = activeCategoryGroups.length > 1
                                ? [
                                    ...activeCategoryGroups.slice(PAGE_VISIT_SEQ % activeCategoryGroups.length),
                                    ...activeCategoryGroups.slice(0, PAGE_VISIT_SEQ % activeCategoryGroups.length),
                                  ]
                                : activeCategoryGroups;
                              const orderedPreviewGroups = [...rotatedActiveGroups, ...expiredCategoryGroups];

                              const previewThumbProducts: DiscountProduct[] = [];
                              const pickedPreviewKeys = new Set<string>();
                              for (const group of orderedPreviewGroups) {
                                if (previewThumbProducts.length >= 3) break;
                                const validInGroup = group.products.filter(
                                  p => p && p.productName && p.newPrice !== '---'
                                );
                                const activeInGroup = validInGroup.filter(
                                  p => getProductExpirySortWeight(p, catEndDate) === 0
                                );
                                const groupPool = activeInGroup.length > 0 ? activeInGroup : validInGroup;
                                const withExplicitImg = groupPool.filter(p => Boolean(getExplicitProductImageUrl(p)));
                                const withoutExplicitImg = groupPool.filter(p => !getExplicitProductImageUrl(p));
                                for (const cand of [...withExplicitImg, ...withoutExplicitImg]) {
                                  if (previewThumbProducts.length >= 3) break;
                                  const key = `${cand.productName}__${cand.newPrice}`;
                                  if (pickedPreviewKeys.has(key)) continue;
                                  pickedPreviewKeys.add(key);
                                  previewThumbProducts.push(cand);
                                }
                              }
                              const isEmptyMarketCard =
                                previewThumbProducts.length === 0 && !(isCloudConnected && !hasCloudMarketsArrived);

                              return {
                                market,
                                marketIdx,
                                catEndDate,
                                activeProductsCount,
                                isMarketGrayed,
                                previewThumbProducts,
                                isEmptyMarketCard,
                                shortMarketName: getShortMarketLabel(market.name),
                              };
                            });

                            const fullMarketEntries = marketEntries.filter(e => !e.isEmptyMarketCard);
                            const emptyMarketEntries = marketEntries.filter(e => e.isEmptyMarketCard);

                            return (
                              <>
                                {fullMarketEntries.map(({ market, marketIdx, catEndDate, activeProductsCount, isMarketGrayed, previewThumbProducts }) => (
                                  <div
                                    key={market.id}
                                    onClick={() => handleSelectMarket(market.id)}
                                    role="button"
                                    tabIndex={0}
                                    aria-label={market.name}
                                    title={`${market.name} — Hamısına bax`}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        handleSelectMarket(market.id);
                                      }
                                    }}
                                    style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                                    className="relative flex flex-col w-full cursor-pointer group select-none"
                                  >
                                    {/* Top-left protruding white market name tab matching card */}
                                    <div className="flex items-end relative z-10 -mb-px pointer-events-none">
                                      <span
                                        className={`inline-flex items-center px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-tl-[14px] rounded-tr-[14px] border border-b-0 text-[13.5px] sm:text-[15px] lg:text-[16px] font-black tracking-tight leading-none max-w-[85%] truncate transition-colors ${
                                          isMarketGrayed
                                            ? 'bg-gray-100 border-gray-300 text-gray-500'
                                            : 'bg-white border-black text-black'
                                        }`}
                                      >
                                        {market.name}
                                      </span>
                                    </div>

                                    {/* Unified seamless card body + right-side smooth white-to-blue arrow strip */}
                                    <div
                                      className={`relative flex items-stretch flex-1 w-full min-w-0 bg-white group-hover:bg-[#fcfdfc] group-active:scale-[0.995] border rounded-[22px] rounded-tl-none overflow-hidden shadow-2xs group-hover:shadow-md transition-all ${
                                        isMarketGrayed ? 'border-gray-300' : 'border-black'
                                      }`}
                                    >
                                      <div className="relative flex-1 min-w-0 p-2 sm:p-2.5 lg:p-3 pr-1 sm:pr-1.5 grid grid-cols-3 gap-1.5 sm:gap-2 lg:gap-2.5 items-stretch">
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); setMarketToEdit(market); }}
                                            className="absolute top-1.5 right-1.5 z-20 p-1 bg-gray-100/95 text-gray-500 rounded-lg hover:bg-gray-200 hover:text-gray-900 shadow-2xs transition-all cursor-pointer"
                                            title="Marketi Düzəlt"
                                          >
                                            <Edit className="w-3 h-3" />
                                          </button>
                                        )}

                                        {/* 3 Detailed Product Previews matching Product List cards */}
                                        {previewThumbProducts.length > 0 ? (
                                          Array.from({ length: 3 }).map((_, slotIdx) => {
                                            const thumbProd = previewThumbProducts[slotIdx];
                                            if (!thumbProd) {
                                              return <div key={`${market.id}-empty-slot-${slotIdx}`} aria-hidden="true" />;
                                            }
                                            const { cleanName, quantity: quantityBadge } = extractQuantityAndCleanName(thumbProd.productName || '');
                                            const displayTitle = quantityBadge ? cleanName : (thumbProd.productName || '');
                                            const cleanPrice = String(thumbProd.newPrice ?? '').replace(/\s*₼/g, '').trim();
                                            const rawOldPrice = thumbProd.oldPrice && thumbProd.oldPrice !== '---'
                                              ? String(thumbProd.oldPrice).replace(/\s*₼/g, '').trim()
                                              : '';
                                            const newPriceNum = parsePriceNumber(cleanPrice);
                                            const oldPriceNum = parsePriceNumber(rawOldPrice);
                                            const showOldPrice = Boolean(
                                              rawOldPrice &&
                                              rawOldPrice !== cleanPrice &&
                                              Number.isFinite(oldPriceNum) &&
                                              (!Number.isFinite(newPriceNum) || oldPriceNum > newPriceNum)
                                            );
                                            const discountBadgeText = formatDiscountBadge(thumbProd);
                                            const rawEndDate = extractProductEndDate(thumbProd, catEndDate);
                                            const countdownInfo = calculateDaysLeft(rawEndDate);
                                            const isThumbUpcoming = Boolean((thumbProd as any)._isUpcoming);
                                            const isThumbExpired = Boolean(!isThumbUpcoming && countdownInfo && countdownInfo.daysLeft < 0);
                                            const isDimmed = isMarketGrayed || isThumbExpired;
                                            return (
                                              <div
                                                key={`${market.id}-thumb-${slotIdx}-${thumbProd.productName}`}
                                                className="bg-[#f6f8f7] rounded-xl p-1 sm:p-1.5 flex flex-col h-full overflow-hidden min-w-0"
                                              >
                                                <div className="relative aspect-square w-full rounded-lg bg-white overflow-hidden shrink-0">
                                                  {(discountBadgeText || (isThumbUpcoming && !isThumbExpired)) && (
                                                    <div className="absolute top-1 left-1 z-10 flex flex-col items-start gap-0.5 pointer-events-none">
                                                      {discountBadgeText && (
                                                        <span
                                                          className={`inline-flex items-center justify-center rounded-full px-1.5 py-[2px] text-[8.5px] min-[390px]:text-[9.5px] sm:text-[10.5px] font-extrabold leading-none tracking-tight tabular-nums shadow-2xs whitespace-nowrap ${
                                                            isDimmed ? 'bg-gray-400 text-white' : 'bg-red-500 text-white'
                                                          }`}
                                                        >
                                                          {discountBadgeText}
                                                        </span>
                                                      )}
                                                      {isThumbUpcoming && !isThumbExpired && (
                                                        <span className="inline-flex items-center rounded-full bg-emerald-600 text-white px-1.5 py-[2px] text-[8px] sm:text-[9.5px] font-extrabold leading-none shadow-2xs whitespace-nowrap">
                                                          Sabah
                                                        </span>
                                                      )}
                                                    </div>
                                                  )}

                                                  <MarketPreviewThumb
                                                    product={thumbProd}
                                                    dimmed={isDimmed}
                                                    deferLoad={marketIdx >= 4}
                                                    className="w-full h-full bg-white overflow-hidden relative flex items-center justify-center"
                                                  />

                                                  {!isThumbUpcoming && countdownInfo && countdownInfo.daysLeft >= 0 && (
                                                    <div
                                                      className="absolute bottom-1 left-1 z-10 pointer-events-none max-w-[calc(100%-0.5rem)]"
                                                      title={`Bitmə tarixi: ${countdownInfo.formattedDate}`}
                                                    >
                                                      <span
                                                        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1.5px] text-[8.5px] min-[390px]:text-[9px] sm:text-[10px] font-extrabold leading-snug tracking-tight shadow-2xs whitespace-nowrap ${
                                                          countdownInfo.daysLeft <= 1
                                                            ? 'bg-red-500 text-white'
                                                            : 'bg-amber-400 text-gray-950'
                                                        }`}
                                                      >
                                                        <Clock className="w-2.5 h-2.5 shrink-0" strokeWidth={2.5} />
                                                        <span className="truncate leading-snug">
                                                          <span className="sm:hidden">{countdownInfo.daysLeft <= 1 ? 'Son' : countdownInfo.daysLeft}</span>
                                                          <span className="hidden sm:inline">{countdownInfo.daysLeft <= 1 ? 'Son gün' : `${countdownInfo.daysLeft} gün`}</span>
                                                        </span>
                                                      </span>
                                                    </div>
                                                  )}
                                                </div>

                                                {/* Details matching ProductCard */}
                                                <div className="pt-1.5 px-0.5 pb-0.5 flex-1 flex flex-col justify-between min-w-0">
                                                  <div className="min-w-0">
                                                    <h4
                                                      className={`font-bold tracking-tight leading-[1.22] text-[10.5px] min-[380px]:text-[11px] min-[410px]:text-[11.5px] sm:text-[12.5px] lg:text-[13px] line-clamp-2 min-h-[2.44em] break-words ${
                                                        isDimmed ? 'text-gray-400' : 'text-[#172e63]'
                                                      }`}
                                                      title={thumbProd.productName}
                                                    >
                                                      {displayTitle}
                                                    </h4>
                                                    <div className="mt-0.5 leading-none flex items-center min-w-0">
                                                      {quantityBadge ? (
                                                        <span
                                                          className="text-[9.5px] min-[390px]:text-[10px] sm:text-[11px] font-medium text-gray-400 tracking-tight leading-tight truncate"
                                                          title={`Miqdar / Çəki: ${quantityBadge}`}
                                                        >
                                                          {quantityBadge}
                                                        </span>
                                                      ) : (
                                                        <span
                                                          aria-hidden="true"
                                                          className="text-[9.5px] min-[390px]:text-[10px] sm:text-[11px] leading-tight opacity-0 select-none pointer-events-none"
                                                        >
                                                          &nbsp;
                                                        </span>
                                                      )}
                                                    </div>
                                                  </div>

                                                  {cleanPrice && (
                                                    <div className="mt-1 flex flex-nowrap items-baseline gap-x-1 overflow-hidden min-w-0">
                                                      <span
                                                        className={`text-[12px] min-[380px]:text-[12.5px] min-[410px]:text-[13.5px] sm:text-[14.5px] lg:text-[15px] font-extrabold tracking-tight tabular-nums leading-none shrink-0 whitespace-nowrap ${
                                                          isDimmed ? 'text-gray-400' : 'text-[#172e63]'
                                                        }`}
                                                      >
                                                        {cleanPrice} <span className="text-[0.84em] font-bold">₼</span>
                                                      </span>
                                                      {showOldPrice && (
                                                        <span
                                                          className={`text-[9px] min-[390px]:text-[9.5px] sm:text-[10.5px] lg:text-[11px] font-medium tracking-tight tabular-nums line-through leading-none min-w-0 truncate whitespace-nowrap ${
                                                            isDimmed ? 'text-gray-300' : 'text-gray-400'
                                                          }`}
                                                        >
                                                          {rawOldPrice}
                                                          <span className="hidden sm:inline"> ₼</span>
                                                        </span>
                                                      )}
                                                    </div>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })
                                        ) : (
                                          Array.from({ length: 3 }).map((_, slotIdx) => (
                                            <div key={`slot-${market.id}-${slotIdx}`} className="aspect-square w-full rounded-xl bg-slate-100 animate-pulse" aria-hidden="true" />
                                          ))
                                        )}
                                      </div>

                                      {/* Right-side full-height white arrow & product count strip */}
                                      <div
                                        aria-hidden="true"
                                        className={`flex flex-col items-center justify-center gap-0.5 self-stretch w-8 sm:w-9 shrink-0 pointer-events-none transition-colors ${
                                          isMarketGrayed
                                            ? 'text-gray-400'
                                            : 'text-black'
                                        }`}
                                      >
                                        <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" strokeWidth={3} />
                                        <span className="text-[11px] sm:text-xs font-black tabular-nums leading-none tracking-tight">
                                          {activeProductsCount}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                ))}

                                {isCloudConnected && !hasCloudMarketsArrived && sortedMarkets.length < 6 &&
                                  Array.from({ length: 6 - sortedMarkets.length }).map((_, skIdx) => (
                                    <div
                                      key={`market-skeleton-card-${skIdx}`}
                                      aria-hidden="true"
                                      className="relative flex flex-col w-full select-none"
                                    >
                                      <div className="flex items-end -mb-px">
                                        <div className="h-[26px] sm:h-[30px] w-28 sm:w-32 rounded-tl-[14px] rounded-tr-[14px] bg-white border border-b-0 border-gray-200/90" />
                                      </div>
                                      <div className="relative flex items-stretch flex-1 w-full min-w-0 bg-white border border-gray-200/90 rounded-[22px] rounded-tl-none overflow-hidden shadow-2xs">
                                        <div className="relative flex-1 min-w-0 p-2 sm:p-2.5 lg:p-3 pr-1 sm:pr-1.5 grid grid-cols-3 gap-1.5 sm:gap-2 lg:gap-2.5 items-stretch">
                                          {Array.from({ length: 3 }).map((__, thumbIdx) => (
                                            <div key={`msk-thumb-${skIdx}-${thumbIdx}`} className="bg-[#f6f8f7] rounded-xl p-1 sm:p-1.5 flex flex-col gap-1.5">
                                              <div className="aspect-square w-full rounded-lg bg-slate-200/70 animate-pulse" />
                                              <div className="h-3 w-full rounded bg-slate-200/70 animate-pulse" />
                                              <div className="h-2.5 w-2/3 rounded bg-slate-200/60 animate-pulse" />
                                              <div className="h-3.5 w-1/2 rounded bg-slate-200/80 animate-pulse mt-0.5" />
                                            </div>
                                          ))}
                                        </div>
                                        <div className="w-8 sm:w-9 self-stretch shrink-0 flex flex-col items-center justify-center gap-1">
                                          <div className="w-4 h-3.5 rounded bg-slate-200/80 animate-pulse" />
                                          <div className="w-5 h-2.5 rounded bg-slate-200/70 animate-pulse" />
                                        </div>
                                      </div>
                                    </div>
                                  ))}

                                {emptyMarketEntries.length > 0 && (
                                  <div className="md:col-span-2 flex flex-wrap items-stretch gap-2 sm:gap-2.5">
                                    {emptyMarketEntries.map(({ market, shortMarketName }) => (
                                      <div
                                        key={market.id}
                                        onClick={() => handleSelectMarket(market.id)}
                                        role="button"
                                        tabIndex={0}
                                        aria-label={market.name}
                                        title={market.name}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            handleSelectMarket(market.id);
                                          }
                                        }}
                                        style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                                        className="relative flex-1 min-w-[140px] bg-white hover:bg-gray-50 active:scale-[0.985] border border-gray-200/90 rounded-[20px] p-1.5 sm:p-2 shadow-2xs transition-all cursor-pointer group select-none"
                                      >
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); setMarketToEdit(market); }}
                                            className="absolute top-1.5 right-1.5 z-20 p-1 bg-white/95 text-gray-500 rounded-lg hover:bg-gray-200 hover:text-gray-900 shadow-2xs transition-all cursor-pointer"
                                            title="Marketi Düzəlt"
                                          >
                                            <Edit className="w-3 h-3" />
                                          </button>
                                        )}
                                        <div className="h-full w-full rounded-xl bg-gray-100 group-hover:bg-gray-200/75 text-gray-500 px-2.5 py-2.5 sm:py-3 flex flex-col items-center justify-center gap-1 text-center transition-colors">
                                          <span className="text-xs sm:text-[13px] font-black tracking-tight leading-tight text-gray-500 max-w-full break-words">
                                            {shortMarketName}
                                          </span>
                                          <span className="inline-flex items-center justify-center rounded-lg bg-gray-200/85 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold leading-snug text-gray-500 whitespace-nowrap">
                                            Hamısına bax
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </>
                            );
                          })()}

                          {/* Unified "Sabah başlayan" card cohesive with dark/lime theme */}
                          {upcomingMarketGroups.length > 0 && (
                            <div
                              onClick={() => {
                                captureHomeScrollBeforeLeave();
                                setActiveUpcomingMarketId(upcomingMarketGroups[0]?.market.id ?? null);
                                setShowFavorites(false);
                                setActiveMarketId(null);
                                setShowUpcomingView(true);
                                window.scrollTo({ top: 0, behavior: 'auto' });
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  captureHomeScrollBeforeLeave();
                                  setActiveUpcomingMarketId(upcomingMarketGroups[0]?.market.id ?? null);
                                  setShowFavorites(false);
                                  setActiveMarketId(null);
                                  setShowUpcomingView(true);
                                  window.scrollTo({ top: 0, behavior: 'auto' });
                                }
                              }}
                              style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                              className="relative w-full md:col-span-2 bg-gradient-to-r from-[#1e3a8a] to-[#1d4ed8] hover:from-[#1d4ed8] hover:to-[#2563eb] active:scale-[0.995] border border-blue-400/25 rounded-[22px] p-3 sm:p-3.5 text-white shadow-md transition-all flex items-center justify-between gap-2.5 cursor-pointer group select-none"
                            >
                              <div className="flex items-center gap-2.5 shrink-0">
                                <div className="w-10 h-10 rounded-[14px] bg-[#ef4444] flex items-center justify-center shrink-0 text-white group-hover:scale-105 transition-transform">
                                  <Clock className="w-5 h-5 stroke-[2.3]" />
                                </div>
                                <h3
                                  style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                                  className="flex flex-col leading-[1.08] text-sm sm:text-base font-black tracking-tight text-white select-none"
                                >
                                  <span>Sabah</span>
                                  <span className="text-[#fca5a5]">başlayan</span>
                                </h3>
                              </div>

                              <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto scrollbar-hide select-none">
                                {upcomingMarketGroups.map(({ market: upMarket, products: upProducts }) => (
                                  <div
                                    key={`upcoming-badge-${upMarket.id}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      captureHomeScrollBeforeLeave();
                                      setActiveUpcomingMarketId(upMarket.id);
                                      setShowFavorites(false);
                                      setActiveMarketId(null);
                                      setShowUpcomingView(true);
                                      window.scrollTo({ top: 0, behavior: 'auto' });
                                    }}
                                    className="inline-flex items-center gap-1 bg-[#1e40af]/80 hover:bg-[#2563eb] border border-white/10 rounded-xl px-1.5 py-1 transition-colors shrink-0"
                                    title={`${upMarket.name}: ${upProducts.length} məhsul`}
                                  >
                                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-md bg-white flex items-center justify-center overflow-hidden shrink-0">
                                      {upMarket.logoUrl ? (
                                        <img src={upMarket.logoUrl} alt={upMarket.name} className="w-full h-full object-contain p-0.5" />
                                      ) : (
                                        <span className="text-emerald-700 font-black text-[10px] sm:text-xs">
                                          {upMarket.logoPlaceholder}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-xs sm:text-sm font-black text-[#fecaca] tabular-nums leading-none pr-0.5">
                                      {upProducts.length}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              <span className="w-8 h-8 rounded-full bg-[#ef4444] group-hover:bg-[#f87171] text-white flex items-center justify-center transition-all group-hover:translate-x-0.5 shrink-0">
                                <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Ad Strip Below the Markets List */}
                        {(() => {
                          const activeHorizontalAds = featuredAds.filter(
                            (a) => a.isVisible && ((a.htmlContent || '').trim() || (a.imageUrl || '').trim() || (a.title || '').trim())
                          );
                          const isWaitingCloudAd = activeHorizontalAds.length === 0 && isCloudConnected && !hasCloudBannersArrived;

                          if (isWaitingCloudAd) {
                            return (
                              <div className="h-[76px] sm:h-[118px] md:h-[144px] lg:h-[180px] rounded-2xl bg-sky-100/75 border border-sky-200/70 animate-pulse" aria-hidden="true" />
                            );
                          }

                          if (activeHorizontalAds.length === 0) {
                            return (
                              <div className="relative bg-white rounded-2xl border border-dashed border-amber-300/90 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xs flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0">
                                    <Megaphone className="w-4 h-4 sm:w-5 sm:h-5" />
                                  </div>
                                  <p className="text-xs sm:text-sm font-bold text-gray-700 truncate">
                                    Burda sizin reklamınız ola bilər
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAdManagerInitialTab('featured');
                                        setAdManagerEditId(null);
                                        setIsFeaturedAdModalOpen(true);
                                      }}
                                      className="inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-2xs cursor-pointer transition-colors"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Əlavə et
                                    </button>
                                  )}
                                  <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                                    Reklam
                                  </span>
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div className={activeHorizontalAds.length > 1 ? 'flex gap-2.5 overflow-x-auto scrollbar-hide snap-x snap-mandatory' : ''}>
                              {activeHorizontalAds.map((currentAd) => {
                                const adHtml = (currentAd.htmlContent || '').trim();
                                const adImg = (currentAd.imageUrl || '').trim();
                                const adTitle = (currentAd.title || '').trim();
                                const adLink = normalizeAdLinkUrl(currentAd.link);
                                const adFitMode = currentAd.fitMode === 'contain' ? 'contain' : 'cover';
                                const imgErrKey = `${currentAd.id}::${adImg}`;
                                const isImgErrored = Boolean(erroredAdImgs[imgErrKey]);
                                const showAdHtml = Boolean(adHtml);
                                const showAdImageOnly = Boolean(!showAdHtml && adImg && !isImgErrored && !adTitle);
                                const showAdComposite = Boolean(!showAdHtml && (adTitle || (adImg && !isImgErrored)));

                                let adHostLabel = '';
                                if (adLink) {
                                  try {
                                    adHostLabel = new URL(adLink).hostname.replace(/^www\./, '');
                                  } catch {
                                    adHostLabel = adLink;
                                  }
                                }

                                const bannerHeightClass = activeHorizontalAds.length > 1
                                  ? 'h-[76px] sm:h-[104px] md:h-[96px] lg:h-[116px]'
                                  : 'h-[76px] sm:h-[118px] md:h-[144px] lg:h-[180px]';

                                const innerContent = showAdHtml ? (
                                  <div className={`relative w-full ${bannerHeightClass} rounded-2xl overflow-hidden bg-white border border-gray-200/90 shadow-2xs`}>
                                    <HtmlAdFrame html={adHtml} title={adTitle || 'Reklam'} interactive={false} />
                                    <span className="absolute top-1.5 right-1.5 z-20 text-[10px] font-bold text-gray-600 bg-white/90 px-2 py-0.5 rounded-md shadow-2xs border border-gray-200/80">
                                      Reklam
                                    </span>
                                  </div>
                                ) : showAdImageOnly ? (
                                  <div className={`relative w-full ${bannerHeightClass} rounded-2xl overflow-hidden bg-white border border-gray-200/90 shadow-2xs`}>
                                    <FeaturedAdImage
                                      src={adImg}
                                      alt="Reklam"
                                      fitMode={adFitMode}
                                      onError={() => setErroredAdImgs(prev => ({ ...prev, [imgErrKey]: true }))}
                                    />
                                    <span className="absolute top-1.5 right-1.5 z-20 text-[10px] font-bold text-gray-600 bg-white/90 px-2 py-0.5 rounded-md shadow-2xs border border-gray-200/80">
                                      Reklam
                                    </span>
                                  </div>
                                ) : showAdComposite ? (
                                  <div className="relative w-full bg-white rounded-2xl border border-gray-200/90 px-3 py-2.5 sm:px-5 sm:py-3.5 shadow-2xs flex items-center justify-between gap-2.5 sm:gap-3.5">
                                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                                      {adImg && !isImgErrored ? (
                                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl overflow-hidden bg-gray-50 border border-gray-100 shrink-0">
                                          <FeaturedAdImage
                                            src={adImg}
                                            alt={adTitle || 'Reklam'}
                                            fitMode={adFitMode}
                                            onError={() => setErroredAdImgs(prev => ({ ...prev, [imgErrKey]: true }))}
                                          />
                                        </div>
                                      ) : (
                                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
                                          <Megaphone className="w-5 h-5" />
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm font-black text-gray-900 tracking-tight truncate leading-snug">
                                          {adTitle}
                                        </p>
                                        <div className="flex items-center gap-1 mt-0.5 min-w-0">
                                          <CheckCircle2 className="w-3.5 h-3.5 text-[#7ab800] shrink-0" />
                                          <span className="text-[11px] sm:text-xs font-medium text-gray-500 truncate">
                                            {adHostLabel || 'Sponsor təklifi'}
                                          </span>
                                        </div>
                                      </div>
                                    </div>
                                    <span className="self-start text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md shrink-0">
                                      Reklam
                                    </span>
                                  </div>
                                ) : null;

                                return (
                                  <div
                                    key={`home-ad-${currentAd.id}`}
                                    className={`relative ${activeHorizontalAds.length > 1 ? 'w-[92%] sm:w-[70%] md:w-[49%] shrink-0 snap-start' : 'w-full'}`}
                                  >
                                    {isAdmin && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          setAdManagerInitialTab('featured');
                                          setAdManagerEditId(currentAd.id);
                                          setIsFeaturedAdModalOpen(true);
                                        }}
                                        className="absolute bottom-1.5 right-1.5 z-30 inline-flex items-center gap-1 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-sm cursor-pointer transition-colors"
                                        title="Reklamı düzəlt"
                                      >
                                        <Edit className="w-2.5 h-2.5" />
                                        Düzəlt
                                      </button>
                                    )}
                                    {adLink ? (
                                      <a
                                        href={adLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block w-full hover:opacity-95 active:scale-[0.995] transition-all"
                                        title={adTitle || adLink}
                                      >
                                        {innerContent}
                                      </a>
                                    ) : (
                                      innerContent
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}

                        {/* Fürsətlər ("Ucuzun da ucuzu") right below the Markets List — deferred offscreen until scrolled near */}
                        {groupedOpportunities.length > 0 && (() => {
                          const visibleHomeGroups = homeOppLimit > 0 ? groupedOpportunities.slice(0, homeOppLimit) : [];

                          return (
                            <section id="home-fursetler-section" className="space-y-3 pt-3 sm:pt-4 border-t border-gray-200/70 scroll-mt-24">
                              <div
                                className="flex items-center justify-start px-0.5 select-none"
                                style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-black text-[#172e63] tracking-tight">
                                    <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 text-[#ef4444] shrink-0" />
                                    <span>Ucuzun da ucuzu</span>
                                  </span>
                                  <span className="inline-flex items-center text-[11px] sm:text-xs font-black text-[#1d4ed8] bg-white border border-gray-200/90 px-2 py-0.5 rounded-full tabular-nums shadow-2xs">
                                    {groupedOpportunities.length}
                                  </span>
                                </div>
                              </div>

                              {visibleHomeGroups.length > 0 && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5 items-stretch">
                                  {visibleHomeGroups.map((group, idx) => (
                                    <GroupedProductCard
                                      key={`home-opp-${group.productName}-${idx}`}
                                      productName={group.productName}
                                      category={group.category}
                                      imageUrl={group.imageUrl}
                                      variants={group.variants}
                                      onClick={() => setOpportunityModalIndex(idx)}
                                      isAdmin={isAdmin}
                                      onExportInstagram={() => {
                                        void import('./components/OpportunityInstagramModal').then((m) =>
                                          m.exportOpportunityPosterPng(group)
                                        );
                                      }}
                                    />
                                  ))}
                                </div>
                              )}

                              {groupedOpportunities.length > homeOppLimit && (
                                <div ref={homeOppSentinelRef} className="h-8 w-full" aria-hidden="true" />
                              )}
                            </section>
                          );
                        })()}
                      </div>
                    ) : (
                      <div>
                        {(() => {
                          const mkt = activeMarketObj || sortedMarkets[0];
                          if (!mkt) return null;
                          const mktCatalogs = mkt.catalogs || [];
                          const selectedCatId = activeCatalogByMarket[mkt.id] || (mktCatalogs[0]?.id || null);
                          const mktCatalog = mktCatalogs.find(c => c.id === selectedCatId) || (mktCatalogs.length > 0 ? mktCatalogs[0] : null);
                          const isDiscountSorted = isAdmin && adminSortByDiscount;
                          const mktAccent = mkt.themeColor || 'green';

                          const mktProducts = mktCatalog ? (mktCatalog.products || []) : (mkt.products || []);
                          const allCategoriesWithCounts = activeMarketCategoriesWithCounts;
                          const effectiveHasCategories = activeMarketHasCategories && !isDiscountSorted;

                          const orderedForDisplay = effectiveHasCategories
                            ? activeMarketFullOrderedProducts
                            : (isDiscountSorted
                                ? [...activeMarketFilteredProducts].sort((a, b) => {
                                    const sa = getProductDiscountSortScore(a);
                                    const sb = getProductDiscountSortScore(b);
                                    if (Math.abs(sb.pct - sa.pct) > 0.01) return sb.pct - sa.pct;
                                    if (Math.abs(sb.diff - sa.diff) > 0.01) return sb.diff - sa.diff;
                                    return 0;
                                  })
                                : activeMarketFullOrderedProducts);

                          const safeOffset = orderedForDisplay.length > 0
                            ? Math.min(detailStartOffset, orderedForDisplay.length - 1)
                            : 0;
                          const slicedOrdered = orderedForDisplay.slice(safeOffset, safeOffset + visibleDetailCount);
                          const hasMoreAbove = safeOffset > 0;
                          const hasMore = safeOffset + visibleDetailCount < orderedForDisplay.length;

                          const gridClassName = productViewMode === 'grid'
                            ? 'grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5 sm:gap-3.5 md:gap-4'
                            : 'grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3.5 md:gap-4';

                          const openProductInMarketModal = (product: DiscountProduct) => {
                            if (isAdmin) return;
                            const fullMarketModalList = orderedForDisplay.map(p => ({
                              product: p,
                              marketName: mkt.name,
                              marketId: mkt.id,
                              catalogEndDate: mktCatalog?.endDate
                            }));
                            const fullIdx = fullMarketModalList.findIndex(item => item.product === product);
                            setViewProduct({
                              product,
                              marketName: mkt.name,
                              marketId: mkt.id,
                              catalogEndDate: mktCatalog?.endDate,
                              productList: fullMarketModalList,
                              currentIndex: fullIdx >= 0 ? fullIdx : 0
                            });
                          };

                          const scrollToCategorySection = (categoryName: string) => {
                            scrollToActiveCategorySection(categoryName);
                          };

                          const renderMarketProductCard = (product: DiscountProduct, orderedIdx: number) => {
                            const isUpProd = Boolean((product as any)._isUpcoming);
                            const rawIdx = isUpProd ? -1 : mktProducts.indexOf(product);
                            const originalIndex = rawIdx >= 0 ? rawIdx : orderedIdx;
                            const cheaperAlt = !isUpProd ? getCheaperAlternative(product, mkt.id) : null;
                            return (
                              <div
                                key={`${mkt.id}-${isUpProd ? `up-${orderedIdx}` : originalIndex}-${product.productName}`}
                                data-ordered-idx={orderedIdx}
                              >
                                <ProductCard 
                                  product={product} 
                                  accentColor={mktAccent} 
                                  catalogEndDate={mktCatalog?.endDate}
                                  isAdmin={isAdmin} 
                                  variant="compact"
                                  isListMode={false}
                                  isThreeColMobile={productViewMode === 'grid'}
                                  eagerImage={orderedIdx < 6}
                                  hasCheaperAlternative={Boolean(cheaperAlt)}
                                  cheaperAlternative={cheaperAlt}
                                  onClick={() => openProductInMarketModal(product)} 
                                  onEdit={() => {
                                    const upcomingEditId = (product as any)._upcomingCampaignId || (product as any)._dueUpcomingCampaignId;
                                    if (upcomingEditId) {
                                      setAdManagerInitialTab('upcoming');
                                      setAdManagerEditId(upcomingEditId);
                                      setIsFeaturedAdModalOpen(true);
                                      return;
                                    }
                                    setActiveMarketId(mkt.id);
                                    setProductToEdit({ product, index: originalIndex, catalogId: selectedCatId || undefined });
                                  }} 
                                  isFavorite={isFavorite(product.productName || '', mkt.id)} 
                                  onToggleFavorite={() => toggleFavorite(product, mkt.id)} 
                                  onExportInstagram={isAdmin ? () => {
                                    void import('./components/OpportunityInstagramModal').then((m) =>
                                      m.exportGeneralProductPosterPng(product, mkt, mktCatalog?.endDate)
                                    );
                                  } : undefined}
                                />
                              </div>
                            );
                          };

                          const groupedCategorySections: Array<{
                            category: string;
                            isUpcoming: boolean;
                            colorIdx: number;
                            catTotalCount: number;
                            items: Array<{ product: DiscountProduct; orderedIdx: number }>;
                          }> = [];
                          if (effectiveHasCategories) {
                            slicedOrdered.forEach((product, localIdx) => {
                              const orderedIdx = safeOffset + localIdx;
                              const isUpcoming = Boolean((product as any)._isUpcoming);
                              const category = isUpcoming
                                ? UPCOMING_CATEGORY_NAME
                                : ((product.category || 'Digər').trim() || 'Digər');
                              const lastSection = groupedCategorySections[groupedCategorySections.length - 1];
                              if (lastSection && lastSection.category === category) {
                                lastSection.items.push({ product, orderedIdx });
                              } else {
                                const colorIdx = activeMarketCategoryColorIndexMap.get(category) ?? 0;
                                const catTotalCount = allCategoriesWithCounts.find(c => c.name === category)?.count ?? 0;
                                groupedCategorySections.push({
                                  category,
                                  isUpcoming,
                                  colorIdx,
                                  catTotalCount,
                                  items: [{ product, orderedIdx }],
                                });
                              }
                            });
                          }

                          const renderBoostedCompactStrip = () => {
                            if (activeMarketBoostedProducts.length === 0) return null;
                            const previewItems = activeMarketBoostedProducts.slice(0, 4);
                            const extraCount = Math.max(0, activeMarketBoostedProducts.length - previewItems.length);
                            return (
                              <div className="flex items-stretch gap-1.5 sm:gap-2">
                                {previewItems.map((prod, idx) => (
                                  <BoostedCompactMiniCard
                                    key={`boost-mini-${mkt.id}-${idx}-${prod.productName}`}
                                    product={prod}
                                    onClick={() => openProductInMarketModal(prod)}
                                  />
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (activeBoostSearchQuery) {
                                      handleQuickSearch(activeBoostSearchQuery);
                                    }
                                  }}
                                  title={activeBoostSearchQuery ? `"${activeBoostSearchQuery}" üzrə ümumi axtarış` : 'Ümumi axtarış'}
                                  aria-label={activeBoostSearchQuery ? `"${activeBoostSearchQuery}" üzrə ümumi axtarış` : 'Ümumi axtarış'}
                                  className="w-8 sm:w-10 shrink-0 rounded-xl bg-gray-100 hover:bg-emerald-50 border border-gray-200/90 hover:border-emerald-300 text-gray-700 hover:text-emerald-700 flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all cursor-pointer shadow-2xs select-none"
                                >
                                  <Search className="w-4 h-4 sm:w-[18px] sm:h-[18px] stroke-[2.4]" />
                                  {extraCount > 0 && (
                                    <span className="text-[10px] font-black text-emerald-700 leading-none tabular-nums">
                                      +{extraCount}
                                    </span>
                                  )}
                                </button>
                              </div>
                            );
                          };

                          return (
                            <div 
                              key={mkt.id} 
                              ref={marketDetailContainerRef}
                              id={`market-detail-${mkt.id}`}
                              style={{ overflowAnchor: 'none' }}
                              className="scroll-mt-24 sm:scroll-mt-28"
                            >
                              {/* Multi-Catalog Tabs ONLY if there are multiple catalogs (> 1) - eliminates single "Əsas Kataloq" tab */}
                              {mktCatalogs.length > 1 && (
                                <div className="mb-3 border-b border-gray-200 overflow-x-auto scrollbar-hide">
                                  <div className="flex space-x-2">
                                    {mktCatalogs.map(catalog => {
                                      const status = getCatalogDateStatus(catalog);
                                      const isCatActive = selectedCatId === catalog.id;
                                      return (
                                        <button
                                          key={catalog.id}
                                          onClick={() => {
                                            setActiveCatalogByMarket(prev => ({ ...prev, [mkt.id]: catalog.id }));
                                            setSelectedCategoryFilter(null);
                                            upwardPrependAnchorRef.current = null;
                                            isUpwardLoadingRef.current = false;
                                            setDetailStartOffset(0);
                                            setVisibleDetailCount(12);
                                          }}
                                          className={`whitespace-nowrap px-4 py-2 rounded-t-xl font-bold text-xs transition-all flex items-center gap-2 ${isCatActive ? `bg-white text-${mktAccent}-700 border border-gray-200 border-b-white shadow-xs` : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                          {status.label && <span className={`w-2 h-2 rounded-full ${status.isActive ? 'bg-green-500' : 'bg-red-500'}`}></span>}
                                          {catalog.name}
                                          {isAdmin && (
                                            <span onClick={(e) => { e.stopPropagation(); handleDeleteCatalog(catalog.id); }} className="ml-1 p-0.5 rounded-full hover:bg-red-100 text-red-400 opacity-60 hover:opacity-100">
                                              <Trash2 className="w-3 h-3" />
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Products Grid for this market */}
                              {slicedOrdered.length > 0 ? (
                                effectiveHasCategories ? (
                                    /* Grouped by Categories View (Flat Product Grid per category; category pills live in sticky top header) */
                                    <div className="space-y-4 sm:space-y-6 relative">
                                      {safeOffset === 0 && activeMarketBoostedProducts.length > 0 && (
                                        <div className="pt-0.5 pb-2 border-b border-gray-200/70">
                                          {renderBoostedCompactStrip()}
                                        </div>
                                      )}

                                      {hasMoreAbove && (
                                        <div ref={loadMoreTopSentinelRef} className="h-0 overflow-hidden" aria-hidden="true" />
                                      )}

                                      {groupedCategorySections.map((group, groupIdx) => {
                                        const isUpcomingGroup = group.isUpcoming;
                                        return (
                                          <div
                                            key={group.category}
                                            id={`category-section-${mkt.id}-${encodeURIComponent(group.category)}`}
                                            data-category-section="true"
                                            data-category-name={group.category}
                                            data-category-count={group.catTotalCount || group.items.length}
                                            data-category-color-idx={group.colorIdx}
                                            className={`space-y-3 sm:space-y-4 ${groupIdx > 0 ? 'pt-3.5 border-t border-gray-100' : ''}`}
                                          >
                                            {isUpcomingGroup ? (
                                              <div className="flex items-center justify-start">
                                                <div className="inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-bold border bg-emerald-50 text-emerald-800 border-emerald-200 shadow-[0_1px_2px_rgba(0,0,0,0.02)] select-none">
                                                  <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                  <span>{group.category}</span>
                                                  <span className="text-[11px] sm:text-xs font-extrabold tabular-nums leading-none text-emerald-700">
                                                    {group.catTotalCount || group.items.length}
                                                  </span>
                                                </div>
                                              </div>
                                            ) : (
                                              (groupIdx > 0 || safeOffset > 0 || activeMarketBoostedProducts.length > 0) && (
                                                <div className="flex items-center justify-start">
                                                  <div className="inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-xs sm:text-[13px] font-bold border bg-white text-[#172e63] border-gray-200/85 shadow-[0_1px_2px_rgba(0,0,0,0.02)] select-none">
                                                    <span>{group.category}</span>
                                                    <span className="text-[11px] sm:text-xs font-semibold tabular-nums leading-none text-gray-400">
                                                      {group.catTotalCount || group.items.length}
                                                    </span>
                                                  </div>
                                                </div>
                                              )
                                            )}

                                            <div className={gridClassName}>
                                              {group.items.map(({ product, orderedIdx }) => renderMarketProductCard(product, orderedIdx))}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                ) : (
                                  <div className="space-y-2.5 sm:space-y-3">
                                    {safeOffset === 0 && activeMarketBoostedProducts.length > 0 && (
                                      <div className="pb-2 border-b border-gray-100">
                                        {renderBoostedCompactStrip()}
                                      </div>
                                    )}

                                    {hasMoreAbove && (
                                      <div ref={loadMoreTopSentinelRef} className="h-0 overflow-hidden" aria-hidden="true" />
                                    )}

                                    {isDiscountSorted && (
                                      <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-bold text-emerald-800">
                                        <span className="flex items-center gap-1.5">
                                          <Percent className="w-3.5 h-3.5 text-emerald-600" />
                                          Məhsullar ən yüksək endirim faizinə görə sıralanıb
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setAdminSortByDiscount(false)}
                                          className="text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                                        >
                                          Sıralamanı sıfırla
                                        </button>
                                      </div>
                                    )}

                                    <div className={gridClassName}>
                                      {slicedOrdered.map((product, localIdx) => renderMarketProductCard(product, safeOffset + localIdx))}
                                    </div>
                                  </div>
                                )
                              ) : (isCloudConnected && !hasCloudMarketsArrived && mktProducts.length === 0) ? (
                                <div className="space-y-3 sm:space-y-4" aria-hidden="true">
                                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pb-1">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                      <div key={`cat-skel-${i}`} className="h-7 w-20 sm:w-24 rounded-lg bg-gray-100 border border-gray-200/70 animate-pulse" />
                                    ))}
                                  </div>
                                  <div className={gridClassName}>
                                    {Array.from({ length: productViewMode === 'grid' ? 9 : 6 }).map((_, sIdx) => (
                                      <div key={`prod-skel-${sIdx}`} className="bg-white rounded-xl sm:rounded-2xl overflow-hidden flex flex-col border border-gray-100 shadow-2xs">
                                        <div className="relative aspect-[6/5] w-full overflow-hidden bg-sky-100/80 backdrop-blur-sm animate-pulse">
                                          <div className="w-full h-full bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
                                        </div>
                                        <div className="px-1.5 pt-1 pb-1.5 sm:px-2 sm:pt-1.5 sm:pb-1.5 space-y-1">
                                          <div className="h-3.5 bg-gray-100 rounded w-11/12 animate-pulse" />
                                          <div className="h-3.5 bg-gray-100 rounded w-3/5 animate-pulse" />
                                          <div className="mt-1 pt-1 border-t border-gray-100 space-y-1">
                                            <div className="h-2.5 bg-gray-100 rounded w-10 animate-pulse" />
                                            <div className="h-[18px] bg-emerald-50 rounded w-14 animate-pulse" />
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 text-gray-400">
                                  <p className="text-sm font-medium">Bu kateqoriyada heç bir məhsul tapılmadı.</p>
                                  {selectedCategoryFilter && (
                                    <button
                                      onClick={() => setSelectedCategoryFilter(null)}
                                      className="mt-3 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-xl hover:bg-blue-100 transition-colors"
                                    >
                                      Bütün kateqoriyaları göstər
                                    </button>
                                  )}
                                </div>
                              )}


                              {/* Infinite Scroll / Lazy Load Sentinel with Spinning Cart */}
                              {hasMore && (
                                <div
                                  ref={loadMoreSentinelRef}
                                  onClick={() => setVisibleDetailCount(prev => prev + 24)}
                                  className="py-6 sm:py-8 flex flex-col items-center justify-center cursor-pointer select-none"
                                >
                                  <div className="relative flex items-center justify-center">
                                    <div className="absolute inset-0 bg-emerald-100 rounded-full blur-md opacity-70 animate-pulse" />
                                    <ShoppingCart className="relative w-7 h-7 sm:w-8 sm:h-8 text-emerald-600 animate-spin" strokeWidth={1.8} />
                                  </div>
                                  <span className="mt-2 text-[11px] sm:text-xs font-bold text-gray-500 animate-pulse">
                                    Məhsullar yüklənir...
                                  </span>
                                </div>
                              )}
                              {!hasMore && orderedForDisplay.length > 24 && (
                                <div className="py-6 text-center text-xs font-medium text-gray-400">
                                  Bütün {orderedForDisplay.length} məhsul göstərildi
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </>
                )}
            </>
            )}
            {isInitialOpeningLoading && (
              <div className="flex items-center justify-center gap-2 py-6 text-xs font-bold text-slate-500 animate-[revealDown_0.25s_ease-out]">
                <Loader2 className="w-4 h-4 text-[#1d4ed8] animate-spin" />
                <span>Endirimlər yüklənir...</span>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Seçilənlər: Axtarış qutusunun üzərində, aşağı solda sabit (yalnız ad, qiymət və cəmi qiymət) */}
      {!isLoading && showFavorites && favorites.length > 0 && (() => {
        const favoritesTotalPrice = favorites.reduce((sum, item) => {
          const parsed = parsePriceNumber(item.newPrice);
          return sum + (!isNaN(parsed) && parsed > 0 ? parsed : 0);
        }, 0);
        return (
          <div
            style={{ bottom: 'calc(4.35rem + env(safe-area-inset-bottom, 0px))' }}
            className="fixed left-0 right-0 z-[55] pointer-events-none"
          >
            <div className="max-w-3xl md:max-w-4xl mx-auto px-2.5 sm:px-6 flex justify-start">
              <div className="pointer-events-auto w-full max-w-[320px] sm:max-w-[380px] bg-white/95 backdrop-blur-md border border-b-0 border-gray-200/90 rounded-t-xl shadow-[0_-4px_18px_rgba(0,0,0,0.08)] overflow-hidden text-left">
                <div className="max-h-24 sm:max-h-28 overflow-y-auto px-3 py-1.5 space-y-0.5">
                  {favorites.map((item, idx) => {
                    const parsed = parsePriceNumber(item.newPrice);
                    const priceLabel = !isNaN(parsed)
                      ? `${parsed.toFixed(2)} ₼`
                      : `${String(item.newPrice || '').replace(/₼/g, '').trim()} ₼`;
                    return (
                      <div
                        key={`fav-sum-${item.marketId}-${item.productName}-${idx}`}
                        className="flex items-baseline justify-start gap-1.5 text-[11px] sm:text-xs leading-snug text-gray-800 text-left"
                      >
                        <span className="truncate font-medium">{item.productName}</span>
                        <span className="shrink-0 font-bold text-emerald-700 tabular-nums">{priceLabel}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-gray-200/90 bg-gray-50/95 px-3 py-1.5 flex items-center justify-start gap-1.5 text-xs sm:text-[13px] font-extrabold text-gray-900 text-left">
                  <span>Cəmi:</span>
                  <span className="text-emerald-700 tabular-nums">{favoritesTotalPrice.toFixed(2)} ₼</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sağ kənarda sürətli yuxarı çıxma düyməsi (aşağı sürüşdürdükdə görünür, yuxarıda gizlənir) */}
      {!isLoading && !viewProduct && opportunityModalIndex === null && !isMarketOrderModalOpen && !isPriceGameOpen && (
        <button
          type="button"
          onClick={handleScrollToTop}
          aria-label="Yuxarı qayıt"
          title="Yuxarı qayıt"
          style={{
            bottom:
              !isLoading && !showFavorites && !isSearchResultsViewportMode && recentSearches.length > 0
                ? 'calc(7.6rem + env(safe-area-inset-bottom, 0px))'
                : 'calc(5.2rem + env(safe-area-inset-bottom, 0px))',
          }}
          className={`fixed right-3 sm:right-6 z-[55] w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/95 hover:bg-emerald-50 text-gray-800 hover:text-emerald-700 border border-gray-200/90 shadow-[0_4px_16px_rgba(0,0,0,0.14)] backdrop-blur-md flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
            showScrollToTop
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 translate-y-2 scale-90 pointer-events-none'
          }`}
        >
          <ArrowUp className="w-5 h-5 stroke-[2.5]" />
        </button>
      )}

      {/* Bottom Fixed Search & Filter Dock (Pinned at the very bottom of the screen) */}
      <BottomSearchDock 
          searchQuery={searchQuery}
          onSearchChange={handleSearchQueryChange}
          onSearchSubmit={handleImmediateSearchSubmit}
          showFavorites={showFavorites}
          onShowFavoritesChange={(active) => {
             if (active) {
               captureHomeScrollBeforeLeave();
             }
             setShowFavorites(active);
             if (active) {
               setShowUpcomingView(false);
               setSearchReturnState(null);
               preSearchMarketOriginRef.current = null;
               setPreSearchMarketOrigin(null);
               pendingMarketScrollRestoreRef.current = null;
               setActiveMarketId(null);
               setSearchQuery('');
               setDebouncedSearchQuery('');
               setIsSearching(false);
             }
          }}
          favoritesCount={favorites.length}
          openSearchTrigger={openSearchTrigger}
          blurOnClear={Boolean(preSearchMarketOrigin)}
          recentSearches={recentSearches}
          onQuickSearch={handleQuickSearch}
          onRemoveRecentSearch={removeRecentSearch}
          formatSearchChipLabel={formatSearchChipLabel}
          showHistoryStrip={!isLoading && !showFavorites && !isSearchResultsViewportMode}
        />

        <Suspense fallback={null}>
          {isScannerOpen && (
            <ScannerModal isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)} selectedMarket={currentMarket?.name || ''} marketUrl={currentMarket?.url || ''} currentLogoUrl={currentMarket?.logoUrl} existingCatalogs={currentMarket?.catalogs} onStreamStart={handleStreamStart} onStreamUpdate={handleStreamUpdate} onStreamEnd={handleStreamEnd} onLogoUpdate={handleLogoUpdate} />
          )}
          {isLoginModalOpen && (
            <AdminLoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} onLoginSuccess={() => setIsAdmin(true)} />
          )}
          {isAddMarketModalOpen && (
            <AddMarketModal isOpen={isAddMarketModalOpen} onClose={() => setIsAddMarketModalOpen(false)} onAdd={handleAddMarket} />
          )}
          {marketToEdit && (
            <EditMarketModal isOpen={!!marketToEdit} onClose={() => setMarketToEdit(null)} market={marketToEdit} onSave={handleUpdateMarket} onDelete={handleDeleteMarket} />
          )}
          {productToEdit && activeMarketId && (
            <EditProductModal isOpen={!!productToEdit} onClose={() => setProductToEdit(null)} product={productToEdit.product} onSave={handleUpdateProduct} />
          )}
          {isDatabaseModalOpen && (
            <DatabaseModal isOpen={isDatabaseModalOpen} onClose={() => setIsDatabaseModalOpen(false)} onSave={saveDatabaseConfig} currentConfig={supabaseConfig} />
          )}
          {isMarketOrderModalOpen && (
            <MarketOrderModal
              isOpen={isMarketOrderModalOpen}
              onClose={() => setIsMarketOrderModalOpen(false)}
              markets={defaultSortedMarkets}
              isMarketExpiredFn={isMarketFullyExpired}
              onApplyOrder={(orderedIds) => {
                setCustomMarketOrder(orderedIds);
                handleUpdateNotifPrefs({
                  ...notifPrefsRef.current,
                  selectedMarketIds: [...orderedIds],
                  manualMarketSelection: false,
                });
              }}
              onResetDefault={() => {
                setCustomMarketOrder([]);
                handleUpdateNotifPrefs({
                  ...notifPrefsRef.current,
                  selectedMarketIds: null,
                  manualMarketSelection: false,
                });
              }}
            />
          )}
          {isPriceGameOpen && (
            <PriceGuessGameModal
              isOpen={isPriceGameOpen}
              onClose={() => setIsPriceGameOpen(false)}
              markets={sortedMarkets}
            />
          )}
          {isFeaturedAdModalOpen && (
            <BannerEditorModal
              isOpen={isFeaturedAdModalOpen}
              onClose={() => {
                setIsFeaturedAdModalOpen(false);
                setAdManagerEditId(null);
              }}
              featuredAds={featuredAds}
              swipeAds={swipeAds}
              upcomingCampaigns={upcomingCampaigns}
              markets={sortedMarkets}
              initialTab={adManagerInitialTab}
              initialEditAdId={adManagerEditId}
              onSaveAllAds={handleSaveAllAds}
            />
          )}
          {viewProduct && (() => {
            const resolveModalMarketId = (item?: { product: DiscountProduct; marketName: string; marketId?: string } | null) => {
              if (!item) return '';
              return (
                item.marketId ||
                (item.product as any)?.marketId ||
                displayMarkets.find(m => m.name.trim().toLowerCase() === (item.marketName || '').trim().toLowerCase())?.id ||
                ''
              );
            };
            const modalMarketId = resolveModalMarketId(viewProduct);

            return (
              <ProductDetailModal 
                isOpen={!!viewProduct} 
                onClose={() => setViewProduct(null)} 
                product={viewProduct?.product || null} 
                marketName={viewProduct?.marketName || ''} 
                allMarkets={sortedMarkets} 
                onCompareClick={handleCompareClick} 
                canGoBack={!!previousViewState} 
                onBack={handleRestorePreviousView} 
                catalogEndDate={viewProduct?.catalogEndDate} 
                currentIndex={viewProduct?.currentIndex}
                totalCount={viewProduct?.productList?.length}
                productList={viewProduct?.productList}
                onSelectIndex={handleSelectIndexInModal}
                onSelectMarketInModal={handleNavigateToMarketFromModal}
                swipeAds={swipeAds}
                swipeAdFirstOffset={getSwipeAdFirstOffset()}
                onSwipeProgress={handleSwipeProgress}
                isFavorite={Boolean(viewProduct && modalMarketId && isFavorite(viewProduct.product.productName || '', modalMarketId))}
                onToggleFavorite={viewProduct && modalMarketId ? () => toggleFavorite(viewProduct.product, modalMarketId) : undefined}
                onEnsureFavorite={viewProduct && modalMarketId ? () => ensureFavorite(viewProduct.product, modalMarketId) : undefined}
                checkIsFavorite={(item) => {
                  const mId = resolveModalMarketId(item);
                  return Boolean(mId && isFavorite(item.product.productName || '', mId));
                }}
                onToggleFavoriteItem={(item) => {
                  const mId = resolveModalMarketId(item);
                  if (mId) toggleFavorite(item.product, mId);
                }}
                onEnsureFavoriteItem={(item) => {
                  const mId = resolveModalMarketId(item);
                  if (mId) ensureFavorite(item.product, mId);
                }}
              />
            );
          })()}

          {opportunityModalIndex !== null && (
            <OpportunityDetailModal
              isOpen={opportunityModalIndex !== null}
              onClose={() => setOpportunityModalIndex(null)}
              items={groupedOpportunities}
              initialIndex={opportunityModalIndex ?? 0}
              allMarkets={displayMarkets}
              onSelectIndex={(newIdx) => setOpportunityModalIndex(newIdx)}
              swipeAds={swipeAds}
              swipeAdFirstOffset={getSwipeAdFirstOffset()}
              onSwipeProgress={handleSwipeProgress}
              checkIsFavorite={(productName, marketId) => isFavorite(productName, marketId)}
              onToggleFavorite={(prod, marketId) => toggleFavorite(prod, marketId)}
              onEnsureFavorite={(prod, marketId) => ensureFavorite(prod, marketId)}
            />
          )}

          {opportunityInstagramIndex !== null && (
            <OpportunityInstagramModal
              isOpen={opportunityInstagramIndex !== null}
              onClose={() => setOpportunityInstagramIndex(null)}
              items={groupedOpportunities}
              initialIndex={opportunityInstagramIndex ?? 0}
            />
          )}
        </Suspense>

        {isHomeView &&
          !isInstalled &&
          (isInstallable || isIOS) &&
          showInstallSoftPrompt &&
          !hasOpenModal && (
          <div className="fixed bottom-[74px] sm:bottom-[86px] left-0 right-0 z-[35] px-2.5 sm:px-6 pointer-events-none">
            <div className="max-w-md mx-auto pointer-events-auto bg-white/95 backdrop-blur-md border border-sky-200 rounded-2xl shadow-[0_8px_28px_rgba(0,0,0,0.12)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 animate-[fadeIn_0.2s_ease-out]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-gray-900 truncate">endirim.net tətbiqini yüklə</p>
                  <p className="text-[11px] text-gray-500 font-medium truncate">Ana ekrana əlavə edib sürətli açın</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void handleHeaderInstallClick();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-95 text-white text-xs font-extrabold shadow-2xs transition-all cursor-pointer whitespace-nowrap"
                >
                  Yüklə
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissInstallPrompt();
                    setShowInstallSoftPrompt(false);
                  }}
                  className="p-1.5 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                  aria-label="Bağla"
                  title="Sonra"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        <Suspense fallback={null}>
          {isNotifModalOpen && (
            <NotificationPermissionModal
              isOpen={isNotifModalOpen}
              onClose={() => {
                setIsNotifModalOpen(false);
                if (notifPermission === 'default' && notifPrefsRef.current.enabled) {
                  dismissNotificationPrompt();
                }
              }}
              permission={notifPermission}
              prefs={notifPrefs}
              markets={sortedMarkets.map((m) => ({
                id: m.id,
                name: m.name,
                logoUrl: m.logoUrl,
              }))}
              nearbyMarketIds={customMarketOrder}
              onRequestPermission={handleRequestNotificationPermission}
              onUpdatePrefs={handleUpdateNotifPrefs}
            />
          )}

          {isPwaInstallModalOpen && (
            <PwaInstallModal
              isOpen={isPwaInstallModalOpen}
              onClose={() => setIsPwaInstallModalOpen(false)}
              isInstallable={isInstallable}
              isIOS={isIOS}
              onInstallClick={triggerPwaInstall}
            />
          )}

          {isAdmin && isAdminPushModalOpen && (
            <AdminPushModal
              isOpen={isAdminPushModalOpen}
              onClose={() => setIsAdminPushModalOpen(false)}
              isCloudConnected={isCloudConnected}
              marketOptions={sortedMarkets.map((m) => ({
                id: m.id,
                name: m.name,
                path: `/${getMarketSlug(m)}`,
              }))}
            />
          )}
        </Suspense>

    </>
  );
};

export default App;
