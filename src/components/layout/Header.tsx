import React, { useState, useEffect } from 'react';
import {
  Search,
  Bell,
  Moon,
  Sun,
  Shield,
  LogOut,
  Menu,
  UserCheck,
  LogIn,
  Database,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { NotificationDropdown } from '../common/NotificationDropdown';
import { GlobalSearchModal } from '../common/GlobalSearchModal';
import { FirebaseSetupGuide } from '../common/FirebaseSetupGuide';
import { isSafeImageSrc } from '../../utils/imageCompression';
import { canRoleAccessPath } from '../../utils/rolePermissions';
import { InstallPwaPrompt } from '../InstallPwaPrompt';
import { useRealtimeClock } from '../../utils/realtimeDate';

const logoImg = '/badan-gizi-nasional-seeklogo.png';

interface HeaderProps {
  currentPath?: string;
  onToggleSidebar?: () => void;
  onNavigate?: (path: string) => void;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onOpenSearch?: () => void;
  checkAccess?: (path: string) => boolean;
}

interface TopPillItem {
  id: string;
  label: string;
  path: string;
  isActive: (p: string) => boolean;
}

const TOP_PILL_ITEMS: TopPillItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    isActive: (p) => p === '/' || p === '/dashboard',
  },
  {
    id: 'gizi',
    label: 'Ahli Gizi',
    path: '/gizi',
    isActive: (p) =>
      p === '/gizi' ||
      p.startsWith('/gizi/food-cost') ||
      p.startsWith('/food-cost') ||
      p.startsWith('/gizi/organoleptik') ||
      p.startsWith('/organoleptik') ||
      p.startsWith('/gizi/kebersihan-dapur'),
  },
  {
    id: 'master-menu',
    label: 'Master Menu',
    path: '/master-menu',
    isActive: (p) => p.startsWith('/master-menu') || p.startsWith('/gizi/master-menu'),
  },
  {
    id: 'siklus-menu',
    label: 'Siklus Menu',
    path: '/siklus-menu',
    isActive: (p) => p.startsWith('/siklus-menu') || p.startsWith('/gizi/siklus-menu'),
  },
  {
    id: 'laporan-distribusi',
    label: 'Laporan Distribusi',
    path: '/laporan-distribusi',
    isActive: (p) => p.startsWith('/laporan-distribusi'),
  },
  {
    id: 'monitoring-suhu',
    label: 'Monitoring Suhu',
    path: '/monitoring-suhu',
    isActive: (p) => p.startsWith('/monitoring-suhu') || p.startsWith('/gizi/suhu'),
  },
  {
    id: 'akuntan',
    label: 'Akuntan',
    path: '/akuntan',
    isActive: (p) => p.startsWith('/akuntan'),
  },
  {
    id: 'e-surat',
    label: 'e-Surat',
    path: '/e-surat/masuk',
    isActive: (p) => p.startsWith('/e-surat') || p.startsWith('/esurat'),
  },
];

const ADMIN_PENUH_TOP_ITEMS: TopPillItem[] = [
  {
    id: 'stock-opname',
    label: 'Stock Opname',
    path: '/stock-opname/barang',
    isActive: (p) => p.startsWith('/stock'),
  },
  {
    id: 'penerima-manfaat',
    label: 'Penerima Manfaat',
    path: '/penerima-manfaat',
    isActive: (p) => p.startsWith('/penerima-manfaat'),
  },
  {
    id: 'barang-datang',
    label: 'Input Kedatangan Barang',
    path: '/barang-datang/form',
    isActive: (p) => p.startsWith('/barang-datang'),
  },
  {
    id: 'gizi',
    label: 'Gizi',
    path: '/gizi',
    isActive: (p) =>
      p.startsWith('/gizi') ||
      p.startsWith('/master-menu') ||
      p.startsWith('/siklus-menu') ||
      p.startsWith('/monitoring-suhu') ||
      p.startsWith('/food-cost') ||
      p.startsWith('/organoleptik'),
  },
  {
    id: 'akuntan',
    label: 'Akuntan',
    path: '/akuntan',
    isActive: (p) => p.startsWith('/akuntan'),
  },
  {
    id: 'purchase-order',
    label: 'Purchase Order',
    path: '/purchase-order',
    isActive: (p) => p.startsWith('/purchase-order') || p === '/po',
  },
  {
    id: 'portal-supplier',
    label: 'Portal Supplier',
    path: '/portal-supplier',
    isActive: (p) => p.startsWith('/portal-supplier'),
  },
];

function getInitials(name?: string): string {
  const clean = (name || 'U').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export const Header: React.FC<HeaderProps> = ({
  currentPath = '/',
  onToggleSidebar = () => {},
  onNavigate = (_path: string) => {},
  darkMode = false,
  onToggleDarkMode = () => {},
  onOpenSearch,
  checkAccess,
}) => {
  const { user, notifications, logout, settings, currentRolePermission } = useAuth();
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showFirebaseGuide, setShowFirebaseGuide] = useState(false);
  const [mysqlStatus, setMysqlStatus] = useState<'connected' | 'offline' | 'checking'>('checking');
  const { shortDateId, timeWib, timestampWib } = useRealtimeClock(currentPath, 30000);

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const visibleTopItems = React.useMemo(() => {
    const baseItems = user?.role === 'Admin Penuh' ? ADMIN_PENUH_TOP_ITEMS : TOP_PILL_ITEMS;
    if (!user) return baseItems;
    return baseItems.filter((item) =>
      checkAccess
        ? checkAccess(item.path)
        : canRoleAccessPath(currentRolePermission, user.role, item.path)
    );
  }, [user, checkAccess, currentRolePermission]);

  useEffect(() => {
    let active = true;
    const probeHealth = async () => {
      try {
        const res = await fetch('/api/health');
        if (!res.ok) {
          if (active) setMysqlStatus('offline');
          return;
        }
        const json = await res.json();
        if (active) {
          setMysqlStatus(json?.connected ? 'connected' : 'offline');
        }
      } catch {
        if (active) setMysqlStatus('offline');
      }
    };
    probeHealth();
    const timer = setInterval(probeHealth, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const triggerSearch = () => {
    if (onOpenSearch) {
      onOpenSearch();
    } else {
      setIsSearchOpen(true);
    }
  };

  return (
    <>
      <header className="h-14 shrink-0 sticky top-0 z-40 w-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800/80 transition-colors print:hidden">
        <div className="h-full w-full px-3 sm:px-4 flex items-center justify-between gap-2.5">
          {/* Left: Sidebar Drawer Toggle + Brand Logo & Portal Name */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 md:w-9 md:h-9 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800 rounded-xl transition-colors flex items-center justify-center border border-slate-200/80 dark:border-slate-700/80 cursor-pointer shrink-0"
              title="Buka Semua Menu Portal"
              aria-label="Buka Menu Navigasi Lengkap"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2 cursor-pointer group text-left min-w-0"
            >
              <img
                src={logoImg}
                alt="SPPG Hafshawaty Logo"
                className="w-8 h-8 object-contain shrink-0 group-hover:scale-105 transition-transform"
                referrerPolicy="no-referrer"
              />
              <div className="min-w-0 max-w-[155px] 2xl:max-w-none">
                <div className="text-xs sm:text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate whitespace-nowrap">
                  {settings.namaPortal || 'SPPG Hafshawaty'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium leading-none truncate hidden sm:block whitespace-nowrap">
                  Layanan Terpadu SPPG
                </div>
              </div>
            </button>
          </div>

          {/* Center: Floating Glassmorphic Navigation Pill (Desktop) */}
          <nav
            aria-label="Navigasi Modul Utama"
            className="hidden md:flex items-center min-w-0 flex-1 justify-center px-1"
          >
            <div className="flex items-center gap-0.5 bg-slate-100/85 dark:bg-slate-800/80 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 rounded-full p-1 shadow-2xs overflow-x-auto no-scrollbar max-w-full">
              {visibleTopItems.map((item) => {
                const active = item.isActive(currentPath);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    aria-current={active ? 'page' : undefined}
                    className={`px-2.5 xl:px-3 py-1.5 rounded-full text-[11.5px] xl:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right: Quick Search (Ctrl+K), MySQL Connected Status, Theme, Notif, Profile */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Quick Search Button */}
            <button
              type="button"
              onClick={triggerSearch}
              className="min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-9 px-2.5 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 border border-slate-200/70 dark:border-slate-700/70 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              title="Pencarian Cepat (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
              <span className="hidden 2xl:inline text-slate-500 dark:text-slate-400">Cari...</span>
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 rounded text-[10px] font-mono border border-slate-200/80 dark:border-slate-700">
                Ctrl+K
              </kbd>
            </button>

            {/* Live Real-Time WIB Date & Time Indicator */}
            <div
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80 whitespace-nowrap shrink-0 tabular-nums"
              title={`Waktu Real-Time Server Lokal: ${timestampWib}`}
            >
              <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="hidden 2xl:inline text-slate-600 dark:text-slate-300">
                {shortDateId} •
              </span>
              <span>{timeWib}</span>
            </div>

            {/* Live Database Connection Status (MySQL Hostinger) */}
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${
                mysqlStatus === 'connected'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70'
                  : mysqlStatus === 'offline'
                  ? 'bg-amber-50/90 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
              title="Status koneksi database MySQL Server"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  mysqlStatus === 'connected'
                    ? 'bg-emerald-500'
                    : mysqlStatus === 'offline'
                    ? 'bg-amber-500'
                    : 'bg-slate-400 animate-pulse'
                }`}
              />
              <Database className="w-3 h-3 shrink-0 hidden 2xl:inline" />
              <span className="hidden xl:inline">
                {mysqlStatus === 'connected'
                  ? 'MySQL Connected'
                  : mysqlStatus === 'offline'
                  ? 'MySQL Standby'
                  : 'MySQL...'}
              </span>
            </div>

            {/* Install App PWA Button */}
            <InstallPwaPrompt variant="header-button" />

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 md:w-9 md:h-9 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              aria-label="Ubah tema tampilan"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                id="notification-bell-btn"
                onClick={() => setIsNotifOpen(!isNotifOpen)}
                aria-label="Pusat Notifikasi"
                className={`min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 md:w-9 md:h-9 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full flex items-center justify-center transition-colors relative cursor-pointer ${
                  isNotifOpen ? 'bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400' : ''
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs > 0 && (
                  <span
                    id="notification-unread-badge"
                    className="absolute top-0.5 right-0.5 md:-top-0.5 md:-right-0.5 min-w-4 h-4 px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 tabular-nums"
                  >
                    {unreadNotifs > 99 ? '99+' : unreadNotifs}
                  </span>
                )}
              </button>
              <NotificationDropdown
                isOpen={isNotifOpen}
                onClose={() => setIsNotifOpen(false)}
                onNavigate={onNavigate}
              />
            </div>

            {/* User Profile / Login */}
            {!user ? (
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="min-h-[44px] md:min-h-0 md:h-9 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-full flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </button>
            ) : (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsProfileOpen(!isProfileOpen)}
                  title={`${user.nama} (${user.role})`}
                  className="flex items-center gap-2 p-1 pr-1.5 2xl:pr-2.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors border border-slate-200/70 dark:border-slate-700/70 cursor-pointer"
                >
                  {isSafeImageSrc(user.foto) ? (
                    <img
                      src={user.foto}
                      alt={user.nama}
                      className="w-7 h-7 rounded-full object-cover ring-2 ring-emerald-500/20 shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {getInitials(user.nama)}
                    </div>
                  )}
                  <div className="hidden 2xl:block text-left max-w-[120px]">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight truncate">
                      {user.nama}
                    </div>
                    <div className="text-[10px] text-slate-400 leading-tight truncate">
                      {user.role}
                    </div>
                  </div>
                </button>

                {isProfileOpen && (
                  <div className="absolute right-0 mt-2.5 w-64 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-3 z-50">
                    <div className="p-2.5 border-b border-slate-100 dark:border-slate-800">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {user.nama}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {user.email}
                      </div>
                      <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800">
                          {user.role}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">{user.divisi}</span>
                      </div>
                    </div>

                    <div className="py-1.5 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('/admin/users');
                          setIsProfileOpen(false);
                        }}
                        className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4 text-slate-400" /> Profil & Akses Saya
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('/admin/settings');
                          setIsProfileOpen(false);
                        }}
                        className="w-full px-3 py-2 text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Shield className="w-4 h-4 text-slate-400" /> Keamanan Portal
                      </button>
                    </div>

                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          setIsProfileOpen(false);
                          onNavigate('/');
                        }}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" /> Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Fallback Local Global Search Modal when parent doesn't supply onOpenSearch */}
      {!onOpenSearch && (
        <GlobalSearchModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onNavigate={onNavigate}
        />
      )}

      {showFirebaseGuide && (
        <FirebaseSetupGuide
          isModal={true}
          onClose={() => setShowFirebaseGuide(false)}
        />
      )}
    </>
  );
};
