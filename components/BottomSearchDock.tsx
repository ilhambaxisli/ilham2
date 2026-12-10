import React, { useRef, useEffect, useState } from 'react';
import { Search, ShoppingBasket, X } from 'lucide-react';

interface BottomSearchDockProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSearchSubmit?: () => void;
  showFavorites: boolean;
  onShowFavoritesChange: (active: boolean) => void;
  favoritesCount: number;
  openSearchTrigger?: number;
  blurOnClear?: boolean;
}

const BottomSearchDock: React.FC<BottomSearchDockProps> = ({
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  showFavorites,
  onShowFavoritesChange,
  favoritesCount,
  openSearchTrigger = 0,
  blurOnClear = false
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [keyboardBottomOffset, setKeyboardBottomOffset] = useState(0);

  // Focus center search bar when triggered externally (e.g. quick-search icon on Home)
  useEffect(() => {
    if (openSearchTrigger > 0) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  }, [openSearchTrigger]);

  // Keep fixed dock pinned flush above the mobile virtual keyboard even when scrolling down & back up
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const updateOffset = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const vv = window.visualViewport;
        if (!vv) {
          setKeyboardBottomOffset(0);
          return;
        }
        const nextOffset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
        setKeyboardBottomOffset((prev) => (prev === nextOffset ? prev : nextOffset));
      });
    };

    updateOffset();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateOffset);
    vv?.addEventListener('scroll', updateOffset);
    window.addEventListener('resize', updateOffset);
    window.addEventListener('scroll', updateOffset, { passive: true });
    window.addEventListener('focusin', updateOffset);
    window.addEventListener('focusout', updateOffset);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', updateOffset);
      vv?.removeEventListener('scroll', updateOffset);
      window.removeEventListener('resize', updateOffset);
      window.removeEventListener('scroll', updateOffset);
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

  return (
    <div
      style={{ bottom: `${keyboardBottomOffset}px` }}
      className="fixed left-0 right-0 z-40 pointer-events-none"
    >
      <div className="max-w-3xl md:max-w-4xl mx-auto px-2.5 sm:px-6 pb-2.5 sm:pb-3.5 pt-1">
        <div
          className="pointer-events-auto flex items-center gap-2 w-full rounded-[24px] p-1.5 sm:p-2 bg-[#161917]/95 backdrop-blur-md border border-white/10 shadow-[0_12px_32px_rgba(15,23,18,0.34)]"
        >
          {/* Sol: Səbət ikonu (Seçilənlər) */}
          <button
            type="button"
            onClick={() => onShowFavoritesChange(!showFavorites)}
            className={`
              relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-[18px] transition-all shrink-0 cursor-pointer select-none active:scale-95
              ${showFavorites
                ? 'bg-[#c8f135] text-[#141715] shadow-md shadow-[#c8f135]/20'
                : 'bg-[#252926] hover:bg-[#2f3430] text-white/90 border border-white/5'
              }
            `}
            title="Seçilənlər"
            aria-label="Seçilənlər"
          >
            <ShoppingBasket
              className={`w-5 h-5 sm:w-[22px] sm:h-[22px] shrink-0 ${
                showFavorites ? 'text-[#141715]' : 'text-white'
              }`}
              strokeWidth={2.2}
            />
            {favoritesCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 flex items-center justify-center text-[10px] font-black rounded-full border-2 border-[#161917] leading-none tabular-nums shadow-xs ${
                  showFavorites
                    ? 'bg-[#141715] text-[#c8f135]'
                    : 'bg-[#c8f135] text-[#141715]'
                }`}
              >
                {favoritesCount}
              </span>
            )}
          </button>

          {/* Orta: Qaranlıq axtarış sahəsi */}
          <form
            onSubmit={handleSearchSubmit}
            className={`
              relative flex-1 min-w-0 h-11 sm:h-12 rounded-[18px] transition-all border
              ${hasActiveSearch
                ? 'border-[#c8f135]/70 bg-[#252926] ring-2 ring-[#c8f135]/20'
                : 'border-white/5 bg-[#252926] focus-within:bg-[#2a2f2b] focus-within:border-[#c8f135]/70 focus-within:ring-2 focus-within:ring-[#c8f135]/20'
              }
            `}
          >
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.currentTarget.blur();
                }
              }}
              className={`block w-full h-full pl-3.5 sm:pl-4 ${searchQuery ? 'pr-10' : 'pr-3.5 sm:pr-4'} bg-transparent border-none focus:outline-hidden text-white placeholder-gray-400 text-sm sm:text-[15px] rounded-[18px] font-medium appearance-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden`}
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
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-white transition-colors cursor-pointer"
                title="Axtarışı təmizlə"
                aria-label="Axtarışı təmizlə"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            )}
          </form>

          {/* Sağ: Açıq yaşıl (lime) axtarış düyməsi */}
          <button
            type="button"
            onClick={handleRightSearchButtonClick}
            className="relative flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#c8f135] hover:bg-[#d3f752] text-[#141715] transition-all shrink-0 cursor-pointer select-none active:scale-95 shadow-md shadow-[#c8f135]/15"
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

