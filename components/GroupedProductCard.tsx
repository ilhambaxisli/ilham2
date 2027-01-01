
import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { ProductCategory, DiscountProduct } from '../types';
import { 
  Apple, Beef, Milk, Wheat, Coffee, Cookie, SprayCan, Sparkles, Home, Baby, Package, 
  ChevronRight, TrendingDown, Download, Loader2, Check 
} from 'lucide-react';
import {
  isImageUrlLoaded,
  markImageUrlLoaded,
  isImageUrlFailed,
  markImageUrlFailed,
} from '../utils/imageLoadCache';

interface ProductVariant {
  marketId: string;
  marketName: string;
  price: number;
  originalPriceStr: string; // The original string like "10.50"
  logoUrl?: string;
  logoPlaceholder: string;
  themeColor: string;
}

interface GroupedProductCardProps {
  productName: string;
  category: ProductCategory;
  imageUrl?: string;
  variants: ProductVariant[];
  onClick?: () => void;
  isAdmin?: boolean;
  onExportInstagram?: (e: React.MouseEvent) => void | Promise<void>;
}

const getCategoryIcon = (category: ProductCategory) => {
  const iconClass = "w-5 h-5"; 
  switch (category) {
    case 'Meyvə & Tərəvəz': return <Apple className={iconClass} />;
    case 'Ət & Toyuq': return <Beef className={iconClass} />;
    case 'Süd & Səhər Yeməyi': return <Milk className={iconClass} />;
    case 'Qida & Paxlalılar': return <Wheat className={iconClass} />;
    case 'İçkilər': return <Coffee className={iconClass} />;
    case 'Qəlyanaltı': return <Cookie className={iconClass} />;
    case 'Təmizlik': return <SprayCan className={iconClass} />;
    case 'Şəxsi Baxım': return <Sparkles className={iconClass} />;
    case 'Ev & Həyat': return <Home className={iconClass} />;
    case 'Uşaq': return <Baby className={iconClass} />;
    default: return <Package className={iconClass} />;
  }
};

const GroupedProductCard: React.FC<GroupedProductCardProps> = ({ 
  productName, 
  category, 
  imageUrl, 
  variants,
  onClick,
  isAdmin = false,
  onExportInstagram
}) => {
  const autoBingUrl = `https://tse2.mm.bing.net/th?q=${encodeURIComponent(productName + ' product')}&w=300&h=300&c=7&rs=1&p=0`;
  const trimmedExplicit = imageUrl?.trim();
  const [imageError, setImageError] = useState(false);
  const [useFallbackBing, setUseFallbackBing] = useState(() => Boolean(trimmedExplicit && isImageUrlFailed(trimmedExplicit)));
  const imgRef = useRef<HTMLImageElement | null>(null);
  const initialFinalUrl = (trimmedExplicit && !isImageUrlFailed(trimmedExplicit)) ? trimmedExplicit : autoBingUrl;
  const [isImageLoading, setIsImageLoading] = useState(() => !isImageUrlLoaded(initialFinalUrl));
  const [isExporting, setIsExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);

  // Find min price to highlight
  const minPrice = Math.min(...variants.map(v => v.price));
  const sortedVariants = [...variants].sort((a, b) => a.price - b.price);
  const cheapestVariant = sortedVariants[0];

  const finalImageUrl = (trimmedExplicit && !useFallbackBing) ? trimmedExplicit : autoBingUrl;

  useEffect(() => {
    setImageError(false);
    setUseFallbackBing(Boolean(trimmedExplicit && isImageUrlFailed(trimmedExplicit)));
  }, [trimmedExplicit, productName]);

  useLayoutEffect(() => {
    if (imageError || isImageUrlLoaded(finalImageUrl)) {
      setIsImageLoading(false);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      markImageUrlLoaded(finalImageUrl);
      setIsImageLoading(false);
    } else {
      setIsImageLoading(true);
    }
  }, [finalImageUrl, imageError]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0) {
      markImageUrlLoaded(finalImageUrl);
      setIsImageLoading(false);
    } else if (trimmedExplicit && !useFallbackBing) {
      markImageUrlFailed(trimmedExplicit);
      setUseFallbackBing(true);
      setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
    } else {
      markImageUrlFailed(finalImageUrl);
      setIsImageLoading(false);
      setImageError(true);
    }
  };

  useEffect(() => {
    if (imageError || !isImageLoading) return;
    if (isImageUrlLoaded(finalImageUrl)) {
      setIsImageLoading(false);
      return;
    }
    const el = imgRef.current;
    if (!el) return;

    if (el.complete) {
      if (el.naturalWidth > 0) {
        markImageUrlLoaded(finalImageUrl);
        setIsImageLoading(false);
        return;
      }
      if (trimmedExplicit && !useFallbackBing) {
        markImageUrlFailed(trimmedExplicit);
        setUseFallbackBing(true);
        setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
      } else {
        markImageUrlFailed(finalImageUrl);
        setIsImageLoading(false);
        setImageError(true);
      }
      return;
    }

    const pollTimer = window.setInterval(() => {
      const cur = imgRef.current;
      if (cur && cur.complete && cur.naturalWidth > 0) {
        markImageUrlLoaded(finalImageUrl);
        setIsImageLoading(false);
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
          markImageUrlLoaded(finalImageUrl);
          setIsImageLoading(false);
          return;
        }
        if (trimmedExplicit && !useFallbackBing) {
          markImageUrlFailed(trimmedExplicit);
          setUseFallbackBing(true);
          setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
        } else {
          markImageUrlFailed(finalImageUrl);
          setIsImageLoading(false);
          setImageError(true);
        }
      }, 3500);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          const cur = imgRef.current;
          if (cur && cur.complete && cur.naturalWidth > 0) {
            markImageUrlLoaded(finalImageUrl);
            setIsImageLoading(false);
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
  }, [finalImageUrl, imageError, isImageLoading, trimmedExplicit, useFallbackBing, autoBingUrl]);

  // Calculate potential saving
  const maxPrice = Math.max(...variants.map(v => v.price));
  const saving = maxPrice - minPrice;

  return (
    <div
      onClick={onClick}
      style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
      className="relative w-full h-full min-w-0 overflow-hidden bg-white hover:bg-[#fcfdfc] active:scale-[0.995] border border-gray-200/90 hover:border-[#1d4ed8]/30 rounded-[22px] p-2 sm:p-2.5 lg:p-3 shadow-2xs hover:shadow-md transition-all flex items-stretch gap-2 min-[380px]:gap-2.5 sm:gap-3 cursor-pointer group select-none"
    >
      {/* Left: Square product thumbnail inside soft surface frame */}
      <div className="relative w-[76px] h-[76px] min-[380px]:w-[88px] min-[380px]:h-[88px] sm:w-[100px] sm:h-[100px] lg:w-[108px] lg:h-[108px] shrink-0 self-center rounded-xl bg-[#f6f8f7] border border-gray-200/70 p-1 overflow-hidden">
        <div className="relative w-full h-full rounded-lg bg-white overflow-hidden flex items-center justify-center">
          {!imageError && isImageLoading && (
            <div className="absolute inset-0 z-[4] pointer-events-none overflow-hidden bg-sky-100/80 backdrop-blur-sm animate-pulse" aria-hidden="true">
              <div className="w-full h-full bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
            </div>
          )}
          {!imageError ? (
            <img
              ref={imgRef}
              key={finalImageUrl}
              src={finalImageUrl}
              alt={productName}
              className={`w-full h-full object-contain p-1 group-hover:scale-105 transition-[transform,opacity,filter] duration-300 ${
                isImageLoading ? 'opacity-0 blur-sm' : 'opacity-100 blur-none'
              }`}
              onLoad={handleImageLoad}
              onError={() => {
                if (trimmedExplicit && !useFallbackBing) {
                  markImageUrlFailed(trimmedExplicit);
                  setUseFallbackBing(true);
                  setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
                } else {
                  markImageUrlFailed(finalImageUrl);
                  setIsImageLoading(false);
                  setImageError(true);
                }
              }}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gray-50 flex-col gap-1 text-gray-300">
              {getCategoryIcon(category)}
            </div>
          )}
        </div>

        {/* Admin-only 1-click instant Instagram poster download button */}
        {isAdmin && onExportInstagram && (
          <button
            type="button"
            disabled={isExporting}
            onClick={async (e) => {
              e.stopPropagation();
              if (isExporting) return;
              setIsExporting(true);
              try {
                await onExportInstagram(e);
                setExportDone(true);
                window.setTimeout(() => setExportDone(false), 1600);
              } catch (err) {
                console.error('Export failed:', err);
              } finally {
                setIsExporting(false);
              }
            }}
            className={`absolute bottom-1 right-1 z-20 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-white text-[9.5px] font-bold shadow-md backdrop-blur-xs transition-all active:scale-90 cursor-pointer ${
              exportDone ? 'bg-emerald-600' : 'bg-[#1d4ed8]/90 hover:bg-[#ef4444]'
            }`}
            title="Instagram şəkli olaraq birbaşa indir"
          >
            {isExporting ? (
              <Loader2 className="w-2.5 h-2.5 animate-spin" />
            ) : exportDone ? (
              <Check className="w-2.5 h-2.5" />
            ) : (
              <Download className="w-2.5 h-2.5" />
            )}
            <span>{exportDone ? 'OK' : 'IG'}</span>
          </button>
        )}
      </div>

      {/* Right: Product title + saving badge + market comparison rows */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3
            className="font-extrabold text-[#172e63] leading-snug line-clamp-2 text-[12.5px] sm:text-sm min-w-0"
            title={productName}
          >
            {productName}
          </h3>
          {saving > 0 && (
            <span className="shrink-0 inline-flex items-center rounded-full bg-[#ef4444] text-white px-2 py-0.5 text-[10px] sm:text-[11px] font-black leading-snug tabular-nums shadow-2xs whitespace-nowrap">
              {saving.toFixed(2)} ₼ qənaət
            </span>
          )}
        </div>

        {/* Stacked Market Price Comparison List */}
        <div className="flex flex-col gap-1">
          {sortedVariants.map((variant, idx) => {
            const isCheapest = variant.price === minPrice;
            const displayName = variant.marketName.replace(/\s+(?:super)?market$/i, '').trim() || variant.marketName;
            return (
              <div
                key={idx}
                className={`flex items-center justify-between px-2 py-1 rounded-xl border gap-2 min-w-0 ${
                  isCheapest
                    ? 'bg-[#dcfce7]/80 border-emerald-200/90'
                    : 'bg-[#f6f8f7] border-transparent'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <div className="w-5 h-5 rounded-md bg-white border border-gray-200/70 flex items-center justify-center overflow-hidden shrink-0">
                    {variant.logoUrl ? (
                      <img src={variant.logoUrl} alt={variant.marketName} className="w-full h-full object-contain p-0.5" />
                    ) : (
                      <span className={`text-[9px] font-black text-${variant.themeColor}-700`}>{variant.logoPlaceholder}</span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] sm:text-xs truncate leading-snug ${
                      isCheapest ? 'font-extrabold text-[#172e63]' : 'font-semibold text-gray-500'
                    }`}
                    title={variant.marketName}
                  >
                    {displayName}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                  <span
                    className={`inline-flex items-baseline font-black leading-snug tabular-nums whitespace-nowrap ${
                      isCheapest ? 'text-[#15803d] text-xs sm:text-[13px]' : 'text-gray-500 text-[11px] sm:text-xs'
                    }`}
                  >
                    <span>{variant.originalPriceStr}</span>
                    <span className="text-[9.5px] sm:text-[10.5px] ml-0.5 font-bold">₼</span>
                  </span>
                  {isCheapest && <TrendingDown className="w-3 h-3 text-[#15803d] shrink-0" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default GroupedProductCard;
