import React, { useState } from 'react';
import {
  LayoutDashboard,
  Truck,
  Thermometer,
  BookOpen,
  LayoutGrid,
  X,
  WalletCards,
  RotateCw,
  UtensilsCrossed,
  Mail,
  Boxes,
  PackagePlus,
  Users,
  UserCheck,
  CheckSquare,
  FileCheck,
  Fuel,
  Trash2,
  ClipboardEdit,
  Database,
  Settings,
  ChevronRight,
  LogOut,
  Clock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRealtimeClock } from '../../utils/realtimeDate';

interface MobileBottomDockProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  checkAccess: (path: string) => boolean;
}

interface MoreModuleItem {
  label: string;
  path: string;
  matchPrefixes: string[];
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const CORE_DOCK_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    match: (p: string) => p === '/' || p === '/dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'distribusi',
    label: 'Distribusi',
    path: '/laporan-distribusi',
    match: (p: string) => p.startsWith('/laporan-distribusi'),
    icon: Truck,
  },
  {
    id: 'suhu',
    label: 'Suhu',
    path: '/monitoring-suhu',
    match: (p: string) => p.startsWith('/monitoring-suhu') || p.startsWith('/gizi/suhu'),
    icon: Thermometer,
  },
  {
    id: 'menu',
    label: 'Menu',
    path: '/master-menu',
    match: (p: string) => p.startsWith('/master-menu') || p.startsWith('/gizi/master-menu'),
    icon: BookOpen,
  },
];

const ALL_MORE_MODULES: MoreModuleItem[] = [
  {
    label: 'Akuntan & Keuangan',
    path: '/akuntan',
    matchPrefixes: ['/akuntan'],
    icon: WalletCards,
    description: 'RAB, Gaji, Insentif, Realisasi & Kas',
  },
  {
    label: 'Siklus Menu (AKG)',
    path: '/siklus-menu',
    matchPrefixes: ['/siklus-menu', '/gizi/siklus-menu'],
    icon: RotateCw,
    description: 'Perhitungan gizi TKPI & Serat',
  },
  {
    label: 'Ahli Gizi & Food Cost',
    path: '/gizi',
    matchPrefixes: ['/gizi', '/food-cost', '/organoleptik'],
    icon: UtensilsCrossed,
    description: 'Dashboard Gizi, Organoleptik & HPP',
  },
  {
    label: 'e-Surat Digital',
    path: '/e-surat/masuk',
    matchPrefixes: ['/e-surat', '/esurat'],
    icon: Mail,
    description: 'Surat Masuk, Keluar, Disposisi & Arsip',
  },
  {
    label: 'Stock Opname',
    path: '/stock-opname/barang',
    matchPrefixes: ['/stock', '/stock-opname'],
    icon: Boxes,
    description: 'Master Stok, Masuk/Keluar & Opname',
  },
  {
    label: 'Kedatangan Barang',
    path: '/barang-datang/form',
    matchPrefixes: ['/barang-datang'],
    icon: PackagePlus,
    description: 'Input Barang Datang & Dokumentasi',
  },
  {
    label: 'Penerima Manfaat',
    path: '/penerima-manfaat',
    matchPrefixes: ['/penerima-manfaat'],
    icon: Users,
    description: 'Data Sekolah, Posyandu & BAST',
  },
  {
    label: 'Manajemen SDM / Shift',
    path: '/petugas/daftar',
    matchPrefixes: ['/petugas', '/sdm', '/jadwal'],
    icon: UserCheck,
    description: 'Petugas, Absensi & Riwayat Absensi',
  },
  {
    label: 'Tugas Divisi',
    path: '/tugas-divisi/hari-ini',
    matchPrefixes: ['/tugas-divisi'],
    icon: CheckSquare,
    description: 'Checklist Harian & Verifikasi Divisi',
  },
  {
    label: 'Purchase Order (PO)',
    path: '/purchase-order',
    matchPrefixes: ['/purchase-order', '/po'],
    icon: FileCheck,
    description: 'Konsolidasi PO 5-Hari & Supplier',
  },
  {
    label: 'Portal Supplier',
    path: '/portal-supplier/konfirmasi',
    matchPrefixes: ['/portal-supplier'],
    icon: Truck,
    description: 'Konfirmasi Pesanan, PO & Acuan Kualitas',
  },
  {
    label: 'BBM & Armada',
    path: '/bbm/laporan',
    matchPrefixes: ['/bbm'],
    icon: Fuel,
    description: 'Laporan Pengisian BBM Kendaraan',
  },
  {
    label: 'Menu Harian',
    path: '/menu-harian/form',
    matchPrefixes: ['/menu-harian'],
    icon: ClipboardEdit,
    description: 'Form & Publikasi Menu Harian',
  },
  {
    label: 'Food Waste',
    path: '/food-waste',
    matchPrefixes: ['/food-waste'],
    icon: Trash2,
    description: 'Monitoring Sisa Makanan Lapangan',
  },
  {
    label: 'Master Data Terpadu',
    path: '/master-data',
    matchPrefixes: ['/master-data', '/master/terpadu'],
    icon: Database,
    description: 'Referensi Master & Status Database',
  },
  {
    label: 'Pengaturan Portal',
    path: '/admin/settings',
    matchPrefixes: ['/admin'],
    icon: Settings,
    description: 'Pengguna, Role & Template Dokumen',
  },
];

export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  currentPath,
  onNavigate,
  checkAccess,
}) => {
  const { user, logout } = useAuth();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const { timestampWib } = useRealtimeClock(`${currentPath}:${isMoreOpen}`, 30000);

  const visibleCoreDockItems = React.useMemo(
    () => (user ? CORE_DOCK_ITEMS.filter((item) => checkAccess(item.path)) : CORE_DOCK_ITEMS),
    [user, checkAccess]
  );

  const visibleMoreModules = ALL_MORE_MODULES.filter((item) => checkAccess(item.path));

  const isAnyCoreActive = visibleCoreDockItems.some((item) => item.match(currentPath));

  return (
    <>
      {/* Floating Glassmorphic Bottom Dock (Mobile & Tablet < 768px) */}
      <nav
        aria-label="Navigasi Cepat Lapangan"
        className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 sm:inset-x-4 z-50 md:hidden print:hidden bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-white/60 dark:border-slate-700/60 shadow-lg shadow-slate-900/10 rounded-2xl px-2 py-2"
      >
        <div className="grid grid-flow-col auto-cols-fr items-center gap-1">
          {visibleCoreDockItems.map((item) => {
            const Icon = item.icon;
            const active = item.match(currentPath);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  onNavigate(item.path);
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl px-1 py-1 transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] font-semibold tracking-tight mt-0.5 leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsMoreOpen((prev) => !prev)}
            className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl px-1 py-1 transition-all cursor-pointer ${
              isMoreOpen || !isAnyCoreActive
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
            }`}
          >
            <LayoutGrid className="w-5 h-5 shrink-0" />
            <span className="text-[10px] font-semibold tracking-tight mt-0.5 leading-none whitespace-nowrap">
              Lainnya
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet Drawer ("Lainnya") */}
      {isMoreOpen && (
        <div className="fixed inset-0 z-50 md:hidden print:hidden flex flex-col justify-end">
          <div
            onClick={() => setIsMoreOpen(false)}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs"
          />

          <div className="relative bg-white dark:bg-slate-900 rounded-t-3xl border-t border-slate-200 dark:border-slate-800 shadow-2xl max-h-[85dvh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 duration-200">
            {/* Drag Handle */}
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto my-2.5 shrink-0" />

            <div className="px-5 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Semua Modul Portal SPPG
                </h3>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1 mt-0.5 tabular-nums">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{timestampWib}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup daftar modul"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleMoreModules.length === 0 ? (
                <div className="col-span-full py-6 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Silakan login untuk mengakses modul operasional lengkap.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreOpen(false);
                      onNavigate('/login');
                    }}
                    className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Login Pengguna
                  </button>
                </div>
              ) : (
                visibleMoreModules.map((mod) => {
                  const Icon = mod.icon;
                  const active = mod.matchPrefixes.some((prefix) => currentPath.startsWith(prefix));
                  return (
                    <button
                      key={mod.path}
                      type="button"
                      onClick={() => {
                        setIsMoreOpen(false);
                        onNavigate(mod.path);
                      }}
                      className={`min-h-[56px] w-full px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                          : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 border border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold truncate">{mod.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {mod.description}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })
              )}
            </div>

            {user && (
              <div className="px-4 py-3 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {user.nama}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.role}{user.divisi ? ` • ${user.divisi}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setIsMoreOpen(false);
                    onNavigate('/');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
