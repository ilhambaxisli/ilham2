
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
      className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-lg border border-gray-100 transition-all duration-300 flex flex-col group relative cursor-pointer select-none"
    >
      {/* Top-Left: Cheapest Market Logo */}
      {cheapestVariant && (
        <div
          className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-20 w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/95 backdrop-blur-xs p-0.5 shadow-sm border border-gray-200/80 flex items-center justify-center overflow-hidden pointer-events-none"
          title={`Ən ucuz: ${cheapestVariant.marketName}`}
        >
          {cheapestVariant.logoUrl ? (
            <img
              src={cheapestVariant.logoUrl}
              alt={cheapestVariant.marketName}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className={`text-[10px] sm:text-xs font-black text-${cheapestVariant.themeColor}-700`}>
              {cheapestVariant.logoPlaceholder}
            </span>
          )}
        </div>
      )}

      {/* Top-Right: Prominent Saving Badge (Amount on top + "qənaət et" below) */}
      {saving > 0 && (
        <div className="absolute top-0 right-0 z-20 bg-emerald-600 text-white px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-bl-xl shadow-md flex flex-col items-center justify-center text-center leading-none border-b border-l border-emerald-700/25 pointer-events-none">
          <span className="text-xs sm:text-sm font-black tracking-tight whitespace-nowrap drop-shadow-[0_1px_1px_rgba(0,0,0,0.18)]">
            {saving.toFixed(2)} ₼
          </span>
          <span className="text-[9.5px] sm:text-[10.5px] font-bold tracking-tight text-emerald-50 mt-0.5 whitespace-nowrap">
            qənaət et
          </span>
        </div>
      )}

      {/* Image Section */}
      <div className="aspect-square w-full relative overflow-hidden bg-gray-50 border-b border-gray-100">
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
            className={`w-full h-full object-contain mix-blend-multiply pt-7 px-3 pb-2.5 sm:pt-8 sm:px-4 sm:pb-3 group-hover:scale-105 transition-[transform,opacity,filter] duration-300 ${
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
            className={`absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-white text-[10px] font-bold shadow-md backdrop-blur-xs transition-all active:scale-90 cursor-pointer ${
              exportDone ? 'bg-emerald-600' : 'bg-gray-900/85 hover:bg-emerald-600'
            }`}
            title="Instagram şəkli olaraq birbaşa indir"
          >
            {isExporting ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : exportDone ? (
              <Check className="w-3 h-3" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            <span>{exportDone ? 'OK' : 'IG'}</span>
          </button>
        )}
      </div>

      <div className="p-2.5 sm:p-3.5 flex flex-col">
        <h3 className="font-bold text-gray-800 leading-tight mb-2 line-clamp-2 text-xs sm:text-sm" title={productName}>
            {productName}
        </h3>

        {/* Market List */}
        <div className="space-y-1.5 sm:space-y-2">
            {sortedVariants.map((variant, idx) => {
                const isCheapest = variant.price === minPrice;
                const displayName = variant.marketName.replace(/\s+Market$/i, '') || variant.marketName;
                return (
                    <div 
                      key={idx} 
                      className={`flex items-center justify-between p-1.5 sm:p-2 rounded-lg border gap-1 min-w-0 ${isCheapest ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-transparent opacity-85'}`}
                    >
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 mr-0.5">
                            <div className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white border border-gray-100 flex items-center justify-center overflow-hidden shrink-0`}>
                                {variant.logoUrl ? (
                                    <img src={variant.logoUrl} alt={variant.marketName} className="w-full h-full object-contain p-0.5" />
                                ) : (
                                    <span className={`text-[9px] sm:text-[10px] font-bold text-${variant.themeColor}-700`}>{variant.logoPlaceholder}</span>
                                )}
                            </div>
                            <span className={`text-[11px] sm:text-xs font-semibold truncate ${isCheapest ? 'text-gray-900' : 'text-gray-600'}`} title={variant.marketName}>
                                {displayName}
                            </span>
                        </div>
                        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 whitespace-nowrap">
                            <span className={`inline-flex items-baseline font-black leading-none whitespace-nowrap ${isCheapest ? 'text-green-700 text-xs sm:text-sm' : 'text-gray-700 text-[11px] sm:text-xs'}`}>
                                <span>{variant.originalPriceStr}</span>
                                <span className="text-[9px] sm:text-[10px] ml-0.5 font-bold">₼</span>
                            </span>
                            {isCheapest && <TrendingDown className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-green-600 shrink-0" />}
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
