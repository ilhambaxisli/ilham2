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
    <header className="bg-white border-b border-gray-100">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-2.5 sm:py-3">
          
          {/* Logo Section */}
          <div 
            onClick={onLogoClick}
            className="flex items-center gap-2 text-green-600 cursor-pointer hover:opacity-80 transition-opacity select-none"
          >
            <ShoppingCart className="h-7 w-7 sm:h-8 sm:w-8" />
            <span className="font-bold text-lg sm:text-xl tracking-tight text-gray-900">
              endirim<span className="text-green-600">.net</span>
            </span>
          </div>
          
          {/* Right Actions: Install App + Notification Bell + Gift / Game Button */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {isAdmin && (
              <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded border border-red-100">
                Admin Rejimi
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

