import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, MoreVertical, Share, Smartphone, Sparkles, X } from 'lucide-react';
import { isEmbeddedPreviewFrame } from '../utils/notifications';

interface PwaInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isIOS: boolean;
  onInstallClick: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

const PwaInstallModal: React.FC<PwaInstallModalProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isIOS,
  onInstallClick,
}) => {
  const [isPrompting, setIsPrompting] = useState(false);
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

  const handleNativeInstall = async () => {
    if (isPrompting) return;
    setIsPrompting(true);
    try {
      const outcome = await onInstallClick();
      if (outcome === 'accepted') {
        onClose();
      }
    } finally {
      setIsPrompting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-[fadeIn_0.16s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-modal-title"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-gray-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/90 to-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="pwa-install-modal-title" className="text-base sm:text-lg font-black text-gray-900 tracking-tight truncate">
                endirim.net Tətbiqini Yüklə
              </h3>
              <p className="text-xs text-gray-500 font-medium">
                Ana ekrana əlavə edib tətbiq kimi açın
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
          <div className="space-y-2 text-xs sm:text-[13px] text-gray-600 leading-relaxed">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Brauzer paneli olmadan tam ekran və sürətli açılır, telefonun ana ekranında ikonu olur.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Yeni endirim kataloqları əlavə olunduqda bildirişlərdən dərhal xəbər ala bilərsiniz.</span>
            </div>
          </div>

          {isInstallable ? (
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleNativeInstall}
                disabled={isPrompting}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{isPrompting ? 'Açılır...' : 'İndi Yüklə'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm transition-colors cursor-pointer"
              >
                Sonra
              </button>
            </div>
          ) : isIOS ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 text-xs sm:text-[13px] text-gray-700 space-y-2 leading-relaxed">
                <p className="font-extrabold text-gray-900">iPhone / iPad (Safari) üçün quraşdırma:</p>
                <p className="flex items-center gap-1.5">
                  <span className="font-bold text-emerald-700">1.</span>
                  <span>Safari-nin aşağı panelində</span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-gray-200 font-bold text-gray-800">
                    <Share className="w-3.5 h-3.5 text-sky-600" /> Paylaş
                  </span>
                  <span>düyməsinə toxunun.</span>
                </p>
                <p>
                  <span className="font-bold text-emerald-700">2.</span> Aşağı sürüşdürüb{' '}
                  <strong>“Ana Ekrana Əlavə Et”</strong> (Add to Home Screen) seçin və{' '}
                  <strong>Əlavə Et</strong> deyin.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-xl bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                Başa düşdüm
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 text-xs sm:text-[13px] text-gray-700 space-y-2 leading-relaxed">
                <p className="font-extrabold text-gray-900">Brauzer menyusundan quraşdırın:</p>
                <p className="flex items-center gap-1 flex-wrap">
                  <span className="font-bold text-emerald-700">1.</span>
                  <span>Chrome-da sağ yuxarıdakı</span>
                  <span className="inline-flex items-center px-1 py-0.5 rounded bg-white border border-gray-200 font-bold text-gray-800">
                    <MoreVertical className="w-3.5 h-3.5" />
                  </span>
                  <span>menyuya (və ya adres sətrindəki yüklə ikonuna) toxunun.</span>
                </p>
                <p>
                  <span className="font-bold text-emerald-700">2.</span>{' '}
                  <strong>“Tətbiqi quraşdır”</strong> (Install app) və ya{' '}
                  <strong>“Ana ekrana əlavə et”</strong> seçin.
                </p>
                {inEmbeddedFrame && (
                  <p className="flex items-start gap-1.5 pt-1 text-amber-800 font-medium">
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Önizləmə pəncərəsində birbaşa quraşdırma menyusu çıxmır — saytı yeni tabda açdıqda quraşdırma düyməsi aktiv olur.</span>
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
        </div>
      </div>
    </div>
  );
};

export default PwaInstallModal;
