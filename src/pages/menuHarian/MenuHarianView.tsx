import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Utensils,
  ClipboardEdit,
  Calendar,
  Flame,
  Camera,
  Upload,
  Image as ImageIcon,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Search,
  Trash2,
  Pencil,
  Eye,
  Sparkles,
  RefreshCw,
  Check,
  Users,
  Calculator,
  Info,
  Layers,
  Plus,
  Copy,
  CheckCheck,
  Building2,
  Coins,
  LayoutGrid,
  Table as TableIcon
} from 'lucide-react';
import {
  DailyBeneficiaryRecord,
  MenuHarianHargaItem,
  MenuHarianRecord,
  MenuHarianSasaran,
  NilaiGiziPorsi
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import {
  subscribeOperationalSlice,
  waitForOperationalHydration
} from '../../lib/firestoreOperationalStore';
import { getAuthHeaders } from '../../lib/authHeaders';
import {
  compressImageToJpeg,
  isSafeImageSrc,
} from '../../utils/imageCompression';
import {
  getSiklusMenuForDate,
  getMasterMenuDishesForDate,
  getAllAvailableSiklusDates,
  SyncedSiklusData,
  AvailableSiklusDate
} from '../../utils/siklusMenuSyncHelper';
import {
  DEFAULT_MENU_HARIAN_IDENTITY,
  EMPTY_MENU_HARIAN_SASARAN,
  aggregateBeneficiaryRecordsToSasaran,
  buildMenuHarianReportText,
  copyTextToClipboard,
  extractGiziNumbers,
  formatAngkaGiziId,
  formatRibuanId,
  formatTanggalMenuHarianLengkap,
  mergeMasterDishesIntoPriceRows,
  normalizeHargaItems,
  normalizeSasaran,
  sumHargaItems,
  sumSasaranDistribusi
} from '../../utils/menuHarianReportHelper';
import { PamfletGenerator } from '../../components/PamfletGenerator';
import { getLocalDateInputValue, useRealtimeClock } from '../../utils/realtimeDate';

const LAST_IDENTITY_STORAGE_KEY = 'sppg_menu_harian_last_identity';

interface HargaItemRow {
  rowId: string;
  nama: string;
  harga: string;
}

function createEmptyHargaRow(nama = '', harga = ''): HargaItemRow {
  return {
    rowId: `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    nama,
    harga,
  };
}

function loadLastIdentity() {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(LAST_IDENTITY_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        namaSppg: String(parsed?.namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg),
        yayasan: String(parsed?.yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan),
        kaSppg: String(parsed?.kaSppg || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg),
        plog: String(parsed?.plog || DEFAULT_MENU_HARIAN_IDENTITY.plog),
        plok: String(parsed?.plok || DEFAULT_MENU_HARIAN_IDENTITY.plok),
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_MENU_HARIAN_IDENTITY };
}

function saveLastIdentity(identity: {
  namaSppg: string;
  yayasan: string;
  kaSppg: string;
  plog: string;
  plok: string;
}) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LAST_IDENTITY_STORAGE_KEY, JSON.stringify(identity));
    }
  } catch {
    // ignore storage errors
  }
}

interface MenuHarianViewProps {
  currentPath?: string;
  onNavigate?: (path: string) => void;
}

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatTanggalIndo(dateStr: string): { hari: string; formatted: string } {
  try {
    if (!dateStr) return { hari: '-', formatted: '-' };
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      const hari = NAMA_HARI[d.getDay()] || 'Senin';
      const formatted = `${hari}, ${String(d.getDate()).padStart(2, '0')} ${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}`;
      return { hari, formatted };
    }
    const d = new Date(dateStr);
    const hari = NAMA_HARI[d.getDay()] || 'Senin';
    const formatted = `${hari}, ${String(d.getDate()).padStart(2, '0')} ${NAMA_BULAN[d.getMonth()]} ${d.getFullYear()}`;
    return { hari, formatted };
  } catch {
    return { hari: 'Senin', formatted: dateStr };
  }
}

function getGiziBesar(rec: MenuHarianRecord): NilaiGiziPorsi {
  if (rec.giziPorsiBesar) {
    return {
      energiKkal: Number(rec.giziPorsiBesar.energiKkal) || 0,
      proteinGram: Number(rec.giziPorsiBesar.proteinGram) || 0,
      lemakGram: Number(rec.giziPorsiBesar.lemakGram) || 0,
      karbohidratGram: Number(rec.giziPorsiBesar.karbohidratGram) || 0,
      seratGram: Number(rec.giziPorsiBesar.seratGram) || 0,
      keterangan: rec.giziPorsiBesar.keterangan || ''
    };
  }
  return {
    energiKkal: Number(rec.energiKkal) || 0,
    proteinGram: Number(rec.proteinGram) || 0,
    lemakGram: Number(rec.lemakGram) || 0,
    karbohidratGram: Number(rec.karbohidratGram) || 0,
    seratGram: Number(rec.seratGram) || 0,
    keterangan: ''
  };
}

function getGiziKecil(rec: MenuHarianRecord): NilaiGiziPorsi {
  if (rec.giziPorsiKecil) {
    return {
      energiKkal: Number(rec.giziPorsiKecil.energiKkal) || 0,
      proteinGram: Number(rec.giziPorsiKecil.proteinGram) || 0,
      lemakGram: Number(rec.giziPorsiKecil.lemakGram) || 0,
      karbohidratGram: Number(rec.giziPorsiKecil.karbohidratGram) || 0,
      seratGram: Number(rec.giziPorsiKecil.seratGram) || 0,
      keterangan: rec.giziPorsiKecil.keterangan || ''
    };
  }
  return {
    energiKkal: 0,
    proteinGram: 0,
    lemakGram: 0,
    karbohidratGram: 0,
    seratGram: 0,
    keterangan: ''
  };
}

export const MenuHarianView: React.FC<MenuHarianViewProps> = ({
  currentPath = '/menu-harian/form',
  onNavigate
}) => {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { todayInput: todayStr } = useRealtimeClock(currentPath, 30000);
  const prevTodayRef = useRef<string>(todayStr);

  // Realtime sync from Firestore
  const { data: realtimeMenus } = useFirestoreRealtime<MenuHarianRecord>('menuHarian');
  const { data: realtimeBeneficiaries } = useFirestoreRealtime<DailyBeneficiaryRecord>('dailyBeneficiaryRecords');

  // Form State — Top: Tanggal Operasional -> Nama Menu & Kandungan Gizi (Porsi Besar & Porsi Kecil) -> Bottom: Upload Foto Menu
  const [editingId, setEditingId] = useState<string | null>(null);
  const [availableSiklusDates, setAvailableSiklusDates] = useState<AvailableSiklusDate[]>(() => getAllAvailableSiklusDates());
  const [tanggalOperasional, setTanggalOperasional] = useState<string>(() => getLocalDateInputValue());

  useEffect(() => {
    const prevToday = prevTodayRef.current;
    if (todayStr !== prevToday) {
      prevTodayRef.current = todayStr;
      if (!editingId) {
        setTanggalOperasional((prev) => (prev === prevToday ? todayStr : prev));
      }
    }
  }, [todayStr, editingId]);
  const [syncInfo, setSyncInfo] = useState<SyncedSiklusData | null>(null);
  const [masterDishSync, setMasterDishSync] = useState<{
    found: boolean;
    dishes: string[];
    source: 'master_menu' | 'siklus_menu' | 'none';
  }>({ found: false, dishes: [], source: 'none' });
  const [beneficiarySyncInfo, setBeneficiarySyncInfo] = useState<{
    loaded: boolean;
    found: boolean;
    statusLock: 'DRAFT' | 'FINAL' | 'NONE';
    activeInstitutionCount: number;
    liburFullCount: number;
    totalDistribusi: number;
    sasaran: MenuHarianSasaran;
    institutionsByBucket: Record<keyof MenuHarianSasaran, string[]>;
  }>({
    loaded: false,
    found: false,
    statusLock: 'NONE',
    activeInstitutionCount: 0,
    liburFullCount: 0,
    totalDistribusi: 0,
    sasaran: { ...EMPTY_MENU_HARIAN_SASARAN },
    institutionsByBucket: { tk: [], sd: [], smp: [], sma: [], balita: [], bumil_busui: [] },
  });
  const [isSyncingMasterMenu, setIsSyncingMasterMenu] = useState<boolean>(false);
  const [isSyncingBeneficiaries, setIsSyncingBeneficiaries] = useState<boolean>(false);
  const beneficiaryFetchSeqRef = useRef<number>(0);
  const prevSyncDateRef = useRef<string>(todayStr);
  const [namaMenu, setNamaMenu] = useState<string>('');
  const [kategoriPorsi, setKategoriPorsi] = useState<string>('Porsi Besar & Porsi Kecil');

  // Kandungan Gizi - Porsi Besar
  const [besarEnergi, setBesarEnergi] = useState<string>('');
  const [besarProtein, setBesarProtein] = useState<string>('');
  const [besarLemak, setBesarLemak] = useState<string>('');
  const [besarKarbo, setBesarKarbo] = useState<string>('');
  const [besarSerat, setBesarSerat] = useState<string>('');
  const [besarKeterangan, setBesarKeterangan] = useState<string>('');

  // Kandungan Gizi - Porsi Kecil
  const [kecilEnergi, setKecilEnergi] = useState<string>('');
  const [kecilProtein, setKecilProtein] = useState<string>('');
  const [kecilLemak, setKecilLemak] = useState<string>('');
  const [kecilKarbo, setKecilKarbo] = useState<string>('');
  const [kecilSerat, setKecilSerat] = useState<string>('');
  const [kecilKeterangan, setKecilKeterangan] = useState<string>('');

  const [catatanGizi, setCatatanGizi] = useState<string>('');

  // Optional component helper fields
  const [showKomponenHelper, setShowKomponenHelper] = useState<boolean>(false);
  const [karbohidratKomponen, setKarbohidratKomponen] = useState<string>('');
  const [laukHewaniKomponen, setLaukHewaniKomponen] = useState<string>('');
  const [laukNabatiKomponen, setLaukNabatiKomponen] = useState<string>('');
  const [sayurKomponen, setSayurKomponen] = useState<string>('');
  const [buahSusuKomponen, setBuahSusuKomponen] = useState<string>('');

  // Identitas & Pejabat SPPG (otomatis mengingat nilai terakhir yang disimpan)
  const [namaSppg, setNamaSppg] = useState<string>(() => loadLastIdentity().namaSppg);
  const [yayasan, setYayasan] = useState<string>(() => loadLastIdentity().yayasan);
  const [kaSppg, setKaSppg] = useState<string>(() => loadLastIdentity().kaSppg);
  const [plog, setPlog] = useState<string>(() => loadLastIdentity().plog);
  const [plok, setPlok] = useState<string>(() => loadLastIdentity().plok);

  // Rincian Harga per Item (Porsi Kecil & Porsi Besar)
  const [itemsPorsiKecilRows, setItemsPorsiKecilRows] = useState<HargaItemRow[]>([
    createEmptyHargaRow()
  ]);
  const [itemsPorsiBesarRows, setItemsPorsiBesarRows] = useState<HargaItemRow[]>([
    createEmptyHargaRow()
  ]);

  // Sasaran Penerima
  const [sasaranForm, setSasaranForm] = useState<MenuHarianSasaran>({
    ...EMPTY_MENU_HARIAN_SASARAN
  });

  // Upload Foto Menu State (Bottom section)
  const [fotoMenuUrl, setFotoMenuUrl] = useState<string>('');
  const [fotoFileName, setFotoFileName] = useState<string>('');
  const [fotoFileSizeKb, setFotoFileSizeKb] = useState<number>(0);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState<boolean>(false);

  // Records & UI State
  const [records, setRecords] = useState<MenuHarianRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [activeSubMenu, setActiveSubMenu] = useState<'menu' | 'pamflet'>(() =>
    currentPath?.includes('/menu-harian/pamflet') ? 'pamflet' : 'menu'
  );
  const [pamfletInitialDate, setPamfletInitialDate] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (currentPath?.includes('/menu-harian/pamflet')) {
      setActiveSubMenu('pamflet');
    } else if (currentPath?.startsWith('/menu-harian')) {
      setActiveSubMenu('menu');
    }
  }, [currentPath]);

  // Filter & Preview Modal State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterTanggal, setFilterTanggal] = useState<string>('');
  const [previewRecord, setPreviewRecord] = useState<MenuHarianRecord | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  const handleCopyLaporan = async (rec: MenuHarianRecord) => {
    const text = buildMenuHarianReportText(rec);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(rec.id);
      showToast('Teks laporan Menu Harian berhasil disalin ke clipboard!', 'success');
      setTimeout(() => {
        setCopiedId((prev) => (prev === rec.id ? null : prev));
      }, 2500);
    } else {
      showToast('Gagal menyalin teks laporan. Coba izinkan akses clipboard browser.', 'error');
    }
  };

  const fetchRecords = async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/menu-harian');
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) {
          setRecords(json.data);
        }
      }
    } catch (err) {
      console.error('Failed to fetch menu harian:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  useEffect(() => {
    if (realtimeMenus && realtimeMenus.length > 0) {
      const sorted = [...realtimeMenus].sort((a, b) =>
        (b.tanggalOperasional || '').localeCompare(a.tanggalOperasional || '')
      );
      setRecords(sorted);
    }
  }, [realtimeMenus]);

  // If no saved localStorage identity yet, remember the latest saved record's SPPG identity
  useEffect(() => {
    if (editingId || records.length === 0) return;
    try {
      const hasLocal = typeof window !== 'undefined' && Boolean(window.localStorage.getItem(LAST_IDENTITY_STORAGE_KEY));
      if (!hasLocal && records[0]?.namaSppg) {
        setNamaSppg(records[0].namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg);
        setYayasan(records[0].yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan);
        setKaSppg(records[0].kaSppg || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg);
        setPlog(records[0].plog || DEFAULT_MENU_HARIAN_IDENTITY.plog);
        setPlok(records[0].plok || DEFAULT_MENU_HARIAN_IDENTITY.plok);
      }
    } catch {
      // ignore
    }
  }, [records, editingId]);

  const parsedItemsKecil = useMemo<MenuHarianHargaItem[]>(
    () =>
      itemsPorsiKecilRows
        .map((r) => ({
          nama: r.nama.trim(),
          harga: Math.max(0, Math.round(Number(String(r.harga).replace(/[^\d]/g, '')) || 0)),
        }))
        .filter((r) => r.nama.length > 0 || r.harga > 0),
    [itemsPorsiKecilRows]
  );

  const parsedItemsBesar = useMemo<MenuHarianHargaItem[]>(
    () =>
      itemsPorsiBesarRows
        .map((r) => ({
          nama: r.nama.trim(),
          harga: Math.max(0, Math.round(Number(String(r.harga).replace(/[^\d]/g, '')) || 0)),
        }))
        .filter((r) => r.nama.length > 0 || r.harga > 0),
    [itemsPorsiBesarRows]
  );

  const totalHargaKecilLive = useMemo(() => sumHargaItems(parsedItemsKecil), [parsedItemsKecil]);
  const totalHargaBesarLive = useMemo(() => sumHargaItems(parsedItemsBesar), [parsedItemsBesar]);
  const totalDistribusiLive = useMemo(() => sumSasaranDistribusi(sasaranForm), [sasaranForm]);

  const infoTanggalOperasional = useMemo(
    () => formatTanggalIndo(tanggalOperasional),
    [tanggalOperasional]
  );

  // Synchronize Nama Menu, Kandungan Gizi & Rincian Harga Item Menu (Porsi Kecil & Porsi Besar) from Master Menu & Siklus Menu
  const applySiklusDataForDate = (date: string, force = false, isSameDateUpdate = false) => {
    const masterDishes = getMasterMenuDishesForDate(date);
    setMasterDishSync(masterDishes);

    const synced = getSiklusMenuForDate(date);
    setSyncInfo(synced);

    if (editingId && !force) {
      return;
    }

    const existingRecord = !editingId ? records.find((r) => r.tanggalOperasional === date) : undefined;

    if (force) {
      if (masterDishes.found && masterDishes.dishes.length > 0) {
        setNamaMenu(masterDishes.dishes.join(', '));
        setItemsPorsiKecilRows((prev) =>
          mergeMasterDishesIntoPriceRows(masterDishes.dishes, prev, createEmptyHargaRow, true)
        );
        setItemsPorsiBesarRows((prev) =>
          mergeMasterDishesIntoPriceRows(masterDishes.dishes, prev, createEmptyHargaRow, true)
        );
      } else {
        setItemsPorsiKecilRows([createEmptyHargaRow()]);
        setItemsPorsiBesarRows([createEmptyHargaRow()]);
      }
    }

    if (synced && synced.found) {
      if (!force) {
        setNamaMenu(synced.namaMenu || '');
      }
      setKategoriPorsi(synced.kategoriPorsi || 'Porsi Besar & Porsi Kecil');

      setBesarEnergi(synced.giziPorsiBesar?.energiKkal ? String(synced.giziPorsiBesar.energiKkal) : '');
      setBesarProtein(synced.giziPorsiBesar?.proteinGram ? String(synced.giziPorsiBesar.proteinGram) : '');
      setBesarLemak(synced.giziPorsiBesar?.lemakGram ? String(synced.giziPorsiBesar.lemakGram) : '');
      setBesarKarbo(synced.giziPorsiBesar?.karbohidratGram ? String(synced.giziPorsiBesar.karbohidratGram) : '');
      setBesarSerat(synced.giziPorsiBesar?.seratGram ? String(synced.giziPorsiBesar.seratGram) : '');
      setBesarKeterangan(synced.giziPorsiBesar?.keterangan || 'Sasaran SD Kelas 4-6, SMP, SMA / Bumil & Busui');

      setKecilEnergi(synced.giziPorsiKecil?.energiKkal ? String(synced.giziPorsiKecil.energiKkal) : '');
      setKecilProtein(synced.giziPorsiKecil?.proteinGram ? String(synced.giziPorsiKecil.proteinGram) : '');
      setKecilLemak(synced.giziPorsiKecil?.lemakGram ? String(synced.giziPorsiKecil.lemakGram) : '');
      setKecilKarbo(synced.giziPorsiKecil?.karbohidratGram ? String(synced.giziPorsiKecil.karbohidratGram) : '');
      setKecilSerat(synced.giziPorsiKecil?.seratGram ? String(synced.giziPorsiKecil.seratGram) : '');
      setKecilKeterangan(synced.giziPorsiKecil?.keterangan || 'Sasaran PAUD, TK, SD Kelas 1-3 / Balita');

      setKarbohidratKomponen(synced.rincianKomponen?.karbohidrat || '');
      setLaukHewaniKomponen(synced.rincianKomponen?.laukHewani || '');
      setLaukNabatiKomponen(synced.rincianKomponen?.laukNabati || '');
      setSayurKomponen(synced.rincianKomponen?.sayur || '');
      setBuahSusuKomponen(synced.rincianKomponen?.buahSusu || '');

      setCatatanGizi(synced.catatanGizi || '');

      if (!force) {
        if (existingRecord && !isSameDateUpdate) {
          if (existingRecord.fotoMenuUrl) {
            setFotoMenuUrl(existingRecord.fotoMenuUrl || '');
            setFotoFileName(existingRecord.fotoFileName || '');
            setFotoFileSizeKb(existingRecord.fotoFileSizeKb || 0);
          }
          const exKecil = normalizeHargaItems(existingRecord.itemsPorsiKecil);
          const exBesar = normalizeHargaItems(existingRecord.itemsPorsiBesar);
          if (exKecil.length > 0) {
            setItemsPorsiKecilRows(exKecil.map((it) => createEmptyHargaRow(it.nama, String(it.harga))));
          } else if (masterDishes.dishes.length > 0) {
            setItemsPorsiKecilRows(masterDishes.dishes.map((d) => createEmptyHargaRow(d, '')));
          } else {
            setItemsPorsiKecilRows([createEmptyHargaRow()]);
          }

          if (exBesar.length > 0) {
            setItemsPorsiBesarRows(exBesar.map((it) => createEmptyHargaRow(it.nama, String(it.harga))));
          } else if (masterDishes.dishes.length > 0) {
            setItemsPorsiBesarRows(masterDishes.dishes.map((d) => createEmptyHargaRow(d, '')));
          } else {
            setItemsPorsiBesarRows([createEmptyHargaRow()]);
          }

          if (existingRecord.sasaran && sumSasaranDistribusi(normalizeSasaran(existingRecord.sasaran)) > 0) {
            setSasaranForm(normalizeSasaran(existingRecord.sasaran));
          }
        } else if (masterDishes.found && masterDishes.dishes.length > 0) {
          setItemsPorsiKecilRows((prev) =>
            isSameDateUpdate
              ? mergeMasterDishesIntoPriceRows(masterDishes.dishes, prev, createEmptyHargaRow, true)
              : masterDishes.dishes.map((d) => createEmptyHargaRow(d, ''))
          );
          setItemsPorsiBesarRows((prev) =>
            isSameDateUpdate
              ? mergeMasterDishesIntoPriceRows(masterDishes.dishes, prev, createEmptyHargaRow, true)
              : masterDishes.dishes.map((d) => createEmptyHargaRow(d, ''))
          );
        } else if (!isSameDateUpdate) {
          setItemsPorsiKecilRows([createEmptyHargaRow()]);
          setItemsPorsiBesarRows([createEmptyHargaRow()]);
        }
      }

      if (force) {
        showToast(
          `Nama Menu, Rincian Item (Porsi Kecil & Besar) & Kandungan Gizi berhasil disinkronkan dari Master/Siklus Menu (${masterDishes.dishes.length || 0} item)`,
          'success'
        );
      }
    } else {
      // JIKA DATA DI MASTER MENU / SIKLUS MENU MASIH KOSONG MAKA DATA DI FORM MENU HARIAN DIKOSONGKAN
      if (!force) {
        setNamaMenu('');
      }
      setKategoriPorsi('Porsi Besar & Porsi Kecil');

      setBesarEnergi('');
      setBesarProtein('');
      setBesarLemak('');
      setBesarKarbo('');
      setBesarSerat('');
      setBesarKeterangan('');

      setKecilEnergi('');
      setKecilProtein('');
      setKecilLemak('');
      setKecilKarbo('');
      setKecilSerat('');
      setKecilKeterangan('');

      setKarbohidratKomponen('');
      setLaukHewaniKomponen('');
      setLaukNabatiKomponen('');
      setSayurKomponen('');
      setBuahSusuKomponen('');

      setCatatanGizi('');

      if (!force && existingRecord && !isSameDateUpdate) {
        const exKecil = normalizeHargaItems(existingRecord.itemsPorsiKecil);
        const exBesar = normalizeHargaItems(existingRecord.itemsPorsiBesar);
        setItemsPorsiKecilRows(
          exKecil.length > 0
            ? exKecil.map((it) => createEmptyHargaRow(it.nama, String(it.harga)))
            : [createEmptyHargaRow()]
        );
        setItemsPorsiBesarRows(
          exBesar.length > 0
            ? exBesar.map((it) => createEmptyHargaRow(it.nama, String(it.harga)))
            : [createEmptyHargaRow()]
        );
        if (existingRecord.sasaran && sumSasaranDistribusi(normalizeSasaran(existingRecord.sasaran)) > 0) {
          setSasaranForm(normalizeSasaran(existingRecord.sasaran));
        }
        if (existingRecord.fotoMenuUrl) {
          setFotoMenuUrl(existingRecord.fotoMenuUrl || '');
          setFotoFileName(existingRecord.fotoFileName || '');
          setFotoFileSizeKb(existingRecord.fotoFileSizeKb || 0);
        }
      } else if (!editingId) {
        if (!isSameDateUpdate) {
          setItemsPorsiKecilRows([createEmptyHargaRow()]);
          setItemsPorsiBesarRows([createEmptyHargaRow()]);
          setFotoMenuUrl('');
          setFotoFileName('');
          setFotoFileSizeKb(0);
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
        }
      }

      if (force) {
        showToast(`Data di Master/Siklus Menu untuk tanggal ${formatTanggalIndo(date).formatted} masih kosong.`, 'info');
      }
    }
  };

  // Synchronize Sasaran Penerima Manfaat with Penerima Manfaat Harian by institution category
  const syncBeneficiariesForDate = async (
    date: string,
    forceApply = false,
    withToast = false
  ) => {
    if (!date) return;
    const seq = ++beneficiaryFetchSeqRef.current;
    if (forceApply) setIsSyncingBeneficiaries(true);

    let effectiveRecords: DailyBeneficiaryRecord[] = [];
    let statusLock: 'DRAFT' | 'FINAL' | 'NONE' = 'NONE';

    try {
      const res = await fetch(`/api/v1/penerima-manfaat/by-date?tanggal=${encodeURIComponent(date)}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.success && Array.isArray(json.records)) {
          effectiveRecords = json.records;
          statusLock =
            effectiveRecords.length > 0
              ? (json.summary?.statusLock === 'FINAL' || (!json.isDraft && json.hasPlanning) ? 'FINAL' : 'DRAFT')
              : 'NONE';
        }
      }
    } catch {
      // Fallback to realtimeBeneficiaries below
    }

    if (effectiveRecords.length === 0 && Array.isArray(realtimeBeneficiaries)) {
      const rtFiltered = realtimeBeneficiaries.filter((r) => r.tanggal === date);
      if (rtFiltered.length > 0) {
        effectiveRecords = rtFiltered;
        const allFinal = rtFiltered.every((r) => r.status === 'FINAL');
        statusLock = allFinal ? 'FINAL' : 'DRAFT';
      }
    }

    if (seq !== beneficiaryFetchSeqRef.current) return;

    const agg = aggregateBeneficiaryRecordsToSasaran(effectiveRecords);
    const found = effectiveRecords.length > 0;
    setBeneficiarySyncInfo({
      loaded: true,
      found,
      statusLock,
      activeInstitutionCount: agg.activeInstitutionCount,
      liburFullCount: agg.liburFullCount,
      totalDistribusi: agg.totalDistribusi,
      sasaran: agg.sasaran,
      institutionsByBucket: agg.institutionsByBucket,
    });

    const existingRecord = !editingId ? records.find((r) => r.tanggalOperasional === date) : undefined;
    const existingHasSasaran =
      Boolean(existingRecord?.sasaran && sumSasaranDistribusi(normalizeSasaran(existingRecord.sasaran)) > 0);

    if (forceApply) {
      setSasaranForm(agg.sasaran);
      if (withToast) {
        if (found) {
          showToast(
            `Data Sasaran berhasil disinkronkan dari Penerima Manfaat Harian (${agg.activeInstitutionCount} lembaga aktif, total ${formatRibuanId(agg.totalDistribusi)} porsi).`,
            'success'
          );
        } else {
          showToast(
            `Belum ada data Penerima Manfaat Harian untuk tanggal ${formatTanggalIndo(date).formatted}.`,
            'info'
          );
        }
      }
    } else if (!editingId && !existingHasSasaran) {
      setSasaranForm(found ? agg.sasaran : { ...EMPTY_MENU_HARIAN_SASARAN });
    }

    if (forceApply) setIsSyncingBeneficiaries(false);
  };

  const handleManualSyncMasterMenu = async () => {
    setIsSyncingMasterMenu(true);
    try {
      await waitForOperationalHydration();
      setAvailableSiklusDates(getAllAvailableSiklusDates());
      applySiklusDataForDate(tanggalOperasional, true, true);
    } finally {
      setIsSyncingMasterMenu(false);
    }
  };

  // Sync automatically on date change
  useEffect(() => {
    const isSameDate = prevSyncDateRef.current === tanggalOperasional;
    prevSyncDateRef.current = tanggalOperasional;
    applySiklusDataForDate(tanggalOperasional, false, isSameDate);
    void syncBeneficiariesForDate(tanggalOperasional, false, false);
  }, [tanggalOperasional]);

  // Ensure initial hydration of Master Menu & Siklus Menu reflects immediately
  useEffect(() => {
    let active = true;
    void waitForOperationalHydration().then(() => {
      if (!active) return;
      setAvailableSiklusDates(getAllAvailableSiklusDates());
      applySiklusDataForDate(tanggalOperasional, false, true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Re-sync beneficiaries when realtime Firestore dailyBeneficiaryRecords updates
  useEffect(() => {
    if (!realtimeBeneficiaries) return;
    void syncBeneficiariesForDate(tanggalOperasional, false, false);
  }, [realtimeBeneficiaries]);

  // Sync in real time when Master Menu or Siklus Menu is updated in another module/tab
  useEffect(() => {
    const handleMenuSourcesUpdated = () => {
      setAvailableSiklusDates(getAllAvailableSiklusDates());
      applySiklusDataForDate(tanggalOperasional, false, true);
    };

    const unsubMaster = subscribeOperationalSlice('masterMenus', handleMenuSourcesUpdated);
    const unsubSiklus = subscribeOperationalSlice('siklusCycles', handleMenuSourcesUpdated);
    window.addEventListener('sppg-master-menu-updated', handleMenuSourcesUpdated);
    window.addEventListener('sppg_siklus_menu_changed', handleMenuSourcesUpdated);
    window.addEventListener('storage', handleMenuSourcesUpdated);
    return () => {
      unsubMaster();
      unsubSiklus();
      window.removeEventListener('sppg-master-menu-updated', handleMenuSourcesUpdated);
      window.removeEventListener('sppg_siklus_menu_changed', handleMenuSourcesUpdated);
      window.removeEventListener('storage', handleMenuSourcesUpdated);
    };
  }, [tanggalOperasional, editingId, records]);

  // Combine component helper into namaMenu when user fills helper inputs
  const applyKomponenToNamaMenu = () => {
    const parts = [
      karbohidratKomponen.trim(),
      laukHewaniKomponen.trim(),
      laukNabatiKomponen.trim(),
      sayurKomponen.trim(),
      buahSusuKomponen.trim()
    ].filter(Boolean);
    if (parts.length > 0) {
      setNamaMenu(parts.join(', '));
      showToast('Rincian komponen berhasil digabungkan ke Nama Menu.', 'info');
    }
  };

  // Helper to estimate Porsi Kecil (~70% from Porsi Besar) with 1 click
  const handleAutoEstimatePorsiKecil = () => {
    const eB = parseFloat(String(besarEnergi).replace(',', '.')) || 0;
    const pB = parseFloat(String(besarProtein).replace(',', '.')) || 0;
    const lB = parseFloat(String(besarLemak).replace(',', '.')) || 0;
    const kB = parseFloat(String(besarKarbo).replace(',', '.')) || 0;
    const sB = parseFloat(String(besarSerat).replace(',', '.')) || 0;

    if (eB === 0 && pB === 0 && lB === 0 && kB === 0) {
      showToast('Isikan nilai Kandungan Gizi Porsi Besar terlebih dahulu.', 'info');
      return;
    }

    const ratio = 0.7;
    setKecilEnergi(eB > 0 ? String(Math.round(eB * ratio)) : '');
    setKecilProtein(pB > 0 ? String(Number((pB * ratio).toFixed(1))) : '');
    setKecilLemak(lB > 0 ? String(Number((lB * ratio).toFixed(1))) : '');
    setKecilKarbo(kB > 0 ? String(Number((kB * ratio).toFixed(1))) : '');
    setKecilSerat(sB > 0 ? String(Number((sB * ratio).toFixed(1))) : '');
    showToast('Nilai gizi Porsi Kecil otomatis diestimasi (70% dari Porsi Besar). Silakan sesuaikan bila perlu.', 'info');
  };

  // Compress image client-side (max 800px, JPEG 0.7 -> <100KB)
  const processAndCompressImage = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Format file harus berupa gambar (JPG, JPEG, PNG, WEBP).', 'error');
      return;
    }

    setIsCompressingPhoto(true);
    try {
      const compressed = await compressImageToJpeg(file, 800, 0.7);
      setFotoMenuUrl(compressed.dataUrl);
      setFotoFileName(file.name);
      setFotoFileSizeKb(compressed.sizeKb);
      showToast(`Foto menu "${file.name}" (${compressed.sizeKb} KB) siap disimpan.`, 'info');
    } catch {
      showToast('Gagal memuat atau mengompresi file gambar.', 'error');
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processAndCompressImage(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processAndCompressImage(file);
    }
  };

  const handleCopyKecilToBesar = () => {
    const validKecil = itemsPorsiKecilRows.filter((r) => r.nama.trim() || r.harga.trim());
    if (validKecil.length === 0) {
      showToast('Isikan daftar item Porsi Kecil terlebih dahulu.', 'info');
      return;
    }
    setItemsPorsiBesarRows(validKecil.map((r) => createEmptyHargaRow(r.nama, r.harga)));
    showToast('Daftar item & harga Porsi Kecil berhasil disalin ke Porsi Besar. Silakan sesuaikan harga yang berbeda.', 'success');
  };

  const handleResetForm = () => {
    setEditingId(null);
    setTanggalOperasional(todayStr);
    const lastId = loadLastIdentity();
    setNamaSppg(lastId.namaSppg);
    setYayasan(lastId.yayasan);
    setKaSppg(lastId.kaSppg);
    setPlog(lastId.plog);
    setPlok(lastId.plok);
    setItemsPorsiKecilRows([createEmptyHargaRow()]);
    setItemsPorsiBesarRows([createEmptyHargaRow()]);
    setSasaranForm({ ...EMPTY_MENU_HARIAN_SASARAN });
    setFotoMenuUrl('');
    setFotoFileName('');
    setFotoFileSizeKb(0);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    applySiklusDataForDate(todayStr, true, false);
    void syncBeneficiariesForDate(todayStr, true, false);
  };

  const handleEditRecord = (rec: MenuHarianRecord) => {
    const gb = getGiziBesar(rec);
    const gk = getGiziKecil(rec);

    setEditingId(rec.id);
    setTanggalOperasional(rec.tanggalOperasional || todayStr);
    setNamaSppg(rec.namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg);
    setYayasan(rec.yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan);
    setKaSppg(rec.kaSppg || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg);
    setPlog(rec.plog || DEFAULT_MENU_HARIAN_IDENTITY.plog);
    setPlok(rec.plok || DEFAULT_MENU_HARIAN_IDENTITY.plok);

    const kecilItems = normalizeHargaItems(rec.itemsPorsiKecil);
    const besarItems = normalizeHargaItems(rec.itemsPorsiBesar);
    setItemsPorsiKecilRows(
      kecilItems.length > 0
        ? kecilItems.map((it) => createEmptyHargaRow(it.nama, String(it.harga)))
        : [createEmptyHargaRow()]
    );
    setItemsPorsiBesarRows(
      besarItems.length > 0
        ? besarItems.map((it) => createEmptyHargaRow(it.nama, String(it.harga)))
        : [createEmptyHargaRow()]
    );
    setSasaranForm(normalizeSasaran(rec.sasaran));

    setNamaMenu(rec.namaMenu || '');
    setKategoriPorsi(rec.kategoriPorsi || 'Porsi Besar & Porsi Kecil');

    setBesarEnergi(gb.energiKkal ? String(gb.energiKkal) : '');
    setBesarProtein(gb.proteinGram ? String(gb.proteinGram) : '');
    setBesarLemak(gb.lemakGram ? String(gb.lemakGram) : '');
    setBesarKarbo(gb.karbohidratGram ? String(gb.karbohidratGram) : '');
    setBesarSerat(gb.seratGram ? String(gb.seratGram) : '');
    setBesarKeterangan(gb.keterangan || '');

    setKecilEnergi(gk.energiKkal ? String(gk.energiKkal) : '');
    setKecilProtein(gk.proteinGram ? String(gk.proteinGram) : '');
    setKecilLemak(gk.lemakGram ? String(gk.lemakGram) : '');
    setKecilKarbo(gk.karbohidratGram ? String(gk.karbohidratGram) : '');
    setKecilSerat(gk.seratGram ? String(gk.seratGram) : '');
    setKecilKeterangan(gk.keterangan || '');

    setCatatanGizi(rec.catatanGizi || '');
    setKarbohidratKomponen(rec.rincianKomponen?.karbohidrat || '');
    setLaukHewaniKomponen(rec.rincianKomponen?.laukHewani || '');
    setLaukNabatiKomponen(rec.rincianKomponen?.laukNabati || '');
    setSayurKomponen(rec.rincianKomponen?.sayur || '');
    setBuahSusuKomponen(rec.rincianKomponen?.buahSusu || '');
    setFotoMenuUrl(rec.fotoMenuUrl || '');
    setFotoFileName(rec.fotoFileName || '');
    setFotoFileSizeKb(rec.fotoFileSizeKb || 0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!tanggalOperasional) {
      showToast('Tanggal Operasional wajib diisi.', 'error');
      return;
    }

    const derivedNamaMenu =
      namaMenu.trim() ||
      parsedItemsKecil.map((i) => i.nama).filter(Boolean).join(', ') ||
      parsedItemsBesar.map((i) => i.nama).filter(Boolean).join(', ');

    if (!derivedNamaMenu) {
      showToast('Nama Menu atau daftar item menu wajib diisi.', 'error');
      return;
    }

    const giziPorsiBesar: NilaiGiziPorsi = {
      energiKkal: parseFloat(String(besarEnergi).replace(',', '.')) || 0,
      proteinGram: parseFloat(String(besarProtein).replace(',', '.')) || 0,
      lemakGram: parseFloat(String(besarLemak).replace(',', '.')) || 0,
      karbohidratGram: parseFloat(String(besarKarbo).replace(',', '.')) || 0,
      seratGram: parseFloat(String(besarSerat).replace(',', '.')) || 0,
      keterangan: besarKeterangan.trim()
    };

    const giziPorsiKecil: NilaiGiziPorsi = {
      energiKkal: parseFloat(String(kecilEnergi).replace(',', '.')) || 0,
      proteinGram: parseFloat(String(kecilProtein).replace(',', '.')) || 0,
      lemakGram: parseFloat(String(kecilLemak).replace(',', '.')) || 0,
      karbohidratGram: parseFloat(String(kecilKarbo).replace(',', '.')) || 0,
      seratGram: parseFloat(String(kecilSerat).replace(',', '.')) || 0,
      keterangan: kecilKeterangan.trim()
    };

    setIsSubmitting(true);
    try {
      const finalFotoMenuUrl = fotoMenuUrl;

      const identityPayload = {
        namaSppg: namaSppg.trim() || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg,
        yayasan: yayasan.trim() || DEFAULT_MENU_HARIAN_IDENTITY.yayasan,
        kaSppg: kaSppg.trim() || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg,
        plog: plog.trim() || DEFAULT_MENU_HARIAN_IDENTITY.plog,
        plok: plok.trim() || DEFAULT_MENU_HARIAN_IDENTITY.plok,
      };

      const payload = {
        tanggalOperasional,
        tanggal: tanggalOperasional,
        namaMenu: derivedNamaMenu,
        kategoriPorsi,
        ...identityPayload,
        itemsPorsiKecil: parsedItemsKecil,
        itemsPorsiBesar: parsedItemsBesar,
        totalHargaKecil: totalHargaKecilLive,
        totalHargaBesar: totalHargaBesarLive,
        sasaran: sasaranForm,
        totalDistribusi: totalDistribusiLive,
        energiKkal: giziPorsiBesar.energiKkal,
        proteinGram: giziPorsiBesar.proteinGram,
        lemakGram: giziPorsiBesar.lemakGram,
        karbohidratGram: giziPorsiBesar.karbohidratGram,
        seratGram: giziPorsiBesar.seratGram,
        giziPorsiBesar,
        giziPorsiKecil,
        rincianKomponen: {
          karbohidrat: karbohidratKomponen.trim(),
          laukHewani: laukHewaniKomponen.trim(),
          laukNabati: laukNabatiKomponen.trim(),
          sayur: sayurKomponen.trim(),
          buahSusu: buahSusuKomponen.trim()
        },
        catatanGizi: catatanGizi.trim(),
        fotoMenuUrl: finalFotoMenuUrl,
        image_url: finalFotoMenuUrl,
        fotoFileName,
        fotoFileSizeKb,
        petugas: user?.nama || 'Ahli Gizi SPPG'
      };

      // Remember SPPG & official names for next input
      saveLastIdentity(identityPayload);

      // Cek apakah tanggal ini sudah ada recordnya untuk mode create (mencegah duplikasi data tanggal yang sama)
      const existingRecordForDate = !editingId ? records.find(r => r.tanggalOperasional === tanggalOperasional) : null;
      const targetId = editingId || existingRecordForDate?.id;

      const url = targetId ? `/api/v1/menu-harian/${targetId}` : '/api/v1/menu-harian';
      const method = targetId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (res.ok && json.success) {
        showToast(
          targetId
            ? 'Data Menu Harian berhasil diperbarui (tersinkronisasi ke MySQL)!'
            : 'Data Menu Harian berhasil disimpan ke MySQL!',
          'success'
        );
        handleResetForm();
        await fetchRecords();
      } else {
        showToast(json.message || 'Gagal menyimpan Menu Harian.', 'error');
      }
    } catch (err: any) {
      console.error('Error saving Menu Harian:', err);
      showToast(err?.message || 'Terjadi kesalahan saat mengunggah foto atau menyimpan data.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/menu-harian/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast('Data Menu Harian berhasil dihapus.', 'info');
        setDeleteConfirmId(null);
        await fetchRecords();
      } else {
        showToast(json.message || 'Gagal menghapus data.', 'error');
      }
    } catch (err) {
      console.error('Error deleting Menu Harian:', err);
      showToast('Gagal menghapus data Menu Harian.', 'error');
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      if (filterTanggal && r.tanggalOperasional !== filterTanggal) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchMenu = r.namaMenu?.toLowerCase().includes(q);
        const matchDate = r.hariTanggalFormatted?.toLowerCase().includes(q) || r.tanggalOperasional?.includes(q);
        const matchKategori = r.kategoriPorsi?.toLowerCase().includes(q);
        const matchCatatan = r.catatanGizi?.toLowerCase().includes(q);
        return Boolean(matchMenu || matchDate || matchKategori || matchCatatan);
      }
      return true;
    });
  }, [records, filterTanggal, searchQuery]);

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-20 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border text-xs font-bold transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : toast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-blue-600 text-white border-blue-500'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="p-1 hover:bg-white/20 rounded-lg">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Module Header & Sub Menu Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-500/25 shrink-0">
              <Utensils className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  Modul Gizi & Operasional SPPG
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  &bull; {infoTanggalOperasional.formatted}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
                Menu Harian
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Formulir pencatatan menu harian operasional, informasi kandungan gizi (Porsi Besar &amp; Porsi Kecil), dan dokumentasi foto menu
              </p>
            </div>
          </div>

          {/* 2 Sub Menu Navigation Tabs: Daftar & Rincian Menu Harian | Edit Pamflet (Otomatis) */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start sm:self-center">
            <button
              type="button"
              onClick={() => {
                setActiveSubMenu('menu');
                if (onNavigate) onNavigate('/menu-harian/form');
              }}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                activeSubMenu === 'menu'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ClipboardEdit className="w-4 h-4 shrink-0" />
              <span>Daftar &amp; Rincian Menu Harian</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSubMenu('pamflet');
                if (onNavigate) onNavigate('/menu-harian/pamflet');
              }}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap ${
                activeSubMenu === 'pamflet'
                  ? 'bg-[#0B1E59] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-4 h-4 shrink-0" />
              <span>Edit Pamflet</span>
            </button>
          </div>
        </div>
      </div>

      {activeSubMenu === 'pamflet' ? (
        <PamfletGenerator
          records={records}
          initialDate={pamfletInitialDate}
          onSavedToMenuHarian={fetchRecords}
          onShowToast={showToast}
        />
      ) : (
        <>
      {/* MAIN FORM CARD: FORM MENU HARIAN */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden"
      >
        {/* Form Card Top Banner */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardEdit className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {editingId ? 'Edit Form Menu Harian' : 'Form Menu Harian'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Lengkapi tanggal operasional, nama menu, kandungan gizi Porsi Besar &amp; Porsi Kecil, serta unggah foto menu harian di bawah ini
              </p>
            </div>
          </div>

          {editingId && (
            <span className="px-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 text-xs font-bold border border-amber-200 dark:border-amber-800 flex items-center gap-1.5">
              <Pencil className="w-3.5 h-3.5" />
              Mode Edit Data ({editingId})
            </span>
          )}
        </div>

        <div className="p-6 space-y-6">
          {/* ============================================================ */}
          {/* BAGIAN PALING ATAS: TANGGAL OPERASIONAL                      */}
          {/* ============================================================ */}
          <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900/60 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Tanggal Operasional <span className="text-rose-500">*</span></span>
              </label>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-bold shadow-2xs">
                  {infoTanggalOperasional.formatted}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTanggalOperasional(todayStr);
                    applySiklusDataForDate(todayStr, true);
                  }}
                  className="px-3 py-1 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition cursor-pointer"
                >
                  Hari Ini
                </button>
              </div>
            </div>

            <div>
              <input
                type="date"
                value={tanggalOperasional || ''}
                onChange={(e) => setTanggalOperasional(e.target.value)}
                required
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />
            </div>

            {/* Quick Chips: Tanggal Siklus Menu yang Tersedia */}
            {availableSiklusDates.length > 0 && (
              <div className="pt-2 border-t border-blue-100 dark:border-blue-900/40">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Pilih Tanggal dari Siklus Menu Tersedia:
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Otomatis mengisi Nama Menu &amp; Kandungan Gizi
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {availableSiklusDates.map((item, idx) => {
                    const isSelected = tanggalOperasional === item.tanggal;
                    return (
                      <button
                        key={item.tanggal ? `siklus-${item.tanggal}` : `siklus-idx-${idx}`}
                        type="button"
                        onClick={() => setTanggalOperasional(item.tanggal)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-xs scale-102 ring-2 ring-blue-400/50'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-blue-800/80 hover:bg-blue-50 hover:border-blue-300 dark:hover:bg-blue-950/40'
                        }`}
                      >
                        <span className="font-extrabold">{item.tanggal}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Auto-Sync Status Alert */}
            {syncInfo && syncInfo.found ? (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200 text-xs flex items-start gap-2.5 shadow-2xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5 flex-1">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                      Sinkronisasi Otomatis Siklus Menu Aktif
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-200/70 dark:bg-emerald-900/60 rounded-full text-emerald-800 dark:text-emerald-200">
                      {syncInfo.source === 'siklus_menu_detailed' ? 'Siklus Menu Detail' : 'Master Menu'} &bull; {infoTanggalOperasional.formatted}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-relaxed">
                    Nama Menu, 5 Komponen Menu, dan Rincian Gizi (Porsi Besar &amp; Porsi Kecil) telah terisi otomatis sesuai siklus tanggal ini. <strong>Admin cukup mengunggah foto menu harian di bawah!</strong>
                  </p>
                </div>
              </div>
            ) : syncInfo && !syncInfo.found ? (
              <div className="p-3.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 text-xs flex items-center justify-between flex-wrap gap-2.5">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Data di Siklus Menu untuk tanggal <strong>{infoTanggalOperasional.formatted}</strong> ({tanggalOperasional}) masih kosong. <strong>Data form menu harian dikosongkan.</strong>
                  </p>
                </div>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/siklus-menu')}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[11px] font-bold transition cursor-pointer"
                  >
                    Buka Siklus Menu &rarr;
                  </button>
                )}
              </div>
            ) : null}
          </div>

          {/* ============================================================ */}
          {/* IDENTITAS & PEJABAT SPPG                                     */}
          {/* ============================================================ */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200/90 dark:border-slate-700/80 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  Identitas &amp; Pejabat SPPG
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Otomatis mengingat nilai terakhir yang disimpan
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama SPPG
                </label>
                <input
                  type="text"
                  value={namaSppg || ''}
                  onChange={(e) => setNamaSppg(e.target.value)}
                  placeholder={DEFAULT_MENU_HARIAN_IDENTITY.namaSppg}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Yayasan
                </label>
                <input
                  type="text"
                  value={yayasan || ''}
                  onChange={(e) => setYayasan(e.target.value)}
                  placeholder={DEFAULT_MENU_HARIAN_IDENTITY.yayasan}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Ka SPPG
                </label>
                <input
                  type="text"
                  value={kaSppg || ''}
                  onChange={(e) => setKaSppg(e.target.value)}
                  placeholder={DEFAULT_MENU_HARIAN_IDENTITY.kaSppg}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  PLOG
                </label>
                <input
                  type="text"
                  value={plog || ''}
                  onChange={(e) => setPlog(e.target.value)}
                  placeholder={DEFAULT_MENU_HARIAN_IDENTITY.plog}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  PLOK
                </label>
                <input
                  type="text"
                  value={plok || ''}
                  onChange={(e) => setPlok(e.target.value)}
                  placeholder={DEFAULT_MENU_HARIAN_IDENTITY.plok}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* ============================================================ */}
          {/* BAGIAN ATAS: NAMA MENU & KANDUNGAN GIZI (BESAR & KECIL)      */}
          {/* ============================================================ */}
          <div className="space-y-5">
            {/* 1. NAMA MENU */}
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="block text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  Nama Menu <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowKomponenHelper(!showKomponenHelper)}
                  className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{showKomponenHelper ? 'Sembunyikan Rincian Komponen' : 'Bantu Susun dari 5 Komponen Menu'}</span>
                </button>
              </div>

              <input
                type="text"
                value={namaMenu || ''}
                onChange={(e) => setNamaMenu(e.target.value)}
                placeholder="Masukkan nama menu makanan (Contoh: Nasi Putih, Chicken Ball, Tahu Goreng, Tumis Mix Vegetable, Jeruk Santang)"
                className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
              />

              {/* Optional 5-component builder */}
              {showKomponenHelper && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Rincian Komponen Menu (Opsional)
                    </span>
                    <button
                      type="button"
                      onClick={applyKomponenToNamaMenu}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      Terapkan ke Nama Menu
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Makanan Pokok / Karbo</label>
                      <input
                        type="text"
                        value={karbohidratKomponen || ''}
                        onChange={(e) => setKarbohidratKomponen(e.target.value)}
                        placeholder="Cth: Nasi Putih"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Lauk Hewani</label>
                      <input
                        type="text"
                        value={laukHewaniKomponen || ''}
                        onChange={(e) => setLaukHewaniKomponen(e.target.value)}
                        placeholder="Cth: Ayam Katsu Kari"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Lauk Nabati</label>
                      <input
                        type="text"
                        value={laukNabatiKomponen || ''}
                        onChange={(e) => setLaukNabatiKomponen(e.target.value)}
                        placeholder="Cth: Tahu / Tempe"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Sayur</label>
                      <input
                        type="text"
                        value={sayurKomponen || ''}
                        onChange={(e) => setSayurKomponen(e.target.value)}
                        placeholder="Cth: Tumis Wortel"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">Buah / Susu</label>
                      <input
                        type="text"
                        value={buahSusuKomponen || ''}
                        onChange={(e) => setBuahSusuKomponen(e.target.value)}
                        placeholder="Cth: Kelengkeng"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. KANDUNGAN GIZI: DIBAGI MENJADI PORSI BESAR & PORSI KECIL */}
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Kandungan Gizi (Porsi Besar &amp; Porsi Kecil)
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  Isikan nilai kandungan gizi per porsi untuk kategori Porsi Besar dan Porsi Kecil
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* ================================================== */}
                {/* PANEL A: KANDUNGAN GIZI - PORSI BESAR              */}
                {/* ================================================== */}
                <div className="p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/60 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 border-b border-indigo-200/60 dark:border-indigo-800/60 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                        B
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-extrabold text-indigo-950 dark:text-indigo-200">
                          Kandungan Gizi — Porsi Besar
                        </h4>
                        <p className="text-[10px] text-indigo-600/80 dark:text-indigo-400 font-semibold">
                          Sasaran: SD Kelas 4–6, SMP, SMA, Ibu Hamil &amp; Menyusui
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-100 dark:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-700">
                      Porsi Besar
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {/* Energi Porsi Besar */}
                    <div className="space-y-1 col-span-2 sm:col-span-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Energi <span className="text-slate-400 font-normal">(kkal)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={besarEnergi || ''}
                          onChange={(e) => setBesarEnergi(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-11 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          kkal
                        </span>
                      </div>
                    </div>

                    {/* Protein Porsi Besar */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Protein <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={besarProtein || ''}
                          onChange={(e) => setBesarProtein(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          gr
                        </span>
                      </div>
                    </div>

                    {/* Lemak Porsi Besar */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Lemak <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={besarLemak || ''}
                          onChange={(e) => setBesarLemak(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          gr
                        </span>
                      </div>
                    </div>

                    {/* Karbohidrat Porsi Besar */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Karbohidrat <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={besarKarbo || ''}
                          onChange={(e) => setBesarKarbo(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                          gr
                        </span>
                      </div>
                    </div>

                    {/* Serat Porsi Besar */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Serat <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={besarSerat || ''}
                          onChange={(e) => setBesarSerat(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-purple-600 dark:text-purple-400">
                          gr
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Keterangan Gizi Porsi Besar <span className="font-normal text-slate-400">(Opsional)</span>
                    </label>
                    <input
                      type="text"
                      value={besarKeterangan || ''}
                      onChange={(e) => setBesarKeterangan(e.target.value)}
                      placeholder="Cth: Standar AKG Porsi Besar (SD 4-6, SMP, SMA)"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* ================================================== */}
                {/* PANEL B: KANDUNGAN GIZI - PORSI KECIL              */}
                {/* ================================================== */}
                <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 border-b border-emerald-200/60 dark:border-emerald-800/60 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                        K
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                          Kandungan Gizi — Porsi Kecil
                        </h4>
                        <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400 font-semibold">
                          Sasaran: PAUD, TK, SD Kelas 1–3, Balita
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoEstimatePorsiKecil}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 shadow-2xs transition cursor-pointer"
                        title="Hitung otomatis 70% dari nilai gizi Porsi Besar"
                      >
                        <Calculator className="w-3 h-3" />
                        <span>Estimasi 70% Porsi Besar</span>
                      </button>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700">
                        Porsi Kecil
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {/* Energi Porsi Kecil */}
                    <div className="space-y-1 col-span-2 sm:col-span-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Energi <span className="text-slate-400 font-normal">(kkal)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={kecilEnergi || ''}
                          onChange={(e) => setKecilEnergi(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-11 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          kkal
                        </span>
                      </div>
                    </div>

                    {/* Protein Porsi Kecil */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Protein <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={kecilProtein || ''}
                          onChange={(e) => setKecilProtein(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          gr
                        </span>
                      </div>
                    </div>

                    {/* Lemak Porsi Kecil */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Lemak <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={kecilLemak || ''}
                          onChange={(e) => setKecilLemak(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                          gr
                        </span>
                      </div>
                    </div>

                    {/* Karbohidrat Porsi Kecil */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Karbohidrat <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={kecilKarbo || ''}
                          onChange={(e) => setKecilKarbo(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                          gr
                        </span>
                      </div>
                    </div>

                    {/* Serat Porsi Kecil */}
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        Serat <span className="text-slate-400 font-normal">(g)</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={kecilSerat || ''}
                          onChange={(e) => setKecilSerat(e.target.value)}
                          placeholder="0"
                          className="w-full pl-3 pr-8 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-purple-600 dark:text-purple-400">
                          gr
                        </span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Keterangan Gizi Porsi Kecil <span className="font-normal text-slate-400">(Opsional)</span>
                    </label>
                    <input
                      type="text"
                      value={kecilKeterangan || ''}
                      onChange={(e) => setKecilKeterangan(e.target.value)}
                      placeholder="Cth: Standar AKG Porsi Kecil (PAUD, TK, SD 1-3)"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Catatan / Keterangan Tambahan Gizi Umum */}
              <div className="pt-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Catatan Umum Kandungan Gizi <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  value={catatanGizi || ''}
                  onChange={(e) => setCatatanGizi(e.target.value)}
                  placeholder="Catatan tambahan nilai gizi atau standar AKG harian..."
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-base sm:text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* ============================================================ */}
          {/* RINCIAN HARGA ITEM PORSI KECIL & PORSI BESAR                 */}
          {/* ============================================================ */}
          <div className="space-y-4 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Coins className="w-4 h-4 text-amber-500" />
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Rincian Harga Item Menu (Porsi Kecil &amp; Porsi Besar)
                  </h3>
                  {masterDishSync.found ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Sinkron {masterDishSync.source === 'master_menu' ? 'Master Menu' : 'Siklus Menu'} ({masterDishSync.dishes.length} item)
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                      Master Menu tanggal ini kosong
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Isian nama item Porsi Kecil &amp; Porsi Besar otomatis terhubung dengan Master Menu tanggal operasional (harga tetap tersimpan saat sinkronisasi).
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleManualSyncMasterMenu()}
                  disabled={isSyncingMasterMenu}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingMasterMenu ? 'animate-spin' : ''}`} />
                  <span>Sinkronkan Master Menu</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyKecilToBesar}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin Daftar Item Porsi Kecil ke Porsi Besar</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* SUB-BAGIAN 1: HARGA PORSI KECIL */}
              <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-emerald-200/70 dark:border-emerald-800/60 pb-2.5">
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-200">
                      Porsi Kecil
                    </h4>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400">
                      Isikan item menu &amp; harga per porsi (Contoh: Nasi putih Rp 1.500)
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white text-xs font-extrabold tabular-nums">
                    TOTAL: Rp.{formatRibuanId(totalHargaKecilLive)}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {itemsPorsiKecilRows.map((row, idx) => (
                    <div key={row.rowId} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex items-center gap-2 flex-1">
                        <span className="w-6 text-xs font-extrabold text-emerald-800 dark:text-emerald-300 tabular-nums shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={row.nama}
                          onChange={(e) => {
                            const val = e.target.value;
                            setItemsPorsiKecilRows((prev) =>
                              prev.map((item) => (item.rowId === row.rowId ? { ...item, nama: val } : item))
                            );
                          }}
                          placeholder="Nama Menu/Item (cth: Nasi putih)"
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="flex items-center gap-2 pl-8 sm:pl-0">
                        <div className="relative flex-1 sm:w-36">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                            Rp
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={row.harga}
                            onChange={(e) => {
                              const val = e.target.value;
                              setItemsPorsiKecilRows((prev) =>
                                prev.map((item) => (item.rowId === row.rowId ? { ...item, harga: val } : item))
                              );
                            }}
                            placeholder="0"
                            className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setItemsPorsiKecilRows((prev) =>
                              prev.length > 1 ? prev.filter((item) => item.rowId !== row.rowId) : [createEmptyHargaRow()]
                            );
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0 cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setItemsPorsiKecilRows((prev) => [...prev, createEmptyHargaRow()])}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Tambah Item Porsi Kecil</span>
                  </button>
                  <div className="text-right text-xs font-extrabold text-emerald-900 dark:text-emerald-200 tabular-nums">
                    TOTAL: Rp.{formatRibuanId(totalHargaKecilLive)}
                  </div>
                </div>
              </div>

              {/* SUB-BAGIAN 2: HARGA PORSI BESAR */}
              <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-indigo-200/70 dark:border-indigo-800/60 pb-2.5">
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-indigo-950 dark:text-indigo-200">
                      Porsi Besar
                    </h4>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-400">
                      Isikan item menu &amp; harga per porsi (Contoh: Nasi putih Rp 2.000)
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-indigo-600 text-white text-xs font-extrabold tabular-nums">
                    TOTAL: Rp.{formatRibuanId(totalHargaBesarLive)}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {itemsPorsiBesarRows.map((row, idx) => (
                    <div key={row.rowId} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex items-center gap-2 flex-1">
                        <span className="w-6 text-xs font-extrabold text-indigo-800 dark:text-indigo-300 tabular-nums shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={row.nama}
                          onChange={(e) => {
                            const val = e.target.value;
                            setItemsPorsiBesarRows((prev) =>
                              prev.map((item) => (item.rowId === row.rowId ? { ...item, nama: val } : item))
                            );
                          }}
                          placeholder="Nama Menu/Item (cth: Nasi putih)"
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="flex items-center gap-2 pl-8 sm:pl-0">
                        <div className="relative flex-1 sm:w-36">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                            Rp
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={row.harga}
                            onChange={(e) => {
                              const val = e.target.value;
                              setItemsPorsiBesarRows((prev) =>
                                prev.map((item) => (item.rowId === row.rowId ? { ...item, harga: val } : item))
                              );
                            }}
                            placeholder="0"
                            className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setItemsPorsiBesarRows((prev) =>
                              prev.length > 1 ? prev.filter((item) => item.rowId !== row.rowId) : [createEmptyHargaRow()]
                            );
                          }}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 flex items-center justify-center shrink-0 cursor-pointer"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setItemsPorsiBesarRows((prev) => [...prev, createEmptyHargaRow()])}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>+ Tambah Item Porsi Besar</span>
                  </button>
                  <div className="text-right text-xs font-extrabold text-indigo-900 dark:text-indigo-200 tabular-nums">
                    TOTAL: Rp.{formatRibuanId(totalHargaBesarLive)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ============================================================ */}
          {/* DATA SASARAN PENERIMA & TOTAL DISTRIBUSI                     */}
          {/* ============================================================ */}
          <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/15 border border-amber-200/80 dark:border-amber-900/60 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                    Data Sasaran Penerima Manfaat
                  </h3>
                  {beneficiarySyncInfo.found ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Penerima Manfaat Harian ({beneficiarySyncInfo.statusLock}) &bull; {beneficiarySyncInfo.activeInstitutionCount} lembaga aktif
                    </span>
                  ) : beneficiarySyncInfo.loaded ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                      Data Penerima Manfaat Harian belum ada
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Otomatis terhubung dengan Penerima Manfaat Harian sesuai jenis lembaga (PAUD/TK, SD/MI, SMP/MTs, SMA/SMK/MA, Balita, Bumil/Busui).
                  {beneficiarySyncInfo.liburFullCount > 0 && ` (${beneficiarySyncInfo.liburFullCount} lembaga Libur Full tidak dihitung)`}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={() => void syncBeneficiariesForDate(tanggalOperasional, true, true)}
                  disabled={isSyncingBeneficiaries}
                  className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingBeneficiaries ? 'animate-spin' : ''}`} />
                  <span>Sinkronkan Penerima Manfaat</span>
                </button>
                <div className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 tabular-nums shadow-xs">
                  <span>Total Distribusi:</span>
                  <span>{formatRibuanId(totalDistribusiLive)} porsi</span>
                </div>
              </div>
            </div>

            {beneficiarySyncInfo.found &&
              totalDistribusiLive !== beneficiarySyncInfo.totalDistribusi && (
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-900/70 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-amber-900 dark:text-amber-200 font-semibold">
                    Data Penerima Manfaat Harian terbaru mencatat total{' '}
                    <strong className="tabular-nums">{formatRibuanId(beneficiarySyncInfo.totalDistribusi)} porsi</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => setSasaranForm(beneficiarySyncInfo.sasaran)}
                    className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Terapkan Data Terbaru
                  </button>
                </div>
              )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { key: 'tk', label: 'TK', hint: 'PAUD / TK / RA' },
                { key: 'sd', label: 'SD', hint: 'SD / MI' },
                { key: 'smp', label: 'SMP', hint: 'SMP / MTs' },
                { key: 'sma', label: 'SMA', hint: 'SMA / SMK / MA' },
                { key: 'balita', label: 'Balita', hint: 'Posyandu / 3B' },
                { key: 'bumil_busui', label: 'Bumil/Busui', hint: 'Posyandu / 3B' },
              ].map((field) => {
                const k = field.key as keyof MenuHarianSasaran;
                const matchedInstitutions = beneficiarySyncInfo.institutionsByBucket[k] || [];
                return (
                  <div key={field.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {field.label}
                      </label>
                      {matchedInstitutions.length > 0 && (
                        <span
                          className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400"
                          title={matchedInstitutions.join(', ')}
                        >
                          {matchedInstitutions.length} lbg
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={sasaranForm[k] === 0 ? '' : String(sasaranForm[k])}
                      onChange={(e) => {
                        const num = Math.max(0, Math.round(Number(e.target.value) || 0));
                        setSasaranForm((prev) => ({ ...prev, [k]: num }));
                      }}
                      placeholder="0"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <span className="block text-[10px] text-slate-400 truncate">
                      {matchedInstitutions.length > 0 ? matchedInstitutions.join(', ') : field.hint}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ============================================================ */}
          {/* BAGIAN BAWAH: UPLOAD FOTO MENU                               */}
          {/* ============================================================ */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="block text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Upload Foto Menu</span>
              </label>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Ukuran file antara 0.1 MB - 0.5 MB (JPG, JPEG, PNG)
              </span>
            </div>

            {/* Admin callout pill */}
            {syncInfo?.found && (
              <div className="p-3 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border border-blue-200/80 dark:border-blue-900/60 flex items-center justify-between flex-wrap gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-extrabold text-blue-900 dark:text-blue-200">
                    Langkah Utama Admin: Cukup Upload Foto Menu Harian
                  </span>
                </div>
                <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                  Data Menu &amp; Kandungan Gizi terisi otomatis dari siklus menu
                </span>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            {!fotoMenuUrl ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleDrop}
                className={`w-full border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-3 ${
                  isDraggingFile
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 hover:border-blue-400 hover:bg-slate-100/60 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="w-14 h-14 rounded-2xl bg-blue-100/80 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-xs">
                  {isCompressingPhoto ? (
                    <RefreshCw className="w-6 h-6 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                    {isCompressingPhoto
                      ? 'Memproses & mengoptimalkan ukuran foto...'
                      : 'Klik untuk memilih Foto Menu atau seret foto ke area ini'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Format: <span className="font-semibold">JPG, JPEG, PNG</span> &bull; Ukuran file: <span className="font-semibold">0.1 MB - 0.5 MB</span> (Otomatis dikompresi jika &gt; 0.5 MB)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="mt-1 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-2xs transition"
                >
                  Pilih File Foto
                </button>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-full sm:w-56 rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shrink-0 flex items-center justify-center">
                  {isSafeImageSrc(fotoMenuUrl) && (
                    <img
                      src={fotoMenuUrl}
                      alt="Preview Foto Menu"
                      referrerPolicy="no-referrer"
                      className="w-full h-auto max-h-56 object-contain block"
                    />
                  )}
                </div>
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                      Foto Menu Terunggah
                    </span>
                    {fotoFileSizeKb > 0 && (
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Ukuran: {fotoFileSizeKb} KB ({(fotoFileSizeKb / 1024).toFixed(2)} MB)
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    {fotoFileName || 'foto-menu-harian.jpg'}
                  </p>
                  <div className="flex items-center justify-center sm:justify-start gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Ganti Foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFotoMenuUrl('');
                        setFotoFileName('');
                        setFotoFileSizeKb(0);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Foto</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ============================================================ */}
          {/* TOMBOL AKSI FORM (BATAL & SIMPAN)                            */}
          {/* ============================================================ */}
          <div className="pt-4 mb-24 md:mb-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={handleResetForm}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Batal</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 transition cursor-pointer"
            >
              {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>
                {isSubmitting
                  ? 'Menyimpan data ke database...'
                  : editingId
                    ? 'Simpan Perubahan'
                    : 'Simpan Menu Harian'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* ============================================================ */}
      {/* DAFTAR DATA MENU HARIAN YANG SUDAH DIINPUT                   */}
      {/* ============================================================ */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Utensils className="w-4 h-4 text-amber-500" />
              <span>Daftar Menu Harian Tersimpan ({filteredRecords.length})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Riwayat menu operasional harian beserta rincian kandungan gizi Porsi Besar &amp; Porsi Kecil serta foto dokumentasi menu
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Kartu</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Tabel</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery || ''}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama menu..."
                className="min-h-[44px] sm:min-h-0 pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-base sm:text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <input
              type="date"
              value={filterTanggal || ''}
              onChange={(e) => setFilterTanggal(e.target.value)}
              className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-base sm:text-xs font-semibold text-slate-700 dark:text-slate-200"
            />

            {filterTanggal && (
              <button
                type="button"
                onClick={() => setFilterTanggal('')}
                className="min-h-[44px] sm:min-h-0 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                Reset Tanggal
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-400">Memuat data Menu Harian...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <Utensils className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
              Belum ada data Menu Harian yang sesuai filter
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {filteredRecords.map((rec, idx) => {
              const longDate = rec.hariTanggalFormatted || formatTanggalMenuHarianLengkap(rec.tanggalOperasional);
              const recNamaSppg = rec.namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg;
              const recYayasan = rec.yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan;
              const recKaSppg = rec.kaSppg || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg;
              const recPlog = rec.plog || DEFAULT_MENU_HARIAN_IDENTITY.plog;
              const recPlok = rec.plok || DEFAULT_MENU_HARIAN_IDENTITY.plok;

              const itemsKecil = normalizeHargaItems(rec.itemsPorsiKecil);
              const itemsBesar = normalizeHargaItems(rec.itemsPorsiBesar);
              const totalKecil =
                itemsKecil.length > 0 ? sumHargaItems(itemsKecil) : Number(rec.totalHargaKecil) || 0;
              const totalBesar =
                itemsBesar.length > 0 ? sumHargaItems(itemsBesar) : Number(rec.totalHargaBesar) || 0;

              const { giziBesar, giziKecil } = extractGiziNumbers(rec);
              const recSasaran = normalizeSasaran(rec.sasaran);
              const totalDist =
                sumSasaranDistribusi(recSasaran) || Number(rec.totalDistribusi) || 0;
              const isCopied = copiedId === rec.id;

              return (
                <div
                  key={rec.id ? `menu-card-${rec.id}` : `menu-card-idx-${idx}`}
                  className="rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 overflow-hidden shadow-xs flex flex-col justify-between"
                >
                  <div className="p-4 sm:p-5 space-y-4">
                    {/* Header Tanggal & Identitas SPPG */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-600 text-white text-xs font-extrabold shadow-2xs">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{longDate}</span>
                        </span>
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white pt-1">
                          {recNamaSppg}
                        </div>
                        <div className="text-[11px] font-bold text-blue-700 dark:text-blue-400">
                          {recYayasan}
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3 py-2 space-y-0.5 shrink-0">
                        <div><span className="font-bold text-slate-800 dark:text-slate-100">Ka SPPG:</span> {recKaSppg}</div>
                        <div><span className="font-bold text-slate-800 dark:text-slate-100">PLOG:</span> {recPlog}</div>
                        <div><span className="font-bold text-slate-800 dark:text-slate-100">PLOK:</span> {recPlok}</div>
                      </div>
                    </div>

                    {/* Foto Menu Harian */}
                    {rec.fotoMenuUrl && isSafeImageSrc(rec.fotoMenuUrl) ? (
                      <div
                        onClick={() => setPreviewRecord(rec)}
                        className="w-full rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 cursor-pointer flex items-center justify-center"
                      >
                        <img
                          src={rec.fotoMenuUrl}
                          alt={rec.namaMenu}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto max-h-72 object-contain block"
                        />
                      </div>
                    ) : (
                      <div className="w-full py-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 text-center text-xs text-slate-500">
                        <div className="font-bold text-slate-700 dark:text-slate-200 px-4">{rec.namaMenu}</div>
                      </div>
                    )}

                    {/* Nama Menu Title */}
                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                      {rec.namaMenu}
                    </div>

                    {/* Kartu Rincian Harga per Item (Porsi Kecil & Porsi Besar) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/60 space-y-2">
                        <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 border-b border-emerald-100 dark:border-emerald-900/50 pb-1.5">
                          Porsi Kecil
                        </div>
                        {itemsKecil.length > 0 ? (
                          <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                            {itemsKecil.map((item, i) => (
                              <li key={`${rec.id}-k-${i}`} className="flex items-center justify-between gap-2">
                                <span className="truncate">{i + 1}. {item.nama}</span>
                                <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                                  Rp.{formatRibuanId(item.harga)}
                                </span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <div className="text-[11px] text-slate-400 italic">Belum ada rincian harga item</div>
                        )}
                        <div className="pt-1.5 border-t border-emerald-100 dark:border-emerald-900/50 flex items-center justify-between text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          <span>TOTAL</span>
                          <span>Rp.{formatRibuanId(totalKecil)}</span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 space-y-2">
                        <div className="text-xs font-extrabold text-indigo-800 dark:text-indigo-300 border-b border-indigo-100 dark:border-indigo-900/50 pb-1.5">
                          Porsi Besar
                        </div>
                        {itemsBesar.length > 0 ? (
                          <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                            {itemsBesar.map((item, i) => (
                              <li key={`${rec.id}-b-${i}`} className="flex items-center justify-between gap-2">
                                <span className="truncate">{i + 1}. {item.nama}</span>
                                <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                                  Rp.{formatRibuanId(item.harga)}
                                </span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <div className="text-[11px] text-slate-400 italic">Belum ada rincian harga item</div>
                        )}
                        <div className="pt-1.5 border-t border-indigo-100 dark:border-indigo-900/50 flex items-center justify-between text-xs font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                          <span>TOTAL</span>
                          <span>Rp.{formatRibuanId(totalBesar)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Kartu Analisis Gizi & Sasaran */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                          Analisis Gizi
                        </div>
                        <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                          <div className="space-y-0.5">
                            <div className="font-extrabold text-indigo-700 dark:text-indigo-400">Porsi Besar</div>
                            <div className="flex justify-between"><span>Energi</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziBesar.energi)} Kkal</span></div>
                            <div className="flex justify-between"><span>Protein</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziBesar.protein)} gr</span></div>
                            <div className="flex justify-between"><span>Lemak</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziBesar.lemak)} gr</span></div>
                            <div className="flex justify-between"><span>Karbo</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziBesar.karbo)} gr</span></div>
                            <div className="flex justify-between"><span>Serat</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziBesar.serat)} gr</span></div>
                          </div>
                          <div className="space-y-0.5">
                            <div className="font-extrabold text-emerald-700 dark:text-emerald-400">Porsi Kecil</div>
                            <div className="flex justify-between"><span>Energi</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziKecil.energi)} Kkal</span></div>
                            <div className="flex justify-between"><span>Protein</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziKecil.protein)} gr</span></div>
                            <div className="flex justify-between"><span>Lemak</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziKecil.lemak)} gr</span></div>
                            <div className="flex justify-between"><span>Karbo</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziKecil.karbo)} gr</span></div>
                            <div className="flex justify-between"><span>Serat</span><span className="font-bold tabular-nums">{formatAngkaGiziId(giziKecil.serat)} gr</span></div>
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/50 space-y-2 flex flex-col justify-between">
                        <div>
                          <div className="text-xs font-extrabold text-amber-800 dark:text-amber-300 mb-1.5">
                            SASARAN PENERIMA
                          </div>
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                            <div className="flex justify-between"><span>TK</span><span className="font-bold tabular-nums">{formatRibuanId(recSasaran.tk)}</span></div>
                            <div className="flex justify-between"><span>SD</span><span className="font-bold tabular-nums">{formatRibuanId(recSasaran.sd)}</span></div>
                            <div className="flex justify-between"><span>SMP</span><span className="font-bold tabular-nums">{formatRibuanId(recSasaran.smp)}</span></div>
                            <div className="flex justify-between"><span>SMA</span><span className="font-bold tabular-nums">{formatRibuanId(recSasaran.sma)}</span></div>
                            <div className="flex justify-between"><span>Balita</span><span className="font-bold tabular-nums">{formatRibuanId(recSasaran.balita)}</span></div>
                            <div className="flex justify-between"><span>Bumil/Busui</span><span className="font-bold tabular-nums">{formatRibuanId(recSasaran.bumil_busui)}</span></div>
                          </div>
                        </div>
                        <div className="pt-2 border-t border-amber-100 dark:border-amber-900/40 flex items-center justify-between">
                          <span className="text-xs font-extrabold text-slate-800 dark:text-white">Total Distribusi</span>
                          <span className="px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold tabular-nums">
                            {formatRibuanId(totalDist)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="px-4 sm:px-5 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyLaporan(rec)}
                      className={`w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                        isCopied
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      }`}
                    >
                      {isCopied ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>{isCopied ? 'Teks Laporan Tersalin!' : 'Salin Teks Laporan'}</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setPamfletInitialDate(rec.tanggalOperasional);
                          setActiveSubMenu('pamflet');
                          if (onNavigate) onNavigate('/menu-harian/pamflet');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Edit Pamflet</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(rec)}
                        className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditRecord(rec)}
                        className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 text-blue-600 dark:text-blue-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(rec.id)}
                        className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3">Tanggal Operasional</th>
                  <th className="py-3 px-3">Foto Menu</th>
                  <th className="py-3 px-3">Nama Menu &amp; Harga</th>
                  <th className="py-3 px-3">Kandungan Gizi &amp; Sasaran</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {filteredRecords.map((rec, idx) => {
                  const dateInfo = formatTanggalIndo(rec.tanggalOperasional);
                  const gb = getGiziBesar(rec);
                  const gk = getGiziKecil(rec);
                  const itemsKecil = normalizeHargaItems(rec.itemsPorsiKecil);
                  const itemsBesar = normalizeHargaItems(rec.itemsPorsiBesar);
                  const totalKecil =
                    itemsKecil.length > 0 ? sumHargaItems(itemsKecil) : Number(rec.totalHargaKecil) || 0;
                  const totalBesar =
                    itemsBesar.length > 0 ? sumHargaItems(itemsBesar) : Number(rec.totalHargaBesar) || 0;
                  const totalDist =
                    sumSasaranDistribusi(normalizeSasaran(rec.sasaran)) || Number(rec.totalDistribusi) || 0;

                  return (
                    <tr
                      key={rec.id ? `menu-rec-${rec.id}` : `menu-rec-idx-${idx}`}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-3 whitespace-nowrap align-top">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {rec.hariTanggalFormatted || dateInfo.formatted}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {rec.namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        {rec.fotoMenuUrl && isSafeImageSrc(rec.fotoMenuUrl) ? (
                          <button
                            type="button"
                            onClick={() => setPreviewRecord(rec)}
                            className="w-16 h-12 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 block group relative cursor-pointer"
                          >
                            <img
                              src={rec.fotoMenuUrl}
                              alt={rec.namaMenu}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </button>
                        ) : (
                          <div className="w-16 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top max-w-md space-y-1.5">
                        <div className="font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
                          {rec.namaMenu}
                        </div>
                        {(totalKecil > 0 || totalBesar > 0) && (
                          <div className="flex flex-wrap gap-1.5 text-[10px] font-bold tabular-nums">
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              Kecil: Rp.{formatRibuanId(totalKecil)}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              Besar: Rp.{formatRibuanId(totalBesar)}
                            </span>
                          </div>
                        )}
                        {rec.catatanGizi && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {rec.catatanGizi}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top space-y-2">
                        {/* Porsi Besar Summary */}
                        <div className="p-2 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 space-y-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            <span>Porsi Besar</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5 tabular-nums">
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800 font-bold text-[10px]">
                              Energi: {gb.energiKkal || 0} kkal
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800 font-bold text-[10px]">
                              Protein: {gb.proteinGram || 0} g
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800 font-bold text-[10px]">
                              Lemak: {gb.lemakGram || 0} g
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800 font-bold text-[10px]">
                              Karbo: {gb.karbohidratGram || 0} g
                            </span>
                            {Number(gb.seratGram) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800 font-bold text-[10px]">
                                Serat: {gb.seratGram} g
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Porsi Kecil Summary */}
                        <div className="p-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1">
                          <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            <span>Porsi Kecil</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5 tabular-nums">
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800 font-bold text-[10px]">
                              Energi: {gk.energiKkal || 0} kkal
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800 font-bold text-[10px]">
                              Protein: {gk.proteinGram || 0} g
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800 font-bold text-[10px]">
                              Lemak: {gk.lemakGram || 0} g
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800 font-bold text-[10px]">
                              Karbo: {gk.karbohidratGram || 0} g
                            </span>
                            {Number(gk.seratGram) > 0 && (
                              <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800 font-bold text-[10px]">
                                Serat: {gk.seratGram} g
                              </span>
                            )}
                          </div>
                        </div>

                        {totalDist > 0 && (
                          <div className="text-[10px] font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
                            Total Distribusi: {formatRibuanId(totalDist)} porsi
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyLaporan(rec)}
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              copiedId === rec.id
                                ? 'bg-emerald-600 text-white'
                                : 'bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300'
                            }`}
                            title="Salin Teks Laporan"
                          >
                            {copiedId === rec.id ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewRecord(rec)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                            title="Lihat Detail"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditRecord(rec)}
                            className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 text-blue-600 dark:text-blue-400 transition cursor-pointer"
                            title="Edit Menu Harian"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(rec.id)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/70 hover:bg-rose-100 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                            title="Hapus Menu Harian"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Modal Detail Menu Harian */}
      {previewRecord && (() => {
        const gb = getGiziBesar(previewRecord);
        const gk = getGiziKecil(previewRecord);
        const itemsKecil = normalizeHargaItems(previewRecord.itemsPorsiKecil);
        const itemsBesar = normalizeHargaItems(previewRecord.itemsPorsiBesar);
        const totalKecil =
          itemsKecil.length > 0 ? sumHargaItems(itemsKecil) : Number(previewRecord.totalHargaKecil) || 0;
        const totalBesar =
          itemsBesar.length > 0 ? sumHargaItems(itemsBesar) : Number(previewRecord.totalHargaBesar) || 0;
        const recSasaran = normalizeSasaran(previewRecord.sasaran);
        const totalDist =
          sumSasaranDistribusi(recSasaran) || Number(previewRecord.totalDistribusi) || 0;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl max-h-[85dvh] flex flex-col">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Detail Menu Harian
                  </span>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {previewRecord.hariTanggalFormatted || formatTanggalMenuHarianLengkap(previewRecord.tanggalOperasional)}
                  </h4>
                </div>
                <button
                  onClick={() => setPreviewRecord(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto">
                {/* Identitas & Pejabat SPPG */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1 text-xs">
                  <div className="font-extrabold text-slate-900 dark:text-white">
                    {previewRecord.namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg}
                  </div>
                  <div className="font-bold text-blue-600 dark:text-blue-400">
                    {previewRecord.yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div><strong>Ka SPPG:</strong> {previewRecord.kaSppg || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg}</div>
                    <div><strong>PLOG:</strong> {previewRecord.plog || DEFAULT_MENU_HARIAN_IDENTITY.plog}</div>
                    <div><strong>PLOK:</strong> {previewRecord.plok || DEFAULT_MENU_HARIAN_IDENTITY.plok}</div>
                  </div>
                </div>

                {previewRecord.fotoMenuUrl && isSafeImageSrc(previewRecord.fotoMenuUrl) && (
                  <div className="w-full rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                    <img
                      src={previewRecord.fotoMenuUrl}
                      alt={previewRecord.namaMenu}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto max-h-[65vh] object-contain block"
                    />
                  </div>
                )}

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400">Nama Menu</div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {previewRecord.namaMenu}
                  </div>
                </div>

                {/* Rincian Harga per Item */}
                {(itemsKecil.length > 0 || itemsBesar.length > 0 || totalKecil > 0 || totalBesar > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2">
                      <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                        Rincian Harga — Porsi Kecil
                      </div>
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {itemsKecil.map((item, i) => (
                          <li key={`pv-k-${i}`} className="flex justify-between gap-2">
                            <span>{i + 1}. {item.nama}</span>
                            <span className="font-bold tabular-nums">Rp.{formatRibuanId(item.harga)}</span>
                          </li>
                        ))}
                      </ol>
                      <div className="pt-1.5 border-t border-emerald-200/70 dark:border-emerald-800 flex justify-between text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        <span>TOTAL</span>
                        <span>Rp.{formatRibuanId(totalKecil)}</span>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-2">
                      <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                        Rincian Harga — Porsi Besar
                      </div>
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {itemsBesar.map((item, i) => (
                          <li key={`pv-b-${i}`} className="flex justify-between gap-2">
                            <span>{i + 1}. {item.nama}</span>
                            <span className="font-bold tabular-nums">Rp.{formatRibuanId(item.harga)}</span>
                          </li>
                        ))}
                      </ol>
                      <div className="pt-1.5 border-t border-indigo-200/70 dark:border-indigo-800 flex justify-between text-xs font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        <span>TOTAL</span>
                        <span>Rp.{formatRibuanId(totalBesar)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Detail Kandungan Gizi Porsi Besar */}
                <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-2.5">
                  <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center justify-between">
                    <span>Kandungan Gizi — Porsi Besar</span>
                    <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">SD 4-6, SMP, SMA, Bumil/Busui</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-nums">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800 text-center">
                      <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">Energi</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gb.energiKkal} kkal</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/70 dark:border-emerald-800 text-center">
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Protein</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gb.proteinGram} g</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/70 dark:border-rose-800 text-center">
                      <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300">Lemak</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gb.lemakGram} g</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-200/70 dark:border-blue-800 text-center">
                      <div className="text-[10px] font-bold text-blue-700 dark:text-blue-300">Karbohidrat</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gb.karbohidratGram} g</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-purple-200/70 dark:border-purple-800 text-center">
                      <div className="text-[10px] font-bold text-purple-700 dark:text-purple-300">Serat</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gb.seratGram || 0} g</div>
                    </div>
                  </div>
                  {gb.keterangan && (
                    <div className="text-[11px] text-indigo-800 dark:text-indigo-300">
                      <span className="font-bold">Keterangan:</span> {gb.keterangan}
                    </div>
                  )}
                </div>

                {/* Detail Kandungan Gizi Porsi Kecil */}
                <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2.5">
                  <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
                    <span>Kandungan Gizi — Porsi Kecil</span>
                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">PAUD, TK, SD 1-3, Balita</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-nums">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800 text-center">
                      <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">Energi</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gk.energiKkal} kkal</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/70 dark:border-emerald-800 text-center">
                      <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Protein</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gk.proteinGram} g</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/70 dark:border-rose-800 text-center">
                      <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300">Lemak</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gk.lemakGram} g</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-blue-200/70 dark:border-blue-800 text-center">
                      <div className="text-[10px] font-bold text-blue-700 dark:text-blue-300">Karbohidrat</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gk.karbohidratGram} g</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-purple-200/70 dark:border-purple-800 text-center">
                      <div className="text-[10px] font-bold text-purple-700 dark:text-purple-300">Serat</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{gk.seratGram || 0} g</div>
                    </div>
                  </div>
                  {gk.keterangan && (
                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      <span className="font-bold">Keterangan:</span> {gk.keterangan}
                    </div>
                  )}
                </div>

                {/* Sasaran Penerima */}
                <div className="p-3.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                      Sasaran Penerima Manfaat
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold tabular-nums">
                      Total Distribusi: {formatRibuanId(totalDist)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                      <div className="text-[10px] font-bold text-slate-500">TK</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(recSasaran.tk)}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                      <div className="text-[10px] font-bold text-slate-500">SD</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(recSasaran.sd)}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                      <div className="text-[10px] font-bold text-slate-500">SMP</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(recSasaran.smp)}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                      <div className="text-[10px] font-bold text-slate-500">SMA</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(recSasaran.sma)}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                      <div className="text-[10px] font-bold text-slate-500">Balita</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(recSasaran.balita)}</div>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                      <div className="text-[10px] font-bold text-slate-500">Bumil/Busui</div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(recSasaran.bumil_busui)}</div>
                    </div>
                  </div>
                </div>

                {previewRecord.catatanGizi && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-bold">Catatan Umum: </span>{previewRecord.catatanGizi}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyLaporan(previewRecord)}
                  className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                    copiedId === previewRecord.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200'
                  }`}
                >
                  {copiedId === previewRecord.id ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === previewRecord.id ? 'Tersalin!' : 'Salin Teks Laporan'}</span>
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      const rec = previewRecord;
                      setPreviewRecord(null);
                      handleEditRecord(rec);
                    }}
                    className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Edit Data Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewRecord(null)}
                    className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Konfirmasi Hapus */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm w-full p-6 space-y-4 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Hapus Data Menu Harian?
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Data menu harian yang dihapus tidak dapat dikembalikan.
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteConfirmId)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
