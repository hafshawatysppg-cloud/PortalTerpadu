/**
 * Central Enterprise Store & Memory DB
 * Provides mock relational datasets for Core DB, Shared DB, and Module DBs.
 */

import crypto from 'node:crypto';
import { 
  User, 
  RolePermission, 
  MenuItem, 
  MasterPegawai, 
  MasterDivisi, 
  MasterJabatan, 
  MasterGudang, 
  MasterKategori, 
  MasterInstansi, 
  SuratMasuk, 
  SuratKeluar, 
  Disposisi, 
  TemplateSurat, 
  MasterBarang, 
  StockMovement, 
  StockOpnameSession, 
  NotificationItem, 
  ActivityLog, 
  PortalSettings,
  MasterKendaraan,
  LaporanBbm,
  DivisiTaskRecord,
  WhatsAppDivisiSetting,
  TaskTemplate,
  TugasChecklistItem,
  BeneficiaryGroup,
  BeneficiaryLocation,
  DailyBeneficiaryRecord,
  BeneficiaryAuditLog,
  DailyBeneficiarySummary,
  MasterBahanPangan,
  MasterMenuResep,
  NutritionPlan,
  NutritionPlanItem,
  RABPlan,
  RABTarifConfig,
  RABKomposisiConfig,
  RABItemBahan,
  RABBiayaItem,
  RABAnalisisKelayakan,
  PurchaseOrderDocument,
  POItem,
  POSupplier,
  POShipTo,
  BarangDatang,
  JenisBarangDatang,
  MenuHarianRecord,
  DriverStaff,
  DistributionReport,
  MasterDocumentTemplateConfig,
  DEFAULT_MASTER_TEMPLATE_CONFIG,
  FoodWasteRecord,
  FoodWasteItem,
  Petugas,
  AbsensiWajahRecord,
  PengaturanLokasiSppg,
  SlipGajiHarian,
  RekapGajiHarianSummary,
  RekapAbsensiHarian,
  AbsensiPetugasItem,
  StatusAbsensi,
  BastDocument,
  BastStatus
} from '../../src/types';
import { generateUniquePetugasCode, isValidPetugasCode } from '../db';
import {
  resolveDivisiDistribusiName,
  resolvePengawasKeuanganName,
  resolveKepalaSppgName
} from '../../src/utils/divisiDistribusiHelper';
import { getDefaultJamKerjaByJabatan, isLegacyDefaultJamKerja } from '../../src/utils/jamKerjaHelper';
import { resolveJabatanAndDivisiFromMaster } from '../../src/utils/masterDivisiJabatanHelper';
import { normalizeRolePermission } from '../../src/utils/rolePermissions';

const runtimeJwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = runtimeJwtSecret;
}
export const JWT_SECRET = runtimeJwtSecret;

// --- INITIAL DATA STORE ---
export const initialUsers: User[] = [
  {
    id: 'USR-001',
    nama: 'Dr. H. Ahmad Pratama, M.Kom',
    username: 'superadmin',
    email: 'admin.portal@instansi.go.id',
    role: 'Admin Penuh',
    divisi: 'Teknologi Informasi & Komunikasi',
    jabatan: 'Kepala Pusat Data & Sistem Informasi',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    lastLogin: new Date().toISOString(),
    createdAt: '2026-01-01T08:00:00Z',
    emailVerified: true
  },
  {
    id: 'USR-001-USER',
    nama: 'Pengelola Dapur Hafshawaty',
    username: 'dapurhafshawaty',
    email: 'dapurhafshawaty@gmail.com',
    role: 'Admin Penuh',
    divisi: 'Direksi & Administrasi Utama',
    jabatan: 'Administrator Utama Portal',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    lastLogin: new Date().toISOString(),
    createdAt: '2026-01-01T08:00:00Z',
    emailVerified: true
  },
  {
    id: 'USR-009',
    nama: 'Siti Aminah, S.AP',
    username: 'staff_kantor',
    email: 'staff.kantor@instansi.go.id',
    role: 'Staff Kantor',
    divisi: 'Sekretariat & Operasional Kantor',
    jabatan: 'Staf Administrasi & Inventaris',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
    lastLogin: new Date(Date.now() - 1800000).toISOString(),
    createdAt: '2026-01-10T09:30:00Z',
    emailVerified: true
  },
  {
    id: 'USR-010',
    nama: 'Rudi Hermawan',
    username: 'distribusi_bbm',
    email: 'distribusi@instansi.go.id',
    role: 'Distribusi',
    divisi: 'Logistik & Armada Distribusi',
    jabatan: 'Koordinator Distribusi & BBM Kendaraan',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    lastLogin: new Date(Date.now() - 3600000).toISOString(),
    createdAt: '2026-01-12T10:00:00Z',
    emailVerified: true
  },
  {
    id: 'USR-002',
    nama: 'Siti Rahmawati, S.STP',
    username: 'admin',
    email: 'siti.rahmawati@instansi.go.id',
    role: 'Admin',
    divisi: 'Sekretariat / Tata Usaha',
    jabatan: 'Head of Administrative Services',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
    lastLogin: new Date(Date.now() - 3600000).toISOString(),
    createdAt: '2026-01-10T09:30:00Z',
    emailVerified: true
  },
  {
    id: 'USR-003',
    nama: 'Budi Santoso, S.E.',
    username: 'operator_surat',
    email: 'budi.santoso@instansi.go.id',
    role: 'Operator',
    divisi: 'Sekretariat / Tata Usaha',
    jabatan: 'Staf Registrasi e-Surat',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    lastLogin: new Date(Date.now() - 7200000).toISOString(),
    createdAt: '2026-01-15T11:00:00Z',
    emailVerified: true
  },
  {
    id: 'USR-004',
    nama: 'Ahmad Fauzi, S.T.',
    username: 'operator_stock',
    email: 'ahmad.fauzi@instansi.go.id',
    role: 'Operator',
    divisi: 'Logistik & Perlengkapan',
    jabatan: 'Staf Opname Gudang Central',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    lastLogin: new Date(Date.now() - 10800000).toISOString(),
    createdAt: '2026-01-18T08:15:00Z',
    emailVerified: true
  },
  {
    id: 'USR-005',
    nama: 'Drs. Bambang Hariyanto, M.Si',
    username: 'supervisor',
    email: 'bambang.hariyanto@instansi.go.id',
    role: 'Supervisor',
    divisi: 'Keuangan & Aset',
    jabatan: 'Kabid Pengawasan Aset',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150',
    lastLogin: new Date(Date.now() - 14400000).toISOString(),
    createdAt: '2026-02-01T10:00:00Z',
    emailVerified: true
  },
  {
    id: 'USR-006',
    nama: 'Rina Wijaya, S.E., M.M.',
    username: 'manager',
    email: 'rina.wijaya@instansi.go.id',
    role: 'Manager',
    divisi: 'Perencanaan & Evaluasi',
    jabatan: 'Manager Perencanaan Strategic',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    lastLogin: new Date(Date.now() - 86400000).toISOString(),
    createdAt: '2026-02-05T14:20:00Z',
    emailVerified: true
  },
  {
    id: 'USR-007',
    nama: 'Eko Prasetyo, S.Kom',
    username: 'staff',
    email: 'eko.prasetyo@instansi.go.id',
    role: 'Staff',
    divisi: 'Teknologi Informasi & Komunikasi',
    jabatan: 'Staf Support IT',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',
    lastLogin: new Date(Date.now() - 172800000).toISOString(),
    createdAt: '2026-02-10T09:00:00Z',
    emailVerified: true
  },
  {
    id: 'USR-008',
    nama: 'Maya Indah, S.Sos',
    username: 'viewer',
    email: 'maya.indah@instansi.go.id',
    role: 'Viewer',
    divisi: 'Hubungan Masyarakat',
    jabatan: 'Analis Publikasi Data',
    status: 'Aktif',
    password: 'password123',
    foto: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150',
    lastLogin: new Date(Date.now() - 259200000).toISOString(),
    createdAt: '2026-02-12T11:30:00Z',
    emailVerified: true
  }
];

export const initialRoles: RolePermission[] = ([
  {
    role: 'Admin Penuh',
    description: 'Akses penuh tanpa batas ke seluruh fitur aplikasi, master data, user management, dan cloud settings.',
    actions: { canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true }
  },
  {
    role: 'Staff Kantor',
    description: 'Mengakses modul operasional kantor SPPG, e-Surat, Gizi, Akuntan, Purchase Order, dan Stock Opname.',
    actions: { canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true }
  },
  {
    role: 'Distribusi',
    description: 'Mengakses Dashboard Utama, Laporan Distribusi, Tugas Divisi, dan Laporan BBM Kendaraan.',
    actions: { canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true }
  },
  {
    role: 'Super Admin',
    description: 'Akses penuh tanpa batas ke seluruh modul, master data, audit logs, dan konfigurasi portal.',
    actions: { canCreate: true, canEdit: true, canDelete: true, canApprove: true, canExport: true }
  },
  {
    role: 'Admin',
    description: 'Akses pengelolaan operasional, master data, e-Surat, dan Stock Opname.',
    actions: { canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true }
  },
  {
    role: 'Operator',
    description: 'Akses entri data surat masuk/keluar, transaksi stok masuk/keluar, dan kedatangan barang.',
    actions: { canCreate: true, canEdit: true, canDelete: false, canApprove: false, canExport: true }
  },
  {
    role: 'Supervisor',
    description: 'Pengawasan, verifikasi operasional, disposisi, dan persetujuan transaksi.',
    actions: { canCreate: true, canEdit: true, canDelete: false, canApprove: true, canExport: true }
  },
  {
    role: 'Manager',
    description: 'Akses laporan, persetujuan level tinggi, analisis aktivitas, dan dashboard eksekutif.',
    actions: { canCreate: false, canEdit: true, canDelete: false, canApprove: true, canExport: true }
  },
  {
    role: 'Staff',
    description: 'Menerima disposisi surat, mengajukan permintaan barang, dan melihat status dokumen.',
    actions: { canCreate: true, canEdit: false, canDelete: false, canApprove: false, canExport: false }
  },
  {
    role: 'Viewer',
    description: 'Hanya dapat melihat ringkasan dashboard dan laporan publik tanpa hak modifikasi.',
    actions: { canCreate: false, canEdit: false, canDelete: false, canApprove: false, canExport: true }
  }
] as Array<Partial<RolePermission> & { role: RolePermission['role'] }>).map(normalizeRolePermission);

export const initialMenus: MenuItem[] = [
  {
    id: 'MNU-001',
    title: 'Dashboard Utama',
    path: '/dashboard',
    icon: 'LayoutDashboard',
    color: '#3B82F6',
    order: 1,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-002',
    title: 'e-Surat Digital',
    path: '/esurat',
    icon: 'Mail',
    color: '#10B981',
    order: 2,
    targetModule: 'esurat',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff'],
    isActive: true
  },
  {
    id: 'MNU-003',
    title: 'Stock Opname',
    path: '/stock',
    icon: 'Boxes',
    color: '#F59E0B',
    order: 3,
    targetModule: 'stock',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff'],
    isActive: true
  },
  {
    id: 'MNU-003-DATANG',
    title: 'Input Kedatangan Barang',
    path: '/barang-datang',
    icon: 'PackagePlus',
    color: '#0284C7',
    order: 3.1,
    targetModule: 'barangDatang',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-BENEFICIARY',
    title: 'Penerima Manfaat',
    path: '/penerima-manfaat',
    icon: 'Users',
    color: '#059669',
    order: 3.5,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-GIZI',
    title: 'Gizi',
    path: '/gizi',
    icon: 'UtensilsCrossed',
    color: '#059669',
    order: 3.8,
    targetModule: 'gizi',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-MENU-HARIAN',
    title: 'Menu Harian',
    path: '/menu-harian',
    icon: 'Utensils',
    color: '#F59E0B',
    order: 3.85,
    targetModule: 'menuHarian',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-FOOD-WASTE',
    title: 'Food Waste',
    path: '/food-waste',
    icon: 'Trash2',
    color: '#EF4444',
    order: 3.86,
    targetModule: 'foodWaste',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-PETUGAS',
    title: 'Daftar Petugas',
    path: '/petugas',
    icon: 'Users',
    color: '#6366F1',
    order: 3.87,
    targetModule: 'petugas',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-PO',
    title: 'Purchase Order (PO) 5 Hari',
    path: '/purchase-order',
    icon: 'FileCheck',
    color: '#2563EB',
    order: 3.9,
    targetModule: 'po',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-SUPPLIER',
    title: 'Portal Supplier',
    path: '/portal-supplier',
    icon: 'Truck',
    color: '#059669',
    order: 3.95,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-TUGAS',
    title: 'Tugas Divisi',
    path: '/tugas-divisi',
    icon: 'ClipboardCheck',
    color: '#2563EB',
    order: 4,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-003-BBM',
    title: 'Laporan BBM Kendaraan',
    path: '/bbm/laporan',
    icon: 'Fuel',
    color: '#0284C7',
    order: 5,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Distribusi', 'Super Admin', 'Admin', 'Supervisor', 'Manager'],
    isActive: true
  },
  {
    id: 'MNU-003-DISTRIBUSI',
    title: 'Laporan Distribusi',
    path: '/laporan-distribusi',
    icon: 'Truck',
    color: '#2563EB',
    order: 4.5,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Staff Kantor', 'Distribusi', 'Super Admin', 'Admin', 'Operator', 'Supervisor', 'Manager', 'Staff', 'Viewer'],
    isActive: true
  },
  {
    id: 'MNU-004',
    title: 'Master Data Terpadu',
    path: '/master-data',
    icon: 'Database',
    color: '#8B5CF6',
    order: 5,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Super Admin', 'Admin', 'Supervisor', 'Manager'],
    isActive: true
  },
  {
    id: 'MNU-005',
    title: 'Manajemen Pengguna',
    path: '/admin/users',
    icon: 'Users',
    color: '#EC4899',
    order: 6,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Super Admin', 'Admin'],
    isActive: true
  },
  {
    id: 'MNU-006',
    title: 'Menu Dinamis',
    path: '/admin/menus',
    icon: 'Menu',
    color: '#06B6D4',
    order: 7,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Super Admin'],
    isActive: true
  },
  {
    id: 'MNU-007',
    title: 'Log Aktivitas Central',
    path: '/admin/logs',
    icon: 'FileText',
    color: '#64748B',
    order: 8,
    targetModule: 'portal',
    requiredRole: ['Admin Penuh', 'Super Admin', 'Admin', 'Supervisor', 'Manager'],
    isActive: true
  },
  {
    id: 'MNU-008',
    title: 'Dokumentasi REST API',
    path: '/docs/api',
    icon: 'Code2',
    color: '#14B8A6',
    order: 8,
    targetModule: 'portal',
    isActive: true
  },
  {
    id: 'MNU-009',
    title: 'Arsitektur Enterprise',
    path: '/docs/architecture',
    icon: 'BookOpen',
    color: '#6366F1',
    order: 9,
    targetModule: 'portal',
    isActive: true
  },
  {
    id: 'MNU-010',
    title: 'Pengaturan Portal',
    path: '/admin/settings',
    icon: 'Settings',
    color: '#EF4444',
    order: 10,
    targetModule: 'portal',
    requiredRole: ['Super Admin'],
    isActive: true
  }
];

export const initialPegawai: MasterPegawai[] = [
  { id: 'PEG-001', nip: '198504122010121001', nama: 'Dr. H. Ahmad Pratama, M.Kom', email: 'admin.portal@instansi.go.id', telepon: '081234567890', divisiId: 'DIV-001', divisiNama: 'Teknologi Informasi & Komunikasi', jabatanId: 'JAB-001', jabatanNama: 'Kepala Pusat Data & Sistem Informasi', status: 'Aktif' },
  { id: 'PEG-002', nip: '199002152015032002', nama: 'Siti Rahmawati, S.STP', email: 'siti.rahmawati@instansi.go.id', telepon: '081298765432', divisiId: 'DIV-002', divisiNama: 'Sekretariat / Tata Usaha', jabatanId: 'JAB-002', jabatanNama: 'Head of Administrative Services', status: 'Aktif' },
  { id: 'PEG-003', nip: '199208202018011003', nama: 'Budi Santoso, S.E.', email: 'budi.santoso@instansi.go.id', telepon: '081377889900', divisiId: 'DIV-003', divisiNama: 'Logistik & Perlengkapan', jabatanId: 'JAB-003', jabatanNama: 'Staf Opname Gudang Central', status: 'Aktif' },
  { id: 'PEG-004', nip: '198211052008041002', nama: 'Drs. Bambang Hariyanto, M.Si', email: 'bambang.hariyanto@instansi.go.id', telepon: '081122334455', divisiId: 'DIV-004', divisiNama: 'Keuangan & Aset', jabatanId: 'JAB-004', jabatanNama: 'Kabid Pengawasan Aset', status: 'Aktif' },
  { id: 'PEG-005', nip: '198806122012022001', nama: 'Rina Wijaya, S.E., M.M.', email: 'rina.wijaya@instansi.go.id', telepon: '081566778899', divisiId: 'DIV-005', divisiNama: 'Perencanaan & Evaluasi', jabatanId: 'JAB-005', jabatanNama: 'Manager Perencanaan Strategic', status: 'Aktif' }
];

export const initialDivisi: MasterDivisi[] = [
  { id: 'DIV-001', kode: 'TIK', nama: 'Teknologi Informasi & Komunikasi', kepalaDivisi: 'Dr. H. Ahmad Pratama, M.Kom', keterangan: 'Pengelola Infrastruktur IT, Server, & Aplikasi Enterprise' },
  { id: 'DIV-002', kode: 'TU', nama: 'Sekretariat / Tata Usaha', kepalaDivisi: 'Siti Rahmawati, S.STP', keterangan: 'Pengelola Persuratan, Arsip, & Administrasi Umum' },
  { id: 'DIV-003', kode: 'LOG', nama: 'Logistik & Perlengkapan', kepalaDivisi: 'Ahmad Fauzi, S.T.', keterangan: 'Pengelola Pergudangan, Aset, & Stock Opname' },
  { id: 'DIV-004', kode: 'KEU', nama: 'Keuangan & Aset', kepalaDivisi: 'Drs. Bambang Hariyanto, M.Si', keterangan: 'Pengelolaan Anggaran, Akuntansi, & Verifikasi Aset' },
  { id: 'DIV-005', kode: 'REN', nama: 'Perencanaan & Evaluasi', kepalaDivisi: 'Rina Wijaya, S.E., M.M.', keterangan: 'Perencanaan Program Kerja & Monitoring Kinerja' }
];

export const initialJabatan: MasterJabatan[] = [
  { id: 'JAB-001', kode: 'KAPUS', nama: 'Kepala Pusat Data & Sistem Informasi', deskripsi: 'Penanggung jawab sistem informasi dan integrasi data portal.' },
  { id: 'JAB-002', kode: 'HEAD-TU', nama: 'Head of Administrative Services', deskripsi: 'Koordinator layanan administrasi, tata usaha, dan persuratan.' },
  { id: 'JAB-003', kode: 'STAF-LOG', nama: 'Staf Opname Gudang Central', deskripsi: 'Pengelola stok gudang, penerimaan bahan, dan opname persediaan.' },
  { id: 'JAB-004', kode: 'KABID-ASET', nama: 'Kabid Pengawasan Aset', deskripsi: 'Pengawasan inventaris, barang datang, dan aset operasional.' },
  { id: 'JAB-005', kode: 'MGR-REN', nama: 'Manager Perencanaan Strategic', deskripsi: 'Perencanaan anggaran, RAB, dan evaluasi operasional program.' },
  { id: 'JAB-006', kode: 'KJM', nama: 'Kepala Juru Masak (Head Chef)', deskripsi: 'Memimpin proses pengolahan makanan dan standar mutu dapur.' },
  { id: 'JAB-007', kode: 'AJM', nama: 'Asisten Juru Masak', deskripsi: 'Membantu persiapan bahan dan proses memasak harian.' },
  { id: 'JAB-008', kode: 'PMS', nama: 'Petugas Pemorsian & Packing', deskripsi: 'Melakukan pemorsian ompreng sesuai kelompok sasaran penerima manfaat.' },
  { id: 'JAB-009', kode: 'DRV', nama: 'Driver Distribusi & Armada', deskripsi: 'Mengirimkan paket makanan ke sekolah/lembaga dan menjemput ompreng.' },
  { id: 'JAB-010', kode: 'SNT', nama: 'Petugas Cuci Ompreng & Sanitasi', deskripsi: 'Pencucian, sterilisasi ompreng, dan menjaga sanitasi ruang dapur.' },
  { id: 'JAB-011', kode: 'GIZI', nama: 'Ahli Gizi & Pengawas Mutu', deskripsi: 'Menyusun siklus menu, nilai gizi, CCP suhu, dan uji organoleptik.' },
  { id: 'JAB-012', kode: 'ADM-SPPG', nama: 'Tenaga Administrasi SPPG', deskripsi: 'Pelaporan administrasi, absensi, dan dokumentasi operasional SPPG.' }
];

export const initialGudang: MasterGudang[] = [
  { id: 'GDG-001', kode: 'GDG-CENTRAL', nama: 'Gudang Utama Central Enterprise', lokasi: 'Gedung A Lantai Dasar, Kompleks Perkantoran Pusat', penanggungJawab: 'Budi Santoso, S.E.', status: 'Aktif' },
  { id: 'GDG-002', kode: 'GDG-ATK', nama: 'Gudang ATK & Cetakan', lokasi: 'Gedung B Ruang 102', penanggungJawab: 'Dewi Lestari, A.Md', status: 'Aktif' },
  { id: 'GDG-003', kode: 'GDG-IT', nama: 'Gudang Perangkat Hardware TIK', lokasi: 'Gedung Server Lantai 2', penanggungJawab: 'Ahmad Pratama, M.Kom', status: 'Aktif' }
];

export const initialKategori: MasterKategori[] = [
  { id: 'KAT-001', kode: 'BAHAN_BAKU', nama: 'Bahan Baku', deskripsi: 'Semua jenis bahan baku makanan, bumbu, dan konsumsi dapur' },
  { id: 'KAT-002', kode: 'OPERASIONAL', nama: 'Operasional', deskripsi: 'Perlengkapan operasional, peralatan, ATK, dan kebersihan' }
];

export const initialInstansi: MasterInstansi[] = [
  { id: 'INS-001', kode: 'KEMENKEU', nama: 'Kementerian Keuangan Republik Indonesia', alamat: 'Jl. Dr. Wahidin Raya No.1, Jakarta Pusat', telepon: '021-3841000', email: 'humas@kemenkeu.go.id', kontakPerson: 'Bapak Sugeng S.' },
  { id: 'INS-002', kode: 'BKN', nama: 'Badan Kepegawaian Negara', alamat: 'Jl. Mayor Jendral Sutoyo No.12, Cililitan, Jakarta Timur', telepon: '021-80882815', email: 'info@bkn.go.id', kontakPerson: 'Ibu Ratna M.' },
  { id: 'INS-003', kode: 'PEMPROV', nama: 'Pemerintah Provinsi DKI Jakarta', alamat: 'Jl. Medan Merdeka Selatan No.8-9, Jakarta Pusat', telepon: '021-3822222', email: 'sekretariat@jakarta.go.id', kontakPerson: 'Drs. Hendra W.' }
];

// --- e-Surat Sample Data ---
export const initialSuratMasuk: SuratMasuk[] = [
  {
    id: 'SM-2026-001',
    nomorSurat: '102/KEMENKEU/07/2026',
    nomorAgenda: 'AGD-2026-089',
    pengirim: 'Kementerian Keuangan Republik Indonesia',
    perihal: 'Undangan Koordinasi Penganggaran & Sinkronisasi Sistem Informasi Terpadu',
    tanggalSurat: '2026-07-25',
    tanggalTerima: '2026-07-28',
    sifat: 'Penting',
    status: 'Proses Disposisi',
    ringkasan: 'Permohonan kehadiran pada Rapat Koordinasi Nasional Integrasi Layanan Digital.',
    fileUrl: '/docs/surat-undangan-kemenkeu.pdf',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFIED-SM-2026-001'
  },
  {
    id: 'SM-2026-002',
    nomorSurat: '450/BKN/SEC/2026',
    nomorAgenda: 'AGD-2026-090',
    pengirim: 'Badan Kepegawaian Negara',
    perihal: 'Pemberitahuan Audit Kepatuhan Data Pegawai Enterprise',
    tanggalSurat: '2026-07-27',
    tanggalTerima: '2026-07-29',
    sifat: 'Biasa',
    status: 'Baru',
    ringkasan: 'Pelaksanaan sinkronisasi Master Data Pegawai periode Semester II.',
    fileUrl: '/docs/surat-bkn-audit.pdf',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFIED-SM-2026-002'
  },
  {
    id: 'SM-2026-003',
    nomorSurat: '088/PEMPROV/DKI/2026',
    nomorAgenda: 'AGD-2026-085',
    pengirim: 'Pemerintah Provinsi DKI Jakarta',
    perihal: 'Kerjasama Layanan Publik & Pertukaran Data Antar Moda',
    tanggalSurat: '2026-07-20',
    tanggalTerima: '2026-07-21',
    sifat: 'Sangat Rahasia',
    status: 'Diarsipkan',
    ringkasan: 'Kesepakatan bersama integrasi API Gateway antar instansi.',
    fileUrl: '/docs/mou-dki.pdf',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFIED-SM-2026-003'
  }
];

export const initialSuratKeluar: SuratKeluar[] = [
  {
    id: 'SK-2026-001',
    nomorSurat: '005/PORTAL-TIK/SK/VII/2026',
    tujuan: 'Kementerian Keuangan Republik Indonesia',
    perihal: 'Konfirmasi Kehadiran & Penyampaian Laporan Kesiapan Portal Terpadu',
    tanggalSurat: '2026-07-29',
    pembuat: 'Siti Rahmawati, S.STP',
    statusApproval: 'Disetujui',
    approver: 'Dr. H. Ahmad Pratama, M.Kom',
    templateId: 'TMP-001',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFIED-SK-2026-001',
    fileUrl: '/docs/sk-005-kemenkeu.pdf'
  },
  {
    id: 'SK-2026-002',
    nomorSurat: '006/PORTAL-LOG/SK/VII/2026',
    tujuan: 'PT Nusa Logistics Enterprise',
    perihal: 'Permohonan Pengadaan Barang & Stock Refill Gudang Central',
    tanggalSurat: '2026-07-30',
    pembuat: 'Budi Santoso, S.E.',
    statusApproval: 'Menunggu Approval',
    approver: 'Drs. Bambang Hariyanto, M.Si',
    templateId: 'TMP-002',
    qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=VERIFIED-SK-2026-002'
  }
];

export const initialDisposisi: Disposisi[] = [
  {
    id: 'DSP-001',
    suratMasukId: 'SM-2026-001',
    nomorSurat: '102/KEMENKEU/07/2026',
    pengirimDisposisi: 'Dr. H. Ahmad Pratama, M.Kom (Kepala Pusat)',
    penerimaDisposisi: 'Sekretariat / Tata Usaha & Divisi TIK',
    instruksi: 'Harap siapkan materi presentasi arsitektur SSO dan API Gateway sebelum rapat tgl 5 Agustus.',
    sifat: 'Segera',
    batasWaktu: '2026-08-03',
    status: 'Dalam Proses',
    catatanPenerima: 'Materi sedang disusun oleh tim pengembangan.',
    tanggalDisposisi: '2026-07-28 14:00'
  }
];

export const initialTemplateSurat: TemplateSurat[] = [
  {
    id: 'TMP-001',
    nama: 'Surat Undangan / Konfirmasi Resmi',
    kategori: 'Surat Keluar Dinamis',
    formatNomor: '{URUT}/PORTAL-{DIVISI}/SK/{BULAN-ROMAWI}/{TAHUN}',
    isiHeader: 'PORTAL ADMINISTRASI TERPADU ENTERPRISE\nSEKRETARIAT UTAMA PUSAT DATA',
    isiBody: 'Dengan hormat, sehubungan dengan {PERIHAL}, kami menyampaikan konfirmasi kehadiran tim...',
    isiFooter: 'Demikian disampaikan, atas perhatian dan kerjasamanya diucapkan terima kasih.'
  },
  {
    id: 'TMP-002',
    nama: 'Surat Permohonan Pengadaan & Stock Refill',
    kategori: 'Logistik',
    formatNomor: '{URUT}/PORTAL-LOG/SK/{BULAN-ROMAWI}/{TAHUN}',
    isiHeader: 'DIVISI LOGISTIK & PERLENGKAPAN GUDANG CENTRAL',
    isiBody: 'Guna menunjang operasional, bersama ini kami mengajukan permohonan pengadaan barang...',
    isiFooter: 'Mengetahui, Kepala Pusat Data & Sistem Informasi.'
  }
];

// --- Stock Opname Sample Data ---
export const initialMasterBarang: MasterBarang[] = [
  { id: 'BRG-001', kodeBarang: 'BRG-ATK-001', namaBarang: 'Kertas HVS A4 80gsm PaperOne (Box)', kategoriId: 'KAT-002', kategoriNama: 'Operasional', gudangId: 'GDG-002', gudangNama: 'Gudang ATK & Cetakan', satuan: 'Box', stokMinimal: 15, stokSekarang: 42, hargaSatuan: 225000, barcode: '8991001200301', qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BRG-ATK-001' },
  { id: 'BRG-002', kodeBarang: 'BRG-IT-002', namaBarang: 'Laptop Enterprise Intel i7 16GB RAM 512GB SSD', kategoriId: 'KAT-002', kategoriNama: 'Operasional', gudangId: 'GDG-003', gudangNama: 'Gudang Perangkat Hardware TIK', satuan: 'Unit', stokMinimal: 5, stokSekarang: 18, hargaSatuan: 16500000, barcode: '8991001200402', qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BRG-IT-002' },
  { id: 'BRG-003', kodeBarang: 'BRG-IT-003', namaBarang: 'Barcode & QR Scanner Wireless Wireless 2D', kategoriId: 'KAT-002', kategoriNama: 'Operasional', gudangId: 'GDG-001', gudangNama: 'Gudang Utama Central Enterprise', satuan: 'Unit', stokMinimal: 4, stokSekarang: 3, hargaSatuan: 1250000, barcode: '8991001200503', qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BRG-IT-003' },
  { id: 'BRG-004', kodeBarang: 'BRG-CTK-004', namaBarang: 'Map Stopmap Folio Ber-Kop Instansi (Pack 50)', kategoriId: 'KAT-002', kategoriNama: 'Operasional', gudangId: 'GDG-002', gudangNama: 'Gudang ATK & Cetakan', satuan: 'Pack', stokMinimal: 20, stokSekarang: 85, hargaSatuan: 85000, barcode: '8991001200604', qrCodeUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BRG-CTK-004' }
];

export const initialStockMovements: StockMovement[] = [
  { id: 'MOV-001', jenis: 'Masuk', barangId: 'BRG-001', kodeBarang: 'BRG-ATK-001', namaBarang: 'Kertas HVS A4 80gsm PaperOne (Box)', jumlah: 20, gudangId: 'GDG-002', gudangNama: 'Gudang ATK & Cetakan', referensiNota: 'PO-LOG-2026-088', keterangan: 'Pengadaan Rutin Triwulan III', tanggal: '2026-07-28 10:00', petugas: 'Budi Santoso, S.E.' },
  { id: 'MOV-002', jenis: 'Keluar', barangId: 'BRG-002', kodeBarang: 'BRG-IT-002', namaBarang: 'Laptop Enterprise Intel i7 16GB RAM 512GB SSD', jumlah: 2, gudangId: 'GDG-003', gudangNama: 'Gudang Perangkat Hardware TIK', referensiNota: 'REQ-TIK-2026-012', keterangan: 'Penyerahan Laptop Kerja Pegawai Baru', tanggal: '2026-07-29 14:30', petugas: 'Ahmad Pratama, M.Kom' }
];

export const initialStockOpnameSessions: StockOpnameSession[] = [
  {
    id: 'SOP-2026-001',
    kodeOpname: 'SOP-JULI-2026-GDG1',
    tanggal: '2026-07-31',
    gudangId: 'GDG-001',
    gudangNama: 'Gudang Utama Central Enterprise',
    petugas: 'Budi Santoso, S.E. & Team Audit',
    status: 'Sedang Berjalan',
    items: [
      { barangId: 'BRG-003', kodeBarang: 'BRG-IT-003', namaBarang: 'Barcode & QR Scanner Wireless Wireless 2D', stokSistem: 4, stokFisik: 3, selisih: -1, catatan: '1 unit sedang dipinjam divisi TIK tanpa nota' }
    ],
    catatanGeneral: 'Opname rutin bulanan area gudang central.'
  }
];

// --- Central Notifications & Logs ---
export const initialNotifications: NotificationItem[] = [
  { id: 'NTF-001', modul: 'e-Surat', judul: 'Surat Masuk Baru Received', pesan: 'Surat Masuk 102/KEMENKEU/07/2026 perlu tindak lanjut disposisi.', tipe: 'info', isRead: false, createdAt: '2026-07-31 09:15', linkUrl: '/esurat' },
  { id: 'NTF-002', modul: 'Stock Opname', judul: 'Peringatan Stok Minimal!', pesan: 'Barang "Barcode & QR Scanner Wireless Wireless 2D" berada di bawah batas stok minimal (3/4 unit).', tipe: 'warning', isRead: false, createdAt: '2026-07-31 10:30', linkUrl: '/stock' },
  { id: 'NTF-003', modul: 'e-Surat', judul: 'Approval Surat Keluar', pesan: 'Surat Keluar 005/PORTAL-TIK/SK/VII/2026 telah disetujui oleh Kepala Pusat.', tipe: 'success', isRead: true, createdAt: '2026-07-30 16:00', linkUrl: '/esurat' },
  { id: 'NTF-004', modul: 'Stock Opname', judul: 'Stock Opname Selesai', pesan: 'Sesi Stock Opname SOP-JULI-2026-GDG1 berhasil dicatat.', tipe: 'info', isRead: true, createdAt: '2026-07-29 11:20', linkUrl: '/stock' }
];

export const initialActivityLogs: ActivityLog[] = [
  { id: 'LOG-001', userId: 'USR-001', namaUser: 'Dr. H. Ahmad Pratama, M.Kom', modul: 'SSO & Auth', aktivitas: 'User Login Single Sign-On', detail: 'Login berhasil via SSO Portal Gateway', tanggal: '2026-07-31', jam: '08:00:12', browser: 'Chrome 126.0 (Windows 11)', ipAddress: '10.240.1.45', status: 'Sukses' },
  { id: 'LOG-002', userId: 'USR-002', namaUser: 'Siti Rahmawati, S.STP', modul: 'e-Surat Digital', aktivitas: 'Proses Disposisi Surat', detail: 'Meneruskan Surat Masuk 102/KEMENKEU/07/2026 ke TIK', tanggal: '2026-07-31', jam: '09:20:05', browser: 'Firefox 127.0 (macOS)', ipAddress: '10.240.1.88', status: 'Sukses' },
  { id: 'LOG-003', userId: 'USR-003', namaUser: 'Budi Santoso, S.E.', modul: 'Stock Opname', aktivitas: 'Input Stock Opname Physical', detail: 'Mencatat hasil hitung fisik BRG-IT-003 selisih -1 unit', tanggal: '2026-07-31', jam: '10:35:40', browser: 'Edge 125.0 (Windows 11)', ipAddress: '10.240.2.12', status: 'Sukses' },
  { id: 'LOG-004', userId: 'USR-001', namaUser: 'Dr. H. Ahmad Pratama, M.Kom', modul: 'Master Data', aktivitas: 'Update Master Gudang', detail: 'Mengubah penanggung jawab Gudang Central', tanggal: '2026-07-30', jam: '15:10:00', browser: 'Chrome 126.0 (Windows 11)', ipAddress: '10.240.1.45', status: 'Sukses' }
];

export const initialSettings: PortalSettings = {
  namaPortal: 'Portal Administrasi Terpadu',
  deskripsi: 'Single Entry Point Enterprise & Module Integration Gateway (e-Surat & Stock Opname)',
  logoUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100',
  theme: 'light',
  primaryColor: '#2563EB',
  smtpHost: 'smtp.instansi.go.id',
  smtpPort: 587,
  smtpUser: 'notifications@instansi.go.id',
  maintenanceMode: false,
  sessionTimeoutMinutes: 120,
  rateLimitPerMin: 100
};

// --- Initial Master Kendaraan & Laporan BBM ---
export const initialKendaraan: MasterKendaraan[] = [
  {
    id: 'KND-001',
    namaKendaraan: 'Mobil Operasional Avanza',
    platNomor: 'B 1234 RFS',
    jenisKendaraan: 'Mobil Operasional',
    standarKmLiter: 12,
    status: 'Aktif'
  },
  {
    id: 'KND-002',
    namaKendaraan: 'Mobil Box Isuzu Traga',
    platNomor: 'B 9876 POS',
    jenisKendaraan: 'Mobil Box',
    standarKmLiter: 9,
    status: 'Aktif'
  },
  {
    id: 'KND-003',
    namaKendaraan: 'Motor Operasional Honda Beat',
    platNomor: 'B 3456 TIK',
    jenisKendaraan: 'Motor',
    standarKmLiter: 40,
    status: 'Aktif'
  },
  {
    id: 'KND-004',
    namaKendaraan: 'Ambulance Hino Dutro',
    platNomor: 'B 7788 SPP',
    jenisKendaraan: 'Ambulance',
    standarKmLiter: 8,
    status: 'Aktif'
  },
  {
    id: 'KND-005',
    namaKendaraan: 'Bus Jemputan Staf Isuzu',
    platNomor: 'B 1122 SPP',
    jenisKendaraan: 'Bus',
    standarKmLiter: 7,
    status: 'Aktif'
  }
];

export const initialLaporanBbm: LaporanBbm[] = [
  {
    id: 'BBM-202608-001',
    tanggalPembelian: '2026-08-01',
    kendaraanId: 'KND-001',
    kendaraanNama: 'Mobil Operasional Avanza',
    platNomor: 'B 1234 RFS',
    jenisBbm: 'Pertamax',
    kmAwal: 42100,
    kmAkhir: 42520,
    jarakTempuh: 420,
    hargaBbm: 451500,
    jumlahLiter: 35.0,
    kmLiterAktual: 12.0,
    standarKmLiter: 12,
    statusPemakaian: 'Normal',
    uploadStruk: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
    statusStruk: 'Ter-upload',
    keterangan: 'Pemakaian Wajar',
    userInput: 'Ahmad Fauzi, S.T.',
    timestamp: '2026-08-01T09:15:00.000Z'
  },
  {
    id: 'BBM-202608-002',
    tanggalPembelian: '2026-08-02',
    kendaraanId: 'KND-002',
    kendaraanNama: 'Mobil Box Isuzu Traga',
    platNomor: 'B 9876 POS',
    jenisBbm: 'Solar',
    kmAwal: 85300,
    kmAkhir: 85660,
    jarakTempuh: 360,
    hargaBbm: 306000,
    jumlahLiter: 45.0,
    kmLiterAktual: 8.0,
    standarKmLiter: 9,
    statusPemakaian: 'Tidak Normal',
    uploadStruk: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
    statusStruk: 'Ter-upload',
    keterangan: 'Boros',
    userInput: 'Budi Santoso, S.E.',
    timestamp: '2026-08-02T10:30:00.000Z'
  },
  {
    id: 'BBM-202608-003',
    tanggalPembelian: '2026-08-02',
    kendaraanId: 'KND-003',
    kendaraanNama: 'Motor Operasional Honda Beat',
    platNomor: 'B 3456 TIK',
    jenisBbm: 'Pertalite',
    kmAwal: 12400,
    kmAkhir: 12568,
    jarakTempuh: 168,
    hargaBbm: 42000,
    jumlahLiter: 4.0,
    kmLiterAktual: 42.0,
    standarKmLiter: 40,
    statusPemakaian: 'Normal',
    uploadStruk: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
    statusStruk: 'Ter-upload',
    keterangan: 'Pemakaian Wajar',
    userInput: 'Eko Prasetyo, S.Kom',
    timestamp: '2026-08-02T14:10:00.000Z'
  },
  {
    id: 'BBM-202607-001',
    tanggalPembelian: '2026-07-28',
    kendaraanId: 'KND-001',
    kendaraanNama: 'Mobil Operasional Avanza',
    platNomor: 'B 1234 RFS',
    jenisBbm: 'Pertamax',
    kmAwal: 41650,
    kmAkhir: 42100,
    jarakTempuh: 450,
    hargaBbm: 470850,
    jumlahLiter: 36.5,
    kmLiterAktual: 12.33,
    standarKmLiter: 12,
    statusPemakaian: 'Normal',
    uploadStruk: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
    statusStruk: 'Ter-upload',
    keterangan: 'Pemakaian Wajar',
    userInput: 'Ahmad Fauzi, S.T.',
    timestamp: '2026-07-28T16:20:00.000Z'
  },
  {
    id: 'BBM-202607-002',
    tanggalPembelian: '2026-07-25',
    kendaraanId: 'KND-004',
    kendaraanNama: 'Ambulance Hino Dutro',
    platNomor: 'B 7788 SPP',
    jenisBbm: 'Pertamina Dex',
    kmAwal: 31200,
    kmAkhir: 31520,
    jarakTempuh: 320,
    hargaBbm: 634200,
    jumlahLiter: 42.0,
    kmLiterAktual: 7.62,
    standarKmLiter: 8,
    statusPemakaian: 'Tidak Normal',
    uploadStruk: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
    statusStruk: 'Ter-upload',
    keterangan: 'Boros',
    userInput: 'Dr. H. Ahmad Pratama, M.Kom',
    timestamp: '2026-07-25T11:45:00.000Z'
  },
  {
    id: 'BBM-202607-003',
    tanggalPembelian: '2026-07-20',
    kendaraanId: 'KND-005',
    kendaraanNama: 'Bus Jemputan Staf Isuzu',
    platNomor: 'B 1122 SPP',
    jenisBbm: 'Solar',
    kmAwal: 98100,
    kmAkhir: 98520,
    jarakTempuh: 420,
    hargaBbm: 394400,
    jumlahLiter: 58.0,
    kmLiterAktual: 7.24,
    standarKmLiter: 7,
    statusPemakaian: 'Normal',
    uploadStruk: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400',
    statusStruk: 'Ter-upload',
    keterangan: 'Pemakaian Wajar',
    userInput: 'Budi Santoso, S.E.',
    timestamp: '2026-07-20T08:00:00.000Z'
  }
];

export const initialDrivers: DriverStaff[] = [];

export const initialDistributionReports: DistributionReport[] = [
  {
    id: 'DST-20260914-001',
    tanggal: new Date().toISOString().split('T')[0],
    driverId: 'DRV-001',
    driverNama: 'Joko Susilo',
    driverFoto: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=300',
    driverKendaraan: 'Armada Box A - L300 Pendingin (N 8412 PQ)',
    instansiId: 'LOC-001',
    namaInstansi: 'SD Zainul Hasan Genggong',
    jumlahPenerimaManfaat: 409,
    jamPengiriman: '07:30',
    jamPenjemputan: '11:30',
    dokPengiriman: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=500',
    dokPenjemputan: 'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?w=500',
    status: 'Selesai',
    catatan: 'Pengiriman tepat waktu, ompreng bersih dan diserahkan ke Pihak Sekolah.',
    createdBy: 'Joko Susilo',
    createdAt: new Date().toISOString()
  },
  {
    id: 'DST-20260914-002',
    tanggal: new Date().toISOString().split('T')[0],
    driverId: 'DRV-002',
    driverNama: 'Bambang Supriadi',
    driverFoto: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300',
    driverKendaraan: 'Armada Box B - Grand Max (N 1982 WX)',
    instansiId: 'LOC-002',
    namaInstansi: 'MA Model Hafshawaty',
    jumlahPenerimaManfaat: 243,
    jamPengiriman: '08:00',
    jamPenjemputan: '12:00',
    dokPengiriman: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=500',
    dokPenjemputan: 'https://images.unsplash.com/photo-1580674684081-7617fbf3d745?w=500',
    status: 'Selesai',
    catatan: 'Selesai didistribusikan ke OSIS MA Model.',
    createdBy: 'Bambang Supriadi',
    createdAt: new Date().toISOString()
  }
];

export const initialWaDivisiSettings: WhatsAppDivisiSetting[] = [
  { divisiId: 'persiapan', divisiNama: 'Divisi Persiapan', nomorWa: '6281234567891', namaKontak: 'Budi Santoso (Persiapan)' },
  { divisiId: 'pengolahan', divisiNama: 'Divisi Pengolahan', nomorWa: '6281234567892', namaKontak: 'Siti Nurhaliza (Chef Dapur)' },
  { divisiId: 'pemorsian', divisiNama: 'Divisi Pemorsian', nomorWa: '6281234567893', namaKontak: 'Ahmad Yani (Pemorsian)' },
  { divisiId: 'distribusi', divisiNama: 'Divisi Distribusi', nomorWa: '6281234567894', namaKontak: 'Rudi Hermawan (Kurir/Distribusi)' },
  { divisiId: 'cuci_ompreng', divisiNama: 'Divisi Cuci Ompreng', nomorWa: '6281234567895', namaKontak: 'Dewi Sartika (Sanitasi Ompreng)' },
];

export const initialTaskTemplates: TaskTemplate[] = [
  {
    id: 'TPL-001',
    divisiId: 'persiapan',
    divisiNama: 'Divisi Persiapan',
    judulTemplate: 'Checklist Standar Persiapan Dapur SPPG',
    checklists: [
      'Pemeriksaan bahan baku',
      'Pemeriksaan kualitas sayur',
      'Pemeriksaan kualitas lauk',
      'Menimbang bahan',
      'Menyiapkan alat',
      'Membersihkan area persiapan',
      'Menyiapkan bumbu',
      'Menyiapkan bahan sesuai menu',
      'Pemeriksaan kebersihan personel',
      'Checklist selesai'
    ]
  },
  {
    id: 'TPL-002',
    divisiId: 'pengolahan',
    divisiNama: 'Divisi Pengolahan',
    judulTemplate: 'Checklist Standar Pengolahan/Memasak SPPG',
    checklists: [
      'Memasak nasi',
      'Memasak lauk',
      'Memasak sayur',
      'Memasak buah jika diperlukan',
      'Pemeriksaan suhu makanan',
      'Pemeriksaan kematangan',
      'Pemeriksaan rasa',
      'Pemeriksaan sanitasi',
      'Checklist selesai'
    ]
  },
  {
    id: 'TPL-003',
    divisiId: 'pemorsian',
    divisiNama: 'Divisi Pemorsian',
    judulTemplate: 'Checklist Standar Pemorsian Ompreng SPPG',
    checklists: [
      'Menyiapkan ompreng',
      'Pemeriksaan ompreng',
      'Pemorsian nasi',
      'Pemorsian lauk',
      'Pemorsian sayur',
      'Pemorsian buah',
      'Pemeriksaan berat porsi',
      'Pemeriksaan kualitas',
      'Menutup ompreng',
      'Checklist selesai'
    ]
  },
  {
    id: 'TPL-004',
    divisiId: 'distribusi',
    divisiNama: 'Divisi Distribusi',
    judulTemplate: 'Checklist Standar Distribusi SPPG',
    checklists: [
      'Pemeriksaan jumlah ompreng',
      'Pemeriksaan kendaraan',
      'Loading kendaraan',
      'Pemeriksaan rute',
      'Pengiriman',
      'Dokumentasi',
      'Serah terima',
      'Konfirmasi penerimaan',
      'Checklist selesai'
    ]
  },
  {
    id: 'TPL-005',
    divisiId: 'cuci_ompreng',
    divisiNama: 'Divisi Cuci Ompreng',
    judulTemplate: 'Checklist Standar Sanitasi & Cuci Ompreng SPPG',
    checklists: [
      'Penerimaan ompreng',
      'Sortir ompreng',
      'Pencucian pertama',
      'Pencucian kedua',
      'Sanitasi',
      'Pengeringan',
      'Penyimpanan',
      'Pemeriksaan akhir',
      'Checklist selesai'
    ]
  }
];

export function createDefaultTasksForDateAndDivisi(tanggal: string, divisiId: TaskTemplate['divisiId']): DivisiTaskRecord {
  const template = initialTaskTemplates.find(t => t.divisiId === divisiId);
  const checklistTexts = template ? template.checklists : [];

  const checklists: TugasChecklistItem[] = checklistTexts.map((text, idx) => ({
    id: `CHK-${divisiId}-${idx + 1}`,
    text,
    completed: idx < 3, // demo first 3 items completed
    jamMulai: idx < 3 ? '06:00' : undefined,
    jamSelesai: idx < 3 ? '07:00' : undefined,
    namaPetugas: idx < 3 ? 'Staf Dapur Operasional' : undefined,
    catatan: idx === 0 ? 'Kondisi bahan segar & lengkap.' : undefined,
    status: idx < 3 ? 'Selesai' : (idx === 3 ? 'Sedang Dikerjakan' : 'Belum Dikerjakan')
  }));

  const defaultPenanggungJawab: Record<string, string> = {
    persiapan: 'Budi Santoso, S.ST',
    pengolahan: 'Chef Hendra Wijaya',
    pemorsian: 'Siti Rahmawati',
    distribusi: 'Rudi Hermawan',
    cuci_ompreng: 'Dewi Sartika'
  };

  const defaultDivisiNama: Record<string, string> = {
    persiapan: 'Divisi Persiapan',
    pengolahan: 'Divisi Pengolahan',
    pemorsian: 'Divisi Pemorsian',
    distribusi: 'Divisi Distribusi',
    cuci_ompreng: 'Divisi Cuci Ompreng'
  };

  return {
    id: `TASK-${tanggal}-${divisiId}`,
    tanggal,
    divisiId,
    divisiNama: defaultDivisiNama[divisiId] || divisiId,
    penanggungJawab: defaultPenanggungJawab[divisiId] || 'Penanggung Jawab Divisi',
    shift: 'Shift 1 (Pagi)',
    statusProduksi: 'Proses Memasak',
    jumlahProduksi: 2500,
    keterangan: 'Pemeriksaan & pelaksanaan operasional rutin divisi.',
    menuHarian: 'Nasi, Ayam Goreng Lengkuas, Sayur Sop Bening, Pisang Ambon',
    checklists,
    updatedAt: new Date().toISOString(),
    createdBy: 'System Default'
  };
}

// --- INITIAL BENEFICIARY DATASETS ---
export const initialBeneficiaryGroups: BeneficiaryGroup[] = [
  { id: 'GRP-001', nama: 'PAUD / TK', kategoriUtama: 'Siswa', kategoriLembaga: 'PAUD / TK / RA', klasifikasiPorsi: 'Porsi Kecil', deskripsi: 'Kelompok Anak Usia Dini & Taman Kanak-kanak', urutan: 1, status: 'Aktif' },
  { id: 'GRP-002', nama: 'SD (Kelas 1-3)', kategoriUtama: 'Siswa', kategoriLembaga: 'SD / MI', klasifikasiPorsi: 'Porsi Kecil', deskripsi: 'Kelompok Siswa Sekolah Dasar Kelas Rendah', urutan: 2, status: 'Aktif' },
  { id: 'GRP-003', nama: 'SD (Kelas 4-6)', kategoriUtama: 'Siswa', kategoriLembaga: 'SD / MI', klasifikasiPorsi: 'Porsi Besar', deskripsi: 'Kelompok Siswa Sekolah Dasar Kelas Tinggi', urutan: 3, status: 'Aktif' },
  { id: 'GRP-004', nama: 'SMP / MTs', kategoriUtama: 'Siswa', kategoriLembaga: 'SMP / MTs', klasifikasiPorsi: 'Porsi Besar', deskripsi: 'Kelompok Siswa Sekolah Menengah Pertama', urutan: 4, status: 'Aktif' },
  { id: 'GRP-005', nama: 'SMA / MA', kategoriUtama: 'Siswa', kategoriLembaga: 'SMA / SMK / MA', klasifikasiPorsi: 'Porsi Besar', deskripsi: 'Kelompok Siswa Sekolah Menengah Atas / Madrasah Aliyah', urutan: 5, status: 'Aktif' },
  { id: 'GRP-006', nama: 'BALITA', kategoriUtama: 'Balita', kategoriLembaga: 'Balita / Posyandu', klasifikasiPorsi: 'Balita', deskripsi: 'Kelompok Anak Balita Pemenuhan Gizi', urutan: 6, status: 'Aktif' },
  { id: 'GRP-007', nama: 'IBU HAMIL & MENYUSUI', kategoriUtama: 'Ibu Hamil', kategoriLembaga: 'Bumil & Busui', klasifikasiPorsi: 'Bumil & Busui', deskripsi: 'Kelompok Ibu Hamil & Ibu Menyusui Penerima Nutrisi', urutan: 7, status: 'Aktif' },
  { id: 'GRP-008', nama: 'GURU / STAF', kategoriUtama: 'Guru / Staf', kategoriLembaga: 'Lainnya', klasifikasiPorsi: 'Porsi Besar', deskripsi: 'Kelompok Guru dan Staf Tenaga Pendidik', urutan: 8, status: 'Aktif' }
];

export const initialBeneficiaryLocations: BeneficiaryLocation[] = [
  {
    id: 'LOC-001',
    groupId: 'GRP-002',
    groupNama: 'SD',
    namaInstansi: 'SD Zainul Hasan Genggong',
    alamat: 'Jl. Raya Genggong, Pajarakan, Probolinggo',
    kontak: '081234567801',
    picNama: 'Ahmad Fauzi, S.Pd.',
    picTelepon: '081234567801',
    kategoriLembaga: 'SD / MI',
    klasifikasiPorsi: 'Porsi Kecil',
    breakdownKelas: { kelas1: 130, kelas2: 128, kelas3: 126 },
    kategoriBreakdown: { siswa: 384, guru: 25, breakdownKelas: { kelas1: 130, kelas2: 128, kelas3: 126 } },
    defaultJumlah: 409,
    status: 'Aktif'
  },
  {
    id: 'LOC-002',
    groupId: 'GRP-005',
    groupNama: 'SMA / MA',
    namaInstansi: 'MA Model Hafshawaty',
    alamat: 'Kompleks Pesantren Hafshawaty, Probolinggo',
    kontak: '081234567802',
    picNama: 'Fatimah Az-Zahra, M.Pd.',
    picTelepon: '081234567802',
    kategoriLembaga: 'SMA / SMK / MA',
    klasifikasiPorsi: 'Porsi Besar',
    breakdownKelas: { kelas10: 75, kelas11: 72, kelas12: 71 },
    kategoriBreakdown: { siswa: 218, guru: 25, breakdownKelas: { kelas10: 75, kelas11: 72, kelas12: 71 } },
    defaultJumlah: 243,
    status: 'Aktif'
  },
  {
    id: 'LOC-003',
    groupId: 'GRP-004',
    groupNama: 'SMP',
    namaInstansi: 'SMP ZAINUL HASAN 1 GENGGONG',
    alamat: 'Jl. Pesantren Genggong, Probolinggo',
    kontak: '081234567803',
    picNama: 'Rahmat Hidayat, S.Pd.',
    picTelepon: '081234567803',
    kategoriLembaga: 'SMP / MTs',
    klasifikasiPorsi: 'Porsi Besar',
    breakdownKelas: { kelas7: 120, kelas8: 115, kelas9: 115 },
    kategoriBreakdown: { siswa: 350, guru: 20, breakdownKelas: { kelas7: 120, kelas8: 115, kelas9: 115 } },
    defaultJumlah: 370,
    status: 'Aktif'
  },
  {
    id: 'LOC-004',
    groupId: 'GRP-001',
    groupNama: 'PAUD / TK',
    namaInstansi: 'PAUD Nurul Islam',
    alamat: 'Jl. Masjid Nurul Islam No. 12',
    kontak: '081234567804',
    picNama: 'Siti Nuraini, S.Pd.',
    picTelepon: '081234567804',
    kategoriLembaga: 'PAUD / TK / RA',
    klasifikasiPorsi: 'Porsi Kecil',
    breakdownKelas: { kb: 25, tkA: 35, tkB: 35 },
    kategoriBreakdown: { siswa: 95, guru: 8, breakdownKelas: { kb: 25, tkA: 35, tkB: 35 } },
    defaultJumlah: 103,
    status: 'Aktif'
  },
  {
    id: 'LOC-TKZH',
    groupId: 'GRP-001',
    groupNama: 'PAUD / TK',
    namaInstansi: 'TK ZAINUL HASAN',
    alamat: 'Jl. Raya Genggong, Pajarakan, Probolinggo',
    kontak: '085234834095',
    picNama: 'Lulut Biyadillah',
    picTelepon: '085234834095',
    kategoriLembaga: 'PAUD / TK / RA',
    klasifikasiPorsi: 'Porsi Kecil',
    breakdownKelas: { tkA: 110, tkB: 111 },
    kategoriBreakdown: { siswa: 221, guru: 0, breakdownKelas: { tkA: 110, tkB: 111 } },
    defaultJumlah: 221,
    status: 'Aktif'
  },
  {
    id: 'LOC-005',
    groupId: 'GRP-006',
    groupNama: 'BALITA',
    namaInstansi: 'Posyandu Desa Temenggungan (Balita)',
    alamat: 'Dusun Krajan RT/RW 003/004, Desa Temenggungan, Kec. Krejengan, Kab. Probolinggo',
    kontak: '081234567805',
    kategoriLembaga: 'Balita / Posyandu',
    klasifikasiPorsi: 'Porsi Balita',
    breakdownKelas: { baduta: 42, balita: 58 },
    kategoriBreakdown: { balita: 100, guru: 5, breakdownKelas: { baduta: 42, balita: 58 } },
    defaultJumlah: 105,
    status: 'Aktif'
  },
  {
    id: 'LOC-006',
    groupId: 'GRP-007',
    groupNama: 'IBU HAMIL',
    namaInstansi: 'Posyandu Desa Temenggungan (Ibu Hamil)',
    alamat: 'Dusun Krajan RT/RW 003/004, Desa Temenggungan, Kec. Krejengan, Kab. Probolinggo',
    kontak: '081234567806',
    kategoriLembaga: 'Bumil & Busui',
    klasifikasiPorsi: 'Porsi Ibu Hamil',
    breakdownKelas: { bumilTrimester1: 9, bumilTrimester3: 8 },
    kategoriBreakdown: { ibuHamil: 17, guru: 2, breakdownKelas: { bumilTrimester1: 9, bumilTrimester3: 8 } },
    defaultJumlah: 19,
    status: 'Aktif'
  },
  {
    id: 'LOC-007',
    groupId: 'GRP-007',
    groupNama: 'IBU MENYUSUI',
    namaInstansi: 'Posyandu Desa Temenggungan (Ibu Menyusui)',
    alamat: 'Dusun Krajan RT/RW 003/004, Desa Temenggungan, Kec. Krejengan, Kab. Probolinggo',
    kontak: '081234567807',
    kategoriLembaga: 'Bumil & Busui',
    klasifikasiPorsi: 'Porsi Ibu Menyusui',
    breakdownKelas: { busui06: 20, busui612: 14 },
    kategoriBreakdown: { ibuMenyusui: 34, guru: 3, breakdownKelas: { busui06: 20, busui612: 14 } },
    defaultJumlah: 37,
    status: 'Aktif'
  },
  {
    id: 'LOC-008',
    groupId: 'GRP-007',
    groupNama: '3B',
    namaInstansi: 'Posyandu Desa Temenggungan',
    alamat: 'Dusun Krajan RT/RW 003/004, Desa Temenggungan, Kec. Krejengan, Kab. Probolinggo',
    kontak: '081234567808',
    picNama: 'Bidan Desa Temenggungan',
    picTelepon: '081234567808',
    kategoriLembaga: '3B (Balita, Ibu Hamil & Ibu Menyusui)',
    klasifikasiPorsi: 'Bumil & Busui',
    breakdownKelas: { busui_w: 21, bumil_w: 30, balita511_l: 15, balita511_p: 18, balita1259_l: 17, balita1259_p: 18, kader_l: 0, kader_p: 0 },
    kategoriBreakdown: { siswa: 0, guru: 0, balita: 68, ibuHamil: 30, ibuMenyusui: 21 },
    defaultJumlah: 119,
    status: 'Aktif'
  }
];

export const createInitialBeneficiariesForDate = (tanggal: string): DailyBeneficiaryRecord[] => {
  return [
    {
      id: `BEN-${tanggal}-001`,
      tanggal,
      groupId: 'GRP-002',
      groupNama: 'SD',
      locationId: 'LOC-001',
      namaInstansi: 'SD Zainul Hasan Genggong',
      kategori: 'Siswa',
      jumlahAwal: 384,
      penambahan: 3,
      pengurangan: 1,
      totalPenerima: 386,
      keterangan: 'Penambahan siswa kelas 6',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-002`,
      tanggal,
      groupId: 'GRP-008',
      groupNama: 'GURU / STAF',
      locationId: 'LOC-001',
      namaInstansi: 'SD Zainul Hasan Genggong (Guru)',
      kategori: 'Guru / Staf',
      jumlahAwal: 25,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 25,
      keterangan: 'Guru dan tenaga kependidikan',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-003`,
      tanggal,
      groupId: 'GRP-004',
      groupNama: 'SMA / MA',
      locationId: 'LOC-002',
      namaInstansi: 'MA Model Hafshawaty',
      kategori: 'Siswa',
      jumlahAwal: 218,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 218,
      keterangan: 'Siswa MA Model',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-004`,
      tanggal,
      groupId: 'GRP-008',
      groupNama: 'GURU / STAF',
      locationId: 'LOC-002',
      namaInstansi: 'MA Model Hafshawaty (Guru)',
      kategori: 'Guru / Staf',
      jumlahAwal: 25,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 25,
      keterangan: 'Guru MA Model',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-005`,
      tanggal,
      groupId: 'GRP-003',
      groupNama: 'SMP',
      locationId: 'LOC-003',
      namaInstansi: 'SMP ZAINUL HASAN 1 GENGGONG',
      kategori: 'Siswa',
      jumlahAwal: 350,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 350,
      keterangan: 'Siswa SMP',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-006`,
      tanggal,
      groupId: 'GRP-001',
      groupNama: 'PAUD / TK',
      locationId: 'LOC-004',
      namaInstansi: 'PAUD Nurul Islam',
      kategori: 'Siswa',
      jumlahAwal: 95,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 95,
      keterangan: 'Siswa PAUD',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-007`,
      tanggal,
      groupId: 'GRP-005',
      groupNama: 'BALITA',
      locationId: 'LOC-005',
      namaInstansi: 'Posyandu Desa Temenggungan (Balita)',
      kategori: 'Balita',
      jumlahAwal: 100,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 100,
      keterangan: 'Anak balita wilayah kerja',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-008`,
      tanggal,
      groupId: 'GRP-006',
      groupNama: 'IBU HAMIL',
      locationId: 'LOC-006',
      namaInstansi: 'Posyandu Desa Temenggungan (Ibu Hamil)',
      kategori: 'Ibu Hamil',
      jumlahAwal: 17,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 17,
      keterangan: 'Ibu hamil terdaftar',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    },
    {
      id: `BEN-${tanggal}-009`,
      tanggal,
      groupId: 'GRP-007',
      groupNama: 'IBU MENYUSUI',
      locationId: 'LOC-007',
      namaInstansi: 'Posyandu Desa Temenggungan (Ibu Menyusui)',
      kategori: 'Ibu Menyusui',
      jumlahAwal: 34,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: 34,
      keterangan: 'Ibu menyusui terdaftar',
      status: 'DRAFT',
      createdBy: 'USR-001',
      createdAt: `${tanggal} 06:30:00`
    }
  ];
};

// =========================================================
// INITIAL DATA FOR PERENCANAAN KEBUTUHAN BAHAN PANGAN
// =========================================================

export const initialMasterBahanPangan: MasterBahanPangan[] = [
  { id: 'ING-001', namaBahan: 'Beras kepompong 25kg', kategori: 'Sembako', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 15000, supplier: 'Perum BULOG Probolinggo', lokasi: 'Gudang Central A1', statusAktif: 'Aktif', faktorKonversi: '1 karung = 25 kg' },
  { id: 'ING-002', namaBahan: 'Daging ayam fillet', kategori: 'Lauk Pauk', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 38000, supplier: 'RPA Berkah Unggas', lokasi: 'Cold Storage Freezer 1', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-003', namaBahan: 'Tepung terigu Segitiga Biru 1 Kg', kategori: 'Bahan Olahan', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 13000, supplier: 'Distributor Bogasari', lokasi: 'Gudang Kering A2', statusAktif: 'Aktif', faktorKonversi: '1 pack = 1 kg' },
  { id: 'ING-004', namaBahan: 'Tepung panir 10Kg', kategori: 'Bahan Olahan', satuanPembelian: 'pcs', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 22000, supplier: 'Grosir Bahan Kue', lokasi: 'Gudang Kering A2', statusAktif: 'Aktif', faktorKonversi: '1 sak = 10 kg' },
  { id: 'ING-005', namaBahan: 'Daun pisang', kategori: 'Pelengkap', satuanPembelian: 'ikat', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 5000, supplier: 'Petani Lokal Temenggungan', lokasi: 'Rak Daun & Segar', statusAktif: 'Aktif', faktorKonversi: '1 ikat = 10 lembar' },
  { id: 'ING-006', namaBahan: 'Tahu', kategori: 'Lauk Nabati', satuanPembelian: 'pcs', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 10000, supplier: 'Pengrajin Tahu Temenggungan', lokasi: 'Chiller Dapur', statusAktif: 'Aktif', faktorKonversi: '1 papan = 50 potong' },
  { id: 'ING-007', namaBahan: 'Wortel', kategori: 'Sayuran', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 14000, supplier: 'Mitra Sayur Sukapura', lokasi: 'Chiller Sayuran', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-008', namaBahan: 'Kentang', kategori: 'Sayuran', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 18000, supplier: 'Petani Kentang Bromo', lokasi: 'Rak Sayur Kering', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-009', namaBahan: 'Kelengkeng', kategori: 'Buah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 35000, supplier: 'Grosir Buah Segar Probolinggo', lokasi: 'Gudang Buah', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-010', namaBahan: 'Minyak goreng filma 2ltr', kategori: 'Minyak & Lemak', satuanPembelian: 'pcs', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 36000, supplier: 'Distributor Sinar Mas', lokasi: 'Gudang Kering B1', statusAktif: 'Aktif', faktorKonversi: '1 pouch = 2 liter' },
  { id: 'ING-011', namaBahan: 'Bumbu kari jepang 40g', kategori: 'Bumbu & Rempah', satuanPembelian: 'pcs', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 12000, supplier: 'Distributor House Foods', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 pack = 40 gram' },
  { id: 'ING-012', namaBahan: 'Bawang putih kupas', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 38000, supplier: 'Pasar Dringu', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-013', namaBahan: 'Bawang merah kupas', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 34000, supplier: 'Petani Bawang Dringu', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-014', namaBahan: 'Bawang bombay', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 26000, supplier: 'Pasar Maron', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-015', namaBahan: 'Cabe merah besar', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 30000, supplier: 'Pasar Maron', lokasi: 'Chiller Sayur', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-016', namaBahan: 'Jahe', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 20000, supplier: 'Pasar Kraksaan', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-017', namaBahan: 'Kunyit', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 16000, supplier: 'Pasar Kraksaan', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-018', namaBahan: 'Ketumbar', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 25000, supplier: 'Grosir Rempah', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-019', namaBahan: 'Kemiri', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 40000, supplier: 'Grosir Rempah', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-020', namaBahan: 'Daun jeruk', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 25000, supplier: 'Kebun Herbal', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-021', namaBahan: 'Gula', kategori: 'Bumbu & Rempah', satuanPembelian: 'kg', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 17500, supplier: 'PG Gending', lokasi: 'Gudang Kering A2', statusAktif: 'Aktif', faktorKonversi: '1 kg = 1000 gram' },
  { id: 'ING-022', namaBahan: 'Garam cap kapal 250 gr', kategori: 'Bumbu & Rempah', satuanPembelian: 'pcs', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 3000, supplier: 'Grosir Garam', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 bungkus = 250 gram' },
  { id: 'ING-023', namaBahan: 'Ladaku', kategori: 'Bumbu & Rempah', satuanPembelian: 'renteng', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 12000, supplier: 'Distributor Motasa', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 renteng = 12 sachet' },
  { id: 'ING-024', namaBahan: 'Kaldu jamur totole 200 gr', kategori: 'Bumbu & Rempah', satuanPembelian: 'pcs', satuanPerhitungan: 'gram', bddDefault: 100, hargaDasarPerKg: 18000, supplier: 'PT Totole Berkah', lokasi: 'Rak Bumbu', statusAktif: 'Aktif', faktorKonversi: '1 bungkus = 200 gram' }
];

export const initialMasterMenuResep: MasterMenuResep[] = [
  {
    id: 'MNR-001',
    namaMenu: 'NASI + CHICKEN KATSU (DAUN PISANG) + TAHU GORENG + CURRY WORTEL & KENTANG + KELENGKENG',
    kategoriMenu: 'Standar SPPG Badan Gizi Nasional',
    deskripsi: 'Menu resmi SPPG Probolinggo Krejengan Temenggungan lengkap dengan 4 porsi sasaran (Porsi Kecil, Porsi Besar, Balita, Bumil & Busui).',
    bahanResep: [
      { ingredientId: 'ING-001', ingredientName: 'Beras kepompong 25kg', netWeightGram: 50, bddPercent: 100 },
      { ingredientId: 'ING-002', ingredientName: 'Daging ayam fillet', netWeightGram: 50, bddPercent: 100 },
      { ingredientId: 'ING-003', ingredientName: 'Tepung terigu Segitiga Biru 1 Kg', netWeightGram: 10, bddPercent: 100 },
      { ingredientId: 'ING-004', ingredientName: 'Tepung panir 10Kg', netWeightGram: 10, bddPercent: 100 },
      { ingredientId: 'ING-005', ingredientName: 'Daun pisang', netWeightGram: 5, bddPercent: 100 },
      { ingredientId: 'ING-006', ingredientName: 'Tahu', netWeightGram: 50, bddPercent: 100 },
      { ingredientId: 'ING-007', ingredientName: 'Wortel', netWeightGram: 25, bddPercent: 100 },
      { ingredientId: 'ING-008', ingredientName: 'Kentang', netWeightGram: 25, bddPercent: 100 },
      { ingredientId: 'ING-009', ingredientName: 'Kelengkeng', netWeightGram: 100, bddPercent: 100 },
      { ingredientId: 'ING-010', ingredientName: 'Minyak goreng filma 2ltr', netWeightGram: 15, bddPercent: 100 },
      { ingredientId: 'ING-011', ingredientName: 'Bumbu kari jepang 40g', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-012', ingredientName: 'Bawang putih kupas', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-013', ingredientName: 'Bawang merah kupas', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-014', ingredientName: 'Bawang bombay', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-015', ingredientName: 'Cabe merah besar', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-016', ingredientName: 'Jahe', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-017', ingredientName: 'Kunyit', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-018', ingredientName: 'Ketumbar', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-019', ingredientName: 'Kemiri', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-020', ingredientName: 'Daun jeruk', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-021', ingredientName: 'Gula', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-022', ingredientName: 'Garam cap kapal 250 gr', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-023', ingredientName: 'Ladaku', netWeightGram: 0.5, bddPercent: 100 },
      { ingredientId: 'ING-024', ingredientName: 'Kaldu jamur totole 200 gr', netWeightGram: 0.5, bddPercent: 100 }
    ]
  },
  {
    id: 'MNR-002',
    namaMenu: 'NASI + TELUR BALADO + TEMPE BACEM + SUP SAYUR BUNCIS WORTEL + BUAH JERUK',
    kategoriMenu: 'Standar SPPG Harian',
    deskripsi: 'Menu alternatif gizi seimbang dengan protein telur balado, tempe bacem, sayur buncis wortel, dan jeruk manis.',
    bahanResep: [
      { ingredientId: 'ING-001', ingredientName: 'Beras kepompong 25kg', netWeightGram: 50, bddPercent: 100 },
      { ingredientId: 'ING-006', ingredientName: 'Tahu', netWeightGram: 50, bddPercent: 100 },
      { ingredientId: 'ING-007', ingredientName: 'Wortel', netWeightGram: 25, bddPercent: 100 },
      { ingredientId: 'ING-010', ingredientName: 'Minyak goreng filma 2ltr', netWeightGram: 12, bddPercent: 100 },
      { ingredientId: 'ING-012', ingredientName: 'Bawang putih kupas', netWeightGram: 2, bddPercent: 100 },
      { ingredientId: 'ING-013', ingredientName: 'Bawang merah kupas', netWeightGram: 2, bddPercent: 100 },
      { ingredientId: 'ING-021', ingredientName: 'Gula', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-022', ingredientName: 'Garam cap kapal 250 gr', netWeightGram: 1, bddPercent: 100 },
      { ingredientId: 'ING-024', ingredientName: 'Kaldu jamur totole 200 gr', netWeightGram: 0.5, bddPercent: 100 }
    ]
  }
];

export const initialNutritionPlans: NutritionPlan[] = [];

export const initialNutritionPlanItems: NutritionPlanItem[] = [];

export const initialFoodWasteRecords: FoodWasteRecord[] = [
  {
    id: 'FW-20260806-001',
    tanggal: '2026-08-06',
    hariTanggalFormatted: 'KAMIS, 06 AGUSTUS 2026',
    sppgName: 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN',
    penerimaManfaatTotal: 2808,
    items: [
      {
        id: 'FWI-001',
        menu: 'Nasi',
        jumlah: 66.9,
        satuan: 'Kg',
        penerimaManfaat: 2808,
        standarPorsi: 150,
        totalDisajikanKg: 421.2,
        persentase: 16,
        kesimpulan: 'Toleransi'
      },
      {
        id: 'FWI-002',
        menu: 'Chickem katsu',
        jumlah: 1.1,
        satuan: 'Kg',
        penerimaManfaat: 2808,
        standarPorsi: 50,
        totalDisajikanKg: 140.4,
        persentase: 1,
        kesimpulan: 'Baik Sekali'
      },
      {
        id: 'FWI-003',
        menu: 'Tahu goreng',
        jumlah: 7.2,
        satuan: 'Kg',
        penerimaManfaat: 2808,
        standarPorsi: 50,
        totalDisajikanKg: 140.4,
        persentase: 5,
        kesimpulan: 'Baik Sekali'
      },
      {
        id: 'FWI-004',
        menu: 'Curry wortel & kentang',
        jumlah: 39.65,
        satuan: 'Kg',
        penerimaManfaat: 2808,
        standarPorsi: 50,
        totalDisajikanKg: 140.4,
        persentase: 28,
        kesimpulan: 'Perlu perbaikan menu'
      },
      {
        id: 'FWI-005',
        menu: 'Jeruk santang',
        jumlah: 0,
        satuan: 'Kg',
        penerimaManfaat: 2808,
        standarPorsi: 100,
        totalDisajikanKg: 280.8,
        persentase: 0,
        kesimpulan: 'Baik Sekali'
      }
    ],
    totalDisajikanKg: 1123.2,
    totalSisaKg: 114.85,
    rataRataPersentase: 10,
    kesimpulanUmum: 'Toleransi (≤20% masih dianggap batas toleransi maksimal)',
    petugas: 'Ahli Gizi SPPG',
    status: 'Final',
    createdAt: '2026-08-06T13:30:00Z',
    updatedAt: '2026-08-06T13:30:00Z',
    createdBy: 'Ahli Gizi SPPG'
  }
];

// Helper angka ke terbilang Bahasa Indonesia
export function angkaKeTerbilang(angka: number): string {
  const bilangan = [
    '', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'
  ];
  const n = Math.floor(Math.abs(angka));
  if (n === 0) return 'Nol Rupiah';

  function terbilang(x: number): string {
    if (x < 12) return bilangan[x];
    if (x < 20) return terbilang(x - 10) + ' Belas';
    if (x < 100) return terbilang(Math.floor(x / 10)) + ' Puluh' + (x % 10 !== 0 ? ' ' + terbilang(x % 10) : '');
    if (x < 200) return 'Seratus' + (x % 100 !== 0 ? ' ' + terbilang(x % 100) : '');
    if (x < 1000) return terbilang(Math.floor(x / 100)) + ' Ratus' + (x % 100 !== 0 ? ' ' + terbilang(x % 100) : '');
    if (x < 2000) return 'Seribu' + (x % 1000 !== 0 ? ' ' + terbilang(x % 1000) : '');
    if (x < 1000000) return terbilang(Math.floor(x / 1000)) + ' Ribu' + (x % 1000 !== 0 ? ' ' + terbilang(x % 1000) : '');
    if (x < 1000000000) return terbilang(Math.floor(x / 1000000)) + ' Juta' + (x % 1000000 !== 0 ? ' ' + terbilang(x % 1000000) : '');
    return String(x);
  }

  return (terbilang(n) + ' Rupiah').replace(/\s+/g, ' ').trim();
}

export const initialPetugasList: Petugas[] = [
  {
    id: 'PTG-001',
    nomor: '01',
    nama: 'Budi Hartono',
    jabatan: 'Kepala Juru Masak (Head Chef)',
    alamat: 'Dusun Krajan RT 02 RW 01, Desa Krejengan, Kec. Krejengan, Kab. Probolinggo',
    besaranGaji: 150000,
    telepon: '081234567801',
    status: 'Aktif',
    tanggalMulai: '2026-01-02',
    nomorRekening: '0123-01-045678-50-1',
    namaBank: 'BRI',
    keterangan: 'Penanggung jawab operasional dapur dan olahan menu utama SPPG'
  },
  {
    id: 'PTG-002',
    nomor: '02',
    nama: 'Siti Maisaroh',
    jabatan: 'Asisten Juru Masak',
    alamat: 'Dusun Temenggungan RT 04 RW 02, Desa Krejengan, Kec. Krejengan, Kab. Probolinggo',
    besaranGaji: 125000,
    telepon: '081234567802',
    status: 'Aktif',
    tanggalMulai: '2026-01-05',
    nomorRekening: '0123-01-089765-53-2',
    namaBank: 'BRI',
    keterangan: 'Asisten pengolahan lauk pauk, telur, & sayuran'
  },
  {
    id: 'PTG-003',
    nomor: '03',
    nama: 'Ahmad Syarifudin',
    jabatan: 'Petugas Pemorsian & Packing',
    alamat: 'Jl. Raya Kraksaan No. 14, RT 01 RW 04, Kraksaan, Kab. Probolinggo',
    besaranGaji: 110000,
    telepon: '081377889903',
    status: 'Aktif',
    tanggalMulai: '2026-01-10',
    nomorRekening: '345-098-1122',
    namaBank: 'BCA',
    keterangan: 'Piket divisi pemorsian ompreng 2.808 porsi sasaran'
  },
  {
    id: 'PTG-004',
    nomor: '04',
    nama: 'Nurul Hidayati',
    jabatan: 'Petugas Pemorsian & Packing',
    alamat: 'Desa Karangren RT 01 RW 03, Kec. Krejengan, Kab. Probolinggo',
    besaranGaji: 110000,
    telepon: '081566778804',
    status: 'Aktif',
    tanggalMulai: '2026-01-10',
    nomorRekening: '142-00-9876543-1',
    namaBank: 'Mandiri',
    keterangan: 'Piket divisi pemorsian dan penimbangan gramatur menu'
  },
  {
    id: 'PTG-005',
    nomor: '05',
    nama: 'Joko Widodo Santoso',
    jabatan: 'Driver Distribusi & Armada',
    alamat: 'Dusun Krajan RT 03 RW 01, Desa Maron Kidul, Kab. Probolinggo',
    besaranGaji: 130000,
    telepon: '081298765405',
    status: 'Aktif',
    tanggalMulai: '2026-01-15',
    nomorRekening: '0123-01-033445-50-8',
    namaBank: 'BRI',
    keterangan: 'Driver GranMax Box Rute A (Temenggungan - Kraksaan)'
  },
  {
    id: 'PTG-006',
    nomor: '06',
    nama: 'Hendra Setiawan',
    jabatan: 'Driver Distribusi & Armada',
    alamat: 'Jl. Kyai Sekar No. 8, Kec. Pajarakan, Kab. Probolinggo',
    besaranGaji: 130000,
    telepon: '081122334406',
    status: 'Aktif',
    tanggalMulai: '2026-01-15',
    nomorRekening: '0123-01-055667-50-9',
    namaBank: 'BRI',
    keterangan: 'Driver BlindVan Box Rute B (Krejengan - Besuk)'
  },
  {
    id: 'PTG-007',
    nomor: '07',
    nama: 'Suminah',
    jabatan: 'Petugas Cuci Ompreng & Sanitasi',
    alamat: 'Dusun Temenggungan RT 02 RW 01, Desa Krejengan, Kab. Probolinggo',
    besaranGaji: 100000,
    telepon: '081599887707',
    status: 'Aktif',
    tanggalMulai: '2026-01-20',
    nomorRekening: '-',
    namaBank: 'Tunai',
    keterangan: 'Sanitasi ompreng stainless & sterilisasi wadah makanan'
  },
  {
    id: 'PTG-008',
    nomor: '08',
    nama: 'Rahmat Hidayat',
    jabatan: 'Petugas Logistik & Gudang',
    alamat: 'Desa Sentong RT 05 RW 02, Kec. Krejengan, Kab. Probolinggo',
    besaranGaji: 120000,
    telepon: '081344556608',
    status: 'Aktif',
    tanggalMulai: '2026-01-22',
    nomorRekening: '0123-01-077889-50-4',
    namaBank: 'BRI',
    keterangan: 'Penerimaan bahan baku datang & penataan gudang kering'
  },
  {
    id: 'PTG-009',
    nomor: '09',
    nama: 'Dewi Anggraini, S.Gz',
    jabatan: 'Ahli Gizi & Pengawas Mutu',
    alamat: 'Jl. Pahlawan No. 45, Kraksaan, Kab. Probolinggo',
    besaranGaji: 160000,
    telepon: '081233445509',
    status: 'Aktif',
    tanggalMulai: '2026-01-02',
    nomorRekening: '142-00-1122334-5',
    namaBank: 'Mandiri',
    keterangan: 'Pengawasan gizi, porsi, dan evaluasi food waste harian'
  },
  {
    id: 'PTG-010',
    nomor: '10',
    nama: 'Sugeng Riyadi',
    jabatan: 'Petugas Kebersihan & Lingkungan',
    alamat: 'Dusun Krajan RT 01 RW 02, Desa Krejengan, Kab. Probolinggo',
    besaranGaji: 95000,
    telepon: '081622334410',
    status: 'Aktif',
    tanggalMulai: '2026-02-01',
    nomorRekening: '-',
    namaBank: 'Tunai',
    keterangan: 'Kebersihan area luar dapur dan pembuangan limbah organik'
  }
];

export const initialSlipGajiList: SlipGajiHarian[] = [
  {
    id: 'SLIP-20261010-001',
    nomorSlip: 'SLIP/SPPG/2026/10/001',
    tanggal: '2026-10-10',
    hariTanggalFormatted: 'Sabtu, 10 Oktober 2026',
    petugasId: 'PTG-001',
    nomorPetugas: '01',
    namaPetugas: 'Budi Hartono',
    jabatan: 'Kepala Juru Masak (Head Chef)',
    alamat: 'Dusun Krajan RT 02 RW 01, Desa Krejengan, Kec. Krejengan, Kab. Probolinggo',
    kehadiranHari: 1,
    tarifGajiPerHari: 150000,
    gajiPokokHarian: 150000,
    uangMakanHarian: 0,
    uangTransportHarian: 0,
    uangLemburHarian: 0,
    bonusHarian: 0,
    totalPenghasilanKotor: 150000,
    potonganHarian: 0,
    keteranganPotongan: '-',
    totalGajiBersih: 150000,
    terbilang: 'Seratus Lima Puluh Ribu Rupiah',
    metodePembayaran: 'Tunai',
    statusPembayaran: 'Lunas',
    tanggalBayar: '2026-10-10',
    jamBayar: '14:30 WIB',
    catatanTugas: 'Piket operasional dapur memasak menu pagi 2.808 porsi tuntas',
    namaPenerima: 'Budi Hartono',
    namaBendahara: 'Hj. Siti Aminah, S.E.',
    namaKepalaSppg: 'Sri Rohayu, S. Pd',
    createdAt: '2026-10-10T14:30:00Z',
    createdBy: 'Bendahara SPPG'
  },
  {
    id: 'SLIP-20261010-002',
    nomorSlip: 'SLIP/SPPG/2026/10/002',
    tanggal: '2026-10-10',
    hariTanggalFormatted: 'Sabtu, 10 Oktober 2026',
    petugasId: 'PTG-002',
    nomorPetugas: '02',
    namaPetugas: 'Siti Maisaroh',
    jabatan: 'Asisten Juru Masak',
    alamat: 'Dusun Temenggungan RT 04 RW 02, Desa Krejengan, Kec. Krejengan, Kab. Probolinggo',
    kehadiranHari: 1,
    tarifGajiPerHari: 125000,
    gajiPokokHarian: 125000,
    uangMakanHarian: 0,
    uangTransportHarian: 0,
    uangLemburHarian: 0,
    bonusHarian: 0,
    totalPenghasilanKotor: 125000,
    potonganHarian: 0,
    keteranganPotongan: '-',
    totalGajiBersih: 125000,
    terbilang: 'Seratus Dua Puluh Lima Ribu Rupiah',
    metodePembayaran: 'Tunai',
    statusPembayaran: 'Lunas',
    tanggalBayar: '2026-10-10',
    jamBayar: '14:30 WIB',
    catatanTugas: 'Pengolahan sayur sup buncis wortel dan lauk pendamping',
    namaPenerima: 'Siti Maisaroh',
    namaBendahara: 'Hj. Siti Aminah, S.E.',
    namaKepalaSppg: 'Sri Rohayu, S. Pd',
    createdAt: '2026-10-10T14:30:00Z',
    createdBy: 'Bendahara SPPG'
  },
  {
    id: 'SLIP-20261010-003',
    nomorSlip: 'SLIP/SPPG/2026/10/003',
    tanggal: '2026-10-10',
    hariTanggalFormatted: 'Sabtu, 10 Oktober 2026',
    petugasId: 'PTG-003',
    nomorPetugas: '03',
    namaPetugas: 'Ahmad Syarifudin',
    jabatan: 'Petugas Pemorsian & Packing',
    alamat: 'Jl. Raya Kraksaan No. 14, RT 01 RW 04, Kraksaan, Kab. Probolinggo',
    kehadiranHari: 1,
    tarifGajiPerHari: 110000,
    gajiPokokHarian: 110000,
    uangMakanHarian: 0,
    uangTransportHarian: 0,
    uangLemburHarian: 0,
    bonusHarian: 0,
    totalPenghasilanKotor: 110000,
    potonganHarian: 0,
    keteranganPotongan: '-',
    totalGajiBersih: 110000,
    terbilang: 'Seratus Sepuluh Ribu Rupiah',
    metodePembayaran: 'Tunai',
    statusPembayaran: 'Lunas',
    tanggalBayar: '2026-10-10',
    jamBayar: '14:35 WIB',
    catatanTugas: 'Pemorsian ompreng porsi kecil dan porsi besar sekolah',
    namaPenerima: 'Ahmad Syarifudin',
    namaBendahara: 'Hj. Siti Aminah, S.E.',
    namaKepalaSppg: 'Sri Rohayu, S. Pd',
    createdAt: '2026-10-10T14:35:00Z',
    createdBy: 'Bendahara SPPG'
  },
  {
    id: 'SLIP-20261010-005',
    nomorSlip: 'SLIP/SPPG/2026/10/005',
    tanggal: '2026-10-10',
    hariTanggalFormatted: 'Sabtu, 10 Oktober 2026',
    petugasId: 'PTG-005',
    nomorPetugas: '05',
    namaPetugas: 'Joko Widodo Santoso',
    jabatan: 'Driver Distribusi & Armada',
    alamat: 'Dusun Krajan RT 03 RW 01, Desa Maron Kidul, Kab. Probolinggo',
    kehadiranHari: 1,
    tarifGajiPerHari: 130000,
    gajiPokokHarian: 130000,
    uangMakanHarian: 0,
    uangTransportHarian: 0,
    uangLemburHarian: 0,
    bonusHarian: 0,
    totalPenghasilanKotor: 130000,
    potonganHarian: 0,
    keteranganPotongan: '-',
    totalGajiBersih: 130000,
    terbilang: 'Seratus Tiga Puluh Ribu Rupiah',
    metodePembayaran: 'Transfer Bank',
    statusPembayaran: 'Lunas',
    tanggalBayar: '2026-10-10',
    jamBayar: '15:00 WIB',
    catatanTugas: 'Pengantaran ompreng tepat waktu ke 6 titik sekolah Rute Kraksaan',
    namaPenerima: 'Joko Widodo Santoso',
    namaBendahara: 'Hj. Siti Aminah, S.E.',
    namaKepalaSppg: 'Sri Rohayu, S. Pd',
    createdAt: '2026-10-10T15:00:00Z',
    createdBy: 'Bendahara SPPG'
  },
  {
    id: 'SLIP-20261010-007',
    nomorSlip: 'SLIP/SPPG/2026/10/007',
    tanggal: '2026-10-10',
    hariTanggalFormatted: 'Sabtu, 10 Oktober 2026',
    petugasId: 'PTG-007',
    nomorPetugas: '07',
    namaPetugas: 'Suminah',
    jabatan: 'Petugas Cuci Ompreng & Sanitasi',
    alamat: 'Dusun Temenggungan RT 02 RW 01, Desa Krejengan, Kab. Probolinggo',
    kehadiranHari: 1,
    tarifGajiPerHari: 100000,
    gajiPokokHarian: 100000,
    uangMakanHarian: 0,
    uangTransportHarian: 0,
    uangLemburHarian: 0,
    bonusHarian: 0,
    totalPenghasilanKotor: 100000,
    potonganHarian: 0,
    keteranganPotongan: '-',
    totalGajiBersih: 100000,
    terbilang: 'Seratus Ribu Rupiah',
    metodePembayaran: 'Tunai',
    statusPembayaran: 'Lunas',
    tanggalBayar: '2026-10-10',
    jamBayar: '15:10 WIB',
    catatanTugas: 'Pencucian & pengeringan higienis seluruh ompreng balik dari sekolah',
    namaPenerima: 'Suminah',
    namaBendahara: 'Hj. Siti Aminah, S.E.',
    namaKepalaSppg: 'Sri Rohayu, S. Pd',
    createdAt: '2026-10-10T15:10:00Z',
    createdBy: 'Bendahara SPPG'
  }
];

export function formatHariTanggalIndo(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length < 3) return dateStr;
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const hari = days[date.getDay()];
    const tanggal = date.getDate();
    const bulan = months[date.getMonth()];
    const tahun = date.getFullYear();
    return `${hari}, ${tanggal} ${bulan} ${tahun}`;
  } catch {
    return dateStr;
  }
}

export function getNamaHariIndo(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length < 3) return '';
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return days[date.getDay()] || '';
  } catch {
    return '';
  }
}

export function getBulanRomawi(monthNumber: number): string {
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  return roman[monthNumber - 1] || 'I';
}

export const initialBastDocuments: BastDocument[] = [
  {
    id: 'BAST-20261025-001',
    nomorBast: '0103/BAST/SPPG-TMG/X/2026',
    tanggal: '2026-10-25',
    hari: 'Minggu',
    hariTanggalFormatted: 'Minggu, 25 Oktober 2026',
    waktuPenerimaan: '................ WIB',
    instansiId: 'LOC-TKZH',
    namaSekolah: 'TK ZAINUL HASAN',
    alamatSekolah: 'Jl. Raya Genggong, Pajarakan, Probolinggo',
    namaPic: 'Lulut Biyadillah',
    telponPic: '085234834095',
    isDataLengkap: true,
    jumlahPaketMakanan: 221,
    jumlahAlatMakan: 221,
    namaSppg: 'Satuan Pelayanan Pemenuhan Gizi (SPPG) Probolinggo Krejengan Temenggungan Yayasan Hafshawaty Pesantren Zainul Hasan Genggong Kecamatan Pajarakan Kabupaten Probolinggo',
    unitCode: 'SPPG-TMG',
    namaTimDistribusi: 'Tim Distribusi SPPG Hafshawaty 001 Genggong',
    namaPetugasDistribusi: 'Abdus Salam',
    telponPetugasDistribusi: '085212581665',
    namaKepalaSppg: 'Sri Rohayu, S.Pd.',
    jabatanKepalaSppg: 'Kepala SPPG Probolinggo Krejengan Temenggungan',
    status: 'SIAP_DICETAK',
    catatan: 'Berita acara resmi serah terima paket MBG dan alat makan sesuai template acuan BGN',
    createdAt: '2026-10-25T07:15:00.000Z',
    updatedAt: '2026-10-25T07:15:00.000Z',
    createdBy: 'Tim Distribusi'
  }
];

export const initialRekapAbsensiList: RekapAbsensiHarian[] = [
  {
    id: 'ABS-20261010',
    tanggal: '2026-10-10',
    hariTanggalFormatted: 'Sabtu, 10 Oktober 2026',
    totalPetugas: 10,
    totalHadir: 5,
    totalSetengahHari: 0,
    totalSakit: 2,
    totalIzin: 2,
    totalAlpha: 1,
    totalMasuk: 5,
    totalTidakMasuk: 5,
    statusRekap: 'Selesai',
    disinkronkanKeSlipGaji: true,
    tanggalSinkronisasi: '2026-10-10T14:20:00Z',
    diverifikasiOleh: 'Bendahara SPPG & HRD',
    items: [
      {
        petugasId: 'PTG-001',
        nomorPetugas: '01',
        namaPetugas: 'Budi Hartono',
        jabatan: 'Kepala Juru Masak (Head Chef)',
        besaranGaji: 150000,
        statusAbsensi: 'Hadir',
        kehadiranHari: 1,
        jamMasuk: '05:00',
        jamKeluar: '14:30',
        keterangan: 'Piket operasional masak menu pagi tuntas'
      },
      {
        petugasId: 'PTG-002',
        nomorPetugas: '02',
        namaPetugas: 'Siti Maisaroh',
        jabatan: 'Asisten Juru Masak',
        besaranGaji: 125000,
        statusAbsensi: 'Hadir',
        kehadiranHari: 1,
        jamMasuk: '05:15',
        jamKeluar: '14:30',
        keterangan: 'Pengolahan sayur & lauk pendamping'
      },
      {
        petugasId: 'PTG-003',
        nomorPetugas: '03',
        namaPetugas: 'Ahmad Syarifudin',
        jabatan: 'Petugas Pemorsian & Packing',
        besaranGaji: 110000,
        statusAbsensi: 'Hadir',
        kehadiranHari: 1,
        jamMasuk: '05:30',
        jamKeluar: '14:35',
        keterangan: 'Pemorsian ompreng porsi kecil dan besar'
      },
      {
        petugasId: 'PTG-004',
        nomorPetugas: '04',
        namaPetugas: 'Siti Khodijah',
        jabatan: 'Petugas Pemorsian & Packing',
        besaranGaji: 110000,
        statusAbsensi: 'Sakit',
        kehadiranHari: 0,
        jamMasuk: '-',
        jamKeluar: '-',
        keterangan: 'Sakit demam & flu (surat dokter terlampir)'
      },
      {
        petugasId: 'PTG-005',
        nomorPetugas: '05',
        namaPetugas: 'Joko Widodo Santoso',
        jabatan: 'Driver Distribusi & Armada',
        besaranGaji: 130000,
        statusAbsensi: 'Hadir',
        kehadiranHari: 1,
        jamMasuk: '05:30',
        jamKeluar: '15:00',
        keterangan: 'Distribusi 6 rute sekolah tuntas tepat waktu'
      },
      {
        petugasId: 'PTG-006',
        nomorPetugas: '06',
        namaPetugas: 'Hendra Setiawan',
        jabatan: 'Driver Distribusi & Armada',
        besaranGaji: 130000,
        statusAbsensi: 'Izin',
        kehadiranHari: 0,
        jamMasuk: '-',
        jamKeluar: '-',
        keterangan: 'Izin urusan keluarga mendesak'
      },
      {
        petugasId: 'PTG-007',
        nomorPetugas: '07',
        namaPetugas: 'Suminah',
        jabatan: 'Petugas Cuci Ompreng & Sanitasi',
        besaranGaji: 100000,
        statusAbsensi: 'Hadir',
        kehadiranHari: 1,
        jamMasuk: '06:00',
        jamKeluar: '15:10',
        keterangan: 'Pencucian & sterilisasi ompreng balik'
      },
      {
        petugasId: 'PTG-008',
        nomorPetugas: '08',
        namaPetugas: 'Rahmat Hidayat',
        jabatan: 'Petugas Logistik & Gudang',
        besaranGaji: 120000,
        statusAbsensi: 'Sakit',
        kehadiranHari: 0,
        jamMasuk: '-',
        jamKeluar: '-',
        keterangan: 'Sakit rawat jalan puskesmas'
      },
      {
        petugasId: 'PTG-009',
        nomorPetugas: '09',
        namaPetugas: 'Dewi Anggraini, S.Gz',
        jabatan: 'Ahli Gizi & Pengawas Mutu',
        besaranGaji: 160000,
        statusAbsensi: 'Izin',
        kehadiranHari: 0,
        jamMasuk: '-',
        jamKeluar: '-',
        keterangan: 'Izin koordinasi dinas luar Puskesmas'
      },
      {
        petugasId: 'PTG-010',
        nomorPetugas: '10',
        namaPetugas: 'Sugeng Riyadi',
        jabatan: 'Petugas Kebersihan & Lingkungan',
        besaranGaji: 95000,
        statusAbsensi: 'Alpha',
        kehadiranHari: 0,
        jamMasuk: '-',
        jamKeluar: '-',
        keterangan: 'Tanpa keterangan'
      }
    ]
  }
];

export const initialBarangDatang: BarangDatang[] = [
  {
    id: 'BD-20260908-001',
    hari: 'Selasa',
    tanggal: '2026-09-08',
    hariTanggalFormatted: 'Selasa, 08 September 2026',
    namaBarang: 'Beras Premium Ramos',
    jumlahMasuk: 200,
    satuan: 'Kg',
    jenisBarang: 'Bahan Baku',
    kualitasProduk: 'Baik',
    dokumentasiUrl: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600',
    keterangan: 'Penerimaan beras karung 25kg x 8 karung, kemasan utuh dan kering',
    petugas: 'Dapur Hafshawaty',
    createdAt: '2026-09-08T08:30:00Z',
    createdBy: 'Dapur Hafshawaty'
  },
  {
    id: 'BD-20260908-002',
    hari: 'Selasa',
    tanggal: '2026-09-08',
    hariTanggalFormatted: 'Selasa, 08 September 2026',
    namaBarang: 'Daging Ayam Broiler Segar',
    jumlahMasuk: 75,
    satuan: 'Kg',
    jenisBarang: 'Bahan Baku',
    kualitasProduk: 'Baik',
    dokumentasiUrl: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?w=600',
    keterangan: 'Kondisi dingin segar, sertifikat halal terlampir',
    petugas: 'Staff Logistik',
    createdAt: '2026-09-08T09:15:00Z',
    createdBy: 'Staff Logistik'
  },
  {
    id: 'BD-20260908-003',
    hari: 'Selasa',
    tanggal: '2026-09-08',
    hariTanggalFormatted: 'Selasa, 08 September 2026',
    namaBarang: 'Gas LPG 12 Kg',
    jumlahMasuk: 8,
    satuan: 'Tabung',
    jenisBarang: 'Operasional',
    kualitasProduk: 'Baik',
    dokumentasiUrl: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?w=600',
    keterangan: 'Tabung terisi penuh, segel terpasang rapat dan aman',
    petugas: 'Dapur Hafshawaty',
    createdAt: '2026-09-08T10:00:00Z',
    createdBy: 'Dapur Hafshawaty'
  },
  {
    id: 'BD-20260908-004',
    hari: 'Selasa',
    tanggal: '2026-09-08',
    hariTanggalFormatted: 'Selasa, 08 September 2026',
    namaBarang: 'Plastik Wrap & Kemasan Ompreng',
    jumlahMasuk: 15,
    satuan: 'Roll',
    jenisBarang: 'Operasional',
    kualitasProduk: 'Baik',
    dokumentasiUrl: 'https://images.unsplash.com/photo-1607344645866-009c320c5ab8?w=600',
    keterangan: 'Food grade wrapping untuk kemasan box makanan',
    petugas: 'Staff Logistik',
    createdAt: '2026-09-08T11:20:00Z',
    createdBy: 'Staff Logistik'
  },
  {
    id: 'BD-20260907-001',
    hari: 'Senin',
    tanggal: '2026-09-07',
    hariTanggalFormatted: 'Senin, 07 September 2026',
    namaBarang: 'Telur Ayam Ras Fresh',
    jumlahMasuk: 60,
    satuan: 'Tray',
    jenisBarang: 'Bahan Baku',
    kualitasProduk: 'Baik',
    dokumentasiUrl: 'https://images.unsplash.com/photo-1516467508483-a7212febe31a?w=600',
    keterangan: 'Telur utuh tidak ada yang retak, grade A',
    petugas: 'Dapur Hafshawaty',
    createdAt: '2026-09-07T08:00:00Z',
    createdBy: 'Dapur Hafshawaty'
  },
  {
    id: 'BD-20260907-002',
    hari: 'Senin',
    tanggal: '2026-09-07',
    hariTanggalFormatted: 'Senin, 07 September 2026',
    namaBarang: 'Sabun Cuci Piring Cair 5L',
    jumlahMasuk: 6,
    satuan: 'Jerigen',
    jenisBarang: 'Operasional',
    kualitasProduk: 'Baik',
    dokumentasiUrl: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=600',
    keterangan: 'Kebutuhan divisi cuci ompreng dan sanitasi dapur',
    petugas: 'Staff Logistik',
    createdAt: '2026-09-07T13:40:00Z',
    createdBy: 'Staff Logistik'
  }
];

// In-Memory Database Controller Singleton
class EnterpriseDataStore {

  public users: User[] = [...initialUsers];
  public roles: RolePermission[] = [...initialRoles];
  public menus: MenuItem[] = [...initialMenus];
  public pegawai: MasterPegawai[] = [...initialPegawai];
  public divisi: MasterDivisi[] = [...initialDivisi];
  public jabatan: MasterJabatan[] = [...initialJabatan];
  public gudang: MasterGudang[] = [...initialGudang];
  public kategori: MasterKategori[] = [...initialKategori];
  public instansi: MasterInstansi[] = [...initialInstansi];
  public suratMasuk: SuratMasuk[] = [...initialSuratMasuk];
  public suratKeluar: SuratKeluar[] = [...initialSuratKeluar];
  public disposisi: Disposisi[] = [...initialDisposisi];
  public templates: TemplateSurat[] = [...initialTemplateSurat];
  public barang: MasterBarang[] = [...initialMasterBarang];
  public stockMovements: StockMovement[] = [...initialStockMovements];
  public opnameSessions: StockOpnameSession[] = [...initialStockOpnameSessions];
  public kendaraan: MasterKendaraan[] = [...initialKendaraan];
  public laporanBbm: LaporanBbm[] = [...initialLaporanBbm];
  public drivers: DriverStaff[] = [];
  public distributionReports: DistributionReport[] = [...initialDistributionReports];
  public notifications: NotificationItem[] = [...initialNotifications];
  public activityLogs: ActivityLog[] = [...initialActivityLogs];
  public settings: PortalSettings = { ...initialSettings };
  public waDivisiSettings: WhatsAppDivisiSetting[] = [...initialWaDivisiSettings];
  public taskTemplates: TaskTemplate[] = [...initialTaskTemplates];
  public tugasDivisiRecords: DivisiTaskRecord[] = ((): DivisiTaskRecord[] => {
    const todayStr = new Date().toISOString().split('T')[0];
    const divisionIds: TaskTemplate['divisiId'][] = ['persiapan', 'pengolahan', 'pemorsian', 'distribusi', 'cuci_ompreng'];
    return divisionIds.map(divId => createDefaultTasksForDateAndDivisi(todayStr, divId));
  })();

  // --- KEDATANGAN BARANG STORE ---
  public barangDatang: BarangDatang[] = [...initialBarangDatang];

  // --- MENU HARIAN STORE ---
  public menuHarian: MenuHarianRecord[] = [
    {
      id: 'MH-20260928-001',
      tanggalOperasional: (() => {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return d.toISOString().split('T')[0];
      })(),
      hari: 'Senin',
      hariTanggalFormatted: 'Senin, 28 September 2026',
      namaMenu: 'Nasi Putih, Ayam Krispy & Saus Tomat, Tempe Balado, Acar Timun & Wortel, Jeruk Madu',
      kategoriPorsi: 'Porsi Besar & Porsi Kecil',
      namaSppg: 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001',
      yayasan: 'YAYASAN HAFSHAWATY',
      kaSppg: 'Sri Rohayu, S. Pd',
      plog: 'Fitria, S. ST',
      plok: 'Muhammad Fadil, S.Akun',
      itemsPorsiKecil: [
        { nama: 'Nasi putih', harga: 1500 },
        { nama: 'Ayam krispy & saus tomat', harga: 2514 },
        { nama: 'Tempe balado', harga: 587 },
        { nama: 'Acar timun & wortel', harga: 835 },
        { nama: 'Jeruk madu', harga: 4295 },
      ],
      itemsPorsiBesar: [
        { nama: 'Nasi putih', harga: 2000 },
        { nama: 'Ayam krispy & saus tomat', harga: 2514 },
        { nama: 'Tempe balado', harga: 587 },
        { nama: 'Acar timun & wortel', harga: 835 },
        { nama: 'Jeruk madu', harga: 4295 },
      ],
      totalHargaKecil: 9731,
      totalHargaBesar: 10231,
      energiKkal: 698.9,
      proteinGram: 26.3,
      lemakGram: 27.9,
      karbohidratGram: 87.27,
      seratGram: 2.62,
      giziPorsiBesar: {
        energiKkal: 698.9,
        proteinGram: 26.3,
        lemakGram: 27.9,
        karbohidratGram: 87.27,
        seratGram: 2.62,
        keterangan: 'Sasaran SD Kelas 4-6, SMP, SMA / Bumil & Busui'
      },
      giziPorsiKecil: {
        energiKkal: 609,
        proteinGram: 24.8,
        lemakGram: 27.75,
        karbohidratGram: 67.37,
        seratGram: 2.62,
        keterangan: 'Sasaran PAUD, TK, SD Kelas 1-3 / Balita'
      },
      sasaran: { tk: 320, sd: 1150, smp: 640, sma: 420, balita: 180, bumil_busui: 98 },
      totalDistribusi: 2808,
      rincianKomponen: {
        karbohidrat: 'Nasi Putih',
        laukHewani: 'Ayam Krispy & Saus Tomat',
        laukNabati: 'Tempe Balado',
        sayur: 'Acar Timun & Wortel',
        buahSusu: 'Jeruk Madu'
      },
      catatanGizi: 'Memenuhi standar AKG harian program Makan Bergizi Gratis (MBG) Badan Gizi Nasional.',
      fotoMenuUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80',
      fotoFileName: 'menu-mbg-ayam-krispy.jpg',
      fotoFileSizeKb: 230,
      petugas: 'Ahli Gizi SPPG',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      updatedAt: new Date(Date.now() - 86400000).toISOString(),
      createdBy: 'Ahli Gizi SPPG'
    },
    {
      id: 'MH-20260929-001',
      tanggalOperasional: new Date().toISOString().split('T')[0],
      hari: 'Selasa',
      hariTanggalFormatted: 'Selasa, 29 September 2026',
      namaMenu: 'Nasi Putih, Telur Ceplok Bumbu Balado, Tahu Krispy & Abon Sapi, Tumis Sawi Putih & Wortel, Apel Red',
      kategoriPorsi: 'Porsi Besar & Porsi Kecil',
      namaSppg: 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001',
      yayasan: 'YAYASAN HAFSHAWATY',
      kaSppg: 'Sri Rohayu, S. Pd',
      plog: 'Fitria, S. ST',
      plok: 'Muhammad Fadil, S.Akun',
      itemsPorsiKecil: [
        { nama: 'Nasi putih', harga: 1500 },
        { nama: 'Telur ceplok bumbu balado', harga: 2400 },
        { nama: 'Tahu krispy & abon sapi', harga: 950 },
        { nama: 'Tumis sawi putih & wortel', harga: 850 },
        { nama: 'Apel red', harga: 3800 },
      ],
      itemsPorsiBesar: [
        { nama: 'Nasi putih', harga: 2000 },
        { nama: 'Telur ceplok bumbu balado', harga: 2400 },
        { nama: 'Tahu krispy & abon sapi', harga: 950 },
        { nama: 'Tumis sawi putih & wortel', harga: 850 },
        { nama: 'Apel red', harga: 3800 },
      ],
      totalHargaKecil: 9500,
      totalHargaBesar: 10000,
      energiKkal: 610.2,
      proteinGram: 13.1,
      lemakGram: 21.9,
      karbohidratGram: 88.34,
      seratGram: 3.66,
      giziPorsiBesar: {
        energiKkal: 610.2,
        proteinGram: 13.1,
        lemakGram: 21.9,
        karbohidratGram: 88.34,
        seratGram: 3.66,
        keterangan: 'Sasaran SD Kelas 4-6, SMP, SMA / Bumil & Busui'
      },
      giziPorsiKecil: {
        energiKkal: 520,
        proteinGram: 11.6,
        lemakGram: 21.75,
        karbohidratGram: 68.44,
        seratGram: 3.66,
        keterangan: 'Sasaran PAUD, TK, SD Kelas 1-3 / Balita'
      },
      sasaran: { tk: 320, sd: 1150, smp: 640, sma: 420, balita: 180, bumil_busui: 98 },
      totalDistribusi: 2808,
      rincianKomponen: {
        karbohidrat: 'Nasi Putih',
        laukHewani: 'Telur Ceplok Bumbu Balado',
        laukNabati: 'Tahu Krispy & Abon Sapi',
        sayur: 'Tumis Sawi Putih & Wortel',
        buahSusu: 'Apel Red'
      },
      catatanGizi: 'Memenuhi standar AKG harian program Makan Bergizi Gratis (MBG) Badan Gizi Nasional.',
      fotoMenuUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&auto=format&fit=crop&q=80',
      fotoFileName: 'menu-mbg-telur-balado.jpg',
      fotoFileSizeKb: 245,
      petugas: 'Ahli Gizi SPPG',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: 'Ahli Gizi SPPG'
    }
  ];

  // --- PENERIMA MANFAAT STORE DATA & METHODS ---
  public beneficiaryGroups: BeneficiaryGroup[] = [...initialBeneficiaryGroups];
  public beneficiaryLocations: BeneficiaryLocation[] = [...initialBeneficiaryLocations];
  public dailyBeneficiaryRecords: DailyBeneficiaryRecord[] = [];
  public beneficiaryAuditLogs: BeneficiaryAuditLog[] = [];
  public beneficiaryLockStatus: Record<string, { status: 'DRAFT' | 'FINAL'; finalizedBy?: string; finalizedAt?: string }> = {};

  // --- NUTRITION & FOOD MATERIAL PLANNING STORE ---
  public masterBahanPangan: MasterBahanPangan[] = [...initialMasterBahanPangan];
  public masterMenuResep: MasterMenuResep[] = [...initialMasterMenuResep];
  public nutritionPlans: NutritionPlan[] = [...initialNutritionPlans];
  public nutritionPlanItems: NutritionPlanItem[] = [...initialNutritionPlanItems];
  public rabPlans: RABPlan[] = [];
  public purchaseOrders: PurchaseOrderDocument[] = [];
  public documentTemplate: MasterDocumentTemplateConfig = JSON.parse(JSON.stringify(DEFAULT_MASTER_TEMPLATE_CONFIG));
  public foodWasteRecords: FoodWasteRecord[] = [...initialFoodWasteRecords];
  public petugasList: Petugas[] = [...initialPetugasList];
  public absensiPetugasRecords: AbsensiWajahRecord[] = [];
  public pengaturanLokasiSppg: PengaturanLokasiSppg = {
    id: 1,
    namaLokasi: 'SPPG Probolinggo Krejengan Temenggungan',
    latitude: -7.7819,
    longitude: 113.3894,
    radiusMeter: 15,
    updatedBy: 'System',
    updatedAt: new Date().toISOString()
  };
  public slipGajiList: SlipGajiHarian[] = [...initialSlipGajiList];
  public rekapAbsensiList: RekapAbsensiHarian[] = [...initialRekapAbsensiList];
  public bastDocuments: BastDocument[] = [...initialBastDocuments];
  public suhuPengolahan: any[] = [];
  public suhuMasukOmpreng: any[] = [];
  public organoleptikRecords: any[] = [];
  public appStateSync: Record<string, string> = {};

  // Global Config for RAB Tarifs & Pagu (persistent across all menu plannings)
  public globalTarifConfig: RABTarifConfig = {
    porsiKecil: 10000,
    porsiBesar: 15000,
    balita: 8500,
    bumilBusui: 12500
  };

  // Administration Etika Persuratan: Config for BAST numbering
  public bastNumberConfig = {
    startNumber: 1,
    digitCount: 4,
    kodeJenisSurat: 'BAST',
    kodeInstansi: 'SPPG-TMG',
    resetMonthly: true
  };

  public saveGlobalTarifConfig(newTarif: RABTarifConfig): RABTarifConfig {
    this.globalTarifConfig = {
      porsiKecil: Number(newTarif.porsiKecil) || 10000,
      porsiBesar: Number(newTarif.porsiBesar) || 15000,
      balita: Number(newTarif.balita) || 8500,
      bumilBusui: Number(newTarif.bumilBusui) || 12500
    };
    // Automatically synchronize all active/unlocked RAB plans
    this.rabPlans.forEach((plan, idx) => {
      if (plan.status !== 'Final' && plan.status !== 'Disetujui') {
        this.rabPlans[idx] = this.calculateRABPlan(plan.tanggalPelaksanaan, {
          ...plan,
          tarifConfig: this.globalTarifConfig
        });
      }
    });
    return this.globalTarifConfig;
  }

  // Helper method to compute and construct a synchronized RAB Plan
  public calculateRABPlan(
    tanggal: string,
    customData?: Partial<RABPlan>
  ): RABPlan {
    const defaultTarif: RABTarifConfig = this.globalTarifConfig || {
      porsiKecil: 10000,
      porsiBesar: 15000,
      balita: 8500,
      bumilBusui: 12500
    };

    const defaultKomposisi: RABKomposisiConfig = {
      bahanPanganPersen: 100, // Penyerapan Pagu Anggaran harus 100% untuk Belanja Bahan Baku
      operasionalPersen: 0,
      kemasanDistribusiPersen: 0
    };

    // 1. Get real-time beneficiary target counts & existing nutrition plan
    const existingPlan = this.nutritionPlans.find(p => p.tanggalPelaksanaan === tanggal);
    const benSummary = this.getBeneficiarySummaryForDate(tanggal);
    const pb = benSummary.portionBreakdown || {
      porsiBesar: 0,
      porsiKecil: 0,
      balita: 0,
      bumilBusui: 0
    };

    const planTargets = existingPlan?.targetCountsConfig;
    const hasAnyPlanning = Boolean(
      existingPlan ||
      (customData && ((customData.itemsBahanBaku && customData.itemsBahanBaku.length > 0) || (customData.biayaOperasionalItems && customData.biayaOperasionalItems.length > 0) || customData.namaMenu))
    );

    const resolvedKecil = customData?.targetCounts?.porsiKecil ?? planTargets?.porsiKecil ?? (hasAnyPlanning ? (pb.porsiKecil || 0) : 0);
    const resolvedBesar = customData?.targetCounts?.porsiBesar ?? planTargets?.porsiBesar ?? (hasAnyPlanning ? (pb.porsiBesar || 0) : 0);
    const resolvedBalita = customData?.targetCounts?.balita ?? planTargets?.balita ?? (hasAnyPlanning ? (pb.balita || 0) : 0);
    const resolvedBumil = customData?.targetCounts?.bumilBusui ?? planTargets?.bumilBusui ?? (hasAnyPlanning ? (pb.bumilBusui || 0) : 0);

    const targetCounts = {
      porsiKecil: resolvedKecil,
      porsiBesar: resolvedBesar,
      balita: resolvedBalita,
      bumilBusui: resolvedBumil,
      total: customData?.targetCounts?.total ?? (resolvedKecil + resolvedBesar + resolvedBalita + resolvedBumil)
    };

    const tarifConfig = customData?.tarifConfig || defaultTarif;
    const komposisiConfig = customData?.komposisiConfig || defaultKomposisi;

    // Calculate Total Pagu (Target Penyerapan 100% untuk Belanja Bahan Baku)
    const totalPaguAnggaran = (
      (targetCounts.porsiKecil * tarifConfig.porsiKecil) +
      (targetCounts.porsiBesar * tarifConfig.porsiBesar) +
      (targetCounts.balita * tarifConfig.balita) +
      (targetCounts.bumilBusui * tarifConfig.bumilBusui)
    );

    // Target penyerapan pagu belanja bahan baku adalah 100%
    const targetPenyerapanPagu = totalPaguAnggaran;
    const targetPlafondBahan = totalPaguAnggaran;

    // 2. Get menu name and ingredients from Nutrition Plan only (empty if no planning activity)
    const namaMenu = customData?.namaMenu ?? existingPlan?.menuName ?? '';

    // 3. Build Items Bahan Baku
    let itemsBahanBaku: RABItemBahan[] = [];
    if (customData?.itemsBahanBaku && customData.itemsBahanBaku.length > 0) {
      itemsBahanBaku = customData.itemsBahanBaku.map((it, idx) => {
        const kebutuhanKg = Number(it.kebutuhanKg) || 0;
        const hargaSatuan = Number(it.hargaSatuan) || 0;
        const matchingMaster = this.masterBahanPangan.find(m => m.namaBahan.toLowerCase() === (it.namaBahan || '').toLowerCase());
        const satuan = matchingMaster?.satuanPembelian || it.satuan || 'Kg';
        return {
          ...it,
          no: idx + 1,
          kebutuhanKg,
          satuan,
          hargaSatuan,
          subtotal: Math.round(kebutuhanKg * hargaSatuan)
        };
      });
    } else if (existingPlan?.ingredientsData && existingPlan.ingredientsData.length > 0) {
      itemsBahanBaku = existingPlan.ingredientsData.map((ing: any, idx: number) => {
        const matchingMaster = this.masterBahanPangan.find(m => m.namaBahan.toLowerCase() === (ing.bahanPangan || '').toLowerCase());
        const isTahu = (ing.bahanPangan || '').toLowerCase().includes('tahu');
        
        let kebutuhan: number | null = null;
        if (ing.pembulatan !== undefined && ing.pembulatan !== null && ing.pembulatan !== '-') {
          const rawStr = String(ing.pembulatan).trim();
          if (rawStr) {
            if (rawStr.includes(',') && !rawStr.includes('.')) {
              kebutuhan = Number(rawStr.replace(',', '.'));
            } else if (rawStr.includes('.') && !rawStr.includes(',')) {
              const parts = rawStr.split('.');
              if (parts.length === 2 && parts[1].length === 3 && Number(parts[0]) > 0 && !rawStr.startsWith('0.')) {
                kebutuhan = Number(parts.join(''));
              } else {
                kebutuhan = Number(rawStr);
              }
            } else {
              kebutuhan = Number(rawStr);
            }
          }
        }

        if (kebutuhan === null || isNaN(kebutuhan) || kebutuhan <= 0) {
          if (ing.totalPlusBuffer && !isNaN(Number(ing.totalPlusBuffer)) && Number(ing.totalPlusBuffer) > 0) {
            kebutuhan = Number(ing.totalPlusBuffer);
          } else if (ing.totalKebutuhan && !isNaN(Number(ing.totalKebutuhan)) && Number(ing.totalKebutuhan) > 0) {
            kebutuhan = Number(ing.totalKebutuhan);
          } else {
            // Compute from net weights and targetCounts if needed
            const bdd = Number(ing.bddPercent) || 100;
            const safeBdd = bdd > 0 ? bdd / 100 : 1;
            const reqKecil = ((Number(ing.porsiKecilNet || 0) / safeBdd) * targetCounts.porsiKecil) / 1000;
            const reqBesar = ((Number(ing.porsiBesarNet || 0) / safeBdd) * targetCounts.porsiBesar) / 1000;
            const reqBalita = ((Number(ing.balitaNet || 0) / safeBdd) * targetCounts.balita) / 1000;
            const reqBumil = ((Number(ing.bumilBusuiNet || 0) / safeBdd) * targetCounts.bumilBusui) / 1000;
            const totalKg = reqKecil + reqBesar + reqBalita + reqBumil;
            kebutuhan = Number((totalKg * 1.05).toFixed(2));
          }
        }

        const harga = Number(ing.hargaPerKg || matchingMaster?.hargaDasarPerKg || (isTahu ? 10000 : 15000));
        const satuan = matchingMaster?.satuanPembelian || ing.satuan || 'Kg';

        return {
          no: idx + 1,
          namaBahan: ing.bahanPangan || `Bahan ${idx + 1}`,
          kategori: matchingMaster?.kategori || (isTahu ? 'Lauk Nabati' : 'Bahan Pangan'),
          kebutuhanKg: kebutuhan,
          satuan,
          hargaSatuan: harga,
          subtotal: Math.round(kebutuhan * harga),
          sumberHarga: 'Harga Acuan Pasar SPPG'
        };
      });
    } else {
      // No planning activity: keep itemsBahanBaku empty
      itemsBahanBaku = [];
    }

    const totalBiayaBahanBaku = itemsBahanBaku.reduce((acc, it) => acc + it.subtotal, 0);

    // Compute bobot persen for each ingredient
    itemsBahanBaku = itemsBahanBaku.map(it => ({
      ...it,
      bobotPersen: totalBiayaBahanBaku > 0 ? Number(((it.subtotal / totalBiayaBahanBaku) * 100).toFixed(1)) : 0
    }));

    // 4. Build Biaya Operasional (Empty unless explicitly inputted by admin/akuntan)
    const biayaOperasionalItems: RABBiayaItem[] = Array.isArray(customData?.biayaOperasionalItems)
      ? customData.biayaOperasionalItems
      : [];
    const biayaKemasanDistribusiItems: RABBiayaItem[] = []; // Kemasan & BBM Distribusi Dihapus

    const totalBiayaOperasional = biayaOperasionalItems.reduce((acc, it) => acc + it.subtotal, 0);
    const totalBiayaKemasanDistribusi = 0; // Dihapus

    const cadanganTakTerduga = customData?.cadanganTakTerduga ?? (hasAnyPlanning ? Math.round(totalPaguAnggaran * 0.02) : 0);
    const grandTotalRAB = totalBiayaBahanBaku + totalBiayaOperasional + cadanganTakTerduga;

    const sisaAnggaranPagu = totalPaguAnggaran - totalBiayaBahanBaku;
    const selisihPlafondBahan = sisaAnggaranPagu;
    const persentaseSerapanPagu = totalPaguAnggaran > 0 ? Number(((totalBiayaBahanBaku / totalPaguAnggaran) * 100).toFixed(1)) : 0;
    const persentaseFoodCost = persentaseSerapanPagu;
    const biayaPerPorsiRataRata = targetCounts.total > 0 ? Math.round(grandTotalRAB / targetCounts.total) : 0;

    // Status Evaluation: Penyerapan PAGU Anggaran harus 100%
    let statusKelayakan: 'HEMAT_EFISIEN' | 'OPTIMAL_SESUAI_PAGU' | 'PERINGATAN_OVER_BUDGET' = 'HEMAT_EFISIEN';
    let keteranganStatus = 'Belum ada aktivitas perencanaan kebutuhan bahan pangan untuk tanggal ini.';

    if (itemsBahanBaku.length > 0 || totalPaguAnggaran > 0) {
      if (persentaseSerapanPagu > 100) {
        statusKelayakan = 'PERINGATAN_OVER_BUDGET';
        keteranganStatus = `Belanja bahan baku (${persentaseSerapanPagu}%) melebihi Pagu Anggaran 100% (Defisit Rp ${Math.abs(sisaAnggaranPagu).toLocaleString('id-ID')}). Perlu penyesuaian gramatur atau harga satuan.`;
      } else if (persentaseSerapanPagu < 98) {
        statusKelayakan = 'HEMAT_EFISIEN';
        keteranganStatus = `Penyerapan Pagu Anggaran baru mencapai ${persentaseSerapanPagu}% (Target: 100%). Terdapat sisa alokasi Rp ${sisaAnggaranPagu.toLocaleString('id-ID')} yang belum terserap maksimal untuk bahan baku.`;
      } else {
        statusKelayakan = 'OPTIMAL_SESUAI_PAGU';
        keteranganStatus = `Penyerapan Pagu Anggaran sangat presisi & optimal 100% (${persentaseSerapanPagu}%). Seluruh pagu teralokasikan tuntas untuk belanja bahan baku.`;
      }
    }

    // Pareto Top Cost Drivers
    const sortedItems = [...itemsBahanBaku].sort((a, b) => b.subtotal - a.subtotal);
    const topCostDrivers = sortedItems.slice(0, 5).map(it => ({
      namaBahan: it.namaBahan,
      subtotal: it.subtotal,
      persen: totalBiayaBahanBaku > 0 ? Number(((it.subtotal / totalBiayaBahanBaku) * 100).toFixed(1)) : 0
    }));

    const analisis: RABAnalisisKelayakan = {
      totalPaguAnggaran,
      targetPlafondBahan: totalPaguAnggaran,
      targetPenyerapanPagu,
      totalRealisasiBahan: totalBiayaBahanBaku,
      selisihPlafondBahan: sisaAnggaranPagu,
      sisaAnggaranPagu,
      persentaseFoodCost: persentaseSerapanPagu,
      persentaseSerapanPagu,
      biayaPerPorsiRataRata,
      statusKelayakan,
      keteranganStatus,
      topCostDrivers
    };

    const nowStr = new Date().toISOString();
    return {
      id: customData?.id || `RAB-${tanggal.replace(/-/g, '')}-001`,
      tanggalPelaksanaan: tanggal,
      namaMenu,
      status: customData?.status || 'Draft',
      targetCounts,
      tarifConfig,
      komposisiConfig,
      totalPaguAnggaran,
      itemsBahanBaku,
      totalBiayaBahanBaku,
      biayaOperasionalItems,
      totalBiayaOperasional,
      biayaKemasanDistribusiItems,
      totalBiayaKemasanDistribusi,
      cadanganTakTerduga,
      grandTotalRAB,
      analisis,
      catatan: customData?.catatan || 'Rencana Anggaran Belanja (RAB) terintegrasi otomatis dengan Data Sasaran Penerima Manfaat & Lembar Kerja Gizi SPPG.',
      penanggungJawab: customData?.penanggungJawab || {
        nutritionistName: 'Rina Wijaya, S.Gz., M.Gizi',
        kepalaSppgName: 'Sri Rohayu, S. Pd',
        bendaharaName: 'Hj. Siti Aminah, S.E.'
      },
      createdAt: customData?.createdAt || nowStr,
      updatedAt: nowStr,
      approvedAt: customData?.approvedAt,
      approvedBy: customData?.approvedBy
    };
  }

  public getOrCreateRABForDate(tanggal: string): RABPlan {
    const existingIdx = this.rabPlans.findIndex(r => r.tanggalPelaksanaan === tanggal);
    const existingPlan = this.nutritionPlans.find(p => p.tanggalPelaksanaan === tanggal);

    if (existingIdx >= 0) {
      const existingRAB = this.rabPlans[existingIdx];

      // If a nutrition plan exists for this date, automatically sync RAB items with latest ingredientsData (Tabel Pembulatan)
      if (existingPlan && existingPlan.ingredientsData && existingPlan.ingredientsData.length > 0) {
        // Keep custom hargaSatuan if user customized prices in RAB
        const oldPriceMap = new Map<string, number>();
        (existingRAB.itemsBahanBaku || []).forEach(item => {
          if (item.namaBahan) {
            oldPriceMap.set(item.namaBahan.toLowerCase(), item.hargaSatuan);
          }
        });

        const updated = this.calculateRABPlan(tanggal, {
          id: existingRAB.id,
          status: existingRAB.status,
          approvedAt: existingRAB.approvedAt,
          approvedBy: existingRAB.approvedBy,
          createdAt: existingRAB.createdAt,
          biayaOperasionalItems: existingRAB.biayaOperasionalItems,
          catatan: existingRAB.catatan,
          penanggungJawab: existingRAB.penanggungJawab
        });

        if (updated.itemsBahanBaku) {
          updated.itemsBahanBaku = updated.itemsBahanBaku.map(item => {
            const oldPrice = oldPriceMap.get(item.namaBahan.toLowerCase());
            if (oldPrice && oldPrice > 0) {
              const hargaSatuan = oldPrice;
              return {
                ...item,
                hargaSatuan,
                subtotal: Math.round(item.kebutuhanKg * hargaSatuan)
              };
            }
            return item;
          });

          updated.totalBiayaBahanBaku = updated.itemsBahanBaku.reduce((sum, i) => sum + i.subtotal, 0);
          updated.grandTotalRAB = updated.totalBiayaBahanBaku + updated.totalBiayaOperasional + updated.cadanganTakTerduga;
          updated.analisis.totalRealisasiBahan = updated.totalBiayaBahanBaku;
          updated.analisis.selisihPlafondBahan = updated.totalPaguAnggaran - updated.totalBiayaBahanBaku;
          updated.analisis.sisaAnggaranPagu = updated.analisis.selisihPlafondBahan;
          updated.analisis.persentaseSerapanPagu = updated.totalPaguAnggaran > 0 ? Number(((updated.totalBiayaBahanBaku / updated.totalPaguAnggaran) * 100).toFixed(1)) : 0;
          updated.analisis.persentaseFoodCost = updated.analisis.persentaseSerapanPagu;
        }

        this.rabPlans[existingIdx] = updated;
        return updated;
      }

      if (existingRAB && existingRAB.itemsBahanBaku) {
        existingRAB.itemsBahanBaku = existingRAB.itemsBahanBaku.map(item => {
          const matchingMaster = this.masterBahanPangan.find(m => m.namaBahan.toLowerCase() === (item.namaBahan || '').toLowerCase());
          if (matchingMaster && matchingMaster.satuanPembelian) {
            return { ...item, satuan: matchingMaster.satuanPembelian };
          }
          return item;
        });
      }

      return existingRAB;
    }

    const computed = this.calculateRABPlan(tanggal);
    if (existingPlan) {
      this.rabPlans.push(computed);
    }
    return computed;
  }

  // --- PURCHASE ORDER (PO) CONSOLIDATION & DAILY GENERATION ALGORITHM ---
  public aggregatePeriodPO(startDate: string, datesOverride?: string[], syncData?: {
    rabBahanBaku?: any[];
    rabOpBarang?: any[];
    operasionalLainnya?: any[];
  }): {
    poBahanBaku: Partial<PurchaseOrderDocument>;
    poOperasional: Partial<PurchaseOrderDocument>;
    dailyPOBahanBaku: PurchaseOrderDocument[];
    dailyPOOperasional: PurchaseOrderDocument[];
    batchId: string;
    periodeDates: string[];
    periodSummary: {
      totalBahanBaku: number;
      totalOperasional: number;
      grandTotal: number;
      totalPorsi5Hari: number;
    };
  } {
    let dates: string[] = [];
    if (datesOverride && datesOverride.length > 0) {
      dates = datesOverride.slice(0, 5);
    } else {
      const start = new Date(startDate || new Date().toISOString().split('T')[0]);
      for (let i = 0; i < 5; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        dates.push(d.toISOString().split('T')[0]);
      }
    }

    const pStart = dates[0];
    const pEnd = dates[dates.length - 1];
    const batchId = `BATCH-${pStart.replace(/-/g, '')}-5D`;

    const defaultSupplier: POSupplier = {
      name: 'KOPERASI KONSUMEN ZANTARA',
      address: 'Dusun Krajan RT/RW 003/004, Temenggungan, Krejengan, Probolinggo',
      contact: '082319871985'
    };

    const defaultShipTo: POShipTo = {
      name: 'SPPG KREJENGAN TEMENGGUNGAN',
      address: 'Kantor Kesekretariatan SPPG, Temenggungan, Krejengan, Probolinggo',
      contact: '082333141643'
    };

    const rabs = dates.map(d => this.getOrCreateRABForDate(d));
    const extractIsoDate = (val?: string): string => {
      const m = String(val || '').match(/\d{4}-\d{2}-\d{2}/);
      return m ? m[0] : '';
    };

    // Array 5 PO Harian Bahan Baku & 5 PO Harian Operasional
    const dailyPOBahanBaku: PurchaseOrderDocument[] = [];
    const dailyPOOperasional: PurchaseOrderDocument[] = [];

    let overallBahanTotal = 0;
    let overallOpsTotal = 0;
    let overallPorsiTotal = 0;

    dates.forEach((d, idx) => {
      const r = rabs[idx];
      const pB = (r.targetCounts?.porsiBesar || 0) + (r.targetCounts?.bumilBusui || 0);
      const pK = (r.targetCounts?.porsiKecil || 0) + (r.targetCounts?.balita || 0);
      const dayPorsi = pB + pK;
      overallPorsiTotal += dayPorsi;

      // 1. Sinkronisasi Item Bahan Baku Harian sesuai tanggal d (kosong [] bila RAB Bahan Baku tanggal d kosong)
      let sourceBahanBaku: any[] = [];
      if (syncData && Array.isArray(syncData.rabBahanBaku)) {
        sourceBahanBaku = syncData.rabBahanBaku.filter((item: any) => {
          const tgl = extractIsoDate(item.tanggalPelaksanaan || item.tanggal || item.periode);
          return tgl === d;
        });
      }
      if (sourceBahanBaku.length === 0 && r.itemsBahanBaku && r.itemsBahanBaku.length > 0) {
        sourceBahanBaku = r.itemsBahanBaku;
      }

      const itemsBahan: POItem[] = sourceBahanBaku.map((item: any, iIdx: number) => {
        const name = item.namaBarang || item.namaBahan || 'Bahan Baku';
        const key = name.trim().toLowerCase();
        const masterMatch = this.masterBahanPangan.find(m => m.namaBahan.toLowerCase() === key);
        const unit = item.satuan || masterMatch?.satuanPembelian || 'Kg';
        const price = Number(item.hargaSatuan ?? masterMatch?.hargaDasarPerKg ?? 0);
        const qty = item.pembulatan !== undefined ? item.pembulatan : (item.totalKebutuhanKg !== undefined ? item.totalKebutuhanKg : (item.kebutuhanKg !== undefined ? item.kebutuhanKg : (item.jumlah !== undefined ? item.jumlah : 1)));
        const total = item.totalAnggaran !== undefined ? Number(item.totalAnggaran) : Math.round(Number(qty) * price);
        return {
          no: iIdx + 1,
          details: name,
          qty: Math.round(Number(qty) * 100) / 100,
          unit,
          unitPrice: price,
          totalPrice: total,
          category: 'Bahan Baku'
        };
      });

      const dayBahanAmount = itemsBahan.reduce((sum, i) => sum + i.totalPrice, 0);
      overallBahanTotal += dayBahanAmount;

      const dateClean = d.replace(/-/g, '');

      // Hitung tanggal target tiba: 1 hari sebelum tanggal pemesanan/menu (H-1)
      const dParts = d.split('-');
      const menuDateObj = new Date(Number(dParts[0]), Number(dParts[1]) - 1, Number(dParts[2]));
      const arrivalDateObj = new Date(menuDateObj);
      arrivalDateObj.setDate(arrivalDateObj.getDate() - 1);
      const arrY = arrivalDateObj.getFullYear();
      const arrM = String(arrivalDateObj.getMonth() + 1).padStart(2, '0');
      const arrD = String(arrivalDateObj.getDate()).padStart(2, '0');
      const targetArrivalDate = `${arrY}-${arrM}-${arrD}`;

      const dailyPOBahanDoc: PurchaseOrderDocument = {
        id: `PO-${d}-BB-${batchId}`,
        poNumber: `040-H${idx + 1}/PO-SPPG/HAF/${dateClean}`,
        poType: 'Bahan Baku',
        periodeBatchId: batchId,
        dayIndex: idx + 1,
        dayLabel: `Hari ${idx + 1} dari 5 (Menu: ${d} | Tiba: ${targetArrivalDate})`,
        periodeStartDate: pStart,
        periodeEndDate: pEnd,
        periodeDates: dates,
        date: d,
        orderDate: d,
        targetArrivalDate: targetArrivalDate,
        estimatedArrival: `${targetArrivalDate} Pkl 16:00 WIB (H-1)`,
        porsiBesar: pB,
        porsiKecil: pK,
        totalPorsi: dayPorsi,
        menuSummary: itemsBahan.length > 0 ? (r.namaMenu || 'MENU PANGAN SPPG HARIAN') : '-',
        supplier: defaultSupplier,
        shipTo: defaultShipTo,
        pemesan: 'Muhammad Fadil, S. Akun',
        approvedBy: 'SRI ROHAYU, S. Pd',
        approvedTitle: 'Kepala Satuan Pelayanan Pemenuhan Gizi',
        items: itemsBahan,
        totalAmount: dayBahanAmount,
        additionalNotes: `Tanggal Pemesanan (Menu): ${d}. Target Tiba / Kedatangan Barang (H-1): ${targetArrivalDate} pkl 16:00 WIB (Satu hari sebelum tanggal masak).`,
        status: 'Draft',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      dailyPOBahanBaku.push(dailyPOBahanDoc);

      // 2. Sinkronisasi Item Operasional Harian sesuai tanggal d (kosong [] bila RAB Operasional tanggal d kosong)
      let sourceOpBarang: any[] = [];
      if (syncData && Array.isArray(syncData.rabOpBarang)) {
        sourceOpBarang = syncData.rabOpBarang.filter((item: any) => {
          const tgl = extractIsoDate(item.tanggalPelaksanaan || item.tanggal || item.periode);
          return tgl === d;
        });
      } else if (r.biayaOperasionalItems && r.biayaOperasionalItems.length > 0) {
        sourceOpBarang = r.biayaOperasionalItems;
      }

      let sourceOpLainnya: any[] = [];
      if (syncData && Array.isArray(syncData.operasionalLainnya)) {
        sourceOpLainnya = syncData.operasionalLainnya.filter((item: any) => {
          const tgl = extractIsoDate(item.tanggalTransaksi || item.tanggal || item.periode);
          return tgl === d;
        });
      }

      const itemsOpBarang: POItem[] = sourceOpBarang.map((item: any) => ({
        no: 0,
        details: item.namaBarang || item.namaItem || 'Operasional Barang Dapur',
        qty: Math.round((Number(item.jumlah || item.volume || 1)) * 100) / 100,
        unit: item.satuan || 'Paket',
        unitPrice: Number(item.hargaSatuan || 0),
        totalPrice: item.totalAnggaran !== undefined
          ? Number(item.totalAnggaran)
          : Math.round((Number(item.jumlah || item.volume || 1)) * (Number(item.hargaSatuan || 0))),
        category: 'Operasional'
      }));

      const itemsOpLainnya: POItem[] = sourceOpLainnya.map((item: any) => {
        const price = Number(item.biayaSatuan !== undefined ? item.biayaSatuan : (item.jumlahBiaya || 0));
        return {
          no: 0,
          details: item.namaPengeluaran || item.keterangan || 'Operasional Lainnya (Utilitas/Lab)',
          qty: 1,
          unit: item.satuan || item.kategori || 'Bulan',
          unitPrice: price,
          totalPrice: Number(item.jumlahBiaya !== undefined ? item.jumlahBiaya : price),
          category: 'Operasional'
        };
      });

      // Gabungkan menjadi satu list utuh item operasional
      const itemsOps: POItem[] = [...itemsOpBarang, ...itemsOpLainnya].map((it, oIdx) => ({
        ...it,
        no: oIdx + 1
      }));

      const dayOpsAmount = itemsOps.reduce((sum, i) => sum + i.totalPrice, 0);
      overallOpsTotal += dayOpsAmount;

      const dailyPOOpsDoc: PurchaseOrderDocument = {
        id: `PO-${d}-OPS-${batchId}`,
        poNumber: `041-H${idx + 1}/PO-SPPG/HAF/${dateClean}`,
        poType: 'Operasional',
        periodeBatchId: batchId,
        dayIndex: idx + 1,
        dayLabel: `Hari ${idx + 1} dari 5 (Menu: ${d} | Tiba: ${targetArrivalDate})`,
        periodeStartDate: pStart,
        periodeEndDate: pEnd,
        periodeDates: dates,
        date: d,
        orderDate: d,
        targetArrivalDate: targetArrivalDate,
        estimatedArrival: `${targetArrivalDate} Pkl 16:00 WIB (H-1)`,
        porsiBesar: pB,
        porsiKecil: pK,
        totalPorsi: dayPorsi,
        menuSummary: itemsOps.length > 0 ? `PENGADAAN BARANG & OPERASIONAL LAINNYA (${d})` : '-',
        supplier: defaultSupplier,
        shipTo: defaultShipTo,
        pemesan: 'Muhammad Fadil, S. Akun',
        approvedBy: 'SRI ROHAYU, S. Pd',
        approvedTitle: 'Kepala Satuan Pelayanan Pemenuhan Gizi',
        items: itemsOps,
        totalAmount: dayOpsAmount,
        additionalNotes: `Tanggal Pemesanan: ${d}. Target Tiba / Realisasi (H-1): ${targetArrivalDate} pkl 16:00 WIB. Konsolidasi gabungan RAB Operasional Pengadaan Barang & Operasional Lainnya.`,
        status: 'Draft',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      dailyPOOperasional.push(dailyPOOpsDoc);
    });

    // Integrated / Summary fallback objects for 5-Day Period
    const poBahanBaku: Partial<PurchaseOrderDocument> = {
      poType: 'Bahan Baku',
      periodeBatchId: batchId,
      periodeStartDate: pStart,
      periodeEndDate: pEnd,
      periodeDates: dates,
      poNumber: `040-BATCH/PO-SPPG/HAF/${pStart.replace(/-/g, '')}`,
      date: pStart,
      estimatedArrival: `${pStart} s/d ${pEnd}`,
      porsiBesar: dailyPOBahanBaku.reduce((s, d) => s + d.porsiBesar, 0),
      porsiKecil: dailyPOBahanBaku.reduce((s, d) => s + d.porsiKecil, 0),
      totalPorsi: overallPorsiTotal,
      menuSummary: dailyPOBahanBaku.map(d => `${d.dayLabel.split(' ')[0]}: ${d.menuSummary}`).join(' | '),
      supplier: defaultSupplier,
      shipTo: defaultShipTo,
      pemesan: 'Muhammad Fadil, S. Akun',
      approvedBy: 'SRI ROHAYU, S. Pd',
      approvedTitle: 'Kepala Satuan Pelayanan Pemenuhan Gizi',
      items: dailyPOBahanBaku[0]?.items || [],
      totalAmount: overallBahanTotal,
      status: 'Draft'
    };

    const poOperasional: Partial<PurchaseOrderDocument> = {
      poType: 'Operasional',
      periodeBatchId: batchId,
      periodeStartDate: pStart,
      periodeEndDate: pEnd,
      periodeDates: dates,
      poNumber: `041-BATCH/PO-SPPG/HAF/${pStart.replace(/-/g, '')}`,
      date: pStart,
      estimatedArrival: `${pStart} s/d ${pEnd}`,
      porsiBesar: dailyPOOperasional.reduce((s, d) => s + d.porsiBesar, 0),
      porsiKecil: dailyPOOperasional.reduce((s, d) => s + d.porsiKecil, 0),
      totalPorsi: overallPorsiTotal,
      menuSummary: overallOpsTotal > 0 ? 'OPERASIONAL DAPUR PERIODE 5 HARI (SISTEM HARIAN)' : '-',
      supplier: defaultSupplier,
      shipTo: defaultShipTo,
      pemesan: 'Muhammad Fadil, S. Akun',
      approvedBy: 'SRI ROHAYU, S. Pd',
      approvedTitle: 'Kepala Satuan Pelayanan Pemenuhan Gizi',
      items: dailyPOOperasional[0]?.items || [],
      totalAmount: overallOpsTotal,
      status: 'Draft'
    };

    return {
      batchId,
      poBahanBaku,
      poOperasional,
      dailyPOBahanBaku,
      dailyPOOperasional,
      periodeDates: dates,
      periodSummary: {
        totalBahanBaku: overallBahanTotal,
        totalOperasional: overallOpsTotal,
        grandTotal: overallBahanTotal + overallOpsTotal,
        totalPorsi5Hari: overallPorsiTotal
      }
    };
  }

  public ensureInitialPOs() {
    // Jangan membuat PO otomatis ketika admin belum menerbitkan atau belum ada input RAB.
  }

  public getAllPO(): PurchaseOrderDocument[] {
    this.ensureInitialPOs();
    return this.purchaseOrders;
  }

  public getSupplierPortalPOs(): PurchaseOrderDocument[] {
    this.ensureInitialPOs();
    return this.purchaseOrders.filter(p => p.status !== 'Draft');
  }

  public confirmPOByAdmin(poId: string, confirmedBy?: string, notes?: string): PurchaseOrderDocument | null {
    this.ensureInitialPOs();
    const targetPOs = this.purchaseOrders.filter(p => p.id === poId || p.poNumber === poId || p.periodeBatchId === poId);
    if (targetPOs.length === 0) return null;

    const now = new Date().toISOString();
    targetPOs.forEach(po => {
      po.status = 'Dikonfirmasi Admin';
      po.adminConfirmation = {
        isConfirmed: true,
        confirmedAt: now,
        confirmedBy: confirmedBy || 'SRI ROHAYU, S. Pd (Kepala SPPG)',
        notes: notes || 'PO telah diverifikasi dan dikonfirmasi resmi oleh Admin SPPG untuk dibelanjakan oleh Supplier.'
      };
      po.updatedAt = now;
    });

    this.addNotification(
      'Perencanaan Bahan',
      'PO Dikonfirmasi Admin SPPG',
      `PO ${targetPOs[0].poNumber} telah dikonfirmasi oleh Admin dan sekarang tampil di Status Pemesanan Portal Supplier.`,
      'success',
      '/portal-supplier'
    );

    return targetPOs[0];
  }

  public confirmPOBatchByAdmin(poIds: string[], confirmedBy?: string, notes?: string): PurchaseOrderDocument[] {
    this.ensureInitialPOs();
    const confirmed: PurchaseOrderDocument[] = [];
    poIds.forEach(id => {
      const res = this.confirmPOByAdmin(id, confirmedBy, notes);
      if (res && !confirmed.some(c => c.id === res.id)) {
        confirmed.push(res);
      }
    });
    return confirmed;
  }

  public updatePOSupplierShoppingProgress(
    poId: string,
    status: PurchaseOrderDocument['status'],
    supplierData?: {
      acceptedBy?: string;
      driverName?: string;
      driverPhone?: string;
      driverPlate?: string;
      checkedItemIndexes?: number[];
      notes?: string;
    }
  ): PurchaseOrderDocument | null {
    this.ensureInitialPOs();
    const targetPOs = this.purchaseOrders.filter(p => p.id === poId || p.poNumber === poId);
    if (targetPOs.length === 0) return null;

    const now = new Date().toISOString();
    targetPOs.forEach(po => {
      po.status = status;
      po.supplierShoppingStatus = {
        ...(po.supplierShoppingStatus || {}),
        isAccepted: true,
        acceptedAt: po.supplierShoppingStatus?.acceptedAt || now,
        acceptedBy: supplierData?.acceptedBy || po.supplierShoppingStatus?.acceptedBy || 'Petugas Pengadaan Supplier',
        isShopping: status === 'Diproses Belanja' || po.supplierShoppingStatus?.isShopping,
        shoppingStartedAt: status === 'Diproses Belanja' ? now : po.supplierShoppingStatus?.shoppingStartedAt,
        isDispatched: status === 'Dikirim Supplier' || po.supplierShoppingStatus?.isDispatched,
        dispatchedAt: status === 'Dikirim Supplier' ? now : po.supplierShoppingStatus?.dispatchedAt,
        driverName: supplierData?.driverName || po.supplierShoppingStatus?.driverName,
        driverPhone: supplierData?.driverPhone || po.supplierShoppingStatus?.driverPhone,
        driverPlate: supplierData?.driverPlate || po.supplierShoppingStatus?.driverPlate,
        checkedItemIndexes: supplierData?.checkedItemIndexes !== undefined ? supplierData.checkedItemIndexes : po.supplierShoppingStatus?.checkedItemIndexes,
        notes: supplierData?.notes || po.supplierShoppingStatus?.notes
      };

      if (status === 'Dikonfirmasi Supplier') {
        po.supplierConfirmation = {
          isConfirmed: true,
          confirmedAt: now,
          confirmedBy: supplierData?.acceptedBy || 'Koperasi Zantara',
          notes: supplierData?.notes || 'Pesanan telah diterima & disanggupi untuk dibelanjakan'
        };
      }
      po.updatedAt = now;
    });

    return targetPOs[0];
  }

  public savePOBatch(batch: Partial<PurchaseOrderDocument>[]): PurchaseOrderDocument[] {
    const saved: PurchaseOrderDocument[] = [];
    batch.forEach(item => {
      saved.push(this.savePO(item));
    });
    return saved;
  }

  public confirmPOBySupplier(poId: string, confirmedBy?: string, notes?: string): PurchaseOrderDocument | null {
    const targetPOs = this.purchaseOrders.filter(p => p.id === poId || p.poNumber === poId || p.periodeBatchId === poId);
    if (targetPOs.length === 0) return null;

    const now = new Date().toISOString();
    targetPOs.forEach(po => {
      po.status = 'Dikonfirmasi Supplier';
      po.supplierConfirmation = {
        isConfirmed: true,
        confirmedAt: now,
        confirmedBy: confirmedBy || 'Koperasi Zantara',
        notes: notes || 'PO Harian telah diterima dan disetujui untuk dikirimkan sesuai jadwal.'
      };
      po.updatedAt = now;
    });

    return targetPOs[0];
  }

  public savePO(data: Partial<PurchaseOrderDocument>): PurchaseOrderDocument {
    const existingIdx = this.purchaseOrders.findIndex(p => p.id === data.id);
    const now = new Date().toISOString();

    const orderDate = data.orderDate || data.date || now.split('T')[0];
    let targetArrivalDate = data.targetArrivalDate;
    if (!targetArrivalDate && orderDate) {
      const parts = orderDate.split('-');
      if (parts.length === 3) {
        const dObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        dObj.setDate(dObj.getDate() - 1);
        const y = dObj.getFullYear();
        const m = String(dObj.getMonth() + 1).padStart(2, '0');
        const d = String(dObj.getDate()).padStart(2, '0');
        targetArrivalDate = `${y}-${m}-${d}`;
      }
    }

    const poDoc: PurchaseOrderDocument = {
      id: data.id || `PO-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      poNumber: data.poNumber || `PO-${Date.now()}`,
      poType: data.poType || 'Bahan Baku',
      periodeStartDate: data.periodeStartDate || now.split('T')[0],
      periodeEndDate: data.periodeEndDate || now.split('T')[0],
      periodeDates: data.periodeDates || [],
      date: orderDate,
      orderDate: orderDate,
      targetArrivalDate: targetArrivalDate || orderDate,
      estimatedArrival: data.estimatedArrival || (targetArrivalDate ? `${targetArrivalDate} Pkl 16:00 WIB (H-1)` : now.split('T')[0]),
      porsiBesar: data.porsiBesar || 0,
      porsiKecil: data.porsiKecil || 0,
      totalPorsi: (data.porsiBesar || 0) + (data.porsiKecil || 0),
      menuSummary: data.menuSummary || '',
      supplier: data.supplier || { name: 'KOPERASI KONSUMEN ZANTARA', address: '', contact: '' },
      shipTo: data.shipTo || { name: 'SPPG KREJENGAN TEMENGGUNGAN', address: '', contact: '' },
      pemesan: data.pemesan || 'Muhammad Fadil, S. Akun',
      approvedBy: data.approvedBy || 'SRI ROHAYU, S. Pd',
      approvedTitle: data.approvedTitle || 'Kepala Satuan Pelayanan Pemenuhan Gizi',
      items: data.items || [],
      totalAmount: data.totalAmount || (data.items || []).reduce((sum, i) => sum + i.totalPrice, 0),
      additionalNotes: data.additionalNotes || '',
      status: data.status || 'Draft',
      createdAt: data.createdAt || now,
      updatedAt: now
    };

    if (existingIdx >= 0) {
      this.purchaseOrders[existingIdx] = poDoc;
    } else {
      this.purchaseOrders.unshift(poDoc);
    }

    return poDoc;
  }

  public deletePO(id: string): boolean {
    const initialLen = this.purchaseOrders.length;
    this.purchaseOrders = this.purchaseOrders.filter(p => p.id !== id);
    return this.purchaseOrders.length < initialLen;
  }


  public getTargetCountForDateAndGroup(tanggal: string, groupNama: string): number {
    const summary = this.getBeneficiarySummaryForDate(tanggal);
    const pb = summary.portionBreakdown;
    const target = (groupNama || '').toUpperCase();

    let count = 0;
    if (target.includes('PORSI BESAR') || target.includes('SD KELAS 4-6') || target.includes('SMA') || target.includes('SMP')) {
      count = pb?.porsiBesar || 0;
    } else if (target.includes('PORSI KECIL') || target.includes('SD KELAS 1-3') || target.includes('PAUD') || target.includes('TK')) {
      count = pb?.porsiKecil || 0;
    } else if (target.includes('BALITA')) {
      count = pb?.balita || 0;
    } else if (target.includes('HAMIL') || target.includes('MENYUSUI') || target.includes('BUMIL') || target.includes('BUSUI')) {
      count = pb?.bumilBusui || 0;
    } else if (target.includes('GURU') || target.includes('STAF')) {
      count = summary.totalGuru || 0;
    } else {
      const recs = this.getBeneficiaryRecordsForDate(tanggal);
      const filtered = recs.filter(r => {
        const gName = (r.groupNama || '').toUpperCase();
        return gName.includes(target) || target.includes(gName) || (r.kategori && r.kategori.toUpperCase().includes(target));
      });
      if (filtered.length > 0) {
        count = filtered.reduce((acc, curr) => acc + curr.totalPenerima, 0);
      } else {
        count = summary.totalPenerima || 0;
      }
    }

    // Fallback: calculate directly from beneficiaryGroups & lembagaList if count is 0
    if (count === 0 && Array.isArray(this.beneficiaryGroups) && this.beneficiaryGroups.length > 0) {
      let fallbackSum = 0;
      this.beneficiaryGroups.forEach(g => {
        const gKlas = g.klasifikasiPorsi || 'Porsi Besar';
        const isMatch = (
          (target.includes('PORSI BESAR') && gKlas === 'Porsi Besar') ||
          (target.includes('PORSI KECIL') && gKlas === 'Porsi Kecil') ||
          (target.includes('BALITA') && (gKlas === 'Balita' || g.nama.toUpperCase().includes('BALITA'))) ||
          ((target.includes('BUMIL') || target.includes('BUSUI') || target.includes('HAMIL') || target.includes('MENYUSUI')) && (gKlas === 'Bumil & Busui' || g.nama.toUpperCase().includes('HAMIL') || g.nama.toUpperCase().includes('MENYUSUI')))
        );
        if (isMatch) {
          if (Array.isArray(g.lembagaList) && g.lembagaList.length > 0) {
            g.lembagaList.forEach(l => {
              const tSiswa = Number(l.targetSiswa) || 0;
              const tGuru = Number(l.targetGuru) || 0;
              const tBalita = Number(l.targetBalita) || 0;
              const tBumil = Number(l.targetBumilBusui) || 0;
              if (target.includes('BALITA')) fallbackSum += (tBalita || tSiswa);
              else if (target.includes('BUMIL') || target.includes('BUSUI') || target.includes('HAMIL')) fallbackSum += (tBumil || tSiswa);
              else fallbackSum += (tSiswa + tGuru);
            });
          }
        }
      });
      if (fallbackSum > 0) return fallbackSum;
    }

    if (count > 0) return count;

    if (target.includes('PORSI BESAR')) return 618;
    if (target.includes('PORSI KECIL')) return 481;
    if (target.includes('BALITA')) return 100;
    if (target.includes('BUMIL') || target.includes('BUSUI')) return 51;

    return summary.totalPenerima || 1250;
  }

  public resolveBeneficiaryContact(opts: {
    locationId?: string;
    groupId?: string;
    namaInstansi?: string;
    groupNama?: string;
  }): { picNama: string; telepon: string; kepalaNama: string } {
    const cleanInstansi = String(opts.namaInstansi || '').replace(' (Guru)', '').trim().toLowerCase();
    const cleanGroupNama = String(opts.groupNama || '').trim().toLowerCase();
    const loc = this.beneficiaryLocations.find(
      (l) =>
        (opts.locationId && l.id === opts.locationId) ||
        (cleanInstansi && l.namaInstansi.trim().toLowerCase() === cleanInstansi)
    );

    let picNama = '';
    let telepon = '';
    let kepalaNama = '';

    // 1. Prioritaskan rincian lembaga pada Pengaturan Kelompok (beneficiaryGroups.lembagaList)
    for (const grp of this.beneficiaryGroups) {
      if (Array.isArray(grp.lembagaList) && grp.lembagaList.length > 0) {
        const matchedItem = grp.lembagaList.find(
          (item: any) =>
            (opts.locationId && item.id === opts.locationId) ||
            (loc?.id && item.id === loc.id) ||
            (cleanInstansi && String(item.namaInstansi || '').trim().toLowerCase() === cleanInstansi)
        );
        if (matchedItem) {
          const itemPic = String((matchedItem as any).picNama || (matchedItem as any).kontakPerson || '').trim();
          const itemTel = String((matchedItem as any).nomorKontak || (matchedItem as any).picKontak || '').trim();
          const itemKepala = String((matchedItem as any).kepalaNama || '').trim();
          if (itemPic) picNama = itemPic;
          if (itemTel) telepon = itemTel;
          if (itemKepala) kepalaNama = itemKepala;
          if (!picNama && grp.picNama) picNama = String(grp.picNama).trim();
          if (!telepon && (grp.nomorKontak || grp.picKontak)) telepon = String(grp.nomorKontak || grp.picKontak || '').trim();
          if (!kepalaNama && grp.kepalaNama) kepalaNama = String(grp.kepalaNama).trim();
          break;
        }
      }
    }

    // 2. Fallback dari beneficiaryLocations
    if (loc) {
      if (!picNama) picNama = String(loc.picNama || (loc as any).kontakPerson || '').trim();
      if (!telepon) telepon = String(loc.picTelepon || loc.kontak || '').trim();
      if (!kepalaNama) kepalaNama = String(loc.kepalaNama || '').trim();
    }

    // 3. Fallback dari level Kelompok (beneficiaryGroups)
    if (!picNama || !telepon || !kepalaNama) {
      const targetGroupId = opts.groupId || loc?.groupId;
      const matchedGrp = this.beneficiaryGroups.find(
        (g) =>
          (targetGroupId && g.id === targetGroupId) ||
          (cleanGroupNama && g.nama.trim().toLowerCase() === cleanGroupNama) ||
          (cleanInstansi && g.nama.trim().toLowerCase() === cleanInstansi)
      );
      if (matchedGrp) {
        if (!picNama && matchedGrp.picNama) picNama = String(matchedGrp.picNama).trim();
        if (!telepon && (matchedGrp.nomorKontak || matchedGrp.picKontak)) {
          telepon = String(matchedGrp.nomorKontak || matchedGrp.picKontak || '').trim();
        }
        if (!kepalaNama && matchedGrp.kepalaNama) kepalaNama = String(matchedGrp.kepalaNama).trim();
      }
    }

    return { picNama, telepon, kepalaNama };
  }

  public getBeneficiaryRecordsForDate(tanggal: string): DailyBeneficiaryRecord[] {
    return this.dailyBeneficiaryRecords
      .filter(
        r => r.tanggal === tanggal && r.createdBy !== 'System Copy' && !(r.createdBy === 'USR-001' && r.createdAt?.endsWith('06:30:00'))
      )
      .map((r) => {
        const resolved = this.resolveBeneficiaryContact({
          locationId: r.locationId,
          groupId: r.groupId,
          namaInstansi: r.namaInstansi,
          groupNama: r.groupNama
        });
        return {
          ...r,
          picNama: resolved.picNama || r.picNama || '',
          picTelepon: resolved.telepon || r.picTelepon || '',
          kepalaNama: resolved.kepalaNama || r.kepalaNama || ''
        };
      });
  }

  public getBeneficiarySummaryForDate(tanggal: string): DailyBeneficiarySummary {
    const recs = this.getBeneficiaryRecordsForDate(tanggal);

    if (recs.length === 0) {
      return {
        tanggal,
        hasPlanning: false,
        totalPenerima: 0,
        totalPorsi: 0,
        totalKelompok: 0,
        totalInstansi: 0,
        totalBalita: 0,
        totalIbuHamil: 0,
        totalIbuMenyusui: 0,
        totalSiswa: 0,
        totalGuru: 0,
        portionBreakdown: {
          porsiBesar: 0,
          porsiKecil: 0,
          porsiBalita: 0,
          porsiIbuHamil: 0,
          porsiIbuMenyusui: 0,
          balita: 0,
          bumilBusui: 0
        },
        statusLock: 'DRAFT'
      };
    }

    const allFinal = recs.every(r => r.status === 'FINAL');
    const lockInfo = this.beneficiaryLockStatus[tanggal] || {
      status: allFinal ? 'FINAL' : 'DRAFT',
      finalizedBy: allFinal ? recs.find(r => r.finalizedBy)?.finalizedBy : undefined,
      finalizedAt: allFinal ? recs.find(r => r.finalizedAt)?.finalizedAt : undefined
    };
    const effectiveStatusLock: 'DRAFT' | 'FINAL' =
      lockInfo.status === 'FINAL' || allFinal ? 'FINAL' : 'DRAFT';

    let totalPenerima = 0;
    let totalBalita = 0;
    let totalIbuHamil = 0;
    let totalIbuMenyusui = 0;
    let totalSiswa = 0;
    let totalGuru = 0;

    const groupSet = new Set<string>();
    const instansiSet = new Set<string>();

    let porsiBesar = 0;
    let porsiKecil = 0;
    let porsiBesarSekolah = 0;
    let porsiKecilSekolah = 0;

    recs.forEach(r => {
      totalPenerima += r.totalPenerima;
      groupSet.add(r.groupNama || r.groupId);
      instansiSet.add(r.namaInstansi);

      const upperGroup = (r.groupNama || '').toUpperCase();
      const loc = this.beneficiaryLocations.find(l => l.id === r.locationId || l.namaInstansi.trim().toLowerCase() === r.namaInstansi.trim().toLowerCase());
      const grp = this.beneficiaryGroups.find(g => g.id === r.groupId || g.nama.toUpperCase() === upperGroup);
      const klas = r.klasifikasiPorsi || loc?.klasifikasiPorsi || grp?.klasifikasiPorsi || r.groupNama;
      const normInst = r.namaInstansi.toLowerCase();
      const is3B = upperGroup.includes('3B') || normInst.includes('posyandu') || normInst.includes('temenggungan') || (r.kategoriLembaga && r.kategoriLembaga.includes('3B'));

      let itemS = 0;
      let itemG = 0;
      let itemB = 0;
      let itemIh = 0;
      let itemIm = 0;

      if (r.statusKbm === 'Libur Full' || r.totalPenerima === 0) {
        // Libur full: 0 porsi
      } else if (is3B) {
        const bd = r.breakdownKelas || r.rincianSasaran?.breakdownKelas || loc?.breakdownKelas || {};
        let bdBumil = Number(r.rincianSasaran?.ibuHamil) || Number(bd.bumil_w ?? bd.bumil) || 0;
        let bdBusui = Number(r.rincianSasaran?.ibuMenyusui) || Number(bd.busui_w ?? bd.busui) || 0;
        let bdBalita = Number(r.rincianSasaran?.balita) || (Number(bd.balita511_l) || 0) + (Number(bd.balita511_p) || 0) + (Number(bd.balita1259_l) || 0) + (Number(bd.balita1259_p) || 0) || 0;
        let bdKader = (Number(bd.kader_l) || 0) + (Number(bd.kader_p) || 0) || Number(bd.kader) || 0;

        const baseTot = bdBumil + bdBusui + bdBalita + bdKader;
        if (r.totalPenerima === baseTot || baseTot === 0) {
          itemIh = bdBumil;
          itemIm = bdBusui;
          itemB = bdBalita;
          itemG = bdKader;
        } else {
          itemG = Math.min(bdKader, r.totalPenerima);
          const rem = Math.max(0, r.totalPenerima - itemG);
          const nonKader = bdBumil + bdBusui + bdBalita;
          if (nonKader > 0) {
            const ratio = rem / nonKader;
            itemB = Math.round(bdBalita * ratio);
            itemIh = Math.round(bdBumil * ratio);
            itemIm = Math.max(0, rem - itemB - itemIh);
          } else {
            itemB = rem;
          }
        }
      } else if (r.kategori === 'Balita' || upperGroup.includes('BALITA')) {
        itemB = r.totalPenerima;
      } else if (r.kategori === 'Ibu Hamil' || upperGroup.includes('HAMIL')) {
        itemIh = r.totalPenerima;
      } else if (r.kategori === 'Ibu Menyusui' || upperGroup.includes('MENYUSUI')) {
        itemIm = r.totalPenerima;
      } else if (r.kategori === 'Guru / Staf' || upperGroup.includes('GURU')) {
        itemG = r.totalPenerima;
      } else {
        // Sekolah (SD, SMP, SMA, PAUD)
        const targetGuru = Number(r.rincianSasaran?.guru) || loc?.kategoriBreakdown?.guru || 0;
        if (r.totalPenerima > targetGuru) {
          itemG = targetGuru;
          itemS = r.totalPenerima - targetGuru;
        } else {
          itemS = r.totalPenerima;
          itemG = 0;
        }
      }

      totalSiswa += itemS;
      totalGuru += itemG;
      totalBalita += itemB;
      totalIbuHamil += itemIh;
      totalIbuMenyusui += itemIm;

      // Portion calculation: Porsi Kecil vs Porsi Besar
      const isPaud = (upperGroup.includes('PAUD') || upperGroup.includes('TK') || upperGroup.includes('RA')) && !is3B;
      const isSmp = (upperGroup.includes('SMP') || upperGroup.includes('MTS')) && !is3B;
      const isSma = (upperGroup.includes('SMA') || upperGroup.includes('SMK') || upperGroup.includes('MA')) && !upperGroup.includes('SD') && !isSmp && !is3B;
      const isSd = (upperGroup.includes('SD') || upperGroup.includes('MI')) && !isSmp && !isSma && !isPaud && !is3B;

      if (is3B) {
        // Balita mendapat Porsi Kecil secara broad, Bumil/Busui dan Kader mendapat Porsi Besar secara broad
        porsiKecil += itemB;
        porsiBesar += (itemIh + itemIm + itemG);
        // Non-overlapping 4-group breakdown: balita & bumilBusui dihitung pada grup masing-masing, kader masuk dewasa
        porsiBesarSekolah += itemG;
      } else if (isPaud || klas === 'Porsi Kecil' || upperGroup.includes('KECIL')) {
        porsiKecil += itemS;
        porsiBesar += itemG;
        porsiKecilSekolah += itemS;
        porsiBesarSekolah += itemG;
      } else if (isSd) {
        const bd = loc?.breakdownKelas || loc?.kategoriBreakdown?.breakdownKelas;
        let sdKecil = 0;
        let sdBesar = 0;
        if (bd && (bd.kelas1 || bd.kelas2 || bd.kelas3 || bd.kelas4 || bd.kelas5 || bd.kelas6)) {
          const k13 = (Number(bd.kelas1) || 0) + (Number(bd.kelas2) || 0) + (Number(bd.kelas3) || 0);
          const k46 = (Number(bd.kelas4) || 0) + (Number(bd.kelas5) || 0) + (Number(bd.kelas6) || 0);
          const totK = k13 + k46;
          if (totK > 0 && itemS > 0) {
            const ratio = itemS / totK;
            sdKecil = Math.round(k13 * ratio);
            sdBesar = Math.round(k46 * ratio) + itemG;
          } else {
            sdKecil = Math.ceil(itemS / 2);
            sdBesar = Math.floor(itemS / 2) + itemG;
          }
        } else {
          sdKecil = Math.ceil(itemS / 2);
          sdBesar = Math.floor(itemS / 2) + itemG;
        }
        porsiKecil += sdKecil;
        porsiBesar += sdBesar;
        porsiKecilSekolah += sdKecil;
        porsiBesarSekolah += sdBesar;
      } else if (isSmp || isSma) {
        porsiBesar += itemS + itemG;
        porsiBesarSekolah += itemS + itemG;
      } else {
        porsiBesar += itemS + itemG;
        porsiBesarSekolah += itemS + itemG;
      }
    });

    // Enforce 100% zero-discrepancy synchronization between Total Penerima Riil, Total Porsi, and Category Breakdown
    const catSum = totalSiswa + totalGuru + totalBalita + totalIbuHamil + totalIbuMenyusui;
    if (catSum !== totalPenerima && totalPenerima > 0) {
      totalSiswa = Math.max(0, totalSiswa + (totalPenerima - catSum));
    }
    
    // Enforce 100% exact match for 4-group portion breakdown:
    // (Porsi Kecil Sekolah + Porsi Besar Sekolah + Balita + Bumil/Busui) === totalPenerima
    const totalBumilBusui = totalIbuHamil + totalIbuMenyusui;
    const fourGroupSum = porsiKecilSekolah + porsiBesarSekolah + totalBalita + totalBumilBusui;
    if (fourGroupSum !== totalPenerima && totalPenerima > 0) {
      porsiBesarSekolah = Math.max(0, porsiBesarSekolah + (totalPenerima - fourGroupSum));
    }

    // Ensure broad 2-group sum also strictly matches totalPenerima
    porsiKecil = porsiKecilSekolah + totalBalita;
    porsiBesar = porsiBesarSekolah + totalBumilBusui;
    const twoGroupSum = porsiBesar + porsiKecil;
    if (twoGroupSum !== totalPenerima && totalPenerima > 0) {
      porsiBesar = Math.max(0, porsiBesar + (totalPenerima - twoGroupSum));
    }

    return {
      tanggal,
      hasPlanning: true,
      totalPenerima,
      totalPorsi: totalPenerima,
      totalKelompok: groupSet.size,
      totalInstansi: instansiSet.size,
      totalBalita,
      totalIbuHamil,
      totalIbuMenyusui,
      totalSiswa,
      totalGuru,
      portionBreakdown: {
        porsiBesar: porsiBesarSekolah,
        porsiKecil: porsiKecilSekolah,
        porsiBesarSekolah,
        porsiKecilSekolah,
        broadPorsiBesar: porsiBesar,
        broadPorsiKecil: porsiKecil,
        porsiBalita: totalBalita,
        porsiIbuHamil: totalIbuHamil,
        porsiIbuMenyusui: totalIbuMenyusui,
        balita: totalBalita,
        bumilBusui: totalBumilBusui
      },
      statusLock: effectiveStatusLock,
      finalizedBy: lockInfo.finalizedBy,
      finalizedAt: lockInfo.finalizedAt
    };
  }

  public copyBeneficiaryFromPreviousDay(targetDate: string, sourceDate?: string): DailyBeneficiaryRecord[] {
    let sourceRecs: DailyBeneficiaryRecord[] = [];
    if (sourceDate) {
      sourceRecs = this.getBeneficiaryRecordsForDate(sourceDate);
    } else {
      const availableDates = Array.from(
        new Set(
          this.dailyBeneficiaryRecords
            .filter(r => r.createdBy !== 'System Copy' && !(r.createdBy === 'USR-001' && r.createdAt?.endsWith('06:30:00')))
            .map(r => r.tanggal)
        )
      )
        .filter(d => d < targetDate)
        .sort((a, b) => b.localeCompare(a));

      if (availableDates.length > 0) {
        sourceRecs = this.getBeneficiaryRecordsForDate(availableDates[0]);
      }
    }

    if (sourceRecs.length === 0) {
      return [];
    }

    this.dailyBeneficiaryRecords = this.dailyBeneficiaryRecords.filter(r => r.tanggal !== targetDate);

    const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const newRecords: DailyBeneficiaryRecord[] = sourceRecs.map((src, idx) => ({
      ...src,
      id: `BEN-${targetDate}-${String(idx + 1).padStart(3, '0')}`,
      tanggal: targetDate,
      penambahan: 0,
      pengurangan: 0,
      totalPenerima: src.jumlahAwal,
      status: 'DRAFT',
      createdBy: 'Operator (Salin Data)',
      createdAt: nowStr,
      updatedBy: undefined,
      updatedAt: undefined
    }));

    this.dailyBeneficiaryRecords.push(...newRecords);
    return newRecords;
  }

  public getTugasDivisiForDate(tanggal: string): DivisiTaskRecord[] {
    return this.tugasDivisiRecords.filter(r => r.tanggal === tanggal);
  }

  public getOrCreateTugasDivisiForDate(tanggal: string): DivisiTaskRecord[] {
    let records = this.getTugasDivisiForDate(tanggal);
    if (records.length === 0) {
      const divisionIds: TaskTemplate['divisiId'][] = ['persiapan', 'pengolahan', 'pemorsian', 'distribusi', 'cuci_ompreng'];
      const newRecords = divisionIds.map(divId => createDefaultTasksForDateAndDivisi(tanggal, divId));
      this.tugasDivisiRecords.push(...newRecords);
      return newRecords;
    }
    return records;
  }

  public sanitizeCategories() {
    this.kategori = [...initialKategori];
    if (Array.isArray(this.barang)) {
      this.barang.forEach(b => {
        const kName = (b.kategoriNama || '').toLowerCase();
        const bName = (b.namaBarang || '').toLowerCase();
        const isOps = kName.includes('operasional') || kName.includes('hardware') || kName.includes('atk') ||
                      kName.includes('cetakan') || kName.includes('konsumabel') ||
                      bName.includes('laptop') || bName.includes('scanner') || bName.includes('kertas') || bName.includes('map');
        if (isOps) {
          b.kategoriId = 'KAT-002';
          b.kategoriNama = 'Operasional';
        } else {
          b.kategoriId = 'KAT-001';
          b.kategoriNama = 'Bahan Baku';
        }
      });
    }
    this.normalizeJabatanList();
  }

  public normalizeJabatanList() {
    if (!Array.isArray(this.jabatan)) {
      this.jabatan = [...initialJabatan];
      return;
    }
    const seenIds = new Set<string>();
    const cleaned: MasterJabatan[] = [];
    for (const item of this.jabatan) {
      if (!item || !item.id || !item.nama || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      cleaned.push({
        id: String(item.id).trim(),
        kode: String(item.kode || item.id).trim().toUpperCase(),
        nama: String(item.nama).trim(),
        deskripsi: item.deskripsi ? String(item.deskripsi).trim() : '',
        ...(item.createdAt ? { createdAt: item.createdAt } : {}),
        ...((item as any).updatedAt ? { updatedAt: (item as any).updatedAt } : {})
      } as MasterJabatan);
    }
    this.jabatan = cleaned;
  }

  constructor() {
    this.sanitizeCategories();
  }

  public addLog(userId: string, namaUser: string, modul: string, aktivitas: string, detail?: string, ipAddress = '127.0.0.1', status: 'Sukses' | 'Gagal' = 'Sukses') {
    const now = new Date();
    const newLog: ActivityLog = {
      id: `LOG-${Date.now()}`,
      userId,
      namaUser,
      modul,
      aktivitas,
      detail: detail || aktivitas,
      tanggal: now.toISOString().split('T')[0],
      jam: now.toTimeString().split(' ')[0],
      browser: 'Web Browser / REST Client',
      ipAddress,
      status
    };
    this.activityLogs.unshift(newLog);
  }

  public addNotification(modul: NotificationItem['modul'], judul: string, pesan: string, tipe: NotificationItem['tipe'] = 'info', linkUrl?: string) {
    const now = new Date();
    const newNtf: NotificationItem = {
      id: `NTF-${Date.now()}`,
      modul,
      judul,
      pesan,
      tipe,
      isRead: false,
      createdAt: `${now.toISOString().split('T')[0]} ${now.toTimeString().slice(0, 5)}`,
      linkUrl
    };
    this.notifications.unshift(newNtf);
  }

  public addBarangDatang(item: Omit<BarangDatang, 'id' | 'createdAt'>): BarangDatang {
    const now = new Date();
    const cleanDate = (item.tanggal || now.toISOString().split('T')[0]).replace(/-/g, '');
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `BD-${cleanDate}-${rand}`;
    const newItem: BarangDatang = {
      ...item,
      id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    this.barangDatang.unshift(newItem);
    return newItem;
  }

  public updateBarangDatang(id: string, updates: Partial<BarangDatang>): BarangDatang | null {
    const idx = this.barangDatang.findIndex(b => b.id === id);
    if (idx === -1) return null;
    this.barangDatang[idx] = {
      ...this.barangDatang[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    return this.barangDatang[idx];
  }

  public deleteBarangDatang(id: string): boolean {
    const prevLen = this.barangDatang.length;
    this.barangDatang = this.barangDatang.filter(b => b.id !== id);
    return this.barangDatang.length < prevLen;
  }

  public addMenuHarian(item: Omit<MenuHarianRecord, 'id' | 'createdAt'>): MenuHarianRecord {
    const now = new Date();
    const cleanDate = (item.tanggalOperasional || now.toISOString().split('T')[0]).replace(/-/g, '');
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `MH-${cleanDate}-${rand}`;
    const newItem: MenuHarianRecord = {
      ...item,
      id,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    this.menuHarian.unshift(newItem);
    return newItem;
  }

  public updateMenuHarian(id: string, updates: Partial<MenuHarianRecord>): MenuHarianRecord | null {
    const idx = this.menuHarian.findIndex(m => m.id === id);
    if (idx === -1) return null;
    this.menuHarian[idx] = {
      ...this.menuHarian[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    return this.menuHarian[idx];
  }

  public deleteMenuHarian(id: string): boolean {
    const prevLen = this.menuHarian.length;
    this.menuHarian = this.menuHarian.filter(m => m.id !== id);
    return this.menuHarian.length < prevLen;
  }

  // --- FOOD WASTE STORE METHODS ---
  public getFoodWasteRecords(): FoodWasteRecord[] {
    return this.foodWasteRecords;
  }

  public getFoodWasteByDate(tanggal: string): FoodWasteRecord | undefined {
    return this.foodWasteRecords.find(r => r.tanggal === tanggal);
  }

  public saveFoodWaste(data: Partial<FoodWasteRecord>): FoodWasteRecord {
    const now = new Date();
    const cleanDate = (data.tanggal || now.toISOString().split('T')[0]).replace(/-/g, '');
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = data.id || `FW-${cleanDate}-${rand}`;

    const items = (data.items || []).map((it, idx) => {
      const pm = Number(it.penerimaManfaat) || Number(data.penerimaManfaatTotal) || 0;
      const sp = Number(it.standarPorsi) || 0;
      const totalDisajikanKg = Number(((pm * sp) / 1000).toFixed(2));
      const sisa = Number(it.jumlah) || 0;
      const persentase = totalDisajikanKg > 0 ? Math.round((sisa / totalDisajikanKg) * 100) : 0;
      
      let kesimpulan: string = it.kesimpulan || 'Baik Sekali';
      if (!it.kesimpulan || it.kesimpulan === 'Auto') {
        if (persentase > 20) {
          kesimpulan = 'Perlu perbaikan menu';
        } else if (persentase > 15) {
          kesimpulan = 'Toleransi';
        } else {
          kesimpulan = 'Baik Sekali';
        }
      }

      return {
        ...it,
        id: it.id || `FWI-${Date.now()}-${idx + 1}`,
        menu: it.menu || `Menu ${idx + 1}`,
        jumlah: sisa,
        satuan: it.satuan || 'Kg',
        penerimaManfaat: pm,
        standarPorsi: sp,
        totalDisajikanKg,
        persentase,
        kesimpulan
      };
    });

    const totalDisajikanKg = Number(items.reduce((sum, it) => sum + it.totalDisajikanKg, 0).toFixed(2));
    const totalSisaKg = Number(items.reduce((sum, it) => sum + it.jumlah, 0).toFixed(2));
    const rataRataPersentase = totalDisajikanKg > 0 ? Math.round((totalSisaKg / totalDisajikanKg) * 100) : 0;

    let kesimpulanUmum = data.kesimpulanUmum;
    if (!kesimpulanUmum) {
      if (rataRataPersentase > 20) {
        kesimpulanUmum = '>20% perlu perbaikan menu, porsi, atau edukasi';
      } else if (rataRataPersentase > 15) {
        kesimpulanUmum = '≤20% masih dianggap batas toleransi maksimal';
      } else {
        kesimpulanUmum = '<10-15% adalah target efisiensi yang baik';
      }
    }

    const record: FoodWasteRecord = {
      id,
      tanggal: data.tanggal || now.toISOString().split('T')[0],
      hariTanggalFormatted: data.hariTanggalFormatted || '',
      sppgName: data.sppgName || 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN',
      penerimaManfaatTotal: Number(data.penerimaManfaatTotal) || 0,
      items,
      totalDisajikanKg,
      totalSisaKg,
      rataRataPersentase,
      kesimpulanUmum,
      petugas: data.petugas || 'Ahli Gizi SPPG',
      catatanEvaluasi: data.catatanEvaluasi || '',
      status: data.status || 'Final',
      createdAt: data.createdAt || now.toISOString(),
      updatedAt: now.toISOString(),
      createdBy: data.createdBy || 'Petugas Gizi'
    };

    const existingIdx = this.foodWasteRecords.findIndex(r => r.id === id || r.tanggal === record.tanggal);
    if (existingIdx !== -1) {
      this.foodWasteRecords[existingIdx] = record;
    } else {
      this.foodWasteRecords.unshift(record);
    }

    return record;
  }

  public deleteFoodWaste(id: string): boolean {
    const prevLen = this.foodWasteRecords.length;
    this.foodWasteRecords = this.foodWasteRecords.filter(r => r.id !== id);
    return this.foodWasteRecords.length < prevLen;
  }

  // --- PETUGAS & SLIP GAJI HARIAN STORE METHODS ---
  private comparePetugasNomor(aNomor?: string, bNomor?: string): number {
    const aStr = String(aNomor || '').trim();
    const bStr = String(bNomor || '').trim();
    const aMatch = aStr.match(/\d+/);
    const bMatch = bStr.match(/\d+/);
    const aNum = aMatch ? parseInt(aMatch[0], 10) : Number.MAX_SAFE_INTEGER;
    const bNum = bMatch ? parseInt(bMatch[0], 10) : Number.MAX_SAFE_INTEGER;
    if (aNum !== bNum) return aNum - bNum;
    return aStr.localeCompare(bStr, 'id', { numeric: true, sensitivity: 'base' });
  }

  public sortPetugasList(list: Petugas[] = this.petugasList): Petugas[] {
    return [...list].sort((a, b) => {
      const cmp = this.comparePetugasNomor(a.nomor, b.nomor);
      if (cmp !== 0) return cmp;
      return String(a.createdAt || a.id).localeCompare(String(b.createdAt || b.id));
    });
  }

  private resolveMasterJabatanDivisi(params: {
    rawJabatan?: string;
    rawDivisi?: string;
    rawKodeDivisi?: string;
    petugas?: Petugas;
  }) {
    return resolveJabatanAndDivisiFromMaster({
      rawJabatan: params.rawJabatan,
      rawDivisi: params.rawDivisi,
      rawKodeDivisi: params.rawKodeDivisi,
      petugasJabatan: params.petugas?.jabatan,
      petugasDivisi: params.petugas?.divisi,
      petugasKodeDivisi: params.petugas?.kodeDivisi,
      divisiList: this.divisi,
      jabatanList: this.jabatan
    });
  }

  public syncJabatanFromMasterDivisi(): {
    updatedPetugas: Petugas[];
    updatedSlips: SlipGajiHarian[];
    updatedAbsensi: RekapAbsensiHarian[];
  } {
    const now = new Date().toISOString();
    const updatedPetugas: Petugas[] = [];
    const updatedSlips: SlipGajiHarian[] = [];
    const updatedAbsensi: RekapAbsensiHarian[] = [];

    this.petugasList = this.petugasList.map(p => {
      const resolved = this.resolveMasterJabatanDivisi({
        rawJabatan: p.jabatan,
        rawDivisi: p.divisi,
        rawKodeDivisi: p.kodeDivisi
      });
      if (
        resolved.jabatan !== p.jabatan ||
        resolved.divisi !== (p.divisi || '') ||
        resolved.kodeDivisi !== (p.kodeDivisi || '')
      ) {
        const updated: Petugas = {
          ...p,
          jabatan: resolved.jabatan,
          divisi: resolved.divisi,
          kodeDivisi: resolved.kodeDivisi,
          updatedAt: now
        };
        updatedPetugas.push(updated);
        return updated;
      }
      return p;
    });

    const petugasById = new Map<string, Petugas>();
    const petugasByNama = new Map<string, Petugas>();
    for (const p of this.petugasList) {
      petugasById.set(p.id, p);
      if (p.nama) petugasByNama.set(p.nama.trim().toLowerCase(), p);
    }

    const masterBendahara = resolvePengawasKeuanganName(this.divisi);
    const masterKepala = resolveKepalaSppgName(this.divisi);

    this.slipGajiList = this.slipGajiList.map(s => {
      const linkedPetugas =
        (s.petugasId ? petugasById.get(s.petugasId) : undefined) ||
        (s.namaPetugas ? petugasByNama.get(s.namaPetugas.trim().toLowerCase()) : undefined);
      const resolved = this.resolveMasterJabatanDivisi({
        rawJabatan: s.jabatan,
        rawDivisi: s.divisi,
        rawKodeDivisi: s.kodeDivisi,
        petugas: linkedPetugas
      });
      if (
        resolved.jabatan !== s.jabatan ||
        resolved.divisi !== (s.divisi || '') ||
        resolved.kodeDivisi !== (s.kodeDivisi || '') ||
        (s.namaBendahara === 'Hj. Siti Aminah, S.E.' && masterBendahara !== s.namaBendahara)
      ) {
        const updated: SlipGajiHarian = {
          ...s,
          jabatan: resolved.jabatan,
          divisi: resolved.divisi,
          kodeDivisi: resolved.kodeDivisi,
          namaBendahara: s.namaBendahara === 'Hj. Siti Aminah, S.E.' ? masterBendahara : s.namaBendahara,
          namaKepalaSppg: s.namaKepalaSppg || masterKepala,
          updatedAt: now
        };
        updatedSlips.push(updated);
        return updated;
      }
      return s;
    });

    this.rekapAbsensiList = this.rekapAbsensiList.map(abs => {
      let changed = false;
      const newItems = (abs.items || []).map(it => {
        const linkedPetugas =
          (it.petugasId ? petugasById.get(it.petugasId) : undefined) ||
          (it.namaPetugas ? petugasByNama.get(it.namaPetugas.trim().toLowerCase()) : undefined);
        const resolved = this.resolveMasterJabatanDivisi({
          rawJabatan: it.jabatan,
          petugas: linkedPetugas
        });
        if (resolved.jabatan !== it.jabatan) {
          changed = true;
          return { ...it, jabatan: resolved.jabatan };
        }
        return it;
      });
      if (changed) {
        const updatedAbs: RekapAbsensiHarian = {
          ...abs,
          items: newItems,
          updatedAt: now
        };
        updatedAbsensi.push(updatedAbs);
        return updatedAbs;
      }
      return abs;
    });

    return { updatedPetugas, updatedSlips, updatedAbsensi };
  }

  public ensurePetugasCodes(): Petugas[] {
    const usedCodes = new Set<string>();
    for (const p of this.petugasList) {
      const code = String(p.idPetugas || '').trim().toUpperCase();
      if (isValidPetugasCode(code) && !usedCodes.has(code)) {
        usedCodes.add(code);
      }
    }
    let changed = false;
    this.petugasList = this.petugasList.map(p => {
      const currentCode = String(p.idPetugas || '').trim().toUpperCase();
      if (isValidPetugasCode(currentCode)) {
        if (p.idPetugas !== currentCode) {
          changed = true;
          return { ...p, idPetugas: currentCode };
        }
        return p;
      }
      const nextCode = generateUniquePetugasCode(usedCodes);
      usedCodes.add(nextCode);
      changed = true;
      return { ...p, idPetugas: nextCode };
    });
    if (changed) {
      this.petugasList = this.sortPetugasList(this.petugasList);
    }
    return this.petugasList;
  }

  public getPetugasList(): Petugas[] {
    this.ensurePetugasCodes();
    this.petugasList = this.sortPetugasList(this.petugasList).map(p => {
      const resolved = this.resolveMasterJabatanDivisi({
        rawJabatan: p.jabatan,
        rawDivisi: p.divisi,
        rawKodeDivisi: p.kodeDivisi
      });
      if (
        resolved.jabatan === p.jabatan &&
        resolved.divisi === p.divisi &&
        resolved.kodeDivisi === p.kodeDivisi
      ) {
        return p;
      }
      return {
        ...p,
        jabatan: resolved.jabatan,
        divisi: resolved.divisi,
        kodeDivisi: resolved.kodeDivisi
      };
    });
    return this.petugasList;
  }

  public getPetugasById(id: string): Petugas | undefined {
    this.ensurePetugasCodes();
    return this.petugasList.find(p => p.id === id || p.nomor === id || p.idPetugas === String(id).toUpperCase());
  }

  public findPetugasByCode(code: string): Petugas | undefined {
    this.ensurePetugasCodes();
    const clean = String(code || '').trim().toUpperCase();
    if (!isValidPetugasCode(clean)) return undefined;
    return this.petugasList.find(p => String(p.idPetugas || '').toUpperCase() === clean);
  }

  public regeneratePetugasCode(id: string): Petugas | undefined {
    this.ensurePetugasCodes();
    const idx = this.petugasList.findIndex(p => p.id === id);
    if (idx === -1) return undefined;
    const usedCodes = new Set(
      this.petugasList
        .filter((_, i) => i !== idx)
        .map(p => String(p.idPetugas || '').trim().toUpperCase())
        .filter(isValidPetugasCode)
    );
    const nextCode = generateUniquePetugasCode(usedCodes);
    const updated: Petugas = {
      ...this.petugasList[idx],
      idPetugas: nextCode,
      updatedAt: new Date().toISOString()
    };
    this.petugasList[idx] = updated;
    return updated;
  }

  public savePetugas(data: Partial<Petugas>, options?: { forceCreate?: boolean }): Petugas {
    this.ensurePetugasCodes();
    const now = new Date().toISOString();
    const shouldCreate = Boolean(options?.forceCreate) || !data.id || !String(data.id).trim();

    let id = data.id ? String(data.id).trim() : '';
    if (shouldCreate) {
      do {
        const ts = Date.now().toString(36).toUpperCase();
        const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
        id = `PTG-${ts}-${rand}`;
      } while (this.petugasList.some(p => p.id === id));
    }

    const existingIdx = shouldCreate ? -1 : this.petugasList.findIndex(p => p.id === id);
    const existingItem = existingIdx !== -1 ? this.petugasList[existingIdx] : undefined;

    const usedCodes = new Set(
      this.petugasList
        .filter((_, idx) => idx !== existingIdx)
        .map(p => String(p.idPetugas || '').trim().toUpperCase())
        .filter(isValidPetugasCode)
    );
    const requestedCode = String(data.idPetugas || existingItem?.idPetugas || '').trim().toUpperCase();
    const idPetugas =
      isValidPetugasCode(requestedCode) && !usedCodes.has(requestedCode)
        ? requestedCode
        : generateUniquePetugasCode(usedCodes);

    const maxNomor = this.petugasList.reduce((max, p) => {
      const m = String(p.nomor || '').match(/\d+/);
      const n = m ? parseInt(m[0], 10) : 0;
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    const autoNomor = String(Math.max(maxNomor + 1, this.petugasList.length + 1)).padStart(2, '0');
    const nomor = (data.nomor && String(data.nomor).trim()) || existingItem?.nomor || autoNomor;

    const rawJabatan = data.jabatan || existingItem?.jabatan || 'Staf Operasional';
    const jabatanChanged = Boolean(
      data.jabatan &&
      existingItem?.jabatan &&
      String(data.jabatan).trim().toLowerCase() !== String(existingItem.jabatan).trim().toLowerCase()
    );
    const resolvedJabDiv = this.resolveMasterJabatanDivisi({
      rawJabatan,
      rawDivisi: jabatanChanged ? data.divisi : (data.divisi ?? existingItem?.divisi),
      rawKodeDivisi: jabatanChanged ? data.kodeDivisi : (data.kodeDivisi ?? existingItem?.kodeDivisi)
    });

    const item: Petugas = {
      id,
      idPetugas,
      nomor,
      nama: data.nama || existingItem?.nama || 'Petugas Baru',
      jabatan: resolvedJabDiv.jabatan,
      divisi: resolvedJabDiv.divisi,
      kodeDivisi: resolvedJabDiv.kodeDivisi,
      alamat: data.alamat ?? existingItem?.alamat ?? '',
      besaranGaji: Number(data.besaranGaji ?? existingItem?.besaranGaji ?? 100000),
      telepon: data.telepon ?? existingItem?.telepon ?? '',
      status: data.status || existingItem?.status || 'Aktif',
      tanggalMulai: data.tanggalMulai || existingItem?.tanggalMulai || now.split('T')[0],
      nomorRekening: data.nomorRekening ?? existingItem?.nomorRekening ?? '-',
      namaBank: data.namaBank || existingItem?.namaBank || 'Tunai',
      keterangan: data.keterangan ?? existingItem?.keterangan ?? '',
      createdAt: data.createdAt || existingItem?.createdAt || now,
      updatedAt: now
    };

    if (existingIdx !== -1) {
      this.petugasList[existingIdx] = item;
    } else {
      this.petugasList.push(item);
    }
    this.petugasList = this.sortPetugasList(this.petugasList);
    return item;
  }

  public savePetugasBatch(items: Array<Partial<Petugas>>): Petugas[] {
    this.ensurePetugasCodes();
    const now = new Date().toISOString();
    const created: Petugas[] = [];

    let nextNomorInt = Math.max(
      this.petugasList.reduce((max, p) => {
        const m = String(p.nomor || '').match(/\d+/);
        const n = m ? parseInt(m[0], 10) : 0;
        return Number.isFinite(n) && n > max ? n : max;
      }, 0) + 1,
      this.petugasList.length + 1
    );

    const existingIds = new Set(this.petugasList.map(p => p.id));
    const existingCodes = new Set(
      this.petugasList.map(p => String(p.idPetugas || '').trim().toUpperCase()).filter(isValidPetugasCode)
    );

    for (const raw of items) {
      const nama = String(raw.nama || '').trim();
      if (!nama) continue;

      let id = '';
      do {
        const ts = Date.now().toString(36).toUpperCase();
        const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
        id = `PTG-${ts}-${rand}`;
      } while (existingIds.has(id));
      existingIds.add(id);

      const requestedCode = String(raw.idPetugas || '').trim().toUpperCase();
      const idPetugas =
        isValidPetugasCode(requestedCode) && !existingCodes.has(requestedCode)
          ? requestedCode
          : generateUniquePetugasCode(existingCodes);
      existingCodes.add(idPetugas);

      const customNomor = raw.nomor && String(raw.nomor).trim();
      const nomor = customNomor || String(nextNomorInt).padStart(2, '0');
      if (!customNomor) {
        nextNomorInt++;
      } else {
        const parsedCustom = parseInt(customNomor.replace(/\D/g, ''), 10);
        if (Number.isFinite(parsedCustom) && parsedCustom >= nextNomorInt) {
          nextNomorInt = parsedCustom + 1;
        }
      }

      const resolvedBatchJab = this.resolveMasterJabatanDivisi({
        rawJabatan: String(raw.jabatan || '').trim() || 'Staf Operasional',
        rawDivisi: raw.divisi,
        rawKodeDivisi: raw.kodeDivisi
      });

      const item: Petugas = {
        id,
        idPetugas,
        nomor,
        nama,
        jabatan: resolvedBatchJab.jabatan,
        divisi: resolvedBatchJab.divisi,
        kodeDivisi: resolvedBatchJab.kodeDivisi,
        alamat: String(raw.alamat ?? '').trim() || '-',
        besaranGaji: Math.max(0, Number(raw.besaranGaji ?? 120000) || 0),
        telepon: String(raw.telepon ?? '').trim(),
        status: (raw.status === 'Cuti' || raw.status === 'Nonaktif' ? raw.status : 'Aktif'),
        tanggalMulai: raw.tanggalMulai || now.split('T')[0],
        nomorRekening: String(raw.nomorRekening ?? '-').trim() || '-',
        namaBank: String(raw.namaBank || 'Tunai').trim() || 'Tunai',
        keterangan: String(raw.keterangan ?? '').trim(),
        createdAt: now,
        updatedAt: now
      };

      this.petugasList.push(item);
      created.push(item);
    }

    this.petugasList = this.sortPetugasList(this.petugasList);
    return created;
  }

  public resequencePetugasNomor(): Petugas[] {
    const now = new Date().toISOString();
    const sorted = this.sortPetugasList(this.petugasList);
    this.petugasList = sorted.map((p, idx) => ({
      ...p,
      nomor: String(idx + 1).padStart(2, '0'),
      updatedAt: now
    }));
    return this.petugasList;
  }

  public deletePetugas(id: string): boolean {
    const prevLen = this.petugasList.length;
    this.petugasList = this.petugasList.filter(p => p.id !== id);
    return this.petugasList.length < prevLen;
  }

  public getSyncedDrivers(): DriverStaff[] {
    const petugasRows = this.getPetugasList();
    const isDriverJabatan = (p: Petugas): boolean => {
      const normJab = String(p.jabatan || '').trim().toLowerCase().replace(/\s+/g, ' ');
      return normJab === 'divisi distribusi' || normJab === 'ketua divisi distribusi';
    };

    const matchingPetugas = petugasRows.filter(isDriverJabatan);
    const metaByPetugasId = new Map<string, DriverStaff>();
    const metaByDriverId = new Map<string, DriverStaff>();
    const metaByName = new Map<string, DriverStaff>();

    for (const d of this.drivers || []) {
      if (d.petugasId) metaByPetugasId.set(String(d.petugasId), d);
      if (d.id) metaByDriverId.set(String(d.id), d);
      if (d.nama) metaByName.set(String(d.nama).trim().toLowerCase(), d);
    }

    const mapped = matchingPetugas.map((p): DriverStaff => {
      const derivedId = `DRV-${p.id}`;
      const existing =
        metaByPetugasId.get(p.id) ||
        metaByDriverId.get(derivedId) ||
        metaByDriverId.get(p.id) ||
        metaByName.get(String(p.nama || '').trim().toLowerCase());

      const isKetua = String(p.jabatan || '').trim().toLowerCase() === 'ketua divisi distribusi';
      const mappedStatus: DriverStaff['status'] =
        p.status === 'Nonaktif'
          ? 'Nonaktif'
          : existing?.status === 'Tugas'
          ? 'Tugas'
          : 'Aktif';

      return {
        id: existing?.id && !existing.id.startsWith('DRV-00') ? existing.id : derivedId,
        petugasId: p.id,
        idPetugas: p.idPetugas,
        jabatan: p.jabatan || (isKetua ? 'Ketua Divisi Distribusi' : 'Divisi Distribusi'),
        nama: p.nama,
        telepon: p.telepon && p.telepon !== '-' ? p.telepon : (existing?.telepon || '-'),
        noSim: existing?.noSim || '-',
        kendaraan: existing?.kendaraan || 'Armada Distribusi SPPG',
        platNomor: existing?.platNomor || '-',
        foto: existing?.foto || '',
        status: mappedStatus,
        catatan: existing?.catatan || p.keterangan || '',
        createdAt: existing?.createdAt || p.createdAt || new Date().toISOString()
      };
    });

    // Urutkan: Ketua Divisi Distribusi tampil lebih dulu, lalu berdasarkan nama/nomor petugas
    return mapped.sort((a, b) => {
      const aKetua = String(a.jabatan || '').toLowerCase() === 'ketua divisi distribusi' ? 0 : 1;
      const bKetua = String(b.jabatan || '').toLowerCase() === 'ketua divisi distribusi' ? 0 : 1;
      if (aKetua !== bKetua) return aKetua - bKetua;
      return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });
  }

  public upsertSyncedDriverMetadata(id: string, updates: Partial<DriverStaff>): DriverStaff | null {
    const synced = this.getSyncedDrivers();
    const target = synced.find((d) => d.id === id || d.petugasId === id);
    if (!target) {
      const idx = this.drivers.findIndex((d) => d.id === id);
      if (idx === -1) return null;
      this.drivers[idx] = { ...this.drivers[idx], ...updates, id };
      return this.drivers[idx];
    }

    const merged: DriverStaff = {
      ...target,
      telepon: updates.telepon !== undefined ? updates.telepon : target.telepon,
      noSim: updates.noSim !== undefined ? updates.noSim : target.noSim,
      kendaraan: updates.kendaraan !== undefined ? updates.kendaraan : target.kendaraan,
      platNomor: updates.platNomor !== undefined ? updates.platNomor : target.platNomor,
      foto: updates.foto !== undefined ? updates.foto : target.foto,
      status: updates.status !== undefined ? updates.status : target.status,
      catatan: updates.catatan !== undefined ? updates.catatan : target.catatan,
      id: target.id,
      petugasId: target.petugasId,
      idPetugas: target.idPetugas,
      jabatan: target.jabatan,
      nama: target.nama
    };

    const existingIdx = this.drivers.findIndex(
      (d) => d.id === merged.id || (merged.petugasId && d.petugasId === merged.petugasId)
    );
    if (existingIdx !== -1) {
      this.drivers[existingIdx] = merged;
    } else {
      this.drivers.push(merged);
    }
    return merged;
  }

  public getLokasiSppg(): PengaturanLokasiSppg {
    return {
      ...this.pengaturanLokasiSppg,
      radiusMeter: Number(this.pengaturanLokasiSppg.radiusMeter) || 15
    };
  }

  public saveLokasiSppg(data: Partial<PengaturanLokasiSppg>): PengaturanLokasiSppg {
    const updated: PengaturanLokasiSppg = {
      id: 1,
      namaLokasi: String(data.namaLokasi || this.pengaturanLokasiSppg.namaLokasi || 'SPPG Hafshawaty').trim(),
      latitude: Number(data.latitude ?? this.pengaturanLokasiSppg.latitude),
      longitude: Number(data.longitude ?? this.pengaturanLokasiSppg.longitude),
      radiusMeter: Math.max(5, Math.min(500, Math.round(Number(data.radiusMeter ?? 15) || 15))),
      updatedBy: String(data.updatedBy || 'Admin SPPG'),
      updatedAt: new Date().toISOString()
    };
    this.pengaturanLokasiSppg = updated;
    return updated;
  }

  public getAbsensiWajahList(filters?: { tanggal?: string; jenisAbsen?: string; search?: string }): AbsensiWajahRecord[] {
    let list = [...this.absensiPetugasRecords];
    if (filters?.tanggal?.trim()) {
      list = list.filter(r => r.tanggal === filters.tanggal!.trim());
    }
    if (filters?.jenisAbsen?.trim() && filters.jenisAbsen !== 'Semua') {
      list = list.filter(r => r.jenisAbsen === filters.jenisAbsen!.trim().toUpperCase());
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        r =>
          r.namaPetugas.toLowerCase().includes(q) ||
          r.idPetugas.toLowerCase().includes(q) ||
          r.jabatan.toLowerCase().includes(q) ||
          String(r.keteranganIzin || '').toLowerCase().includes(q) ||
          String(r.kategoriIzin || '').toLowerCase().includes(q)
      );
    }
    return list.sort((a, b) => {
      const tCmp = String(b.tanggal).localeCompare(String(a.tanggal));
      if (tCmp !== 0) return tCmp;
      return String(b.jamAbsen).localeCompare(String(a.jamAbsen));
    });
  }

  public saveAbsensiWajahRecord(record: AbsensiWajahRecord): AbsensiWajahRecord {
    this.absensiPetugasRecords = [
      record,
      ...this.absensiPetugasRecords.filter(r => r.id !== record.id)
    ];
    return record;
  }

  public deleteAbsensiWajahRecord(id: string): boolean {
    const prev = this.absensiPetugasRecords.length;
    this.absensiPetugasRecords = this.absensiPetugasRecords.filter(r => r.id !== id);
    return this.absensiPetugasRecords.length < prev;
  }

  public mergeAbsensiWajahRecords(records: AbsensiWajahRecord[]): void {
    if (!Array.isArray(records) || records.length === 0) return;
    const byId = new Map(this.absensiPetugasRecords.map(r => [r.id, r]));
    for (const rec of records) {
      if (rec && rec.id && !byId.has(rec.id)) {
        byId.set(rec.id, rec);
      }
    }
    this.absensiPetugasRecords = Array.from(byId.values()).sort((a, b) => {
      const tCmp = String(b.tanggal).localeCompare(String(a.tanggal));
      if (tCmp !== 0) return tCmp;
      return String(b.jamAbsen).localeCompare(String(a.jamAbsen));
    });
  }

  public getSlipGajiList(filters?: { tanggal?: string; petugasId?: string; status?: string }): SlipGajiHarian[] {
    const petugasById = new Map(this.petugasList.map(p => [p.id, p]));
    const petugasByNama = new Map(
      this.petugasList
        .filter(p => Boolean(p.nama))
        .map(p => [p.nama.trim().toLowerCase(), p])
    );
    const masterBendahara = resolvePengawasKeuanganName(this.divisi);
    const masterKepala = resolveKepalaSppgName(this.divisi);

    let list = this.slipGajiList.map(s => {
      const linkedPetugas =
        (s.petugasId ? petugasById.get(s.petugasId) : undefined) ||
        (s.namaPetugas ? petugasByNama.get(s.namaPetugas.trim().toLowerCase()) : undefined);
      const resolved = this.resolveMasterJabatanDivisi({
        rawJabatan: s.jabatan,
        rawDivisi: s.divisi,
        rawKodeDivisi: s.kodeDivisi,
        petugas: linkedPetugas
      });
      return {
        ...s,
        jabatan: resolved.jabatan,
        divisi: resolved.divisi,
        kodeDivisi: resolved.kodeDivisi,
        namaBendahara: s.namaBendahara === 'Hj. Siti Aminah, S.E.' ? masterBendahara : s.namaBendahara,
        namaKepalaSppg: s.namaKepalaSppg || masterKepala
      };
    });

    if (filters?.tanggal) {
      list = list.filter(s => s.tanggal === filters.tanggal);
    }
    if (filters?.petugasId) {
      list = list.filter(s => s.petugasId === filters.petugasId);
    }
    if (filters?.status) {
      list = list.filter(s => s.statusPembayaran.toLowerCase() === filters.status?.toLowerCase());
    }
    return list.sort((a, b) => {
      const dateDiff = new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime();
      if (dateDiff !== 0) return dateDiff;
      return this.comparePetugasNomor(a.nomorPetugas, b.nomorPetugas);
    });
  }

  public getSlipGajiById(id: string): SlipGajiHarian | undefined {
    const found = this.slipGajiList.find(s => s.id === id || s.nomorSlip === id);
    if (!found) return undefined;
    const linkedPetugas = found.petugasId ? this.getPetugasById(found.petugasId) : undefined;
    const resolved = this.resolveMasterJabatanDivisi({
      rawJabatan: found.jabatan,
      rawDivisi: found.divisi,
      rawKodeDivisi: found.kodeDivisi,
      petugas: linkedPetugas
    });
    return {
      ...found,
      jabatan: resolved.jabatan,
      divisi: resolved.divisi,
      kodeDivisi: resolved.kodeDivisi
    };
  }

  public saveSlipGaji(data: Partial<SlipGajiHarian>): SlipGajiHarian {
    const now = new Date();
    const todayStr = data.tanggal || now.toISOString().split('T')[0];
    const cleanDate = todayStr.replace(/-/g, '');
    let id = data.id;
    if (!id) {
      do {
        const ts = Date.now().toString(36).slice(-4).toUpperCase();
        const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
        id = `SLIP-${cleanDate}-${ts}${rand}`;
      } while (this.slipGajiList.some(s => s.id === id));
    }

    const petugas = data.petugasId ? this.getPetugasById(data.petugasId) : undefined;
    const nomorPetugas = data.nomorPetugas || petugas?.nomor || '';
    const namaPetugas = data.namaPetugas || petugas?.nama || 'Petugas SPPG';
    const explicitJabProvided = Boolean(data.jabatan && String(data.jabatan).trim());
    const resolvedJabDiv = this.resolveMasterJabatanDivisi({
      rawJabatan: explicitJabProvided ? data.jabatan : petugas?.jabatan,
      rawDivisi: data.divisi ?? (explicitJabProvided ? undefined : petugas?.divisi),
      rawKodeDivisi: data.kodeDivisi ?? (explicitJabProvided ? undefined : petugas?.kodeDivisi),
      petugas: explicitJabProvided ? undefined : petugas
    });
    const jabatan = resolvedJabDiv.jabatan;
    const divisi = resolvedJabDiv.divisi;
    const kodeDivisi = resolvedJabDiv.kodeDivisi;
    const alamat = data.alamat || petugas?.alamat || '';

    const kehadiranHari = Number(data.kehadiranHari !== undefined ? data.kehadiranHari : 1);
    const tarifGajiPerHari = Number(data.tarifGajiPerHari || petugas?.besaranGaji || 100000);
    const gajiPokokHarian = Math.round(kehadiranHari * tarifGajiPerHari);
    const uangMakanHarian = Number(data.uangMakanHarian || 0);
    const uangTransportHarian = Number(data.uangTransportHarian || 0);
    const uangLemburHarian = Number(data.uangLemburHarian || 0);
    const bonusHarian = Number(data.bonusHarian || 0);
    const totalPenghasilanKotor = gajiPokokHarian + uangMakanHarian + uangTransportHarian + uangLemburHarian + bonusHarian;

    const potonganHarian = Number(data.potonganHarian || 0);
    const totalGajiBersih = Math.max(0, totalPenghasilanKotor - potonganHarian);
    const terbilang = data.terbilang || angkaKeTerbilang(totalGajiBersih);

    const maxSlipNum = this.slipGajiList.reduce((max, s) => {
      const lastSeg = String(s.nomorSlip || '').split('/').pop() || '';
      const n = parseInt(lastSeg.replace(/\D/g, ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    const nextSlipNum = Math.max(maxSlipNum + 1, this.slipGajiList.length + 1);
    const nomorSlip = data.nomorSlip || `SLIP/SPPG/${cleanDate.substring(0, 4)}/${cleanDate.substring(4, 6)}/${String(nextSlipNum).padStart(3, '0')}`;

    const masterBendahara = resolvePengawasKeuanganName(this.divisi);
    const masterKepala = resolveKepalaSppgName(this.divisi);

    const record: SlipGajiHarian = {
      id,
      nomorSlip,
      tanggal: todayStr,
      hariTanggalFormatted: data.hariTanggalFormatted || '',
      petugasId: data.petugasId || petugas?.id || '',
      nomorPetugas,
      namaPetugas,
      jabatan,
      divisi,
      kodeDivisi,
      alamat,
      kehadiranHari,
      tarifGajiPerHari,
      gajiPokokHarian,
      uangMakanHarian,
      uangTransportHarian,
      uangLemburHarian,
      bonusHarian,
      totalPenghasilanKotor,
      potonganHarian,
      keteranganPotongan: data.keteranganPotongan || '-',
      totalGajiBersih,
      terbilang,
      metodePembayaran: data.metodePembayaran || 'Tunai',
      statusPembayaran: data.statusPembayaran || 'Lunas',
      tanggalBayar: data.tanggalBayar || (data.statusPembayaran === 'Lunas' ? todayStr : undefined),
      jamBayar: data.jamBayar || (data.statusPembayaran === 'Lunas' ? '15:00 WIB' : undefined),
      catatanTugas: data.catatanTugas || `Operasional harian SPPG divisi ${divisi || jabatan}`,
      namaPenerima: data.namaPenerima || namaPetugas,
      namaBendahara:
        data.namaBendahara && data.namaBendahara !== 'Hj. Siti Aminah, S.E.'
          ? data.namaBendahara
          : masterBendahara,
      namaKepalaSppg: data.namaKepalaSppg || masterKepala,
      createdAt: data.createdAt || now.toISOString(),
      updatedAt: now.toISOString(),
      createdBy: data.createdBy || 'Bendahara SPPG'
    };

    const existingIdx = this.slipGajiList.findIndex(s => s.id === id);
    if (existingIdx !== -1) {
      this.slipGajiList[existingIdx] = record;
    } else {
      this.slipGajiList.unshift(record);
    }
    return record;
  }

  public deleteSlipGaji(id: string): boolean {
    const prevLen = this.slipGajiList.length;
    this.slipGajiList = this.slipGajiList.filter(s => s.id !== id);
    return this.slipGajiList.length < prevLen;
  }

  public generateDailySlipBatch(tanggal: string): SlipGajiHarian[] {
    const existingAbsensi = this.rekapAbsensiList.find(a => a.tanggal === tanggal);
    if (existingAbsensi) {
      // Use existing absensi to generate and filter
      const result = this.saveRekapAbsensi(existingAbsensi, true);
      return result.generatedSlips;
    }

    const activeStaff = this.petugasList.filter(p => p.status === 'Aktif');
    const existingForDate = this.slipGajiList.filter(s => s.tanggal === tanggal);
    const existingPetugasIds = new Set(existingForDate.map(s => s.petugasId));

    const generated: SlipGajiHarian[] = [];
    activeStaff.forEach((petugas) => {
      if (!existingPetugasIds.has(petugas.id)) {
        const slip = this.saveSlipGaji({
          tanggal,
          petugasId: petugas.id,
          nomorPetugas: petugas.nomor,
          namaPetugas: petugas.nama,
          jabatan: petugas.jabatan,
          alamat: petugas.alamat,
          kehadiranHari: 1,
          tarifGajiPerHari: petugas.besaranGaji,
          uangMakanHarian: 0,
          uangTransportHarian: 0,
          uangLemburHarian: 0,
          bonusHarian: 0,
          potonganHarian: 0,
          metodePembayaran: petugas.namaBank === 'Tunai' ? 'Tunai' : 'Transfer Bank',
          statusPembayaran: 'Lunas',
          tanggalBayar: tanggal,
          jamBayar: '15:00 WIB',
          catatanTugas: `Operasional harian SPPG divisi ${petugas.jabatan}`
        });
        generated.push(slip);
      }
    });

    return generated;
  }

  public getRekapGajiHarian(tanggal: string): RekapGajiHarianSummary {
    const dailySlips = this.slipGajiList.filter(s => s.tanggal === tanggal);
    const totalPetugasHadir = dailySlips.length;
    const totalGajiDibayarkan = dailySlips.reduce((sum, s) => sum + s.totalGajiBersih, 0);
    const lunasSlips = dailySlips.filter(s => s.statusPembayaran === 'Lunas');
    const belumLunasSlips = dailySlips.filter(s => s.statusPembayaran !== 'Lunas');

    const totalLunas = lunasSlips.length;
    const totalBelumLunas = belumLunasSlips.length;
    const totalGajiLunas = lunasSlips.reduce((sum, s) => sum + s.totalGajiBersih, 0);
    const totalGajiBelumLunas = belumLunasSlips.reduce((sum, s) => sum + s.totalGajiBersih, 0);
    const rataRataGajiHarian = totalPetugasHadir > 0 ? Math.round(totalGajiDibayarkan / totalPetugasHadir) : 0;

    return {
      tanggal,
      totalPetugasHadir,
      totalGajiDibayarkan,
      totalLunas,
      totalBelumLunas,
      totalGajiLunas,
      totalGajiBelumLunas,
      rataRataGajiHarian
    };
  }

  public getSlipGajiPeriodeSummary(startDate: string, endDate: string): {
    startDate: string;
    endDate: string;
    recordedDates: string[];
    totalPetugas: number;
    totalHadirKeseluruhan: number;
    totalGajiKeseluruhan: number;
    items: Array<{
      petugasId: string;
      nomor: string;
      nama: string;
      jabatan: string;
      status: string;
      namaBank: string;
      nomorRekening: string;
      gajiHarian: number;
      totalKehadiran: number;
      totalGaji: number;
      tanggalHadir: string[];
      detailHarian: Array<{
        tanggal: string;
        statusAbsensi: string;
        kehadiranHari: number;
        nominalHarian: number;
        sumber: 'absensi' | 'slip';
      }>;
    }>;
  } {
    const cleanStart = startDate <= endDate ? startDate : endDate;
    const cleanEnd = startDate <= endDate ? endDate : startDate;

    const absensiByDate = new Map<string, RekapAbsensiHarian>();
    for (const abs of this.rekapAbsensiList) {
      if (abs.tanggal >= cleanStart && abs.tanggal <= cleanEnd) {
        absensiByDate.set(abs.tanggal, abs);
      }
    }

    const slipsByDate = new Map<string, Map<string, SlipGajiHarian>>();
    for (const slip of this.slipGajiList) {
      if (slip.tanggal >= cleanStart && slip.tanggal <= cleanEnd) {
        let map = slipsByDate.get(slip.tanggal);
        if (!map) {
          map = new Map<string, SlipGajiHarian>();
          slipsByDate.set(slip.tanggal, map);
        }
        map.set(slip.petugasId, slip);
      }
    }

    const recordedDateSet = new Set<string>([
      ...absensiByDate.keys(),
      ...slipsByDate.keys()
    ]);
    const recordedDates = Array.from(recordedDateSet).sort();

    const sortedPetugas = [...this.sortPetugasList(this.petugasList)];
    const knownPetugasIds = new Set(sortedPetugas.map((p) => p.id));
    const knownPetugasNames = new Set(
      sortedPetugas.map((p) => (p.nama || '').trim().toLowerCase()).filter(Boolean)
    );

    for (const abs of absensiByDate.values()) {
      for (const it of abs.items || []) {
        const cleanNama = (it.namaPetugas || '').trim().toLowerCase();
        if (!knownPetugasIds.has(it.petugasId) && (!cleanNama || !knownPetugasNames.has(cleanNama))) {
          knownPetugasIds.add(it.petugasId);
          if (cleanNama) knownPetugasNames.add(cleanNama);
          sortedPetugas.push({
            id: it.petugasId,
            nomor: it.nomorPetugas || '-',
            nama: it.namaPetugas || 'Petugas Tambahan',
            jabatan: it.jabatan || 'Staf Operasional',
            alamat: '-',
            besaranGaji: Number(it.besaranGaji || 120000),
            status: 'Aktif'
          });
        }
      }
    }

    let totalHadirKeseluruhan = 0;
    let totalGajiKeseluruhan = 0;

    const items = sortedPetugas.map((p) => {
      const gajiHarian = Math.max(0, Number(p.besaranGaji || 0));
      let rawKehadiran = 0;
      const tanggalHadir: string[] = [];
      const detailHarian: Array<{
        tanggal: string;
        statusAbsensi: string;
        kehadiranHari: number;
        nominalHarian: number;
        sumber: 'absensi' | 'slip';
      }> = [];

      for (const tgl of recordedDates) {
        const abs = absensiByDate.get(tgl);
        if (abs) {
          const item = abs.items.find(
            (it) =>
              it.petugasId === p.id ||
              (it.namaPetugas && it.namaPetugas.trim().toLowerCase() === p.nama.trim().toLowerCase())
          );
          if (item) {
            const kh =
              item.statusAbsensi === 'Hadir'
                ? 1
                : item.statusAbsensi === 'Setengah Hari'
                ? 0.5
                : 0;
            if (kh > 0) {
              rawKehadiran += kh;
              tanggalHadir.push(tgl);
            }
            detailHarian.push({
              tanggal: tgl,
              statusAbsensi: item.statusAbsensi,
              kehadiranHari: kh,
              nominalHarian: Math.round(kh * gajiHarian),
              sumber: 'absensi'
            });
          }
          continue;
        }

        const slipMap = slipsByDate.get(tgl);
        const slip =
          slipMap?.get(p.id) ||
          Array.from(slipMap?.values() || []).find(
            (s) => s.namaPetugas && s.namaPetugas.trim().toLowerCase() === p.nama.trim().toLowerCase()
          );
        if (slip) {
          const kh = Math.max(0, Number(slip.kehadiranHari ?? 1));
          if (kh > 0) {
            rawKehadiran += kh;
            tanggalHadir.push(tgl);
            detailHarian.push({
              tanggal: tgl,
              statusAbsensi: kh === 0.5 ? 'Setengah Hari' : 'Hadir',
              kehadiranHari: kh,
              nominalHarian: Math.round(kh * gajiHarian),
              sumber: 'slip'
            });
          }
        }
      }

      const totalKehadiran = Number(rawKehadiran.toFixed(2));
      const totalGaji = Math.round(totalKehadiran * gajiHarian);
      totalHadirKeseluruhan = Number((totalHadirKeseluruhan + totalKehadiran).toFixed(2));
      totalGajiKeseluruhan += totalGaji;

      const resolvedJabDiv = this.resolveMasterJabatanDivisi({
        rawJabatan: p.jabatan,
        rawDivisi: p.divisi,
        rawKodeDivisi: p.kodeDivisi
      });
      return {
        petugasId: p.id,
        nomor: p.nomor,
        nama: p.nama,
        jabatan: resolvedJabDiv.jabatan,
        divisi: resolvedJabDiv.divisi,
        kodeDivisi: resolvedJabDiv.kodeDivisi,
        status: p.status,
        namaBank: (p.namaBank || '').trim() || '-',
        nomorRekening: (p.nomorRekening || '').trim() || '-',
        gajiHarian,
        totalKehadiran,
        totalGaji,
        tanggalHadir,
        detailHarian
      };
    });

    return {
      startDate: cleanStart,
      endDate: cleanEnd,
      recordedDates,
      totalPetugas: items.length,
      totalHadirKeseluruhan,
      totalGajiKeseluruhan,
      items
    };
  }

  public getPicInsentifPeriodeSummary(
    startDate: string,
    endDate: string,
    kategoriParam: 'sekolah' | 'posyandu' = 'sekolah'
  ): {
    startDate: string;
    endDate: string;
    kategori: 'sekolah' | 'posyandu';
    recordedDates: string[];
    totalLembaga: number;
    totalHariDistribusiKeseluruhan: number;
    totalSasaranKeseluruhan: number;
    totalInsentifKeseluruhan: number;
    items: Array<{
      lembagaId: string;
      nomor: string;
      namaPic: string;
      telepon: string;
      kepalaNama: string;
      lembaga: string;
      kategoriLembaga: string;
      jumlahHari: number;
      totalSasaran: number;
      rataRataSasaran: number;
      skemaTarif: string;
      totalInsentif: number;
      tanggalDistribusi: string[];
      detailHarian: Array<{
        tanggal: string;
        jumlahSasaran: number;
        skemaTarif: string;
        nominalHarian: number;
      }>;
    }>;
  } {
    const cleanStart = startDate <= endDate ? startDate : endDate;
    const cleanEnd = startDate <= endDate ? endDate : startDate;
    const kategori: 'sekolah' | 'posyandu' =
      kategoriParam === 'posyandu' ? 'posyandu' : 'sekolah';

    const cleanInstitutionName = (raw: string): string => {
      let clean = String(raw || '').trim();
      if (clean.includes(' (Guru)')) clean = clean.replace(' (Guru)', '').trim();
      return clean;
    };

    const isPosyanduEntry = (obj: {
      kategoriLembaga?: string;
      namaInstansi?: string;
      groupNama?: string;
      kategori?: string;
    }): boolean => {
      const cat = String(obj.kategoriLembaga || '').toLowerCase();
      const inst = String(obj.namaInstansi || '').toLowerCase();
      const grp = String(obj.groupNama || '').toLowerCase();
      const kat = String(obj.kategori || '');
      return (
        cat.includes('posyandu') ||
        cat.includes('3b') ||
        cat.includes('balita') ||
        cat.includes('bumil') ||
        cat.includes('busui') ||
        inst.includes('posyandu') ||
        inst.includes('3b') ||
        grp.includes('3b') ||
        grp.includes('balita') ||
        grp.includes('hamil') ||
        grp.includes('menyusui') ||
        kat === 'Balita' ||
        kat === 'Ibu Hamil' ||
        kat === 'Ibu Menyusui'
      );
    };

    // Skema PIC Sekolah (TIDAK DIUBAH)
    const hitungSekolah = (pm: number): { nominal: number; tierLabel: string } => {
      if (pm <= 0) return { nominal: 0, tierLabel: '0 PM (Rp 0)' };
      if (pm < 100) return { nominal: 20000, tierLabel: '< 100 PM (Rp 20.000)' };
      if (pm <= 500) return { nominal: 30000, tierLabel: '101 - 500 PM (Rp 30.000)' };
      if (pm <= 750) return { nominal: 50000, tierLabel: '501 - 750 PM (Rp 50.000)' };
      if (pm <= 1000) return { nominal: 60000, tierLabel: '751 - 1.000 PM (Rp 60.000)' };
      if (pm <= 2000) return { nominal: 100000, tierLabel: '1.001 - 2.000 PM (Rp 100.000)' };
      return { nominal: 200000, tierLabel: '2.001 - 3.000 PM (Rp 200.000)' };
    };

    // Skema PIC Posyandu (REVISI: Rp 1.000 per porsi)
    const hitungPosyandu = (pm: number): { nominal: number; tierLabel: string } => {
      const safePm = Math.max(0, Math.round(Number(pm || 0)));
      if (safePm <= 0) return { nominal: 0, tierLabel: '0 PM (Rp 0)' };
      return { nominal: safePm * 1000, tierLabel: 'Rp 1.000 / Porsi' };
    };

    const validRecords = this.dailyBeneficiaryRecords.filter(
      (r) =>
        r.tanggal >= cleanStart &&
        r.tanggal <= cleanEnd &&
        r.createdBy !== 'System Copy' &&
        !(r.createdBy === 'USR-001' && r.createdAt?.endsWith('06:30:00'))
    );

    const recordedDateSet = new Set<string>();
    const filteredRecords: DailyBeneficiaryRecord[] = [];
    for (const r of validRecords) {
      const isPos = isPosyanduEntry(r);
      if ((kategori === 'posyandu' && isPos) || (kategori === 'sekolah' && !isPos)) {
        filteredRecords.push(r);
        recordedDateSet.add(r.tanggal);
      }
    }
    const recordedDates = Array.from(recordedDateSet).sort();

    // Kumpulkan master lembaga dari beneficiaryLocations + record yang muncul di rentang tanggal
    interface InstEntry {
      lembagaId: string;
      namaInstansi: string;
      normName: string;
      namaPic: string;
      telepon: string;
      kepalaNama: string;
      kategoriLembaga: string;
    }

    const instList: InstEntry[] = [];
    const byNormName = new Map<string, InstEntry>();
    const byLocId = new Map<string, InstEntry>();

    for (const loc of this.beneficiaryLocations) {
      const isPos = isPosyanduEntry(loc);
      if ((kategori === 'posyandu' && !isPos) || (kategori === 'sekolah' && isPos)) {
        continue;
      }
      const cleanName = cleanInstitutionName(loc.namaInstansi);
      const norm = cleanName.toLowerCase();
      if (!norm) continue;
      if (!byNormName.has(norm)) {
        const resolved = this.resolveBeneficiaryContact({
          locationId: loc.id,
          groupId: loc.groupId,
          namaInstansi: cleanName,
          groupNama: loc.groupNama
        });
        const entry: InstEntry = {
          lembagaId: loc.id,
          namaInstansi: cleanName,
          normName: norm,
          namaPic:
            resolved.picNama ||
            (loc.picNama || '').trim() ||
            `${kategori === 'posyandu' ? 'Kader' : 'PIC'} ${cleanName}`,
          telepon: resolved.telepon || (loc.picTelepon || loc.kontak || '').trim() || '-',
          kepalaNama: resolved.kepalaNama || (loc.kepalaNama || '').trim(),
          kategoriLembaga:
            loc.kategoriLembaga ||
            (kategori === 'posyandu' ? 'Posyandu / 3B & Balita' : 'Sekolah / Madrasah')
        };
        instList.push(entry);
        byNormName.set(norm, entry);
        if (loc.id) byLocId.set(loc.id, entry);
      }
    }

    for (const r of filteredRecords) {
      const cleanName = cleanInstitutionName(r.namaInstansi);
      const norm = cleanName.toLowerCase();
      const existing = (r.locationId ? byLocId.get(r.locationId) : undefined) || byNormName.get(norm);
      if (!existing && norm) {
        const resolved = this.resolveBeneficiaryContact({
          locationId: r.locationId,
          groupId: r.groupId,
          namaInstansi: cleanName,
          groupNama: r.groupNama
        });
        const entry: InstEntry = {
          lembagaId: r.locationId || `LOC-${norm.replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
          namaInstansi: cleanName,
          normName: norm,
          namaPic:
            resolved.picNama ||
            (r.picNama || '').trim() ||
            `${kategori === 'posyandu' ? 'Kader' : 'PIC'} ${cleanName}`,
          telepon: resolved.telepon || (r.picTelepon || '').trim() || '-',
          kepalaNama: resolved.kepalaNama || (r.kepalaNama || '').trim(),
          kategoriLembaga:
            r.kategoriLembaga ||
            (kategori === 'posyandu' ? 'Posyandu / 3B & Balita' : 'Sekolah / Madrasah')
        };
        instList.push(entry);
        byNormName.set(norm, entry);
        if (r.locationId) byLocId.set(r.locationId, entry);
      }
    }

    // Kelompokkan record per lembaga & tanggal
    const dailyPmByInstDate = new Map<string, Map<string, number>>();
    for (const r of filteredRecords) {
      const cleanName = cleanInstitutionName(r.namaInstansi);
      const norm = cleanName.toLowerCase();
      const entry = (r.locationId ? byLocId.get(r.locationId) : undefined) || byNormName.get(norm);
      if (!entry) continue;
      if (r.statusKbm === 'Libur Full') continue;
      const pm = Math.max(0, Number(r.totalPenerima || 0));
      if (pm <= 0) continue;

      let dateMap = dailyPmByInstDate.get(entry.normName);
      if (!dateMap) {
        dateMap = new Map<string, number>();
        dailyPmByInstDate.set(entry.normName, dateMap);
      }
      dateMap.set(r.tanggal, (dateMap.get(r.tanggal) || 0) + pm);
    }

    let totalHariDistribusiKeseluruhan = 0;
    let totalSasaranKeseluruhan = 0;
    let totalInsentifKeseluruhan = 0;

    const items = instList.map((inst, idx) => {
      const dateMap = dailyPmByInstDate.get(inst.normName);
      const tanggalDistribusi: string[] = [];
      const detailHarian: Array<{
        tanggal: string;
        jumlahSasaran: number;
        skemaTarif: string;
        nominalHarian: number;
      }> = [];

      let totalSasaran = 0;
      let totalInsentif = 0;
      const tierSet = new Set<string>();

      for (const tgl of recordedDates) {
        const dailyPm = dateMap?.get(tgl) || 0;
        if (dailyPm <= 0) continue;
        const { nominal, tierLabel } =
          kategori === 'posyandu' ? hitungPosyandu(dailyPm) : hitungSekolah(dailyPm);
        tanggalDistribusi.push(tgl);
        totalSasaran += dailyPm;
        totalInsentif += nominal;
        tierSet.add(tierLabel);
        detailHarian.push({
          tanggal: tgl,
          jumlahSasaran: dailyPm,
          skemaTarif: tierLabel,
          nominalHarian: nominal
        });
      }

      const jumlahHari = tanggalDistribusi.length;
      const rataRataSasaran = jumlahHari > 0 ? Math.round(totalSasaran / jumlahHari) : 0;
      const skemaTarif =
        jumlahHari === 0
          ? kategori === 'posyandu'
            ? 'Rp 1.000 / Porsi'
            : '0 PM (Rp 0)'
          : kategori === 'posyandu'
          ? 'Rp 1.000 / Porsi'
          : Array.from(tierSet).join(' • ');

      totalHariDistribusiKeseluruhan += jumlahHari;
      totalSasaranKeseluruhan += totalSasaran;
      totalInsentifKeseluruhan += totalInsentif;

      return {
        lembagaId: inst.lembagaId,
        nomor: String(idx + 1).padStart(2, '0'),
        namaPic: inst.namaPic,
        telepon: inst.telepon,
        kepalaNama: inst.kepalaNama,
        lembaga: inst.namaInstansi,
        kategoriLembaga: inst.kategoriLembaga,
        jumlahHari,
        totalSasaran,
        rataRataSasaran,
        skemaTarif,
        totalInsentif,
        tanggalDistribusi,
        detailHarian
      };
    });

    return {
      startDate: cleanStart,
      endDate: cleanEnd,
      kategori,
      recordedDates,
      totalLembaga: items.length,
      totalHariDistribusiKeseluruhan,
      totalSasaranKeseluruhan,
      totalInsentifKeseluruhan,
      items
    };
  }

  public getFasilitasInsentifPeriodeSummary(
    startDate: string,
    endDate: string
  ): {
    startDate: string;
    endDate: string;
    tarifPerPm: number;
    recordedDates: string[];
    jumlahHari: number;
    totalSasaran: number;
    totalPorsiBesar: number;
    totalPorsiKecil: number;
    rataRataSasaran: number;
    totalInsentif: number;
    detailHarian: Array<{
      tanggal: string;
      jumlahSasaran: number;
      porsiBesar: number;
      porsiKecil: number;
      jumlahInstansi: number;
      tarifPerPm: number;
      nominalHarian: number;
    }>;
  } {
    const cleanStart = startDate <= endDate ? startDate : endDate;
    const cleanEnd = startDate <= endDate ? endDate : startDate;
    const tarifPerPm = 2000;

    const validRecords = this.dailyBeneficiaryRecords.filter(
      (r) =>
        r.tanggal >= cleanStart &&
        r.tanggal <= cleanEnd &&
        r.createdBy !== 'System Copy' &&
        !(r.createdBy === 'USR-001' && r.createdAt?.endsWith('06:30:00')) &&
        r.statusKbm !== 'Libur Full'
    );

    const dailyPmMap = new Map<string, number>();
    const dailyInstMap = new Map<string, Set<string>>();
    for (const r of validRecords) {
      const pm = Math.max(0, Number(r.totalPenerima || 0));
      if (pm <= 0) continue;
      dailyPmMap.set(r.tanggal, (dailyPmMap.get(r.tanggal) || 0) + pm);
      const instSet = dailyInstMap.get(r.tanggal) || new Set<string>();
      const instKey = String(r.locationId || r.namaInstansi || '').trim().toLowerCase();
      if (instKey) instSet.add(instKey);
      dailyInstMap.set(r.tanggal, instSet);
    }

    const recordedDates = Array.from(dailyPmMap.keys()).sort();
    let totalSasaran = 0;
    let totalPorsiBesar = 0;
    let totalPorsiKecil = 0;
    let totalInsentif = 0;

    const detailHarian = recordedDates.map((tanggal) => {
      const jumlahSasaran = Math.round(dailyPmMap.get(tanggal) || 0);
      const dailySummary = this.getBeneficiarySummaryForDate(tanggal);
      const rawPb = Number(dailySummary?.portionBreakdown?.porsiBesar || 0);
      const rawPk = Number(dailySummary?.portionBreakdown?.porsiKecil || 0);
      const rawSum = rawPb + rawPk;
      let porsiBesar = rawPb;
      let porsiKecil = rawPk;
      if (rawSum > 0 && rawSum !== jumlahSasaran) {
        porsiKecil = Math.round((rawPk / rawSum) * jumlahSasaran);
        porsiBesar = Math.max(0, jumlahSasaran - porsiKecil);
      } else if (rawSum === 0) {
        porsiBesar = jumlahSasaran;
        porsiKecil = 0;
      }
      const jumlahInstansi = dailyInstMap.get(tanggal)?.size || Number(dailySummary?.totalInstansi || 0);
      const nominalHarian = jumlahSasaran * tarifPerPm;
      totalSasaran += jumlahSasaran;
      totalPorsiBesar += porsiBesar;
      totalPorsiKecil += porsiKecil;
      totalInsentif += nominalHarian;
      return {
        tanggal,
        jumlahSasaran,
        porsiBesar,
        porsiKecil,
        jumlahInstansi,
        tarifPerPm,
        nominalHarian
      };
    });

    const jumlahHari = recordedDates.length;
    const rataRataSasaran = jumlahHari > 0 ? Math.round(totalSasaran / jumlahHari) : 0;

    return {
      startDate: cleanStart,
      endDate: cleanEnd,
      tarifPerPm,
      recordedDates,
      jumlahHari,
      totalSasaran,
      totalPorsiBesar,
      totalPorsiKecil,
      rataRataSasaran,
      totalInsentif,
      detailHarian
    };
  }

  // ==========================================
  // REKAP ABSENSI PETUGAS HARIAN
  // ==========================================

  public getRekapAbsensiList(): RekapAbsensiHarian[] {
    return [...this.rekapAbsensiList]
      .filter((abs) => abs.statusRekap === 'Selesai')
      .map((abs) => {
        const items = Array.isArray(abs.items) ? abs.items : [];
        const totalHadir = items.filter((i) => i.statusAbsensi === 'Hadir').length;
        const totalSetengahHari = items.filter((i) => i.statusAbsensi === 'Setengah Hari').length;
        const totalSakit = items.filter((i) => i.statusAbsensi === 'Sakit').length;
        const totalIzin = items.filter((i) => i.statusAbsensi === 'Izin').length;
        const totalAlpha = items.filter((i) => i.statusAbsensi === 'Alpha').length;
        const totalMasuk = totalHadir + totalSetengahHari;
        const totalTidakMasuk = totalSakit + totalIzin + totalAlpha;
        return {
          ...abs,
          hariTanggalFormatted: abs.hariTanggalFormatted || formatHariTanggalIndo(abs.tanggal),
          totalPetugas: items.length || abs.totalPetugas || 0,
          totalHadir: items.length > 0 ? totalHadir : (abs.totalHadir || 0),
          totalSetengahHari: items.length > 0 ? totalSetengahHari : (abs.totalSetengahHari || 0),
          totalSakit: items.length > 0 ? totalSakit : (abs.totalSakit || 0),
          totalIzin: items.length > 0 ? totalIzin : (abs.totalIzin || 0),
          totalAlpha: items.length > 0 ? totalAlpha : (abs.totalAlpha || 0),
          totalMasuk: items.length > 0 ? totalMasuk : (abs.totalMasuk || 0),
          totalTidakMasuk: items.length > 0 ? totalTidakMasuk : (abs.totalTidakMasuk || 0)
        };
      })
      .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
  }

  public deleteRekapAbsensi(idOrTanggal: string): {
    deleted?: RekapAbsensiHarian;
    removedSlips: SlipGajiHarian[];
  } {
    const key = String(idOrTanggal || '').trim();
    const target = this.rekapAbsensiList.find((a) => a.id === key || a.tanggal === key);
    if (!target) {
      return { deleted: undefined, removedSlips: [] };
    }
    this.rekapAbsensiList = this.rekapAbsensiList.filter((a) => a.id !== target.id);
    const removedSlips = this.slipGajiList.filter((s) => s.tanggal === target.tanggal);
    this.slipGajiList = this.slipGajiList.filter((s) => s.tanggal !== target.tanggal);
    return { deleted: target, removedSlips };
  }

  private shiftIsoDate(dateStr: string, deltaDays: number): string {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
    const utc = Date.UTC(parts[0], parts[1] - 1, parts[2]) + deltaDays * 86_400_000;
    const d = new Date(utc);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }

  private getOpenCarryOverMasukByKey(tanggal: string): Map<string, { jamShort: string; prevDate: string }> {
    const priorDates = new Set([
      this.shiftIsoDate(tanggal, -3),
      this.shiftIsoDate(tanggal, -2),
      this.shiftIsoDate(tanggal, -1)
    ]);
    const priorScans = this.absensiPetugasRecords
      .filter(r => priorDates.has(r.tanggal))
      .sort((a, b) => `${a.tanggal}T${a.jamAbsen}`.localeCompare(`${b.tanggal}T${b.jamAbsen}`));
    const openMap = new Map<string, { jamShort: string; prevDate: string } | null>();

    const petugasByCode = new Map<string, Petugas>();
    const petugasByNama = new Map<string, Petugas>();
    for (const p of this.petugasList) {
      if (p.idPetugas) petugasByCode.set(p.idPetugas.trim().toUpperCase(), p);
      if (p.nama) petugasByNama.set(p.nama.trim().toLowerCase(), p);
    }

    for (const rec of priorScans) {
      if (rec.jenisAbsen === 'IZIN') continue;
      const codeKey = String(rec.idPetugas || '').trim().toUpperCase();
      const nameKey = String(rec.namaPetugas || '').trim().toLowerCase();
      const matched =
        (codeKey ? petugasByCode.get(codeKey) : undefined) ||
        (nameKey ? petugasByNama.get(nameKey) : undefined);
      const groupKey = matched ? `PTG:${matched.id}` : codeKey ? `CODE:${codeKey}` : `NAME:${nameKey}`;

      const hhmm = String(rec.jamAbsen || '').slice(0, 5);
      if (rec.jenisAbsen === 'PULANG') {
        openMap.set(groupKey, null);
      } else if (rec.jenisAbsen === 'MASUK' && hhmm) {
        openMap.set(groupKey, { jamShort: hhmm, prevDate: rec.tanggal });
      }
    }

    const result = new Map<string, { jamShort: string; prevDate: string }>();
    for (const [k, v] of openMap.entries()) {
      if (v) {
        result.set(k, v);
      }
    }
    return result;
  }

  private buildItemsFromFaceScans(tanggal: string): AbsensiPetugasItem[] {
    const scans = this.absensiPetugasRecords.filter(r => r.tanggal === tanggal);
    if (scans.length === 0) return [];

    const carryOverMasukMap = this.getOpenCarryOverMasukByKey(tanggal);

    const petugasByCode = new Map<string, Petugas>();
    const petugasByNama = new Map<string, Petugas>();
    for (const p of this.petugasList) {
      if (p.idPetugas) petugasByCode.set(p.idPetugas.trim().toUpperCase(), p);
      if (p.nama) petugasByNama.set(p.nama.trim().toLowerCase(), p);
    }

    const grouped = new Map<
      string,
      {
        petugas?: Petugas;
        idPetugas: string;
        namaPetugas: string;
        jabatan: string;
        masukTimes: string[];
        pulangTimes: string[];
        izinRecs: AbsensiWajahRecord[];
      }
    >();

    for (const rec of scans) {
      const codeKey = String(rec.idPetugas || '').trim().toUpperCase();
      const nameKey = String(rec.namaPetugas || '').trim().toLowerCase();
      const matchedPetugas =
        (codeKey ? petugasByCode.get(codeKey) : undefined) ||
        (nameKey ? petugasByNama.get(nameKey) : undefined);

      const groupKey = matchedPetugas
        ? `PTG:${matchedPetugas.id}`
        : codeKey
        ? `CODE:${codeKey}`
        : `NAME:${nameKey}`;

      let entry = grouped.get(groupKey);
      if (!entry) {
        entry = {
          petugas: matchedPetugas,
          idPetugas: codeKey || matchedPetugas?.idPetugas || '',
          namaPetugas: matchedPetugas?.nama || rec.namaPetugas,
          jabatan: matchedPetugas?.jabatan || rec.jabatan || 'Staf Operasional',
          masukTimes: [],
          pulangTimes: [],
          izinRecs: []
        };
        grouped.set(groupKey, entry);
      }

      const hhmm = String(rec.jamAbsen || '').slice(0, 5);
      if (rec.jenisAbsen === 'IZIN') {
        entry.izinRecs.push(rec);
      } else if (rec.jenisAbsen === 'PULANG') {
        if (hhmm) entry.pulangTimes.push(hhmm);
      } else {
        if (hhmm) entry.masukTimes.push(hhmm);
      }
    }

    const items: AbsensiPetugasItem[] = [];
    for (const [groupKey, entry] of grouped.entries()) {
      entry.masukTimes.sort();
      entry.pulangTimes.sort();

      const p = entry.petugas;

      // 1. Petugas yang SUDAH menyelesaikan presensi PULANG -> masuk Hadir
      if (entry.pulangTimes.length > 0) {
        const carryOver = entry.masukTimes.length === 0 ? carryOverMasukMap.get(groupKey) : undefined;
        const autoHours = getDefaultJamKerjaByJabatan(entry.jabatan, 'Hadir');
        const jamMasuk = entry.masukTimes[0] || carryOver?.jamShort || autoHours.jamMasuk;
        const jamKeluar = entry.pulangTimes[entry.pulangTimes.length - 1];

        const ketParts: string[] = [];
        if (entry.masukTimes[0]) {
          ketParts.push(`Masuk ${entry.masukTimes[0]} WIB`);
        } else if (carryOver) {
          ketParts.push(`Masuk lanjutan ${carryOver.prevDate} ${carryOver.jamShort} WIB`);
        }
        ketParts.push(`Pulang ${jamKeluar} WIB`);

        items.push({
          petugasId: p?.id || `SCAN_${entry.idPetugas || Date.now()}`,
          nomorPetugas: p?.nomor || '-',
          namaPetugas: entry.namaPetugas,
          jabatan: entry.jabatan,
          besaranGaji: p?.besaranGaji ?? 0,
          statusAbsensi: 'Hadir',
          kehadiranHari: 1,
          jamMasuk,
          jamKeluar,
          keterangan: `Scan Wajah & GPS (${ketParts.join(', ')})`
        });
        continue;
      }

      // 2. Petugas yang mengajukan IZIN / SAKIT via Portal Absensi Terpadu
      if (entry.izinRecs.length > 0) {
        const latestIzin = entry.izinRecs[0];
        const kat = String(latestIzin.kategoriIzin || 'IZIN').toUpperCase();
        const mappedStatus: StatusAbsensi = kat === 'SAKIT' ? 'Sakit' : 'Izin';
        const katLabel = kat === 'SAKIT' ? 'Sakit' : kat === 'LAINNYA' ? 'Keperluan Lainnya' : 'Izin';
        const reason = String(latestIzin.keteranganIzin || '').trim();
        items.push({
          petugasId: p?.id || `SCAN_${entry.idPetugas || Date.now()}`,
          nomorPetugas: p?.nomor || '-',
          namaPetugas: entry.namaPetugas,
          jabatan: entry.jabatan,
          besaranGaji: p?.besaranGaji ?? 0,
          statusAbsensi: mappedStatus,
          kehadiranHari: 0,
          jamMasuk: '-',
          jamKeluar: '-',
          keterangan: reason ? `Pengajuan ${katLabel}: ${reason}` : `Pengajuan ${katLabel} (${latestIzin.jamAbsen} WIB)`
        });
      }
    }

    return items.sort((a, b) => this.comparePetugasNomor(a.nomorPetugas, b.nomorPetugas));
  }

  public syncFaceScanToRekapAbsensi(record: AbsensiWajahRecord): RekapAbsensiHarian | null {
    // Hanya simpan ke rekap presensi setelah petugas menyelesaikan presensi PULANG
    if (record.jenisAbsen !== 'PULANG') {
      return null;
    }

    const codeUpper = String(record.idPetugas || '').trim().toUpperCase();
    const nameLower = String(record.namaPetugas || '').trim().toLowerCase();
    const matchedPetugas =
      this.petugasList.find(p => (p.idPetugas || '').trim().toUpperCase() === codeUpper) ||
      this.petugasList.find(p => p.nama.trim().toLowerCase() === nameLower);

    const groupKey = matchedPetugas
      ? `PTG:${matchedPetugas.id}`
      : codeUpper
      ? `CODE:${codeUpper}`
      : `NAME:${nameLower}`;

    const jamKeluar = String(record.jamAbsen || '').slice(0, 5) || '15:00';
    const jabatan = matchedPetugas?.jabatan || record.jabatan || 'Staf Operasional';
    const autoHours = getDefaultJamKerjaByJabatan(jabatan, 'Hadir');

    const todayMasukScan = this.absensiPetugasRecords.find(
      r =>
        r.tanggal === record.tanggal &&
        r.jenisAbsen === 'MASUK' &&
        (String(r.idPetugas || '').trim().toUpperCase() === codeUpper ||
          String(r.namaPetugas || '').trim().toLowerCase() === nameLower)
    );
    const carryOver = !todayMasukScan ? this.getOpenCarryOverMasukByKey(record.tanggal).get(groupKey) : undefined;
    const jamMasuk = todayMasukScan
      ? String(todayMasukScan.jamAbsen || '').slice(0, 5)
      : carryOver?.jamShort || autoHours.jamMasuk;

    const ketText = todayMasukScan
      ? `Scan Wajah & GPS (Masuk ${jamMasuk} WIB, Pulang ${jamKeluar} WIB)`
      : carryOver
      ? `Scan Wajah & GPS (Masuk lanjutan ${carryOver.prevDate} ${carryOver.jamShort} WIB, Pulang ${jamKeluar} WIB)`
      : `Scan Wajah & GPS (Pulang ${jamKeluar} WIB)`;

    const existing = this.rekapAbsensiList.find(a => a.tanggal === record.tanggal);
    const baseItems: AbsensiPetugasItem[] = existing
      ? [...existing.items]
      : this.buildItemsFromFaceScans(record.tanggal);

    const itemIdx = baseItems.findIndex(
      it =>
        (matchedPetugas && it.petugasId === matchedPetugas.id) ||
        it.namaPetugas.trim().toLowerCase() === nameLower
    );

    const completedItem: AbsensiPetugasItem = {
      petugasId: matchedPetugas?.id || `SCAN_${codeUpper || Date.now()}`,
      nomorPetugas: matchedPetugas?.nomor || '-',
      namaPetugas: matchedPetugas?.nama || record.namaPetugas,
      jabatan,
      besaranGaji: matchedPetugas?.besaranGaji ?? 0,
      statusAbsensi: 'Hadir',
      kehadiranHari: 1,
      jamMasuk,
      jamKeluar,
      keterangan: ketText
    };

    if (itemIdx !== -1) {
      baseItems[itemIdx] = {
        ...baseItems[itemIdx],
        ...completedItem,
        besaranGaji: baseItems[itemIdx].besaranGaji || completedItem.besaranGaji
      };
    } else {
      baseItems.push(completedItem);
    }

    const sortedItems = baseItems.sort((a, b) =>
      this.comparePetugasNomor(a.nomorPetugas, b.nomorPetugas)
    );

    const saved = this.saveRekapAbsensi(
      {
        ...(existing || {}),
        tanggal: record.tanggal,
        items: sortedItems,
        catatan: existing?.catatan || 'Rekap absensi otomatis dari Scan Wajah & GPS (Masuk & Pulang selesai)',
        diverifikasiOleh: existing?.diverifikasiOleh || 'Scan Wajah & GPS Otomatis'
      },
      true
    );

    return saved.absensi;
  }

  public getRekapAbsensi(tanggal: string): RekapAbsensiHarian {
    const faceScanItems = this.buildItemsFromFaceScans(tanggal);
    const existing = this.rekapAbsensiList.find(a => a.tanggal === tanggal && a.statusRekap === 'Selesai');

    if (existing) {
      // Periksa apakah ada presensi scan wajah PULANG baru setelah penyimpanan terakhir
      const mergedItems = [...existing.items];
      let hasUnsavedFaceUpdates = false;

      for (const scanItem of faceScanItems) {
        const idx = mergedItems.findIndex(
          (it) =>
            it.petugasId === scanItem.petugasId ||
            it.namaPetugas.trim().toLowerCase() === scanItem.namaPetugas.trim().toLowerCase()
        );
        if (idx === -1) {
          mergedItems.push(scanItem);
          hasUnsavedFaceUpdates = true;
        } else if (
          mergedItems[idx].jamKeluar !== scanItem.jamKeluar &&
          String(scanItem.keterangan || '').includes('Scan Wajah')
        ) {
          mergedItems[idx] = {
            ...mergedItems[idx],
            ...scanItem,
            besaranGaji: mergedItems[idx].besaranGaji || scanItem.besaranGaji
          };
          hasUnsavedFaceUpdates = true;
        }
      }

      if (!hasUnsavedFaceUpdates) {
        return existing;
      }

      const sortedMerged = mergedItems.sort((a, b) =>
        this.comparePetugasNomor(a.nomorPetugas, b.nomorPetugas)
      );
      const totalHadir = sortedMerged.filter((i) => i.statusAbsensi === 'Hadir').length;
      const totalSetengahHari = sortedMerged.filter((i) => i.statusAbsensi === 'Setengah Hari').length;
      const totalSakit = sortedMerged.filter((i) => i.statusAbsensi === 'Sakit').length;
      const totalIzin = sortedMerged.filter((i) => i.statusAbsensi === 'Izin').length;
      const totalAlpha = sortedMerged.filter((i) => i.statusAbsensi === 'Alpha').length;
      return {
        ...existing,
        totalPetugas: sortedMerged.length,
        totalHadir,
        totalSetengahHari,
        totalSakit,
        totalIzin,
        totalAlpha,
        totalMasuk: totalHadir + totalSetengahHari,
        totalTidakMasuk: totalSakit + totalIzin + totalAlpha,
        statusRekap: 'Draft',
        items: sortedMerged,
        catatan: 'Ada pembaruan presensi / pengajuan izin baru — klik Simpan untuk memperbarui Riwayat Absensi'
      };
    }

    const cleanDate = tanggal.replace(/-/g, '');
    const draftHadir = faceScanItems.filter(i => i.statusAbsensi === 'Hadir').length;
    const draftSetengahHari = faceScanItems.filter(i => i.statusAbsensi === 'Setengah Hari').length;
    const draftSakit = faceScanItems.filter(i => i.statusAbsensi === 'Sakit').length;
    const draftIzin = faceScanItems.filter(i => i.statusAbsensi === 'Izin').length;
    const draftAlpha = faceScanItems.filter(i => i.statusAbsensi === 'Alpha').length;
    const draftMasuk = draftHadir + draftSetengahHari;
    const draftTidakMasuk = draftSakit + draftIzin + draftAlpha;

    const draftRekap: RekapAbsensiHarian = {
      id: `ABS-${cleanDate}`,
      tanggal,
      hariTanggalFormatted: formatHariTanggalIndo(tanggal),
      totalPetugas: faceScanItems.length,
      totalHadir: draftHadir,
      totalSetengahHari: draftSetengahHari,
      totalSakit: draftSakit,
      totalIzin: draftIzin,
      totalAlpha: draftAlpha,
      totalMasuk: draftMasuk,
      totalTidakMasuk: draftTidakMasuk,
      statusRekap: 'Draft',
      items: faceScanItems,
      catatan:
        faceScanItems.length > 0
          ? 'Draf Rekap Absensi dari Portal Absensi Petugas (klik Simpan untuk masuk Riwayat Absensi)'
          : 'Belum ada petugas yang menyelesaikan absen scan wajah atau pengajuan izin pada tanggal ini',
      disinkronkanKeSlipGaji: false
    };

    return draftRekap;
  }

  public saveRekapAbsensi(
    data: Partial<RekapAbsensiHarian> & { tanggal: string },
    autoSyncSlip: boolean = true
  ): { absensi: RekapAbsensiHarian; generatedSlips: SlipGajiHarian[]; removedSlips: SlipGajiHarian[] } {
    const tanggal = data.tanggal;
    const cleanDate = tanggal.replace(/-/g, '');
    const id = data.id || `ABS-${cleanDate}`;

    const items: AbsensiPetugasItem[] = (data.items || []).map(it => {
      let kehadiranHari = 0;
      if (it.statusAbsensi === 'Hadir') kehadiranHari = 1;
      else if (it.statusAbsensi === 'Setengah Hari') kehadiranHari = 0.5;
      else kehadiranHari = 0;

      const autoHours = getDefaultJamKerjaByJabatan(it.jabatan, it.statusAbsensi);
      return {
        ...it,
        besaranGaji: Math.max(0, Number(it.besaranGaji || 0)),
        kehadiranHari,
        jamMasuk: kehadiranHari > 0 ? (it.jamMasuk && it.jamMasuk !== '-' ? it.jamMasuk : autoHours.jamMasuk) : '-',
        jamKeluar: kehadiranHari > 0 ? (it.jamKeluar && it.jamKeluar !== '-' ? it.jamKeluar : autoHours.jamKeluar) : '-',
        keterangan: it.keterangan || '-'
      };
    });

    const totalPetugas = items.length;
    const totalHadir = items.filter(i => i.statusAbsensi === 'Hadir').length;
    const totalSetengahHari = items.filter(i => i.statusAbsensi === 'Setengah Hari').length;
    const totalSakit = items.filter(i => i.statusAbsensi === 'Sakit').length;
    const totalIzin = items.filter(i => i.statusAbsensi === 'Izin').length;
    const totalAlpha = items.filter(i => i.statusAbsensi === 'Alpha').length;
    const totalMasuk = totalHadir + totalSetengahHari;
    const totalTidakMasuk = totalSakit + totalIzin + totalAlpha;

    const now = new Date();
    const record: RekapAbsensiHarian = {
      id,
      tanggal,
      hariTanggalFormatted: data.hariTanggalFormatted || formatHariTanggalIndo(tanggal),
      totalPetugas,
      totalHadir,
      totalSetengahHari,
      totalSakit,
      totalIzin,
      totalAlpha,
      totalMasuk,
      totalTidakMasuk,
      statusRekap: 'Selesai',
      items,
      catatan: data.catatan || 'Rekap absensi harian staf SPPG diverifikasi',
      disinkronkanKeSlipGaji: true,
      tanggalSinkronisasi: now.toISOString(),
      diverifikasiOleh: data.diverifikasiOleh || 'Bendahara SPPG & HRD',
      createdAt: data.createdAt || now.toISOString(),
      updatedAt: now.toISOString()
    };

    const existingIdx = this.rekapAbsensiList.findIndex(a => a.tanggal === tanggal);
    if (existingIdx !== -1) {
      this.rekapAbsensiList[existingIdx] = record;
    } else {
      this.rekapAbsensiList.unshift(record);
    }

    const generatedSlips: SlipGajiHarian[] = [];
    const removedSlips: SlipGajiHarian[] = [];
    if (autoSyncSlip) {
      // 1. FILTER KARYAWAN: Yang TIDAK MASUK (Sakit, Izin, Alpha) difilter keluar dari slip gaji hari ini
      const attendingPetugasIds = new Set(
        items.filter(i => i.statusAbsensi === 'Hadir' || i.statusAbsensi === 'Setengah Hari').map(i => i.petugasId)
      );

      // Catat & hapus slip gaji tanggal ini bagi petugas yang TIDAK MASUK atau tidak ada di daftar absensi
      this.slipGajiList = this.slipGajiList.filter(s => {
        if (s.tanggal !== tanggal) return true;
        const keep = attendingPetugasIds.has(s.petugasId);
        if (!keep) removedSlips.push(s);
        return keep;
      });

      // 2. Buat atau update slip untuk karyawan yang MASUK (Hadir 1 hari atau Setengah Hari 0.5 hari)
      items.forEach(item => {
        if (item.statusAbsensi === 'Hadir' || item.statusAbsensi === 'Setengah Hari') {
          const petugas = this.petugasList.find(p => p.id === item.petugasId);
          const tarif = item.besaranGaji || petugas?.besaranGaji || 100000;
          const kehadiran = item.kehadiranHari; // 1 atau 0.5
          const gajiPokok = Math.round(kehadiran * tarif);

          const existingSlip = this.slipGajiList.find(s => s.tanggal === tanggal && s.petugasId === item.petugasId);
          const slip = this.saveSlipGaji({
            id: existingSlip?.id,
            nomorSlip: existingSlip?.nomorSlip,
            tanggal,
            hariTanggalFormatted: formatHariTanggalIndo(tanggal),
            petugasId: item.petugasId,
            nomorPetugas: item.nomorPetugas,
            namaPetugas: item.namaPetugas,
            jabatan: item.jabatan,
            alamat: petugas?.alamat || '',
            kehadiranHari: kehadiran,
            tarifGajiPerHari: tarif,
            gajiPokokHarian: gajiPokok,
            uangMakanHarian: 0,
            uangTransportHarian: 0,
            uangLemburHarian: 0,
            bonusHarian: 0,
            potonganHarian: 0,
            keteranganPotongan: '-',
            totalPenghasilanKotor: gajiPokok,
            totalGajiBersih: gajiPokok,
            terbilang: angkaKeTerbilang(gajiPokok),
            metodePembayaran: existingSlip?.metodePembayaran || (petugas?.namaBank === 'Tunai' ? 'Tunai' : 'Transfer Bank'),
            statusPembayaran: existingSlip?.statusPembayaran || 'Lunas',
            tanggalBayar: tanggal,
            jamBayar: '15:00 WIB',
            catatanTugas: `Operasional SPPG divisi ${item.jabatan} (Absensi: ${item.statusAbsensi})`
          });
          generatedSlips.push(slip);
        }
      });
    }

    return { absensi: record, generatedSlips, removedSlips };
  }

  // --- BAST (BERITA ACARA SERAH TERIMA) STORE METHODS ---
  public getDistribusiSignerName(fallback = 'Abdus Salam'): string {
    return resolveDivisiDistribusiName(this.divisi) || fallback;
  }

  public syncBastDistribusiSignerFromDivisi(): BastDocument[] {
    const masterSigner = resolveDivisiDistribusiName(this.divisi);
    if (!masterSigner) return [];
    const updatedDocs: BastDocument[] = [];
    this.bastDocuments = this.bastDocuments.map(b => {
      if (b.namaPetugasDistribusi !== masterSigner) {
        const updated = { ...b, namaPetugasDistribusi: masterSigner, updatedAt: new Date().toISOString() };
        updatedDocs.push(updated);
        return updated;
      }
      return b;
    });
    return updatedDocs;
  }

  public getBastDocuments(options?: { tanggal?: string; startDate?: string; endDate?: string; search?: string }): BastDocument[] {
    const masterSigner = resolveDivisiDistribusiName(this.divisi);
    let list = this.bastDocuments;
    if (options?.tanggal) {
      list = list.filter(d => d.tanggal === options.tanggal);
    }
    if (options?.startDate) {
      list = list.filter(d => d.tanggal >= options.startDate!);
    }
    if (options?.endDate) {
      list = list.filter(d => d.tanggal <= options.endDate!);
    }
    if (options?.search) {
      const q = options.search.toLowerCase();
      list = list.filter(d =>
        d.nomorBast.toLowerCase().includes(q) ||
        d.namaSekolah.toLowerCase().includes(q) ||
        d.namaPic.toLowerCase().includes(q) ||
        d.tanggal.includes(q)
      );
    }
    return list
      .map(d => (masterSigner ? { ...d, namaPetugasDistribusi: masterSigner } : d))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.nomorBast.localeCompare(b.nomorBast));
  }

  public getBastById(id: string): BastDocument | undefined {
    const found = this.bastDocuments.find(d => d.id === id || d.nomorBast === id);
    if (!found) return undefined;
    const masterSigner = resolveDivisiDistribusiName(this.divisi);
    return masterSigner ? { ...found, namaPetugasDistribusi: masterSigner } : found;
  }

  public getNextBastSequence(tanggal: string): number {
    const parts = tanggal.split('-');
    const yStr = parts[0] || '2026';
    const mNum = parseInt(parts[1] || '10', 10);
    const mStr = String(mNum).padStart(2, '0');
    const prefix = `${yStr}-${mStr}`;

    let maxSeq = 0;
    this.bastDocuments.forEach(b => {
      const isMatch = this.bastNumberConfig.resetMonthly ? b.tanggal.startsWith(prefix) : b.tanggal.startsWith(yStr);
      if (isMatch && b.nomorBast) {
        const match = b.nomorBast.match(/^(\d+)\//);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxSeq) maxSeq = num;
        }
      }
    });

    return maxSeq >= this.bastNumberConfig.startNumber ? maxSeq + 1 : this.bastNumberConfig.startNumber;
  }

  public generateBastNumber(tanggal: string, seqNum?: number): string {
    const parts = tanggal.split('-');
    const yStr = parts[0] || '2026';
    const mNum = parseInt(parts[1] || '10', 10);
    const roman = getBulanRomawi(mNum);
    const num = seqNum !== undefined ? seqNum : this.getNextBastSequence(tanggal);
    const seq = String(num).padStart(this.bastNumberConfig.digitCount || 4, '0');
    const kodeJenis = this.bastNumberConfig.kodeJenisSurat || 'BAST';
    const kodeInstansi = this.bastNumberConfig.kodeInstansi || 'SPPG-TMG';
    return `${seq}/${kodeJenis}/${kodeInstansi}/${roman}/${yStr}`;
  }

  public saveBastNumberConfig(cfg: Partial<typeof dbStore.bastNumberConfig>) {
    this.bastNumberConfig = {
      ...this.bastNumberConfig,
      ...cfg
    };
    return this.bastNumberConfig;
  }

  public saveBastDocument(doc: Partial<BastDocument>): BastDocument {
    const now = new Date().toISOString();
    const tanggal = doc.tanggal || now.split('T')[0];
    let id = doc.id;
    if (!id) {
      const cleanDate = tanggal.replace(/-/g, '');
      const count = this.bastDocuments.filter(b => b.tanggal === tanggal).length + 1;
      id = `BAST-${cleanDate}-${String(count).padStart(3, '0')}`;
    }

    const hari = doc.hari || getNamaHariIndo(tanggal);
    const hariTanggalFormatted = doc.hariTanggalFormatted || formatHariTanggalIndo(tanggal);
    const isDataLengkap = Boolean(doc.namaPic && doc.namaPic.trim() && doc.telponPic && doc.telponPic.trim());

    const item: BastDocument = {
      id,
      nomorBast: doc.nomorBast || this.generateBastNumber(tanggal, this.bastDocuments.filter(b => b.tanggal === tanggal).length + 1),
      tanggal,
      hari,
      hariTanggalFormatted,
      waktuPenerimaan: doc.waktuPenerimaan && doc.waktuPenerimaan !== '07:30 WIB' && doc.waktuPenerimaan !== 'Jam 07:30 WIB' ? doc.waktuPenerimaan : '................ WIB',
      instansiId: doc.instansiId || 'LOC-GEN',
      namaSekolah: doc.namaSekolah || 'Sekolah / Lembaga',
      alamatSekolah: doc.alamatSekolah || 'Kecamatan Pajarakan / Krejengan, Kabupaten Probolinggo',
      namaPic: doc.namaPic || '',
      telponPic: doc.telponPic || '',
      isDataLengkap,
      jumlahPaketMakanan: Number(doc.jumlahPaketMakanan) || 0,
      jumlahAlatMakan: Number(doc.jumlahAlatMakan !== undefined ? doc.jumlahAlatMakan : doc.jumlahPaketMakanan) || 0,
      namaSppg: doc.namaSppg || 'Satuan Pelayanan Pemenuhan Gizi (SPPG) Probolinggo Krejengan Temenggungan Yayasan Hafshawaty Pesantren Zainul Hasan Genggong Kecamatan Pajarakan Kabupaten Probolinggo',
      unitCode: doc.unitCode || 'SPPG-TMG',
      namaTimDistribusi: doc.namaTimDistribusi || 'Tim Distribusi SPPG Hafshawaty 001 Genggong',
      namaPetugasDistribusi: this.getDistribusiSignerName(doc.namaPetugasDistribusi || 'Abdus Salam'),
      telponPetugasDistribusi: doc.telponPetugasDistribusi || '085212581665',
      namaKepalaSppg: doc.namaKepalaSppg || 'Sri Rohayu, S.Pd.',
      jabatanKepalaSppg: doc.jabatanKepalaSppg || 'Kepala SPPG Probolinggo Krejengan Temenggungan',
      status: doc.status || 'SIAP_DICETAK',
      catatan: doc.catatan || 'Berita acara resmi serah terima paket MBG dan alat makan',
      createdAt: doc.createdAt || now,
      updatedAt: now,
      createdBy: doc.createdBy || 'Petugas Distribusi'
    };

    const idx = this.bastDocuments.findIndex(b => b.id === id);
    if (idx !== -1) {
      this.bastDocuments[idx] = item;
    } else {
      this.bastDocuments.unshift(item);
    }
    return item;
  }

  public deleteBastDocument(id: string): boolean {
    const prev = this.bastDocuments.length;
    this.bastDocuments = this.bastDocuments.filter(b => b.id !== id);
    return this.bastDocuments.length < prev;
  }

  public generateDailyBastBatch(tanggal: string, forceRegenerate: boolean = false): BastDocument[] {
    const dailyRecs = this.getBeneficiaryRecordsForDate(tanggal);

    const schoolMap = new Map<string, {
      instansiId: string;
      namaSekolah: string;
      totalPenerima: number;
    }>();

    if (dailyRecs.length > 0) {
      dailyRecs.forEach(r => {
        let cleanName = r.namaInstansi.trim();
        if (cleanName.includes(' (Guru)')) cleanName = cleanName.replace(' (Guru)', '').trim();
        if (cleanName.includes(' - Balita')) cleanName = cleanName.replace(' - Balita', '').trim();
        if (cleanName.includes(' - Ibu Hamil')) cleanName = cleanName.replace(' - Ibu Hamil', '').trim();
        if (cleanName.includes(' - Ibu Menyusui')) cleanName = cleanName.replace(' - Ibu Menyusui', '').trim();

        const key = cleanName.toLowerCase();
        if (schoolMap.has(key)) {
          schoolMap.get(key)!.totalPenerima += (Number(r.totalPenerima) || 0);
        } else {
          schoolMap.set(key, {
            instansiId: r.locationId || `LOC-${key}`,
            namaSekolah: cleanName,
            totalPenerima: Number(r.totalPenerima) || 0
          });
        }
      });
    }

    // Default template date check: If tanggal is 2026-10-25 or if TK ZAINUL HASAN is missing from schoolMap
    if (tanggal === '2026-10-25' && !schoolMap.has('tk zainul hasan') && !Array.from(schoolMap.values()).some(s => s.namaSekolah.toUpperCase().includes('TK ZAINUL HASAN'))) {
      schoolMap.set('tk zainul hasan', {
        instansiId: 'LOC-TKZH',
        namaSekolah: 'TK ZAINUL HASAN',
        totalPenerima: 221
      });
    }

    // If still no records on other dates, pull active beneficiaryLocations
    if (schoolMap.size === 0) {
      this.beneficiaryLocations.filter(l => l.status === 'Aktif').forEach(l => {
        let cleanName = l.namaInstansi.trim();
        if (cleanName.includes(' - Balita')) cleanName = cleanName.replace(' - Balita', '').trim();
        if (cleanName.includes(' - Ibu Hamil')) cleanName = cleanName.replace(' - Ibu Hamil', '').trim();
        if (cleanName.includes(' - Ibu Menyusui')) cleanName = cleanName.replace(' - Ibu Menyusui', '').trim();
        if (cleanName.includes(' (Guru)')) cleanName = cleanName.replace(' (Guru)', '').trim();

        const key = cleanName.toLowerCase();
        if (schoolMap.has(key)) {
          schoolMap.get(key)!.totalPenerima += (Number(l.defaultJumlah) || 0);
        } else {
          schoolMap.set(key, {
            instansiId: l.id,
            namaSekolah: cleanName,
            totalPenerima: Number(l.defaultJumlah) || 0
          });
        }
      });
    }

    const hari = getNamaHariIndo(tanggal);
    const hariTanggalFormatted = formatHariTanggalIndo(tanggal);
    const existingForDate = this.bastDocuments.filter(b => b.tanggal === tanggal);
    const results: BastDocument[] = [];

    let seqCounter = this.getNextBastSequence(tanggal);

    Array.from(schoolMap.values()).forEach((schoolData, idx) => {
      const loc = this.beneficiaryLocations.find(l =>
        l.id === schoolData.instansiId ||
        l.namaInstansi.trim().toLowerCase() === schoolData.namaSekolah.trim().toLowerCase()
      );

      const existingDoc = existingForDate.find(b =>
        b.instansiId === schoolData.instansiId ||
        b.namaSekolah.trim().toLowerCase() === schoolData.namaSekolah.trim().toLowerCase()
      );

      // In case of TK ZAINUL HASAN on 2026-10-25, match template exactly:
      const isTemplateSample = schoolData.namaSekolah.toUpperCase().includes('TK ZAINUL HASAN') && tanggal === '2026-10-25';
      const nomorBast = isTemplateSample ? '0103/BAST/SPPG-TMG/X/2026' : (existingDoc?.nomorBast || this.generateBastNumber(tanggal, seqCounter++));

      // Resolve PIC from BeneficiaryGroups (Pengaturan Kelompok) first, then loc, then existingDoc
      let foundPicNama = '';
      let foundTelponPic = '';
      let foundNpsn = '';

      // 1. Search in beneficiaryGroups lembagaList
      for (const grp of this.beneficiaryGroups) {
        if (grp.lembagaList && grp.lembagaList.length > 0) {
          const matchedL = grp.lembagaList.find(l =>
            l.namaInstansi.trim().toLowerCase() === schoolData.namaSekolah.trim().toLowerCase() ||
            (loc && l.id === loc.id)
          );
          if (matchedL) {
            if (matchedL.picNama) foundPicNama = matchedL.picNama;
            if (matchedL.nomorKontak || matchedL.picKontak) foundTelponPic = matchedL.nomorKontak || matchedL.picKontak || '';
            if (matchedL.npsn) foundNpsn = matchedL.npsn;
            break;
          }
        }
      }

      // 2. Search in beneficiaryGroups group level
      if (!foundPicNama || !foundTelponPic) {
        const matchedGrp = this.beneficiaryGroups.find(g =>
          (loc && g.id === loc.groupId) ||
          g.nama.trim().toLowerCase() === schoolData.namaSekolah.trim().toLowerCase()
        );
        if (matchedGrp) {
          if (!foundPicNama && matchedGrp.picNama) foundPicNama = matchedGrp.picNama;
          if (!foundTelponPic && (matchedGrp.nomorKontak || matchedGrp.picKontak)) foundTelponPic = matchedGrp.nomorKontak || matchedGrp.picKontak || '';
        }
      }

      // 3. Search in beneficiaryLocations
      if (!foundPicNama && loc?.picNama) foundPicNama = loc.picNama;
      if (!foundTelponPic && (loc?.picTelepon || loc?.kontak)) foundTelponPic = loc?.picTelepon || loc?.kontak || '';
      if (!foundNpsn && loc?.npsn) foundNpsn = loc.npsn;

      const namaPic = foundPicNama || (existingDoc?.namaPic || (isTemplateSample ? 'Lulut Biyadillah' : ''));
      const telponPic = foundTelponPic || (existingDoc?.telponPic || (isTemplateSample ? '085234834095' : ''));
      const npsn = foundNpsn || loc?.npsn || existingDoc?.npsn || '';
      const isDataLengkap = Boolean(namaPic && namaPic.trim() && telponPic && telponPic.trim());

      const id = existingDoc ? existingDoc.id : `BAST-${tanggal.replace(/-/g, '')}-${String(idx + 1).padStart(3, '0')}`;

      const doc: BastDocument = {
        id,
        nomorBast,
        tanggal,
        hari,
        hariTanggalFormatted,
        waktuPenerimaan: existingDoc?.waktuPenerimaan && existingDoc.waktuPenerimaan !== '07:30 WIB' && existingDoc.waktuPenerimaan !== 'Jam 07:30 WIB' ? existingDoc.waktuPenerimaan : '................ WIB',
        instansiId: schoolData.instansiId,
        namaSekolah: schoolData.namaSekolah,
        npsn,
        alamatSekolah: loc?.alamat || existingDoc?.alamatSekolah || 'Jl. Raya Genggong, Pajarakan, Probolinggo',
        namaPic,
        telponPic,
        isDataLengkap,
        jumlahPaketMakanan: schoolData.totalPenerima,
        jumlahAlatMakan: schoolData.totalPenerima,
        namaSppg: 'Satuan Pelayanan Pemenuhan Gizi (SPPG) Probolinggo Krejengan Temenggungan Yayasan Hafshawaty Pesantren Zainul Hasan Genggong Kecamatan Pajarakan Kabupaten Probolinggo',
        unitCode: 'SPPG-TMG',
        namaTimDistribusi: 'Tim Distribusi SPPG Hafshawaty 001 Genggong',
        namaPetugasDistribusi: this.getDistribusiSignerName('Abdus Salam'),
        telponPetugasDistribusi: '085212581665',
        namaKepalaSppg: 'Sri Rohayu, S.Pd.',
        jabatanKepalaSppg: 'Kepala SPPG Probolinggo Krejengan Temenggungan',
        status: existingDoc?.status || 'SIAP_DICETAK',
        catatan: `BAST serah terima paket MBG & alat makan untuk ${schoolData.namaSekolah}`,
        createdAt: existingDoc?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: 'Sistem BAST Otomatis'
      };

      const existingIdx = this.bastDocuments.findIndex(b => b.id === id);
      if (existingIdx !== -1) {
        this.bastDocuments[existingIdx] = doc;
      } else {
        this.bastDocuments.unshift(doc);
      }
      results.push(doc);
    });

    return results;
  }
}

export const dbStore = new EnterpriseDataStore();
