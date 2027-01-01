import React from 'react';
import { Bell, BellOff, BellRing, Download, Gift, ShoppingCart } from 'lucide-react';
import { NotificationPermissionStatus } from '../utils/notifications';

interface HeaderProps {
  onGameClick?: () => void;
  onNotificationClick?: () => void;
  notificationStatus?: NotificationPermissionStatus;
  notificationsEnabled?: boolean;
  showInstallButton?: boolean;
  onInstallClick?: () => void;
  isAdmin?: boolean;
  onLogoClick: () => void;
}

const Header: React.FC<HeaderProps> = ({ 
  onGameClick, 
  onNotificationClick,
  notificationStatus = 'default',
  notificationsEnabled = true,
  showInstallButton = false,
  onInstallClick,
  isAdmin, 
  onLogoClick
}) => {
  const isNotifActive = notificationStatus === 'granted' && notificationsEnabled;
  const isNotifDenied = notificationStatus === 'denied';
  const isNotifDisabled = isNotifDenied || !notificationsEnabled;
  const showNotifDot = notificationStatus === 'default' && notificationsEnabled;

  return (
    <header
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      className="bg-white border-b border-gray-100"
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 pt-4 pb-2.5 sm:pt-5 sm:pb-3">
          
          {/* Logo Section */}
          <div 
            onClick={onLogoClick}
            className="flex items-center gap-2 sm:gap-2.5 min-w-0 text-green-600 cursor-pointer hover:opacity-80 transition-opacity select-none"
          >
            <span className="relative inline-flex items-center justify-center shrink-0">
              <ShoppingCart className="h-7 w-7 sm:h-8 sm:w-8 relative" />
              {/* Clean Santa hat mapped to ShoppingCart's exact 0..24 coordinate grid (basket rim: x=6..22, y=6) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute inset-0 h-7 w-7 sm:h-8 sm:w-8 overflow-visible z-10"
              >
                {/* Red hat covering the full width of the basket opening */}
                <path
                  d="M6.0 3.7 C6.2 -2.2 12.2 -4.8 17.5 -3.6 C21.6 -2.7 23.6 -0.6 24.4 2.0 L21.8 2.4 C21.9 2.9 22.0 3.3 22.0 3.7 Z"
                  fill="#dc2626"
                />
                {/* Straight white brim spanning the full basket opening (avoiding the left handle) */}
                <rect
                  x="5.2"
                  y="3.1"
                  width="17.6"
                  height="3.5"
                  rx="1.75"
                  fill="#ffffff"
                  stroke="#d1d5db"
                  strokeWidth="0.65"
                />
                {/* White pom-pom at the tip */}
                <circle
                  cx="24.4"
                  cy="2.4"
                  r="1.95"
                  fill="#ffffff"
                  stroke="#d1d5db"
                  strokeWidth="0.65"
                />
              </svg>
            </span>
            <span className="font-bold text-[17px] min-[380px]:text-lg sm:text-xl tracking-tight text-gray-900 truncate whitespace-nowrap">
              endirim<span className="text-green-600">.net</span>
            </span>
          </div>
          
          {/* Right Actions: Install App + Notification Bell + Gift / Game Button */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {isAdmin && (
              <span className="text-[11px] sm:text-xs font-bold text-red-600 bg-red-50 px-1.5 sm:px-2 py-1 rounded border border-red-100 whitespace-nowrap">
                <span className="hidden min-[400px]:inline">Admin Rejimi</span>
                <span className="min-[400px]:hidden">Admin</span>
              </span>
            )}
            {showInstallButton && onInstallClick && (
              <button
                type="button"
                onClick={onInstallClick}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 text-xs font-extrabold transition-all active:scale-95 cursor-pointer"
                title="Tətbiqi ana ekrana yüklə"
                aria-label="Tətbiqi yüklə"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className={isAdmin ? 'hidden sm:inline' : 'inline'}>Yüklə</span>
              </button>
            )}
            {onNotificationClick && notificationStatus !== 'unsupported' && (
              <button
                type="button"
                data-notif-bell="true"
                onClick={onNotificationClick}
                className={`relative p-1.5 sm:p-2 rounded-full border transition-all active:scale-95 cursor-pointer ${
                  isNotifActive
                    ? 'text-emerald-600 bg-emerald-50 hover:bg-emerald-100 border-emerald-200/90'
                    : isNotifDisabled
                      ? 'text-gray-400 bg-gray-50 hover:bg-gray-100 border-gray-200/80'
                      : 'text-gray-600 bg-gray-50 hover:bg-emerald-50 hover:text-emerald-700 border-gray-200/80'
                }`}
                title={
                  isNotifActive
                    ? 'Bildirişlər aktivdir'
                    : isNotifDenied
                      ? 'Bildiriş icazəsi bloklanıb'
                      : !notificationsEnabled
                        ? 'Bildirişlər söndürülüb'
                        : 'Endirim bildirişlərinə icazə ver'
                }
                aria-label="Bildiriş ayarları"
              >
                {isNotifActive ? (
                  <BellRing className="h-5 w-5" />
                ) : isNotifDisabled ? (
                  <BellOff className="h-5 w-5" />
                ) : (
                  <Bell className="h-5 w-5" />
                )}
                {showNotifDot && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                )}
              </button>
            )}
            <button 
              type="button"
              onClick={onGameClick}
              className="p-1.5 sm:p-2 rounded-full text-amber-600 bg-amber-50 hover:bg-amber-100 hover:text-amber-700 border border-amber-200/80 transition-all active:scale-95 cursor-pointer"
              title="Endirimli qiyməti tap"
              aria-label="Endirimli qiyməti tap"
            >
              <Gift className="h-5 w-5" />
            </button>
          </div>

        </div>
      </div>
    </header>
  );
};

export default Header;

