import React, { useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginView } from './pages/auth/LoginView';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { MobileBottomDock } from './components/layout/MobileBottomDock';
import { GlobalSearchModal } from './components/common/GlobalSearchModal';

// Pages
import { DashboardView } from './pages/DashboardView';
import { SuratMasukView } from './pages/esurat/SuratMasukView';
import { SuratKeluarView } from './pages/esurat/SuratKeluarView';
import { DisposisiView } from './pages/esurat/DisposisiView';
import { ArsipDigitalView } from './pages/esurat/ArsipDigitalView';
import { StockOpnameModuleView } from './pages/stock/StockOpnameModuleView';
import { MasterDataView } from './pages/master/MasterDataView';
import { UserManagementView } from './pages/admin/UserManagementView';
import { DynamicMenuView } from './pages/admin/DynamicMenuView';
import { RolePermissionView } from './pages/admin/RolePermissionView';
import { ActivityLogsView } from './pages/admin/ActivityLogsView';
import { PortalSettingsView } from './pages/admin/PortalSettingsView';
import { MasterTemplateDokumenView } from './pages/admin/MasterTemplateDokumenView';
import { InstallationDocView } from './pages/docs/InstallationDocView';
import { DocumentTemplateProvider } from './contexts/DocumentTemplateContext';
import { NewModuleGuideView } from './pages/docs/NewModuleGuideView';
import { LaporanBbmView } from './pages/bbm/LaporanBbmView';
import { TugasDivisiView } from './pages/TugasDivisiView';
import { PenerimaManfaatView } from './pages/PenerimaManfaatView';
import { PerencanaanBahanView } from './components/nutrition/PerencanaanBahanView';
import { PurchaseOrderView } from './components/nutrition/PurchaseOrderView';
import { PortalSupplierView } from './pages/supplier/PortalSupplierView';
import { BarangDatangView } from './pages/stock/BarangDatangView';
import { MenuHarianView } from './pages/menuHarian/MenuHarianView';
import { LaporanDistribusiView } from './pages/distribusi/LaporanDistribusiView';
import { FoodWasteView } from './pages/FoodWasteView';
import { PetugasView } from './pages/petugas/PetugasView';
import { GiziView } from './pages/gizi/GiziView';
import { AkuntanView } from './pages/akuntan/AkuntanView';
import { FIRESTORE_UPGRADE_URL, subscribeFirebaseErrorToast } from './lib/firestoreHelper';

export const normalizeRoutePath = (rawPath: string): string => {
  if (!rawPath) return '/';
  const [pathnameOnly, query] = rawPath.split('?');
  const cleaned = pathnameOnly.replace(/\/+/g, '/').replace(/\/+$/, '') || '/';
  return query ? `${cleaned}?${query}` : cleaned;
};

const mapMonitoringSuhuToGiziPath = (path: string): string => {
  if (path === '/monitoring-suhu') return '/gizi/suhu/makanan/pengolahan/form';
  if (path === '/monitoring-suhu/pengolahan') return '/gizi/suhu/makanan/pengolahan/form';
  if (path.startsWith('/monitoring-suhu/pengolahan/')) {
    return path.replace('/monitoring-suhu/pengolahan', '/gizi/suhu/makanan/pengolahan');
  }
  if (path === '/monitoring-suhu/masuk-ompreng') return '/gizi/suhu/makanan/masuk-ompreng/form';
  if (path.startsWith('/monitoring-suhu/masuk-ompreng/')) {
    return path.replace('/monitoring-suhu/masuk-ompreng', '/gizi/suhu/makanan/masuk-ompreng');
  }
  if (path === '/monitoring-suhu/cetak-laporan') {
    return '/gizi/suhu/makanan/cetak-laporan';
  }
  return path.replace('/monitoring-suhu', '/gizi/suhu');
};

const PortalMain: React.FC = () => {
  const { user, isAuthLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const currentPath = normalizeRoutePath(location.pathname);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [firebaseErrorBanner, setFirebaseErrorBanner] = useState<string | null>(null);

  React.useEffect(() => {
    const unsub = subscribeFirebaseErrorToast((msg) => {
      setFirebaseErrorBanner(msg);
    });
    return unsub;
  }, []);

  const handleNavigate = React.useCallback(
    (path: string) => {
      const normalizedTarget = normalizeRoutePath(path);
      if (normalizedTarget !== normalizeRoutePath(`${location.pathname}${location.search}`)) {
        navigate(normalizedTarget);
      }
    },
    [navigate, location.pathname, location.search]
  );

  const handleToggleSidebar = React.useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const handleCloseSidebar = React.useCallback(() => {
    setSidebarCollapsed(true);
  }, []);

  const handleCloseSearch = React.useCallback(() => {
    setIsSearchOpen(false);
  }, []);

  const handleSearchNavigate = React.useCallback(
    (url: string) => {
      setIsSearchOpen(false);
      handleNavigate(url);
    },
    [handleNavigate]
  );

  const [darkMode, setDarkMode] = useState(() => {
    return document.documentElement.classList.contains('dark');
  });

  const toggleDarkMode = React.useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return next;
    });
  }, []);

  // Global Ctrl+K / Cmd+K Quick Search Shortcut
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Auto-redirect to dashboard root if user is authenticated while on /login
  React.useEffect(() => {
    if (user && currentPath === '/login') {
      navigate('/', { replace: true });
    }
  }, [user, currentPath, navigate]);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        <div className="mt-3 text-xs font-semibold tracking-wider uppercase text-slate-400">
          Memuat Single Sign-On Portal...
        </div>
      </div>
    );
  }

  // If explicit login path requested and user is NOT authenticated, show LoginView
  if (currentPath === '/login' && !user) {
    return (
      <LoginView
        onBackToVisitor={() => handleNavigate('/')}
        onLoginSuccess={() => handleNavigate('/')}
      />
    );
  }

  const checkAccess = (path: string): boolean => {
    // Unauthenticated Visitors
    if (!user) {
      if (
        path === '/' ||
        path === '/dashboard' ||
        path.startsWith('/docs') ||
        path.startsWith('/portal-supplier')
      ) {
        return true;
      }
      return false;
    }

    const role = user.role;

    if (path.startsWith('/portal-supplier')) return true;
    if (role === 'Admin Penuh' || role === 'Super Admin' || role === 'Admin') return true;
    if (path === '/' || path === '/dashboard') return true;

    if (role === 'Staff Kantor' || role === 'Akuntan') {
      return (
        path.startsWith('/e-surat') ||
        path.startsWith('/esurat') ||
        path.startsWith('/stock') ||
        path.startsWith('/tugas-divisi') ||
        path.startsWith('/menu-harian') ||
        path.startsWith('/food-waste') ||
        path.startsWith('/petugas') ||
        path.startsWith('/sdm') ||
        path.startsWith('/jadwal') ||
        path.startsWith('/gizi') ||
        path.startsWith('/master-menu') ||
        path.startsWith('/siklus-menu') ||
        path.startsWith('/food-cost') ||
        path.startsWith('/organoleptik') ||
        path.startsWith('/monitoring-suhu') ||
        path.startsWith('/akuntan') ||
        path.startsWith('/barang-datang') ||
        path.startsWith('/laporan-distribusi') ||
        path.startsWith('/penerima-manfaat')
      );
    }

    if (role === 'Distribusi') {
      return (
        path.startsWith('/bbm') ||
        path.startsWith('/laporan-distribusi') ||
        path.startsWith('/tugas-divisi') ||
        path.startsWith('/menu-harian') ||
        path.startsWith('/food-waste') ||
        path.startsWith('/petugas') ||
        path.startsWith('/sdm') ||
        path.startsWith('/jadwal')
      );
    }

    if (path.startsWith('/e-surat') || path.startsWith('/esurat') || path.startsWith('/stock')) {
      return ['Operator', 'Supervisor', 'Manager', 'Staff'].includes(role);
    }
    if (path.startsWith('/bbm')) {
      return ['Supervisor', 'Manager'].includes(role);
    }
    if (path.startsWith('/admin')) {
      return false;
    }

    return true;
  };

  const guardRoute = (element: React.ReactNode): React.ReactNode => {
    if (currentPath.startsWith('/akuntan')) {
      return element;
    }

    if (!checkAccess(currentPath)) {
      if (!user) {
        return (
          <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
            <div className="w-16 h-16 bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center shadow-lg">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m0 0v2m0-2h2m-2 0H10m10-7A9 9 0 113 12a9 9 0 0118 0z" />
              </svg>
            </div>
            <div className="space-y-1.5 max-w-md">
              <span className="px-2.5 py-1 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wider rounded-md">
                Mode Pengunjung Website
              </span>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                Akses Memerlukan Login Pengguna
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Anda sedang mengakses portal sebagai <span className="font-bold text-slate-800 dark:text-slate-200">Pengunjung Website</span>. Halaman <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-700 dark:text-slate-300">{currentPath}</code> terproteksi dan memerlukan login hak akses terdaftar.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                onClick={() => handleNavigate('/login')}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
              >
                Login Pengguna Sekarang
              </button>
              <button
                onClick={() => handleNavigate('/')}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                Kembali ke Dashboard Utama
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
          <div className="w-16 h-16 bg-rose-100 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 rounded-2xl flex items-center justify-center shadow-lg">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m0 0v2m0-2h2m-2 0H10m10-7A9 9 0 113 12a9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Akses Ditolak (403 Forbidden)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Hak akses akun Anda (<span className="font-semibold text-rose-500">{user.role}</span>) tidak diizinkan untuk membuka halaman <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-700 dark:text-slate-300">{currentPath}</code>.
            </p>
          </div>
          <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-600 dark:text-slate-300 max-w-md text-left space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200">Ketentuan Hak Akses Anda:</div>
            {user.role === 'Staff Kantor' && (
              <p>&bull; Mengakses Dashboard Utama, e-Surat Digital, dan Stock Opname.</p>
            )}
            {user.role === 'Distribusi' && (
              <p>&bull; Mengakses Dashboard Utama dan Laporan BBM Kendaraan.</p>
            )}
            {user.role !== 'Staff Kantor' && user.role !== 'Distribusi' && (
              <p>&bull; Terbatas sesuai modul yang diberikan administrator.</p>
            )}
          </div>
          <button
            onClick={() => handleNavigate('/')}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
          >
            Kembali ke Dashboard Utama
          </button>
        </div>
      );
    }

    return element;
  };

  const normalizedLocation = {
    ...location,
    pathname: currentPath,
  };

  const isSplitViewRoute =
    checkAccess(currentPath) &&
    !currentPath.startsWith('/gizi/food-cost') &&
    !currentPath.startsWith('/food-cost') &&
    !currentPath.startsWith('/akuntan/food-cost') &&
    (currentPath.startsWith('/laporan-distribusi') ||
      currentPath.startsWith('/gizi') ||
      currentPath.startsWith('/master-menu') ||
      currentPath.startsWith('/siklus-menu') ||
      currentPath.startsWith('/monitoring-suhu') ||
      currentPath.startsWith('/akuntan') ||
      currentPath.startsWith('/e-surat') ||
      currentPath.startsWith('/esurat'));

  return (
    <div className="w-screen h-screen overflow-hidden print:w-auto print:h-auto print:overflow-visible bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans">
      <Header
        currentPath={currentPath}
        onToggleSidebar={handleToggleSidebar}
        onNavigate={handleNavigate}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        onOpenSearch={() => setIsSearchOpen(true)}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden relative print:overflow-visible print:h-auto">
        <Sidebar
          currentPath={currentPath}
          onNavigate={handleNavigate}
          isOpen={!sidebarCollapsed}
          onClose={handleCloseSidebar}
        />

        <main
          className={
            isSplitViewRoute
              ? 'flex-1 min-w-0 min-h-0 overflow-hidden print:overflow-visible print:h-auto'
              : 'flex-1 min-w-0 min-h-0 overflow-y-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-5 pb-24 md:pb-6 print:p-0 print:overflow-visible print:h-auto'
          }
        >
          <div className={isSplitViewRoute ? 'w-full h-full print:h-auto' : 'w-full space-y-6'}>
            {guardRoute(
              <Routes location={normalizedLocation}>
                {/* Halaman Utama / Dashboard */}
                <Route path="/" element={<DashboardView onNavigate={handleNavigate} />} />
                <Route path="/dashboard" element={<DashboardView onNavigate={handleNavigate} />} />

                {/* Modul Akuntan / Keuangan & Food Cost */}
                <Route
                  path="/akuntan/food-cost"
                  element={<PerencanaanBahanView currentPath="/gizi/food-cost" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/akuntan/kas"
                  element={<AkuntanView currentPath="/akuntan" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/akuntan"
                  element={<AkuntanView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/akuntan/*"
                  element={<AkuntanView currentPath={currentPath} onNavigate={handleNavigate} />}
                />

                {/* Modul Ahli Gizi & Sub-Rute Slug Bersih */}
                <Route
                  path="/gizi"
                  element={<GiziView currentPath="/gizi" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/gizi/*"
                  element={<GiziView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/master-menu"
                  element={<GiziView currentPath="/gizi/master-menu" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/siklus-menu"
                  element={<GiziView currentPath="/gizi/siklus-menu" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/food-cost"
                  element={<GiziView currentPath="/gizi/food-cost" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/organoleptik"
                  element={<GiziView currentPath="/gizi/organoleptik" onNavigate={handleNavigate} />}
                />
                <Route
                  path="/monitoring-suhu"
                  element={
                    <GiziView
                      currentPath={mapMonitoringSuhuToGiziPath(currentPath)}
                      onNavigate={handleNavigate}
                    />
                  }
                />
                <Route
                  path="/monitoring-suhu/*"
                  element={
                    <GiziView
                      currentPath={mapMonitoringSuhuToGiziPath(currentPath)}
                      onNavigate={handleNavigate}
                    />
                  }
                />

                {/* e-Surat Digital (/e-surat dan alias /esurat) */}
                <Route path="/e-surat" element={<SuratMasukView />} />
                <Route path="/e-surat/masuk" element={<SuratMasukView />} />
                <Route path="/e-surat/keluar" element={<SuratKeluarView />} />
                <Route path="/e-surat/disposisi" element={<DisposisiView />} />
                <Route path="/e-surat/arsip" element={<ArsipDigitalView />} />
                <Route path="/esurat" element={<SuratMasukView />} />
                <Route path="/esurat/masuk" element={<SuratMasukView />} />
                <Route path="/esurat/keluar" element={<SuratKeluarView />} />
                <Route path="/esurat/disposisi" element={<DisposisiView />} />
                <Route path="/esurat/arsip" element={<ArsipDigitalView />} />

                {/* Stock Opname & Kedatangan Barang */}
                <Route
                  path="/stock"
                  element={<StockOpnameModuleView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/stock/*"
                  element={<StockOpnameModuleView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/stock-opname"
                  element={<StockOpnameModuleView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/stock-opname/*"
                  element={<StockOpnameModuleView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/barang-datang"
                  element={<BarangDatangView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/barang-datang/*"
                  element={<BarangDatangView currentPath={currentPath} onNavigate={handleNavigate} />}
                />

                {/* Laporan Distribusi & BBM */}
                <Route
                  path="/laporan-distribusi"
                  element={<LaporanDistribusiView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/laporan-distribusi/*"
                  element={<LaporanDistribusiView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route path="/bbm/laporan" element={<LaporanBbmView />} />
                <Route path="/bbm/*" element={<LaporanBbmView />} />

                {/* Manajemen SDM / Jadwal / Petugas */}
                <Route
                  path="/sdm"
                  element={<PetugasView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/sdm/*"
                  element={<PetugasView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/jadwal"
                  element={<PetugasView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/jadwal/*"
                  element={<PetugasView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/petugas"
                  element={<PetugasView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/petugas/*"
                  element={<PetugasView currentPath={currentPath} onNavigate={handleNavigate} />}
                />

                {/* Modul Operasional SPPG Lainnya */}
                <Route
                  path="/penerima-manfaat"
                  element={<PenerimaManfaatView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/penerima-manfaat/*"
                  element={<PenerimaManfaatView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/menu-harian"
                  element={<MenuHarianView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/menu-harian/*"
                  element={<MenuHarianView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/food-waste"
                  element={<FoodWasteView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/food-waste/*"
                  element={<FoodWasteView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/purchase-order"
                  element={<PurchaseOrderView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/purchase-order/*"
                  element={<PurchaseOrderView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/po"
                  element={<PurchaseOrderView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/portal-supplier"
                  element={<PortalSupplierView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/portal-supplier/*"
                  element={<PortalSupplierView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/tugas-divisi"
                  element={<TugasDivisiView currentPath={currentPath} onNavigate={handleNavigate} />}
                />
                <Route
                  path="/tugas-divisi/*"
                  element={<TugasDivisiView currentPath={currentPath} onNavigate={handleNavigate} />}
                />

                {/* Master Data & Admin Portal */}
                <Route path="/master/terpadu" element={<MasterDataView />} />
                <Route path="/master-data" element={<MasterDataView />} />
                <Route path="/admin/users" element={<UserManagementView />} />
                <Route path="/admin/menus" element={<DynamicMenuView />} />
                <Route path="/admin/roles" element={<RolePermissionView />} />
                <Route path="/admin/logs" element={<ActivityLogsView />} />
                <Route path="/admin/document-template" element={<MasterTemplateDokumenView />} />
                <Route path="/admin/settings" element={<PortalSettingsView />} />

                {/* Dokumentasi */}
                <Route path="/docs/instalasi" element={<InstallationDocView />} />
                <Route path="/docs/modul-baru" element={<NewModuleGuideView />} />

                {/* Fallback */}
                <Route path="*" element={<DashboardView onNavigate={handleNavigate} />} />
              </Routes>
            )}
          </div>
        </main>
      </div>

      <MobileBottomDock
        currentPath={currentPath}
        onNavigate={handleNavigate}
        checkAccess={checkAccess}
      />

      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={handleCloseSearch}
        onNavigate={handleSearchNavigate}
      />

      {firebaseErrorBanner && (() => {
        const isConfigBanner =
          firebaseErrorBanner.toLowerCase().includes('mysql') ||
          firebaseErrorBanner.toLowerCase().includes('koneksi');
        return (
          <div
            className={`fixed top-4 right-4 z-[9999] max-w-md px-4 py-3 rounded-2xl shadow-2xl border flex items-start gap-3 text-xs font-semibold print:hidden ${
              isConfigBanner
                ? 'bg-amber-50 text-amber-950 border-amber-300 dark:bg-amber-950/95 dark:text-amber-100 dark:border-amber-700'
                : 'bg-rose-600 text-white border-rose-400'
            }`}
          >
            <svg className="w-5 h-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01M10.29 3.86l-8.17 14.15A2 2 0 003.85 21h16.3a2 2 0 001.73-2.99L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <div className="flex-1 leading-relaxed space-y-1">
              <div>{firebaseErrorBanner}</div>
              {isConfigBanner && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-medium">
                  <span>Periksa konfigurasi database MySQL Server di</span>
                  <button
                    type="button"
                    onClick={() => handleNavigate('/admin/settings')}
                    className="underline font-bold hover:opacity-80 cursor-pointer"
                  >
                    Pengaturan Database MySQL
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setFirebaseErrorBanner(null)}
              className={`${isConfigBanner ? 'text-amber-700 hover:text-amber-950 dark:text-amber-300 dark:hover:text-white' : 'text-rose-100 hover:text-white'} font-bold px-1 cursor-pointer`}
            >
              ✕
            </button>
          </div>
        );
      })()}
    </div>
  );
};

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DocumentTemplateProvider>
          <PortalMain />
        </DocumentTemplateProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
