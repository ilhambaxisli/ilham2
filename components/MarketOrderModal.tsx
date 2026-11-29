import React, { useState, useEffect } from 'react';
import { X, RotateCcw, MapPin, Check } from 'lucide-react';
import { MarketData } from '../types';

interface MarketOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  markets: MarketData[];
  isMarketExpiredFn: (market: MarketData) => boolean;
  onApplyOrder: (orderedMarketIds: string[]) => void;
  onResetDefault: () => void;
}

const MarketOrderModal: React.FC<MarketOrderModalProps> = ({
  isOpen,
  onClose,
  markets,
  isMarketExpiredFn,
  onApplyOrder,
  onResetDefault,
}) => {
  const [draftSelectedIds, setDraftSelectedIds] = useState<string[]>([]);
  const [resetFeedback, setResetFeedback] = useState(false);

  // Every time the modal opens, start fresh with empty selection circles
  useEffect(() => {
    if (isOpen) {
      setDraftSelectedIds([]);
      setResetFeedback(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleToggleMarket = (marketId: string) => {
    setResetFeedback(false);
    const existsIdx = draftSelectedIds.indexOf(marketId);
    const next =
      existsIdx >= 0
        ? draftSelectedIds.filter((id) => id !== marketId)
        : [...draftSelectedIds, marketId];
    setDraftSelectedIds(next);
    if (next.length > 0) {
      onApplyOrder(next);
    } else {
      onResetDefault();
    }
  };

  const handleRefreshClick = () => {
    setDraftSelectedIds([]);
    onResetDefault();
    setResetFeedback(true);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-[fadeIn_0.2s_ease-out]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm sm:max-w-[430px] md:max-w-[460px] bg-white shadow-2xl rounded-2xl flex flex-col overflow-hidden h-[520px] sm:h-[580px] md:h-[610px] max-h-[90dvh] z-10 border border-gray-100"
      >
        {/* Subtle Top Drag Pill (matching ProductDetailModal) */}
        <div className="w-full flex items-center justify-center pt-2 pb-0.5 bg-white shrink-0">
          <div className="w-10 h-1 rounded-full bg-gray-300" />
        </div>

        {/* Fixed Modal Top Header Bar */}
        <div className="relative w-full px-3.5 py-2.5 bg-white border-b border-gray-100 flex items-center justify-between gap-2 z-30 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 stroke-[2.3]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-black text-gray-900 text-base sm:text-lg tracking-tight truncate leading-tight">
                Ən yaxın market
              </h2>
              <p className="text-[11px] font-medium text-gray-400 truncate leading-tight">
                Yaxınlıq sırasına görə ardıcıl seçin
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleRefreshClick}
              className="p-1.5 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-full transition-colors cursor-pointer active:scale-90"
              title="Varsayılana qaytar"
              aria-label="Varsayılana qaytar"
            >
              <RotateCcw className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors cursor-pointer"
              title="Bağla"
              aria-label="Bağla"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {resetFeedback && (
          <div className="px-3.5 py-1.5 bg-emerald-50 border-b border-emerald-100 text-[11px] sm:text-xs font-bold text-emerald-700 flex items-center gap-1.5 shrink-0">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Varsayılan market sırası bərpa edildi</span>
          </div>
        )}

        {/* Scrollable Market Selection List */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-2.5 space-y-2 bg-gray-50/40">
          {markets.map((market) => {
            const orderIdx = draftSelectedIds.indexOf(market.id);
            const isSelected = orderIdx >= 0;
            const orderNum = orderIdx + 1;
            const isExpired = isMarketExpiredFn(market);

            return (
              <button
                key={market.id}
                type="button"
                onClick={() => handleToggleMarket(market.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition-all cursor-pointer select-none active:scale-[0.99] text-left ${
                  isSelected
                    ? 'bg-emerald-50/80 border-emerald-400 shadow-2xs'
                    : 'bg-white hover:bg-gray-50 border-gray-200/90'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white border border-gray-100 shadow-2xs flex items-center justify-center overflow-hidden shrink-0">
                    {market.logoUrl ? (
                      <img
                        src={market.logoUrl}
                        alt={market.name}
                        className={`w-full h-full object-contain p-1 ${isExpired ? 'grayscale-[55%] opacity-80' : ''}`}
                      />
                    ) : (
                      <span
                        className={`${
                          isExpired ? 'text-gray-400' : `text-${market.themeColor || 'green'}-700`
                        } font-black text-base`}
                      >
                        {market.logoPlaceholder || market.name?.charAt(0) || 'M'}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`font-extrabold text-sm sm:text-base truncate ${
                        isSelected
                          ? 'text-emerald-950'
                          : isExpired
                          ? 'text-gray-400'
                          : 'text-gray-800'
                      }`}
                    >
                      {market.name}
                    </span>
                    {isExpired && (
                      <span className="text-[10px] font-bold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-md shrink-0">
                        Bitib
                      </span>
                    )}
                  </div>
                </div>

                {/* Right-side empty / numbered rounded circle */}
                <span
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-black text-xs sm:text-sm tabular-nums shrink-0 transition-all ${
                    isSelected
                      ? 'bg-emerald-600 border-2 border-emerald-600 text-white shadow-xs scale-105'
                      : 'bg-white border-2 border-gray-300 text-transparent'
                  }`}
                >
                  {isSelected ? orderNum : ''}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom Action Footer */}
        <div className="px-3.5 py-2.5 bg-white border-t border-gray-100 flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-semibold text-gray-500">
            {draftSelectedIds.length > 0
              ? `${draftSelectedIds.length} market seçildi`
              : 'Seçilməyənlər varsayılan sırada qalır'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-extrabold shadow-xs transition-all cursor-pointer"
          >
            Hazırdır
          </button>
        </div>
      </div>
    </div>
  );
};

export default MarketOrderModal;
