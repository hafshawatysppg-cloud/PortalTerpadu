import {
  OperationType,
  generateUniqueDocId,
  notifyFirestoreFailure,
  sanitizeForFirestore
} from './firestoreHelper';
import { safeParseJson } from './safeJson';
import { getLocalDateInputValue } from '../utils/realtimeDate';
import { MasterMenuRecord, initialMasterMenuRecords } from '../types/masterMenu';
import type { SiklusIngredientRow, SiklusMenuData } from '../components/nutrition/SiklusMenuView';
import type {
  GajiKaryawanRecord,
  GajiStafRecord,
  InsentifFasilitasRecord,
  InsentifPicRecord,
  OperasionalLainnyaItem,
  RabBahanBakuItem,
  RabOperasionalBarangItem,
  RealisasiBahanBakuItem,
  RealisasiOperasionalItem,
  RekapGajiHarianSavedRecord,
  SlipGajiNumberingConfig,
  SupplierKonfirmasiRecord
} from '../types/akuntan';
import {
  initialInsentifFasilitas,
  initialRealisasiBahanBaku,
  initialRealisasiOperasional
} from '../data/akuntanSeedData';

export const DEFAULT_SLIP_GAJI_NUMBERING: SlipGajiNumberingConfig = {
  startNumber: 67,
  nextNomorUrut: 67,
  digitLength: 3,
  kodeJenis: 'SLIP.GAJI',
  kodeInstansi: 'SPPG-TMG',
  resetMonthly: true,
  autoIncrementAfterPrint: true
};

export const DEFAULT_KWITANSI_PIC_SEKOLAH_NUMBERING: SlipGajiNumberingConfig = {
  startNumber: 1,
  nextNomorUrut: 1,
  digitLength: 3,
  kodeJenis: 'KWT.PIC',
  kodeInstansi: 'SPPG-TMG',
  resetMonthly: true,
  autoIncrementAfterPrint: true
};

export const DEFAULT_KWITANSI_PIC_POSYANDU_NUMBERING: SlipGajiNumberingConfig = {
  startNumber: 1,
  nextNomorUrut: 1,
  digitLength: 3,
  kodeJenis: 'KWT.POS',
  kodeInstansi: 'SPPG-TMG',
  resetMonthly: true,
  autoIncrementAfterPrint: true
};

export const DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING: SlipGajiNumberingConfig = {
  startNumber: 1,
  nextNomorUrut: 1,
  digitLength: 3,
  kodeJenis: 'BAST.FAS',
  kodeInstansi: 'SPPG-TMG',
  resetMonthly: true,
  autoIncrementAfterPrint: true
};

export interface AkuntanConfigState {
  selectedDate: string;
  rabBbLocked: boolean;
  rabOpLocked: boolean;
  opLainnyaLocked: boolean;
  rabOpBarangConfigured: boolean;
  gajiKaryawanConfigured: boolean;
  picLembagaConfigured: boolean;
  picPosyanduConfigured: boolean;
  opLainnyaConfigured: boolean;
  realisasiBbLockedMap: Record<string, boolean>;
  realisasiOpLockedMap: Record<string, boolean>;
  gajiKaryawanLockedMap: Record<string, boolean>;
  rekapGajiHarianMap: Record<string, RekapGajiHarianSavedRecord>;
  savedPrices: Record<string, number>;
  slipGajiNumbering: SlipGajiNumberingConfig;
  kwitansiPicSekolahNumbering?: SlipGajiNumberingConfig;
  kwitansiPicPosyanduNumbering?: SlipGajiNumberingConfig;
  beritaAcaraFasilitasNumbering?: SlipGajiNumberingConfig;
}

const DEFAULT_AKUNTAN_CONFIG: AkuntanConfigState = {
  selectedDate: getLocalDateInputValue(),
  rabBbLocked: false,
  rabOpLocked: false,
  opLainnyaLocked: false,
  rabOpBarangConfigured: false,
  gajiKaryawanConfigured: false,
  picLembagaConfigured: false,
  picPosyanduConfigured: false,
  opLainnyaConfigured: false,
  realisasiBbLockedMap: {},
  realisasiOpLockedMap: {},
  gajiKaryawanLockedMap: {},
  rekapGajiHarianMap: {},
  savedPrices: {},
  slipGajiNumbering: { ...DEFAULT_SLIP_GAJI_NUMBERING },
  kwitansiPicSekolahNumbering: { ...DEFAULT_KWITANSI_PIC_SEKOLAH_NUMBERING },
  kwitansiPicPosyanduNumbering: { ...DEFAULT_KWITANSI_PIC_POSYANDU_NUMBERING },
  beritaAcaraFasilitasNumbering: { ...DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING }
};

function mergeAkuntanConfigState(
  base: AkuntanConfigState,
  patch?: Partial<AkuntanConfigState> | null
): AkuntanConfigState {
  if (!patch) return base;
  return {
    ...base,
    ...patch,
    slipGajiNumbering: {
      ...DEFAULT_SLIP_GAJI_NUMBERING,
      ...(base.slipGajiNumbering || {}),
      ...(patch.slipGajiNumbering || {})
    },
    kwitansiPicSekolahNumbering: {
      ...DEFAULT_KWITANSI_PIC_SEKOLAH_NUMBERING,
      ...(base.kwitansiPicSekolahNumbering || {}),
      ...(patch.kwitansiPicSekolahNumbering || {})
    },
    kwitansiPicPosyanduNumbering: {
      ...DEFAULT_KWITANSI_PIC_POSYANDU_NUMBERING,
      ...(base.kwitansiPicPosyanduNumbering || {}),
      ...(patch.kwitansiPicPosyanduNumbering || {})
    },
    beritaAcaraFasilitasNumbering: {
      ...DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING,
      ...(base.beritaAcaraFasilitasNumbering || {}),
      ...(patch.beritaAcaraFasilitasNumbering || {})
    }
  };
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('pat_sso_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(extra || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

const SEED_SIKLUS_20261026: SiklusMenuData & { id: string } = {
  id: 'siklus_seed_20261026',
  tanggal: '2026-10-26',
  porsiKecil: [
    { id: 'pk-1', pairKey: 'p-1', namaMasakan: 'Nasi', bahanMasakan: 'Nasi', beratBersih: 100, energi: 180, protein: 3, lemak: 0.3, karbohidrat: 39.8, serat: 0.2 },
    { id: 'pk-2', pairKey: 'p-2', namaMasakan: 'Rolade daging', bahanMasakan: 'Daging sapi', beratBersih: 50, energi: 136.5, protein: 8.75, lemak: 11, karbohidrat: 0, serat: 0 },
    { id: 'pk-3', pairKey: 'p-3', namaMasakan: 'Rolade daging', bahanMasakan: 'Tepung terigu', beratBersih: 5, energi: 17.5, protein: 0.55, lemak: 0.07, karbohidrat: 3.65, serat: 0 },
    { id: 'pk-4', pairKey: 'p-4', namaMasakan: 'Rolade daging', bahanMasakan: 'Minyak', beratBersih: 5, energi: 44.5, protein: 0, lemak: 5, karbohidrat: 0, serat: 0 },
    { id: 'pk-5', pairKey: 'p-5', namaMasakan: 'Tempe krispy', bahanMasakan: 'Tempe', beratBersih: 50, energi: 100.5, protein: 10.4, lemak: 4.4, karbohidrat: 6.75, serat: 0.7 },
    { id: 'pk-6', pairKey: 'p-6', namaMasakan: 'Tempe krispy', bahanMasakan: 'Tepung krispy', beratBersih: 10, energi: 33.3, protein: 0.9, lemak: 0.1, karbohidrat: 7.72, serat: 0.03 },
    { id: 'pk-7', pairKey: 'p-7', namaMasakan: 'Tempe krispy', bahanMasakan: 'Minyak', beratBersih: 5, energi: 44.5, protein: 0, lemak: 5, karbohidrat: 0, serat: 0 },
    { id: 'pk-8', pairKey: 'p-8', namaMasakan: 'Tumis jagung & wortel', bahanMasakan: 'Jagung', beratBersih: 25, energi: 92, protein: 1.37, lemak: 1.15, karbohidrat: 19.5, serat: 0.72 },
    { id: 'pk-9', pairKey: 'p-9', namaMasakan: 'Tumis jagung & wortel', bahanMasakan: 'Wortel', beratBersih: 25, energi: 9, protein: 0.25, lemak: 0.15, karbohidrat: 1.97, serat: 0.25 },
    { id: 'pk-10', pairKey: 'p-10', namaMasakan: 'Tumis jagung & wortel', bahanMasakan: 'Minyak', beratBersih: 2.5, energi: 22.1, protein: 0, lemak: 2.5, karbohidrat: 0, serat: 0 },
    { id: 'pk-11', pairKey: 'p-11', namaMasakan: 'Semangka kuning', bahanMasakan: 'Semangka kuning', beratBersih: 100, energi: 28, protein: 0.5, lemak: 0.2, karbohidrat: 6.9, serat: 0.4 }
  ] as SiklusIngredientRow[],
  porsiBesar: [
    { id: 'pb-1', pairKey: 'p-1', namaMasakan: 'Nasi', bahanMasakan: 'Nasi', beratBersih: 150, energi: 270, protein: 4.5, lemak: 0.45, karbohidrat: 59.7, serat: 0.2 },
    { id: 'pb-2', pairKey: 'p-2', namaMasakan: 'Rolade daging', bahanMasakan: 'Daging sapi', beratBersih: 50, energi: 136.5, protein: 8.75, lemak: 11, karbohidrat: 0, serat: 0 },
    { id: 'pb-3', pairKey: 'p-3', namaMasakan: 'Rolade daging', bahanMasakan: 'Tepung terigu', beratBersih: 5, energi: 17.5, protein: 0.55, lemak: 0.07, karbohidrat: 3.65, serat: 0 },
    { id: 'pb-4', pairKey: 'p-4', namaMasakan: 'Rolade daging', bahanMasakan: 'Minyak', beratBersih: 5, energi: 44.5, protein: 0, lemak: 5, karbohidrat: 0, serat: 0 },
    { id: 'pb-5', pairKey: 'p-5', namaMasakan: 'Tempe krispy', bahanMasakan: 'Tempe', beratBersih: 50, energi: 100.5, protein: 10.4, lemak: 4.4, karbohidrat: 6.75, serat: 0.7 },
    { id: 'pb-6', pairKey: 'p-6', namaMasakan: 'Tempe krispy', bahanMasakan: 'Tepung krispy', beratBersih: 10, energi: 33.3, protein: 0.9, lemak: 0.1, karbohidrat: 7.72, serat: 0.03 },
    { id: 'pb-7', pairKey: 'p-7', namaMasakan: 'Tempe krispy', bahanMasakan: 'Minyak', beratBersih: 5, energi: 44.5, protein: 0, lemak: 5, karbohidrat: 0, serat: 0 },
    { id: 'pb-8', pairKey: 'p-8', namaMasakan: 'Tumis jagung & wortel', bahanMasakan: 'Jagung', beratBersih: 25, energi: 92, protein: 1.37, lemak: 1.15, karbohidrat: 19.5, serat: 0.72 },
    { id: 'pb-9', pairKey: 'p-9', namaMasakan: 'Tumis jagung & wortel', bahanMasakan: 'Wortel', beratBersih: 25, energi: 9, protein: 0.25, lemak: 0.15, karbohidrat: 1.97, serat: 0.25 },
    { id: 'pb-10', pairKey: 'p-10', namaMasakan: 'Tumis jagung & wortel', bahanMasakan: 'Minyak', beratBersih: 2.5, energi: 22.1, protein: 0, lemak: 2.5, karbohidrat: 0, serat: 0 },
    { id: 'pb-11', pairKey: 'p-11', namaMasakan: 'Semangka kuning', bahanMasakan: 'Semangka kuning', beratBersih: 100, energi: 28, protein: 0.5, lemak: 0.2, karbohidrat: 6.9, serat: 0.4 }
  ] as SiklusIngredientRow[],
  customColumns: [],
  isLocked: true
};

interface OperationalState {
  masterMenus: MasterMenuRecord[];
  masterMenusLoaded: boolean;
  siklusCycles: Record<string, SiklusMenuData & { id?: string }>;
  siklusCyclesLoaded: boolean;
  akuntanConfigs: AkuntanConfigState;
  akuntanConfigsLoaded: boolean;
  rabBahanBaku: RabBahanBakuItem[];
  rabOpBarang: RabOperasionalBarangItem[];
  gajiKaryawan: GajiKaryawanRecord[];
  picLembaga: InsentifPicRecord[];
  picPosyandu: InsentifPicRecord[];
  gajiStaf: GajiStafRecord[];
  opLainnya: OperasionalLainnyaItem[];
  insentifFasilitas: InsentifFasilitasRecord[];
  realisasiBb: RealisasiBahanBakuItem[];
  realisasiOp: RealisasiOperasionalItem[];
  supplierKonfirmasi: SupplierKonfirmasiRecord[];
  nutritionPlans: any[];
  barangDatang: any[];
}

const state: OperationalState = {
  masterMenus: [...initialMasterMenuRecords],
  masterMenusLoaded: false,
  siklusCycles: { '2026-10-26': SEED_SIKLUS_20261026 },
  siklusCyclesLoaded: false,
  akuntanConfigs: { ...DEFAULT_AKUNTAN_CONFIG },
  akuntanConfigsLoaded: false,
  rabBahanBaku: [],
  rabOpBarang: [],
  gajiKaryawan: [],
  picLembaga: [],
  picPosyandu: [],
  gajiStaf: [],
  opLainnya: [],
  insentifFasilitas: [...initialInsentifFasilitas],
  realisasiBb: [...initialRealisasiBahanBaku],
  realisasiOp: [...initialRealisasiOperasional],
  supplierKonfirmasi: [],
  nutritionPlans: [],
  barangDatang: []
};

export type StoreSliceKey =
  | 'masterMenus'
  | 'siklusCycles'
  | 'akuntanConfigs'
  | 'rabBahanBaku'
  | 'rabOpBarang'
  | 'gajiKaryawan'
  | 'picLembaga'
  | 'picPosyandu'
  | 'gajiStaf'
  | 'opLainnya'
  | 'insentifFasilitas'
  | 'realisasiBb'
  | 'realisasiOp'
  | 'supplierKonfirmasi'
  | 'nutritionPlans'
  | 'barangDatang';

const listeners = new Map<StoreSliceKey, Set<() => void>>();
let storeInitialized = false;
let serverPersistTimer: ReturnType<typeof setTimeout> | null = null;
let serverHydrationPromise: Promise<void> | null = null;

const COLLECTION_SLICE_MAP: Record<string, StoreSliceKey> = {
  akuntan_rab_bahan_baku: 'rabBahanBaku',
  akuntan_rab_op_barang: 'rabOpBarang',
  akuntan_gaji_karyawan: 'gajiKaryawan',
  akuntan_pic_lembaga: 'picLembaga',
  akuntan_pic_posyandu: 'picPosyandu',
  akuntan_gaji_staf: 'gajiStaf',
  akuntan_op_lainnya: 'opLainnya',
  akuntan_insentif_fasilitas: 'insentifFasilitas',
  akuntan_realisasi_bb: 'realisasiBb',
  akuntan_realisasi_op: 'realisasiOp',
  supplier_konfirmasi_pesanan: 'supplierKonfirmasi',
  nutritionPlans: 'nutritionPlans',
  barangDatang: 'barangDatang'
};

function notifySlice(key: StoreSliceKey) {
  const subs = listeners.get(key);
  if (subs) {
    subs.forEach((cb) => {
      try {
        cb();
      } catch (_) {}
    });
  }
  if (typeof window !== 'undefined') {
    if (key === 'masterMenus') {
      window.dispatchEvent(new CustomEvent('sppg-master-menu-updated', { detail: state.masterMenus }));
    } else if (key === 'siklusCycles') {
      window.dispatchEvent(new CustomEvent('sppg_siklus_menu_changed'));
    } else if (key === 'rabBahanBaku' || key === 'akuntanConfigs') {
      window.dispatchEvent(new CustomEvent('sppg-akuntan-rab-updated'));
    }
  }
}

function getSerializableSlices(): Record<string, any> {
  return {
    masterMenus: state.masterMenus,
    siklusCycles: state.siklusCycles,
    akuntanConfigs: state.akuntanConfigs,
    rabBahanBaku: state.rabBahanBaku,
    rabOpBarang: state.rabOpBarang,
    gajiKaryawan: state.gajiKaryawan,
    picLembaga: state.picLembaga,
    picPosyandu: state.picPosyandu,
    gajiStaf: state.gajiStaf,
    opLainnya: state.opLainnya,
    insentifFasilitas: state.insentifFasilitas,
    realisasiBb: state.realisasiBb,
    realisasiOp: state.realisasiOp,
    supplierKonfirmasi: state.supplierKonfirmasi,
    nutritionPlans: state.nutritionPlans,
    barangDatang: state.barangDatang
  };
}

async function persistOperationalSnapshotNow(): Promise<void> {
  if (typeof window === 'undefined') return;
  const res = await fetch('/api/v1/cloud/operational-snapshot', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ slices: getSerializableSlices() })
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} saat menyimpan snapshot operasional`);
  }
}

function schedulePersistOperationalSnapshot(delayMs = 250): void {
  if (typeof window === 'undefined') return;
  if (serverPersistTimer) clearTimeout(serverPersistTimer);
  serverPersistTimer = setTimeout(() => {
    serverPersistTimer = null;
    void persistOperationalSnapshotNow().catch(() => {});
  }, delayMs);
}

async function hydrateOperationalStoreFromServer(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (serverHydrationPromise) return serverHydrationPromise;

  serverHydrationPromise = (async () => {
    try {
      const [snapRes, masterRes, siklusRes, nutritionRes, barangRes, akuntanCfgRes, gajiKaryawanRes, supplierKonfRes] =
        await Promise.allSettled([
          fetch('/api/v1/cloud/operational-snapshot'),
          fetch('/api/master-menu'),
          fetch('/api/siklus-menu'),
          fetch('/api/v1/nutrition-plans'),
          fetch('/api/mysql/logistik'),
          fetch('/api/portal-settings/akuntan_configs'),
          fetch('/api/v1/cloud/collection/akuntan_gaji_karyawan'),
          fetch('/api/v1/cloud/collection/supplier_konfirmasi_pesanan')
        ]);

      const updatedSlices: StoreSliceKey[] = [];

      if (snapRes.status === 'fulfilled' && snapRes.value.ok) {
        const json = await safeParseJson<{ success?: boolean; data?: Record<string, any>; slices?: Record<string, any> }>(snapRes.value);
        const slices = json?.slices || json?.data;
        if (slices && typeof slices === 'object') {
          if (Array.isArray(slices.masterMenus) && slices.masterMenus.length > 0) {
            state.masterMenus = slices.masterMenus;
            updatedSlices.push('masterMenus');
          }
          if (slices.siklusCycles && typeof slices.siklusCycles === 'object' && Object.keys(slices.siklusCycles).length > 0) {
            state.siklusCycles = slices.siklusCycles;
            updatedSlices.push('siklusCycles');
          }
          if (slices.akuntanConfigs && typeof slices.akuntanConfigs === 'object') {
            state.akuntanConfigs = mergeAkuntanConfigState(
              DEFAULT_AKUNTAN_CONFIG,
              slices.akuntanConfigs as Partial<AkuntanConfigState>
            );
            updatedSlices.push('akuntanConfigs');
          }
          const arrayKeys: Array<Exclude<StoreSliceKey, 'masterMenus' | 'siklusCycles' | 'akuntanConfigs'>> = [
            'rabBahanBaku',
            'rabOpBarang',
            'gajiKaryawan',
            'picLembaga',
            'picPosyandu',
            'gajiStaf',
            'opLainnya',
            'insentifFasilitas',
            'realisasiBb',
            'realisasiOp',
            'supplierKonfirmasi',
            'nutritionPlans',
            'barangDatang'
          ];
          for (const k of arrayKeys) {
            if (Array.isArray(slices[k]) && slices[k].length > 0) {
              (state as any)[k] = slices[k];
              updatedSlices.push(k);
            }
          }
        }
      }

      if (akuntanCfgRes.status === 'fulfilled' && akuntanCfgRes.value.ok) {
        const json = await safeParseJson<{ success?: boolean; data?: Partial<AkuntanConfigState> | null }>(akuntanCfgRes.value);
        if (json?.success && json.data && typeof json.data === 'object') {
          const remoteCfg = json.data;
          state.akuntanConfigs = mergeAkuntanConfigState(state.akuntanConfigs, {
            ...remoteCfg,
            realisasiBbLockedMap: {
              ...(state.akuntanConfigs.realisasiBbLockedMap || {}),
              ...(remoteCfg.realisasiBbLockedMap || {})
            },
            realisasiOpLockedMap: {
              ...(state.akuntanConfigs.realisasiOpLockedMap || {}),
              ...(remoteCfg.realisasiOpLockedMap || {})
            },
            gajiKaryawanLockedMap: {
              ...(state.akuntanConfigs.gajiKaryawanLockedMap || {}),
              ...(remoteCfg.gajiKaryawanLockedMap || {})
            },
            rekapGajiHarianMap: {
              ...(state.akuntanConfigs.rekapGajiHarianMap || {}),
              ...(remoteCfg.rekapGajiHarianMap || {})
            }
          });
          updatedSlices.push('akuntanConfigs');
        }
      }

      if (gajiKaryawanRes.status === 'fulfilled' && gajiKaryawanRes.value.ok) {
        const json = await safeParseJson<{ success?: boolean; data?: GajiKaryawanRecord[] }>(gajiKaryawanRes.value);
        if (Array.isArray(json?.data) && json.data.length > 0 && state.gajiKaryawan.length === 0) {
          state.gajiKaryawan = json.data;
          updatedSlices.push('gajiKaryawan');
        }
      }

      if (supplierKonfRes.status === 'fulfilled' && supplierKonfRes.value.ok) {
        const json = await safeParseJson<{ success?: boolean; data?: SupplierKonfirmasiRecord[] }>(supplierKonfRes.value);
        if (Array.isArray(json?.data) && json.data.length > 0) {
          state.supplierKonfirmasi = json.data;
          updatedSlices.push('supplierKonfirmasi');
        }
      }

      if (masterRes.status === 'fulfilled' && masterRes.value.ok) {
        const json = await safeParseJson<{ data?: MasterMenuRecord[] }>(masterRes.value);
        if (Array.isArray(json?.data) && json.data.length > 0) {
          state.masterMenus = json.data.sort((a, b) =>
            (b.tanggalPelaksanaan || '').localeCompare(a.tanggalPelaksanaan || '')
          );
          updatedSlices.push('masterMenus');
        }
      }

      if (siklusRes.status === 'fulfilled' && siklusRes.value.ok) {
        const json = await safeParseJson<{ data?: Array<SiklusMenuData & { id?: string }> }>(siklusRes.value);
        if (Array.isArray(json?.data) && json.data.length > 0) {
          const map: Record<string, SiklusMenuData & { id?: string }> = { ...state.siklusCycles };
          json.data.forEach((d) => {
            if (d?.tanggal) map[d.tanggal] = d;
          });
          state.siklusCycles = map;
          updatedSlices.push('siklusCycles');
        }
      }

      if (nutritionRes.status === 'fulfilled' && nutritionRes.value.ok) {
        const json = await safeParseJson<{ data?: any[] }>(nutritionRes.value);
        if (Array.isArray(json?.data) && json.data.length > 0) {
          state.nutritionPlans = json.data;
          updatedSlices.push('nutritionPlans');
        }
      }

      if (barangRes.status === 'fulfilled' && barangRes.value.ok) {
        const json = await safeParseJson<{ data?: any[] }>(barangRes.value);
        if (Array.isArray(json?.data) && json.data.length > 0) {
          state.barangDatang = json.data;
          updatedSlices.push('barangDatang');
        }
      }

      state.masterMenusLoaded = true;
      state.siklusCyclesLoaded = true;
      state.akuntanConfigsLoaded = true;
      Array.from(new Set(updatedSlices)).forEach((k) => notifySlice(k));
    } catch (_) {
    } finally {
      serverHydrationPromise = null;
    }
  })();

  return serverHydrationPromise;
}

export function subscribeOperationalSlice(key: StoreSliceKey, listener: () => void): () => void {
  if (!storeInitialized) {
    initOperationalFirestoreStore();
  }
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

export function initOperationalFirestoreStore(): void {
  if (storeInitialized || typeof window === 'undefined') return;
  storeInitialized = true;
  void hydrateOperationalStoreFromServer();
}

export async function waitForOperationalHydration(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!storeInitialized) {
    initOperationalFirestoreStore();
  }
  if (!state.akuntanConfigsLoaded) {
    await hydrateOperationalStoreFromServer();
  }
}

export const isOperationalHydrated = (): boolean => state.akuntanConfigsLoaded;

export const getMasterMenusSnapshot = (): MasterMenuRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.masterMenus;
};
export const getSiklusCyclesSnapshot = (): Record<string, SiklusMenuData & { id?: string }> => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.siklusCycles;
};
export const getAkuntanConfigsSnapshot = (): AkuntanConfigState => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.akuntanConfigs;
};
export const getRabBahanBakuSnapshot = (): RabBahanBakuItem[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.rabBahanBaku;
};
export const getRabOpBarangSnapshot = (): RabOperasionalBarangItem[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.rabOpBarang;
};
export const getGajiKaryawanSnapshot = (): GajiKaryawanRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.gajiKaryawan;
};
export const getPicLembagaSnapshot = (): InsentifPicRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.picLembaga;
};
export const getPicPosyanduSnapshot = (): InsentifPicRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.picPosyandu;
};
export const getGajiStafSnapshot = (): GajiStafRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.gajiStaf;
};
export const getOpLainnyaSnapshot = (): OperasionalLainnyaItem[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.opLainnya;
};
export const getInsentifFasilitasSnapshot = (): InsentifFasilitasRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.insentifFasilitas;
};
export const getRealisasiBbSnapshot = (): RealisasiBahanBakuItem[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.realisasiBb;
};
export const getRealisasiOpSnapshot = (): RealisasiOperasionalItem[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.realisasiOp;
};
export const getSupplierKonfirmasiSnapshot = (): SupplierKonfirmasiRecord[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.supplierKonfirmasi;
};
export const getNutritionPlansSnapshot = (): any[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.nutritionPlans;
};
export const getBarangDatangSnapshot = (): any[] => {
  if (!storeInitialized) initOperationalFirestoreStore();
  return state.barangDatang;
};

export async function saveSupplierKonfirmasiRecords(
  items: SupplierKonfirmasiRecord[]
): Promise<SupplierKonfirmasiRecord[]> {
  const map = new Map<string, SupplierKonfirmasiRecord>();
  for (const existing of state.supplierKonfirmasi) {
    map.set(existing.id, existing);
  }
  for (const item of items) {
    const clean = sanitizeForFirestore(item);
    map.set(clean.id, clean);
  }
  const nextList = Array.from(map.values());
  state.supplierKonfirmasi = nextList;
  notifySlice('supplierKonfirmasi');
  await persistCollectionSliceToMysql('supplier_konfirmasi_pesanan');
  return nextList;
}

function upsertLocalSliceItem<T extends { id: string }>(collectionName: string, item: T): void {
  const sliceKey = COLLECTION_SLICE_MAP[collectionName];
  if (!sliceKey) return;
  const current = Array.isArray((state as any)[sliceKey]) ? [...((state as any)[sliceKey] as T[])] : [];
  const idx = current.findIndex((x) => x.id === item.id);
  if (idx >= 0) {
    current[idx] = { ...current[idx], ...item };
  } else {
    current.unshift(item);
  }
  (state as any)[sliceKey] = current;
  notifySlice(sliceKey);
  schedulePersistOperationalSnapshot();
}

function removeLocalSliceItem(collectionName: string, id: string): void {
  const sliceKey = COLLECTION_SLICE_MAP[collectionName];
  if (!sliceKey) return;
  const current = Array.isArray((state as any)[sliceKey]) ? ((state as any)[sliceKey] as any[]) : [];
  (state as any)[sliceKey] = current.filter((x) => x.id !== id);
  notifySlice(sliceKey);
  schedulePersistOperationalSnapshot();
}

async function persistCollectionSliceToMysql(
  collectionName: string,
  options?: { skipSnapshot?: boolean }
): Promise<void> {
  const sliceKey = COLLECTION_SLICE_MAP[collectionName];
  if (!sliceKey) return;
  const items = Array.isArray((state as any)[sliceKey]) ? (state as any)[sliceKey] : [];
  const res = await fetch(`/api/v1/cloud/collection/${encodeURIComponent(collectionName)}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ data: items })
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} saat menyimpan koleksi ${collectionName}`);
  }
  if (!options?.skipSnapshot) {
    await persistOperationalSnapshotNow();
  }
}

// ---------------- Master Menu MySQL CRUD ----------------
export async function createMasterMenuDoc(input: Omit<MasterMenuRecord, 'id'>): Promise<MasterMenuRecord> {
  const prefix = `MM_${(input.tanggalPelaksanaan || '').replace(/-/g, '') || 'MENU'}`;
  const docId = generateUniqueDocId(prefix);
  const record: MasterMenuRecord = { ...input, id: docId };
  state.masterMenus = [record, ...state.masterMenus].sort((a, b) =>
    (b.tanggalPelaksanaan || '').localeCompare(a.tanggalPelaksanaan || '')
  );
  notifySlice('masterMenus');

  try {
    const res = await fetch('/api/master-menu', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(sanitizeForFirestore(record))
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    await persistOperationalSnapshotNow();
    return record;
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.CREATE, `master-menu/${docId}`, 'Gagal menyimpan Master Menu baru ke MySQL');
    throw new Error(msg);
  }
}

export async function updateMasterMenuDoc(id: string, patch: Partial<MasterMenuRecord>): Promise<void> {
  state.masterMenus = state.masterMenus
    .map((m) => (m.id === id ? { ...m, ...patch } : m))
    .sort((a, b) => (b.tanggalPelaksanaan || '').localeCompare(a.tanggalPelaksanaan || ''));
  notifySlice('masterMenus');

  try {
    const updated = state.masterMenus.find((m) => m.id === id) || { ...patch, id };
    const res = await fetch(`/api/master-menu/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(sanitizeForFirestore(updated))
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    await persistOperationalSnapshotNow();
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.UPDATE, `master-menu/${id}`, 'Gagal memperbarui Master Menu di MySQL');
    throw new Error(msg);
  }
}

export async function deleteMasterMenuDoc(id: string): Promise<void> {
  state.masterMenus = state.masterMenus.filter((m) => m.id !== id);
  notifySlice('masterMenus');

  try {
    const res = await fetch(`/api/master-menu/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    await persistOperationalSnapshotNow();
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.DELETE, `master-menu/${id}`, 'Gagal menghapus Master Menu dari MySQL');
    throw new Error(msg);
  }
}

// ---------------- Siklus Menu MySQL CRUD ----------------
export async function saveSiklusMenuCycleDoc(tanggal: string, payload: SiklusMenuData): Promise<SiklusMenuData & { id: string }> {
  const existing = state.siklusCycles[tanggal];
  const docId = existing?.id || generateUniqueDocId(`siklus_${tanggal}`);
  const fullPayload = sanitizeForFirestore({ ...payload, id: docId, tanggal });
  state.siklusCycles = { ...state.siklusCycles, [tanggal]: fullPayload };
  notifySlice('siklusCycles');

  try {
    const res = await fetch('/api/siklus-menu', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(fullPayload)
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    await persistOperationalSnapshotNow();
    return fullPayload;
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.WRITE, `siklus-menu/${docId}`, 'Gagal menyimpan Siklus Menu ke MySQL');
    throw new Error(msg);
  }
}

// ---------------- Akuntan Configs & Collections MySQL CRUD ----------------
export async function updateAkuntanConfigDoc(
  patch: Partial<AkuntanConfigState>,
  options?: { skipSnapshot?: boolean; silent?: boolean }
): Promise<void> {
  const previousConfig = state.akuntanConfigs;
  state.akuntanConfigs = mergeAkuntanConfigState(state.akuntanConfigs, patch);
  if (!options?.silent) {
    notifySlice('akuntanConfigs');
  }

  try {
    const res = await fetch('/api/portal-settings/akuntan_configs', {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        category: 'akuntan',
        payload: sanitizeForFirestore({ id: 'main', ...state.akuntanConfigs })
      })
    });
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error('Sesi login berakhir (HTTP 401). Silakan login ulang untuk menyimpan perubahan.');
      }
      throw new Error(`HTTP ${res.status}`);
    }
    if (!options?.skipSnapshot) {
      await persistOperationalSnapshotNow();
    }
  } catch (err) {
    state.akuntanConfigs = previousConfig;
    notifySlice('akuntanConfigs');
    const msg = notifyFirestoreFailure(err, OperationType.UPDATE, 'portal-settings/akuntan_configs', 'Gagal menyimpan pengaturan Akuntan ke MySQL');
    throw new Error(msg);
  }
}

export async function fetchPortalSettingPayload<T = unknown>(key: string): Promise<T | null> {
  try {
    const res = await fetch(`/api/portal-settings/${encodeURIComponent(key)}`);
    if (!res.ok) return null;
    const json = await safeParseJson<{ success?: boolean; data?: T | null }>(res);
    return json?.success ? (json.data ?? null) : null;
  } catch {
    return null;
  }
}

export async function savePortalSettingPayload<T = unknown>(
  key: string,
  payload: T,
  category: string = 'akuntan'
): Promise<void> {
  const res = await fetch(`/api/portal-settings/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      category,
      payload: sanitizeForFirestore(payload)
    })
  });
  if (!res.ok) {
    throw new Error(`Gagal menyimpan pengaturan ${key} (HTTP ${res.status})`);
  }
}

export async function saveAkuntanItemDoc<T extends { id: string }>(
  collectionName: string,
  item: T
): Promise<T> {
  const docId = item.id || generateUniqueDocId(collectionName);
  const payload = sanitizeForFirestore({ ...item, id: docId });
  upsertLocalSliceItem(collectionName, payload);

  try {
    await persistCollectionSliceToMysql(collectionName);
    return payload;
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.WRITE, `${collectionName}/${docId}`, `Gagal menyimpan data ${collectionName} ke MySQL`);
    throw new Error(msg);
  }
}

export async function updateAkuntanItemFields(
  collectionName: string,
  id: string,
  fields: Record<string, any>
): Promise<void> {
  const sanitizedFields = sanitizeForFirestore(fields);
  upsertLocalSliceItem(collectionName, { id, ...sanitizedFields });

  try {
    await persistCollectionSliceToMysql(collectionName);
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.UPDATE, `${collectionName}/${id}`, `Gagal memperbarui data ${collectionName} di MySQL`);
    throw new Error(msg);
  }
}

export async function deleteAkuntanItemDoc(collectionName: string, id: string): Promise<void> {
  removeLocalSliceItem(collectionName, id);

  try {
    await persistCollectionSliceToMysql(collectionName);
  } catch (err) {
    const msg = notifyFirestoreFailure(err, OperationType.DELETE, `${collectionName}/${id}`, `Gagal menghapus data ${collectionName} dari MySQL`);
    throw new Error(msg);
  }
}

export async function replaceAkuntanDocsForPredicate<T extends { id: string }>(
  collectionName: string,
  nextItems: T[],
  existingItemsToPrune: T[] = [],
  options?: { skipSnapshot?: boolean; silent?: boolean }
): Promise<void> {
  const sliceKey = COLLECTION_SLICE_MAP[collectionName];
  const previousSlice = sliceKey && Array.isArray((state as any)[sliceKey]) ? [...((state as any)[sliceKey] as T[])] : null;
  const normalizedNext = nextItems.map((item) => {
    const docId = item.id || generateUniqueDocId(collectionName);
    return sanitizeForFirestore({ ...item, id: docId });
  });

  if (sliceKey) {
    const pruneIds = new Set(existingItemsToPrune.map((x) => x.id));
    const current = Array.isArray((state as any)[sliceKey]) ? ((state as any)[sliceKey] as T[]) : [];
    const kept = current.filter((x) => !pruneIds.has(x.id));
    const nextIdSet = new Set(normalizedNext.map((x) => x.id));
    (state as any)[sliceKey] = [...kept.filter((x) => !nextIdSet.has(x.id)), ...normalizedNext];
    if (!options?.silent) {
      notifySlice(sliceKey);
    }
  }

  try {
    await persistCollectionSliceToMysql(collectionName, { skipSnapshot: options?.skipSnapshot });
  } catch (err) {
    if (sliceKey && previousSlice !== null) {
      (state as any)[sliceKey] = previousSlice;
      notifySlice(sliceKey);
    }
    const msg = notifyFirestoreFailure(err, OperationType.WRITE, collectionName, `Gagal menyinkronkan data ${collectionName} ke MySQL`);
    throw new Error(msg);
  }
}

export async function updateNutritionPlanPriceInFirestore(
  targetDate: string,
  cleanIngredientKey: string,
  harga: number
): Promise<void> {
  try {
    const normTarget = cleanIngredientKey.toLowerCase().replace(/\s+/g, ' ').trim();
    const matchedPlans = state.nutritionPlans.filter(
      (p) => (p.tanggalPelaksanaan || '').slice(0, 10) === targetDate.slice(0, 10)
    );
    for (const plan of matchedPlans) {
      if (Array.isArray(plan.ingredientsData) && plan.id) {
        let changed = false;
        const updatedIngs = plan.ingredientsData.map((ing: any) => {
          const ingKey = (ing.bahanPangan || '').toLowerCase().replace(/\s+/g, ' ').trim();
          if (ingKey === normTarget || (ingKey && normTarget && (ingKey.includes(normTarget) || normTarget.includes(ingKey)))) {
            changed = true;
            return { ...ing, hargaPerKg: harga };
          }
          return ing;
        });
        if (changed) {
          const updatedPlan = { ...plan, ingredientsData: updatedIngs };
          upsertLocalSliceItem('nutritionPlans', updatedPlan);
          await fetch(`/api/v1/nutrition-plans/${encodeURIComponent(plan.id)}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(sanitizeForFirestore({ ...updatedPlan, allowPriceSyncOnly: true }))
          });
        }
      }
    }
    await persistOperationalSnapshotNow();
  } catch (err) {
    notifyFirestoreFailure(err, OperationType.UPDATE, 'nutritionPlans', 'Gagal menyinkronkan harga ke Nutrition Plan');
  }
}
