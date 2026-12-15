/**
 * Portal Administrasi Terpadu - Enterprise Domain Types
 */

export type UserRole = 
  | 'Admin Penuh'
  | 'Staff Kantor'
  | 'Distribusi'
  | 'Super Admin'
  | 'Admin'
  | 'Operator'
  | 'Supervisor'
  | 'Manager'
  | 'Staff'
  | 'Viewer';

export interface User {
  id: string;
  authUid?: string;
  nama: string;
  username: string;
  email: string;
  role: UserRole;
  divisi: string;
  jabatan: string;
  status: 'Aktif' | 'Nonaktif';
  password?: string;
  foto?: string;
  lastLogin?: string;
  createdAt: string;
  emailVerified?: boolean;
}

export interface RolePermission {
  role: UserRole;
  description: string;
  modulesAccess: {
    dashboard: boolean;
    esurat: boolean;
    stockOpname: boolean;
    barangDatang?: boolean;
    penerimaManfaat?: boolean;
    gizi?: boolean;
    menuHarian?: boolean;
    foodWaste?: boolean;
    petugas?: boolean;
    akuntan?: boolean;
    purchaseOrder?: boolean;
    portalSupplier?: boolean;
    tugasDivisi?: boolean;
    laporanDistribusi?: boolean;
    bbm: boolean;
    masterData: boolean;
    documentTemplate?: boolean;
    userManagement: boolean;
    dynamicMenu: boolean;
    activityLogs: boolean;
    settings: boolean;
    apiDocs: boolean;
  };
  actions: {
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canApprove: boolean;
    canExport: boolean;
  };
}

export interface MenuItem {
  id: string;
  title: string;
  path: string;
  icon: string; // Lucide icon identifier
  color?: string; // CSS color or Tailwind class
  order: number;
  targetModule: 'portal' | 'esurat' | 'stock' | 'po' | 'barangDatang' | 'menuHarian' | 'foodWaste' | 'petugas' | 'gizi' | 'akuntan' | 'external';
  requiredRole?: UserRole[];
  parentId?: string;
  isActive: boolean;
}

export interface MasterPegawai {
  id: string;
  nip: string;
  nama: string;
  email: string;
  telepon: string;
  divisiId: string;
  divisiNama: string;
  jabatanId: string;
  jabatanNama: string;
  status: 'Aktif' | 'Nonaktif';
}

export interface MasterDivisi {
  id: string;
  kode: string;
  nama: string;
  kepalaDivisi?: string;
  keterangan?: string;
  jabatanId?: string;
  jabatanNama?: string;
}

export interface MasterJabatan {
  id: string;
  kode: string;
  nama: string;
  divisiNama?: string;
  level?: number | string;
  deskripsi?: string;
  createdAt?: string;
}

export interface MasterGudang {
  id: string;
  kode: string;
  nama: string;
  lokasi: string;
  penanggungJawab: string;
  status: 'Aktif' | 'Nonaktif';
}

export interface MasterKategori {
  id: string;
  kode: string;
  nama: string;
  deskripsi?: string;
}

export interface MasterInstansi {
  id: string;
  kode: string;
  nama: string;
  alamat: string;
  telepon: string;
  email: string;
  kontakPerson: string;
}

// --- e-Surat Digital Domain ---
export interface SuratMasuk {
  id: string;
  nomorSurat: string;
  nomorAgenda: string;
  pengirim: string;
  perihal: string;
  tanggalSurat: string;
  tanggalTerima: string;
  sifat: 'Biasa' | 'Penting' | 'Rahasia' | 'Sangat Rahasia';
  status: 'Baru' | 'Proses Disposisi' | 'Selesai' | 'Diarsipkan';
  fileUrl?: string;
  qrCodeUrl?: string;
  ringkasan?: string;
}

export interface SuratKeluar {
  id: string;
  nomorSurat: string;
  tujuan: string;
  perihal: string;
  tanggalSurat: string;
  pembuat: string;
  statusApproval: 'Draft' | 'Menunggu Approval' | 'Disetujui' | 'Ditolak';
  approver?: string;
  templateId?: string;
  qrCodeUrl?: string;
  fileUrl?: string;
}

export interface Disposisi {
  id: string;
  suratMasukId: string;
  nomorSurat: string;
  pengirimDisposisi: string;
  penerimaDisposisi: string; // Divisi or Pegawai
  instruksi: string;
  sifat: 'Biasa' | 'Penting' | 'Segera';
  batasWaktu: string;
  status: 'Pending' | 'Dalam Proses' | 'Selesai';
  catatanPenerima?: string;
  tanggalDisposisi: string;
}

export interface TemplateSurat {
  id: string;
  nama: string;
  kategori: string;
  formatNomor: string;
  isiHeader: string;
  isiBody: string;
  isiFooter: string;
}

// --- Stock Opname Domain ---
export interface MasterBarang {
  id: string;
  kodeBarang: string;
  namaBarang: string;
  kategoriId: string;
  kategoriNama: string;
  gudangId: string;
  gudangNama: string;
  satuan: string;
  stokMinimal?: number;
  stokSekarang: number;
  stokAwal?: number;
  hargaSatuan: number;
  barcode: string;
  qrCodeUrl?: string;
  fotoUrl?: string;
  sumberSupplier?: string;
  keterangan?: string;
  status?: 'Aktif' | 'Tidak Aktif' | 'Arsip';
  updatedAt?: string;
}

export interface StockMovement {
  id: string;
  jenis: 'Masuk' | 'Keluar' | 'Stock Awal' | 'Penyesuaian Opname';
  barangId: string;
  kodeBarang: string;
  namaBarang: string;
  satuan?: string;
  jumlah: number;
  gudangId: string;
  gudangNama: string;
  referensiNota: string;
  keterangan: string;
  tanggal: string;
  petugas: string;
  sumberSupplier?: string;
  penerimaTujuan?: string;
  hargaSatuan?: number;
  totalHarga?: number;
  sisaStock?: number;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StockOpnameSession {
  id: string;
  kodeOpname: string;
  tanggal: string;
  gudangId: string;
  gudangNama: string;
  petugas: string;
  status: 'Draft' | 'Sedang Berjalan' | 'Selesai' | 'Dibatalkan';
  items: {
    barangId: string;
    kodeBarang: string;
    namaBarang: string;
    stokSistem: number;
    stokFisik: number;
    selisih: number;
    catatan: string;
  }[];
  catatanGeneral?: string;
}

export interface StockSummaryMetrics {
  totalBarang: number;
  totalStokPcs: number;
  totalNilaiPersediaan: number;
  masukHariIni: number;
  keluarHariIni: number;
  stokRendahCount: number;
  opnameTerakhir?: string;
}

// --- Central Features ---
export interface NotificationItem {
  id: string;
  modul: 'e-Surat' | 'Stock Opname' | 'System' | 'Master Data' | 'Tugas Divisi' | 'Penerima Manfaat' | 'Perencanaan Bahan' | 'Menu Harian';
  judul: string;
  pesan: string;
  tipe: 'info' | 'warning' | 'success' | 'error';
  isRead: boolean;
  createdAt: string;
  linkUrl?: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  namaUser: string;
  modul: string;
  aktivitas: string;
  detail?: string;
  tanggal: string;
  jam: string;
  browser: string;
  ipAddress: string;
  status: 'Sukses' | 'Gagal';
}

export interface PortalSettings {
  namaPortal: string;
  deskripsi: string;
  logoUrl: string;
  dashboardBackgroundUrl?: string;
  theme: 'light' | 'dark' | 'system';
  primaryColor: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  maintenanceMode: boolean;
  sessionTimeoutMinutes: number;
  rateLimitPerMin: number;
}

export type JenisBbm = 
  | 'Pertalite'
  | 'Pertamax'
  | 'Pertamax Turbo'
  | 'Solar'
  | 'Dexlite'
  | 'Pertamina Dex';

export interface MasterKendaraan {
  id: string;
  namaKendaraan: string;
  platNomor: string;
  jenisKendaraan: 'Mobil Operasional' | 'Mobil Box' | 'Motor' | 'Ambulance' | 'Bus' | 'Truk';
  standarKmLiter: number;
  status: 'Aktif' | 'Perbaikan' | 'Nonaktif';
}

export interface LaporanBbm {
  id: string;
  tanggalPembelian: string; // YYYY-MM-DD
  kendaraanId: string;
  kendaraanNama: string;
  platNomor: string;
  jenisBbm: JenisBbm;
  kmAwal: number;
  kmAkhir: number;
  jarakTempuh: number; // kmAkhir - kmAwal
  hargaBbm: number; // in Rupiah
  jumlahLiter: number; // Decimal (e.g. 8.53)
  kmLiterAktual: number; // jarakTempuh / jumlahLiter (2 decimals)
  standarKmLiter: number;
  statusPemakaian: 'Normal' | 'Tidak Normal';
  uploadStruk?: string; // image base64 or URL
  statusStruk: 'Ter-upload' | 'Belum Upload';
  keterangan: 'Pemakaian Wajar' | 'Boros';
  userInput: string;
  timestamp: string; // ISO DateTime
}

export interface BbmDashboardSummary {
  totalPengeluaranBulanIni: number;
  totalLiterBulanIni: number;
  totalJarakTempuhBulanIni: number;
  rataRataKmLiter: number;
  totalTransaksi: number;
  pengeluaranPerBulan: { bulan: string; totalRupiah: number; totalLiter: number }[];
  efisiensiPerKendaraan: { kendaraan: string; platNomor: string; kmLiterAktual: number; standarKmLiter: number; status: string }[];
  kendaraanTerboros: { kendaraan: string; platNomor: string; totalBorosCount: number; avgKmLiter: number; totalRupiah: number }[];
}

export interface GlobalSearchResult {
  id: string;
  type: 'Surat Masuk' | 'Surat Keluar' | 'Barang' | 'Pegawai' | 'Dokumen';
  modul: 'e-Surat' | 'Stock Opname' | 'Master Data';
  title: string;
  subtitle: string;
  badge: string;
  targetView: string;
}

// --- TUGAS DIVISI (DIVISION TASKS) INTERFACES ---
export type DivisiId = 'persiapan' | 'pengolahan' | 'pemorsian' | 'distribusi' | 'cuci_ompreng';

export interface TugasChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  jamMulai?: string; // HH:mm
  jamSelesai?: string; // HH:mm
  namaPetugas?: string;
  catatan?: string;
  foto?: string; // Base64 or image URL
  status: 'Belum Dikerjakan' | 'Sedang Dikerjakan' | 'Selesai';
}

export interface DivisiTaskRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  divisiId: DivisiId;
  divisiNama: string;
  penanggungJawab: string;
  shift: string; // e.g. 'Shift 1 (Pagi)', 'Shift 2 (Siang)', 'Shift 3 (Malam)'
  statusProduksi: 'Dalam Persiapan' | 'Proses Memasak' | 'Proses Pemorsian' | 'Pengiriman' | 'Selesai';
  jumlahProduksi: number; // e.g. 2500 porsi
  keterangan: string;
  menuHarian?: string;
  checklists: TugasChecklistItem[];
  catatanUmum?: string;
  updatedAt: string;
  createdBy: string;
}

export interface WhatsAppDivisiSetting {
  divisiId: DivisiId;
  divisiNama: string;
  nomorWa: string; // e.g. '6281234567890'
  namaKontak: string;
}

export interface TaskTemplate {
  id: string;
  divisiId: DivisiId;
  divisiNama: string;
  judulTemplate: string;
  checklists: string[];
}

// ==========================================
// PENERIMA MANFAAT (BENEFICIARY MODULE) TYPES
// ==========================================

export type KlasifikasiPorsi = 'Porsi Besar' | 'Porsi Kecil' | 'Porsi Balita' | 'Porsi Ibu Hamil' | 'Porsi Ibu Menyusui' | 'Balita' | 'Bumil & Busui' | 'Porsi Besar & Porsi Kecil';

export type KategoriLembaga = 
  | 'SD / MI' 
  | 'SMP / MTs' 
  | 'SMA / SMK / MA' 
  | 'PAUD / TK / RA' 
  | '3B (Baliat, Ibu Hamil & Ibu Menyusui)'
  | '3B (Balita, Ibu Hamil & Ibu Menyusui)'
  | 'Balita / Posyandu' 
  | 'Bumil & Busui' 
  | 'Pondok Pesantren' 
  | 'Lainnya';

export interface BeneficiaryGroup {
  id: string;
  nama: string; // PAUD/TK, SD, SMP, SMA/MA, Ibu Hamil, Ibu Menyusui, Balita, Guru/Staf
  kategoriUtama: 'Siswa' | 'Balita' | 'Ibu Hamil' | 'Ibu Menyusui' | '3B' | 'Guru / Staf' | 'Lainnya';
  kategoriLembaga?: KategoriLembaga;
  klasifikasiPorsi?: KlasifikasiPorsi;
  deskripsi?: string;
  alamat?: string;
  picNama?: string;
  kepalaNama?: string; // Nama Kepala Sekolah atau Kepala Desa
  nomorKontak?: string;
  picKontak?: string;
  urutan: number;
  status: 'Aktif' | 'Nonaktif';
  lembagaList?: Array<{
    id?: string;
    namaInstansi: string;
    npsn?: string;
    alamat?: string;
    picNama?: string;
    kontakPerson?: string;
    kepalaNama?: string; // Nama Kepala Sekolah atau Kepala Desa
    nomorKontak?: string;
    picKontak?: string;
    kategoriLembaga?: KategoriLembaga;
    targetSiswa: number;
    targetGuru: number;
    targetKader?: number;
    targetBalita?: number;
    targetBumilBusui?: number;
    total: number;
    klasifikasiPorsi: KlasifikasiPorsi;
    breakdownKelas?: Record<string, number>;
  }>;
}

export interface BeneficiaryLocation {
  id: string;
  groupId: string;
  groupNama: string;
  namaInstansi: string; // e.g. SD Zainul Hasan Genggong, MA Model Hafshawaty
  npsn?: string;
  alamat?: string;
  kontak?: string;
  picNama?: string;
  picTelepon?: string;
  kepalaNama?: string; // Nama Kepala Sekolah atau Kepala Desa
  kategoriLembaga?: KategoriLembaga;
  klasifikasiPorsi?: KlasifikasiPorsi;
  breakdownKelas?: Record<string, number>;
  kategoriBreakdown?: {
    siswa?: number;
    guru?: number;
    kader?: number;
    balita?: number;
    ibuHamil?: number;
    ibuMenyusui?: number;
    staf?: number;
    breakdownKelas?: Record<string, number>;
  };
  defaultJumlah: number;
  status: 'Aktif' | 'Nonaktif';
}

export interface DailyBeneficiaryRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  groupId: string;
  groupNama: string;
  locationId: string;
  namaInstansi: string;
  picNama?: string;
  picTelepon?: string;
  kepalaNama?: string;
  kategori: 'Siswa' | 'Balita' | 'Ibu Hamil' | 'Ibu Menyusui' | 'Guru / Staf' | 'Lainnya';
  kategoriLembaga?: KategoriLembaga;
  breakdownKelas?: Record<string, number>;
  klasifikasiPorsi?: KlasifikasiPorsi;
  statusKbm?: 'Aktif' | 'Libur Full' | 'Libur Sebagian';
  keteranganLibur?: string;
  catatan?: string;
  rincianSasaran?: {
    siswa: number;
    guru: number;
    balita: number;
    ibuHamil: number;
    ibuMenyusui: number;
    breakdownKelas?: Record<string, number>;
  };
  jumlahAwal: number;
  penambahan: number;
  pengurangan: number;
  totalPenerima: number; // jumlahAwal + penambahan - pengurangan
  keterangan?: string;
  status: 'DRAFT' | 'FINAL';
  finalizedBy?: string;
  finalizedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface BeneficiaryAuditLog {
  id: string;
  recordId: string;
  namaInstansi: string;
  tanggal: string;
  jam: string;
  user: string;
  dataSebelum: number;
  dataSesudah: number;
  selisih: number;
  keterangan: string;
}

export interface DailyBeneficiarySummary {
  tanggal: string;
  hasPlanning?: boolean;
  totalPenerima: number;
  totalPorsi: number;
  totalKelompok: number;
  totalInstansi: number;
  totalBalita: number;
  totalIbuHamil: number;
  totalIbuMenyusui: number;
  totalSiswa: number;
  totalGuru: number;
  portionBreakdown?: {
    porsiBesar: number;
    porsiKecil: number;
    porsiBesarSekolah?: number;
    porsiKecilSekolah?: number;
    broadPorsiBesar?: number;
    broadPorsiKecil?: number;
    porsiBalita?: number;
    porsiIbuHamil?: number;
    porsiIbuMenyusui?: number;
    balita?: number;
    bumilBusui?: number;
  };
  statusLock: 'DRAFT' | 'FINAL';
  finalizedBy?: string;
  finalizedAt?: string;
}

// =========================================================
// PERENCANAAN KEBUTUHAN BAHAN PANGAN (NUTRITION PLANNING) TYPES
// =========================================================

export interface MasterBahanPangan {
  id: string;
  namaBahan: string;
  kategori: string;
  satuanPembelian: string;
  satuanPerhitungan: string;
  bddDefault: number;
  hargaDasarPerKg: number;
  supplier?: string;
  lokasi?: string;
  keterangan?: string;
  statusAktif: 'Aktif' | 'Nonaktif';
  faktorKonversi?: string;
  updatedAt?: string;
}

export interface IngredientRecipeItem {
  ingredientId: string;
  ingredientName: string;
  netWeightGram: number;
  bddPercent: number;
}

export interface MasterMenuResep {
  id: string;
  namaMenu: string;
  kategoriMenu: string;
  deskripsi?: string;
  bahanResep: IngredientRecipeItem[];
  updatedAt?: string;
}

export type NutritionPlanStatus = 'Draft' | 'Dalam Perhitungan' | 'Final' | 'Disetujui' | 'Selesai' | 'Revisi';

export interface NutritionPlanRevisionRecord {
  version: number;
  reason: string;
  revisedBy: string;
  revisedAt: string;
  snapshotMenuName?: string;
  snapshotTotalCost?: number;
  snapshotTotalWeightKg?: number;
}

export interface NutritionPlan {
  id: string;
  tanggalPerencanaan: string;
  tanggalPelaksanaan: string;
  menuId?: string;
  menuName: string;
  targetGroup: string;
  targetCount: number;
  periode: 'Harian' | 'Mingguan' | 'Bulanan';
  keterangan?: string;
  nutritionistId: string;
  nutritionistName: string;
  kepalaSppgName?: string;
  status: NutritionPlanStatus;
  totalCost: number;
  totalWeightKg: number;
  ingredientsData?: any[];
  targetCountsConfig?: {
    porsiKecil: number;
    porsiBesar: number;
    balita: number;
    bumilBusui: number;
  };
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
  finalizedBy?: string;
  revisionReason?: string;
  revisionCount?: number;
  revisionRequestedAt?: string;
  revisionRequestedBy?: string;
  revisionHistory?: NutritionPlanRevisionRecord[];
}

export interface NutritionPlanItem {
  id: string;
  planId: string;
  menuName: string;
  ingredientId: string;
  ingredientName: string;
  targetGroup: string;
  netWeightGram: number;
  bddPercent: number;
  grossWeightGram: number;
  targetCount: number;
  requiredKg: number;
  pricePerKg: number;
  totalPrice: number;
  stockAvailable: number;
  shortageKg: number;
  status: 'CUKUP' | 'PERLU PENGADAAN' | 'HARGA BELUM ADA' | 'DATA BELUM LENGKAP';
  notes?: string;
}

export interface NutritionPlanRekapItem {
  ingredientId: string;
  ingredientName: string;
  category: string;
  unit: string;
  totalNetWeightGram: number;
  totalGrossWeightGram: number;
  totalRequiredKg: number;
  bufferPercent?: number;
  bufferKg?: number;
  totalWithBufferKg?: number;
  pembulatan?: number | string;
  satuanBeli?: string;
  pricePerKg: number;
  totalPrice: number;
  stockAvailable: number;
  shortageKg: number;
  status: 'CUKUP' | 'PERLU PENGADAAN' | 'HARGA BELUM ADA' | 'DATA BELUM LENGKAP';
  menusInvolved: string[];
}

export interface MultiGroupRow {
  no: number;
  ingredientId: string;
  ingredientName: string;
  satuan: string;
  pembulatan: string | number;
  porsiKecil: {
    netWeightGram: number;
    bddPercent: number;
    grossWeightGram: number;
    requiredKg: number;
  };
  porsiBesar: {
    netWeightGram: number;
    bddPercent: number;
    grossWeightGram: number;
    requiredKg: number;
  };
  balita: {
    netWeightGram: number;
    bddPercent: number;
    grossWeightGram: number;
    requiredKg: number;
  };
  bumilBusui: {
    netWeightGram: number;
    bddPercent: number;
    grossWeightGram: number;
    requiredKg: number;
  };
  totalKebutuhanKg: number;
  buffer5PercentKg: number;
  totalPlusBufferKg: number;
}

// =========================================================
// RENCANA ANGGARAN BIAYA & BELANJA (RAB) TYPES
// =========================================================

export interface RABTarifConfig {
  porsiKecil: number;  // Standard default: Rp 10.000
  porsiBesar: number;  // Standard default: Rp 15.000
  balita: number;      // Standard default: Rp 8.500
  bumilBusui: number;  // Standard default: Rp 12.500
}

export interface RABKomposisiConfig {
  bahanPanganPersen: number;        // Default: 100% (Penyerapan Pagu Belanja Bahan Baku 100%)
  operasionalPersen?: number;       // Default: 0% / Terpisah
  kemasanDistribusiPersen?: number; // Dihapus (0%)
}

export interface RABItemBahan {
  no: number;
  namaBahan: string;
  kategori: string;
  kebutuhanKg: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
  sumberHarga?: string;
  bobotPersen?: number;
}

export interface RABBiayaItem {
  id: string;
  namaItem: string;
  kategori: 'OPERASIONAL' | 'KEMASAN' | 'DISTRIBUSI_BBM' | 'LAINNYA';
  volume: number;
  satuan: string;
  hargaSatuan: number;
  subtotal: number;
  keterangan?: string;
}

export interface RABAnalisisKelayakan {
  totalPaguAnggaran: number;
  targetPlafondBahan?: number; // Diselaraskan 100% Pagu (Target Penyerapan Penuh)
  targetPenyerapanPagu: number; // 100% Pagu
  totalRealisasiBahan: number;
  selisihPlafondBahan?: number; // Selisih Pagu Anggaran
  sisaAnggaranPagu: number;     // totalPaguAnggaran - totalRealisasiBahan
  persentaseFoodCost: number;   // Persentase serapan belanja bahan dari pagu (Target 100%)
  persentaseSerapanPagu: number;// (totalRealisasiBahan / totalPaguAnggaran) * 100
  biayaPerPorsiRataRata: number;
  statusKelayakan: 'HEMAT_EFISIEN' | 'OPTIMAL_SESUAI_PAGU' | 'PERINGATAN_OVER_BUDGET';
  keteranganStatus: string;
  topCostDrivers: {
    namaBahan: string;
    subtotal: number;
    persen: number;
  }[];
}

export interface RABPlan {
  id: string;
  tanggalPelaksanaan: string;
  namaMenu: string;
  status: 'Draft' | 'Diajukan' | 'Disetujui' | 'Final';
  targetCounts: {
    porsiKecil: number;
    porsiBesar: number;
    balita: number;
    bumilBusui: number;
    total: number;
  };
  tarifConfig: RABTarifConfig;
  komposisiConfig: RABKomposisiConfig;
  totalPaguAnggaran: number;
  itemsBahanBaku: RABItemBahan[];
  totalBiayaBahanBaku: number;
  biayaOperasionalItems: RABBiayaItem[];
  totalBiayaOperasional: number;
  biayaKemasanDistribusiItems?: RABBiayaItem[];
  totalBiayaKemasanDistribusi?: number;
  cadanganTakTerduga: number;
  grandTotalRAB: number;
  analisis: RABAnalisisKelayakan;
  catatan?: string;
  penanggungJawab: {
    nutritionistName: string;
    kepalaSppgName: string;
    bendaharaName?: string;
  };
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface POItem {
  no: number;
  details: string;
  qty: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  notes?: string;
  category?: 'Bahan Baku' | 'Operasional';
}

export interface POSupplier {
  name: string;
  address: string;
  contact: string;
}

export interface POShipTo {
  name: string;
  address: string;
  contact: string;
}

export interface POSendLog {
  sentAt: string;
  sentTo: string;
  method: 'WhatsApp' | 'Email' | 'Portal' | 'Manual';
  status: 'Terkirim' | 'Gagal';
  notes?: string;
}

export interface POSupplierConfirmation {
  isConfirmed: boolean;
  confirmedAt?: string;
  confirmedBy?: string;
  notes?: string;
}

export interface POAdminConfirmation {
  isConfirmed: boolean;
  confirmedAt?: string;
  confirmedBy?: string;
  notes?: string;
}

export interface POSupplierShoppingStatus {
  isAccepted?: boolean;
  acceptedAt?: string;
  acceptedBy?: string;
  isShopping?: boolean;
  shoppingStartedAt?: string;
  isDispatched?: boolean;
  dispatchedAt?: string;
  driverName?: string;
  driverPhone?: string;
  driverPlate?: string;
  checkedItemIndexes?: number[];
  notes?: string;
}

export interface PurchaseOrderDocument {
  id: string;
  poNumber: string;
  poType: 'Bahan Baku' | 'Operasional' | 'Combined';
  periodeBatchId?: string;
  dayIndex?: number; // 1, 2, 3, 4, 5
  dayLabel?: string; // e.g. "Hari 1 dari 5 (Senin, 02 Sep 2026)"
  periodeStartDate: string;
  periodeEndDate: string;
  periodeDates: string[];
  date: string;
  orderDate?: string; // Tanggal Pemesanan (mengikuti menu harian)
  targetArrivalDate?: string; // Tanggal Target Tiba / Kedatangan Barang (H-1 sebelum tanggal menu)
  estimatedArrival: string;
  porsiBesar: number;
  porsiKecil: number;
  totalPorsi: number;
  menuSummary: string;
  supplier: POSupplier;
  shipTo: POShipTo;
  pemesan: string;
  approvedBy: string;
  approvedTitle: string;
  items: POItem[];
  totalAmount: number;
  additionalNotes?: string;
  status: 'Draft' | 'Diterbitkan' | 'Disetujui' | 'Dikonfirmasi Admin' | 'Terkirim WA' | 'Dikonfirmasi Supplier' | 'Diproses Belanja' | 'Dikirim Supplier' | 'Selesai';
  sendMethod?: 'WhatsApp' | 'Email' | 'Portal' | 'Manual';
  sendLogs?: POSendLog[];
  adminConfirmation?: POAdminConfirmation;
  supplierConfirmation?: POSupplierConfirmation;
  supplierShoppingStatus?: POSupplierShoppingStatus;
  createdAt: string;
  updatedAt: string;
}

export type JenisBarangDatang = 'Bahan Baku' | 'Operasional';
export type KualitasProdukBarangDatang = 'Baik' | 'Lumayan' | 'Jelek';

export interface DriverStaff {
  id: string;
  petugasId?: string;
  idPetugas?: string;
  jabatan?: string;
  nama: string;
  telepon: string;
  noSim: string;
  kendaraan: string;
  platNomor: string;
  foto: string;
  status: 'Aktif' | 'Tugas' | 'Nonaktif';
  catatan?: string;
  createdAt?: string;
}

export interface DistributionReport {
  id: string;
  tanggal: string; // YYYY-MM-DD
  idPetugas?: string;
  namaPetugasPengisi?: string;
  idPetugasPenginput?: string;
  namaPetugasPenginput?: string;
  driverId: string;
  driverNama: string;
  driverFoto?: string;
  driverKendaraan?: string;
  instansiId: string;
  namaInstansi: string;
  jumlahPenerimaManfaat: number;
  jamPengiriman: string; // HH:mm
  jamPenjemputan: string; // HH:mm
  dokPengiriman?: string; // photo base64/URL
  dokPenjemputan?: string; // photo base64/URL
  catatan?: string;
  status?: 'Selesai' | 'Dalam Proses' | 'Dibatalkan';
  telegramStatus?: string;
  mysqlSaved?: boolean;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface BarangDatang {
  id: string;
  hari: string; // e.g. "Senin", "Selasa", dll.
  tanggal: string; // Format YYYY-MM-DD
  hariTanggalFormatted?: string; // Format e.g. "Rabu, 09 September 2026"
  namaBarang: string;
  jumlahMasuk: number;
  satuan: string;
  jenisBarang: JenisBarangDatang;
  kualitasProduk?: KualitasProdukBarangDatang;
  dokumentasiUrl?: string; // URL foto / base64 dokumentasi
  keterangan?: string;
  petugas?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface NilaiGiziPorsi {
  energiKkal: number;
  proteinGram: number;
  lemakGram: number;
  karbohidratGram: number;
  seratGram?: number;
  keterangan?: string;
}

// --- Food Waste Domain ---
export interface FoodWasteItem {
  id: string;
  menu: string; // Nama komponen menu (e.g. Nasi, Chickem katsu, Tahu goreng, Curry wortel & kentang, Jeruk santang)
  jumlah: number; // Sisa makanan (Kg), e.g. 66.9
  satuan: string; // "Kg"
  penerimaManfaat: number; // e.g. 2808
  standarPorsi: number; // Standar Porsi (gram), e.g. 150, 50, 50, 50, 100
  totalDisajikanKg: number; // (penerimaManfaat * standarPorsi) / 1000, e.g. 421.2
  persentase: number; // (jumlah / totalDisajikanKg) * 100, e.g. 16
  kesimpulan: 'Baik Sekali' | 'Toleransi' | 'Perlu perbaikan menu' | string;
  catatan?: string;
}

export interface FoodWasteRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  hariTanggalFormatted: string; // e.g. "KAMIS, 06 AGUSTUS 2026"
  sppgName: string; // "SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN"
  penerimaManfaatTotal: number; // default total penerima manfaat for that day, e.g. 2808
  items: FoodWasteItem[];
  totalDisajikanKg: number;
  totalSisaKg: number;
  rataRataPersentase: number;
  kesimpulanUmum?: string;
  petugas?: string;
  catatanEvaluasi?: string;
  status?: 'Draft' | 'Final' | 'Terverifikasi';
  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface MenuHarianHargaItem {
  nama: string;
  harga: number;
}

export interface MenuHarianSasaran {
  tk: number;
  sd: number;
  smp: number;
  sma: number;
  balita: number;
  bumil_busui: number;
}

export interface MenuHarianRecord {
  id: string;
  tanggalOperasional: string; // Format YYYY-MM-DD
  hari?: string; // e.g. "Selasa"
  hariTanggalFormatted?: string; // e.g. "Selasa, 29 September 2026"
  namaMenu: string;
  kategoriPorsi?: string; // e.g. "Standar / Umum" | "Porsi Besar & Porsi Kecil" | "Porsi Besar" | "Porsi Kecil"
  namaSppg?: string;
  yayasan?: string;
  kaSppg?: string;
  plog?: string;
  plok?: string;
  itemsPorsiKecil?: MenuHarianHargaItem[];
  itemsPorsiBesar?: MenuHarianHargaItem[];
  totalHargaKecil?: number;
  totalHargaBesar?: number;
  energiKkal: number;
  proteinGram: number;
  lemakGram: number;
  karbohidratGram: number;
  seratGram?: number;
  giziPorsiBesar?: NilaiGiziPorsi;
  giziPorsiKecil?: NilaiGiziPorsi;
  sasaran?: MenuHarianSasaran;
  totalDistribusi?: number;
  rincianKomponen?: {
    karbohidrat?: string;
    laukHewani?: string;
    laukNabati?: string;
    sayur?: string;
    buahSusu?: string;
  };
  catatanGizi?: string;
  fotoMenuUrl?: string;
  fotoFileName?: string;
  fotoFileSizeKb?: number;
  petugas?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
}

export * from './documentTemplate';

// --- DAFTAR PETUGAS & SLIP GAJI HARIAN ---
export interface Petugas {
  id: string; // e.g. 'PTG-001'
  idPetugas?: string; // Kode unik 4 karakter (2 huruf kapital + 2 angka), e.g. 'HF42'
  nomor: string; // Nomer urut/ID petugas, e.g. '01', '02', 'PTG-001'
  nama: string; // Nama lengkap petugas
  jabatan: string; // Jabatan petugas
  divisi?: string; // Nama divisi sesuai Master Divisi
  kodeDivisi?: string; // Kode divisi sesuai Master Divisi (e.g. SIAP, OLAH, CHEF)
  alamat: string; // Alamat tempat tinggal
  besaranGaji: number; // Besaran gaji pokok harian (Rp/hari), e.g. 125000
  telepon?: string;
  status: 'Aktif' | 'Cuti' | 'Nonaktif';
  tanggalMulai?: string;
  nomorRekening?: string;
  namaBank?: string;
  keterangan?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type JenisAbsenPetugas = 'MASUK' | 'PULANG' | 'IZIN';
export type KategoriIzinPetugas = 'SAKIT' | 'IZIN' | 'LAINNYA';

export interface AbsensiWajahRecord {
  id: string;
  idPetugas: string;
  namaPetugas: string;
  jabatan: string;
  tanggal: string;
  jamAbsen: string;
  jenisAbsen: JenisAbsenPetugas;
  kategoriIzin?: KategoriIzinPetugas | null;
  keteranganIzin?: string | null;
  fotoWajah: string;
  fotoBukti?: string | null;
  latitude: number;
  longitude: number;
  jarakMeter: number;
  statusLokasi: string;
  createdAt?: string;
}

export interface AbsensiWajahRekapScanPoint {
  id: string;
  tanggal: string;
  jamAbsen: string;
  fotoWajah: string;
  fotoBukti?: string | null;
  kategoriIzin?: KategoriIzinPetugas | null;
  keteranganIzin?: string | null;
  latitude: number;
  longitude: number;
  jarakMeter: number;
  statusLokasi: string;
}

export interface AbsensiWajahRekapItem {
  key: string;
  idPetugas: string;
  nomorPetugas: string;
  namaPetugas: string;
  jabatan: string;
  tanggal: string;
  masuk: AbsensiWajahRekapScanPoint | null;
  pulang: AbsensiWajahRekapScanPoint | null;
  izin?: AbsensiWajahRekapScanPoint | null;
  isCarryOver: boolean;
  durasiKerja: string;
  statusKelengkapan: 'Lengkap' | 'Belum Pulang' | 'Pulang Saja' | 'Izin';
}

export interface PengaturanLokasiSppg {
  id?: number;
  namaLokasi: string;
  latitude: number;
  longitude: number;
  radiusMeter: number;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SlipGajiHarian {
  id: string; // e.g. 'SLIP-20261010-001'
  nomorSlip: string; // e.g. 'SLIP/SPPG/2026/10/001'
  tanggal: string; // YYYY-MM-DD
  hariTanggalFormatted?: string; // e.g. "Sabtu, 10 Oktober 2026"
  petugasId: string;
  nomorPetugas: string;
  namaPetugas: string;
  jabatan: string;
  divisi?: string;
  kodeDivisi?: string;
  alamat: string;

  // Komponen Harian
  kehadiranHari: number; // 1 (penuh), 0.5 (setengah hari)
  tarifGajiPerHari: number; // Besaran gaji pokok per hari
  gajiPokokHarian: number; // kehadiranHari * tarifGajiPerHari
  uangMakanHarian: number; // Uang makan harian
  uangTransportHarian: number; // Uang transport harian
  uangLemburHarian: number; // Lembur harian jika ada
  bonusHarian: number; // Insentif / bonus harian
  totalPenghasilanKotor: number;

  // Potongan
  potonganHarian: number; // Potongan harian (kasbon/keterlambatan)
  keteranganPotongan?: string;

  // Bersih Dibayarkan
  totalGajiBersih: number; // Bersih yang diterima per hari
  terbilang?: string; // Teks nominal terbilang

  // Status & Pembayaran
  metodePembayaran: 'Tunai' | 'Transfer Bank' | 'QRIS/E-Wallet';
  statusPembayaran: 'Lunas' | 'Belum Dibayar' | 'Tertunda';
  tanggalBayar?: string;
  jamBayar?: string;
  catatanTugas?: string;

  // Verifikasi & Tanda Tangan
  namaPenerima: string;
  namaBendahara: string;
  namaKepalaSppg?: string;

  createdAt?: string;
  updatedAt?: string;
  createdBy?: string;
}

export interface RekapGajiHarianSummary {
  tanggal: string;
  totalPetugasHadir: number;
  totalGajiDibayarkan: number;
  totalLunas: number;
  totalBelumLunas: number;
  totalGajiLunas: number;
  totalGajiBelumLunas: number;
  rataRataGajiHarian: number;
}

// --- REKAP ABSENSI PETUGAS HARIAN ---
export type StatusAbsensi = 'Hadir' | 'Setengah Hari' | 'Sakit' | 'Izin' | 'Alpha';

export interface AbsensiPetugasItem {
  petugasId: string;
  nomorPetugas: string;
  namaPetugas: string;
  jabatan: string;
  besaranGaji: number;
  statusAbsensi: StatusAbsensi;
  kehadiranHari: number; // 1, 0.5, 0
  jamMasuk?: string;
  jamKeluar?: string;
  keterangan?: string;
}

export interface RekapAbsensiHarian {
  id: string; // e.g. 'ABS-20261020'
  tanggal: string; // YYYY-MM-DD
  hariTanggalFormatted?: string;
  totalPetugas: number;
  totalHadir: number;
  totalSetengahHari: number;
  totalSakit: number;
  totalIzin: number;
  totalAlpha: number;
  totalMasuk: number;
  totalTidakMasuk: number;
  statusRekap: 'Draft' | 'Selesai';
  items: AbsensiPetugasItem[];
  catatan?: string;
  disinkronkanKeSlipGaji?: boolean;
  tanggalSinkronisasi?: string;
  createdAt?: string;
  updatedAt?: string;
  diverifikasiOleh?: string;
}

// --- BAST (BERITA ACARA SERAH TERIMA) DOKUMEN ---
export type BastStatus = 'DRAFT' | 'SIAP_DICETAK' | 'FINAL';

export interface BastDocument {
  id: string; // e.g. 'BAST-20261025-001'
  nomorBast: string; // e.g. '0103/BAST/SPPG-TMG/X/2026'
  tanggal: string; // YYYY-MM-DD
  hari: string; // e.g. 'Minggu'
  hariTanggalFormatted: string; // e.g. 'Minggu, 25 Oktober 2026'
  waktuPenerimaan?: string; // e.g. '07:30 WIB' or 'Jam …………… WIB'

  // School / Lembaga
  instansiId: string;
  namaSekolah: string; // e.g. 'TK ZAINUL HASAN'
  npsn?: string; // e.g. '20512345'
  alamatSekolah?: string;
  namaPic: string; // e.g. 'Lulut Biyadillah'
  telponPic: string; // e.g. '085234834095'
  isDataLengkap: boolean;

  // Beneficiary count / Package count
  jumlahPaketMakanan: number; // e.g. 221
  jumlahAlatMakan: number; // e.g. 221

  // SPPG Info
  namaSppg: string;
  unitCode: string; // e.g. 'SPPG-TMG'

  // Distribution Team
  namaTimDistribusi: string; // e.g. 'Tim Distribusi SPPG Hafshawaty 001 Genggong'
  namaPetugasDistribusi: string; // e.g. 'Abdus Salam'
  telponPetugasDistribusi: string; // e.g. '085212581665'

  // Authorized Official / Mengetahui
  namaKepalaSppg: string; // e.g. 'Sri Rohayu, S.Pd.'
  jabatanKepalaSppg: string; // e.g. 'Kepala SPPG Probolinggo Krejengan Temenggungan'

  status: BastStatus;
  catatan?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

// --- SUHU PENGOLAHAN (COOKING CCP MONITORING) ---
export type SesiSuhu = 'Sesi 1' | 'Sesi 2' | 'Sesi 3';

export interface SubKategoriSuhuItem {
  sesi: SesiSuhu;
  suhu: number; // in °C
  namaMenu?: string;
  catatan?: string;
}

export interface SuhuPengolahanRecord {
  id: string;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // e.g. '07:30 WIB'
  petugas: string; // automatic from logged-in user
  petugasRole?: string;
  
  // 4 Sub Kategori
  makananPokok: SubKategoriSuhuItem;
  proteinHewani: SubKategoriSuhuItem;
  proteinNabati: SubKategoriSuhuItem;
  sayuran: SubKategoriSuhuItem;
  
  fotoDokumentasiUrl?: string;
  catatanTambahan?: string;
  rataRataSuhu: number;
  statusCcp: 'Lolos CCP (≥ 75°C)' | 'Di Bawah Standar (< 75°C)';
  createdAt: string;
  updatedAt?: string;
}

