import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  Plus,
  Search,
  Printer,
  Calendar,
  Wallet,
  CheckCircle2,
  Clock,
  Edit2,
  Trash2,
  RefreshCw,
  Building2,
  MapPin,
  Phone,
  DollarSign,
  UserCheck,
  UserX,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  X,
  Save,
  ArrowUpRight,
  Info,
  Check,
  CheckSquare,
  ListOrdered,
  UserPlus,
  History,
  Camera,
  Copy,
  Shuffle,
  Eye,
  ExternalLink,
  LogIn,
  LogOut,
  FileText
} from 'lucide-react';
import {
  Petugas,
  RekapAbsensiHarian,
  AbsensiPetugasItem,
  StatusAbsensi,
  MasterJabatan,
  MasterDivisi,
  AbsensiWajahRekapItem,
  KategoriIzinPetugas
} from '../../types';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { AbsensiWajahGpsPanel } from '../../components/petugas/AbsensiWajahGpsPanel';
import { getAuthHeaders } from '../../lib/authHeaders';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { safeParseJson } from '../../lib/safeJson';
import {
  DIVISI_JAM_KERJA_RULES,
  getDefaultJamKerjaByJabatan,
  isLegacyDefaultJamKerja
} from '../../utils/jamKerjaHelper';
import {
  resolvePengawasKeuanganName,
  resolveKepalaSppgName
} from '../../utils/divisiDistribusiHelper';
import {
  buildMasterDivisiJabatanOptions,
  resolveJabatanAndDivisiFromMaster
} from '../../utils/masterDivisiJabatanHelper';
import { GlobalReportHeader } from '../../components/document/GlobalReportHeader';
import { DocumentSignatures } from '../../components/document/DocumentSignatures';
import { PrintableReportShell } from '../../components/document/PrintableReportShell';

interface PetugasViewProps {
  currentPath?: string;
  onNavigate?: (path: string) => void;
}

// Format Rupiah
function formatRupiah(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(val || 0);
}

// Format Hari & Tanggal Indonesia
function formatHariTanggalIndo(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  return src.startsWith('data:image/') || src.startsWith('https://') || src.startsWith('http://') || src.startsWith('/');
}

function resolveTabFromPath(path: string): 'daftar' | 'absensi' | 'absensi-gps' | 'riwayat' {
  if (path.includes('absensi-gps') || path.includes('scan-wajah')) return 'absensi-gps';
  if (path.includes('riwayat') || path.includes('slip-gaji')) return 'riwayat';
  if (path.includes('absensi')) return 'absensi';
  return 'daftar';
}

export const PetugasView: React.FC<PetugasViewProps> = ({ currentPath = '/petugas', onNavigate }) => {
  // Determine active tab from URL or state (check absensi-gps & riwayat/slip-gaji before absensi)
  const [activeTab, setActiveTab] = useState<'daftar' | 'absensi' | 'absensi-gps' | 'riwayat'>(
    resolveTabFromPath(currentPath)
  );

  useEffect(() => {
    const nextTab = resolveTabFromPath(currentPath);
    setActiveTab(nextTab);
  }, [currentPath]);

  const handleTabSwitch = (tab: 'daftar' | 'absensi' | 'absensi-gps' | 'riwayat') => {
    setActiveTab(tab);
    if (tab === 'absensi') {
      void fetchAbsensi(selectedTanggal);
    }
    if (onNavigate) {
      if (tab === 'absensi-gps') onNavigate('/petugas/absensi-gps');
      else if (tab === 'absensi') onNavigate('/petugas/absensi');
      else if (tab === 'riwayat') onNavigate('/petugas/riwayat-absensi');
      else onNavigate('/petugas/daftar');
    }
  };

  // State Data
  const [petugasList, setPetugasList] = useState<Petugas[]>([]);
  const [riwayatAbsensiList, setRiwayatAbsensiList] = useState<RekapAbsensiHarian[]>([]);
  const [masterJabatanList, setMasterJabatanList] = useState<MasterJabatan[]>([]);
  const [masterDivisiList, setMasterDivisiList] = useState<MasterDivisi[]>([]);
  const [customJabatanInput, setCustomJabatanInput] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchDivisiFallback = React.useCallback(async (): Promise<MasterDivisi[]> => {
    try {
      const res = await fetch('/api/v1/master/divisi');
      if (!res.ok) return [];
      const json = await safeParseJson<{ success?: boolean; data?: MasterDivisi[] }>(res);
      return Array.isArray(json?.data) ? json.data : [];
    } catch {
      return [];
    }
  }, []);

  const fetchJabatanFallback = React.useCallback(async (): Promise<MasterJabatan[]> => {
    try {
      const res = await fetch('/api/v1/master/jabatan');
      if (!res.ok) return [];
      const json = await safeParseJson<{ success?: boolean; data?: MasterJabatan[] }>(res);
      return Array.isArray(json?.data) ? json.data : [];
    } catch {
      return [];
    }
  }, []);

  const { data: realtimeJabatan } = useFirestoreRealtime<MasterJabatan>('jabatan', fetchJabatanFallback);
  const { data: realtimeDivisi } = useFirestoreRealtime<MasterDivisi>('divisi', fetchDivisiFallback);

  useEffect(() => {
    if (realtimeJabatan && realtimeJabatan.length > 0) {
      setMasterJabatanList(realtimeJabatan);
    }
  }, [realtimeJabatan]);

  useEffect(() => {
    if (realtimeDivisi && realtimeDivisi.length > 0) {
      setMasterDivisiList(realtimeDivisi);
    }
  }, [realtimeDivisi]);

  // Filters for Daftar Petugas
  const [searchPetugas, setSearchPetugas] = useState<string>('');
  const [filterJabatan, setFilterJabatan] = useState<string>('Semua');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');

  // Date & Filters for Rekap Absensi & Riwayat Absensi (WIB / Asia/Jakarta)
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [selectedTanggal, setSelectedTanggal] = useState<string>(todayStr);
  const [searchRiwayat, setSearchRiwayat] = useState<string>('');
  const [filterRiwayatBulan, setFilterRiwayatBulan] = useState<string>('Semua');

  // State Rekap Absensi
  const [rekapAbsensi, setRekapAbsensi] = useState<RekapAbsensiHarian | null>(null);
  const [loadingAbsensi, setLoadingAbsensi] = useState<boolean>(false);
  const [gpsRekapList, setGpsRekapList] = useState<AbsensiWajahRekapItem[]>([]);
  const [gpsRekapFilter, setGpsRekapFilter] = useState<'Semua' | 'MASUK' | 'PULANG' | 'IZIN'>('Semua');
  const [loadingGpsRekap, setLoadingGpsRekap] = useState<boolean>(false);
  const [gpsPhotoPreview, setGpsPhotoPreview] = useState<{
    namaPetugas: string;
    idPetugas: string;
    tanggal: string;
    jamAbsen: string;
    jenisAbsen: 'MASUK' | 'PULANG' | 'IZIN';
    fotoWajah: string;
    latitude: number;
    longitude: number;
    jarakMeter: number;
    statusLokasi?: string;
    kategoriIzin?: KategoriIzinPetugas | null;
    keteranganIzin?: string | null;
  } | null>(null);
  const [filterAbsensiStatus, setFilterAbsensiStatus] = useState<string>('Semua');
  const [searchAbsensi, setSearchAbsensi] = useState<string>('');
  const [isModalPrintAbsensiOpen, setIsModalPrintAbsensiOpen] = useState<boolean>(false);
  const [isSavingAbsensi, setIsSavingAbsensi] = useState<boolean>(false);

  // Modal Tambah/Edit Karyawan ke Rekap Absensi Harian
  const [isModalAddAbsensiPetugasOpen, setIsModalAddAbsensiPetugasOpen] = useState<boolean>(false);
  const [addAbsensiMode, setAddAbsensiMode] = useState<'existing' | 'manual'>('existing');
  const [addAbsensiSearch, setAddAbsensiSearch] = useState<string>('');
  const [selectedMissingPetugasIds, setSelectedMissingPetugasIds] = useState<string[]>([]);
  const [addAbsensiDefaultStatus, setAddAbsensiDefaultStatus] = useState<StatusAbsensi>('Hadir');
  const [isAddingManualToAbsensi, setIsAddingManualToAbsensi] = useState<boolean>(false);
  const [manualAbsensiForm, setManualAbsensiForm] = useState<{
    nama: string;
    jabatan: string;
    besaranGaji: number;
    statusAbsensi: StatusAbsensi;
    jamMasuk: string;
    jamKeluar: string;
    keterangan: string;
    simpanKeMaster: boolean;
  }>({
    nama: '',
    jabatan: '',
    besaranGaji: 120000,
    statusAbsensi: 'Hadir',
    jamMasuk: '07:00',
    jamKeluar: '15:00',
    keterangan: '',
    simpanKeMaster: true
  });
  const [editingAbsensiRow, setEditingAbsensiRow] = useState<AbsensiPetugasItem | null>(null);

  // Modals Daftar Petugas
  const [isModalPetugasOpen, setIsModalPetugasOpen] = useState<boolean>(false);
  const [editingPetugas, setEditingPetugas] = useState<Partial<Petugas> | null>(null);
  const [isPetugasEditMode, setIsPetugasEditMode] = useState<boolean>(false);
  const [isSavingPetugas, setIsSavingPetugas] = useState<boolean>(false);
  const [petugasFormError, setPetugasFormError] = useState<string | null>(null);
  const [isResequencing, setIsResequencing] = useState<boolean>(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  // Bulk / Batch Input Modal (supports adding 10, 20, 50+ officers quickly)
  const [isModalBatchPetugasOpen, setIsModalBatchPetugasOpen] = useState<boolean>(false);
  const [batchMode, setBatchMode] = useState<'rows' | 'paste'>('rows');
  const [batchDefaultJabatan, setBatchDefaultJabatan] = useState<string>('Asisten Juru Masak');
  const [batchDefaultGaji, setBatchDefaultGaji] = useState<number>(120000);
  const [batchRows, setBatchRows] = useState<Array<{ nama: string; jabatan: string; besaranGaji: number; alamat: string; telepon: string }>>([]);
  const [batchPasteText, setBatchPasteText] = useState<string>('');
  const [isSavingBatch, setIsSavingBatch] = useState<boolean>(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const [isModalPrintDaftarOpen, setIsModalPrintDaftarOpen] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Confirmation Modal State (replaces native window.confirm for iframe compatibility)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  const fetchGpsRekap = async (date: string) => {
    setLoadingGpsRekap(true);
    try {
      const res = await fetch(`/api/absensi-petugas/rekap?tanggal=${encodeURIComponent(date)}`, {
        headers: getAuthHeaders()
      });
      const json = await safeParseJson<{ success?: boolean; data?: AbsensiWajahRekapItem[] }>(res);
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setGpsRekapList(json.data);
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setLoadingGpsRekap(false);
    }
  };

  const fetchAbsensi = async (date: string) => {
    setLoadingAbsensi(true);
    try {
      const [resAbsensi] = await Promise.all([
        fetch(`/api/petugas/absensi?tanggal=${encodeURIComponent(date)}`),
        fetchGpsRekap(date)
      ]);
      const data = await safeParseJson<{ success?: boolean; data?: RekapAbsensiHarian }>(resAbsensi);
      if (data?.success && data.data) {
        setRekapAbsensi(data.data);
      }
    } catch (err) {
      console.error('Failed to load absensi:', err);
    } finally {
      setLoadingAbsensi(false);
    }
  };

  const fetchRiwayatAbsensi = async () => {
    try {
      const res = await fetch('/api/petugas/absensi/riwayat');
      const data = await safeParseJson(res);
      if (data?.success && Array.isArray(data.data)) {
        setRiwayatAbsensiList(data.data);
      }
    } catch (err) {
      console.error('Failed to load riwayat absensi:', err);
    }
  };

  // Fetch Petugas, Absensi, Riwayat & Master Divisi/Jabatan
  const fetchData = async (options?: { silent?: boolean }) => {
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const [resPetugasRaw, resRiwayatRaw, resAbsensiRaw, resGpsRekapRaw, resJabatanRaw, resDivisiRaw] = await Promise.all([
        fetch('/api/petugas'),
        fetch('/api/petugas/absensi/riwayat'),
        fetch(`/api/petugas/absensi?tanggal=${selectedTanggal}`),
        fetch(`/api/absensi-petugas/rekap?tanggal=${encodeURIComponent(selectedTanggal)}`, {
          headers: getAuthHeaders()
        }).catch(() => null),
        fetch('/api/v1/master/jabatan').catch(() => null),
        fetch('/api/v1/master/divisi').catch(() => null)
      ]);

      const [resPetugas, resRiwayat, resAbsensi, resGpsRekap, resJabatan, resDivisi] = await Promise.all([
        safeParseJson(resPetugasRaw),
        safeParseJson(resRiwayatRaw),
        safeParseJson(resAbsensiRaw),
        resGpsRekapRaw ? safeParseJson<{ success?: boolean; data?: AbsensiWajahRekapItem[] }>(resGpsRekapRaw) : Promise.resolve(null),
        resJabatanRaw ? safeParseJson(resJabatanRaw) : Promise.resolve(null),
        resDivisiRaw ? safeParseJson(resDivisiRaw) : Promise.resolve(null)
      ]);

      if (resPetugas?.success) {
        setPetugasList(sortPetugasByNomor(resPetugas.data || []));
      }
      if (resRiwayat?.success && Array.isArray(resRiwayat.data)) {
        setRiwayatAbsensiList(resRiwayat.data);
      }
      if (resAbsensi?.success && resAbsensi.data) {
        setRekapAbsensi(resAbsensi.data);
      }
      if (resGpsRekap?.success && Array.isArray(resGpsRekap.data)) {
        setGpsRekapList(resGpsRekap.data);
      }
      if (resJabatan?.success && Array.isArray(resJabatan.data)) {
        setMasterJabatanList(resJabatan.data);
      }
      if (resDivisi?.success && Array.isArray(resDivisi.data)) {
        setMasterDivisiList(resDivisi.data);
      }
    } catch (err) {
      console.error('Failed to load petugas/absensi data:', err);
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchAbsensi(selectedTanggal);
  }, [selectedTanggal]);

  useEffect(() => {
    const onFaceScanUpdated = (ev: Event) => {
      const targetDate = (ev as CustomEvent<{ tanggal?: string }>).detail?.tanggal;
      if (!targetDate || targetDate === selectedTanggal) {
        void fetchAbsensi(selectedTanggal);
      }
    };
    window.addEventListener('sppg-absensi-wajah-updated', onFaceScanUpdated);
    return () => {
      window.removeEventListener('sppg-absensi-wajah-updated', onFaceScanUpdated);
    };
  }, [selectedTanggal]);

  // Notification helper
  const showNotif = (type: 'success' | 'error', text: string) => {
    setActionMessage({ type, text });
    setTimeout(() => setActionMessage(null), 4000);
  };

  const masterBendaharaName = useMemo(
    () => resolvePengawasKeuanganName(masterDivisiList, 'Muhammad Fadil, S. Akun'),
    [masterDivisiList]
  );

  const masterKepalaSppgName = useMemo(
    () => resolveKepalaSppgName(masterDivisiList, 'Sri Rohayu, S. Pd'),
    [masterDivisiList]
  );

  const masterDivisiOptions = useMemo(
    () => buildMasterDivisiJabatanOptions(masterDivisiList, masterJabatanList),
    [masterDivisiList, masterJabatanList]
  );

  // Preset Daftar Jabatan fallback jika master database kosong
  const presetJabatan = [
    'Head Chef',
    'Divisi Persiapan',
    'Divisi Pengolahan',
    'Divisi Pemorsian',
    'Divisi Distribusi',
    'Divisi Cuci Ompreng',
    'Asisten Lapangan'
  ];

  // Gabungkan opsi Jenis Jabatan dari Master Jabatan (utama) + Master Divisi + jabatan aktif petugas (bebas duplikat)
  const availableJabatanList = useMemo(() => {
    const map = new Map<string, string>();
    const addName = (raw?: string) => {
      const trimmed = (raw || '').trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!map.has(key)) map.set(key, trimmed);
    };
    if (masterJabatanList.length > 0) {
      masterJabatanList.forEach(j => addName(j.nama));
    }
    if (masterDivisiOptions.length > 0) {
      masterDivisiOptions.forEach(opt => addName(opt.jabatan));
    }
    if (map.size === 0) {
      presetJabatan.forEach(addName);
    }
    petugasList.forEach(p => {
      const resolved = resolveJabatanAndDivisiFromMaster({
        rawJabatan: p.jabatan,
        rawDivisi: p.divisi,
        rawKodeDivisi: p.kodeDivisi,
        divisiList: masterDivisiList,
        jabatanList: masterJabatanList
      });
      addName(resolved.jabatan);
    });
    return Array.from(map.values());
  }, [masterDivisiOptions, masterDivisiList, masterJabatanList, petugasList]);

  const syncedPetugasList = useMemo(() => {
    return petugasList.map(p => {
      const resolved = resolveJabatanAndDivisiFromMaster({
        rawJabatan: p.jabatan,
        rawDivisi: p.divisi,
        rawKodeDivisi: p.kodeDivisi,
        divisiList: masterDivisiList,
        jabatanList: masterJabatanList
      });
      return {
        ...p,
        jabatan: resolved.jabatan,
        divisi: resolved.divisi,
        kodeDivisi: resolved.kodeDivisi
      };
    });
  }, [petugasList, masterDivisiList, masterJabatanList]);

  const compareNomorPetugas = (aNomor?: string, bNomor?: string): number => {
    const aStr = String(aNomor || '').trim();
    const bStr = String(bNomor || '').trim();
    const aMatch = aStr.match(/\d+/);
    const bMatch = bStr.match(/\d+/);
    const aNum = aMatch ? parseInt(aMatch[0], 10) : Number.MAX_SAFE_INTEGER;
    const bNum = bMatch ? parseInt(bMatch[0], 10) : Number.MAX_SAFE_INTEGER;
    if (aNum !== bNum) return aNum - bNum;
    return aStr.localeCompare(bStr, 'id', { numeric: true, sensitivity: 'base' });
  };

  const sortPetugasByNomor = (list: Petugas[]): Petugas[] => {
    return [...list].sort((a, b) => {
      const cmp = compareNomorPetugas(a.nomor, b.nomor);
      if (cmp !== 0) return cmp;
      return String(a.createdAt || a.id).localeCompare(String(b.createdAt || b.id));
    });
  };

  // ==========================================
  // DAFTAR PETUGAS LOGIC
  // ==========================================
  const filteredPetugas = useMemo(() => {
    return sortPetugasByNomor(
      syncedPetugasList.filter(p => {
        const qLower = searchPetugas.toLowerCase();
        const matchSearch =
          p.nama.toLowerCase().includes(qLower) ||
          p.nomor.toLowerCase().includes(qLower) ||
          (p.idPetugas || '').toLowerCase().includes(qLower) ||
          p.jabatan.toLowerCase().includes(qLower) ||
          (p.divisi || '').toLowerCase().includes(qLower) ||
          (p.kodeDivisi || '').toLowerCase().includes(qLower) ||
          p.alamat.toLowerCase().includes(qLower);
        const matchJabatan =
          filterJabatan === 'Semua' || p.jabatan.toLowerCase() === filterJabatan.toLowerCase();
        const matchStatus = filterStatus === 'Semua' || p.status === filterStatus;
        return matchSearch && matchJabatan && matchStatus;
      })
    );
  }, [syncedPetugasList, searchPetugas, filterJabatan, filterStatus]);

  const handleCopyPetugasId = async (code?: string) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) {
      showNotif('error', 'ID Petugas belum tersedia.');
      return;
    }
    try {
      await navigator.clipboard.writeText(clean);
      showNotif('success', `ID Petugas ${clean} berhasil disalin ke clipboard.`);
    } catch {
      showNotif('error', `Gagal menyalin otomatis. ID Petugas: ${clean}`);
    }
  };

  const handleRegeneratePetugasId = async (petugas: Petugas) => {
    if (!petugas?.id || regeneratingId) return;
    setRegeneratingId(petugas.id);
    try {
      const res = await fetch(`/api/petugas/${encodeURIComponent(petugas.id)}/regenerate-id`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await safeParseJson<{
        success?: boolean;
        message?: string;
        data?: Petugas;
        allData?: Petugas[];
      }>(res);
      if (res.ok && data?.success) {
        if (Array.isArray(data.allData)) {
          setPetugasList(sortPetugasByNomor(data.allData));
        } else if (data.data) {
          setPetugasList(prev => prev.map(p => (p.id === data.data!.id ? data.data! : p)));
        }
        if (editingPetugas && editingPetugas.id === petugas.id && data.data) {
          setEditingPetugas({ ...editingPetugas, idPetugas: data.data.idPetugas });
        }
        showNotif('success', data.message || `ID Petugas ${petugas.nama} berhasil diacak ulang.`);
      } else {
        showNotif('error', data?.message || `Gagal mengacak ulang ID Petugas (HTTP ${res.status}).`);
      }
    } catch (err: any) {
      showNotif('error', err?.message || 'Gagal mengacak ulang ID Petugas.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleResequenceNomorPetugas = async () => {
    if (isResequencing || petugasList.length === 0) return;
    setIsResequencing(true);
    try {
      const res = await fetch('/api/petugas/resequence', { method: 'POST' });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setPetugasList(sortPetugasByNomor(data.data));
        showNotif('success', data.message || 'Nomer urut petugas berhasil diurutkan mulai dari 01');
        void fetchData();
      } else {
        showNotif('error', data.message || 'Gagal mengurutkan nomer urut petugas');
      }
    } catch (err: any) {
      showNotif('error', err?.message || 'Gagal mengurutkan nomer urut petugas');
    } finally {
      setIsResequencing(false);
    }
  };

  // Statistik Petugas
  const statsPetugas = useMemo(() => {
    const total = petugasList.length;
    const aktif = petugasList.filter(p => p.status === 'Aktif').length;
    const totalGajiHarian = petugasList
      .filter(p => p.status === 'Aktif')
      .reduce((sum, p) => sum + (p.besaranGaji || 0), 0);
    const rataGajiHarian = aktif > 0 ? Math.round(totalGajiHarian / aktif) : 0;
    return { total, aktif, totalGajiHarian, rataGajiHarian };
  }, [petugasList]);

  const computeNextNomorPetugas = (list: Petugas[]): string => {
    const maxNomor = list.reduce((max, p) => {
      const m = String(p.nomor || '').match(/\d+/);
      const n = m ? parseInt(m[0], 10) : 0;
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    const nextNum = Math.max(maxNomor + 1, list.length + 1);
    return String(nextNum).padStart(2, '0');
  };

  // Open Modal Petugas for Add/Edit
  const handleOpenPetugasModal = (petugas?: Petugas) => {
    setPetugasFormError(null);
    if (petugas) {
      const matchedOpt = availableJabatanList.find(
        j => j.toLowerCase() === (petugas.jabatan || '').trim().toLowerCase()
      );
      setCustomJabatanInput(Boolean(petugas.jabatan) && !matchedOpt && availableJabatanList.length > 0);
      setIsPetugasEditMode(true);
      setEditingPetugas({
        ...petugas,
        jabatan: matchedOpt || petugas.jabatan
      });
    } else {
      setCustomJabatanInput(false);
      setIsPetugasEditMode(false);
      const formattedNum = computeNextNomorPetugas(petugasList);
      setEditingPetugas({
        nomor: formattedNum,
        nama: '',
        jabatan: availableJabatanList[0] || 'Asisten Juru Masak',
        alamat: '',
        besaranGaji: 120000,
        telepon: '',
        status: 'Aktif',
        tanggalMulai: todayStr,
        nomorRekening: '-',
        namaBank: 'Tunai',
        keterangan: ''
      });
    }
    setIsModalPetugasOpen(true);
  };

  // Save Petugas (Single Add / Edit)
  const handleSavePetugas = async (e: React.FormEvent, keepOpenForNext = false) => {
    e.preventDefault();
    if (isSavingPetugas) return;

    const cleanNama = (editingPetugas?.nama || '').trim();
    const cleanJabatan = (editingPetugas?.jabatan || '').trim();
    const gajiNum = Number(editingPetugas?.besaranGaji ?? 0);

    if (!editingPetugas || !cleanNama) {
      const msg = 'Nama Lengkap Petugas wajib diisi.';
      setPetugasFormError(msg);
      showNotif('error', msg);
      return;
    }
    if (!cleanJabatan) {
      const msg = 'Jabatan / Unit Kerja petugas wajib diisi atau dipilih.';
      setPetugasFormError(msg);
      showNotif('error', msg);
      return;
    }
    if (!Number.isFinite(gajiNum) || gajiNum < 0) {
      const msg = 'Besaran gaji harian harus berupa angka valid (>= 0).';
      setPetugasFormError(msg);
      showNotif('error', msg);
      return;
    }

    setPetugasFormError(null);
    setIsSavingPetugas(true);
    try {
      const isEdit = isPetugasEditMode && Boolean(editingPetugas.id);
      const cleanNomor = (editingPetugas.nomor || '').trim() || computeNextNomorPetugas(petugasList);
      const cleanAlamat = (editingPetugas.alamat || '').trim() || '-';

      const resolvedJabDiv = resolveJabatanAndDivisiFromMaster({
        rawJabatan: cleanJabatan,
        divisiList: masterDivisiList,
        jabatanList: masterJabatanList
      });

      const payload: Record<string, any> = {
        ...editingPetugas,
        nomor: cleanNomor,
        nama: cleanNama,
        jabatan: resolvedJabDiv.jabatan || cleanJabatan,
        divisi: resolvedJabDiv.divisi,
        kodeDivisi: resolvedJabDiv.kodeDivisi,
        alamat: cleanAlamat,
        besaranGaji: gajiNum
      };
      if (!isEdit) {
        delete payload.id;
        payload._mode = 'create';
      }

      const endpoint = isEdit ? `/api/petugas/${encodeURIComponent(String(editingPetugas.id))}` : '/api/petugas';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await safeParseJson(res);
      if (res.ok && data?.success) {
        let latestList: Petugas[] = [];
        if (Array.isArray(data.allData)) {
          latestList = sortPetugasByNomor(data.allData);
          setPetugasList(latestList);
        } else if (data.data) {
          const savedPetugas: Petugas = data.data;
          setPetugasList(prev => {
            const exists = prev.some(p => p.id === savedPetugas.id);
            latestList = sortPetugasByNomor(
              exists
                ? prev.map(p => (p.id === savedPetugas.id ? savedPetugas : p))
                : [...prev, savedPetugas]
            );
            return latestList;
          });
        }

        if (!isEdit) {
          // Ensure newly created item is immediately visible even if filter was previously narrowed
          if (searchPetugas) setSearchPetugas('');
          if (filterJabatan !== 'Semua' && filterJabatan !== cleanJabatan) setFilterJabatan('Semua');
          if (filterStatus !== 'Semua' && filterStatus !== (editingPetugas.status || 'Aktif')) setFilterStatus('Semua');
        }

        showNotif(
          'success',
          isEdit
            ? 'Data petugas berhasil diperbarui'
            : `Petugas #${data.data?.nomor || cleanNomor} (${cleanNama}) berhasil ditambahkan (Total: ${data.total ?? latestList.length} petugas)`
        );

        if (keepOpenForNext && !isEdit) {
          setCustomJabatanInput(false);
          const nextNum = computeNextNomorPetugas(latestList.length > 0 ? latestList : petugasList);
          setEditingPetugas({
            nomor: nextNum,
            nama: '',
            jabatan: cleanJabatan || availableJabatanList[0] || 'Asisten Juru Masak',
            alamat: '',
            besaranGaji: gajiNum || 120000,
            telepon: '',
            status: 'Aktif',
            tanggalMulai: todayStr,
            nomorRekening: '-',
            namaBank: 'Tunai',
            keterangan: ''
          });
        } else {
          setIsModalPetugasOpen(false);
          setEditingPetugas(null);
          setIsPetugasEditMode(false);
        }
        void fetchAbsensi(selectedTanggal);
        void fetchData({ silent: true });
      } else {
        const errMsg = data?.message || `Gagal menyimpan petugas (HTTP ${res.status})`;
        setPetugasFormError(errMsg);
        showNotif('error', errMsg);
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Terjadi kesalahan sistem saat menyimpan data petugas';
      setPetugasFormError(errMsg);
      showNotif('error', errMsg);
    } finally {
      setIsSavingPetugas(false);
    }
  };

  // Batch / Bulk Add Handlers (supports adding up to 50+ officers effortlessly)
  const createEmptyBatchRow = (jabatanDefault: string, gajiDefault: number) => ({
    nama: '',
    jabatan: jabatanDefault,
    besaranGaji: gajiDefault,
    alamat: '',
    telepon: ''
  });

  const handleOpenBatchModal = () => {
    const defJab = availableJabatanList[0] || 'Asisten Juru Masak';
    const defGaji = 120000;
    setBatchDefaultJabatan(defJab);
    setBatchDefaultGaji(defGaji);
    setBatchMode('rows');
    setBatchError(null);
    setBatchPasteText('');
    setBatchRows(Array.from({ length: 10 }, () => createEmptyBatchRow(defJab, defGaji)));
    setIsModalBatchPetugasOpen(true);
  };

  const handleAddBatchRows = (count: number) => {
    setBatchRows(prev => [
      ...prev,
      ...Array.from({ length: count }, () => createEmptyBatchRow(batchDefaultJabatan, batchDefaultGaji))
    ]);
  };

  const parsedPasteItems = useMemo(() => {
    if (!batchPasteText.trim()) return [];
    return batchPasteText
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const parts = line.includes('\t')
          ? line.split('\t')
          : line.includes('|')
          ? line.split('|')
          : [line];
        const nama = (parts[0] || '').trim();
        const jabatan = (parts[1] || '').trim() || batchDefaultJabatan;
        const gajiRaw = (parts[2] || '').replace(/[^\d]/g, '');
        const besaranGaji = gajiRaw ? Number(gajiRaw) : batchDefaultGaji;
        const alamat = (parts[3] || '').trim() || '-';
        const telepon = (parts[4] || '').trim();
        return { nama, jabatan, besaranGaji, alamat, telepon };
      })
      .filter(item => item.nama.length > 0);
  }, [batchPasteText, batchDefaultJabatan, batchDefaultGaji]);

  const handleSaveBatchPetugas = async () => {
    if (isSavingBatch) return;
    const itemsToSave =
      batchMode === 'paste'
        ? parsedPasteItems
        : batchRows
            .map(r => ({
              nama: r.nama.trim(),
              jabatan: (r.jabatan || batchDefaultJabatan).trim() || 'Staf Operasional',
              besaranGaji: Math.max(0, Number(r.besaranGaji ?? batchDefaultGaji) || 0),
              alamat: r.alamat.trim() || '-',
              telepon: r.telepon.trim()
            }))
            .filter(r => r.nama.length > 0);

    if (itemsToSave.length === 0) {
      const msg =
        batchMode === 'paste'
          ? 'Tempel minimal 1 nama petugas di kotak teks.'
          : 'Isi minimal 1 Nama Lengkap Petugas di baris tabel.';
      setBatchError(msg);
      showNotif('error', msg);
      return;
    }

    setBatchError(null);
    setIsSavingBatch(true);
    try {
      const res = await fetch('/api/petugas/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToSave })
      });
      const data = await safeParseJson(res);
      if (res.ok && data?.success) {
        if (Array.isArray(data.allData)) {
          setPetugasList(sortPetugasByNomor(data.allData));
        } else if (Array.isArray(data.data)) {
          setPetugasList(prev => sortPetugasByNomor([...prev, ...data.data]));
        }
        setSearchPetugas('');
        setFilterJabatan('Semua');
        setFilterStatus('Semua');
        setIsModalBatchPetugasOpen(false);
        showNotif('success', data.message || `Berhasil menambahkan ${itemsToSave.length} petugas baru`);
        void fetchAbsensi(selectedTanggal);
        void fetchData({ silent: true });
      } else {
        const errMsg = data?.message || `Gagal menyimpan data massal (HTTP ${res.status})`;
        setBatchError(errMsg);
        showNotif('error', errMsg);
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Terjadi kesalahan saat menyimpan data massal';
      setBatchError(errMsg);
      showNotif('error', errMsg);
    } finally {
      setIsSavingBatch(false);
    }
  };

  // Delete Petugas
  const handleDeletePetugas = (petugas: Petugas) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Data Petugas',
      message: `Apakah Anda yakin ingin menghapus petugas "${petugas.nama}" (${petugas.jabatan})? Seluruh riwayat data terkait petugas ini akan dihapus.`,
      confirmText: 'Ya, Hapus Petugas',
      cancelText: 'Batal',
      danger: true,
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/petugas/${petugas.id}`, { method: 'DELETE' });
          const data = await safeParseJson(res);
          if (res.ok && data?.success) {
            showNotif('success', 'Petugas berhasil dihapus');
            setIsModalPetugasOpen(false);
            setEditingPetugas(null);
            if (Array.isArray(data.allData)) {
              setPetugasList(sortPetugasByNomor(data.allData));
            }
            void fetchAbsensi(selectedTanggal);
            void fetchData({ silent: true });
          } else {
            showNotif('error', data?.message || `Gagal menghapus (HTTP ${res.status})`);
          }
        } catch (err: any) {
          showNotif('error', err.message || 'Gagal menghapus');
        }
      }
    });
  };

  // ==========================================
  // REKAP ABSENSI HARIAN LOGIC
  // ==========================================
  const filteredAbsensiItems = useMemo(() => {
    if (!rekapAbsensi || !rekapAbsensi.items) return [];
    return rekapAbsensi.items.filter(item => {
      const matchSearch =
        item.namaPetugas.toLowerCase().includes(searchAbsensi.toLowerCase()) ||
        item.nomorPetugas.toLowerCase().includes(searchAbsensi.toLowerCase()) ||
        item.jabatan.toLowerCase().includes(searchAbsensi.toLowerCase());

      let matchFilter = true;
      if (filterAbsensiStatus === 'Masuk') {
        matchFilter = item.statusAbsensi === 'Hadir' || item.statusAbsensi === 'Setengah Hari';
      } else if (filterAbsensiStatus === 'Tidak Masuk') {
        matchFilter = item.statusAbsensi === 'Sakit' || item.statusAbsensi === 'Izin' || item.statusAbsensi === 'Alpha';
      } else if (filterAbsensiStatus !== 'Semua') {
        matchFilter = item.statusAbsensi === filterAbsensiStatus;
      }
      return matchSearch && matchFilter;
    });
  }, [rekapAbsensi, searchAbsensi, filterAbsensiStatus]);

  const totalUpahHadir = useMemo(() => {
    if (!rekapAbsensi || !rekapAbsensi.items) return 0;
    return rekapAbsensi.items.reduce((sum, item) => {
      const tarif = item.besaranGaji || 0;
      return sum + Math.round(item.kehadiranHari * tarif);
    }, 0);
  }, [rekapAbsensi]);

  const handleUpdateAbsensiItem = (petugasId: string, updates: Partial<AbsensiPetugasItem>) => {
    if (!rekapAbsensi) return;
    const newItems = rekapAbsensi.items.map(item => {
      if (item.petugasId !== petugasId) return item;
      const updated = { ...item, ...updates };
      if (updates.statusAbsensi) {
        if (updates.statusAbsensi === 'Hadir' || updates.statusAbsensi === 'Setengah Hari') {
          updated.kehadiranHari = updates.statusAbsensi === 'Hadir' ? 1 : 0.5;
          const prevSched = getDefaultJamKerjaByJabatan(item.jabatan, item.statusAbsensi);
          const nextSched = getDefaultJamKerjaByJabatan(item.jabatan, updates.statusAbsensi);
          const usesDefaultOrLegacy = isLegacyDefaultJamKerja(item.jamMasuk, item.jamKeluar);

          if (usesDefaultOrLegacy || item.jamMasuk === prevSched.jamMasuk) {
            updated.jamMasuk = nextSched.jamMasuk;
          }
          if (usesDefaultOrLegacy || item.jamKeluar === prevSched.jamKeluar) {
            updated.jamKeluar = nextSched.jamKeluar;
          }
        } else {
          updated.kehadiranHari = 0;
          updated.jamMasuk = '-';
          updated.jamKeluar = '-';
        }
      }
      return updated;
    });

    const totalHadir = newItems.filter(i => i.statusAbsensi === 'Hadir').length;
    const totalSetengahHari = newItems.filter(i => i.statusAbsensi === 'Setengah Hari').length;
    const totalSakit = newItems.filter(i => i.statusAbsensi === 'Sakit').length;
    const totalIzin = newItems.filter(i => i.statusAbsensi === 'Izin').length;
    const totalAlpha = newItems.filter(i => i.statusAbsensi === 'Alpha').length;

    setRekapAbsensi({
      ...rekapAbsensi,
      items: newItems,
      totalPetugas: newItems.length,
      totalHadir,
      totalSetengahHari,
      totalSakit,
      totalIzin,
      totalAlpha,
      totalMasuk: totalHadir + totalSetengahHari,
      totalTidakMasuk: totalSakit + totalIzin + totalAlpha
    });
  };

  const handleMarkAllAbsensi = (status: StatusAbsensi) => {
    const baseRekap: RekapAbsensiHarian = rekapAbsensi || {
      id: `ABS-${selectedTanggal.replace(/-/g, '')}`,
      tanggal: selectedTanggal,
      hariTanggalFormatted: formatHariTanggalIndo(selectedTanggal),
      totalPetugas: 0,
      totalHadir: 0,
      totalSetengahHari: 0,
      totalSakit: 0,
      totalIzin: 0,
      totalAlpha: 0,
      totalMasuk: 0,
      totalTidakMasuk: 0,
      statusRekap: 'Draft',
      items: [],
      catatan: 'Rekap absensi staf operasional SPPG',
      disinkronkanKeSlipGaji: false
    };

    const activeStaff = sortPetugasByNomor(
      syncedPetugasList.filter(p => p.status === 'Aktif')
    );

    const updatedExistingItems: AbsensiPetugasItem[] = (baseRekap.items || []).map(item => {
      const sched = getDefaultJamKerjaByJabatan(item.jabatan, status);
      const isFromFaceScan =
        status === 'Hadir' && String(item.keterangan || '').includes('Scan Wajah');
      return {
        ...item,
        statusAbsensi: status,
        kehadiranHari: status === 'Hadir' ? 1 : status === 'Setengah Hari' ? 0.5 : 0,
        jamMasuk: isFromFaceScan && item.jamMasuk && item.jamMasuk !== '-' ? item.jamMasuk : sched.jamMasuk,
        jamKeluar: isFromFaceScan && item.jamKeluar && item.jamKeluar !== '-' ? item.jamKeluar : sched.jamKeluar,
        keterangan: isFromFaceScan ? item.keterangan : status === 'Hadir' ? '-' : item.keterangan
      };
    });

    const existingIds = new Set(updatedExistingItems.map(i => i.petugasId));
    const existingNames = new Set(
      updatedExistingItems.map(i => i.namaPetugas.trim().toLowerCase())
    );

    const addedActiveItems: AbsensiPetugasItem[] = activeStaff
      .filter(p => !existingIds.has(p.id) && !existingNames.has(p.nama.trim().toLowerCase()))
      .map(p => {
        const sched = getDefaultJamKerjaByJabatan(p.jabatan, status);
        return {
          petugasId: p.id,
          nomorPetugas: p.nomor || '-',
          namaPetugas: p.nama,
          jabatan: p.jabatan,
          besaranGaji: p.besaranGaji || 0,
          statusAbsensi: status,
          kehadiranHari: status === 'Hadir' ? 1 : status === 'Setengah Hari' ? 0.5 : 0,
          jamMasuk: sched.jamMasuk,
          jamKeluar: sched.jamKeluar,
          keterangan: '-'
        };
      });

    const newItems = [...updatedExistingItems, ...addedActiveItems].sort((a, b) =>
      compareNomorPetugas(a.nomorPetugas, b.nomorPetugas)
    );

    if (newItems.length === 0) {
      showNotif('error', 'Belum ada petugas aktif di Daftar Petugas.');
      return;
    }

    const totalHadir = newItems.filter(i => i.statusAbsensi === 'Hadir').length;
    const totalSetengahHari = newItems.filter(i => i.statusAbsensi === 'Setengah Hari').length;
    const totalSakit = newItems.filter(i => i.statusAbsensi === 'Sakit').length;
    const totalIzin = newItems.filter(i => i.statusAbsensi === 'Izin').length;
    const totalAlpha = newItems.filter(i => i.statusAbsensi === 'Alpha').length;

    setRekapAbsensi({
      ...baseRekap,
      items: newItems,
      totalPetugas: newItems.length,
      totalHadir,
      totalSetengahHari,
      totalSakit,
      totalIzin,
      totalAlpha,
      totalMasuk: totalHadir + totalSetengahHari,
      totalTidakMasuk: totalSakit + totalIzin + totalAlpha
    });

    showNotif(
      'success',
      `Seluruh ${newItems.length} petugas aktif otomatis terisi & ditandai ${status}. Klik "Simpan Absensi" untuk menyimpan ke Riwayat & Akuntan.`
    );
  };

  const handleApplyDivisiJamKerjaAll = () => {
    if (!rekapAbsensi) return;
    const newItems = rekapAbsensi.items.map(item => {
      const sched = getDefaultJamKerjaByJabatan(item.jabatan, item.statusAbsensi);
      return {
        ...item,
        jamMasuk: sched.jamMasuk,
        jamKeluar: sched.jamKeluar
      };
    });
    setRekapAbsensi({
      ...rekapAbsensi,
      items: newItems
    });
    showNotif('success', 'Jam kerja seluruh petugas berhasil disesuaikan otomatis sesuai divisi masing-masing');
  };

  const recomputeRekapAbsensiSummary = (items: AbsensiPetugasItem[]): Partial<RekapAbsensiHarian> => {
    const totalHadir = items.filter(i => i.statusAbsensi === 'Hadir').length;
    const totalSetengahHari = items.filter(i => i.statusAbsensi === 'Setengah Hari').length;
    const totalSakit = items.filter(i => i.statusAbsensi === 'Sakit').length;
    const totalIzin = items.filter(i => i.statusAbsensi === 'Izin').length;
    const totalAlpha = items.filter(i => i.statusAbsensi === 'Alpha').length;
    return {
      items,
      totalPetugas: items.length,
      totalHadir,
      totalSetengahHari,
      totalSakit,
      totalIzin,
      totalAlpha,
      totalMasuk: totalHadir + totalSetengahHari,
      totalTidakMasuk: totalSakit + totalIzin + totalAlpha
    };
  };

  // Karyawan dari Master Daftar Petugas yang belum masuk ke daftar absensi tanggal terpilih
  const missingPetugasForAbsensi = useMemo(() => {
    const existingIds = new Set((rekapAbsensi?.items || []).map(i => i.petugasId));
    const existingNames = new Set(
      (rekapAbsensi?.items || []).map(i => i.namaPetugas.trim().toLowerCase())
    );
    return syncedPetugasList.filter(p => {
      const notInAbsensi = !existingIds.has(p.id) && !existingNames.has(p.nama.trim().toLowerCase());
      if (!notInAbsensi) return false;
      if (!addAbsensiSearch.trim()) return true;
      const q = addAbsensiSearch.toLowerCase();
      return (
        p.nama.toLowerCase().includes(q) ||
        (p.nomor || '').toLowerCase().includes(q) ||
        (p.jabatan || '').toLowerCase().includes(q)
      );
    });
  }, [syncedPetugasList, rekapAbsensi, addAbsensiSearch]);

  const handleOpenAddAbsensiPetugasModal = () => {
    const defaultJab = availableJabatanList[0] || 'Staf Operasional';
    const sched = getDefaultJamKerjaByJabatan(defaultJab, 'Hadir');
    setAddAbsensiMode(missingPetugasForAbsensi.length > 0 ? 'existing' : 'manual');
    setAddAbsensiSearch('');
    setSelectedMissingPetugasIds([]);
    setAddAbsensiDefaultStatus('Hadir');
    setManualAbsensiForm({
      nama: '',
      jabatan: defaultJab,
      besaranGaji: 120000,
      statusAbsensi: 'Hadir',
      jamMasuk: sched.jamMasuk,
      jamKeluar: sched.jamKeluar,
      keterangan: '-',
      simpanKeMaster: true
    });
    setIsModalAddAbsensiPetugasOpen(true);
  };

  const handleAddSelectedPetugasToAbsensi = (petugasToAdd: Petugas[]) => {
    if (!rekapAbsensi || petugasToAdd.length === 0) return;
    const status = addAbsensiDefaultStatus;
    const newAbsensiItems: AbsensiPetugasItem[] = petugasToAdd.map(p => {
      const sched = getDefaultJamKerjaByJabatan(p.jabatan, status);
      return {
        petugasId: p.id,
        nomorPetugas: p.nomor || '-',
        namaPetugas: p.nama,
        jabatan: p.jabatan,
        besaranGaji: p.besaranGaji || 0,
        statusAbsensi: status,
        kehadiranHari: status === 'Hadir' ? 1 : status === 'Setengah Hari' ? 0.5 : 0,
        jamMasuk: sched.jamMasuk,
        jamKeluar: sched.jamKeluar,
        keterangan: status === 'Hadir' ? '-' : 'Ditambahkan melalui Edit Absensi'
      };
    });

    const existingIds = new Set(rekapAbsensi.items.map(i => i.petugasId));
    const mergedItems = [
      ...rekapAbsensi.items,
      ...newAbsensiItems.filter(it => !existingIds.has(it.petugasId))
    ];
    setRekapAbsensi({
      ...rekapAbsensi,
      ...recomputeRekapAbsensiSummary(mergedItems)
    });
    setSelectedMissingPetugasIds([]);
    setIsModalAddAbsensiPetugasOpen(false);
    showNotif(
      'success',
      `${newAbsensiItems.length} karyawan ditambahkan ke absensi tanggal ${rekapAbsensi.tanggal}. Klik "Simpan Absensi" untuk memperbarui Riwayat, Gaji Harian, & Akuntan.`
    );
  };

  const handleSaveManualPetugasToAbsensi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rekapAbsensi || isAddingManualToAbsensi) return;

    const cleanNama = manualAbsensiForm.nama.trim();
    const cleanJabatan = manualAbsensiForm.jabatan.trim() || availableJabatanList[0] || 'Staf Operasional';
    const gajiNum = Math.max(0, Number(manualAbsensiForm.besaranGaji) || 0);

    if (!cleanNama) {
      showNotif('error', 'Nama karyawan wajib diisi.');
      return;
    }

    setIsAddingManualToAbsensi(true);
    try {
      const resolvedJabDiv = resolveJabatanAndDivisiFromMaster({
        rawJabatan: cleanJabatan,
        divisiList: masterDivisiList,
        jabatanList: masterJabatanList
      });

      let targetPetugasId = `PTG_ADHOC_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      let targetNomor = computeNextNomorPetugas(petugasList);
      let finalJabatan = resolvedJabDiv.jabatan || cleanJabatan;

      if (manualAbsensiForm.simpanKeMaster) {
        const res = await fetch('/api/petugas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            _mode: 'create',
            nomor: targetNomor,
            nama: cleanNama,
            jabatan: finalJabatan,
            divisi: resolvedJabDiv.divisi,
            kodeDivisi: resolvedJabDiv.kodeDivisi,
            alamat: '-',
            besaranGaji: gajiNum,
            telepon: '',
            status: 'Aktif',
            tanggalMulai: rekapAbsensi.tanggal,
            nomorRekening: '-',
            namaBank: 'Tunai',
            keterangan: 'Ditambahkan dari Edit Rekap Absensi Harian'
          })
        });
        const data = await safeParseJson(res);
        if (res.ok && data?.success && data.data) {
          targetPetugasId = data.data.id;
          targetNomor = data.data.nomor || targetNomor;
          if (Array.isArray(data.allData)) {
            setPetugasList(sortPetugasByNomor(data.allData));
          }
        }
      }

      const status = manualAbsensiForm.statusAbsensi;
      const isMasuk = status === 'Hadir' || status === 'Setengah Hari';
      const newItem: AbsensiPetugasItem = {
        petugasId: targetPetugasId,
        nomorPetugas: targetNomor,
        namaPetugas: cleanNama,
        jabatan: finalJabatan,
        besaranGaji: gajiNum,
        statusAbsensi: status,
        kehadiranHari: status === 'Hadir' ? 1 : status === 'Setengah Hari' ? 0.5 : 0,
        jamMasuk: isMasuk ? manualAbsensiForm.jamMasuk || '07:00' : '-',
        jamKeluar: isMasuk ? manualAbsensiForm.jamKeluar || '15:00' : '-',
        keterangan: manualAbsensiForm.keterangan.trim() || '-'
      };

      const mergedItems = [...rekapAbsensi.items, newItem];
      setRekapAbsensi({
        ...rekapAbsensi,
        ...recomputeRekapAbsensiSummary(mergedItems)
      });
      setIsModalAddAbsensiPetugasOpen(false);
      showNotif(
        'success',
        `Karyawan "${cleanNama}" berhasil ditambahkan ke absensi. Klik "Simpan Absensi" untuk memperbarui Gaji Harian & Akuntan.`
      );
    } catch (err: any) {
      showNotif('error', err?.message || 'Gagal menambahkan karyawan ke absensi');
    } finally {
      setIsAddingManualToAbsensi(false);
    }
  };

  const handleSaveEditAbsensiRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rekapAbsensi || !editingAbsensiRow) return;
    const isMasuk =
      editingAbsensiRow.statusAbsensi === 'Hadir' ||
      editingAbsensiRow.statusAbsensi === 'Setengah Hari';
    const nextItems = rekapAbsensi.items.map(item =>
      item.petugasId === editingAbsensiRow.petugasId
        ? {
            ...editingAbsensiRow,
            namaPetugas: editingAbsensiRow.namaPetugas.trim() || item.namaPetugas,
            jabatan: editingAbsensiRow.jabatan.trim() || item.jabatan,
            besaranGaji: Math.max(0, Number(editingAbsensiRow.besaranGaji) || 0),
            kehadiranHari:
              editingAbsensiRow.statusAbsensi === 'Hadir'
                ? 1
                : editingAbsensiRow.statusAbsensi === 'Setengah Hari'
                ? 0.5
                : 0,
            jamMasuk: isMasuk ? editingAbsensiRow.jamMasuk || '07:00' : '-',
            jamKeluar: isMasuk ? editingAbsensiRow.jamKeluar || '15:00' : '-'
          }
        : item
    );
    setRekapAbsensi({
      ...rekapAbsensi,
      ...recomputeRekapAbsensiSummary(nextItems)
    });
    setEditingAbsensiRow(null);
    showNotif(
      'success',
      'Baris absensi diperbarui. Klik "Simpan Absensi" untuk menyinkronkan ke Gaji Harian & Akuntan.'
    );
  };

  const handleRemoveAbsensiRow = (item: AbsensiPetugasItem) => {
    if (!rekapAbsensi) return;
    setConfirmModal({
      isOpen: true,
      title: 'Keluarkan Karyawan dari Absensi Hari Ini',
      message: `Hapus "${item.namaPetugas}" dari daftar absensi tanggal ${formatHariTanggalIndo(
        rekapAbsensi.tanggal
      )}?`,
      confirmText: 'Ya, Keluarkan',
      cancelText: 'Batal',
      danger: true,
      onConfirm: () => {
        const nextItems = rekapAbsensi.items.filter(i => i.petugasId !== item.petugasId);
        setRekapAbsensi({
          ...rekapAbsensi,
          ...recomputeRekapAbsensiSummary(nextItems)
        });
        showNotif(
          'success',
          `${item.namaPetugas} dikeluarkan dari daftar absensi. Klik "Simpan Absensi" untuk memperbarui gaji.`
        );
      }
    });
  };

  const handleSaveAndSyncAbsensi = async (goToRiwayatAfterSync = false) => {
    if (!rekapAbsensi) return;
    setIsSavingAbsensi(true);

    try {
      const res = await fetch('/api/petugas/absensi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rekapAbsensi)
      });
      const data = await res.json();
      if (data.success) {
        const savedAbsensi: RekapAbsensiHarian = data.data;

        setRekapAbsensi(savedAbsensi);
        if (Array.isArray(data.riwayat)) {
          setRiwayatAbsensiList(data.riwayat);
        } else {
          await fetchRiwayatAbsensi();
        }
        await fetchData({ silent: true });

        showNotif(
          'success',
          `Absensi tanggal ${savedAbsensi.tanggal} tersimpan! Riwayat Absensi dan Slip Gaji Harian (${savedAbsensi.totalMasuk} hadir) berhasil diperbarui.`
        );
        if (goToRiwayatAfterSync) {
          handleTabSwitch('riwayat');
        }
      } else {
        showNotif('error', data.message || 'Gagal menyimpan absensi');
      }
    } catch (err: any) {
      showNotif('error', err.message || 'Gagal menyimpan absensi');
    } finally {
      setIsSavingAbsensi(false);
    }
  };

  // ==========================================
  // RIWAYAT ABSENSI LOGIC (1 BARIS PER HARI)
  // ==========================================

  // Date Navigation (Prev Day / Next Day)
  const handleDateShift = (deltaDays: number) => {
    const current = new Date(selectedTanggal + 'T00:00:00');
    current.setDate(current.getDate() + deltaDays);
    setSelectedTanggal(current.toISOString().split('T')[0]);
  };

  const availableRiwayatMonths = useMemo(() => {
    const months = new Set<string>();
    riwayatAbsensiList.forEach(item => {
      if (item.tanggal && item.tanggal.length >= 7) {
        months.add(item.tanggal.slice(0, 7));
      }
    });
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [riwayatAbsensiList]);

  const filteredRiwayatList = useMemo(() => {
    return riwayatAbsensiList.filter(item => {
      const matchMonth =
        filterRiwayatBulan === 'Semua' || (item.tanggal || '').startsWith(filterRiwayatBulan);
      const q = searchRiwayat.trim().toLowerCase();
      const matchSearch =
        !q ||
        (item.tanggal || '').toLowerCase().includes(q) ||
        formatHariTanggalIndo(item.tanggal).toLowerCase().includes(q);
      return matchMonth && matchSearch;
    });
  }, [riwayatAbsensiList, filterRiwayatBulan, searchRiwayat]);

  const riwayatStats = useMemo(() => {
    const totalHari = filteredRiwayatList.length;
    const totalHadirSemua = filteredRiwayatList.reduce(
      (sum, r) => sum + (r.totalMasuk ?? (r.totalHadir || 0) + (r.totalSetengahHari || 0)),
      0
    );
    const totalIzin = filteredRiwayatList.reduce((sum, r) => sum + (r.totalIzin || 0), 0);
    const totalSakit = filteredRiwayatList.reduce((sum, r) => sum + (r.totalSakit || 0), 0);
    const totalAlpha = filteredRiwayatList.reduce((sum, r) => sum + (r.totalAlpha || 0), 0);
    const rataHadir = totalHari > 0 ? Math.round(totalHadirSemua / totalHari) : 0;
    return { totalHari, rataHadir, totalIzin, totalSakit, totalAlpha };
  }, [filteredRiwayatList]);

  const handleEditRiwayatAbsensi = (row: RekapAbsensiHarian) => {
    setSelectedTanggal(row.tanggal);
    setRekapAbsensi(row);
    void fetchAbsensi(row.tanggal);
    handleTabSwitch('absensi');
    showNotif('success', `Membuka Rekap Absensi tanggal ${formatHariTanggalIndo(row.tanggal)} untuk diedit.`);
  };

  const handleDeleteRiwayatAbsensi = (row: RekapAbsensiHarian) => {
    setConfirmModal({
      isOpen: true,
      title: 'Hapus Riwayat Absensi Harian',
      message: `Apakah Anda yakin ingin menghapus riwayat absensi tanggal ${formatHariTanggalIndo(
        row.tanggal
      )} (${row.tanggal})? Data absensi dan slip gaji harian pada tanggal ini juga akan dihapus.`,
      confirmText: 'Ya, Hapus Riwayat',
      cancelText: 'Batal',
      danger: true,
      onConfirm: async () => {
        try {
          const res = await fetch(
            `/api/petugas/absensi/${encodeURIComponent(row.id || row.tanggal)}`,
            { method: 'DELETE' }
          );
          const data = await safeParseJson(res);
          if (res.ok && data?.success) {
            if (Array.isArray(data.data)) {
              setRiwayatAbsensiList(data.data);
            } else {
              setRiwayatAbsensiList(prev => prev.filter(r => r.id !== row.id && r.tanggal !== row.tanggal));
            }
            showNotif('success', `Riwayat absensi tanggal ${row.tanggal} berhasil dihapus.`);
            void fetchAbsensi(selectedTanggal);
            void fetchData({ silent: true });
          } else {
            showNotif('error', data?.message || 'Gagal menghapus riwayat absensi');
          }
        } catch (err: any) {
          showNotif('error', err?.message || 'Gagal menghapus riwayat absensi');
        }
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {actionMessage && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl text-sm font-medium transition-all ${
            actionMessage.type === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-600 text-white'
          }`}
        >
          {actionMessage.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{actionMessage.text}</span>
          <button
            onClick={() => setActionMessage(null)}
            className="ml-2 hover:opacity-80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-700 via-indigo-800 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-white/10 to-transparent pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/30 text-indigo-200 text-xs font-semibold backdrop-blur-sm border border-indigo-400/20">
              <Building2 className="w-3.5 h-3.5" />
              SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Manajemen Petugas & Penggajian Harian
            </h1>
            <p className="text-indigo-200 text-sm max-w-2xl">
              Sistem terpadu data petugas, pembagian tugas harian, dan pencatatan slip gaji berbasis upah per hari kerja (Daily Wage Payroll System) Badan Gizi Nasional.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleTabSwitch('daftar')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm cursor-pointer ${
                activeTab === 'daftar'
                  ? 'bg-white text-indigo-900 shadow-lg scale-105 font-bold'
                  : 'bg-indigo-900/60 text-indigo-200 hover:bg-indigo-900 border border-indigo-500/30'
              }`}
            >
              <Users className="w-4 h-4" />
              Daftar Petugas
            </button>
            <button
              onClick={() => handleTabSwitch('absensi')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm cursor-pointer ${
                activeTab === 'absensi'
                  ? 'bg-white text-indigo-900 shadow-lg scale-105 font-bold'
                  : 'bg-indigo-900/60 text-indigo-200 hover:bg-indigo-900 border border-indigo-500/30'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              Rekap Absensi Harian
              {rekapAbsensi && (
                <span className={`ml-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                  rekapAbsensi.statusRekap === 'Selesai'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-amber-400 text-slate-900'
                }`}>
                  {rekapAbsensi.totalMasuk}/{rekapAbsensi.totalPetugas} Masuk
                </span>
              )}
            </button>
            <button
              onClick={() => handleTabSwitch('absensi-gps')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm cursor-pointer ${
                activeTab === 'absensi-gps'
                  ? 'bg-white text-indigo-900 shadow-lg scale-105 font-bold'
                  : 'bg-indigo-900/60 text-indigo-200 hover:bg-indigo-900 border border-indigo-500/30'
              }`}
            >
              <Camera className="w-4 h-4" />
              Scan Wajah &amp; GPS
            </button>
            <button
              onClick={() => handleTabSwitch('riwayat')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all shadow-sm cursor-pointer ${
                activeTab === 'riwayat'
                  ? 'bg-white text-indigo-900 shadow-lg scale-105 font-bold'
                  : 'bg-indigo-900/60 text-indigo-200 hover:bg-indigo-900 border border-indigo-500/30'
              }`}
            >
              <History className="w-4 h-4" />
              Riwayat Absensi
              {riwayatAbsensiList.length > 0 && (
                <span className="ml-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-500 text-white tabular-nums">
                  {riwayatAbsensiList.length} Hari
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: DAFTAR PETUGAS */}
      {activeTab === 'daftar' && (
        <div className="space-y-6">
          {/* KPI Cards Petugas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Petugas</p>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {statsPetugas.total} <span className="text-xs font-normal text-slate-400">Orang</span>
                </h3>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                  {statsPetugas.aktif} Petugas Aktif
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Status Keaktifan</p>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {Math.round((statsPetugas.aktif / (statsPetugas.total || 1)) * 100)}%
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {statsPetugas.total - statsPetugas.aktif} Cuti / Nonaktif
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Beban Gaji / Hari</p>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {formatRupiah(statsPetugas.totalGajiHarian)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Alokasi operasional harian</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Rata-rata Gaji / Hari</p>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {formatRupiah(statsPetugas.rataGajiHarian)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Standar upah harian SPPG</p>
              </div>
            </div>
          </div>

          {/* Table Container & Filter Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Header Toolbar */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-indigo-600" />
                  Daftar Petugas SPPG
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Rincian data Nomer, Nama, Jabatan, Alamat, dan Besaran Gaji Harian
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResequenceNomorPetugas}
                  disabled={isResequencing || petugasList.length === 0}
                  title="Urutkan & rapikan seluruh nomer urut petugas mulai dari 01 dari atas"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <ListOrdered className={`w-3.5 h-3.5 ${isResequencing ? 'animate-spin' : ''}`} />
                  {isResequencing ? 'Mengurutkan...' : 'Urutkan Nomer (01..)'}
                </button>
                <button
                  onClick={() => setIsModalPrintDaftarOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold transition-all shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Daftar Petugas
                </button>
                <button
                  type="button"
                  onClick={handleOpenBatchModal}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-semibold transition-all shadow-xs cursor-pointer"
                  title="Tambah banyak data petugas sekaligus (10, 20, 50+ data tanpa batas)"
                >
                  <UserPlus className="w-4 h-4" />
                  Tambah Massal (50+)
                </button>
                <button
                  onClick={() => handleOpenPetugasModal()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all shadow-sm shadow-indigo-600/30 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Tambah Petugas Baru
                </button>
              </div>
            </div>

            {/* Filter Row */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari berdasarkan nama, nomer, jabatan, atau alamat..."
                  value={searchPetugas}
                  onChange={e => setSearchPetugas(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto">
                <select
                  value={filterJabatan}
                  onChange={e => setFilterJabatan(e.target.value)}
                  className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Semua">Semua Jabatan</option>
                  {availableJabatanList.map(j => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                  className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Cuti">Cuti</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>

                {(searchPetugas || filterJabatan !== 'Semua' || filterStatus !== 'Semua') && (
                  <button
                    onClick={() => {
                      setSearchPetugas('');
                      setFilterJabatan('Semua');
                      setFilterStatus('Semua');
                    }}
                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    title="Reset Filter"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3.5 px-4 text-center w-16">Nomer</th>
                    <th className="py-3.5 px-4 text-center w-40">ID Petugas</th>
                    <th className="py-3.5 px-4">Nama Petugas</th>
                    <th className="py-3.5 px-4">Jabatan</th>
                    <th className="py-3.5 px-4">Alamat</th>
                    <th className="py-3.5 px-4 text-right">Besaran Gaji</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-center w-36">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                        Memuat data petugas...
                      </td>
                    </tr>
                  ) : filteredPetugas.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        Tidak ada data petugas yang sesuai dengan pencarian atau filter.
                      </td>
                    </tr>
                  ) : (
                    filteredPetugas.map((petugas) => (
                      <tr
                        key={petugas.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors group"
                      >
                        {/* Nomer */}
                        <td className="py-3.5 px-4 text-center font-bold text-slate-700 dark:text-slate-300">
                          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-extrabold text-xs">
                            {petugas.nomor}
                          </span>
                        </td>

                        {/* ID Petugas Unik 4 Karakter */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
                            <span className="font-mono font-extrabold text-xs tracking-wider tabular-nums text-slate-900 dark:text-white">
                              {petugas.idPetugas || '----'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyPetugasId(petugas.idPetugas)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-emerald-600 transition-colors cursor-pointer"
                              title="Salin ID Petugas"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={regeneratingId === petugas.id}
                              onClick={() => handleRegeneratePetugasId(petugas)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-indigo-600 transition-colors cursor-pointer disabled:opacity-50"
                              title="Acak Ulang ID Petugas (4 Karakter)"
                            >
                              <Shuffle className={`w-3 h-3 ${regeneratingId === petugas.id ? 'animate-spin' : ''}`} />
                            </button>
                          </div>
                        </td>

                        {/* Nama */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white text-sm">
                            {petugas.nama}
                          </div>
                          {petugas.telepon && (
                            <div className="text-slate-400 flex items-center gap-1 text-[11px] mt-0.5">
                              <Phone className="w-3 h-3" />
                              {petugas.telepon}
                            </div>
                          )}
                        </td>

                        {/* Jabatan */}
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {petugas.jabatan}
                          </span>
                          {(petugas.kodeDivisi || (petugas.divisi && petugas.divisi !== petugas.jabatan)) && (
                            <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
                              {petugas.kodeDivisi ? `[${petugas.kodeDivisi}] ` : ''}
                              {petugas.divisi && petugas.divisi !== petugas.jabatan ? petugas.divisi : ''}
                            </div>
                          )}
                        </td>

                        {/* Alamat */}
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-slate-600 dark:text-slate-300 line-clamp-2 flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{petugas.alamat || '-'}</span>
                          </div>
                        </td>

                        {/* Besaran Gaji */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">
                            {formatRupiah(petugas.besaranGaji)}
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium">per hari kerja</div>
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              petugas.status === 'Aktif'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                : petugas.status === 'Cuti'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                                : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                            }`}
                          >
                            {petugas.status}
                          </span>
                        </td>

                        {/* Aksi */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => {
                                setSearchAbsensi(petugas.nama);
                                handleTabSwitch('absensi');
                              }}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                              title="Cek / Edit Absensi Hari Ini"
                            >
                              <UserCheck className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleOpenPetugasModal(petugas)}
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Edit Data Petugas"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeletePetugas(petugas)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                              title="Hapus Petugas"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Summary */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/30 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
              <div>
                Menampilkan <span className="font-bold text-slate-800 dark:text-slate-200">{filteredPetugas.length}</span> dari <span className="font-bold text-slate-800 dark:text-slate-200">{petugasList.length}</span> petugas
              </div>
              <div className="text-[11px] text-slate-400">
                Sistem Penggajian Harian Resmi SPPG Badan Gizi Nasional (BGN)
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REKAP ABSENSI HARIAN (FILTER KARYAWAN TIDAK MASUK & SINKRON KE SLIP GAJI) */}
      {activeTab === 'absensi' && (
        <div className="space-y-6">
          {/* Daily Date Navigation & Controls */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-2">Pilih Tanggal Absensi:</span>
                <button
                  onClick={() => handleDateShift(-1)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  title="Hari Sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="relative">
                  <input
                    type="date"
                    value={selectedTanggal}
                    onChange={e => setSelectedTanggal(e.target.value)}
                    className="pl-3 pr-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  onClick={() => handleDateShift(1)}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  title="Hari Berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setSelectedTanggal(todayStr)}
                  className={`px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                    selectedTanggal === todayStr
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  Hari Ini
                </button>
              </div>

              {/* Action Buttons for Absensi */}
              <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                <button
                  type="button"
                  onClick={handleOpenAddAbsensiPetugasModal}
                  className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 text-xs font-extrabold transition-all shadow-xs cursor-pointer"
                  title="Edit atau tambahkan karyawan yang belum terdata absen pada tanggal ini"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Edit / Tambah Karyawan</span>
                </button>

                <button
                  onClick={() => handleMarkAllAbsensi('Hadir')}
                  className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-bold transition-all shadow-xs cursor-pointer"
                  title="Set seluruh petugas menjadi Hadir"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Tandai Semua Hadir</span>
                </button>

                <button
                  onClick={handleApplyDivisiJamKerjaAll}
                  className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-bold transition-all shadow-xs cursor-pointer"
                  title="Terapkan otomatis jam kerja masuk & keluar sesuai divisi masing-masing"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Terapkan Jam Divisi</span>
                </button>

                <button
                  onClick={() => setIsModalPrintAbsensiOpen(true)}
                  className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Rekap Absensi</span>
                </button>

                <button
                  onClick={() => handleSaveAndSyncAbsensi(true)}
                  disabled={isSavingAbsensi}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold shadow-md shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSavingAbsensi ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckSquare className="w-3.5 h-3.5" />
                  )}
                  <span>Simpan & Update Gaji + Akuntan</span>
                </button>
              </div>
            </div>

            {/* Display formatted date & sync status */}
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-600 dark:text-slate-300 gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-500" />
                <span className="font-extrabold uppercase text-indigo-700 dark:text-indigo-400">
                  {formatHariTanggalIndo(selectedTanggal)}
                </span>
                <span className={`ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  rekapAbsensi?.statusRekap === 'Selesai'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                }`}>
                  {rekapAbsensi?.statusRekap === 'Selesai' ? '✓ Tersimpan di Riwayat Absensi' : '• Draf (Belum Disimpan ke Riwayat)'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Data tidak masuk ke Riwayat Absensi sebelum klik Simpan
              </div>
            </div>
          </div>

          {/* Educational Notice Banner on Automatic Filtering & Akuntan Sync */}
          <div className="bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-emerald-50/80 dark:from-indigo-950/40 dark:via-sky-950/30 dark:to-emerald-950/30 p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-extrabold text-indigo-950 dark:text-indigo-200 text-sm flex items-center gap-2">
                  <span>Rekap Absensi Harian → Riwayat Absensi, Gaji Harian &amp; Menu Akuntan</span>
                </h4>
                <p className="text-slate-600 dark:text-slate-300 text-xs mt-0.5 leading-relaxed">
                  Presensi <strong>Scan Wajah &amp; GPS</strong> hanya dihitung setelah petugas menyelesaikan scan <strong>PULANG</strong> (jika melewati pergantian hari, kehadiran otomatis tercatat pada tanggal <strong>PULANG</strong>). Data draf belum masuk ke <strong>Riwayat Absensi</strong> sampai Anda menekan tombol <strong>Simpan</strong>. Anda juga dapat mengisi manual lewat <strong>Edit / Tambah Karyawan</strong> atau <strong>Tandai Semua Hadir</strong>.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
              <button
                onClick={() => handleSaveAndSyncAbsensi(false)}
                disabled={isSavingAbsensi}
                className="w-full sm:w-auto min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-50 text-xs cursor-pointer shadow-xs disabled:opacity-60 flex items-center justify-center"
              >
                {isSavingAbsensi ? 'Menyimpan...' : 'Simpan Absensi'}
              </button>
              <button
                onClick={() => handleSaveAndSyncAbsensi(true)}
                disabled={isSavingAbsensi}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Simpan &amp; Buka Riwayat Absensi
              </button>
            </div>
          </div>

          {/* Division Shift Automation Reference Strip */}
          <div className="bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Otomatisasi Jam Kerja per Divisi</span>
              </div>
              <span className="text-[11px] text-slate-500">Terisi otomatis saat hadir sesuai divisi/jabatan</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {DIVISI_JAM_KERJA_RULES.map(rule => (
                <div
                  key={rule.key}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-[11px]"
                >
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{rule.label}</span>
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                    {rule.jamMasuk}–{rule.jamKeluar}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* KPI Summary Cards Absensi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Terdata di Absensi</p>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {rekapAbsensi?.totalPetugas ?? 0} <span className="text-xs font-normal text-slate-400">Orang</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  Dari {syncedPetugasList.filter(p => p.status === 'Aktif').length} petugas aktif
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                  Total Masuk Kerja
                </p>
                <h3 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                  {rekapAbsensi?.totalMasuk || 0} <span className="text-xs font-normal text-slate-400">Orang</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {rekapAbsensi?.totalHadir || 0} Penuh • {rekapAbsensi?.totalSetengahHari || 0} 1/2 Hari (Masuk Slip)
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <UserX className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                  Tidak Masuk (Difilter)
                </p>
                <h3 className="text-2xl font-extrabold text-rose-600 dark:text-rose-400">
                  {rekapAbsensi?.totalTidakMasuk || 0} <span className="text-xs font-normal text-slate-400">Orang</span>
                </h3>
                <p className="text-xs text-rose-600/80 dark:text-rose-400/80 mt-0.5">
                  {rekapAbsensi?.totalSakit || 0} Sakit • {rekapAbsensi?.totalIzin || 0} Izin • {rekapAbsensi?.totalAlpha || 0} Alpha
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <Wallet className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Alokasi Upah Hadir</p>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {formatRupiah(totalUpahHadir)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Estimasi bruto hari ini</p>
              </div>
            </div>
          </div>

          {/* Table Container & Filter Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Filter Toolbar */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama petugas, nomor, atau jabatan..."
                  value={searchAbsensi}
                  onChange={e => setSearchAbsensi(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>

              {/* Status Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
                <button
                  onClick={() => setFilterAbsensiStatus('Semua')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    filterAbsensiStatus === 'Semua'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Semua ({rekapAbsensi?.items?.length || 0})
                </button>
                <button
                  onClick={() => setFilterAbsensiStatus('Masuk')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    filterAbsensiStatus === 'Masuk'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50'
                  }`}
                >
                  ✓ Masuk ({rekapAbsensi?.totalMasuk || 0})
                </button>
                <button
                  onClick={() => setFilterAbsensiStatus('Tidak Masuk')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    filterAbsensiStatus === 'Tidak Masuk'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-400 hover:bg-rose-50'
                  }`}
                >
                  ✗ Tidak Masuk ({rekapAbsensi?.totalTidakMasuk || 0})
                </button>
                <button
                  onClick={() => setFilterAbsensiStatus('Sakit')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    filterAbsensiStatus === 'Sakit'
                      ? 'bg-blue-600 text-white'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Sakit ({rekapAbsensi?.totalSakit || 0})
                </button>
                <button
                  onClick={() => setFilterAbsensiStatus('Izin')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    filterAbsensiStatus === 'Izin'
                      ? 'bg-purple-600 text-white'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Izin ({rekapAbsensi?.totalIzin || 0})
                </button>
                <button
                  onClick={() => setFilterAbsensiStatus('Alpha')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    filterAbsensiStatus === 'Alpha'
                      ? 'bg-rose-600 text-white'
                      : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Alpha ({rekapAbsensi?.totalAlpha || 0})
                </button>
              </div>
            </div>

            {/* Attendance Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3.5 px-4 text-center w-12">No</th>
                    <th className="py-3.5 px-4">Petugas SPPG</th>
                    <th className="py-3.5 px-4">Jabatan</th>
                    <th className="py-3.5 px-4 text-center w-80">Status Kehadiran Hari Ini</th>
                    <th className="py-3.5 px-4 text-center w-36">Jam Kerja</th>
                    <th className="py-3.5 px-4">Keterangan / Alasan</th>
                    <th className="py-3.5 px-4 text-center w-44 font-extrabold text-indigo-700 dark:text-indigo-400">
                      Otomatisasi Gaji Harian
                    </th>
                    <th className="py-3.5 px-4 text-center w-24">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {loadingAbsensi ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                        Memuat data absensi harian...
                      </td>
                    </tr>
                  ) : filteredAbsensiItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 px-4 text-center text-slate-500 dark:text-slate-400">
                        {(rekapAbsensi?.items?.length || 0) === 0 ? (
                          <div className="max-w-lg mx-auto space-y-3">
                            <UserCheck className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
                            <div className="space-y-1">
                              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                                Belum ada absensi pada tanggal {formatHariTanggalIndo(selectedTanggal)}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                Daftar akan terisi otomatis saat petugas melakukan absen melalui <strong>Scan Wajah &amp; GPS</strong>, atau isi secara manual menggunakan tombol di bawah ini.
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={handleOpenAddAbsensiPetugasModal}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 text-xs font-bold transition-all cursor-pointer"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                Edit / Tambah Karyawan
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMarkAllAbsensi('Hadir')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Tandai Semua Hadir ({syncedPetugasList.filter(p => p.status === 'Aktif').length})
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <UserCheck className="w-8 h-8 mx-auto mb-2 opacity-40" />
                            Tidak ada data petugas yang cocok dengan filter.
                          </>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredAbsensiItems.map((item, idx) => {
                      const isMasuk = item.statusAbsensi === 'Hadir' || item.statusAbsensi === 'Setengah Hari';
                      const upahHariIni = Math.round(item.kehadiranHari * (item.besaranGaji || 0));

                      return (
                        <tr
                          key={item.petugasId}
                          className={`transition-colors ${
                            !isMasuk
                              ? 'bg-rose-50/40 dark:bg-rose-950/20 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="py-3.5 px-4 text-center font-mono tabular-nums text-slate-400">
                            {idx + 1}
                          </td>

                          {/* Petugas */}
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-extrabold text-[11px] tabular-nums">
                                {item.nomorPetugas}
                              </span>
                              <span>{item.namaPetugas}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                              Tarif Pokok: {formatRupiah(item.besaranGaji)}/hari
                            </div>
                          </td>

                          {/* Jabatan */}
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {item.jabatan}
                            </span>
                          </td>

                          {/* Interactive Status Buttons */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                              <button
                                type="button"
                                onClick={() => handleUpdateAbsensiItem(item.petugasId, { statusAbsensi: 'Hadir' })}
                                className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                                  item.statusAbsensi === 'Hadir'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                }`}
                                title="Hadir 100% Upah"
                              >
                                Hadir
                              </button>

                              <button
                                type="button"
                                onClick={() => handleUpdateAbsensiItem(item.petugasId, { statusAbsensi: 'Setengah Hari' })}
                                className={`px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                                  item.statusAbsensi === 'Setengah Hari'
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                }`}
                                title="Hadir 0.5 Hari (50% Upah)"
                              >
                                1/2 Hari
                              </button>

                              <button
                                type="button"
                                onClick={() => handleUpdateAbsensiItem(item.petugasId, { statusAbsensi: 'Sakit' })}
                                className={`px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                                  item.statusAbsensi === 'Sakit'
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30'
                                }`}
                                title="Sakit (Difilter dari Gaji Harian)"
                              >
                                Sakit
                              </button>

                              <button
                                type="button"
                                onClick={() => handleUpdateAbsensiItem(item.petugasId, { statusAbsensi: 'Izin' })}
                                className={`px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                                  item.statusAbsensi === 'Izin'
                                    ? 'bg-purple-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/30'
                                }`}
                                title="Izin (Difilter dari Gaji Harian)"
                              >
                                Izin
                              </button>

                              <button
                                type="button"
                                onClick={() => handleUpdateAbsensiItem(item.petugasId, { statusAbsensi: 'Alpha' })}
                                className={`px-2 py-1 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                                  item.statusAbsensi === 'Alpha'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                }`}
                                title="Alpha Tanpa Keterangan (Difilter dari Gaji Harian)"
                              >
                                Alpha
                              </button>
                            </div>
                          </td>

                          {/* Jam Kerja */}
                          <td className="py-3.5 px-4 text-center font-mono tabular-nums">
                            {isMasuk ? (
                              <div className="flex items-center justify-center gap-1 text-[11px] text-slate-700 dark:text-slate-300">
                                <input
                                  type="text"
                                  value={item.jamMasuk}
                                  onChange={e => handleUpdateAbsensiItem(item.petugasId, { jamMasuk: e.target.value })}
                                  className="w-14 text-center py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md focus:ring-1 focus:ring-indigo-500"
                                />
                                <span>-</span>
                                <input
                                  type="text"
                                  value={item.jamKeluar}
                                  onChange={e => handleUpdateAbsensiItem(item.petugasId, { jamKeluar: e.target.value })}
                                  className="w-14 text-center py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md focus:ring-1 focus:ring-indigo-500"
                                />
                              </div>
                            ) : (
                              <span className="text-slate-400 font-sans italic text-[11px]">Tidak Masuk</span>
                            )}
                          </td>

                          {/* Keterangan */}
                          <td className="py-3.5 px-4">
                            <input
                              type="text"
                              value={item.keterangan || ''}
                              onChange={e => handleUpdateAbsensiItem(item.petugasId, { keterangan: e.target.value })}
                              placeholder={
                                item.statusAbsensi === 'Sakit'
                                  ? 'Alasan sakit / no surat dokter...'
                                  : item.statusAbsensi === 'Izin'
                                  ? 'Keperluan izin...'
                                  : item.statusAbsensi === 'Alpha'
                                  ? 'Tanpa keterangan...'
                                  : 'Catatan tugas operasional...'
                              }
                              className="w-full px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
                            />
                          </td>

                          {/* Otomatisasi Gaji Harian Badge */}
                          <td className="py-3.5 px-4 text-center">
                            {isMasuk ? (
                              <div className="inline-flex flex-col items-center">
                                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                  item.statusAbsensi === 'Hadir'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                                }`}>
                                  <Check className="w-3 h-3" />
                                  Masuk Gaji ({item.kehadiranHari} Hari)
                                </span>
                                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                                  {formatRupiah(upahHariIni)}
                                </span>
                              </div>
                            ) : (
                              <div className="inline-flex flex-col items-center">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                                  <UserX className="w-3 h-3" />
                                  Difilter (Tanpa Gaji)
                                </span>
                                <span className="text-[10px] text-rose-500 font-semibold mt-0.5 tabular-nums">
                                  Rp 0 (Tidak Dibayar)
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Edit / Keluarkan Baris */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingAbsensiRow({ ...item })}
                                className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                                title="Edit nama, jabatan, tarif gaji, atau status karyawan ini"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveAbsensiRow(item)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                title="Keluarkan dari daftar absensi tanggal ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Summary & Simpan Button */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/30 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
              <div className="tabular-nums">
                Petugas Masuk: <strong className="text-emerald-600 dark:text-emerald-400">{rekapAbsensi?.totalMasuk ?? 0}</strong> •{' '}
                Tidak Masuk Difilter: <strong className="text-rose-600 dark:text-rose-400">{rekapAbsensi?.totalTidakMasuk ?? 0}</strong> dari total{' '}
                <strong>{rekapAbsensi?.totalPetugas ?? 0}</strong> terdata absen
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenAddAbsensiPetugasModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 text-xs font-bold transition-all cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Edit / Tambah Karyawan
                </button>
                <button
                  onClick={() => handleSaveAndSyncAbsensi(true)}
                  disabled={isSavingAbsensi}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  Simpan Absensi &amp; Update Gaji + Akuntan
                </button>
              </div>
            </div>
          </div>

          {/* HASIL REKAP ABSENSI GPS, SCAN WAJAH & PENGAJUAN IZIN */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-emerald-50/40 dark:bg-emerald-950/20">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>Hasil Rekap Absensi GPS, Scan Wajah &amp; Pengajuan Izin</span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold tabular-nums">
                      {gpsRekapList.filter(g => g.statusKelengkapan === 'Lengkap').length} Lengkap •{' '}
                      {gpsRekapList.filter(g => g.statusKelengkapan === 'Belum Pulang').length} Baru Masuk •{' '}
                      {gpsRekapList.filter(g => g.statusKelengkapan === 'Izin' || Boolean(g.izin)).length} Izin
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Menampilkan hasil scan wajah &amp; GPS (<strong>MASUK</strong> / <strong>PULANG</strong>) serta pengajuan <strong>IZIN / SAKIT</strong> pada tanggal {formatHariTanggalIndo(selectedTanggal)}.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={gpsRekapFilter}
                  onChange={e => setGpsRekapFilter(e.target.value as 'Semua' | 'MASUK' | 'PULANG' | 'IZIN')}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                  aria-label="Filter status log portal absensi"
                >
                  <option value="Semua">Semua ({gpsRekapList.length})</option>
                  <option value="MASUK">Masuk ({gpsRekapList.filter(g => Boolean(g.masuk)).length})</option>
                  <option value="PULANG">Pulang ({gpsRekapList.filter(g => Boolean(g.pulang)).length})</option>
                  <option value="IZIN">Izin / Sakit ({gpsRekapList.filter(g => g.statusKelengkapan === 'Izin' || Boolean(g.izin)).length})</option>
                </select>
                <button
                  type="button"
                  onClick={() => void fetchGpsRekap(selectedTanggal)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingGpsRekap ? 'animate-spin' : ''}`} />
                  <span>Segarkan</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTabSwitch('absensi-gps')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Kelola GPS &amp; Log Lengkap</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 px-4 text-center w-12">No</th>
                    <th className="py-3 px-4 text-center">ID PIN</th>
                    <th className="py-3 px-4">Nama &amp; Jabatan</th>
                    <th className="py-3 px-4">Scan Masuk / Pengajuan Izin</th>
                    <th className="py-3 px-4">Scan Pulang / Keterangan</th>
                    <th className="py-3 px-4 text-center">Status Kelengkapan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {loadingGpsRekap ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                        Memuat hasil scan wajah, GPS &amp; pengajuan izin...
                      </td>
                    </tr>
                  ) : (() => {
                    const filteredGps = gpsRekapList.filter(item => {
                      if (gpsRekapFilter === 'MASUK') return Boolean(item.masuk);
                      if (gpsRekapFilter === 'PULANG') return Boolean(item.pulang);
                      if (gpsRekapFilter === 'IZIN') return item.statusKelengkapan === 'Izin' || Boolean(item.izin);
                      return true;
                    });
                    if (filteredGps.length === 0) {
                      return (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400">
                            <Camera className="w-7 h-7 mx-auto mb-2 opacity-40" />
                            Belum ada data presensi maupun pengajuan izin pada filter tanggal {formatHariTanggalIndo(selectedTanggal)}.
                          </td>
                        </tr>
                      );
                    }
                    return filteredGps.map((gpsItem, idx) => {
                      const izinPoint = gpsItem.izin || null;
                      const katLabel =
                        izinPoint?.kategoriIzin === 'SAKIT'
                          ? 'Sakit'
                          : izinPoint?.kategoriIzin === 'LAINNYA'
                          ? 'Lainnya'
                          : 'Izin';
                      const hasIzinCoords = Boolean(
                        izinPoint && (izinPoint.latitude !== 0 || izinPoint.longitude !== 0)
                      );
                      return (
                        <tr key={gpsItem.key} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-500 font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                              {gpsItem.idPetugas}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{gpsItem.namaPetugas}</div>
                            <div className="text-[11px] text-slate-500">{gpsItem.jabatan}</div>
                          </td>
                          <td className="py-3 px-4">
                            {gpsItem.masuk ? (
                              <div className="flex items-center gap-2.5">
                                {isSafeImageSrc(gpsItem.masuk.fotoWajah) ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      gpsItem.masuk &&
                                      setGpsPhotoPreview({
                                        namaPetugas: gpsItem.namaPetugas,
                                        idPetugas: gpsItem.idPetugas,
                                        tanggal: gpsItem.masuk.tanggal,
                                        jamAbsen: gpsItem.masuk.jamAbsen,
                                        jenisAbsen: 'MASUK',
                                        fotoWajah: gpsItem.masuk.fotoWajah,
                                        latitude: gpsItem.masuk.latitude,
                                        longitude: gpsItem.masuk.longitude,
                                        jarakMeter: gpsItem.masuk.jarakMeter,
                                        statusLokasi: gpsItem.masuk.statusLokasi,
                                      })
                                    }
                                    className="relative group inline-flex items-center justify-center rounded-full overflow-hidden w-9 h-9 border-2 border-emerald-400 shrink-0 cursor-pointer"
                                    title="Perbesar foto masuk"
                                  >
                                    <img src={gpsItem.masuk.fotoWajah} alt={`Masuk ${gpsItem.namaPetugas}`} className="w-full h-full object-cover" />
                                    <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                      <Eye className="w-3.5 h-3.5 text-white" />
                                    </span>
                                  </button>
                                ) : null}
                                <div>
                                  <div className="flex items-center gap-1 font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                    <LogIn className="w-3 h-3" />
                                    <span>{gpsItem.masuk.jamAbsen} WIB</span>
                                  </div>
                                  {gpsItem.isCarryOver && (
                                    <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                      Masuk tgl {gpsItem.masuk.tanggal}
                                    </div>
                                  )}
                                  <a
                                    href={`https://www.google.com/maps?q=${gpsItem.masuk.latitude},${gpsItem.masuk.longitude}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums text-slate-500 hover:text-emerald-600 hover:underline"
                                  >
                                    <span>Jarak {gpsItem.masuk.jarakMeter.toFixed(1)}m</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                </div>
                              </div>
                            ) : izinPoint ? (
                              <div className="flex items-start gap-2.5">
                                {isSafeImageSrc(izinPoint.fotoBukti || '') ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setGpsPhotoPreview({
                                        namaPetugas: gpsItem.namaPetugas,
                                        idPetugas: gpsItem.idPetugas,
                                        tanggal: izinPoint.tanggal,
                                        jamAbsen: izinPoint.jamAbsen,
                                        jenisAbsen: 'IZIN',
                                        fotoWajah: izinPoint.fotoBukti || '',
                                        latitude: izinPoint.latitude,
                                        longitude: izinPoint.longitude,
                                        jarakMeter: izinPoint.jarakMeter,
                                        statusLokasi: izinPoint.statusLokasi,
                                        kategoriIzin: izinPoint.kategoriIzin,
                                        keteranganIzin: izinPoint.keteranganIzin,
                                      })
                                    }
                                    className="relative group inline-flex items-center justify-center rounded-lg overflow-hidden w-9 h-9 border-2 border-amber-400 shrink-0 cursor-pointer"
                                    title="Lihat bukti pendukung izin"
                                  >
                                    <img
                                      src={izinPoint.fotoBukti || ''}
                                      alt={`Bukti Izin ${gpsItem.namaPetugas}`}
                                      className="w-full h-full object-cover"
                                    />
                                    <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                      <Eye className="w-3.5 h-3.5 text-white" />
                                    </span>
                                  </button>
                                ) : (
                                  <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-300 shrink-0">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                                    <span>IZIN ({katLabel}) • {izinPoint.jamAbsen} WIB</span>
                                  </div>
                                  <div className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5">
                                    {izinPoint.statusLokasi}
                                  </div>
                                  {hasIzinCoords && (
                                    <a
                                      href={`https://www.google.com/maps?q=${izinPoint.latitude},${izinPoint.longitude}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums text-amber-700 dark:text-amber-400 hover:underline"
                                    >
                                      <span>Lokasi Input ({izinPoint.jarakMeter.toFixed(0)}m)</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] italic text-slate-400">Belum scan masuk</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {gpsItem.pulang ? (
                              <div className="flex items-center gap-2.5">
                                {isSafeImageSrc(gpsItem.pulang.fotoWajah) ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      gpsItem.pulang &&
                                      setGpsPhotoPreview({
                                        namaPetugas: gpsItem.namaPetugas,
                                        idPetugas: gpsItem.idPetugas,
                                        tanggal: gpsItem.pulang.tanggal,
                                        jamAbsen: gpsItem.pulang.jamAbsen,
                                        jenisAbsen: 'PULANG',
                                        fotoWajah: gpsItem.pulang.fotoWajah,
                                        latitude: gpsItem.pulang.latitude,
                                        longitude: gpsItem.pulang.longitude,
                                        jarakMeter: gpsItem.pulang.jarakMeter,
                                        statusLokasi: gpsItem.pulang.statusLokasi,
                                      })
                                    }
                                    className="relative group inline-flex items-center justify-center rounded-full overflow-hidden w-9 h-9 border-2 border-indigo-400 shrink-0 cursor-pointer"
                                    title="Perbesar foto pulang"
                                  >
                                    <img src={gpsItem.pulang.fotoWajah} alt={`Pulang ${gpsItem.namaPetugas}`} className="w-full h-full object-cover" />
                                    <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                      <Eye className="w-3.5 h-3.5 text-white" />
                                    </span>
                                  </button>
                                ) : null}
                                <div>
                                  <div className="flex items-center gap-1 font-mono font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                                    <LogOut className="w-3 h-3" />
                                    <span>{gpsItem.pulang.jamAbsen} WIB</span>
                                  </div>
                                  <a
                                    href={`https://www.google.com/maps?q=${gpsItem.pulang.latitude},${gpsItem.pulang.longitude}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums text-slate-500 hover:text-indigo-600 hover:underline"
                                  >
                                    <span>Jarak {gpsItem.pulang.jarakMeter.toFixed(1)}m</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                </div>
                              </div>
                            ) : izinPoint ? (
                              <div className="space-y-0.5 max-w-xs">
                                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                                  {izinPoint.keteranganIzin || `Pengajuan ${katLabel}`}
                                </div>
                                {izinPoint.fotoBukti && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setGpsPhotoPreview({
                                        namaPetugas: gpsItem.namaPetugas,
                                        idPetugas: gpsItem.idPetugas,
                                        tanggal: izinPoint.tanggal,
                                        jamAbsen: izinPoint.jamAbsen,
                                        jenisAbsen: 'IZIN',
                                        fotoWajah: izinPoint.fotoBukti || '',
                                        latitude: izinPoint.latitude,
                                        longitude: izinPoint.longitude,
                                        jarakMeter: izinPoint.jarakMeter,
                                        statusLokasi: izinPoint.statusLokasi,
                                        kategoriIzin: izinPoint.kategoriIzin,
                                        keteranganIzin: izinPoint.keteranganIzin,
                                      })
                                    }
                                    className="text-[10px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                                  >
                                    Lihat Lampiran Bukti →
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                                <Clock className="w-3 h-3" />
                                <span>Menunggu Scan Pulang</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${
                                  gpsItem.statusKelengkapan === 'Lengkap'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                    : gpsItem.statusKelengkapan === 'Izin'
                                    ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                                    : gpsItem.statusKelengkapan === 'Pulang Saja'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                                    : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                }`}
                              >
                                {gpsItem.statusKelengkapan === 'Lengkap'
                                  ? '✓ Lengkap (Masuk Draf Rekap)'
                                  : gpsItem.statusKelengkapan === 'Izin'
                                  ? `IZIN • ${katLabel} (Masuk Draf Rekap)`
                                  : gpsItem.statusKelengkapan === 'Pulang Saja'
                                  ? '• Pulang Saja'
                                  : '• Baru Masuk (Belum Pulang)'}
                              </span>
                              {gpsItem.durasiKerja !== '-' && (
                                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                  Durasi: {gpsItem.durasiKerja}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RIWAYAT ABSENSI (1 BARIS PER HARI HASIL SIMPAN REKAP ABSENSI HARIAN) */}
      {activeTab === 'riwayat' && (
        <div className="space-y-6">
          {/* KPI Summary Cards Riwayat Absensi */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Calendar className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Hari Tercatat</p>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {riwayatStats.totalHari} <span className="text-xs font-normal text-slate-400">Hari</span>
                </h3>
                <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mt-0.5">
                  Tersimpan dari Rekap Absensi
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Rata-rata Hadir / Hari</p>
                <h3 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {riwayatStats.rataHadir} <span className="text-xs font-normal text-slate-400">Relawan</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Masuk perhitungan gaji harian</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Akumulasi Izin &amp; Sakit</p>
                <h3 className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {riwayatStats.totalIzin + riwayatStats.totalSakit}{' '}
                  <span className="text-xs font-normal text-slate-400">Kali</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {riwayatStats.totalIzin} Izin • {riwayatStats.totalSakit} Sakit
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <UserX className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Akumulasi Alpha</p>
                <h3 className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {riwayatStats.totalAlpha} <span className="text-xs font-normal text-slate-400">Kali</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Tanpa keterangan</p>
              </div>
            </div>
          </div>

          {/* Table Container Riwayat Absensi */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Header & Filter Toolbar */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-indigo-600" />
                  Riwayat Absensi Harian SPPG
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ringkasan hasil simpan Rekap Absensi Harian (1 baris per tanggal). Edit untuk menambah karyawan yang belum terdata absen.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTabSwitch('absensi')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Input / Edit Rekap Absensi
                </button>
                <button
                  type="button"
                  onClick={() => fetchRiwayatAbsensi()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Muat Ulang
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari tanggal atau nama hari (mis. Senin, 2026-11)..."
                  value={searchRiwayat}
                  onChange={e => setSearchRiwayat(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto">
                <select
                  value={filterRiwayatBulan}
                  onChange={e => setFilterRiwayatBulan(e.target.value)}
                  className="text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Semua">Semua Bulan</option>
                  {availableRiwayatMonths.map(m => (
                    <option key={m} value={m}>
                      Bulan {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table 1 Baris Per Hari */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3.5 px-4 text-center w-14">No</th>
                    <th className="py-3.5 px-4">Tanggal Rekap Absensi</th>
                    <th className="py-3.5 px-4 text-center">Jumlah Relawan Hadir</th>
                    <th className="py-3.5 px-4 text-center">Izin</th>
                    <th className="py-3.5 px-4 text-center">Sakit</th>
                    <th className="py-3.5 px-4 text-center">Alpha</th>
                    <th className="py-3.5 px-4 text-center w-44">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                        Memuat riwayat absensi harian...
                      </td>
                    </tr>
                  ) : filteredRiwayatList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <History className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        Belum ada data riwayat absensi tersimpan. Silakan simpan absensi pada menu Rekap Absensi Harian.
                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={() => handleTabSwitch('absensi')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Buka Rekap Absensi Harian
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRiwayatList.map((row, idx) => {
                      const jumlahHadir =
                        row.totalMasuk ?? (row.totalHadir || 0) + (row.totalSetengahHari || 0);
                      return (
                        <tr
                          key={row.id || row.tanggal}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <td className="py-3.5 px-4 text-center font-mono tabular-nums text-slate-500 font-bold">
                            {idx + 1}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-white text-sm">
                              {formatHariTanggalIndo(row.tanggal)}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                                {row.tanggal}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                                Tersinkron ke Gaji &amp; Akuntan
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold tabular-nums bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                              <UserCheck className="w-3.5 h-3.5" />
                              {jumlahHadir} Relawan
                            </span>
                            {(row.totalSetengahHari || 0) > 0 && (
                              <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5 tabular-nums">
                                ({row.totalHadir} Penuh • {row.totalSetengahHari} 1/2 Hari)
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800">
                              {row.totalIzin || 0}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800">
                              {row.totalSakit || 0}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-lg text-xs font-extrabold tabular-nums bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                              {row.totalAlpha || 0}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleEditRiwayatAbsensi(row)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-bold text-xs transition-colors cursor-pointer"
                                title="Edit rekap absensi atau tambah karyawan pada tanggal ini"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRiwayatAbsensi(row)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold text-xs transition-colors cursor-pointer"
                                title="Hapus riwayat absensi tanggal ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/30 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-2">
              <div className="tabular-nums">
                Menampilkan <span className="font-bold text-slate-800 dark:text-slate-200">{filteredRiwayatList.length}</span> hari riwayat absensi
              </div>
              <div className="text-[11px] text-slate-400">
                Terhubung otomatis dengan Gaji Harian &amp; Rincian Gaji di Menu Akuntan
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REKAP ABSENSI SCAN WAJAH & PENGATURAN TITIK GPS SPPG (RADIUS 15M) */}
      {activeTab === 'absensi-gps' && <AbsensiWajahGpsPanel onNotify={showNotif} divisiList={masterDivisiList} />}

      {/* ========================================================= */}
      {/* MODAL 1: TAMBAH / EDIT PETUGAS */}
      {/* ========================================================= */}
      {isModalPetugasOpen && editingPetugas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full max-h-[85dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                    {isPetugasEditMode ? 'Edit Data Petugas' : 'Tambah Petugas Baru'}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Input data petugas tanpa batasan jumlah (mendukung 50+ data petugas)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalPetugasOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={(e) => handleSavePetugas(e, false)} className="flex flex-col flex-1 min-h-0">
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {petugasFormError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{petugasFormError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Nomer Petugas */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Nomer Urut Petugas
                    </label>
                    <input
                      type="text"
                      placeholder="Otomatis: 11, 12, ... 50"
                      value={editingPetugas.nomor || ''}
                      onChange={e => setEditingPetugas({ ...editingPetugas, nomor: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Status */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Status Petugas *
                    </label>
                    <select
                      value={editingPetugas.status || 'Aktif'}
                      onChange={e => setEditingPetugas({ ...editingPetugas, status: e.target.value as any })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Cuti">Cuti</option>
                      <option value="Nonaktif">Nonaktif</option>
                    </select>
                  </div>
                </div>

                {isPetugasEditMode && editingPetugas.id && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        ID Petugas (PIN 4 Karakter Scan Wajah)
                      </div>
                      <div className="font-mono font-extrabold text-sm tracking-widest text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                        {editingPetugas.idPetugas || 'Otomatis saat simpan'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyPetugasId(editingPetugas.idPetugas)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin</span>
                      </button>
                      <button
                        type="button"
                        disabled={regeneratingId === editingPetugas.id}
                        onClick={() => handleRegeneratePetugasId(editingPetugas as Petugas)}
                        className="px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Shuffle className={`w-3.5 h-3.5 ${regeneratingId === editingPetugas.id ? 'animate-spin' : ''}`} />
                        <span>Acak Ulang</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Nama Petugas */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap Petugas *
                  </label>
                  <input
                    type="text"
                    placeholder="Masukkan nama lengkap petugas..."
                    value={editingPetugas.nama || ''}
                    onChange={e => {
                      if (petugasFormError) setPetugasFormError(null);
                      setEditingPetugas({ ...editingPetugas, nama: e.target.value });
                    }}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                  />
                </div>

                {/* Jabatan & Besaran Gaji */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Jabatan / Unit Kerja *
                    </label>
                    {!customJabatanInput && availableJabatanList.length > 0 ? (
                      <select
                        value={
                          availableJabatanList.find(
                            j => j.toLowerCase() === (editingPetugas.jabatan || '').trim().toLowerCase()
                          ) || '__custom__'
                        }
                        onChange={e => {
                          if (e.target.value === '__custom__') {
                            setCustomJabatanInput(true);
                            setEditingPetugas({ ...editingPetugas, jabatan: '', divisi: '', kodeDivisi: '' });
                          } else {
                            const selectedJab = e.target.value;
                            const resolved = resolveJabatanAndDivisiFromMaster({
                              rawJabatan: selectedJab,
                              divisiList: masterDivisiList,
                              jabatanList: masterJabatanList
                            });
                            setEditingPetugas({
                              ...editingPetugas,
                              jabatan: resolved.jabatan || selectedJab,
                              divisi: resolved.divisi,
                              kodeDivisi: resolved.kodeDivisi
                            });
                          }
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                      >
                        {availableJabatanList.map(j => (
                          <option key={j} value={j}>{j}</option>
                        ))}
                        <option value="__custom__">-- Ketik Jabatan Manual --</option>
                      </select>
                    ) : (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          list="jabatan-suggestions"
                          placeholder="Pilih atau ketik jabatan..."
                          value={editingPetugas.jabatan || ''}
                          onChange={e => setEditingPetugas({ ...editingPetugas, jabatan: e.target.value, divisi: '', kodeDivisi: '' })}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                        />
                        {availableJabatanList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomJabatanInput(false);
                              const firstJab = availableJabatanList[0];
                              const resolved = resolveJabatanAndDivisiFromMaster({
                                rawJabatan: firstJab,
                                divisiList: masterDivisiList,
                                jabatanList: masterJabatanList
                              });
                              setEditingPetugas({
                                ...editingPetugas,
                                jabatan: resolved.jabatan || firstJab,
                                divisi: resolved.divisi,
                                kodeDivisi: resolved.kodeDivisi
                              });
                            }}
                            className="px-2.5 py-2 text-[11px] font-semibold border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 shrink-0"
                          >
                            Pilih List
                          </button>
                        )}
                      </div>
                    )}
                    <datalist id="jabatan-suggestions">
                      {availableJabatanList.map(j => (
                        <option key={j} value={j} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Besaran Gaji Harian (Rp / Hari)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        placeholder="120000"
                        value={editingPetugas.besaranGaji ?? 0}
                        onChange={e => setEditingPetugas({ ...editingPetugas, besaranGaji: Number(e.target.value) })}
                        className="w-full pl-9 pr-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                      />
                    </div>
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatRupiah(editingPetugas.besaranGaji || 0)} per hari kerja
                    </p>
                  </div>
                </div>

                {/* Alamat */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Alamat Lengkap Tempat Tinggal <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Kosongkan jika belum ada (otomatis diisi '-')"
                    value={editingPetugas.alamat || ''}
                    onChange={e => setEditingPetugas({ ...editingPetugas, alamat: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                  />
                </div>

                {/* No HP & Pembayaran */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      No Telepon / WhatsApp
                    </label>
                    <input
                      type="text"
                      placeholder="08123456789"
                      value={editingPetugas.telepon || ''}
                      onChange={e => setEditingPetugas({ ...editingPetugas, telepon: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Metode Pembayaran
                    </label>
                    <select
                      value={editingPetugas.namaBank || 'Tunai'}
                      onChange={e => setEditingPetugas({ ...editingPetugas, namaBank: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                    >
                      <option value="Tunai">Tunai (Cash Harian)</option>
                      <option value="BRI">Bank BRI</option>
                      <option value="BNI">Bank BNI</option>
                      <option value="BCA">Bank BCA</option>
                      <option value="Mandiri">Bank Mandiri</option>
                      <option value="BSI">Bank BSI</option>
                      <option value="Jatim">Bank Jatim</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      No Rekening (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="Nomor rekening / -"
                      value={editingPetugas.nomorRekening || ''}
                      onChange={e => setEditingPetugas({ ...editingPetugas, nomorRekening: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Keterangan */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Catatan / Keterangan Tugas Khusus
                  </label>
                  <input
                    type="text"
                    placeholder="Catatan penugasan harian atau shift..."
                    value={editingPetugas.keterangan || ''}
                    onChange={e => setEditingPetugas({ ...editingPetugas, keterangan: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Sticky Modal Buttons */}
              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                {isPetugasEditMode && editingPetugas.id ? (
                  <button
                    type="button"
                    onClick={() => handleDeletePetugas(editingPetugas as Petugas)}
                    className="w-full sm:w-auto min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center gap-1.5 transition-colors cursor-pointer border border-rose-200 dark:border-rose-900/50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Hapus Petugas</span>
                  </button>
                ) : <div className="hidden sm:block" />}

                <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIsModalPetugasOpen(false)}
                    disabled={isSavingPetugas}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                  {!isPetugasEditMode && (
                    <button
                      type="button"
                      disabled={isSavingPetugas}
                      onClick={(e) => handleSavePetugas(e, true)}
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" />
                      {isSavingPetugas ? 'Menyimpan...' : 'Simpan & Tambah Lagi'}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSavingPetugas}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/30 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {isSavingPetugas ? 'Menyimpan...' : 'Simpan Data Petugas'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: EDIT / TAMBAH KARYAWAN KE REKAP ABSENSI HARIAN   */}
      {/* ========================================================= */}
      {isModalAddAbsensiPetugasOpen && rekapAbsensi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[85dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                    Edit / Tambah Karyawan ke Absensi ({rekapAbsensi.tanggal})
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Tambahkan karyawan yang belum terdata absen agar otomatis memperbarui Gaji Harian &amp; Akuntan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalAddAbsensiPetugasOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="px-4 sm:px-5 pt-4 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setAddAbsensiMode('existing')}
                className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  addAbsensiMode === 'existing'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Pilih dari Daftar Petugas ({missingPetugasForAbsensi.length})
              </button>
              <button
                type="button"
                onClick={() => setAddAbsensiMode('manual')}
                className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  addAbsensiMode === 'manual'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                Tambah Karyawan Baru / Manual
              </button>
            </div>

            {addAbsensiMode === 'existing' ? (
              <div className="p-5 flex flex-col flex-1 min-h-0 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari nama, nomor, atau jabatan..."
                      value={addAbsensiSearch}
                      onChange={e => setAddAbsensiSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <select
                    value={addAbsensiDefaultStatus}
                    onChange={e => setAddAbsensiDefaultStatus(e.target.value as StatusAbsensi)}
                    className="px-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value="Hadir">Status: Hadir (1 Hari)</option>
                    <option value="Setengah Hari">Status: 1/2 Hari</option>
                    <option value="Izin">Status: Izin</option>
                    <option value="Sakit">Status: Sakit</option>
                    <option value="Alpha">Status: Alpha</option>
                  </select>
                  {missingPetugasForAbsensi.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allVisibleIds = missingPetugasForAbsensi.map(p => p.id);
                        const allSelected = allVisibleIds.every(id => selectedMissingPetugasIds.includes(id));
                        if (allSelected) {
                          setSelectedMissingPetugasIds([]);
                        } else {
                          setSelectedMissingPetugasIds(allVisibleIds);
                        }
                      }}
                      className="px-3 py-2 text-xs font-bold rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer whitespace-nowrap"
                    >
                      {missingPetugasForAbsensi.every(p => selectedMissingPetugasIds.includes(p.id))
                        ? 'Batal Pilih Semua'
                        : `Pilih Semua (${missingPetugasForAbsensi.length})`}
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {missingPetugasForAbsensi.length === 0 ? (
                    <div className="py-10 px-4 text-center text-xs text-slate-500 space-y-2">
                      <p>Semua karyawan di Master Daftar Petugas sudah tercantum pada absensi tanggal ini.</p>
                      <button
                        type="button"
                        onClick={() => setAddAbsensiMode('manual')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Input Karyawan Baru / Manual
                      </button>
                    </div>
                  ) : (
                    missingPetugasForAbsensi.map(p => {
                      const checked = selectedMissingPetugasIds.includes(p.id);
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 gap-3"
                        >
                          <label className="flex items-center gap-3 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={e => {
                                if (e.target.checked) {
                                  setSelectedMissingPetugasIds(prev => [...prev, p.id]);
                                } else {
                                  setSelectedMissingPetugasIds(prev => prev.filter(id => id !== p.id));
                                }
                              }}
                              className="w-4 h-4 rounded text-indigo-600"
                            />
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                #{p.nomor} {p.nama}{' '}
                                <span className="ml-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                  {p.status}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {p.jabatan} • {formatRupiah(p.besaranGaji)}/hari
                              </div>
                            </div>
                          </label>
                          <button
                            type="button"
                            onClick={() => handleAddSelectedPetugasToAbsensi([p])}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            + Tambahkan
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                  <span className="text-xs text-slate-500 tabular-nums">
                    Terpilih: <strong>{selectedMissingPetugasIds.length}</strong> karyawan
                  </span>
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setIsModalAddAbsensiPetugasOpen(false)}
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={selectedMissingPetugasIds.length === 0}
                      onClick={() =>
                        handleAddSelectedPetugasToAbsensi(
                          missingPetugasForAbsensi.filter(p => selectedMissingPetugasIds.includes(p.id))
                        )
                      }
                      className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 cursor-pointer"
                    >
                      Tambahkan Terpilih ({selectedMissingPetugasIds.length})
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSaveManualPetugasToAbsensi} className="p-5 space-y-4 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Nama Karyawan *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Masukkan nama lengkap karyawan..."
                      value={manualAbsensiForm.nama}
                      onChange={e => setManualAbsensiForm({ ...manualAbsensiForm, nama: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Jabatan / Divisi *
                    </label>
                    <select
                      value={manualAbsensiForm.jabatan}
                      onChange={e => {
                        const jab = e.target.value;
                        const sched = getDefaultJamKerjaByJabatan(jab, manualAbsensiForm.statusAbsensi);
                        setManualAbsensiForm({
                          ...manualAbsensiForm,
                          jabatan: jab,
                          jamMasuk: sched.jamMasuk,
                          jamKeluar: sched.jamKeluar
                        });
                      }}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    >
                      {availableJabatanList.map(j => (
                        <option key={j} value={j}>{j}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Besaran Gaji Harian (Rp) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      required
                      value={manualAbsensiForm.besaranGaji}
                      onChange={e =>
                        setManualAbsensiForm({
                          ...manualAbsensiForm,
                          besaranGaji: Number(e.target.value) || 0
                        })
                      }
                      className="w-full px-3 py-2 text-xs font-bold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Status Kehadiran *
                    </label>
                    <select
                      value={manualAbsensiForm.statusAbsensi}
                      onChange={e => {
                        const st = e.target.value as StatusAbsensi;
                        const sched = getDefaultJamKerjaByJabatan(manualAbsensiForm.jabatan, st);
                        setManualAbsensiForm({
                          ...manualAbsensiForm,
                          statusAbsensi: st,
                          jamMasuk: sched.jamMasuk,
                          jamKeluar: sched.jamKeluar
                        });
                      }}
                      className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    >
                      <option value="Hadir">Hadir (1 Hari Penuh)</option>
                      <option value="Setengah Hari">Setengah Hari (0.5 Hari)</option>
                      <option value="Izin">Izin</option>
                      <option value="Sakit">Sakit</option>
                      <option value="Alpha">Alpha</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Jam Masuk
                    </label>
                    <input
                      type="text"
                      value={manualAbsensiForm.jamMasuk}
                      onChange={e => setManualAbsensiForm({ ...manualAbsensiForm, jamMasuk: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Jam Keluar
                    </label>
                    <input
                      type="text"
                      value={manualAbsensiForm.jamKeluar}
                      onChange={e => setManualAbsensiForm({ ...manualAbsensiForm, jamKeluar: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Keterangan
                    </label>
                    <input
                      type="text"
                      placeholder="Opsional..."
                      value={manualAbsensiForm.keterangan}
                      onChange={e => setManualAbsensiForm({ ...manualAbsensiForm, keterangan: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={manualAbsensiForm.simpanKeMaster}
                    onChange={e => setManualAbsensiForm({ ...manualAbsensiForm, simpanKeMaster: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Sekaligus simpan karyawan ini ke Master Daftar Petugas
                  </span>
                </label>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalAddAbsensiPetugasOpen(false)}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingManualToAbsensi}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/30 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    {isAddingManualToAbsensi ? 'Menambahkan...' : 'Tambahkan ke Absensi'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: EDIT DETAIL BARIS KARYAWAN DI REKAP ABSENSI      */}
      {/* ========================================================= */}
      {editingAbsensiRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full max-h-[85dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                    Edit Data Absensi Karyawan
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Ubah tarif gaji harian, jabatan, status kehadiran, atau keterangan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingAbsensiRow(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditAbsensiRow} className="p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Karyawan *
                </label>
                <input
                  type="text"
                  required
                  value={editingAbsensiRow.namaPetugas}
                  onChange={e => setEditingAbsensiRow({ ...editingAbsensiRow, namaPetugas: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Jabatan / Divisi
                  </label>
                  <select
                    value={editingAbsensiRow.jabatan}
                    onChange={e => setEditingAbsensiRow({ ...editingAbsensiRow, jabatan: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {availableJabatanList.map(j => (
                      <option key={j} value={j}>{j}</option>
                    ))}
                    {editingAbsensiRow.jabatan &&
                      !availableJabatanList.some(
                        j => j.toLowerCase() === editingAbsensiRow.jabatan.toLowerCase()
                      ) && <option value={editingAbsensiRow.jabatan}>{editingAbsensiRow.jabatan}</option>}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Besaran Gaji Harian (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={editingAbsensiRow.besaranGaji}
                    onChange={e =>
                      setEditingAbsensiRow({
                        ...editingAbsensiRow,
                        besaranGaji: Number(e.target.value) || 0
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-bold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Status Kehadiran
                  </label>
                  <select
                    value={editingAbsensiRow.statusAbsensi}
                    onChange={e => {
                      const st = e.target.value as StatusAbsensi;
                      const sched = getDefaultJamKerjaByJabatan(editingAbsensiRow.jabatan, st);
                      setEditingAbsensiRow({
                        ...editingAbsensiRow,
                        statusAbsensi: st,
                        jamMasuk: sched.jamMasuk,
                        jamKeluar: sched.jamKeluar
                      });
                    }}
                    className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value="Hadir">Hadir</option>
                    <option value="Setengah Hari">Setengah Hari</option>
                    <option value="Izin">Izin</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Alpha">Alpha</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Jam Masuk
                  </label>
                  <input
                    type="text"
                    value={editingAbsensiRow.jamMasuk}
                    onChange={e => setEditingAbsensiRow({ ...editingAbsensiRow, jamMasuk: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Jam Keluar
                  </label>
                  <input
                    type="text"
                    value={editingAbsensiRow.jamKeluar}
                    onChange={e => setEditingAbsensiRow({ ...editingAbsensiRow, jamKeluar: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Keterangan
                </label>
                <input
                  type="text"
                  value={editingAbsensiRow.keterangan || ''}
                  onChange={e => setEditingAbsensiRow({ ...editingAbsensiRow, keterangan: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAbsensiRow(null)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/30 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Terapkan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: CETAK DAFTAR PETUGAS SPPG */}
      {/* ========================================================= */}
      {isModalPrintDaftarOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto print-modal-root">
          <div className="bg-white rounded-2xl max-w-4xl w-full text-slate-900 shadow-2xl max-h-[85dvh] overflow-y-auto my-auto border border-slate-200 print:max-h-none print:overflow-visible print:shadow-none print:border-none print:my-0 print:max-w-none print:rounded-none">
            <div className="p-3 sm:p-4 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10 print:hidden">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                <Printer className="w-4 h-4 text-indigo-600 shrink-0" />
                Cetak Master Daftar Petugas SPPG
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="min-h-[44px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Dokumen
                </button>
                <button
                  onClick={() => setIsModalPrintDaftarOpen(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-8 print:p-0">
              <PrintableReportShell
                kop={
                  <GlobalReportHeader
                    documentTypeId="laporan-keuangan"
                    title="DAFTAR PETUGAS & BESARAN GAJI HARIAN"
                    showMetaGrid={false}
                    className="mb-4"
                  />
                }
              >
                <div className="space-y-6">

              <div className="w-full overflow-x-auto print:overflow-visible">
                <table className="w-full text-xs border border-slate-300 min-w-[600px] print:min-w-0">
                <thead>
                  <tr className="bg-slate-100 font-bold border-b border-slate-300 text-slate-800">
                    <th className="py-2 px-2 text-center w-12 border-r border-slate-300">Nomer</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Nama Petugas</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Jabatan</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Alamat Lengkap</th>
                    <th className="py-2 px-3 text-right border-r border-slate-300">Besaran Gaji Harian</th>
                    <th className="py-2 px-2 text-center w-16">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {syncedPetugasList.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-2 text-center font-bold border-r border-slate-200">#{p.nomor}</td>
                      <td className="py-2 px-3 font-bold border-r border-slate-200 text-slate-900">{p.nama}</td>
                      <td className="py-2 px-3 border-r border-slate-200">{p.jabatan}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-slate-600">{p.alamat}</td>
                      <td className="py-2 px-3 text-right font-bold text-emerald-800 border-r border-slate-200 font-mono">
                        {formatRupiah(p.besaranGaji)} / hari
                      </td>
                      <td className="py-2 px-2 text-center font-semibold text-[10px]">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>

              <DocumentSignatures
                documentTypeId="laporan-keuangan"
                divisiList={masterDivisiList}
              />
                </div>
              </PrintableReportShell>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: CETAK REKAPITULASI ABSENSI HARIAN PETUGAS SPPG */}
      {/* ========================================================= */}
      {isModalPrintAbsensiOpen && rekapAbsensi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto print-modal-root">
          <div className="bg-white rounded-2xl max-w-4xl w-full text-slate-900 shadow-2xl max-h-[85dvh] overflow-y-auto my-auto border border-slate-200 print:max-h-none print:overflow-visible print:shadow-none print:border-none print:my-0 print:max-w-none print:rounded-none">
            {/* Top Toolbar (hidden on print) */}
            <div className="p-3 sm:p-4 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10 print:hidden">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                <Printer className="w-4 h-4 text-indigo-600 shrink-0" />
                Pratinjau Lembar Rekapitulasi Absensi & Kehadiran Petugas SPPG
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="min-h-[44px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Lembar Absensi
                </button>
                <button
                  onClick={() => setIsModalPrintAbsensiOpen(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Document Body */}
            <div className="p-4 sm:p-8 font-sans print:p-0">
              <PrintableReportShell
                kop={
                  <GlobalReportHeader
                    documentTypeId="laporan-keuangan"
                    title="LEMBAR REKAPITULASI ABSENSI & FILTER KEHADIRAN HARIAN PETUGAS"
                    subTitle={`HARI & TANGGAL: ${formatHariTanggalIndo(selectedTanggal).toUpperCase()}`}
                    showMetaGrid={false}
                    className="mb-4"
                  />
                }
              >
                <div className="space-y-6">

              {/* Attendance Statistics Summary Box */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs print:grid-cols-4">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <span className="text-slate-500 font-medium">Total Petugas:</span>
                  <div className="text-base font-bold text-slate-900">{rekapAbsensi.totalPetugas} Orang</div>
                </div>
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <span className="text-emerald-700 font-medium">Masuk Kerja (Diterbitkan Slip):</span>
                  <div className="text-base font-bold text-emerald-800">
                    {rekapAbsensi.totalMasuk} Orang ({rekapAbsensi.totalHadir} Hadir, {rekapAbsensi.totalSetengahHari} 1/2 Hari)
                  </div>
                </div>
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg">
                  <span className="text-rose-700 font-medium">Tidak Masuk (Difilter Keluar):</span>
                  <div className="text-base font-bold text-rose-800">
                    {rekapAbsensi.totalTidakMasuk} Orang ({rekapAbsensi.totalSakit} Sakit, {rekapAbsensi.totalIzin} Izin, {rekapAbsensi.totalAlpha} Alpha)
                  </div>
                </div>
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg">
                  <span className="text-indigo-700 font-medium">Tingkat Kehadiran:</span>
                  <div className="text-base font-bold text-indigo-900">
                    {Math.round(((rekapAbsensi.totalMasuk) / (rekapAbsensi.totalPetugas || 1)) * 100)}%
                  </div>
                </div>
              </div>

              {/* Attendance Details Table */}
              <div className="w-full overflow-x-auto print:overflow-visible">
                <table className="w-full text-xs border border-slate-300 min-w-[680px] print:min-w-0">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <th className="py-2 px-2 text-center border-r border-slate-300 w-10">No</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Nama Petugas</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Jabatan</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300 w-24">Status Kehadiran</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300 w-16">Jam Masuk</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300 w-16">Jam Keluar</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Keterangan / Alasan</th>
                    <th className="py-2 px-3 text-center border-r border-slate-300 w-28">Status Slip Gaji</th>
                    <th className="py-2 px-3 text-center w-24">Paraf</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rekapAbsensi.items.map((it, idx) => (
                    <tr
                      key={it.petugasId}
                      className={it.statusAbsensi !== 'Hadir' && it.statusAbsensi !== 'Setengah Hari' ? 'bg-rose-50/50' : ''}
                    >
                      <td className="py-2 px-2 text-center border-r border-slate-200 font-bold">{idx + 1}</td>
                      <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-900">{it.namaPetugas}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-slate-700">{it.jabatan}</td>
                      <td className="py-2 px-2 text-center border-r border-slate-200 font-bold">
                        <span className={`px-2 py-0.5 rounded text-[10px] ${
                          it.statusAbsensi === 'Hadir' ? 'bg-emerald-100 text-emerald-800' :
                          it.statusAbsensi === 'Setengah Hari' ? 'bg-amber-100 text-amber-800' :
                          it.statusAbsensi === 'Sakit' ? 'bg-blue-100 text-blue-800' :
                          it.statusAbsensi === 'Izin' ? 'bg-purple-100 text-purple-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {it.statusAbsensi}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center border-r border-slate-200 font-mono">{it.jamMasuk}</td>
                      <td className="py-2 px-2 text-center border-r border-slate-200 font-mono">{it.jamKeluar}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-slate-600 text-[11px]">{it.keterangan || '-'}</td>
                      <td className="py-2 px-3 text-center border-r border-slate-200 font-bold text-[10px]">
                        {it.statusAbsensi === 'Hadir' || it.statusAbsensi === 'Setengah Hari' ? (
                          <span className="text-emerald-700">Diterbitkan Slip</span>
                        ) : (
                          <span className="text-rose-700">Difilter (Tidak Ada Slip)</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center text-slate-400 font-mono text-[10px]">
                        {idx + 1}. .........
                      </td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>

              {/* Lampiran Rekap GPS, Scan Wajah & Pengajuan Izin bila ada */}
              {gpsRekapList.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Hasil Verifikasi Scan Wajah, GPS &amp; Pengajuan Izin
                  </div>
                  <div className="w-full overflow-x-auto print:overflow-visible">
                    <table className="w-full text-[11px] border border-slate-300 border-collapse min-w-[600px] print:min-w-0">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                        <th className="py-1.5 px-2 text-center border-r border-slate-300 w-9">No</th>
                        <th className="py-1.5 px-2 text-center border-r border-slate-300 w-16">ID PIN</th>
                        <th className="py-1.5 px-2 text-left border-r border-slate-300">Nama Petugas</th>
                        <th className="py-1.5 px-2 text-center border-r border-slate-300">Scan Masuk / Izin</th>
                        <th className="py-1.5 px-2 text-center border-r border-slate-300">Jarak / Lokasi</th>
                        <th className="py-1.5 px-2 text-center border-r border-slate-300">Scan Pulang / Alasan</th>
                        <th className="py-1.5 px-2 text-center border-r border-slate-300">Jarak Pulang</th>
                        <th className="py-1.5 px-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {gpsRekapList.map((g, idx) => (
                        <tr key={g.key}>
                          <td className="py-1.5 px-2 text-center border-r border-slate-200 font-bold">{idx + 1}</td>
                          <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono font-bold">{g.idPetugas}</td>
                          <td className="py-1.5 px-2 border-r border-slate-200 font-bold">{g.namaPetugas}</td>
                          <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono">
                            {g.masuk
                              ? `${g.masuk.jamAbsen} WIB`
                              : g.izin
                              ? `IZIN (${g.izin.kategoriIzin || 'IZIN'}) ${g.izin.jamAbsen} WIB`
                              : '-'}
                            {g.isCarryOver && g.masuk ? ` (${g.masuk.tanggal})` : ''}
                          </td>
                          <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono">
                            {g.masuk
                              ? `${g.masuk.jarakMeter.toFixed(1)}m`
                              : g.izin
                              ? g.izin.statusLokasi
                              : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono">
                            {g.pulang
                              ? `${g.pulang.jamAbsen} WIB`
                              : g.izin
                              ? g.izin.keteranganIzin || '-'
                              : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-center border-r border-slate-200 font-mono">
                            {g.pulang ? `${g.pulang.jarakMeter.toFixed(1)}m` : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-center font-bold">
                            {g.statusKelengkapan === 'Lengkap'
                              ? `Lengkap (${g.durasiKerja})`
                              : g.statusKelengkapan === 'Izin'
                              ? `Izin (${g.izin?.kategoriIzin || 'IZIN'})`
                              : g.statusKelengkapan}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tanda Tangan */}
              <DocumentSignatures
                documentTypeId="laporan-keuangan"
                divisiList={masterDivisiList}
              />
                </div>
              </PrintableReportShell>
            </div>
          </div>
        </div>
      )}

      {/* Modal Pratinjau Foto Wajah Scan GPS / Bukti Izin */}
      {gpsPhotoPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setGpsPhotoPreview(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full max-h-[85dvh] overflow-y-auto border border-slate-200 dark:border-slate-800 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {gpsPhotoPreview.namaPetugas} ({gpsPhotoPreview.idPetugas})
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {gpsPhotoPreview.tanggal} • {gpsPhotoPreview.jamAbsen} WIB •{' '}
                  {gpsPhotoPreview.jenisAbsen === 'IZIN'
                    ? `BUKTI ${gpsPhotoPreview.kategoriIzin || 'IZIN'}`
                    : gpsPhotoPreview.jenisAbsen}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGpsPhotoPreview(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-4">
              {isSafeImageSrc(gpsPhotoPreview.fotoWajah) ? (
                gpsPhotoPreview.jenisAbsen === 'IZIN' ? (
                  <img
                    src={gpsPhotoPreview.fotoWajah}
                    alt={`Bukti Izin ${gpsPhotoPreview.namaPetugas}`}
                    className="w-full max-h-80 rounded-xl object-contain border border-amber-300 bg-slate-50"
                  />
                ) : (
                  <img
                    src={gpsPhotoPreview.fotoWajah}
                    alt={`Foto ${gpsPhotoPreview.namaPetugas}`}
                    className="w-64 h-64 rounded-full object-cover border-4 border-emerald-500"
                  />
                )
              ) : (
                <div className="w-64 h-64 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <AlertCircle className="w-8 h-8" />
                </div>
              )}

              {gpsPhotoPreview.jenisAbsen === 'IZIN' && gpsPhotoPreview.keteranganIzin && (
                <div className="w-full text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-amber-950 dark:text-amber-200">
                  <div className="text-[10px] font-bold uppercase opacity-75 mb-0.5">Alasan Izin</div>
                  <div className="font-medium">{gpsPhotoPreview.keteranganIzin}</div>
                </div>
              )}

              <div className="w-full text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  {gpsPhotoPreview.jenisAbsen === 'IZIN'
                    ? gpsPhotoPreview.statusLokasi || 'Input Izin'
                    : `Jarak: ${gpsPhotoPreview.jarakMeter.toFixed(1)} meter`}
                </span>
                {(gpsPhotoPreview.latitude !== 0 || gpsPhotoPreview.longitude !== 0) && (
                  <a
                    href={`https://www.google.com/maps?q=${gpsPhotoPreview.latitude},${gpsPhotoPreview.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                  >
                    <span>Buka Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 7: TAMBAH PETUGAS MASSAL (MENDUKUNG 50+ DATA SEKALIGUS) */}
      {/* ========================================================= */}
      {isModalBatchPetugasOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[85dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base truncate">
                    Tambah Banyak Petugas Sekaligus (Input Massal)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Masukkan belasan hingga 50+ petugas sekaligus tanpa batasan jumlah. Nomer urut lanjutan mulai dari #{computeNextNomorPetugas(petugasList)}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalBatchPetugasOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {batchError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{batchError}</span>
                </div>
              )}

              {/* Mode Switcher & Defaults */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Mode Input
                  </label>
                  <div className="flex rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setBatchMode('rows')}
                      className={`flex-1 py-1.5 px-2 text-xs font-bold cursor-pointer ${
                        batchMode === 'rows'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      Tabel Banyak Baris
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchMode('paste')}
                      className={`flex-1 py-1.5 px-2 text-xs font-bold cursor-pointer ${
                        batchMode === 'paste'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      Tempel Daftar Nama
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Jabatan Default
                  </label>
                  <select
                    value={batchDefaultJabatan}
                    onChange={e => {
                      const val = e.target.value;
                      setBatchDefaultJabatan(val);
                      setBatchRows(prev => prev.map(r => (!r.nama.trim() ? { ...r, jabatan: val } : r)));
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {availableJabatanList.map(j => (
                      <option key={j} value={j}>{j}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Gaji Harian Default (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={batchDefaultGaji}
                    onChange={e => {
                      const val = Number(e.target.value) || 0;
                      setBatchDefaultGaji(val);
                      setBatchRows(prev => prev.map(r => (!r.nama.trim() ? { ...r, besaranGaji: val } : r)));
                    }}
                    className="w-full px-3 py-1.5 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {batchMode === 'rows' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      Baris terisi: <strong className="text-emerald-600">{batchRows.filter(r => r.nama.trim()).length}</strong> dari {batchRows.length} baris
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddBatchRows(5)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        +5 Baris
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddBatchRows(10)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        +10 Baris
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddBatchRows(25)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      >
                        +25 Baris (Sampai 50+)
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                          <th className="py-2 px-2.5 text-center w-12">No</th>
                          <th className="py-2 px-2.5">Nama Lengkap Petugas *</th>
                          <th className="py-2 px-2.5 w-48">Jabatan</th>
                          <th className="py-2 px-2.5 w-32">Gaji / Hari</th>
                          <th className="py-2 px-2.5">Alamat (Opsional)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {batchRows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                            <td className="py-1.5 px-2 text-center font-mono text-slate-400">
                              {petugasList.length + idx + 1}
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                placeholder={`Nama petugas #${petugasList.length + idx + 1}`}
                                value={row.nama}
                                onChange={e => {
                                  const val = e.target.value;
                                  setBatchRows(prev => prev.map((r, i) => (i === idx ? { ...r, nama: val } : r)));
                                }}
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <select
                                value={row.jabatan}
                                onChange={e => {
                                  const val = e.target.value;
                                  setBatchRows(prev => prev.map((r, i) => (i === idx ? { ...r, jabatan: val } : r)));
                                }}
                                className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                              >
                                {availableJabatanList.map(j => (
                                  <option key={j} value={j}>{j}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="number"
                                min={0}
                                step={5000}
                                value={row.besaranGaji}
                                onChange={e => {
                                  const val = Number(e.target.value) || 0;
                                  setBatchRows(prev => prev.map((r, i) => (i === idx ? { ...r, besaranGaji: val } : r)));
                                }}
                                className="w-full px-2 py-1.5 font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                placeholder="-"
                                value={row.alamat}
                                onChange={e => {
                                  const val = e.target.value;
                                  setBatchRows(prev => prev.map((r, i) => (i === idx ? { ...r, alamat: val } : r)));
                                }}
                                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Tempel daftar nama petugas (1 baris = 1 petugas). Bisa langsung daftar nama saja, atau format{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">Nama | Jabatan | Gaji | Alamat</code>.
                  </div>
                  <textarea
                    rows={10}
                    placeholder={'Contoh:\nAhmad Fauzi\nSiti Fatimah | Divisi Persiapan | 100000 | Desa Krejengan\nBudi Santoso | Divisi Pengolahan | 120000'}
                    value={batchPasteText}
                    onChange={e => setBatchPasteText(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-emerald-500 text-slate-900 dark:text-white"
                  />
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Terdeteksi {parsedPasteItems.length} petugas siap ditambahkan (total setelah simpan: {petugasList.length + parsedPasteItems.length} petugas).
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-500">
                Total terhimpun saat ini: <strong>{petugasList.length}</strong> petugas
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setIsModalBatchPetugasOpen(false)}
                  disabled={isSavingBatch}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSavingBatch}
                  onClick={handleSaveBatchPetugas}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/30 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {isSavingBatch
                    ? 'Menyimpan...'
                    : `Simpan Semua (${batchMode === 'paste' ? parsedPasteItems.length : batchRows.filter(r => r.nama.trim()).length} Petugas)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        cancelText={confirmModal.cancelText}
        danger={confirmModal.danger}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={async () => {
          await confirmModal.onConfirm();
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }}
      />
    </div>
  );
};

export default PetugasView;
