import React, { useState, useEffect } from 'react';
import * as Icons from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { MenuItem } from '../../types';
import { canRoleAccessPath } from '../../utils/rolePermissions';
const logoImg = '/badan-gizi-nasional-seeklogo.png';

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  isOpen: boolean;
  onClose?: () => void;
}

interface SubMenuItemDef {
  title: string;
  path: string;
  icon: any;
  isExternal?: boolean;
  aliases?: string[];
  children?: SubMenuItemDef[];
}

export const Sidebar: React.FC<SidebarProps> = ({ currentPath, onNavigate, isOpen, onClose }) => {
  const { user, menus, currentRolePermission, logout } = useAuth();

  // Track expanded state for each menu module by key
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({
    esurat: true,
    stock: true,
    barangDatang: true,
    gizi: true,
    akuntan: true,
    menuHarian: true,
    penerima: true,
    po: true,
    tugas: true,
    bbm: true,
    master: false,
    admin: true,
  });

  // Track expanded state for nested sub-menu levels by path (supports 4+ levels)
  const [expandedSubLevels, setExpandedSubLevels] = useState<Record<string, boolean>>({
    '/monitoring-suhu': true,
    '/monitoring-suhu/makanan': true,
    '/monitoring-suhu/pengolahan': true,
    '/gizi/suhu': true,
    '/gizi/suhu/makanan': true,
    '/gizi/suhu/makanan/pengolahan': true,
    '/akuntan/rab-operasional': true,
    '/akuntan/rab-operasional/jasa': true,
    '/akuntan/rab-operasional/jasa/gaji-karyawan': true,
    '/akuntan/rab-operasional/jasa/insentif-pic-lembaga': true,
    '/akuntan/rab-operasional/jasa/insentif-pic-posyandu': true,
    '/akuntan/insentif-fasilitas': true,
  });

  const toggleModuleExpand = (key: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedModules(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSubLevelExpand = (pathKey: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedSubLevels(prev => ({ ...prev, [pathKey]: !prev[pathKey] }));
  };

  const handleNav = (path: string, isExternal?: boolean) => {
    if (isExternal) {
      window.open(path, '_blank');
    } else {
      onNavigate(path);
    }
    if (onClose) onClose();
  };

  // Submenus definitions
  const submenusMap: Record<string, SubMenuItemDef[]> = {
    esurat: [
      { title: 'Surat Masuk Digital', path: '/e-surat/masuk', icon: Icons.Inbox, aliases: ['/e-surat', '/esurat', '/esurat/masuk'] },
      { title: 'Surat Keluar Digital', path: '/e-surat/keluar', icon: Icons.Send, aliases: ['/esurat/keluar'] },
      { title: 'Disposisi Digital', path: '/e-surat/disposisi', icon: Icons.FileCheck, aliases: ['/esurat/disposisi'] },
      { title: 'Arsip Surat Digital', path: '/e-surat/arsip', icon: Icons.Archive, aliases: ['/esurat/arsip'] },
      { title: 'Buka App e-Surat Cloud', path: 'https://e-surat-digital-1.ai.studio', icon: Icons.ExternalLink, isExternal: true },
    ],
    stock: [
      { title: 'Master Stok Barang', path: '/stock-opname/barang', icon: Icons.Boxes, aliases: ['/stock', '/stock-opname'] },
      { title: 'Barang Masuk', path: '/stock-opname/barang-masuk', icon: Icons.ArrowDownRight, aliases: ['/stock/barang-masuk'] },
      { title: 'Barang Keluar', path: '/stock-opname/barang-keluar', icon: Icons.ArrowUpRight, aliases: ['/stock/barang-keluar'] },
      { title: 'Session Stock Opname', path: '/stock-opname/stock-opname', icon: Icons.ClipboardCheck, aliases: ['/stock/stock-opname'] },
      { title: 'Riwayat Barang Masuk', path: '/stock-opname/history-masuk', icon: Icons.History, aliases: ['/stock/history-masuk'] },
      { title: 'Riwayat Barang Keluar', path: '/stock-opname/history-keluar', icon: Icons.History, aliases: ['/stock/history-keluar'] },
      { title: 'Laporan Stock & Opname', path: '/stock-opname/laporan', icon: Icons.FileSpreadsheet, aliases: ['/stock/laporan'] },
    ],
    barangDatang: [
      { title: 'Form Input Barang', path: '/barang-datang/form', icon: Icons.ClipboardEdit, aliases: ['/barang-datang'] },
      { title: 'Data Barang Masuk', path: '/barang-datang/data', icon: Icons.TableProperties },
    ],
    penerima: [
      { title: 'Summary Hari Ini', path: '/penerima-manfaat/hari-ini', icon: Icons.BarChart3, aliases: ['/penerima-manfaat'] },
      { title: 'BAST (Berita Acara)', path: '/penerima-manfaat/bast', icon: Icons.FileCheck },
      { title: 'Pengaturan Kelompok & Sasaran', path: '/penerima-manfaat/kelompok', icon: Icons.Settings },
      { title: 'Rekapitulasi Harian', path: '/penerima-manfaat/rekap-harian', icon: Icons.Calendar },
      { title: 'Rekapitulasi Bulanan', path: '/penerima-manfaat/rekap-bulanan', icon: Icons.FileText },
    ],
    gizi: [
      { title: 'Master Menu', path: '/master-menu', icon: Icons.BookOpen, aliases: ['/gizi/master-menu'] },
      { title: 'Siklus Menu (Kandungan Gizi)', path: '/siklus-menu', icon: Icons.RotateCw, aliases: ['/gizi/siklus-menu'] },
      { title: 'Food Cost', path: '/gizi/food-cost', icon: Icons.Coins, aliases: ['/food-cost'] },
      { title: 'Organoleptik', path: '/gizi/organoleptik', icon: Icons.ClipboardCheck, aliases: ['/organoleptik'] },
      {
        title: 'Suhu',
        path: '/monitoring-suhu',
        icon: Icons.Thermometer,
        aliases: ['/gizi/suhu'],
        children: [
          { title: 'Pemorsian', path: '/monitoring-suhu/pemorsian', icon: Icons.Utensils, aliases: ['/gizi/suhu/pemorsian'] },
          {
            title: 'Makanan',
            path: '/monitoring-suhu/makanan',
            icon: Icons.Soup,
            aliases: ['/gizi/suhu/makanan'],
            children: [
              {
                title: 'Pengolahan',
                path: '/monitoring-suhu/pengolahan',
                icon: Icons.Flame,
                aliases: ['/gizi/suhu/makanan/pengolahan'],
                children: [
                  { title: 'Form Suhu Pengolahan', path: '/monitoring-suhu/pengolahan/form', icon: Icons.ClipboardEdit, aliases: ['/gizi/suhu/makanan/pengolahan/form'] },
                  { title: 'Tabel Suhu Pengolahan', path: '/monitoring-suhu/pengolahan/tabel', icon: Icons.TableProperties, aliases: ['/gizi/suhu/makanan/pengolahan/tabel'] },
                  { title: 'Dokumentasi Suhu Pengolahan', path: '/monitoring-suhu/pengolahan/dokumentasi', icon: Icons.Image, aliases: ['/gizi/suhu/makanan/pengolahan/dokumentasi'] }
                ]
              },
              {
                title: 'Masuk Ompreng',
                path: '/monitoring-suhu/masuk-ompreng',
                icon: Icons.PackageCheck,
                aliases: ['/gizi/suhu/makanan/masuk-ompreng'],
                children: [
                  { title: 'Form Suhu Masuk Ompreng', path: '/monitoring-suhu/masuk-ompreng/form', icon: Icons.ClipboardEdit, aliases: ['/gizi/suhu/makanan/masuk-ompreng/form'] },
                  { title: 'Tabel Suhu Masuk Ompreng', path: '/monitoring-suhu/masuk-ompreng/tabel', icon: Icons.TableProperties, aliases: ['/gizi/suhu/makanan/masuk-ompreng/tabel'] },
                  { title: 'Dokumentasi Masuk Ompreng', path: '/monitoring-suhu/masuk-ompreng/dokumentasi', icon: Icons.Image, aliases: ['/gizi/suhu/makanan/masuk-ompreng/dokumentasi'] }
                ]
              },
              {
                title: 'Cetak Laporan',
                path: '/monitoring-suhu/cetak-laporan',
                icon: Icons.Printer,
                aliases: ['/gizi/suhu/makanan/cetak-laporan']
              }
            ]
          }
        ]
      }
    ],
    menuHarian: [
      { title: 'Daftar & Rincian Menu Harian', path: '/menu-harian/form', icon: Icons.ClipboardEdit },
      { title: 'Edit Pamflet', path: '/menu-harian/pamflet', icon: Icons.Image },
    ],
    foodWaste: [
      { title: 'Form Input Food Waste', path: '/food-waste', icon: Icons.ClipboardEdit },
      { title: 'Data & Rekapitulasi Sisa', path: '/food-waste/rekap', icon: Icons.TableProperties },
    ],
    petugas: [
      { title: 'Daftar Petugas', path: '/petugas/daftar', icon: Icons.Users },
      { title: 'Rekap Absensi Harian', path: '/petugas/absensi', icon: Icons.UserCheck },
      { title: 'Scan Wajah & GPS', path: '/petugas/absensi-gps', icon: Icons.Camera },
      { title: 'Riwayat Absensi', path: '/petugas/riwayat-absensi', icon: Icons.History, aliases: ['/petugas/slip-gaji', '/petugas/riwayat'] },
    ],
    po: [
      { title: 'Konsolidasi PO 5-Hari', path: '/purchase-order', icon: Icons.FileCheck },
      { title: 'Riwayat & Daftar PO', path: '/purchase-order/riwayat', icon: Icons.History },
      { title: 'Master Supplier & Ship-To', path: '/purchase-order/pengaturan', icon: Icons.Building2 },
    ],
    supplier: [
      { title: 'Status Pemesanan PO', path: '/portal-supplier/pesanan', icon: Icons.PackageCheck },
      { title: 'Konfirmasi Pesanan', path: '/portal-supplier/konfirmasi', icon: Icons.ClipboardCheck },
      { title: 'Manifest Belanjaan', path: '/portal-supplier/manifest', icon: Icons.ShoppingCart },
      { title: 'SOP & Pengiriman', path: '/portal-supplier/sop', icon: Icons.Truck },
    ],
    tugas: [
      { title: 'Tugas Divisi Hari Ini', path: '/tugas-divisi/hari-ini', icon: Icons.CheckSquare },
      { title: 'Riwayat & Verifikasi', path: '/tugas-divisi/riwayat', icon: Icons.History },
      { title: 'Template Checklist Divisi', path: '/tugas-divisi/template', icon: Icons.FileSpreadsheet },
      { title: 'Laporan PDF & Cetak', path: '/tugas-divisi/laporan', icon: Icons.Printer },
      { title: 'Notifikasi WhatsApp Divisi', path: '/tugas-divisi/whatsapp', icon: Icons.MessageSquare },
    ],
    bbm: [
      { title: 'Laporan BBM & Armada', path: '/bbm/laporan', icon: Icons.Fuel },
    ],
    distribusi: [
      { title: 'Form Distribusi', path: '/laporan-distribusi/form', icon: Icons.ClipboardEdit },
      { title: 'Data Distribusi', path: '/laporan-distribusi/data', icon: Icons.TableProperties },
      { title: 'Driver', path: '/laporan-distribusi/driver', icon: Icons.UserCheck },
    ],
    admin: [
      { title: 'Manajemen Pengguna', path: '/admin/users', icon: Icons.Users },
      { title: 'Hak Akses & Role', path: '/admin/roles', icon: Icons.Shield },
      { title: 'Master Template Dokumen', path: '/admin/document-template', icon: Icons.FileSignature },
      { title: 'Pengaturan Portal', path: '/admin/settings', icon: Icons.Settings },
    ],
    akuntan: [
      { title: 'RAB Bahan Baku', path: '/akuntan/rab-bahan-baku', icon: Icons.Receipt },
      {
        title: 'RAB Operasional',
        path: '/akuntan/rab-operasional',
        icon: Icons.Calculator,
        children: [
          { title: 'Barang', path: '/akuntan/rab-operasional/barang', icon: Icons.Boxes },
          {
            title: 'Jasa',
            path: '/akuntan/rab-operasional/jasa',
            icon: Icons.Briefcase,
            children: [
              {
                title: 'Gaji Karyawan',
                path: '/akuntan/rab-operasional/jasa/gaji-karyawan',
                icon: Icons.Users,
                children: [
                  { title: 'Rekap Gaji', path: '/akuntan/rab-operasional/jasa/gaji-karyawan/rekap-gaji', icon: Icons.TableProperties },
                  { title: 'Rekap Harian', path: '/akuntan/rab-operasional/jasa/gaji-karyawan/rekap-harian', icon: Icons.CalendarCheck },
                  { title: 'SLIP GAJI', path: '/akuntan/rab-operasional/jasa/gaji-karyawan/slip-gaji', icon: Icons.Receipt }
                ]
              },
              {
                title: 'Insentif PIC Lembaga',
                path: '/akuntan/rab-operasional/jasa/insentif-pic-lembaga',
                icon: Icons.GraduationCap,
                children: [
                  { title: 'Rekap', path: '/akuntan/rab-operasional/jasa/insentif-pic-lembaga/rekap', icon: Icons.TableProperties },
                  { title: 'Kwitansi', path: '/akuntan/rab-operasional/jasa/insentif-pic-lembaga/kwitansi', icon: Icons.FileCheck2 }
                ]
              },
              {
                title: 'Insentif PIC Posyandu',
                path: '/akuntan/rab-operasional/jasa/insentif-pic-posyandu',
                icon: Icons.HeartPulse,
                children: [
                  { title: 'Rekap', path: '/akuntan/rab-operasional/jasa/insentif-pic-posyandu/rekap', icon: Icons.TableProperties },
                  { title: 'Kwitansi', path: '/akuntan/rab-operasional/jasa/insentif-pic-posyandu/kwitansi', icon: Icons.FileCheck2 }
                ]
              },
              { title: 'Operasional Lainnya', path: '/akuntan/rab-operasional/jasa/operasional-lainnya', icon: Icons.Coins }
            ]
          }
        ]
      },
      {
        title: 'Insentif Fasilitas',
        path: '/akuntan/insentif-fasilitas',
        icon: Icons.Building2,
        children: [
          { title: 'Berita Acara', path: '/akuntan/insentif-fasilitas/berita-acara', icon: Icons.FileSignature },
          { title: 'Rekap', path: '/akuntan/insentif-fasilitas/rekap', icon: Icons.TableProperties }
        ]
      },
      {
        title: 'Realisasi Bahan Baku (Tarik Data Kedatangan Barang)',
        path: '/akuntan/realisasi-bahan-baku',
        icon: Icons.PackageCheck
      },
      {
        title: 'Realisasi Operasional (Tarik Data Kedatangan Barang)',
        path: '/akuntan/realisasi-operasional',
        icon: Icons.Truck
      },
      {
        title: 'Cetak Laporan',
        path: '/akuntan/cetak-laporan',
        icon: Icons.Printer
      }
    ]
  };

  // Helper function to render dynamic Lucide icon
  const renderIcon = (iconName: string, className = 'w-4 h-4') => {
    const IconComponent = (Icons as any)[iconName] || Icons.Circle;
    return <IconComponent className={className} />;
  };

  // Ensure Menu Harian is always available in menu list
  const effectiveMenus: MenuItem[] = React.useMemo(() => {
    const list = [...menus];
    if (!list.some(m => m.path === '/menu-harian' || m.targetModule === 'menuHarian')) {
      list.push({
        id: 'MNU-003-MENU-HARIAN',
        title: 'Menu Harian',
        path: '/menu-harian',
        icon: 'Utensils',
        color: '#F59E0B',
        order: 3.85,
        targetModule: 'menuHarian',
        requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
        isActive: true
      });
    }
    if (!list.some(m => m.path === '/food-waste' || m.targetModule === 'foodWaste')) {
      list.push({
        id: 'MNU-003-FOOD-WASTE',
        title: 'Food Waste',
        path: '/food-waste',
        icon: 'Trash2',
        color: '#EF4444',
        order: 3.86,
        targetModule: 'foodWaste',
        requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
        isActive: true
      });
    }
    if (!list.some(m => m.path === '/gizi' || m.targetModule === 'gizi')) {
      list.push({
        id: 'MNU-003-GIZI',
        title: 'Gizi',
        path: '/gizi',
        icon: 'UtensilsCrossed',
        color: '#059669',
        order: 3.8,
        targetModule: 'gizi',
        requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
        isActive: true
      });
    }
    if (!list.some(m => m.path === '/akuntan' || m.targetModule === 'akuntan')) {
      list.push({
        id: 'MNU-003-AKUNTAN',
        title: 'Akuntan',
        path: '/akuntan',
        icon: 'WalletCards',
        color: '#0D9488',
        order: 3.82,
        targetModule: 'akuntan',
        requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
        isActive: true
      });
    }
    if (!list.some(m => m.path === '/petugas' || m.targetModule === 'petugas')) {
      list.push({
        id: 'MNU-003-PETUGAS',
        title: 'Daftar Petugas',
        path: '/petugas',
        icon: 'Users',
        color: '#6366F1',
        order: 3.87,
        targetModule: 'petugas',
        requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
        isActive: true
      });
    }
    return list.sort((a, b) => a.order - b.order);
  }, [menus]);

  // Identify module key from menu item
  const getModuleKey = (menu: MenuItem): string => {
    if (menu.targetModule === 'esurat' || menu.path.includes('esurat') || menu.path.includes('e-surat')) return 'esurat';
    if (menu.targetModule === 'barangDatang' || menu.path.includes('barang-datang')) return 'barangDatang';
    if (
      menu.targetModule === 'gizi' ||
      menu.path.startsWith('/gizi') ||
      menu.path === '/master-menu' ||
      menu.path === '/siklus-menu' ||
      menu.path.startsWith('/monitoring-suhu')
    ) return 'gizi';
    if (menu.targetModule === 'akuntan' || menu.path.startsWith('/akuntan')) return 'akuntan';
    if (menu.targetModule === 'menuHarian' || menu.path.includes('menu-harian')) return 'menuHarian';
    if (menu.targetModule === 'foodWaste' || menu.path.includes('food-waste')) return 'foodWaste';
    if (menu.targetModule === 'petugas' || menu.path.includes('petugas') || menu.path.startsWith('/sdm') || menu.path.startsWith('/jadwal')) return 'petugas';
    if (menu.targetModule === 'stock' || menu.path.includes('stock')) return 'stock';
    if (menu.path.includes('penerima-manfaat')) return 'penerima';
    if (menu.targetModule === 'po' || menu.path.includes('purchase-order') || menu.path === '/po') return 'po';
    if (menu.path.includes('portal-supplier')) return 'supplier';
    if (menu.path.includes('tugas-divisi')) return 'tugas';
    if (menu.path.includes('bbm')) return 'bbm';
    if (menu.path.includes('laporan-distribusi') || menu.path.includes('distribusi')) return 'distribusi';
    if (menu.path.includes('admin') || menu.path.includes('users') || menu.path.includes('menu')) return 'admin';
    return '';
  };

  // Filter menus based on dynamic role permission matrix and exclude removed internal items
  const allowedMenus = effectiveMenus.filter(m => {
    if (m.path.includes('perencanaan-bahan') || m.id === 'MNU-003-PLANNING') return false;
    const lowerTitle = (m.title || '').toLowerCase();
    if (
      m.path === '/docs/installation' ||
      m.path === '/docs/api' ||
      m.path === '/admin/logs' ||
      m.path === '/admin/menus' ||
      lowerTitle.includes('arsitektur enterprise') ||
      lowerTitle.includes('dokumentasi rest api') ||
      lowerTitle.includes('log aktivitas central') ||
      lowerTitle.includes('menu dinamis')
    ) {
      return false;
    }
    if (!m.isActive) return false;
    if (!user) return false;

    const moduleKey = getModuleKey(m);
    if (moduleKey === 'admin') {
      return Boolean(
        canRoleAccessPath(currentRolePermission, user.role, '/admin/users') ||
        canRoleAccessPath(currentRolePermission, user.role, '/admin/roles') ||
        canRoleAccessPath(currentRolePermission, user.role, '/admin/document-template') ||
        canRoleAccessPath(currentRolePermission, user.role, '/admin/settings')
      );
    }

    return canRoleAccessPath(currentRolePermission, user.role, m.path);
  });

  const isModulePathActive = (moduleKey: string, menuPath: string, activePath: string): boolean => {
    if (menuPath === '/dashboard' || menuPath === '/') {
      return activePath === '/' || activePath === '/dashboard';
    }
    switch (moduleKey) {
      case 'esurat':
        return activePath.startsWith('/e-surat') || activePath.startsWith('/esurat');
      case 'gizi':
        return (
          activePath.startsWith('/gizi') ||
          activePath.startsWith('/master-menu') ||
          activePath.startsWith('/siklus-menu') ||
          activePath.startsWith('/monitoring-suhu') ||
          activePath.startsWith('/food-cost') ||
          activePath.startsWith('/organoleptik')
        );
      case 'akuntan':
        return activePath.startsWith('/akuntan');
      case 'petugas':
        return activePath.startsWith('/petugas') || activePath.startsWith('/sdm') || activePath.startsWith('/jadwal');
      case 'stock':
        return activePath.startsWith('/stock');
      case 'po':
        return activePath.startsWith('/purchase-order') || activePath === '/po';
      case 'distribusi':
        return activePath.startsWith('/laporan-distribusi') || activePath.startsWith('/distribusi');
      default:
        return (
          activePath === menuPath ||
          activePath.startsWith(`${menuPath}/`) ||
          Boolean(moduleKey && activePath.includes(moduleKey))
        );
    }
  };

  const isSubMenuMatch = (sub: SubMenuItemDef, activePath: string): { direct: boolean; descendant: boolean } => {
    const candidates = [sub.path, ...(sub.aliases || [])];
    const direct = candidates.some((candidate) => activePath === candidate);
    const descendant = candidates.some((candidate) => activePath.startsWith(`${candidate}/`));
    return { direct, descendant };
  };

  // Auto-expand active module & nested submenu levels when URL changes (supports direct links & browser refresh)
  useEffect(() => {
    const activeModuleKeys = new Set<string>();
    allowedMenus.forEach((m) => {
      const mk = getModuleKey(m);
      if (mk && isModulePathActive(mk, m.path, currentPath)) {
        activeModuleKeys.add(mk);
      }
    });

    if (activeModuleKeys.size > 0) {
      setExpandedModules((prev) => {
        let changed = false;
        const next = { ...prev };
        activeModuleKeys.forEach((mk) => {
          if (!next[mk]) {
            next[mk] = true;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }

    const collectExpandedPaths = (items: SubMenuItemDef[], acc: string[]) => {
      items.forEach((item) => {
        if (item.children && item.children.length > 0) {
          const { direct, descendant } = isSubMenuMatch(item, currentPath);
          if (direct || descendant) {
            acc.push(item.path);
          }
          collectExpandedPaths(item.children, acc);
        }
      });
    };

    const pathsToExpand: string[] = [];
    Object.values(submenusMap).forEach((list) => collectExpandedPaths(list, pathsToExpand));
    if (pathsToExpand.length > 0) {
      setExpandedSubLevels((prev) => {
        let changed = false;
        const next = { ...prev };
        pathsToExpand.forEach((p) => {
          if (!next[p]) {
            next[p] = true;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }
  }, [currentPath, allowedMenus.length]);

  // Recursive function for multi-level navigation (supports up to 3+ levels)
  const renderSubMenuItem = (sub: SubMenuItemDef, level: number = 2) => {
    const hasChildren = Boolean(sub.children && sub.children.length > 0);
    const { direct: isDirectActive, descendant: isDescendantActive } = isSubMenuMatch(sub, currentPath);
    const isSubExpanded = expandedSubLevels[sub.path] ?? (isDirectActive || isDescendantActive || true);
    const SubIcon = sub.icon;

    if (hasChildren) {
      return (
        <div key={sub.path} className="space-y-1">
          {/* Multi-level Accordion Header Row */}
          <div
            className={`w-full px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-between transition-all cursor-pointer select-none group ${
              isDescendantActive || isDirectActive
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 shadow-2xs'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
            }`}
            onClick={(e) => toggleSubLevelExpand(sub.path, e)}
          >
            <div className="flex items-center gap-2 truncate">
              <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isDescendantActive || isDirectActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 group-hover:text-slate-600'}`} />
              <span className="truncate uppercase tracking-wider text-[10px]">{sub.title}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-md ${
                isDescendantActive || isDirectActive
                  ? 'bg-emerald-200/80 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100'
                  : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}>
                {sub.children!.length} Sub
              </span>
              <span className="p-0.5 rounded-md text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200">
                {isSubExpanded ? (
                  <Icons.ChevronDown className="w-3.5 h-3.5 transition-transform" />
                ) : (
                  <Icons.ChevronRight className="w-3.5 h-3.5 transition-transform" />
                )}
              </span>
            </div>
          </div>

          {/* Collapsible Children Container with indentation */}
          {isSubExpanded && sub.children && (
            <div className="ml-3 pl-2.5 border-l-2 border-emerald-300/80 dark:border-emerald-800/60 space-y-1 py-0.5">
              {sub.children.map(child => renderSubMenuItem(child, level + 1))}
            </div>
          )}
        </div>
      );
    }

    // Leaf MenuItem
    const isLeafActive =
      isDirectActive ||
      (sub.path === '/menu-harian/form' && currentPath === '/menu-harian') ||
      (sub.path === '/petugas/daftar' && (currentPath === '/petugas' || currentPath === '/sdm' || currentPath === '/jadwal'));

    return (
      <button
        key={sub.path}
        type="button"
        onClick={() => handleNav(sub.path, sub.isExternal)}
        className={`w-full px-2.5 py-1.5 rounded-xl text-[11px] font-medium flex items-center justify-between gap-2 transition-all cursor-pointer text-left group ${
          isLeafActive
            ? 'bg-emerald-600 text-white font-bold shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
        }`}
      >
        <div className="flex items-center gap-2 truncate">
          <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isLeafActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-600'}`} />
          <span className="truncate">{sub.title}</span>
        </div>
        {sub.isExternal ? (
          <Icons.ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
        ) : (
          <Icons.ChevronRight className={`w-3 h-3 shrink-0 ${isLeafActive ? 'text-white' : 'text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity'}`} />
        )}
      </button>
    );
  };

  return (
    <>
      {/* Drawer Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 transition-opacity"
        />
      )}

      <aside className={`w-72 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl text-slate-700 dark:text-slate-200 border-r border-slate-200/80 dark:border-slate-800/80 shadow-2xl flex flex-col transition-transform duration-300 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      } fixed inset-y-0 left-0 z-50 overflow-hidden`}>
        {/* Portal Brand Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={logoImg}
              alt="Badan Gizi Nasional Logo"
              className="w-8 h-8 object-contain"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Badan Gizi Nasional
              </div>
              <div className="text-[10px] text-slate-400 font-medium">
                Enterprise Dashboard
              </div>
            </div>
          </div>
          {/* Close button for mobile */}
          <button
            onClick={onClose}
            className="md:hidden p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
          >
            <Icons.X className="w-4 h-4" />
          </button>
        </div>

        {/* User Status Card */}
        {!user ? (
          <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/50 m-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900 flex items-center justify-center font-bold shrink-0">
                <Icons.Eye className="w-4 h-4" />
              </div>
              <div className="overflow-hidden flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Pengunjung Portal
                </div>
                <div className="text-[10px] text-slate-400 font-medium truncate">
                  Akses Publik
                </div>
              </div>
            </div>

            <button
              onClick={() => handleNav('/login')}
              className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all duration-200 cursor-pointer"
            >
              <Icons.LogIn className="w-3.5 h-3.5" />
              <span>Login Pengguna</span>
            </button>
          </div>
        ) : (
          <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/40 m-3 rounded-2xl border border-slate-100 dark:border-slate-700/50 space-y-2">
            <div className="flex items-center gap-2.5">
              {user.foto && !user.foto.includes('unsplash.com') ? (
                <img
                  src={user.foto}
                  alt={user.nama}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-emerald-500/20 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(user.nama || 'U').trim().slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="overflow-hidden flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.nama}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {user.email}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] pt-2 border-t border-slate-200/60 dark:border-slate-700/50">
              <span className="px-2 py-0.5 rounded-full font-semibold text-[10px] bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-100 dark:border-blue-900">
                {user.role}
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                SSO Active
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                logout();
                if (onClose) onClose();
                onNavigate('/');
              }}
              className="w-full min-h-[42px] py-2 px-3 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/70 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Icons.LogOut className="w-3.5 h-3.5" />
              <span>Logout / Keluar Akun</span>
            </button>
          </div>
        )}

        {/* Navigation Menu Items with Expandable Submenus */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
          {!user ? (
            /* Visitor Mode Navigation */
            <div className="space-y-1">
              <button
                onClick={() => handleNav('/')}
                className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between transition-all duration-200 cursor-pointer ${
                  currentPath === '/' || currentPath === '/dashboard'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icons.LayoutDashboard className={`w-4 h-4 ${currentPath === '/' || currentPath === '/dashboard' ? 'text-white' : 'text-slate-500'}`} />
                  <span>Dashboard Utama</span>
                </div>
              </button>

              <button
                onClick={() => handleNav('/laporan-distribusi/form')}
                className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between transition-all duration-200 cursor-pointer ${
                  currentPath.startsWith('/laporan-distribusi')
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icons.Truck className={`w-4 h-4 ${currentPath.startsWith('/laporan-distribusi') ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
                  <span>Laporan Distribusi</span>
                </div>
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md ${
                  currentPath.startsWith('/laporan-distribusi')
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                }`}>
                  ID Petugas
                </span>
              </button>
            </div>
          ) : (
            /* Logged In Navigation */
            <>
              <div className="px-3 py-1 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500 flex items-center justify-between">
                <span>Main Navigation Menu</span>
                <span className="text-[9px] font-normal text-slate-400">Klik Panah untuk Submenu</span>
              </div>

              {allowedMenus.map((menu: MenuItem) => {
                const moduleKey = getModuleKey(menu);
                const rawSubitems = moduleKey ? submenusMap[moduleKey] : null;
                const subitems = rawSubitems && moduleKey === 'admin' && user
                  ? rawSubitems.filter((sub) => canRoleAccessPath(currentRolePermission, user.role, sub.path))
                  : rawSubitems;
                const hasSubmenus = Boolean(subitems && subitems.length > 0);
                const isExpanded = Boolean(expandedModules[moduleKey]);
                const isActive = isModulePathActive(moduleKey, menu.path, currentPath);

                return (
                  <div key={menu.id} className="space-y-1">
                    {/* Main Menu Button Row */}
                    <div className={`w-full rounded-2xl text-xs font-medium flex items-center justify-between transition-all duration-200 group ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                    }`}>
                      {/* Main Title Button */}
                      <button
                        onClick={() => {
                          if (hasSubmenus && !isExpanded) {
                            toggleModuleExpand(moduleKey);
                          }
                          if (menu.id === 'MNU-001' || menu.path === '/dashboard' || menu.path === '/') {
                            handleNav('/');
                          } else if (moduleKey === 'esurat') {
                            handleNav('/e-surat/masuk');
                          } else if (moduleKey === 'barangDatang') {
                            handleNav('/barang-datang/form');
                          } else if (moduleKey === 'gizi') {
                            handleNav('/gizi');
                          } else if (moduleKey === 'akuntan') {
                            handleNav('/akuntan');
                          } else if (moduleKey === 'menuHarian') {
                            handleNav('/menu-harian/form');
                          } else if (moduleKey === 'tugas') {
                            handleNav('/tugas-divisi/hari-ini');
                          } else if (moduleKey === 'stock') {
                            handleNav('/stock-opname/barang');
                          } else if (moduleKey === 'po') {
                            handleNav('/purchase-order');
                          } else {
                            handleNav(menu.path);
                          }
                        }}
                        className="flex-1 px-3.5 py-2.5 flex items-center gap-3 cursor-pointer text-left overflow-hidden"
                      >
                        <span className={`${isActive ? 'text-white' : 'text-blue-600 dark:text-blue-400 group-hover:scale-110'} transition-transform shrink-0`}>
                          {renderIcon(menu.icon, 'w-4 h-4')}
                        </span>
                        <span className="truncate">{menu.title}</span>
                      </button>

                      {/* Right Section: Badge & Dedicated Arrow Toggle Button */}
                      <div className="flex items-center gap-1 pr-2 shrink-0">
                        {hasSubmenus && (
                          <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md uppercase tracking-wider ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-100 dark:border-blue-900'
                          }`}>
                            {subitems.length} Sub
                          </span>
                        )}

                        {/* Arrow Icon Button (Panah Submenu) */}
                        {hasSubmenus && (
                          <button
                            type="button"
                            onClick={(e) => toggleModuleExpand(moduleKey, e)}
                            className={`p-1.5 rounded-xl transition-all cursor-pointer flex items-center justify-center ${
                              isActive
                                ? 'hover:bg-white/20 text-white'
                                : 'hover:bg-slate-200/80 dark:hover:bg-slate-700/80 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100'
                            }`}
                            title={isExpanded ? 'Sembunyikan Submenu' : 'Tampilkan Submenu'}
                          >
                            {isExpanded ? (
                              <Icons.ChevronDown className="w-4 h-4 transition-transform text-current" />
                            ) : (
                              <Icons.ChevronRight className="w-4 h-4 transition-transform text-current" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Render Collapsible Submenus (Supports Nested 3+ Levels) */}
                    {hasSubmenus && isExpanded && (
                      <div className="ml-4 pl-3 border-l-2 border-blue-200/80 dark:border-blue-900/60 space-y-1 py-1">
                        {subitems.map((sub) => renderSubMenuItem(sub, 2))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer System Status */}
        <div className="p-3.5 border-t border-slate-100 dark:border-slate-800/80 text-[10px] text-slate-400 dark:text-slate-500 text-center font-medium leading-relaxed">
          SSO Authentication Active
          <br />
          Integrated Enterprise SPPG
        </div>
      </aside>
    </>
  );
};
