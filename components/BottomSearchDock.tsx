import React, { useRef, useEffect, useState } from 'react';
import { Clock, Search, ShoppingBasket, X } from 'lucide-react';

interface BottomSearchDockProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSearchSubmit?: () => void;
  showFavorites: boolean;
  onShowFavoritesChange: (active: boolean) => void;
  favoritesCount: number;
  openSearchTrigger?: number;
  blurOnClear?: boolean;
  recentSearches?: string[];
  onQuickSearch?: (term: string) => void;
  onRemoveRecentSearch?: (term: string) => void;
  formatSearchChipLabel?: (term: string) => string;
  showHistoryStrip?: boolean;
}

const BottomSearchDock: React.FC<BottomSearchDockProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  showFavorites,
  onShowFavoritesChange,
  favoritesCount,
  openSearchTrigger = 0,
  blurOnClear = false,
  recentSearches = [],
  onQuickSearch,
  onRemoveRecentSearch,
  formatSearchChipLabel,
  showHistoryStrip = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [keyboardBottomOffset, setKeyboardBottomOffset] = useState(0);
  const [isHiddenByScroll, setIsHiddenByScroll] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const isInputFocusedRef = useRef(false);
  isInputFocusedRef.current = isInputFocused;
  const lastScrollYRef = useRef(0);

  // Focus center search bar when triggered externally (e.g. quick-search icon on Home)
  useEffect(() => {
    if (openSearchTrigger > 0) {
      setIsHiddenByScroll(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  }, [openSearchTrigger]);

  // Hide dock smoothly on scroll down, reveal on scroll up (or near top)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = Math.max(0, window.scrollY || 0);
    let rafId: number | null = null;
    let downAccum = 0;
    let upAccum = 0;

    const resetVisibility = () => {
      const currentY = Math.max(0, window.scrollY || 0);
      lastScrollYRef.current = currentY;
      downAccum = 0;
      upAccum = 0;
      if (currentY <= 60) {
        setIsHiddenByScroll(false);
      }
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const rawY = window.scrollY || window.pageYOffset || 0;
        // Ignore negative iOS Safari elastic overscroll at top
        if (rawY < 0) {
          setIsHiddenByScroll(false);
          lastScrollYRef.current = 0;
          downAccum = 0;
          upAccum = 0;
          return;
        }
        const currentY = rawY;
        const lastY = lastScrollYRef.current;
        const delta = currentY - lastY;
        lastScrollYRef.current = currentY;

        // Always show near the top of the page
        if (currentY <= 60) {
          setIsHiddenByScroll(false);
          downAccum = 0;
          upAccum = 0;
          return;
        }

        // Ignore elastic bottom bounce on iOS Safari so dock doesn't flicker at page end
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll > 0 && currentY >= maxScroll - 24) {
          downAccum = 0;
          upAccum = 0;
          return;
        }

        if (delta > 0) {
          upAccum = 0;
          downAccum += delta;
          if (downAccum > 14 && currentY > 88) {
            setIsHiddenByScroll(true);
            downAccum = 0;
          }
        } else if (delta < 0) {
          downAccum = 0;
          upAccum += -delta;
          if (upAccum > 10) {
            setIsHiddenByScroll(false);
            upAccum = 0;
          }
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('pageshow', resetVisibility);
    window.addEventListener('orientationchange', resetVisibility);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pageshow', resetVisibility);
      window.removeEventListener('orientationchange', resetVisibility);
    };
  }, []);

  // Keep fixed dock pinned flush above the mobile virtual keyboard even when scrolling down & back up
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const updateOffset = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const activeTag = document.activeElement?.tagName;
        const hasFocusedField =
          isInputFocusedRef.current || activeTag === 'INPUT' || activeTag === 'TEXTAREA';
        if (!hasFocusedField) {
          setKeyboardBottomOffset((prev) => (prev === 0 ? prev : 0));
          return;
        }
        const vv = window.visualViewport;
        if (!vv) {
          setKeyboardBottomOffset(0);
          return;
        }
        const rawOffset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
        // Ignore small (< 120px) mobile address-bar / scroll-lag deltas; only lift for a real keyboard
        const nextOffset = rawOffset >= 120 ? rawOffset : 0;
        setKeyboardBottomOffset((prev) => (prev === nextOffset ? prev : nextOffset));
      });
    };

    updateOffset();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateOffset);
    vv?.addEventListener('scroll', updateOffset);
    window.addEventListener('resize', updateOffset);
    window.addEventListener('focusin', updateOffset);
    window.addEventListener('focusout', updateOffset);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', updateOffset);
      vv?.removeEventListener('scroll', updateOffset);
      window.removeEventListener('resize', updateOffset);
      window.removeEventListener('focusin', updateOffset);
      window.removeEventListener('focusout', updateOffset);
    };
  }, []);

  const handleRightSearchButtonClick = () => {
    if (searchQuery.trim().length >= 2) {
      onSearchSubmit?.();
      inputRef.current?.blur();
    } else {
      inputRef.current?.focus();
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length >= 2) {
      onSearchSubmit?.();
    }
    inputRef.current?.blur();
  };

  const hasActiveSearch = searchQuery.trim().length > 0;

  const shouldRenderHistory = showHistoryStrip && recentSearches.length > 0;
  const shouldHideDock = isHiddenByScroll && !isInputFocused && keyboardBottomOffset === 0;

  return (
    <div
      style={{
        bottom: `${keyboardBottomOffset}px`,
        transform: shouldHideDock ? 'translate3d(0, calc(100% + 28px), 0)' : 'translate3d(0, 0, 0)',
        WebkitTransform: shouldHideDock ? 'translate3d(0, calc(100% + 28px), 0)' : 'translate3d(0, 0, 0)',
      }}
      aria-hidden={shouldHideDock || undefined}
      className="fixed left-0 right-0 z-[60] pointer-events-none transition-transform duration-300 ease-out"
    >
      {/* iOS-safe feathered top fade (no mask-image over backdrop-filter, which WebKit can drop on fixed layers) */}
      <div
        aria-hidden="true"
        style={{
          background: 'linear-gradient(to bottom, rgba(246,248,247,0) 0%, rgba(246,248,247,0.74) 100%)',
        }}
        className="absolute inset-x-0 -top-4 h-6 pointer-events-none"
      />
      {/* Solid-translucent frosted band behind history chips and search bar */}
      <div
        aria-hidden="true"
        style={{
          WebkitBackdropFilter: 'blur(12px)',
          backdropFilter: 'blur(12px)',
        }}
        className="absolute inset-x-0 top-2 bottom-0 bg-[#f6f8f7]/80 pointer-events-none"
      />
      <div
        style={{
          paddingBottom: keyboardBottomOffset > 0
            ? '0.625rem'
            : 'calc(0.625rem + env(safe-area-inset-bottom, 0px))',
        }}
        className="relative z-10 max-w-3xl md:max-w-4xl mx-auto px-2 sm:px-6 pt-2 flex flex-col gap-1.5"
      >
        {shouldRenderHistory && (
          <div className={`${shouldHideDock ? 'pointer-events-none' : 'pointer-events-auto'} flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide touch-pan-x px-0.5 py-0.5`}>
            {recentSearches.map((term, idx) => {
              const displayLabel = formatSearchChipLabel ? formatSearchChipLabel(term) : term;
              return (
                <div
                  key={`dock-hist-${term}-${idx}`}
                  className="inline-flex items-center rounded-full bg-white text-[#172e63] border border-gray-200/85 hover:border-gray-300 text-xs sm:text-[13px] font-bold transition-all select-none shadow-[0_1px_3px_rgba(0,0,0,0.06)] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => onQuickSearch?.(term)}
                    title={term}
                    className="inline-flex items-center gap-1.5 pl-3 pr-1 py-1.5 cursor-pointer active:scale-95"
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                    <span className="leading-snug whitespace-nowrap">{displayLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveRecentSearch?.(term);
                    }}
                    title={`"${term}" axtarışını sil`}
                    aria-label={`"${term}" axtarışını sil`}
                    className="inline-flex items-center justify-center w-5 h-5 mr-1.5 rounded-full text-gray-400 hover:text-[#172e63] hover:bg-gray-100 active:scale-90 transition-all cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3 stroke-[2.5]" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <div
          className={`${shouldHideDock ? 'pointer-events-none' : 'pointer-events-auto'} flex items-center gap-1.5 sm:gap-2 w-full min-w-0 rounded-[24px] p-1.5 sm:p-2 bg-[#1e3a8a]/95 border border-white/10 shadow-[0_12px_32px_rgba(29,78,216,0.34)]`}
        >
          {/* Sol: Səbət ikonu (Seçilənlər) */}
          <button
            type="button"
            onClick={() => onShowFavoritesChange(!showFavorites)}
            className={`
              relative flex items-center justify-center w-10 h-10 min-[360px]:w-11 min-[360px]:h-11 sm:w-12 sm:h-12 rounded-[16px] sm:rounded-[18px] transition-all shrink-0 cursor-pointer select-none active:scale-95
              ${showFavorites
                ? 'bg-[#ef4444] text-white shadow-md shadow-red-500/25'
                : 'bg-[#1d4ed8]/85 hover:bg-[#2563eb] text-white/90 border border-white/5'
              }
            `}
            title="Seçilənlər"
            aria-label="Seçilənlər"
          >
            <ShoppingBasket
              className="w-5 h-5 sm:w-[22px] sm:h-[22px] shrink-0 text-white"
              strokeWidth={2.2}
            />
            {favoritesCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 flex items-center justify-center text-[10px] font-black rounded-full border-2 border-[#1e3a8a] leading-none tabular-nums shadow-sm ${
                  showFavorites
                    ? 'bg-white text-[#dc2626]'
                    : 'bg-[#ef4444] text-white'
                }`}
              >
                {favoritesCount}
              </span>
            )}
          </button>

          {/* Orta: Axtarış sahəsi (16px on mobile to prevent iOS Safari auto-zoom) */}
          <form
            onSubmit={handleSearchSubmit}
            className={`
              relative flex-1 min-w-0 h-10 min-[360px]:h-11 sm:h-12 rounded-[16px] sm:rounded-[18px] transition-all border
              ${hasActiveSearch
                ? 'border-[#f87171]/80 bg-[#1d4ed8]/75 ring-2 ring-red-400/25'
                : 'border-white/5 bg-[#1d4ed8]/75 focus-within:bg-[#2563eb]/85 focus-within:border-[#f87171]/80 focus-within:ring-2 focus-within:ring-red-400/25'
              }
            `}
          >
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onFocus={() => {
                setIsInputFocused(true);
                setIsHiddenByScroll(false);
              }}
              onBlur={() => {
                setIsInputFocused(false);
                setKeyboardBottomOffset(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.currentTarget.blur();
                }
              }}
              className={`block w-full h-full pl-3 sm:pl-4 ${searchQuery ? 'pr-9 sm:pr-10' : 'pr-3 sm:pr-4'} bg-transparent border-none focus:outline-none focus:ring-0 text-white placeholder-blue-200/65 text-[16px] sm:text-[15px] rounded-[16px] sm:rounded-[18px] font-medium appearance-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden`}
              placeholder="Məhsul axtar..."
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  if (blurOnClear) {
                    inputRef.current?.blur();
                  } else {
                    inputRef.current?.focus();
                  }
                }}
                className="absolute inset-y-0 right-0 pr-2.5 sm:pr-3 flex items-center text-blue-200/75 hover:text-white transition-colors cursor-pointer"
                title="Axtarışı təmizlə"
                aria-label="Axtarışı təmizlə"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            )}
          </form>

          {/* Sağ: Axtarış düyməsi */}
          <button
            type="button"
            onClick={handleRightSearchButtonClick}
            className="relative flex items-center justify-center w-10 h-10 min-[360px]:w-11 min-[360px]:h-11 sm:w-12 sm:h-12 rounded-full bg-[#ef4444] hover:bg-[#f87171] text-white transition-all shrink-0 cursor-pointer select-none active:scale-95 shadow-md shadow-red-500/25"
            title="Məhsul axtar"
            aria-label="Məhsul axtar"
          >
            <Search className="w-5 h-5 sm:w-[22px] sm:h-[22px]" strokeWidth={2.5} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default BottomSearchDock;

