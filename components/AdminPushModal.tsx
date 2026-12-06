import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, ChevronDown, ChevronUp, Eye, EyeOff, KeyRound, Loader2, Moon, Send, Sparkles, Store, X, AlertCircle } from 'lucide-react';
import { sendBroadcastPush, SendBroadcastPushResult } from '../services/supabase';
import { formatCombinedMarketSummary, getAzerbaijanTimeInfo } from '../utils/notifications';

interface MarketLinkOption {
  id: string;
  name: string;
  path: string;
}

interface AdminPushModalProps {
  isOpen: boolean;
  onClose: () => void;
  marketOptions: MarketLinkOption[];
  isCloudConnected: boolean;
}

const SECRET_STORAGE_KEY = 'endirim_push_admin_secret_v1';

const QUICK_TEMPLATES = [
  {
    label: 'Yeni kataloq',
    title: 'endirim.net – Yeni Kataloqlar!',
    body: 'Marketlərə yeni endirimli məhsullar əlavə olundu. Ən sərfəli qiymətləri indi yoxlayın!',
  },
  {
    label: 'Sabahkı fürsət',
    title: 'Sabahkı Endirimlər Hazırdır!',
    body: 'Sabah başlayacaq yeni endirim kampaniyalarını indidən nəzərdən keçirin.',
  },
  {
    label: 'Şok qiymət',
    title: 'Həftənin Ən Ucuz Qiymətləri!',
    body: 'Seçilmiş məhsullarda böyük endirimlər başladı. Fürsəti qaçırmayın!',
  },
  {
    label: 'Sınaq (Yeni endirimlər)',
    title: 'endirim.net',
    body: 'Yeni endirimlər gəldi!',
  },
];

const AdminPushModal: React.FC<AdminPushModalProps> = ({
  isOpen,
  onClose,
  marketOptions,
  isCloudConnected,
}) => {
  const [title, setTitle] = useState('endirim.net – Yeni Endirimlər!');
  const [body, setBody] = useState('');
  const [targetUrl, setTargetUrl] = useState('/');
  const [targetMarketIds, setTargetMarketIds] = useState<string[] | null>(null);
  const [isTomorrowAlert, setIsTomorrowAlert] = useState(false);
  const [onlyStandalone, setOnlyStandalone] = useState(true);
  const [showBatchBuilder, setShowBatchBuilder] = useState(false);
  const [marketCounts, setMarketCounts] = useState<Record<string, string>>({});
  const [adminSecret, setAdminSecret] = useState(() => {
    try {
      return localStorage.getItem(SECRET_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberSecret, setRememberSecret] = useState(() => {
    try {
      return Boolean(localStorage.getItem(SECRET_STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const [showSecret, setShowSecret] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<SendBroadcastPushResult | null>(null);
  const [validationError, setValidationError] = useState('');
  const [bakuTime, setBakuTime] = useState(() => getAzerbaijanTimeInfo());

  useEffect(() => {
    if (!isOpen) {
      setResult(null);
      setValidationError('');
      return;
    }
    setBakuTime(getAzerbaijanTimeInfo());
    const intervalId = window.setInterval(() => {
      setBakuTime(getAzerbaijanTimeInfo());
    }, 15000);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isSending, onClose]);

  if (!isOpen) return null;

  const batchEntries = marketOptions
    .map((m) => ({
      market: m,
      count: Math.max(0, Number.parseInt(marketCounts[m.id] || '0', 10) || 0),
    }))
    .filter((entry) => entry.count > 0);
  const batchTotalCount = batchEntries.reduce((sum, entry) => sum + entry.count, 0);

  const handleApplyBatchSummary = () => {
    if (batchEntries.length === 0 || batchTotalCount <= 0) return;
    const summaryText = formatCombinedMarketSummary(
      batchEntries.map((entry) => ({ name: entry.market.name, count: entry.count })),
      5
    );
    setTargetMarketIds(batchEntries.map((entry) => entry.market.id));
    if (batchEntries.length === 1) {
      const only = batchEntries[0];
      setTitle(`${only.market.name} – ${only.count} yeni endirim!`);
      setBody(`${only.market.name}: ${only.count} yeni endirimli məhsul əlavə edildi.`);
      setTargetUrl(isTomorrowAlert ? `${only.market.path}?bolme=sabah` : only.market.path);
    } else {
      setTitle(`endirim.net – ${batchTotalCount} yeni endirim!`);
      setBody(`${summaryText} yeni endirimli məhsul əlavə edildi.`);
      setTargetUrl('/');
    }
    setResult(null);
    setValidationError('');
    setShowBatchBuilder(false);
  };

  const handleToggleTargetMarket = (marketId: string) => {
    const allIds = marketOptions.map((m) => m.id);
    const currentSet = new Set(targetMarketIds === null ? allIds : targetMarketIds);
    if (currentSet.has(marketId)) {
      currentSet.delete(marketId);
    } else {
      currentSet.add(marketId);
    }
    const nextIds = allIds.filter((id) => currentSet.has(id));
    setTargetMarketIds(nextIds.length === allIds.length ? null : nextIds);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');
    setResult(null);

    const currentBaku = getAzerbaijanTimeInfo();
    setBakuTime(currentBaku);
    if (currentBaku.isQuietHours) {
      setValidationError(`Azərbaycan saatı ilə (${currentBaku.timeString}) 22:00 – 10:00 arası sakit saatlardır. Bu saatlarda bildiriş göndərilə bilməz.`);
      return;
    }

    if (!isCloudConnected) {
      setValidationError('Əvvəlcə Supabase bağlantısını aktiv edin.');
      return;
    }
    if (!title.trim()) {
      setValidationError('Bildiriş başlığını daxil edin.');
      return;
    }
    if (!body.trim()) {
      setValidationError('Bildiriş mətnini daxil edin.');
      return;
    }
    if (Array.isArray(targetMarketIds) && targetMarketIds.length === 0) {
      setValidationError('Ən azı 1 hədəf market seçin və ya "Hamısı" seçimini aktiv edin.');
      return;
    }
    if (!adminSecret.trim()) {
      setValidationError('Supabase-də təyin etdiyiniz PUSH_ADMIN_SECRET şifrəsini daxil edin.');
      return;
    }

    try {
      if (rememberSecret) {
        localStorage.setItem(SECRET_STORAGE_KEY, adminSecret.trim());
      } else {
        localStorage.removeItem(SECRET_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }

    setIsSending(true);
    try {
      const marketBreakdown =
        batchEntries.length > 0
          ? batchEntries.map((entry) => ({
              id: entry.market.id,
              name: entry.market.name,
              path: entry.market.path,
              count: entry.count,
            }))
          : undefined;

      const res = await sendBroadcastPush({
        title: title.trim(),
        body: body.trim(),
        url: targetUrl.trim() || '/',
        adminSecret: adminSecret.trim(),
        marketIds: targetMarketIds,
        marketBreakdown,
        isTomorrowAlert,
        onlyStandalone,
      });
      setResult(res);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-[fadeIn_0.16s_ease-out]"
      onClick={() => !isSending && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-push-modal-title"
    >
      <div
        className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-gray-100 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/90 to-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="admin-push-modal-title" className="text-base sm:text-lg font-black text-gray-900 tracking-tight truncate">
                Bütün Cihazlara Bildiriş Göndər
              </h3>
              <p className="text-xs text-gray-500 font-medium">
                Tətbiqi bağlı olan telefon və kompüterlərə Web Push göndərir
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !isSending && onClose()}
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
            aria-label="Bağla"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Quick Templates */}
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Hazır Şablonlar</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setTitle(tpl.title);
                    setBody(tpl.body);
                    setIsTomorrowAlert(tpl.label === 'Sabahkı fürsət');
                    setResult(null);
                    setValidationError('');
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowBatchBuilder((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-200 transition-colors cursor-pointer"
              >
                <Store className="w-3.5 h-3.5 text-emerald-600" />
                <span>Market toplu xülasəsi</span>
                {showBatchBuilder ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {showBatchBuilder && marketOptions.length > 0 && (
              <div className="mt-2.5 p-3 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-gray-700">
                    Əlavə olunan məhsul sayını daxil edin (tək bildirişə birləşdiriləcək):
                  </span>
                  {batchTotalCount > 0 && (
                    <span className="text-[11px] font-extrabold text-emerald-700 shrink-0">
                      Cəmi: {batchTotalCount}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto pr-0.5">
                  {marketOptions.map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-xs"
                    >
                      <span className="font-bold text-gray-800 truncate">{m.name}</span>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        value={marketCounts[m.id] || ''}
                        onChange={(e) =>
                          setMarketCounts((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        placeholder="0"
                        className="w-14 text-right px-1.5 py-0.5 rounded border border-gray-200 focus:border-emerald-500 outline-none text-xs font-bold text-gray-900"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMarketCounts({})}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-200 transition-colors cursor-pointer"
                  >
                    Təmizlə
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyBatchSummary}
                    disabled={batchTotalCount <= 0}
                    className="px-3 py-1.5 rounded-lg text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Tək bildirişə yığ
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-extrabold text-gray-700 mb-1">
              Bildiriş Başlığı
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              placeholder="Məs: Bravo – Yeni endirim kataloqu!"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none text-sm font-semibold text-gray-900 transition-all"
            />
          </div>

          {/* Body */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-extrabold text-gray-700">
                Bildiriş Mətni
              </label>
              <span className="text-[11px] font-medium text-gray-400">{body.length}/200</span>
            </div>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="İstifadəçilərin ekranında görünəcək mesajı yazın..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none text-sm text-gray-800 resize-none transition-all"
            />
          </div>

          {/* Target Route */}
          {(() => {
            const staticUrls = ['/', '/?bolme=fursetler', '/secilenler'];
            const allMarketUrls = marketOptions.flatMap((m) => [m.path, `${m.path}?bolme=sabah`]);
            const isKnownOption = staticUrls.includes(targetUrl) || allMarketUrls.includes(targetUrl);
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    Açılacaq Bölmə
                  </label>
                  <select
                    value={isKnownOption ? targetUrl : '__custom__'}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      if (nextUrl !== '__custom__') {
                        setTargetUrl(nextUrl);
                        setIsTomorrowAlert(nextUrl.includes('bolme=sabah'));
                        const matchedMarket = marketOptions.find(
                          (m) => nextUrl === m.path || nextUrl === `${m.path}?bolme=sabah`
                        );
                        if (matchedMarket) {
                          setTargetMarketIds([matchedMarket.id]);
                        }
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none text-sm font-medium text-gray-800 bg-white"
                  >
                    <optgroup label="Ümumi Bölmələr">
                      <option value="/">Ana səhifə (/)</option>
                      <option value="/?bolme=fursetler">Günün Fürsətləri – Ucuzun da ucuzu</option>
                      <option value="/secilenler">Seçilənlər (/secilenler)</option>
                    </optgroup>
                    <optgroup label="Marketlər (Kataloq)">
                      {marketOptions.map((m) => (
                        <option key={m.id} value={m.path}>
                          {m.name} ({m.path})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Sabahkı Endirimlər (Market daxili)">
                      {marketOptions.map((m) => (
                        <option key={`${m.id}-sabah`} value={`${m.path}?bolme=sabah`}>
                          {m.name} – Sabahkı endirimlər
                        </option>
                      ))}
                    </optgroup>
                    <option value="__custom__">Xüsusi link...</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    Yönləndirmə Yolu (URL)
                  </label>
                  <input
                    type="text"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="/"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none text-sm font-mono text-gray-700"
                  />
                </div>
              </div>
            );
          })()}

          {/* Delivery Targeting (Only Standalone + Selected Markets + Tomorrow flag) */}
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-gray-800">Hədəf auditoriya</span>
              {marketOptions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTargetMarketIds(targetMarketIds === null ? [] : null)}
                  className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  {targetMarketIds === null ? 'Hamısı seçilidir' : 'Hamısını seç'}
                </button>
              )}
            </div>

            {marketOptions.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {marketOptions.map((m) => {
                  const active = targetMarketIds === null || targetMarketIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleTargetMarket(m.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyStandalone}
                  onChange={(e) => setOnlyStandalone(e.target.checked)}
                  className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Yalnız tətbiqi yükləyənlərə (Kısayol)</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isTomorrowAlert}
                  onChange={(e) => setIsTomorrowAlert(e.target.checked)}
                  className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Sabahkı məhsullar bildirişi</span>
              </label>
            </div>
          </div>

          {/* Push Admin Secret */}
          <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80 space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-gray-800">
              <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
              <span>Push Admin Şifrəsi (PUSH_ADMIN_SECRET)</span>
            </label>
            <div className="relative">
              <input
                type={showSecret ? 'text' : 'password'}
                value={adminSecret}
                onChange={(e) => setAdminSecret(e.target.value)}
                placeholder="Supabase Secrets-də yazdığınız şifrə"
                className="w-full pl-3.5 pr-10 py-2 rounded-lg border border-gray-200 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 outline-none text-sm text-gray-900"
              />
              <button
                type="button"
                onClick={() => setShowSecret((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                aria-label={showSecret ? 'Şifrəni gizlət' : 'Şifrəni göstər'}
              >
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-gray-600 font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberSecret}
                onChange={(e) => setRememberSecret(e.target.checked)}
                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Bu brauzerdə yadda saxla</span>
            </label>
          </div>

          {/* Phone Preview */}
          {(title.trim() || body.trim()) && (
            <div className="p-3 rounded-xl bg-gray-900 text-white shadow-inner space-y-1">
              <div className="flex items-center justify-between text-[10px] text-gray-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  endirim.net • Önizləmə
                </span>
                <span>indi</span>
              </div>
              <div className="text-xs font-extrabold text-white truncate">
                {title.trim() || 'endirim.net'}
              </div>
              <div className="text-xs text-gray-300 line-clamp-2">
                {body.trim() || 'Bildiriş mətni burada görünəcək...'}
              </div>
            </div>
          )}

          {bakuTime.isQuietHours && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
              <Moon className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Azərbaycan saatı ilə hazırda <strong>{bakuTime.timeString}</strong>. Gecə 22:00 – səhər 10:00 arası istifadəçiləri narahat etməmək üçün bildiriş göndərilməsi dayandırılıb.
              </span>
            </div>
          )}

          {validationError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          {result && (
            <div
              className={`flex items-start gap-2 p-3 rounded-xl border text-xs font-bold ${
                result.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <div>
                {result.ok ? (
                  <span>
                    Göndərildi: <strong>{result.sent ?? 0}</strong> / {result.total ?? 0} cihaz
                    {(result.failed ?? 0) > 0 ? ` • ${result.failed} cihazda uğursuz` : ''}
                    {(result.removed ?? 0) > 0 ? ` (${result.removed} köhnə qeyd təmizləndi)` : ''}
                    {(result.total ?? 0) === 0 ? ' — Hələ qeydiyyatlı cihaz yoxdur. Əvvəlcə saytda bildirişə icazə verin.' : ''}
                  </span>
                ) : (
                  <span>{result.error || 'Göndərmə uğursuz oldu.'}</span>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => !isSending && onClose()}
              disabled={isSending}
              className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              Bağla
            </button>
            <button
              type="submit"
              disabled={isSending || bakuTime.isQuietHours}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-extrabold text-sm shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Göndərilir...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Bildirişi Göndər</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AdminPushModal;
