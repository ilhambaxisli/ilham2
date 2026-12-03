import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Check, ExternalLink, Heart, Moon, Sparkles, Store, X } from 'lucide-react';
import {
  NotificationPermissionStatus,
  NotificationPreferences,
  isEmbeddedPreviewFrame,
  isMarketSelectedForNotifications,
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
  isWebPushActive?: boolean;
  onRequestPermission: () => Promise<NotificationPermissionStatus>;
  onUpdatePrefs: (next: NotificationPreferences) => void;
}

const NotificationPermissionModal: React.FC<NotificationPermissionModalProps> = ({
  isOpen,
  onClose,
  permission,
  prefs,
  markets = [],
  isWebPushActive = false,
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
      selectedMarketIds: nextIds.length === markets.length && markets.length > 0 ? null : nextIds,
    });
  };

  const handleSelectAllToggle = () => {
    if (isAllMarketsSelected) {
      onUpdatePrefs({ ...prefs, selectedMarketIds: [] });
    } else {
      onUpdatePrefs({ ...prefs, selectedMarketIds: null });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-[fadeIn_0.16s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/80 to-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isGranted && prefs.enabled
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                  : isDenied
                    ? 'bg-amber-50 text-amber-600 border-amber-200'
                    : 'bg-emerald-50 text-emerald-600 border-emerald-200'
              }`}
            >
              {isGranted && prefs.enabled ? (
                <BellRing className="w-5 h-5" />
              ) : isDenied ? (
                <BellOff className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 id="notif-modal-title" className="text-base sm:text-lg font-black text-gray-900 tracking-tight truncate">
                Endirim Bildirişləri
              </h3>
              <p className="text-xs text-gray-500 font-medium">
                Yeni kataloqlar və fürsətlər haqqında xəbər alın
              </p>
            </div>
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

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Permission Status Banner */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50 border border-gray-200/80">
            <span className="text-xs font-bold text-gray-600">Brauzer icazəsi:</span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
                isGranted
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : isDenied
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : isUnsupported
                      ? 'bg-gray-100 text-gray-600 border-gray-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isGranted
                ? 'İcazə verilib'
                : isDenied
                  ? 'Bloklanıb'
                  : isUnsupported
                    ? 'Dəstəklənmir'
                    : 'Təsdiq gözləyir'}
            </span>
          </div>

          {permission === 'default' && (
            <div className="space-y-3.5">
              <div className="space-y-2 text-xs sm:text-[13px] text-gray-600 leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Marketlərə yeni endirim kataloqları əlavə olunanda dərhal xəbər alın.</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Heart className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Seçilmiş marketlər üzrə yenilikləri tək bir toplu bildirişdə əldə edin.</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleEnableClick}
                  disabled={isRequesting}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  <BellRing className="w-4 h-4" />
                  <span>{isRequesting ? 'Sorğu göndərilir...' : 'Bildirişlərə icazə ver'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm transition-colors cursor-pointer"
                >
                  Sonra
                </button>
              </div>
            </div>
          )}

          {isGranted && (
            <div className="space-y-3">
              {/* Master Switch */}
              <button
                type="button"
                onClick={() => onUpdatePrefs({ ...prefs, enabled: !prefs.enabled })}
                className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 hover:border-emerald-300 bg-white transition-colors cursor-pointer text-left"
              >
                <div>
                  <div className="text-sm font-extrabold text-gray-900">Bildirişləri aktiv saxla</div>
                  <div className="text-[11px] text-gray-500 font-medium">İstədiyiniz vaxt buradan dayandıra bilərsiniz</div>
                </div>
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
                <div className="space-y-3">
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ ...prefs, newDiscounts: !prefs.newDiscounts })}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 hover:bg-gray-100/80 border border-gray-200/70 transition-colors cursor-pointer text-left"
                    >
                      <span className="text-xs sm:text-[13px] font-bold text-gray-800">Yeni endirim kataloqları</span>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          prefs.newDiscounts
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-gray-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ ...prefs, favoriteAlerts: !prefs.favoriteAlerts })}
                      className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-gray-50 hover:bg-gray-100/80 border border-gray-200/70 transition-colors cursor-pointer text-left"
                    >
                      <span className="text-xs sm:text-[13px] font-bold text-gray-800">Sabahkı kampaniya və seçilənlər</span>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                          prefs.favoriteAlerts
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-gray-300 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    </button>
                  </div>

                  {/* Per-market selector */}
                  {markets.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-gray-50/90 border border-gray-200/80 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Store className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="text-xs font-extrabold text-gray-800 truncate">
                            Hansı marketlərdən bildiriş gəlsin?
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleSelectAllToggle}
                          className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
                        >
                          {isAllMarketsSelected ? 'Hamısını ləğv et' : 'Hamısını seç'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {markets.map((market) => {
                          const checked = isMarketSelectedForNotifications(market.id, prefs);
                          return (
                            <button
                              key={market.id}
                              type="button"
                              onClick={() => handleToggleMarket(market.id)}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                checked
                                  ? 'bg-white border-emerald-300 text-gray-900 shadow-2xs'
                                  : 'bg-gray-100/70 border-gray-200/70 text-gray-500 hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {market.logoUrl ? (
                                  <img
                                    src={market.logoUrl}
                                    alt=""
                                    className="w-4 h-4 rounded object-contain shrink-0 bg-white"
                                  />
                                ) : (
                                  <span className="w-4 h-4 rounded bg-emerald-100 text-emerald-700 text-[9px] font-black flex items-center justify-center shrink-0">
                                    {market.name.slice(0, 1).toUpperCase()}
                                  </span>
                                )}
                                <span className="text-xs font-bold truncate">{market.name}</span>
                              </div>
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white border-gray-300 text-transparent'
                                }`}
                              >
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {selectedMarketCount === 0 ? (
                        <p className="text-[11px] font-bold text-amber-700">
                          Heç bir market seçilməyib — bildiriş göndərilməyəcək.
                        </p>
                      ) : (
                        <p className="text-[11px] font-medium text-gray-500">
                          Seçilən marketlər üzrə yeniliklər ayrı-ayrı deyil, tək toplu bildirişdə göndərilir.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-1 flex items-center justify-between gap-2 flex-wrap text-[11px] font-semibold text-gray-500">
                <span className="inline-flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Gecə 22:00 – 10:00 arası bildiriş göndərilmir</span>
                </span>
                {prefs.enabled && isWebPushActive && (
                  <span className="font-bold text-emerald-700">
                    Arxa plan Push aktivdir
                  </span>
                )}
              </div>
            </div>
          )}

          {isDenied && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 text-xs sm:text-[13px] text-amber-900 space-y-2 leading-relaxed">
                <p className="font-bold">Bildiriş icazəsi brauzer tərəfindən bloklanıb.</p>
                <p>
                  Aktiv etmək üçün ünvan sətrindəki <strong>kilid / ayarlar</strong> ikonuna toxunub{' '}
                  <strong>Bildirişlər → İcazə ver</strong> seçin, sonra səhifəni yeniləyin.
                </p>
                {inEmbeddedFrame && (
                  <p className="flex items-start gap-1.5 pt-1 text-amber-800 font-medium">
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Önizləmə pəncərəsində brauzer icazəni məhdudlaşdıra bilər — birbaşa yeni tabda açdıqda bildiriş sorğusu normal çıxır.</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Başa düşdüm
              </button>
            </div>
          )}

          {isUnsupported && (
            <div className="space-y-3">
              <p className="text-xs sm:text-[13px] text-gray-600 leading-relaxed">
                Hazırkı brauzer və ya görünüş rejimi Web bildirişlərini dəstəkləmir. Chrome və ya Android/Desktop əsas brauzerində açaraq istifadə edə bilərsiniz.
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
    </div>
  );
};

export default NotificationPermissionModal;
