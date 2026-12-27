
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { DiscountProduct, ProductCategory } from '../types';
import { 
  Apple, 
  Beef, 
  Milk, 
  Wheat, 
  Coffee, 
  Cookie, 
  SprayCan, 
  Sparkles, 
  Home, 
  Baby, 
  Package,
  Edit2,
  Clock,
  Download,
  Loader2,
  Check,
  Plus
} from 'lucide-react';

import { formatMarketLocative } from '../utils/upcomingCampaigns';
import {
  isImageUrlLoaded,
  markImageUrlLoaded,
  isImageUrlFailed,
  markImageUrlFailed,
} from '../utils/imageLoadCache';

interface ProductCardProps {
  product: DiscountProduct;
  accentColor: string;
  catalogEndDate?: string;
  hideCountdown?: boolean;
  isAdmin?: boolean;
  hasCheaperAlternative?: boolean; 
  cheaperAlternative?: { marketName: string; price: string } | null;
  isHighlighted?: boolean;
  id?: string;
  onEdit?: () => void;
  onClick?: () => void;
  variant?: 'default' | 'compact' | 'mini';
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  marketLogoUrl?: string;
  marketName?: string;
  showMarketTextOnly?: boolean;
  showMarketRibbon?: boolean;
  isRowOnMobile?: boolean;
  isListMode?: boolean;
  isThreeColMobile?: boolean;
  eagerImage?: boolean;
  onExportInstagram?: () => void | Promise<void>;
}

let sharedMeasureCanvasCtx: CanvasRenderingContext2D | null = null;
const getMeasureCanvasCtx = (): CanvasRenderingContext2D | null => {
  if (typeof document === 'undefined') return null;
  if (!sharedMeasureCanvasCtx) {
    const canvas = document.createElement('canvas');
    sharedMeasureCanvasCtx = canvas.getContext('2d');
  }
  return sharedMeasureCanvasCtx;
};

const fitWholeWordsToLines = (text: string, el: HTMLElement, maxLines = 2): string => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return text;

  const maxWidth = el.clientWidth;
  if (maxWidth <= 0) return text;

  const ctx = getMeasureCanvasCtx();
  if (!ctx) return text;

  const cs = window.getComputedStyle(el);
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;

  const usableWidth = Math.max(16, maxWidth - 2);
  let lineIndex = 0;
  let currentLine = '';
  let fittedCount = 0;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!currentLine) {
      const wWidth = ctx.measureText(w).width;
      if (i === 0) {
        currentLine = w;
        fittedCount = 1;
        if (wWidth > usableWidth) {
          lineIndex = 1;
        }
      } else if (wWidth <= usableWidth) {
        currentLine = w;
        fittedCount = i + 1;
      } else {
        break;
      }
    } else {
      const candidate = `${currentLine} ${w}`;
      if (ctx.measureText(candidate).width <= usableWidth) {
        currentLine = candidate;
        fittedCount = i + 1;
      } else {
        lineIndex += 1;
        if (lineIndex >= maxLines) break;
        if (ctx.measureText(w).width <= usableWidth) {
          currentLine = w;
          fittedCount = i + 1;
        } else {
          break;
        }
      }
    }
  }

  return words.slice(0, Math.max(1, fittedCount)).join(' ');
};

const WholeWordsTitle: React.FC<{ text: string; className?: string; maxLines?: number }> = ({
  text,
  className = '',
  maxLines = 2,
}) => {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [displayText, setDisplayText] = useState<string>(text);

  useLayoutEffect(() => {
    const el = headingRef.current;
    if (!el) return;
    const next = fitWholeWordsToLines(text, el, maxLines);
    setDisplayText(prev => (prev === next ? prev : next));
  }, [text, className, maxLines]);

  useLayoutEffect(() => {
    const el = headingRef.current;
    if (!el) return;
    const cs = window.getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.28);
    const maxAllowedH = Math.ceil(lh * maxLines + Math.max(4, lh * 0.35));
    const currentWords = displayText.trim().split(/\s+/).filter(Boolean);
    if (el.scrollHeight > maxAllowedH && currentWords.length > 1) {
      setDisplayText(currentWords.slice(0, currentWords.length - 1).join(' '));
    }
  }, [displayText, maxLines]);

  useEffect(() => {
    const el = headingRef.current;
    if (!el) return;
    const recompute = () => {
      if (!headingRef.current) return;
      const next = fitWholeWordsToLines(text, headingRef.current, maxLines);
      setDisplayText(prev => (prev === next ? prev : next));
    };
    const ro = new ResizeObserver(recompute);
    ro.observe(el);
    if (document.fonts?.ready) {
      document.fonts.ready.then(recompute).catch(() => {});
    }
    return () => ro.disconnect();
  }, [text, maxLines]);

  const clampClass = maxLines === 2 ? 'line-clamp-2' : maxLines === 3 ? 'line-clamp-3' : '';

  return (
    <h3
      ref={headingRef}
      className={`${className} ${clampClass} w-full overflow-hidden`}
      title={text}
    >
      {displayText}
    </h3>
  );
};

export interface CleanProductInfo {
  cleanName: string;
  quantity: string | null;
}

export const extractQuantityAndCleanName = (productName: string): CleanProductInfo => {
  if (!productName) return { cleanName: '', quantity: null };
  const raw = productName.trim();

  // Pattern matches quantity/weight tokens like "600 q", "400 q", "1 kg", "100 qr", "250 ml", "1 lt", "25 ədəd", etc.
  const pattern = /(?:^|\s|\()(\d+(?:[.,]\d+)?\s*(?:[xX*]\s*\d+(?:[.,]\d+)?)?\s*(?:kq|kg|qr|gr|q|g|ml|litr|lt|l|[əƏ]d[əƏ]dl[iİı]|[əƏ]d[əƏ]d|ededl[iİı]|eded|[əƏ]dl[iİı]|edl[iİı]|[əƏ]d\.?|[əƏ]d|ed\.?|dənə|dene|paçka|pack))(?:\)|$|\s)/i;

  const match = raw.match(pattern);
  if (match && match[1]) {
    const matchedToken = match[1].trim();
    const matchIdx = raw.indexOf(matchedToken);
    if (matchIdx !== -1) {
      const charAfter = raw[matchIdx + matchedToken.length];
      if (charAfter === '%') {
        return { cleanName: raw, quantity: null };
      }
    }

    const cleaned = raw
      .replace(match[0], ' ')
      .replace(/\(\s*\)/g, ' ')
      .replace(/\s*[,/-]\s*$/, '')
      .replace(/^\s*[,/-]\s*/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cleaned.length > 0) {
      const badgeQuantity = matchedToken.replace(/\s*(?:[əƏ]d[əƏ]dl[iİı]|[əƏ]d[əƏ]d|ededl[iİı]|eded|[əƏ]dl[iİı]|edl[iİı]|[əƏ]d\.?|ed\.?)$/i, 'əd.').trim() || matchedToken;
      return { cleanName: cleaned, quantity: badgeQuantity };
    }
  }

  // Standalone "kg" or "kq" without a preceding number (e.g. "Qırmızı alma kq", "Banan (kg)") => "1 kg"
  const standaloneKgPattern = /(?:^|\s|\(|,|\/|-)((?:kq|kg)\.?)(?:\)|$|[\s,;.])/i;
  const kgMatch = raw.match(standaloneKgPattern);
  if (kgMatch && kgMatch[1]) {
    const cleaned = raw
      .replace(kgMatch[0], ' ')
      .replace(/\(\s*\)/g, ' ')
      .replace(/\s*[,/-]\s*$/, '')
      .replace(/^\s*[,/-]\s*/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (cleaned.length > 0) {
      return { cleanName: cleaned, quantity: '1 kg' };
    }
  }

  return { cleanName: raw, quantity: null };
};

const getCategoryIcon = (category: ProductCategory, isCompact: boolean) => {
  const iconClass = isCompact ? "w-3 h-3" : "w-5 h-5"; 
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

export const extractProductEndDate = (product: any, catalogEndDate?: string): string | undefined => {
  if (!product) return catalogEndDate;
  if (product.expiryDate) return String(product.expiryDate).trim();
  if (product.bitis) return String(product.bitis).trim();
  if (product.bitisTarixi) return String(product.bitisTarixi).trim();
  if (product.bitis_tarixi) return String(product.bitis_tarixi).trim();
  if (product.bitis_tarix) return String(product.bitis_tarix).trim();
  if (product.endDate) return String(product.endDate).trim();
  if (product.end_date) return String(product.end_date).trim();
  if (product.expiry_date) return String(product.expiry_date).trim();
  if (product.son_tarix) return String(product.son_tarix).trim();
  if (product.sonTarix) return String(product.sonTarix).trim();
  
  for (const k of Object.keys(product)) {
    const lk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (lk.includes('bitis') || lk.includes('bitme') || lk.includes('sontarix') || lk === 'enddate' || lk === 'expirydate') {
      const v = product[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        return String(v).trim();
      }
    }
  }

  return catalogEndDate;
};

export const parseDateString = (rawDate: any): Date | null => {
  if (!rawDate) return null;
  if (rawDate instanceof Date) return isNaN(rawDate.getTime()) ? null : rawDate;
  const str = String(rawDate).trim();
  if (!str) return null;

  // Numeric timestamp (e.g. 1729000000000 or 1729000000)
  if (/^\d{10,13}$/.test(str)) {
    const num = parseInt(str, 10);
    const d = new Date(str.length === 10 ? num * 1000 : num);
    if (!isNaN(d.getTime())) return d;
  }

  // Handle YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD
  const ymdMatch = str.match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // Handle DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY
  const dmyMatch = str.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // Handle DD.MM.YY (2-digit year)
  const dmy2Match = str.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2})$/);
  if (dmy2Match) {
    const day = parseInt(dmy2Match[1], 10);
    const month = parseInt(dmy2Match[2], 10) - 1;
    const year = 2000 + parseInt(dmy2Match[3], 10);
    const d = new Date(year, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // Handle DD.MM (no year, e.g. 21.10)
  const dmMatch = str.match(/^(\d{1,2})[./-](\d{1,2})$/);
  if (dmMatch) {
    const day = parseInt(dmMatch[1], 10);
    const month = parseInt(dmMatch[2], 10) - 1;
    const nowYear = new Date().getFullYear();
    const d = new Date(nowYear, month, day);
    if (!isNaN(d.getTime())) return d;
  }

  // Handle Azerbaijani / Turkish / English month names
  const monthMap: Record<string, number> = {
    'yanvar': 0, 'ocak': 0, 'january': 0,
    'fevral': 1, 'subat': 1, 'şubat': 1, 'february': 1,
    'mart': 2, 'march': 2,
    'aprel': 3, 'nisan': 3, 'april': 3,
    'may': 4, 'mayis': 4, 'mayıs': 4,
    'iyun': 5, 'haziran': 5, 'june': 5,
    'iyul': 6, 'temmuz': 6, 'july': 6,
    'avqust': 7, 'agustos': 7, 'ağustos': 7, 'august': 7,
    'sentyabr': 8, 'eylul': 8, 'eylül': 8, 'september': 8,
    'oktyabr': 9, 'ekim': 9, 'october': 9,
    'noyabr': 10, 'kasim': 10, 'kasım': 10, 'november': 10,
    'dekabr': 11, 'aralik': 11, 'aralık': 11, 'december': 11
  };
  const lower = str.toLowerCase();
  for (const [mName, mIdx] of Object.entries(monthMap)) {
    if (lower.includes(mName)) {
      const dayMatch = lower.match(/(\d{1,2})\s+/);
      const yearMatch = lower.match(/\s+(\d{4})/);
      const day = dayMatch ? parseInt(dayMatch[1], 10) : 1;
      const year = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();
      const d = new Date(year, mIdx, day);
      if (!isNaN(d.getTime())) return d;
    }
  }

  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;
  return null;
};

export interface CountdownInfo {
  daysLeft: number;
  label: string;
  badgeStyle: string;
  iconColor: string;
  formattedDate: string;
}

export const calculateDaysLeft = (rawEndDate: any): CountdownInfo | null => {
  if (!rawEndDate) return null;
  const target = parseDateString(rawEndDate);
  if (!target) return null;

  const now = new Date();
  
  // Year alignment: If target year is in a future year like 2026, but current browser year is different,
  // align target's year to now.getFullYear() so countdown matches the brochure's actual day & month
  let effectiveTarget = new Date(target);
  if (Math.abs(effectiveTarget.getFullYear() - now.getFullYear()) > 1) {
    effectiveTarget.setFullYear(now.getFullYear());
    const diffDays = Math.round((effectiveTarget.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < -90) {
      effectiveTarget.setFullYear(now.getFullYear() + 1);
    }
  }

  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMid = new Date(effectiveTarget.getFullYear(), effectiveTarget.getMonth(), effectiveTarget.getDate()).getTime();
  const diffFromToday = Math.round((targetMid - todayMid) / (1000 * 60 * 60 * 24));
  const daysLeft = diffFromToday < 0 ? diffFromToday : diffFromToday + 1;

  const dayStr = String(effectiveTarget.getDate()).padStart(2, '0');
  const monthStr = String(effectiveTarget.getMonth() + 1).padStart(2, '0');
  const formattedDate = `${dayStr}.${monthStr}.${effectiveTarget.getFullYear()}`;

  let label = `${daysLeft} gün`;
  let badgeStyle = "text-gray-800 bg-gray-100 border-gray-200";
  let iconColor = "text-gray-600";

  if (daysLeft < 0) {
    label = "Bitib";
    badgeStyle = "text-gray-500 bg-gray-100 border-gray-200";
    iconColor = "text-gray-400";
  } else if (daysLeft === 1) {
    label = "Son gün";
    badgeStyle = "text-red-700 bg-red-50 border-red-200";
    iconColor = "text-red-600";
  } else if (daysLeft === 2) {
    label = "2 gün";
    badgeStyle = "text-amber-800 bg-amber-50 border-amber-300";
    iconColor = "text-amber-600";
  } else {
    label = `${daysLeft} gün`;
    badgeStyle = "text-gray-800 bg-gray-100 border-gray-200";
    iconColor = "text-gray-600";
  }

  return { daysLeft, label, badgeStyle, iconColor, formattedDate };
};

export const getExplicitProductImageUrl = (product?: Partial<DiscountProduct> | null): string | undefined => {
  if (!product) return undefined;
  const img = typeof product.imageUrl === 'string' ? product.imageUrl.trim() : '';
  if (img) return img;
  const customImg = typeof product.customImageUrl === 'string' ? product.customImageUrl.trim() : '';
  if (customImg) return customImg;
  return undefined;
};

export const formatDiscountBadge = (product?: Partial<DiscountProduct> | null): string | null => {
  if (!product) return null;
  const raw = product.discountPercentage !== undefined && product.discountPercentage !== null
    ? String(product.discountPercentage).trim()
    : '';
  const oldNum = parseFloat(String(product.oldPrice || '').replace(',', '.').replace(/[^0-9.]/g, ''));
  const newNum = parseFloat(String(product.newPrice || '').replace(',', '.').replace(/[^0-9.]/g, ''));

  if (raw) {
    if (raw.includes('%')) {
      const cleanedPct = raw.replace(/[^0-9.,-]/g, '').replace('-', '');
      const parsed = parseFloat(cleanedPct.replace(',', '.'));
      if (!isNaN(parsed) && parsed > 0 && parsed < 100) {
        return `-${Math.round(parsed)}%`;
      }
    }
    const numericVal = parseFloat(raw.replace(',', '.'));
    if (!isNaN(numericVal) && numericVal > 0 && numericVal < 100) {
      if (!isNaN(oldNum) && !isNaN(newNum) && oldNum > newNum && oldNum > 0) {
        const actualPct = Math.round(((oldNum - newNum) / oldNum) * 100);
        if (Math.abs(actualPct - Math.round(numericVal)) <= 3) {
          return `-${Math.round(numericVal)}%`;
        }
      } else {
        return `-${Math.round(numericVal)}%`;
      }
    }
  }

  if (!isNaN(oldNum) && !isNaN(newNum) && oldNum > newNum && oldNum > 0) {
    const computedPct = Math.round(((oldNum - newNum) / oldNum) * 100);
    if (computedPct >= 1 && computedPct <= 95) {
      return `-${computedPct}%`;
    }
  }
  return null;
};

const AdminIgExportButton: React.FC<{
  onExportInstagram: () => void | Promise<void>;
  isMini?: boolean;
}> = ({ onExportInstagram, isMini }) => {
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);

  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation();
        if (exporting) return;
        setExporting(true);
        try {
          await onExportInstagram();
          setExported(true);
          window.setTimeout(() => setExported(false), 1800);
        } catch {
          // Handled silently so global error handler is never triggered
        } finally {
          setExporting(false);
        }
      }}
      className={`absolute z-30 ${isMini ? 'top-1 right-1 px-1 py-0.5 text-[8.5px]' : 'top-1.5 right-1.5 px-1.5 py-0.5 text-[9.5px] sm:text-[10px]'} inline-flex items-center gap-0.5 rounded-md font-extrabold shadow-xs border transition-all cursor-pointer active:scale-95 ${
        exported
          ? 'bg-emerald-600 text-white border-emerald-700'
          : 'bg-white/95 hover:bg-emerald-600 text-emerald-700 hover:text-white border-emerald-200'
      }`}
      title="Instagram şəkli kimi indir"
    >
      {exporting ? (
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
      ) : exported ? (
        <Check className="w-2.5 h-2.5" />
      ) : (
        <Download className="w-2.5 h-2.5" />
      )}
      <span>IG</span>
    </button>
  );
};

const ProductCard: React.FC<ProductCardProps> = ({ 
  product, 
  accentColor, 
  catalogEndDate,
  hideCountdown = false,
  isAdmin, 
  hasCheaperAlternative,
  cheaperAlternative,
  isHighlighted,
  id,
  onEdit, 
  onClick, 
  variant = 'compact',
  isFavorite,
  onToggleFavorite,
  marketLogoUrl,
  marketName,
  showMarketTextOnly = false,
  showMarketRibbon = false,
  isRowOnMobile = false,
  isListMode = false,
  isThreeColMobile = false,
  eagerImage = false,
  onExportInstagram
}) => {
  const [imageError, setImageError] = useState(false);
  const isMini = variant === 'mini';
  const isMiniRow = isMini && isListMode;
  const isPureList = isListMode && !isMini;
  const isCompact = variant === 'compact' || isMini;
  const effectiveRow = isListMode || isRowOnMobile;

  const { cleanName, quantity: quantityBadge } = extractQuantityAndCleanName(product.productName);

const getMarketSoftBadgeStyle = (name: string, accentColor?: string) => {
  const n = (name || '').toLowerCase().trim();
  if (n.includes('oba')) {
    return { bg: 'bg-emerald-500', text: 'text-white', hex: '#10b981' };
  }
  if (n.includes('araz')) {
    return { bg: 'bg-emerald-600', text: 'text-white', hex: '#059669' };
  }
  if (n.includes('bravo')) {
    return { bg: 'bg-lime-600', text: 'text-white', hex: '#65a30d' };
  }
  if (n.includes('al')) {
    return { bg: 'bg-amber-400', text: 'text-gray-900', hex: '#fbbf24' };
  }
  if (n.includes('bazarstore')) {
    return { bg: 'bg-sky-600', text: 'text-white', hex: '#0284c7' };
  }
  if (n.includes('tamstore') || n.includes('tam')) {
    return { bg: 'bg-teal-500', text: 'text-white', hex: '#14b8a6' };
  }
  if (n.includes('rahat')) {
    return { bg: 'bg-purple-500', text: 'text-white', hex: '#a855f7' };
  }
  if (n.includes('neptun')) {
    return { bg: 'bg-orange-500', text: 'text-white', hex: '#f97316' };
  }
  if (n.includes('bolmart')) {
    return { bg: 'bg-rose-500', text: 'text-white', hex: '#f43f5e' };
  }
  if (n.includes('grandmart')) {
    return { bg: 'bg-indigo-500', text: 'text-white', hex: '#6366f1' };
  }
  if (n.includes('megastore')) {
    return { bg: 'bg-fuchsia-500', text: 'text-white', hex: '#d946ef' };
  }
  return { bg: 'bg-emerald-500', text: 'text-white', hex: '#10b981' };
};

  const explicitImageUrl = getExplicitProductImageUrl(product);
  const autoBingUrl = `https://tse2.mm.bing.net/th?q=${encodeURIComponent(product.productName + ' product')}&w=200&h=200&c=7&rs=1&p=0`;
  const [useFallbackBing, setUseFallbackBing] = useState(() => Boolean(explicitImageUrl && isImageUrlFailed(explicitImageUrl)));
  const imgRef = useRef<HTMLImageElement | null>(null);
  const initialImageUrl = (explicitImageUrl && !isImageUrlFailed(explicitImageUrl)) ? explicitImageUrl : autoBingUrl;
  const [isImageLoading, setIsImageLoading] = useState(() => !isImageUrlLoaded(initialImageUrl));

  useEffect(() => {
    setImageError(false);
    setUseFallbackBing(Boolean(explicitImageUrl && isImageUrlFailed(explicitImageUrl)));
  }, [explicitImageUrl, product.productName]);

  const imageUrl = (explicitImageUrl && !useFallbackBing) ? explicitImageUrl : autoBingUrl;

  useLayoutEffect(() => {
    if (imageError || isImageUrlLoaded(imageUrl)) {
      setIsImageLoading(false);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      markImageUrlLoaded(imageUrl);
      setIsImageLoading(false);
    } else {
      setIsImageLoading(true);
    }
  }, [imageUrl, imageError]);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0) {
      markImageUrlLoaded(imageUrl);
      setIsImageLoading(false);
    } else if (explicitImageUrl && !useFallbackBing) {
      markImageUrlFailed(explicitImageUrl);
      setUseFallbackBing(true);
      setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
    } else {
      markImageUrlFailed(imageUrl);
      setIsImageLoading(false);
      setImageError(true);
    }
  };

  useEffect(() => {
    if (imageError || !isImageLoading) return;
    if (isImageUrlLoaded(imageUrl)) {
      setIsImageLoading(false);
      return;
    }
    const el = imgRef.current;
    if (!el) return;

    if (el.complete) {
      if (el.naturalWidth > 0) {
        markImageUrlLoaded(imageUrl);
        setIsImageLoading(false);
        return;
      }
      if (explicitImageUrl && !useFallbackBing) {
        markImageUrlFailed(explicitImageUrl);
        setUseFallbackBing(true);
        setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
      } else {
        markImageUrlFailed(imageUrl);
        setIsImageLoading(false);
        setImageError(true);
      }
      return;
    }

    const pollTimer = window.setInterval(() => {
      const cur = imgRef.current;
      if (cur && cur.complete && cur.naturalWidth > 0) {
        markImageUrlLoaded(imageUrl);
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
          markImageUrlLoaded(imageUrl);
          setIsImageLoading(false);
          return;
        }
        if (explicitImageUrl && !useFallbackBing) {
          markImageUrlFailed(explicitImageUrl);
          setUseFallbackBing(true);
          setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
        } else {
          markImageUrlFailed(imageUrl);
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
            markImageUrlLoaded(imageUrl);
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
  }, [imageUrl, imageError, isImageLoading, explicitImageUrl, useFallbackBing, autoBingUrl]);
  const rawEndDate = extractProductEndDate(product, catalogEndDate);
  const countdownInfo = calculateDaysLeft(rawEndDate);
  const isUpcoming = Boolean((product as any)._isUpcoming);
  const isExpired = Boolean(!isUpcoming && countdownInfo && countdownInfo.daysLeft < 0);

  const formattedMarketName = marketName 
    ? marketName.replace(/\s+market$/i, '').trim().toLowerCase().replace(/^\w/, c => c.toUpperCase())
    : '';

  const compactMarketLabel = (() => {
    const raw = (marketName || '').trim();
    if (!raw) return '';
    const withoutMarket = raw.replace(/\s+market$/i, '').trim();
    if (withoutMarket.length <= 2) return raw;
    return withoutMarket;
  })();

  const showTopLeftMarketBadge = Boolean((showMarketTextOnly && compactMarketLabel) || (!showMarketTextOnly && marketLogoUrl));
  const softBadge = getMarketSoftBadgeStyle(marketName || '', accentColor);
  const discountBadgeText = formatDiscountBadge(product);
  const hasCheaperBar = Boolean(cheaperAlternative || hasCheaperAlternative);
  const cheaperLocativeText = cheaperAlternative ? formatMarketLocative(cheaperAlternative.marketName) : '';
  const cheaperPriceRaw = cheaperAlternative ? String(cheaperAlternative.price || '').trim() : '';
  const cheaperPriceFormatted = cheaperPriceRaw
    ? (cheaperPriceRaw.includes('₼') ? cheaperPriceRaw : `${cheaperPriceRaw} ₼`)
    : '';
  const oldPriceFormatted = product.oldPrice && product.oldPrice !== '---'
    ? (String(product.oldPrice).includes('₼') ? product.oldPrice : `${product.oldPrice} ₼`)
    : null;

  return (
    <div
      style={{ WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
      className={`relative flex flex-col h-full select-none ${showMarketRibbon ? (isMiniRow ? 'pt-3.5 sm:pt-4' : isMini ? 'pt-4 sm:pt-5' : 'pt-5 sm:pt-5.5') : ''}`}
    >
      {/* Market Name Tab - Sits UNDER the card (z-0), extends well below top-left rounded corner */}
      {showMarketRibbon && formattedMarketName && (
        <div 
          className={`absolute top-0 left-0 z-0 ${softBadge.bg} ${softBadge.text} ${isMiniRow ? 'px-2 pt-[3px]' : isMini ? 'px-2 sm:px-2.5 pt-1' : 'px-2.5 sm:px-3 pt-1'} rounded-t-lg sm:rounded-t-xl flex items-start justify-center pointer-events-none select-none max-w-[88%] shadow-xs`}
          style={{ height: isMiniRow ? '34px' : isMini ? '38px' : '44px', backgroundColor: softBadge.hex }}
          title={marketName}
        >
          <span className={`${isMiniRow ? 'text-[9px] sm:text-[10.5px]' : isMini ? 'text-[9.5px] sm:text-[11px]' : 'text-[11px] sm:text-xs'} font-black tracking-tight whitespace-nowrap leading-none`}>
            {formattedMarketName}
          </span>
        </div>
      )}

      <div 
        id={id}
        onClick={onClick}
        className={`
        bg-white rounded-2xl overflow-hidden transition-all duration-200
        ${isMiniRow ? 'flex flex-row p-1.5 sm:p-2 items-center' : isPureList ? 'flex flex-row p-2 sm:p-2.5 items-center' : isRowOnMobile ? 'flex flex-row sm:flex-col p-2 sm:p-0 items-center sm:items-stretch' : 'flex flex-col'}
        h-full group relative cursor-pointer z-10
        ${hasCheaperBar
          ? 'shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-sm border border-emerald-300/90 hover:border-emerald-400'
          : 'shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-sm border border-gray-200/80 hover:border-gray-300'}
        ${isHighlighted ? 'ring-4 ring-yellow-400 ring-offset-2 scale-105 z-20' : ''}
      `}>

        {isAdmin && (
          <button 
            onClick={(e) => {
              e.stopPropagation();
              if (onEdit) onEdit();
            }}
            className="absolute z-30 bg-white/95 rounded-full shadow-xs text-gray-500 hover:text-blue-600 border border-gray-200 opacity-0 group-hover:opacity-100 transition-opacity top-2.5 left-2.5 p-1"
          >
            <Edit2 className={isMini ? "w-2.5 h-2.5 sm:w-3 sm:h-3" : "w-3 h-3"} />
          </button>
        )}

        {isAdmin && onExportInstagram && (
          <AdminIgExportButton onExportInstagram={onExportInstagram} isMini={isMini || isMiniRow} />
        )}

        {/* Inner Body Wrapper: Inset Image + Details */}
        <div className={`${
          isMiniRow || isPureList
            ? 'flex flex-row items-center flex-1 min-w-0 w-full'
            : isRowOnMobile
              ? 'flex flex-row sm:flex-col items-center sm:items-stretch flex-1 min-w-0 w-full sm:p-1.5 sm:pb-2'
              : `flex flex-col flex-1 min-w-0 w-full ${isMini ? 'p-1.5' : isThreeColMobile ? 'p-1.5 sm:p-2' : 'p-2 sm:p-2.5'}`
        }`}>

          {/* Product Image Container */}
          <div
            data-search-product-image="true"
            className={`
            ${isMiniRow
              ? 'w-[78px] h-[78px] min-[380px]:w-[84px] min-[380px]:h-[84px] sm:w-[92px] sm:h-[92px] md:w-[96px] md:h-[96px] lg:w-[100px] lg:h-[100px] rounded-xl shrink-0'
              : isPureList
                ? 'w-24 h-24 xs:w-28 xs:h-28 sm:w-28 sm:h-28 rounded-xl shrink-0'
                : isRowOnMobile
                  ? 'w-24 h-24 xs:w-28 xs:h-28 sm:w-full sm:aspect-square rounded-xl shrink-0'
                  : 'aspect-square w-full rounded-xl'}
            relative overflow-hidden bg-[#f4f6f5] flex items-center justify-center p-1.5 sm:p-2
          `}>
            {!imageError && isImageLoading && (
              <div className="absolute inset-0 z-[4] pointer-events-none overflow-hidden bg-sky-100/80 backdrop-blur-sm animate-pulse" aria-hidden="true">
                <div className="w-full h-full bg-gradient-to-br from-sky-200/85 via-blue-100/75 to-indigo-100/70 blur-md scale-110" />
              </div>
            )}

            {!imageError ? (
              <img 
                ref={imgRef}
                key={imageUrl}
                src={imageUrl} 
                alt={cleanName}
                className={`w-full h-full object-contain object-center mix-blend-multiply group-hover:scale-105 transition-[transform,opacity,filter] duration-300 ${
                  isImageLoading ? 'opacity-0 blur-sm' : isExpired ? 'grayscale-[55%] opacity-85 blur-none' : 'opacity-100 blur-none'
                }`}
                onLoad={handleImageLoad}
                onError={() => {
                  if (explicitImageUrl && !useFallbackBing) {
                    markImageUrlFailed(explicitImageUrl);
                    setUseFallbackBing(true);
                    setIsImageLoading(!isImageUrlLoaded(autoBingUrl));
                  } else {
                    markImageUrlFailed(imageUrl);
                    setIsImageLoading(false);
                    setImageError(true);
                  }
                }}
                loading={isMini || eagerImage ? 'eager' : 'lazy'}
                decoding="async"
              />
            ) : (
              <div className={`w-full h-full flex items-center justify-center ${isExpired ? 'bg-gray-100/70 text-gray-400 grayscale-[55%]' : `bg-${accentColor}-50 text-${accentColor}-300`} flex-col gap-1`}>
                {getCategoryIcon(product.category, true)}
              </div>
            )}

            {/* Soft light-gray wash overlay + diagonal BİTDİ stamp for expired products */}
            {isExpired && (
              <>
                <div className="absolute inset-0 bg-gray-200/25 pointer-events-none z-[5]" />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-[15]">
                  <span
                    className={`-rotate-12 select-none uppercase font-black tracking-widest text-red-600/90 bg-white/85 backdrop-blur-[1px] border-2 border-red-600/85 rounded-lg shadow-md leading-none ${
                      isMini
                        ? 'text-xs sm:text-sm px-2 py-0.5'
                        : isListMode
                          ? 'text-xs sm:text-sm px-2 sm:px-2.5 py-0.5'
                          : isThreeColMobile
                            ? 'text-xs sm:text-base md:text-lg px-2 sm:px-3 py-0.5 sm:py-1'
                            : 'text-base sm:text-xl px-3.5 py-1'
                    }`}
                  >
                    BİTDİ
                  </span>
                </div>
              </>
            )}

            {/* Top-Left Inside Image Box: Red -XX% pill, Sabah badge, or Market badge */}
            {(discountBadgeText || showTopLeftMarketBadge || (isUpcoming && !isExpired)) && (
              <div className={`absolute ${isMini ? 'top-1 left-1' : 'top-1.5 left-1.5'} z-20 flex flex-col items-start gap-1 pointer-events-none max-w-[calc(100%-2.25rem)]`}>
                {discountBadgeText && (
                  <span
                    className={`inline-flex items-center justify-center rounded-full bg-red-500 text-white font-extrabold leading-none tracking-tight shadow-2xs tabular-nums whitespace-nowrap select-none ${
                      isMiniRow || isMini
                        ? 'text-[9px] sm:text-[10px] px-1.5 py-[2.5px]'
                        : isThreeColMobile
                          ? 'text-[9.5px] min-[380px]:text-[10px] sm:text-[11px] px-1.5 sm:px-2 py-[3px] sm:py-1'
                          : 'text-[10.5px] sm:text-xs px-2 py-1'
                    }`}
                  >
                    {discountBadgeText}
                  </span>
                )}
                {isUpcoming && !isExpired && (
                  <span
                    className={`bg-emerald-600 text-white font-extrabold rounded-full shadow-xs tracking-tight leading-none flex items-center shrink-0 select-none ${
                      isThreeColMobile
                        ? 'text-[9px] sm:text-[10.5px] px-1.5 py-0.5'
                        : isMini
                          ? 'text-[8.5px] sm:text-[10px] px-1.5 py-0.5'
                          : 'text-[10px] sm:text-[11px] px-2 py-0.5'
                    }`}
                  >
                    Sabah
                  </span>
                )}
                {showMarketTextOnly && compactMarketLabel ? (
                  <span
                    className={`${isMini ? 'text-[8.5px] sm:text-[9.5px]' : isThreeColMobile ? 'text-[9px] sm:text-[10.5px]' : 'text-[9.5px] sm:text-[11px]'} font-extrabold text-[#172e63] bg-white/95 px-1.5 py-0.5 rounded-full border border-gray-200/80 leading-none tracking-tight shadow-2xs truncate max-w-full`}
                    title={marketName || compactMarketLabel}
                  >
                    {compactMarketLabel}
                  </span>
                ) : !showMarketTextOnly && marketLogoUrl ? (
                  <div 
                    className={`${isMini ? 'w-5 h-5' : isThreeColMobile ? 'w-5 h-5 sm:w-6 sm:h-6' : 'w-6 h-6 sm:w-7 sm:h-7'} rounded-lg bg-white/95 p-0.5 shadow-xs border border-gray-200/70 flex items-center justify-center overflow-hidden shrink-0`}
                    title={marketName || "Market"}
                  >
                    <img src={marketLogoUrl} alt={marketName || "Market"} className="w-full h-full object-contain" />
                  </div>
                ) : null}
              </div>
            )}

            {/* Bottom-Left Inside Image Box: Countdown Pill */}
            {!isUpcoming && !hideCountdown && countdownInfo && countdownInfo.daysLeft >= 0 && (
              <div
                className={`absolute ${isMini ? 'bottom-1 left-1' : 'bottom-1.5 left-1.5'} z-20 pointer-events-none ${!isAdmin && onToggleFavorite && !isMiniRow && !isPureList ? 'max-w-[calc(100%-2.4rem)]' : 'max-w-[calc(100%-0.75rem)]'}`}
                title={`Bitmə tarixi: ${countdownInfo.formattedDate} (${countdownInfo.daysLeft === 1 ? 'Son gün' : `${countdownInfo.daysLeft} gün qaldı`})`}
              >
                <span
                  className={`inline-flex items-center gap-1 font-extrabold rounded-full shadow-xs tracking-tight leading-snug whitespace-nowrap select-none ${
                    countdownInfo.daysLeft <= 1
                      ? 'bg-red-500 text-white'
                      : 'bg-amber-400 text-gray-950'
                  } ${
                    isMiniRow || isMini
                      ? 'text-[9px] sm:text-[10px] px-1.5 py-[2px]'
                      : isThreeColMobile
                        ? 'text-[9px] min-[380px]:text-[9.5px] sm:text-[11px] px-1.5 sm:px-2 py-[2px] sm:py-[3px]'
                        : 'text-[10px] sm:text-[11.5px] px-2 py-[3px]'
                  }`}
                >
                  {(isMini || isListMode) && (
                    <Clock className="w-2.5 h-2.5 shrink-0" strokeWidth={2.5} />
                  )}
                  <span className="truncate leading-snug">
                    {(isMini || isListMode)
                      ? (countdownInfo.daysLeft <= 1 ? 'Son' : countdownInfo.daysLeft)
                      : (countdownInfo.daysLeft <= 1 ? 'Son gün' : `${countdownInfo.daysLeft} günə bitir`)}
                  </span>
                </span>
              </div>
            )}

            {/* Bottom-Right (or Top-Right in list rows): Circular + / Check Quick Toggle */}
            {!isAdmin && onToggleFavorite && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite();
                }}
                aria-label={isFavorite ? "Siyahıdan çıxar" : "Siyahıya əlavə et"}
                className={`absolute z-30 ${
                  (isMiniRow || isPureList)
                    ? 'top-1 right-1 w-6 h-6'
                    : isMini
                      ? 'bottom-1 right-1 w-5.5 h-5.5'
                      : isThreeColMobile
                        ? 'bottom-1 right-1 sm:bottom-1.5 sm:right-1.5 w-6 h-6 sm:w-7 sm:h-7'
                        : 'bottom-1.5 right-1.5 w-7 h-7 sm:w-8 sm:h-8'
                } rounded-full flex items-center justify-center shadow-xs border transition-all active:scale-90 cursor-pointer ${
                  isFavorite
                    ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                    : 'bg-white/95 hover:bg-white text-[#172e63] border-gray-200/90'
                }`}
              >
                {isFavorite ? (
                  <Check className={`${isMini || isMiniRow ? 'w-3 h-3' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'}`} strokeWidth={2.75} />
                ) : (
                  <Plus className={`${isMini || isMiniRow ? 'w-3 h-3' : 'w-3.5 h-3.5 sm:w-4 sm:h-4'}`} strokeWidth={2.5} />
                )}
              </button>
            )}
          </div>

          {/* Content Area Below / Side of Image */}
          <div className={`${
            isMiniRow
              ? 'flex-1 min-w-0 pl-2 sm:pl-2.5 py-0.5 flex flex-col justify-between h-full'
              : isPureList
                ? 'flex-1 min-w-0 pl-3.5 p-1 flex flex-col justify-between h-full'
                : isRowOnMobile
                  ? 'flex-1 min-w-0 pl-3 sm:pl-0.5 pt-0 sm:pt-2 px-0.5 flex flex-col justify-between h-full'
                  : 'pt-2 px-0.5 pb-0.5 flex-1 flex flex-col justify-between'
          }`}>
            <div>
              <div className={`${
                isMiniRow
                  ? 'min-h-0'
                  : isPureList
                    ? 'min-h-0'
                    : isRowOnMobile
                      ? 'min-h-0 sm:min-h-[2.45rem]'
                      : 'min-h-0'
              } flex items-start`}>
                <WholeWordsTitle
                  text={quantityBadge ? cleanName : product.productName}
                  maxLines={2}
                  className={`font-bold text-[#172e63] tracking-tight ${
                    isMiniRow
                      ? 'leading-[1.2] text-[13px] min-[380px]:text-[13.5px] sm:text-[14.5px]'
                      : isPureList
                        ? 'leading-[1.22] text-[15px] min-[380px]:text-[16px] sm:text-lg'
                        : isRowOnMobile
                          ? 'leading-[1.22] text-[15px] sm:text-sm md:text-[15px]'
                          : isThreeColMobile
                            ? 'leading-[1.24] text-[12px] min-[380px]:text-[12.5px] sm:text-[14px] min-h-[2.48em]'
                            : isMini
                              ? 'leading-[1.22] text-xs sm:text-[13px] min-h-[2.44em]'
                              : 'leading-[1.24] text-[14.5px] min-[380px]:text-[15.5px] sm:text-[16.5px] min-h-[2.48em]'
                  }`}
                />
              </div>

              {/* Quantity/Weight Subtitle */}
              <div className="mt-0.5 leading-none flex items-center">
                {quantityBadge ? (
                  <span
                    className={`font-medium text-gray-400 tracking-tight leading-tight truncate ${
                      isThreeColMobile ? 'text-[10.5px] min-[380px]:text-[11px] sm:text-xs' : 'text-[11px] sm:text-xs'
                    }`}
                    title={`Miqdar / Çəki: ${quantityBadge}`}
                  >
                    {quantityBadge}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className={`leading-tight opacity-0 select-none pointer-events-none ${
                      isThreeColMobile ? 'text-[10.5px] min-[380px]:text-[11px] sm:text-xs' : 'text-[11px] sm:text-xs'
                    }`}
                  >
                    &nbsp;
                  </span>
                )}
              </div>
            </div>

            {/* Price Row */}
            <div className={`${isMiniRow ? 'mt-1' : isThreeColMobile ? 'mt-1.5' : isMini ? 'mt-1.5' : 'mt-2'} flex flex-nowrap items-baseline ${isThreeColMobile || isMiniRow ? 'gap-x-1 sm:gap-x-1.5' : 'gap-x-1.5'} overflow-hidden min-w-0`}>
              <span className={`font-extrabold ${isExpired ? 'text-gray-400' : 'text-[#172e63]'} leading-none tabular-nums tracking-tight ${
                isMiniRow
                  ? 'text-[14.5px] min-[380px]:text-[15.5px] sm:text-base'
                  : isPureList
                    ? 'text-lg min-[380px]:text-xl'
                    : isRowOnMobile
                      ? 'text-lg sm:text-base'
                      : isThreeColMobile
                        ? 'text-[14px] min-[380px]:text-[15px] min-[400px]:text-[16px] sm:text-[18px]'
                        : isMini
                          ? 'text-[14px] sm:text-base'
                          : 'text-[16.5px] sm:text-[19px]'
              } shrink-0 whitespace-nowrap`}>
                {product.newPrice} <span className="text-[0.86em] font-bold">₼</span>
              </span>
              {oldPriceFormatted && (
                <span className={`text-gray-400 line-through leading-none font-medium tabular-nums ${
                  isMiniRow
                    ? 'text-[10px] sm:text-xs'
                    : isPureList
                      ? 'text-xs sm:text-sm'
                      : isRowOnMobile
                        ? 'text-xs sm:text-sm'
                        : isThreeColMobile
                          ? 'text-[10px] min-[380px]:text-[10.5px] sm:text-xs'
                          : isMini
                            ? 'text-[10.5px] sm:text-xs'
                            : 'text-xs sm:text-[13px]'
                } shrink-0 whitespace-nowrap truncate`}>
                  {oldPriceFormatted}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Flush Soft-Mint Footer Bar for Cheaper Alternative */}
        {hasCheaperBar && (
          <div
            className={`w-full bg-[#dcfce7] text-[#15803d] flex items-center justify-center gap-0.5 font-bold tracking-tight leading-none whitespace-nowrap overflow-hidden shrink-0 ${
              isThreeColMobile || isMini
                ? 'px-1.5 py-1 sm:py-1.5 text-[9.5px] min-[380px]:text-[10px] sm:text-[11px]'
                : 'px-2 py-1.5 text-[11px] sm:text-xs'
            }`}
          >
            <span className="truncate">
              {cheaperAlternative ? `↓ ${cheaperLocativeText} ${cheaperPriceFormatted}` : '↓ Daha ucuzu var'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductCard;
