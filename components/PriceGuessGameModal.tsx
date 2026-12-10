import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ArrowLeft, X, Gift, SkipForward, Check, Minus, Plus, Store, Package, Sparkles, Target, AlertCircle } from 'lucide-react';
import { MarketData, DiscountProduct } from '../types';
import {
  extractQuantityAndCleanName,
  extractProductEndDate,
  calculateDaysLeft,
  getExplicitProductImageUrl,
} from './ProductCard';
import {
  isImageUrlLoaded,
  markImageUrlLoaded,
  isImageUrlFailed,
  markImageUrlFailed,
} from '../utils/imageLoadCache';

interface PriceGuessGameModalProps {
  isOpen: boolean;
  onClose: () => void;
  markets: MarketData[];
}

interface GameQuestionItem {
  key: string;
  product: DiscountProduct;
  cleanName: string;
  quantity: string | null;
  marketId: string;
  marketName: string;
  marketLogoUrl?: string;
  actualPrice: number;
  explicitImageUrl?: string;
}

interface FeedbackResult {
  title: string;
  subtitle: string;
  tone: 'perfect' | 'very-close' | 'close' | 'wrong' | 'far';
}

const MAX_GUESS_PRICE = 100;
const SLIDER_MAX = 1000;

const sliderPosToPrice = (pos: number): number => {
  const clamped = Math.max(0, Math.min(SLIDER_MAX, pos));
  const ratio = clamped / SLIDER_MAX;
  const raw = Math.pow(ratio, 2) * MAX_GUESS_PRICE;
  return Math.round(raw * 100) / 100;
};

const priceToSliderPos = (price: number): number => {
  const clamped = Math.max(0, Math.min(MAX_GUESS_PRICE, price));
  return Math.round(Math.sqrt(clamped / MAX_GUESS_PRICE) * SLIDER_MAX);
};

const parsePriceValue = (raw: unknown): number => {
  if (raw === null || raw === undefined) return NaN;
  if (typeof raw === 'number') return isNaN(raw) ? NaN : raw;
  const cleaned = String(raw).replace(',', '.').replace(/[^0-9.]/g, '');
  return parseFloat(cleaned);
};

const shuffleArray = <T,>(items: T[]): T[] => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const evaluateGuess = (guess: number, actual: number): FeedbackResult => {
  const diff = Math.abs(guess - actual);
  const relDiff = diff / Math.max(actual, 0.5);

  if (diff <= 0.10 || relDiff <= 0.03) {
    return {
      title: 'Tam tutdurdun!',
      subtitle: 'Qiyməti demək olar dəqiq tapdın.',
      tone: 'perfect',
    };
  }
  if (diff <= 0.45 || relDiff <= 0.12) {
    return {
      title: 'Çox yaxınlaşdın!',
      subtitle: 'Az qala tam üstünə düşəcəkdin.',
      tone: 'very-close',
    };
  }
  if (diff <= 1.25 || relDiff <= 0.28) {
    return {
      title: 'Pis deyil, yaxın idi',
      subtitle: 'Doğru qiymətə bir az qalmışdı.',
      tone: 'close',
    };
  }
  if (relDiff <= 0.65) {
    return {
      title: 'Yanlış təxmin',
      subtitle: 'Bu dəfə qiymətdən biraz uzaq qaldı.',
      tone: 'wrong',
    };
  }
  return {
    title: 'Heç əlaqəsi yoxdur',
    subtitle: 'Doğru qiymətdən xeyli fərqli oldu.',
    tone: 'far',
  };
};

const PriceGuessGameModal: React.FC<PriceGuessGameModalProps> = ({
  isOpen,
  onClose,
  markets,
}) => {
  const eligiblePool = useMemo<GameQuestionItem[]>(() => {
    const map = new Map<string, GameQuestionItem>();
    markets.forEach((market) => {
      const mIdLower = (market.id || '').toLowerCase().trim();
      const mNameLower = (market.name || '').toLowerCase().trim();
      if (mIdLower === 'omid' || mNameLower === 'omid' || mNameLower.includes('omid')) return;

      const catalogs = market.catalogs && market.catalogs.length > 0
        ? market.catalogs
        : [{ endDate: undefined, products: market.products || [] }];

      catalogs.forEach((cat) => {
        (cat.products || []).forEach((prod) => {
          if (!prod || (prod as any)._isUpcoming) return;
          const name = (prod.productName || '').trim();
          if (!name) return;

          const cd = calculateDaysLeft(extractProductEndDate(prod, cat.endDate));
          if (cd && cd.daysLeft < 0) return;

          const actualPrice = parsePriceValue(prod.newPrice);
          if (isNaN(actualPrice) || actualPrice <= 0 || actualPrice > MAX_GUESS_PRICE) return;

          const explicitImg = getExplicitProductImageUrl(prod);
          const key = `${market.id}::${name.toLowerCase()}`;
          if (map.has(key)) return;

          const { cleanName, quantity } = extractQuantityAndCleanName(name);
          map.set(key, {
            key,
            product: prod,
            cleanName: cleanName || name,
            quantity,
            marketId: market.id,
            marketName: market.name,
            marketLogoUrl: market.logoUrl,
            actualPrice: Math.round(actualPrice * 100) / 100,
            explicitImageUrl: explicitImg,
          });
        });
      });
    });

    const allItems = Array.from(map.values());
    const withExplicitImg = allItems.filter((item) => Boolean(item.explicitImageUrl));
    return withExplicitImg.length >= 12 ? withExplicitImg : allItems;
  }, [markets]);

  const seenKeysRef = useRef<Set<string>>(new Set());
  const deckRef = useRef<GameQuestionItem[]>([]);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [currentItem, setCurrentItem] = useState<GameQuestionItem | null>(null);
  const [guessPrice, setGuessPrice] = useState<number>(0);
  const [sliderPos, setSliderPos] = useState<number>(0);
  const [hasSubmitted, setHasSubmitted] = useState<boolean>(false);
  const [useBingFallback, setUseBingFallback] = useState<boolean>(false);
  const [imageFailed, setImageFailed] = useState<boolean>(false);
  const [isImageLoading, setIsImageLoading] = useState<boolean>(true);

  const pickNextQuestion = () => {
    if (eligiblePool.length === 0) {
      setCurrentItem(null);
      return;
    }

    const poolByKey = new Map(eligiblePool.map((item) => [item.key, item]));
    let remaining = deckRef.current
      .map((item) => poolByKey.get(item.key))
      .filter((item): item is GameQuestionItem => Boolean(item && !seenKeysRef.current.has(item.key)));

    if (remaining.length === 0) {
      let unseen = eligiblePool.filter((item) => !seenKeysRef.current.has(item.key));
      if (unseen.length === 0) {
        seenKeysRef.current.clear();
        unseen = eligiblePool;
      }
      remaining = shuffleArray(unseen);
    }

    const next = remaining[0];
    deckRef.current = remaining.slice(1);
    seenKeysRef.current.add(next.key);

    setCurrentItem(next);
    setGuessPrice(0);
    setSliderPos(0);
    setHasSubmitted(false);
    setUseBingFallback(Boolean(next.explicitImageUrl && isImageUrlFailed(next.explicitImageUrl)));
    setImageFailed(false);
    const nextUrl = next.explicitImageUrl && !isImageUrlFailed(next.explicitImageUrl)
      ? next.explicitImageUrl
      : `https://tse2.mm.bing.net/th?q=${encodeURIComponent(`${next.product.productName} product`)}&w=500&h=500&c=7&rs=1&p=0`;
    setIsImageLoading(!isImageUrlLoaded(nextUrl));
  };

  useEffect(() => {
    if (!isOpen) return;
    if (!currentItem && eligiblePool.length > 0) {
      pickNextQuestion();
    } else if (currentItem && !eligiblePool.some((i) => i.key === currentItem.key) && eligiblePool.length > 0) {
      pickNextQuestion();
    }
  }, [isOpen, eligiblePool]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const bingFallbackUrl = currentItem
    ? `https://tse2.mm.bing.net/th?q=${encodeURIComponent(`${currentItem.product.productName} product`)}&w=500&h=500&c=7&rs=1&p=0`
    : '';
  const activeImageUrl = currentItem
    ? (currentItem.explicitImageUrl && !useBingFallback ? currentItem.explicitImageUrl : bingFallbackUrl)
    : '';

  // Ensure cached images clear loading immediately & reset loading when image src changes
  useEffect(() => {
    if (!isOpen || !activeImageUrl || imageFailed || isImageUrlLoaded(activeImageUrl)) {
      setIsImageLoading(false);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      markImageUrlLoaded(activeImageUrl);
      setIsImageLoading(false);
    } else {
      setIsImageLoading(true);
    }
  }, [isOpen, activeImageUrl, imageFailed]);

  // Preload the next card's image in the background for snappier transitions
  useEffect(() => {
    if (!isOpen) return;
    const nextUp = deckRef.current[0];
    if (!nextUp) return;
    const preloadUrl =
      nextUp.explicitImageUrl ||
      `https://tse2.mm.bing.net/th?q=${encodeURIComponent(`${nextUp.product.productName} product`)}&w=500&h=500&c=7&rs=1&p=0`;
    const preloader = new Image();
    preloader.referrerPolicy = 'no-referrer';
    preloader.src = preloadUrl;
  }, [isOpen, currentItem]);

  if (!isOpen) return null;

  const handleSliderChange = (nextPos: number) => {
    if (hasSubmitted) return;
    const clamped = Math.max(0, Math.min(SLIDER_MAX, nextPos));
    setSliderPos(clamped);
    setGuessPrice(sliderPosToPrice(clamped));
  };

  const handleNudgePrice = (delta: number) => {
    if (hasSubmitted) return;
    const next = Math.max(0, Math.min(MAX_GUESS_PRICE, Math.round((guessPrice + delta) * 100) / 100));
    setGuessPrice(next);
    setSliderPos(priceToSliderPos(next));
  };

  const handleSubmitGuess = () => {
    if (!currentItem || hasSubmitted) return;
    setHasSubmitted(true);
  };

  const handlePass = () => {
    pickNextQuestion();
  };

  const feedback = currentItem && hasSubmitted ? evaluateGuess(guessPrice, currentItem.actualPrice) : null;
  const sliderFillPercent = (sliderPos / SLIDER_MAX) * 100;

  const feedbackStyles: Record<FeedbackResult['tone'], string> = {
    perfect: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    'very-close': 'bg-teal-50 border-teal-200 text-teal-900',
    close: 'bg-amber-50 border-amber-200 text-amber-900',
    wrong: 'bg-orange-50 border-orange-200 text-orange-900',
    far: 'bg-rose-50 border-rose-200 text-rose-900',
  };

  const feedbackIconColors: Record<FeedbackResult['tone'], string> = {
    perfect: 'text-emerald-600',
    'very-close': 'text-teal-600',
    close: 'text-amber-600',
    wrong: 'text-orange-600',
    far: 'text-rose-600',
  };

  return (
    <div className="fixed inset-0 z-[100] bg-white flex flex-col w-full h-[100dvh] overflow-hidden animate-[fadeIn_0.18s_ease-out]">
      {/* Full-Screen Top Header */}
      <header className="w-full bg-white border-b border-gray-100 shrink-0">
        <div className="max-w-3xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gray-700 hover:text-emerald-700 active:scale-95 transition-all cursor-pointer shrink-0"
            title="Geri qayıt"
          >
            <span className="w-8 h-8 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-700 shadow-2xs shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </span>
            <span className="hidden sm:inline">Geri</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600 flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4 stroke-[2.3]" />
            </span>
            <h2 className="font-black text-gray-900 text-sm sm:text-base md:text-lg tracking-tight truncate whitespace-nowrap">
              Endirimli qiyməti tap
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors cursor-pointer shrink-0"
            title="Bağla"
            aria-label="Bağla"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {!currentItem ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <Package className="w-14 h-14 text-gray-300 mb-3" />
          <p className="text-base font-bold text-gray-700">Hazırda aktiv məhsul tapılmadı</p>
          <p className="text-sm text-gray-500 mt-1">Kataloqlar yeniləndikdən sonra yenidən yoxlayın.</p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col max-w-2xl w-full mx-auto">
          {/* Large Product Image Stage (takes all flexible vertical room cleanly) */}
          <div className="relative flex-1 min-h-[200px] bg-gray-50/70 sm:rounded-b-3xl border-b border-gray-100 px-4 sm:px-8 pt-16 sm:pt-20 pb-4 flex items-center justify-center overflow-hidden">
            {/* Market Name & Logo Tag (Top-Left, Enlarged) */}
            <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 inline-flex items-center gap-2.5 bg-white/95 backdrop-blur-xs border border-gray-200/90 rounded-2xl px-3.5 py-2 sm:px-4 sm:py-2.5 shadow-sm max-w-[85%]">
              {currentItem.marketLogoUrl ? (
                <img
                  src={currentItem.marketLogoUrl}
                  alt={currentItem.marketName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 sm:w-8 sm:h-8 object-contain rounded-md shrink-0"
                />
              ) : (
                <Store className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600 shrink-0" />
              )}
              <span className="text-base sm:text-lg md:text-xl font-black text-gray-900 tracking-tight truncate leading-none">
                {currentItem.marketName}
              </span>
            </div>

            {/* Quantity / Weight Tag (Bottom-Right) */}
            {currentItem.quantity && (
              <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 bg-black text-white font-black text-xs sm:text-sm px-2.5 sm:px-3 py-1 rounded-lg shadow-md tracking-tight leading-none select-none">
                {currentItem.quantity}
              </div>
            )}

            {/* Image Loading Pulsing Blur */}
            {!imageFailed && activeImageUrl && isImageLoading && (
              <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden bg-sky-100/80 backdrop-blur-sm animate-pulse" aria-hidden="true">
                <div className="w-full h-full bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
              </div>
            )}

            {!imageFailed && activeImageUrl ? (
              <img
                ref={imgRef}
                key={`${currentItem.key}-${useBingFallback ? 'fb' : 'ex'}`}
                src={activeImageUrl}
                alt={currentItem.product.productName}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  if (e.currentTarget.naturalWidth > 0) {
                    markImageUrlLoaded(activeImageUrl);
                  }
                  setIsImageLoading(false);
                }}
                onError={() => {
                  if (currentItem.explicitImageUrl && !useBingFallback) {
                    markImageUrlFailed(currentItem.explicitImageUrl);
                    setUseBingFallback(true);
                    setIsImageLoading(!isImageUrlLoaded(bingFallbackUrl));
                  } else {
                    markImageUrlFailed(activeImageUrl);
                    setIsImageLoading(false);
                    setImageFailed(true);
                  }
                }}
                className={`max-h-full max-w-full w-auto h-full object-contain mix-blend-multiply select-none transition-[opacity,filter] duration-200 ${
                  isImageLoading ? 'opacity-0 blur-sm' : 'opacity-100 blur-none'
                }`}
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-gray-400 gap-2">
                <Package className="w-16 h-16" />
                <span className="text-sm font-semibold text-gray-500 text-center max-w-[240px]">
                  {currentItem.cleanName}
                </span>
              </div>
            )}
          </div>

          {/* Product Info + Controls Panel */}
          <div className="shrink-0 bg-white px-4 sm:px-6 pt-3.5 pb-5 sm:pb-6 flex flex-col gap-3.5">
            <div className="text-center px-1">
              <h3 className="font-extrabold text-gray-900 text-lg sm:text-xl leading-snug line-clamp-2">
                {currentItem.cleanName}
              </h3>
              {currentItem.quantity && (
                <p className="text-xs sm:text-sm font-bold text-gray-500 mt-0.5">
                  Çəki / Həcm: <span className="text-gray-800">{currentItem.quantity}</span>
                </p>
              )}
            </div>

            {/* Guess Display & Revealed Actual Price */}
            {!hasSubmitted ? (
              <div className="flex items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => handleNudgePrice(-0.1)}
                  disabled={guessPrice <= 0}
                  className="w-11 h-11 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:opacity-35 flex items-center justify-center text-gray-700 active:scale-95 transition-all cursor-pointer"
                  title="0.10 ₼ azalt"
                  aria-label="0.10 manat azalt"
                >
                  <Minus className="w-4 h-4 stroke-[2.5]" />
                </button>

                <div className="min-w-[164px] text-center py-2 px-4 rounded-2xl bg-gray-50 border border-gray-200/80">
                  <span className="block text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase tracking-wider leading-none mb-1">
                    Təxminin
                  </span>
                  <span className="text-3xl sm:text-[34px] font-black text-gray-900 tabular-nums leading-none">
                    {guessPrice.toFixed(2)} <span className="text-lg sm:text-xl font-extrabold text-emerald-600">₼</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => handleNudgePrice(0.1)}
                  disabled={guessPrice >= MAX_GUESS_PRICE}
                  className="w-11 h-11 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 disabled:opacity-35 flex items-center justify-center text-gray-700 active:scale-95 transition-all cursor-pointer"
                  title="0.10 ₼ artır"
                  aria-label="0.10 manat artır"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              feedback && (
                <div className="space-y-2.5">
                  <div className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 ${feedbackStyles[feedback.tone]}`}>
                    <div className={`mt-0.5 shrink-0 ${feedbackIconColors[feedback.tone]}`}>
                      {feedback.tone === 'perfect' || feedback.tone === 'very-close' ? (
                        <Sparkles className="w-5 h-5" />
                      ) : feedback.tone === 'close' ? (
                        <Target className="w-5 h-5" />
                      ) : (
                        <AlertCircle className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-sm sm:text-base leading-tight">{feedback.title}</p>
                      <p className="text-xs sm:text-sm font-medium opacity-85 mt-0.5 leading-snug">{feedback.subtitle}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-center">
                      <span className="block text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wide">
                        Sənin təxminin
                      </span>
                      <span className="text-lg sm:text-xl font-black text-gray-800 tabular-nums">
                        {guessPrice.toFixed(2)} ₼
                      </span>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-center">
                      <span className="block text-[10px] sm:text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                        Doğru qiymət
                      </span>
                      <span className="text-lg sm:text-xl font-black text-emerald-700 tabular-nums">
                        {currentItem.actualPrice.toFixed(2)} ₼
                      </span>
                    </div>
                  </div>
                </div>
              )
            )}

            {/* Horizontal Slide Control: 0.00 ₼ to 100.00 ₼ */}
            <div className="px-1 pt-0.5">
              <div className="relative h-9 flex items-center select-none touch-none">
                <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden pointer-events-none">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${sliderFillPercent}%` }}
                  />
                </div>
                <div
                  className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full border-2 shadow-md pointer-events-none transition-transform ${
                    hasSubmitted
                      ? 'bg-gray-100 border-gray-400'
                      : 'bg-white border-emerald-600'
                  }`}
                  style={{ left: `${sliderFillPercent}%` }}
                />
                <input
                  type="range"
                  min={0}
                  max={SLIDER_MAX}
                  step={1}
                  value={sliderPos}
                  disabled={hasSubmitted}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  aria-label="Qiymət təxmini sürüşdürücüsü"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
                />
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-gray-400 tabular-nums mt-0.5">
                <span>0.00 ₼</span>
                <span>25 ₼</span>
                <span>100 ₼</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 pt-0.5">
              {!hasSubmitted ? (
                <>
                  <button
                    type="button"
                    onClick={handlePass}
                    className="px-5 py-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 font-bold text-sm sm:text-base flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
                  >
                    <SkipForward className="w-4 h-4" />
                    <span>Pas</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitGuess}
                    className="flex-1 py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
                    <span>Təxmin et</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handlePass}
                  className="w-full py-3 px-5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span>Növbəti məhsul</span>
                  <SkipForward className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PriceGuessGameModal;
