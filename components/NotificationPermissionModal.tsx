import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Check, ExternalLink, Store, X } from 'lucide-react';
import {
  NotificationPermissionStatus,
  NotificationPreferences,
  isEmbeddedPreviewFrame,
  isMarketSelectedForNotifications,
  resetNotificationPromptDismissal,
} from '../utils/notifications';

export interface NotificationMarketOption {
  id: string;
  name: string;
  logoUrl?: string;
}

interface NotificationPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  permission: NotificationPermissionStatus;
  prefs: NotificationPreferences;
  markets?: NotificationMarketOption[];
  nearbyMarketIds?: string[];
  onRequestPermission: () => Promise<NotificationPermissionStatus>;
  onUpdatePrefs: (next: NotificationPreferences) => void;
}

const NotificationPermissionModal: React.FC<NotificationPermissionModalProps> = ({
  isOpen,
  onClose,
  permission,
  prefs,
  markets = [],
  nearbyMarketIds = [],
  onRequestPermission,
  onUpdatePrefs,
}) => {
  const [isRequesting, setIsRequesting] = useState(false);
  const inEmbeddedFrame = isEmbeddedPreviewFrame();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleEnableClick = async () => {
    if (isRequesting) return;
    setIsRequesting(true);
    try {
      await onRequestPermission();
    } finally {
      setIsRequesting(false);
    }
  };

  const isGranted = permission === 'granted';
  const isDenied = permission === 'denied';
  const isUnsupported = permission === 'unsupported';

  const allMarketIds = markets.map((m) => m.id);
  const selectedMarketCount =
    prefs.selectedMarketIds === null
      ? markets.length
      : markets.filter((m) => prefs.selectedMarketIds?.includes(m.id)).length;
  const isAllMarketsSelected =
    prefs.selectedMarketIds === null || (markets.length > 0 && selectedMarketCount === markets.length);

  const isSyncedWithNearby =
    nearbyMarketIds.length > 0 &&
    prefs.selectedMarketIds !== null &&
    prefs.selectedMarketIds.length === nearbyMarketIds.length &&
    nearbyMarketIds.every((id) => prefs.selectedMarketIds?.includes(id));

  const handleToggleMarket = (marketId: string) => {
    const currentSet = new Set(prefs.selectedMarketIds === null ? allMarketIds : prefs.selectedMarketIds);
    if (currentSet.has(marketId)) {
      currentSet.delete(marketId);
    } else {
      currentSet.add(marketId);
    }
    const nextIds = allMarketIds.filter((id) => currentSet.has(id));
    onUpdatePrefs({
      ...prefs,
      newDiscounts: true,
      selectedMarketIds: nextIds.length === markets.length && markets.length > 0 ? null : nextIds,
      manualMarketSelection: true,
    });
  };

  const handleSelectAllToggle = () => {
    if (isAllMarketsSelected) {
      onUpdatePrefs({
        ...prefs,
        newDiscounts: true,
        selectedMarketIds: [],
        manualMarketSelection: true,
      });
    } else {
      onUpdatePrefs({
        ...prefs,
        newDiscounts: true,
        selectedMarketIds: null,
        manualMarketSelection: true,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-[fadeIn_0.16s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-sm sm:max-w-[440px] md:max-w-[460px] shadow-2xl border border-gray-100 overflow-hidden max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isGranted && prefs.enabled
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                  : isDenied || !prefs.enabled
                    ? 'bg-amber-50 text-amber-600 border-amber-200'
                    : 'bg-emerald-50 text-emerald-600 border-emerald-200'
              }`}
            >
              {isGranted && prefs.enabled ? (
                <BellRing className="w-4 h-4" />
              ) : isDenied || !prefs.enabled ? (
                <BellOff className="w-4 h-4" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
            </div>
            <h3 id="notif-modal-title" className="text-base sm:text-lg font-black text-gray-900 tracking-tight truncate">
              Bildirişlər
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
            aria-label="Bağla"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {permission === 'default' && (
          <div className="p-5 space-y-4">
            <button
              type="button"
              onClick={() => {
                const nextEnabled = !prefs.enabled;
                onUpdatePrefs({ ...prefs, enabled: nextEnabled, newDiscounts: true });
                if (nextEnabled) {
                  resetNotificationPromptDismissal();
                  void handleEnableClick();
                }
              }}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-gray-200 hover:border-emerald-300 bg-white transition-colors cursor-pointer text-left"
            >
              <span className="text-sm font-extrabold text-gray-900">Bildirişləri aktiv et</span>
              <div
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.enabled ? 'bg-emerald-600' : 'bg-gray-300'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                    prefs.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </div>
            </button>

            {prefs.enabled ? (
              <>
                <div className="space-y-1.5">
                  <p className="text-base font-black text-gray-900 tracking-tight">
                    Endirimlərdən anında xəbərin olsun!
                  </p>
                  <p className="text-sm text-gray-600 font-medium leading-relaxed">
                    Yeni endirimlər və sabahkı məhsullar əlavə olunanda dərhal xəbərdar olmaq üçün bildirişlərə icazə ver.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleEnableClick}
                    disabled={isRequesting}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-sm transition-all cursor-pointer disabled:opacity-60"
                  >
                    <BellRing className="w-4 h-4" />
                    <span>{isRequesting ? 'Sorğu göndərilir...' : 'İcazə ver'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-2.5 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm transition-colors cursor-pointer"
                  >
                    Sonra
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-600 font-medium leading-relaxed">
                  Bildirişlər söndürülüb. İstədiyiniz vaxt buradan yenidən aktiv edə bilərsiniz.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  Bağla
                </button>
              </>
            )}
          </div>
        )}

        {isGranted && (
          <>
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0">
              {/* Master Toggle */}
              <button
                type="button"
                onClick={() => onUpdatePrefs({ ...prefs, enabled: !prefs.enabled, newDiscounts: true })}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-gray-200 hover:border-emerald-300 bg-white transition-colors cursor-pointer text-left"
              >
                <span className="text-sm font-extrabold text-gray-900">Bildirişləri aktiv et</span>
                <div
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    prefs.enabled ? 'bg-emerald-600' : 'bg-gray-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      prefs.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>

              {prefs.enabled && (
                <>
                  {/* Tomorrow products toggle */}
                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ ...prefs, favoriteAlerts: !prefs.favoriteAlerts })}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-gray-200 hover:border-emerald-300 bg-white transition-colors cursor-pointer text-left"
                  >
                    <span className="text-sm font-extrabold text-gray-900">Sabahkı məhsullar</span>
                    <div
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        prefs.favoriteAlerts ? 'bg-emerald-600' : 'bg-gray-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          prefs.favoriteAlerts ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </div>
                  </button>

                  {/* Market Selection List */}
                  {markets.length > 0 && (
                    <div className="pt-1 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Store className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="text-sm font-extrabold text-gray-900 truncate">
                            Marketlər
                          </span>
                          {isSyncedWithNearby && (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
                              Ən yaxın
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleSelectAllToggle}
                          className="text-xs font-bold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
                        >
                          {isAllMarketsSelected ? 'Hamısını ləğv et' : 'Hamısını seç'}
                        </button>
                      </div>

                      <div className="space-y-2 max-h-[300px] sm:max-h-[340px] overflow-y-auto pr-1">
                        {markets.map((market) => {
                          const checked = isMarketSelectedForNotifications(market.id, prefs);
                          return (
                            <button
                              key={market.id}
                              type="button"
                              onClick={() => handleToggleMarket(market.id)}
                              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors cursor-pointer active:scale-[0.99] ${
                                checked
                                  ? 'bg-emerald-50/70 border-emerald-400 text-gray-900 shadow-2xs'
                                  : 'bg-white hover:bg-gray-50 border-gray-200/90 text-gray-600'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-white border border-gray-100 shadow-2xs flex items-center justify-center overflow-hidden shrink-0">
                                  {market.logoUrl ? (
                                    <img
                                      src={market.logoUrl}
                                      alt=""
                                      className="w-full h-full object-contain p-1"
                                    />
                                  ) : (
                                    <span className="text-emerald-700 font-black text-sm">
                                      {market.name.slice(0, 1).toUpperCase()}
                                    </span>
                                  )}
                                </div>
                                <span className="text-sm sm:text-base font-extrabold truncate">
                                  {market.name}
                                </span>
                              </div>
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                                  checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white border-gray-300 text-transparent'
                                }`}
                              >
                                <Check className="w-4 h-4 stroke-[3]" />
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {selectedMarketCount === 0 && (
                        <p className="text-xs font-bold text-amber-700 px-0.5">
                          Heç bir market seçilməyib.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-4 sm:px-5 py-3 bg-white border-t border-gray-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-sm font-extrabold shadow-xs transition-all cursor-pointer"
              >
                Hazırdır
              </button>
            </div>
          </>
        )}

        {isDenied && (
          <div className="p-5 space-y-3">
            <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 text-xs sm:text-[13px] text-amber-900 space-y-2 leading-relaxed">
              <p className="font-bold">Bildiriş icazəsi brauzer tərəfindən bloklanıb.</p>
              <p>
                Ünvan sətrindəki <strong>kilid / ayarlar</strong> ikonuna toxunub{' '}
                <strong>Bildirişlər → İcazə ver</strong> seçin.
              </p>
              {inEmbeddedFrame && (
                <p className="flex items-start gap-1.5 pt-1 text-amber-800 font-medium">
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>Yeni tabda açdıqda bildiriş sorğusu normal çıxır.</span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm transition-colors cursor-pointer"
            >
              Bağla
            </button>
          </div>
        )}

        {isUnsupported && (
          <div className="p-5 space-y-3">
            <p className="text-sm text-gray-600 leading-relaxed">
              Bu brauzerdə bildirişlər dəstəklənmir.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm transition-colors cursor-pointer"
            >
              Bağla
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default NotificationPermissionModal;
