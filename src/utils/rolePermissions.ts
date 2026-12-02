import { RolePermission, UserRole } from '../types';

export type ModuleAccessKey = keyof RolePermission['modulesAccess'];

export interface ModulePermissionMeta {
  key: ModuleAccessKey;
  label: string;
  description: string;
  group: 'Operasional Inti' | 'Logistik & Distribusi' | 'Keuangan & Pengadaan' | 'Administrasi & Sistem';
}

export const MODULE_PERMISSION_LIST: ModulePermissionMeta[] = [
  {
    key: 'dashboard',
    label: 'Dashboard Utama',
    description: 'Ringkasan operasional harian & absensi SPPG',
    group: 'Operasional Inti',
  },
  {
    key: 'penerimaManfaat',
    label: 'Penerima Manfaat',
    description: 'Data sekolah, posyandu, sasaran & BAST',
    group: 'Operasional Inti',
  },
  {
    key: 'gizi',
    label: 'Ahli Gizi, Menu & Suhu',
    description: 'Master menu, siklus AKG, food cost, organoleptik & monitoring suhu',
    group: 'Operasional Inti',
  },
  {
    key: 'menuHarian',
    label: 'Menu Harian',
    description: 'Form & publikasi menu harian dapur',
    group: 'Operasional Inti',
  },
  {
    key: 'foodWaste',
    label: 'Food Waste',
    description: 'Pencatatan & rekap sisa makanan',
    group: 'Operasional Inti',
  },
  {
    key: 'petugas',
    label: 'Daftar Petugas & Absensi',
    description: 'Data karyawan, jadwal, rekap absensi & scan GPS/wajah',
    group: 'Operasional Inti',
  },
  {
    key: 'tugasDivisi',
    label: 'Tugas Divisi',
    description: 'Checklist harian divisi & notifikasi WhatsApp',
    group: 'Operasional Inti',
  },
  {
    key: 'stockOpname',
    label: 'Stock Opname',
    description: 'Master stok, barang masuk/keluar, opname & laporan',
    group: 'Logistik & Distribusi',
  },
  {
    key: 'barangDatang',
    label: 'Input Kedatangan Barang',
    description: 'Pencatatan kedatangan bahan & dokumentasi penerimaan',
    group: 'Logistik & Distribusi',
  },
  {
    key: 'laporanDistribusi',
    label: 'Laporan Distribusi & Driver',
    description: 'Pengiriman ompreng, data distribusi & daftar petugas driver',
    group: 'Logistik & Distribusi',
  },
  {
    key: 'bbm',
    label: 'BBM & Armada',
    description: 'Laporan pengisian BBM & kendaraan operasional',
    group: 'Logistik & Distribusi',
  },
  {
    key: 'akuntan',
    label: 'Akuntan & Keuangan',
    description: 'RAB bahan baku, RAB operasional, gaji, insentif & realisasi',
    group: 'Keuangan & Pengadaan',
  },
  {
    key: 'purchaseOrder',
    label: 'Purchase Order (PO)',
    description: 'Konsolidasi PO, riwayat PO & master supplier',
    group: 'Keuangan & Pengadaan',
  },
  {
    key: 'portalSupplier',
    label: 'Portal Supplier',
    description: 'Monitoring status pesanan & manifest pengiriman supplier',
    group: 'Keuangan & Pengadaan',
  },
  {
    key: 'esurat',
    label: 'e-Surat Digital',
    description: 'Surat masuk, surat keluar, disposisi & arsip digital',
    group: 'Administrasi & Sistem',
  },
  {
    key: 'masterData',
    label: 'Master Data Terpadu',
    description: 'Divisi, jabatan, gudang, kategori & instansi',
    group: 'Administrasi & Sistem',
  },
  {
    key: 'documentTemplate',
    label: 'Master Template Dokumen',
    description: 'Kop resmi, penandatangan & layout cetak dokumen',
    group: 'Administrasi & Sistem',
  },
  {
    key: 'userManagement',
    label: 'Manajemen Pengguna & Role',
    description: 'Kelola akun login & matriks hak akses role',
    group: 'Administrasi & Sistem',
  },
  {
    key: 'settings',
    label: 'Pengaturan Portal',
    description: 'Konfigurasi portal & integrasi database',
    group: 'Administrasi & Sistem',
  },
];

export const ACTION_PERMISSION_LIST: Array<{
  key: keyof RolePermission['actions'];
  label: string;
}> = [
  { key: 'canCreate', label: 'Tambah Data (Create)' },
  { key: 'canEdit', label: 'Ubah Data (Edit)' },
  { key: 'canDelete', label: 'Hapus Data (Delete)' },
  { key: 'canApprove', label: 'Verifikasi / Approve' },
  { key: 'canExport', label: 'Cetak / Unduh Laporan' },
];

export function getDefaultModulesForRole(role: UserRole | string): RolePermission['modulesAccess'] {
  const allFalse: RolePermission['modulesAccess'] = {
    dashboard: true,
    esurat: false,
    stockOpname: false,
    barangDatang: false,
    penerimaManfaat: false,
    gizi: false,
    menuHarian: false,
    foodWaste: false,
    petugas: false,
    akuntan: false,
    purchaseOrder: false,
    portalSupplier: false,
    tugasDivisi: false,
    laporanDistribusi: false,
    bbm: false,
    masterData: false,
    documentTemplate: false,
    userManagement: false,
    dynamicMenu: false,
    activityLogs: false,
    settings: false,
    apiDocs: false,
  };

  if (role === 'Admin Penuh' || role === 'Super Admin') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      barangDatang: true,
      penerimaManfaat: true,
      gizi: true,
      menuHarian: true,
      foodWaste: true,
      petugas: true,
      akuntan: true,
      purchaseOrder: true,
      portalSupplier: true,
      tugasDivisi: true,
      laporanDistribusi: true,
      bbm: true,
      masterData: true,
      documentTemplate: true,
      userManagement: true,
      dynamicMenu: true,
      activityLogs: true,
      settings: true,
      apiDocs: true,
    };
  }

  if (role === 'Admin') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      barangDatang: true,
      penerimaManfaat: true,
      gizi: true,
      menuHarian: true,
      foodWaste: true,
      petugas: true,
      akuntan: true,
      purchaseOrder: true,
      portalSupplier: true,
      tugasDivisi: true,
      laporanDistribusi: true,
      bbm: true,
      masterData: true,
      documentTemplate: true,
      userManagement: true,
      activityLogs: true,
      apiDocs: true,
    };
  }

  if (role === 'Staff Kantor') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      barangDatang: true,
      penerimaManfaat: true,
      gizi: true,
      menuHarian: true,
      foodWaste: true,
      petugas: true,
      akuntan: true,
      purchaseOrder: true,
      portalSupplier: true,
      tugasDivisi: true,
      laporanDistribusi: true,
    };
  }

  if (role === 'Distribusi') {
    return {
      ...allFalse,
      dashboard: true,
      bbm: true,
      laporanDistribusi: true,
      tugasDivisi: true,
      menuHarian: true,
      foodWaste: true,
      petugas: true,
      portalSupplier: true,
    };
  }

  if (role === 'Supervisor') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      barangDatang: true,
      penerimaManfaat: true,
      gizi: true,
      menuHarian: true,
      foodWaste: true,
      petugas: true,
      purchaseOrder: true,
      portalSupplier: true,
      tugasDivisi: true,
      laporanDistribusi: true,
      bbm: true,
      masterData: true,
      activityLogs: true,
    };
  }

  if (role === 'Manager') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      barangDatang: true,
      penerimaManfaat: true,
      gizi: true,
      menuHarian: true,
      foodWaste: true,
      petugas: true,
      akuntan: true,
      purchaseOrder: true,
      portalSupplier: true,
      tugasDivisi: true,
      laporanDistribusi: true,
      bbm: true,
      masterData: true,
      documentTemplate: true,
      activityLogs: true,
      apiDocs: true,
    };
  }

  if (role === 'Operator') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      barangDatang: true,
      menuHarian: true,
      foodWaste: true,
      portalSupplier: true,
    };
  }

  if (role === 'Staff') {
    return {
      ...allFalse,
      dashboard: true,
      esurat: true,
      stockOpname: true,
      menuHarian: true,
      foodWaste: true,
      tugasDivisi: true,
      portalSupplier: true,
    };
  }

  return {
    ...allFalse,
    dashboard: true,
    portalSupplier: true,
  };
}

export function normalizeRolePermission(raw: Partial<RolePermission> & { role: UserRole }): RolePermission {
  const defaultMods = getDefaultModulesForRole(raw.role);
  const srcMods = (raw.modulesAccess || {}) as Partial<RolePermission['modulesAccess']>;

  const pickBool = (k: ModuleAccessKey): boolean => {
    const val = srcMods[k];
    if (typeof val === 'boolean') return val;
    return Boolean(defaultMods[k]);
  };

  const modulesAccess: RolePermission['modulesAccess'] = {
    dashboard: raw.role === 'Admin Penuh' ? true : pickBool('dashboard'),
    esurat: pickBool('esurat'),
    stockOpname: pickBool('stockOpname'),
    barangDatang: pickBool('barangDatang'),
    penerimaManfaat: pickBool('penerimaManfaat'),
    gizi: pickBool('gizi'),
    menuHarian: pickBool('menuHarian'),
    foodWaste: pickBool('foodWaste'),
    petugas: pickBool('petugas'),
    akuntan: pickBool('akuntan'),
    purchaseOrder: pickBool('purchaseOrder'),
    portalSupplier: pickBool('portalSupplier'),
    tugasDivisi: pickBool('tugasDivisi'),
    laporanDistribusi: pickBool('laporanDistribusi'),
    bbm: pickBool('bbm'),
    masterData: pickBool('masterData'),
    documentTemplate: pickBool('documentTemplate'),
    userManagement: raw.role === 'Admin Penuh' ? true : pickBool('userManagement'),
    dynamicMenu: pickBool('dynamicMenu'),
    activityLogs: pickBool('activityLogs'),
    settings: pickBool('settings'),
    apiDocs: pickBool('apiDocs'),
  };

  const srcActions = (raw.actions || {}) as Partial<RolePermission['actions']>;
  const isFullAdmin = raw.role === 'Admin Penuh' || raw.role === 'Super Admin';
  const actions: RolePermission['actions'] = {
    canCreate: isFullAdmin ? true : typeof srcActions.canCreate === 'boolean' ? srcActions.canCreate : true,
    canEdit: isFullAdmin ? true : typeof srcActions.canEdit === 'boolean' ? srcActions.canEdit : true,
    canDelete: isFullAdmin ? true : typeof srcActions.canDelete === 'boolean' ? srcActions.canDelete : false,
    canApprove: isFullAdmin ? true : typeof srcActions.canApprove === 'boolean' ? srcActions.canApprove : false,
    canExport: isFullAdmin ? true : typeof srcActions.canExport === 'boolean' ? srcActions.canExport : true,
  };

  return {
    role: raw.role,
    description: typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim()
      : `Hak akses untuk role ${raw.role}`,
    modulesAccess,
    actions,
  };
}

export function getRequiredModuleForPath(path: string): ModuleAccessKey | null {
  const clean = (path || '/').toLowerCase();
  if (clean === '/' || clean === '/dashboard') return 'dashboard';
  if (clean.startsWith('/docs')) return 'dashboard';
  if (clean.startsWith('/portal-supplier')) return 'portalSupplier';
  if (clean.startsWith('/akuntan/food-cost')) return 'akuntan';
  if (clean.startsWith('/akuntan')) return 'akuntan';
  if (clean.startsWith('/e-surat') || clean.startsWith('/esurat')) return 'esurat';
  if (clean.startsWith('/stock')) return 'stockOpname';
  if (clean.startsWith('/barang-datang')) return 'barangDatang';
  if (clean.startsWith('/penerima-manfaat')) return 'penerimaManfaat';
  if (
    clean.startsWith('/gizi') ||
    clean.startsWith('/master-menu') ||
    clean.startsWith('/siklus-menu') ||
    clean.startsWith('/food-cost') ||
    clean.startsWith('/organoleptik') ||
    clean.startsWith('/monitoring-suhu')
  ) {
    return 'gizi';
  }
  if (clean.startsWith('/menu-harian')) return 'menuHarian';
  if (clean.startsWith('/food-waste')) return 'foodWaste';
  if (clean.startsWith('/petugas') || clean.startsWith('/sdm') || clean.startsWith('/jadwal')) return 'petugas';
  if (clean.startsWith('/purchase-order') || clean === '/po') return 'purchaseOrder';
  if (clean.startsWith('/tugas-divisi')) return 'tugasDivisi';
  if (clean.startsWith('/laporan-distribusi') || clean.startsWith('/distribusi')) return 'laporanDistribusi';
  if (clean.startsWith('/bbm')) return 'bbm';
  if (clean.startsWith('/master-data') || clean.startsWith('/master/terpadu')) return 'masterData';
  if (clean.startsWith('/admin/document-template')) return 'documentTemplate';
  if (clean.startsWith('/admin/users') || clean.startsWith('/admin/roles')) return 'userManagement';
  if (clean.startsWith('/admin/menus')) return 'dynamicMenu';
  if (clean.startsWith('/admin/logs')) return 'activityLogs';
  if (clean.startsWith('/admin/settings')) return 'settings';
  if (clean.startsWith('/admin')) return 'userManagement';
  return null;
}

export function canRoleAccessPath(
  rolePermission: RolePermission | undefined | null,
  roleName: string | undefined | null,
  path: string
): boolean {
  const clean = (path || '/').toLowerCase();
  if (clean === '/' || clean === '/dashboard' || clean.startsWith('/docs')) {
    return true;
  }

  const normalized = rolePermission
    ? normalizeRolePermission(rolePermission)
    : roleName
      ? normalizeRolePermission({ role: roleName as UserRole })
      : null;

  if (!normalized) return false;

  const moduleKey = getRequiredModuleForPath(clean);
  if (!moduleKey) return true;

  if (clean.startsWith('/akuntan/food-cost')) {
    return Boolean(normalized.modulesAccess.akuntan || normalized.modulesAccess.gizi);
  }

  return Boolean(normalized.modulesAccess[moduleKey]);
}
