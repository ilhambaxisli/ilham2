import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Check, ExternalLink, Heart, Send, Sparkles, X } from 'lucide-react';
import {
  NotificationPermissionStatus,
  NotificationPreferences,
  isEmbeddedPreviewFrame,
} from '../utils/notifications';

interface NotificationPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  permission: NotificationPermissionStatus;
  prefs: NotificationPreferences;
  isWebPushActive?: boolean;
  onRequestPermission: () => Promise<NotificationPermissionStatus>;
  onUpdatePrefs: (next: NotificationPreferences) => void;
  onSendTestNotification: () => Promise<boolean>;
}

const NotificationPermissionModal: React.FC<NotificationPermissionModalProps> = ({
  isOpen,
  onClose,
  permission,
  prefs,
  isWebPushActive = false,
  onRequestPermission,
  onUpdatePrefs,
  onSendTestNotification,
}) => {
  const [isRequesting, setIsRequesting] = useState(false);
  const [testFeedback, setTestFeedback] = useState<'idle' | 'sent' | 'failed'>('idle');
  const inEmbeddedFrame = isEmbeddedPreviewFrame();

  useEffect(() => {
    if (!isOpen) {
      setTestFeedback('idle');
      return;
    }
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

  const handleTestClick = async () => {
    setTestFeedback('idle');
    const ok = await onSendTestNotification();
    setTestFeedback(ok ? 'sent' : 'failed');
    window.setTimeout(() => setTestFeedback('idle'), 3200);
  };

  const isGranted = permission === 'granted';
  const isDenied = permission === 'denied';
  const isUnsupported = permission === 'unsupported';

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-[fadeIn_0.16s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-modal-title"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/80 to-white">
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

        <div className="p-5 space-y-4">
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
                  <span>Seçilmiş məhsullar və sabah başlayan kampaniyalar barədə bildiriş əldə edin.</span>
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
              )}

              <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleTestClick}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Test bildirişi göndər</span>
                </button>
                <div className="text-right">
                  {testFeedback === 'sent' ? (
                    <span className="text-xs font-bold text-emerald-700">Göndərildi</span>
                  ) : testFeedback === 'failed' ? (
                    <span className="text-xs font-bold text-amber-700">Sistem bildirişi açılmadı</span>
                  ) : prefs.enabled && isWebPushActive ? (
                    <span className="text-[11px] font-bold text-emerald-700">
                      Arxa plan Push aktivdir
                    </span>
                  ) : null}
                </div>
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
