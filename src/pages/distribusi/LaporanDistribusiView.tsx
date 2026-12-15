import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Truck,
  ClipboardEdit,
  TableProperties,
  UserCheck,
  Calendar,
  Clock,
  Building2,
  Users,
  Camera,
  Upload,
  Save,
  CheckCircle2,
  Search,
  Printer,
  FileText,
  Filter,
  Plus,
  Trash2,
  Edit,
  Eye,
  EyeOff,
  KeyRound,
  X,
  Phone,
  CreditCard,
  AlertCircle,
  Image as ImageIcon,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  Share2,
  Copy,
  Download,
  Send,
  Database,
  LogOut
} from 'lucide-react';
import { DriverStaff, DistributionReport, BeneficiaryLocation, DailyBeneficiaryRecord } from '../../types';
import { GlobalReportHeader } from '../../components/document/GlobalReportHeader';
import { GlobalReportFooter } from '../../components/document/GlobalReportFooter';
import { DocumentSignatures } from '../../components/document/DocumentSignatures';
import { PrintableReportShell } from '../../components/document/PrintableReportShell';
import { getAuthHeaders } from '../../lib/authHeaders';
import {
  compressImageByMaxWidthToJpeg,
  compressImageUrlByMaxWidthToJpeg,
  dataUrlToJpegBlob,
  isSafeImageSrc,
  type CompressedImageData,
} from '../../utils/imageCompression';
import { buildDistribusiCaption } from '../../utils/distribusiShareHelper';
import { MasterDetailLayout } from '../../components/layout/MasterDetailLayout';
import { useAuth } from '../../context/AuthContext';
import {
  formatRealtimeDateId,
  getLocalDateInputValue,
  shiftDateInputValue,
  useRealtimeClock,
} from '../../utils/realtimeDate';

function createLocalSamplePhoto(
  type: 'pengiriman' | 'penjemputan',
  instansi?: string,
  tanggal?: string
): CompressedImageData {
  const width = 800;
  const height = 533;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  const isDelivery = type === 'pengiriman';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, isDelivery ? '#1d4ed8' : '#0f766e');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(width - 90, 95, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(110, height - 60, 110, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(48, 56, width - 96, height - 112);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 56, width - 96, height - 112);

  ctx.fillStyle = isDelivery ? '#93c5fd' : '#5eead4';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('PORTAL SPPG • DOKUMENTASI RESMI', 84, 120);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(
    isDelivery ? 'Dokumentasi Pengiriman Ompreng' : 'Dokumentasi Penjemputan Ompreng',
    84,
    185
  );

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '24px sans-serif';
  ctx.fillText(`Sasaran: ${(instansi || 'Sekolah / Instansi SPPG').slice(0, 42)}`, 84, 255);
  ctx.fillText(`Tanggal: ${tanggal || getLocalDateInputValue()}`, 84, 298);

  ctx.fillStyle = isDelivery ? '#2563eb' : '#0d9488';
  ctx.fillRect(84, 345, 290, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(isDelivery ? 'STATUS: SERAH TERIMA' : 'STATUS: TARIK OMPRENG', 102, 376);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const sizeKb = Math.max(1, Math.round((base64.length * 0.75) / 1024));

  return {
    dataUrl,
    base64,
    mimeType: 'image/jpeg',
    sizeKb,
  };
}

async function prepareCompressedDistributionPhoto(
  file: File | null,
  currentSrc: string
): Promise<CompressedImageData | null> {
  if (file) {
    return compressImageByMaxWidthToJpeg(file, 800, 0.8);
  }
  const trimmed = String(currentSrc || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/jpeg;base64,')) {
    const base64 = trimmed.split(',')[1] || '';
    const sizeKb = Math.max(1, Math.round((base64.length * 0.75) / 1024));
    if (sizeKb <= 250) {
      return {
        dataUrl: trimmed,
        base64,
        mimeType: 'image/jpeg',
        sizeKb,
      };
    }
  }
  try {
    return await compressImageUrlByMaxWidthToJpeg(trimmed, 800, 0.8);
  } catch {
    // Pertahankan URL atau data gambar lama jika sumber eksternal tidak mengizinkan CORS canvas
    return {
      dataUrl: trimmed,
      base64: trimmed.startsWith('data:') ? (trimmed.split(',')[1] || '') : '',
      mimeType: 'image/jpeg',
      sizeKb: 0,
    };
  }
}

function normalizeTimeForInput(raw?: string, fallback = ''): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\./g, ':')
    .replace(/\s*WIB$/i, '');
  const match = cleaned.match(/(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return fallback;
  }
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

interface LaporanDistribusiViewProps {
  currentPath?: string;
  onNavigate?: (path: string) => void;
}

export const LaporanDistribusiView: React.FC<LaporanDistribusiViewProps> = ({
  currentPath = '/laporan-distribusi/form',
  onNavigate
}) => {
  const { user, token: authToken, isAuthLoading } = useAuth();
  const isAdminPenuh = Boolean(
    user &&
      authToken &&
      (user.role === 'Admin Penuh' || user.role === 'Super Admin')
  );

  // Determine active tab based on path
  const getActiveTab = (path: string): 'form' | 'data' | 'driver' => {
    if (path.includes('/data')) return 'data';
    if (path.includes('/driver')) return 'driver';
    return 'form';
  };

  const initialTab = getActiveTab(currentPath);
  const [activeTab, setActiveTab] = useState<'form' | 'data' | 'driver'>(
    !user && initialTab === 'driver' ? 'form' : initialTab
  );
  const [detailMode, setDetailMode] = useState<'form' | 'report' | 'table' | 'driver'>(
    initialTab === 'data' ? 'table' : user && initialTab === 'driver' ? 'driver' : 'form'
  );
  const [mobileShowDetail, setMobileShowDetail] = useState<boolean>(initialTab === 'form');

  useEffect(() => {
    const rawTab = getActiveTab(currentPath);
    const nextTab = !user && rawTab === 'driver' ? 'form' : rawTab;
    setActiveTab(nextTab);
    if (nextTab === 'data') {
      setDetailMode('table');
    } else if (nextTab === 'driver') {
      setDetailMode('driver');
    } else {
      setDetailMode('form');
    }
  }, [currentPath, user]);

  const handleTabChange = (tab: 'form' | 'data' | 'driver') => {
    const targetTab = !user && tab === 'driver' ? 'form' : tab;
    setActiveTab(targetTab);
    if (targetTab === 'data') setDetailMode('table');
    else if (targetTab === 'driver') setDetailMode('driver');
    else {
      setDetailMode('form');
      setFormData((prev) => ({ ...prev, tanggal: getLocalDateInputValue() }));
    }
    if (onNavigate) {
      onNavigate(`/laporan-distribusi/${targetTab}`);
    }
  };

  // Local State Arrays (dimuat hanya setelah melewati gerbang masuk ID Petugas)
  const [reports, setReports] = useState<DistributionReport[]>([]);
  const [drivers, setDrivers] = useState<DriverStaff[]>([]);
  const [locations, setLocations] = useState<BeneficiaryLocation[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Alert & Toast State
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ type, text });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // --- FORM DISTRIBUSI STATE ---
  const { todayInput: todayStr } = useRealtimeClock(`${currentPath}:${activeTab}`, 30000);
  const lastAutoSyncTodayRef = useRef<string>(todayStr);
  const [formData, setFormData] = useState({
    tanggal: getLocalDateInputValue(),
    driverId: '',
    instansiId: '',
    namaInstansi: '',
    jumlahPenerimaManfaat: 0,
    jamPengiriman: '07:30',
    jamPenjemputan: '11:30',
    dokPengiriman: '',
    dokPenjemputan: '',
    catatan: '',
    status: 'Selesai' as 'Selesai' | 'Dalam Proses' | 'Dibatalkan'
  });

  const [selectedLocationDetail, setSelectedLocationDetail] = useState<string>('');
  const [dailyBeneficiaries, setDailyBeneficiaries] = useState<DailyBeneficiaryRecord[]>([]);
  const [isSyncedFromDaily, setIsSyncedFromDaily] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [dokPengirimanFile, setDokPengirimanFile] = useState<File | null>(null);
  const [dokPenjemputanFile, setDokPenjemputanFile] = useState<File | null>(null);
  const [submitStatus, setSubmitStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [lastSavedResult, setLastSavedResult] = useState<{
    report: DistributionReport;
    caption: string;
    fotoPengiriman: string;
    fotoPenjemputan: string;
    mysqlSaved: boolean;
    telegramStatus: string;
  } | null>(null);
  const [isPreparingShare, setIsPreparingShare] = useState<string | null>(null);

  // --- GERBANG MASUK & SESI ID PETUGAS DISTRIBUSI ---
  const [distribusiSession, setDistribusiSession] = useState<{
    token: string;
    idPetugas: string;
    nama: string;
    jabatan?: string;
    divisi?: string;
  } | null>(null);
  const [gateIdInput, setGateIdInput] = useState<string>('');
  const [showGateId, setShowGateId] = useState<boolean>(false);
  const [isEnteringGate, setIsEnteringGate] = useState<boolean>(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const gateInputRef = useRef<HTMLInputElement | null>(null);

  const hasDistribusiAccess = isAdminPenuh || Boolean(distribusiSession?.token);

  const getDistribusiHeaders = (
    tokenOverride?: string,
    extraHeaders: Record<string, string> = {}
  ): Record<string, string> => {
    const activeToken = tokenOverride || distribusiSession?.token || '';
    const base = getAuthHeaders(extraHeaders);
    if (activeToken) {
      base['x-distribusi-token'] = activeToken;
      if (!base.Authorization) {
        base.Authorization = `Bearer ${activeToken}`;
      }
    } else if (authToken && !base.Authorization) {
      base.Authorization = `Bearer ${authToken}`;
    }
    return base;
  };

  // --- DATA DISTRIBUSI FILTER STATE ---
  const [filterStartDate, setFilterStartDate] = useState<string>(todayStr);
  const [filterEndDate, setFilterEndDate] = useState<string>(todayStr);
  const [filterPreset, setFilterPreset] = useState<'today' | 'week' | 'month' | 'all' | 'custom'>('today');
  const [selectedDistributorFilter, setSelectedDistributorFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoadingHistoryFilter, setIsLoadingHistoryFilter] = useState<boolean>(false);
  const [selectedReportDetail, setSelectedReportDetail] = useState<DistributionReport | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);

  // --- DRIVER SUB MENU STATE ---
  const [isDriverModalOpen, setIsDriverModalOpen] = useState<boolean>(false);
  const [editingDriver, setEditingDriver] = useState<DriverStaff | null>(null);
  const [driverFormData, setDriverFormData] = useState({
    nama: '',
    telepon: '',
    noSim: '',
    kendaraan: '',
    platNomor: '',
    foto: '',
    status: 'Aktif' as 'Aktif' | 'Tugas' | 'Nonaktif',
    catatan: ''
  });

  // --- EDIT LAPORAN DISTRIBUSI MODAL STATE ---
  const [editingReport, setEditingReport] = useState<DistributionReport | null>(null);
  const [isSavingReportEdit, setIsSavingReportEdit] = useState<boolean>(false);
  const [editModalError, setEditModalError] = useState<string | null>(null);
  const [editDokPengirimanFile, setEditDokPengirimanFile] = useState<File | null>(null);
  const [editDokPenjemputanFile, setEditDokPenjemputanFile] = useState<File | null>(null);
  const [editReportFormData, setEditReportFormData] = useState({
    tanggal: todayStr,
    driverId: '',
    driverNamaCustom: '',
    instansiId: '',
    namaInstansi: '',
    jumlahPenerimaManfaat: 0,
    jamPengiriman: '07:30',
    jamPenjemputan: '11:30',
    dokPengiriman: '',
    dokPenjemputan: '',
    catatan: '',
    status: 'Selesai' as 'Selesai' | 'Dalam Proses' | 'Dibatalkan',
  });

  const fetchDriversFromPetugas = async (showToastFeedback = false, tokenOverride?: string) => {
    const activeToken = tokenOverride || distribusiSession?.token;
    if (!tokenOverride && !hasDistribusiAccess) return;
    try {
      const resDrivers = await fetch('/api/v1/distribusi/drivers', {
        headers: getDistribusiHeaders(activeToken),
      });
      if (resDrivers.ok) {
        const json = await resDrivers.json();
        const nextDrivers: DriverStaff[] = Array.isArray(json.data) ? json.data : [];
        setDrivers(nextDrivers);
        if (showToastFeedback) {
          showToast(
            `Berhasil menyinkronkan ${nextDrivers.length} petugas Divisi Distribusi / Ketua Divisi Distribusi dari Daftar Petugas.`,
            'success'
          );
        }
      }
    } catch (err) {
      console.error('Error syncing drivers from Daftar Petugas:', err);
      if (showToastFeedback) {
        showToast('Gagal menyinkronkan data petugas driver.', 'error');
      }
    }
  };

  const fetchInitialData = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || distribusiSession?.token;
    if (!tokenOverride && !hasDistribusiAccess) return;
    setLoading(true);
    try {
      await fetchDriversFromPetugas(false, activeToken);

      const resReports = await fetch('/api/laporan-distribusi', {
        headers: getDistribusiHeaders(activeToken),
      });
      if (resReports.ok) {
        const json = await resReports.json();
        if (json.data) setReports(json.data);
      }

      const resLocs = await fetch('/api/v1/penerima-manfaat/locations', {
        headers: getDistribusiHeaders(activeToken),
      });
      if (resLocs.ok) {
        const json = await resLocs.json();
        if (json.data && json.data.length > 0) {
          setLocations(json.data);
        }
      }
    } catch (err) {
      console.error('Error fetching distribution data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Bersihkan state laporan jika sesi akses berakhir
  useEffect(() => {
    if (isAuthLoading) return;
    if (!hasDistribusiAccess) {
      setReports([]);
      setDrivers([]);
      setSelectedReportDetail(null);
    }
  }, [hasDistribusiAccess, isAuthLoading]);

  // Muat data distribusi otomatis untuk sesi Admin Penuh atau setelah petugas melewati gerbang ID Petugas
  useEffect(() => {
    if (!hasDistribusiAccess) return;
    void fetchInitialData(distribusiSession?.token);
  }, [hasDistribusiAccess, distribusiSession?.token, authToken]);

  useEffect(() => {
    if (!hasDistribusiAccess) return;
    if (activeTab === 'driver' || activeTab === 'form') {
      void fetchDriversFromPetugas(false, distribusiSession?.token);
    }
  }, [activeTab, hasDistribusiAccess, distribusiSession?.token]);

  // Sinkronkan riwayat laporan dari server MySQL saat filter rentang tanggal / armada berubah di tab Riwayat
  useEffect(() => {
    if (!hasDistribusiAccess || activeTab !== 'data') return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoadingHistoryFilter(true);
      try {
        const params = new URLSearchParams();
        const effectiveStart =
          filterStartDate && filterEndDate && filterStartDate > filterEndDate
            ? filterEndDate
            : filterStartDate;
        const effectiveEnd =
          filterStartDate && filterEndDate && filterStartDate > filterEndDate
            ? filterStartDate
            : filterEndDate;

        if (effectiveStart) params.set('startDate', effectiveStart);
        if (effectiveEnd) params.set('endDate', effectiveEnd);
        if (selectedDistributorFilter) params.set('distributor', selectedDistributorFilter);

        const qs = params.toString();
        const res = await fetch(`/api/laporan-distribusi${qs ? `?${qs}` : ''}`, {
          headers: getDistribusiHeaders(distribusiSession?.token),
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        if (json?.success && Array.isArray(json.data)) {
          setReports((prev) => {
            const byId = new Map<string, DistributionReport>();
            for (const item of prev) byId.set(item.id, item);
            for (const item of json.data as DistributionReport[]) {
              byId.set(item.id, item);
            }
            return Array.from(byId.values());
          });
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Error syncing filtered distribution history:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingHistoryFilter(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasDistribusiAccess, distribusiSession?.token, activeTab, filterStartDate, filterEndDate, selectedDistributorFilter]);

  // Pre-fill default driver atau sesuaikan otomatis dengan nama petugas sesi saat driver belum dipilih
  useEffect(() => {
    if (drivers.length === 0) return;
    if (distribusiSession?.nama) {
      const normOfficer = distribusiSession.nama.trim().toLowerCase();
      const matchingDriver = drivers.find((d) => {
        const dName = (d.nama || '').trim().toLowerCase();
        return dName === normOfficer || (normOfficer && dName.startsWith(normOfficer));
      });
      if (matchingDriver && !formData.driverId) {
        setFormData((prev) => ({ ...prev, driverId: matchingDriver.id }));
        return;
      }
    }
    if (!formData.driverId) {
      const activeDriver = drivers.find(d => d.status === 'Aktif') || drivers[0];
      if (activeDriver) {
        setFormData(prev => ({ ...prev, driverId: activeDriver.id }));
      }
    }
  }, [drivers, distribusiSession?.nama, formData.driverId]);

  // Fetch Daily Beneficiaries whenever formData.tanggal changes (setelah akses distribusi aktif)
  useEffect(() => {
    if (!hasDistribusiAccess) return;
    let active = true;
    const fetchDailyByDate = async () => {
      if (!formData.tanggal) return;
      try {
        const res = await fetch(`/api/v1/penerima-manfaat/by-date?tanggal=${formData.tanggal}`, {
          headers: getDistribusiHeaders(distribusiSession?.token),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (active && json.success && Array.isArray(json.records)) {
          setDailyBeneficiaries(json.records);
        } else if (active) {
          setDailyBeneficiaries([]);
        }
      } catch (err) {
        console.warn('Error fetching daily beneficiaries for distribution:', err);
        if (active) setDailyBeneficiaries([]);
      }
    };
    fetchDailyByDate();
    return () => {
      active = false;
    };
  }, [distribusiSession?.token, formData.tanggal]);

  // Helper to resolve beneficiary count for a location based on selected date's daily records
  const getBeneficiaryCountForLocation = (loc: BeneficiaryLocation): { count: number; synced: boolean } => {
    const matchingRecords = dailyBeneficiaries.filter(
      r => r.locationId === loc.id || r.namaInstansi?.toLowerCase() === loc.namaInstansi?.toLowerCase()
    );
    if (matchingRecords.length > 0) {
      const totalDaily = matchingRecords.reduce((sum, r) => sum + (Number(r.totalPenerima) || 0), 0);
      return { count: totalDaily, synced: true };
    }
    const defaultCount = loc.defaultJumlah ||
      ((loc.kategoriBreakdown?.siswa || 0) + (loc.kategoriBreakdown?.guru || 0)) ||
      0;
    return { count: defaultCount, synced: false };
  };

  // Daftar lembaga yang belum terinput pada tanggal terpilih
  const reportedInstansiForDate = useMemo(() => {
    const selectedDate = String(formData.tanggal || '').trim();
    const reportedIds = new Set<string>();
    const reportedNames = new Set<string>();

    for (const rep of reports) {
      if (String(rep.tanggal || '').trim() !== selectedDate) continue;
      const repInstansiId = String(rep.instansiId || '').trim();
      if (repInstansiId && repInstansiId !== 'CUSTOM') {
        reportedIds.add(repInstansiId);
      }
      const repName = String(rep.namaInstansi || (rep as any).sekolah || '')
        .trim()
        .toLowerCase();
      if (repName) {
        reportedNames.add(repName);
      }
    }

    return { reportedIds, reportedNames };
  }, [reports, formData.tanggal]);

  const availableLocations = useMemo(() => {
    return locations.filter(loc => {
      const locId = String(loc.id || '').trim();
      const locName = String(loc.namaInstansi || '').trim().toLowerCase();
      if (locId && reportedInstansiForDate.reportedIds.has(locId)) return false;
      if (locName && reportedInstansiForDate.reportedNames.has(locName)) return false;
      return true;
    });
  }, [locations, reportedInstansiForDate]);

  // Reset pilihan lembaga jika tanggal berubah atau lembaga tersebut sudah terinput
  useEffect(() => {
    if (!formData.instansiId && !formData.namaInstansi) return;
    const selectedId = String(formData.instansiId || '').trim();
    const selectedName = String(formData.namaInstansi || '').trim().toLowerCase();
    const alreadyReported =
      (selectedId && selectedId !== 'CUSTOM' && reportedInstansiForDate.reportedIds.has(selectedId)) ||
      (selectedName && reportedInstansiForDate.reportedNames.has(selectedName));

    if (alreadyReported) {
      setFormData(prev => ({
        ...prev,
        instansiId: '',
        namaInstansi: '',
        jumlahPenerimaManfaat: 0
      }));
      setSelectedLocationDetail('');
      setIsSyncedFromDaily(false);
    }
  }, [reportedInstansiForDate, formData.instansiId, formData.namaInstansi]);

  // Auto-update jumlahPenerimaManfaat when date/dailyBeneficiaries change and an instansi is already selected
  useEffect(() => {
    if (!formData.instansiId || formData.instansiId === 'CUSTOM') return;
    const loc = locations.find(l => l.id === formData.instansiId || l.namaInstansi === formData.namaInstansi);
    if (loc) {
      const { count, synced } = getBeneficiaryCountForLocation(loc);
      setFormData(prev => (
        prev.jumlahPenerimaManfaat !== count ? { ...prev, jumlahPenerimaManfaat: count } : prev
      ));
      setIsSyncedFromDaily(synced);
      setSelectedLocationDetail(
        `Kelompok: ${loc.groupNama || 'Sasaran Utama'} | Alamat: ${loc.alamat || 'Area Kraksaan'} | Kontak: ${loc.kontak || '-'}`
      );
    }
  }, [dailyBeneficiaries, locations, formData.instansiId]);

  // Handle Selection of School / Instansi from Dropdown (Penerima Manfaat Data Binding)
  const handleSelectInstansi = (instansiNamaOrId: string) => {
    if (!instansiNamaOrId) {
      setFormData(prev => ({
        ...prev,
        instansiId: '',
        namaInstansi: '',
        jumlahPenerimaManfaat: 0
      }));
      setSelectedLocationDetail('');
      setIsSyncedFromDaily(false);
      return;
    }

    // Find location matching id or namaInstansi
    const loc = locations.find(l => l.id === instansiNamaOrId || l.namaInstansi === instansiNamaOrId);

    if (loc) {
      const { count, synced } = getBeneficiaryCountForLocation(loc);

      setFormData(prev => ({
        ...prev,
        instansiId: loc.id,
        namaInstansi: loc.namaInstansi,
        jumlahPenerimaManfaat: count
      }));
      setIsSyncedFromDaily(synced);

      setSelectedLocationDetail(
        `Kelompok: ${loc.groupNama || 'Sasaran Utama'} | Alamat: ${loc.alamat || 'Area Kraksaan'} | Kontak: ${loc.kontak || '-'}`
      );
    } else {
      // Custom entry fallback
      setFormData(prev => ({
        ...prev,
        instansiId: 'CUSTOM',
        namaInstansi: instansiNamaOrId,
      }));
      setSelectedLocationDetail('');
      setIsSyncedFromDaily(false);
    }
  };

  // Image File Upload Helper (kompres langsung di browser max lebar 800px JPEG 0.8)
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, field: 'dokPengiriman' | 'dokPenjemputan') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 15MB.', 'error');
      return;
    }

    if (field === 'dokPengiriman') {
      setDokPengirimanFile(file);
    } else {
      setDokPenjemputanFile(file);
    }

    try {
      const compressed = await compressImageByMaxWidthToJpeg(file, 800, 0.8);
      setFormData(prev => ({ ...prev, [field]: compressed.dataUrl }));
      showToast(`Foto dokumentasi dikompres (${compressed.sizeKb} KB) & siap disimpan.`, 'info');
    } catch (err: any) {
      showToast(err?.message || 'Gagal memproses kompresi foto dokumentasi.', 'error');
    }
  };

  const getReportCaption = (rep: DistributionReport) =>
    buildDistribusiCaption({
      namaSekolah: rep.namaInstansi,
      tanggal: rep.tanggal,
      jamKirim: rep.jamPengiriman,
      jamJemput: rep.jamPenjemputan,
      jumlahPorsi: rep.jumlahPenerimaManfaat,
      distributor: rep.driverNama,
      catatan: rep.catatan,
    });

  const handleCopyCaption = async (rep: DistributionReport, overrideCaption?: string) => {
    const caption = overrideCaption || getReportCaption(rep);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(caption);
      } else {
        const ta = document.createElement('textarea');
        ta.value = caption;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast('Teks laporan distribusi berhasil disalin untuk WhatsApp.', 'success');
    } catch {
      showToast('Gagal menyalin teks ke clipboard.', 'error');
    }
  };

  const prepareJpegPhotoFile = async (
    imageSrc: string | undefined,
    fileName: string
  ): Promise<{ file: File; blob: Blob } | null> => {
    const trimmed = String(imageSrc || '').trim();
    if (!trimmed) return null;

    let jpegDataUrl = trimmed;
    if (!/^data:image\/jpeg;base64,/i.test(trimmed)) {
      const compressed = await compressImageUrlByMaxWidthToJpeg(trimmed, 800, 0.8);
      jpegDataUrl = compressed.dataUrl;
    }
    const blob = dataUrlToJpegBlob(jpegDataUrl);
    const file = new File([blob], fileName, { type: 'image/jpeg' });
    return { file, blob };
  };

  const triggerBlobDownload = (blob: Blob, fileName: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const handleDownloadSinglePhoto = async (
    rep: DistributionReport,
    imageSrc: string,
    kind: 'pengiriman' | 'penjemputan'
  ) => {
    try {
      const safeSchoolSlug = String(rep.namaInstansi || 'distribusi')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 40);
      const fileName = `${kind}-${safeSchoolSlug || 'distribusi'}-${rep.tanggal || todayStr}.jpg`;
      const prepared = await prepareJpegPhotoFile(imageSrc, fileName);
      if (!prepared) {
        showToast(`Foto ${kind} tidak tersedia.`, 'error');
        return;
      }
      triggerBlobDownload(prepared.blob, fileName);
      showToast(`Foto ${kind} (.jpg) berhasil diunduh.`, 'success');
    } catch (err: any) {
      showToast(err?.message || `Gagal mengunduh foto ${kind}.`, 'error');
    }
  };

  const handleShareOrDownloadPhotos = async (
    rep: DistributionReport,
    overridePhotos?: { fotoPengiriman?: string; fotoPenjemputan?: string }
  ) => {
    const shareKey = rep.id || 'last-saved';
    setIsPreparingShare(shareKey);
    try {
      const srcPengiriman = String(overridePhotos?.fotoPengiriman ?? rep.dokPengiriman ?? '').trim();
      const srcPenjemputan = String(overridePhotos?.fotoPenjemputan ?? rep.dokPenjemputan ?? '').trim();

      const safeSchoolSlug = String(rep.namaInstansi || 'distribusi')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 40);
      const dateSuffix = rep.tanggal || todayStr;

      const preparedEntries = (
        await Promise.all([
          prepareJpegPhotoFile(
            srcPengiriman,
            `pengiriman-${safeSchoolSlug || 'distribusi'}-${dateSuffix}.jpg`
          ),
          prepareJpegPhotoFile(
            srcPenjemputan,
            `penjemputan-${safeSchoolSlug || 'distribusi'}-${dateSuffix}.jpg`
          ),
        ])
      ).filter((item): item is { file: File; blob: Blob } => item !== null);

      if (preparedEntries.length === 0) {
        await handleCopyCaption(rep);
        showToast('Belum ada foto terlampir; teks laporan disalin ke clipboard.', 'info');
        return;
      }

      const files = preparedEntries.map((item) => item.file);
      const caption = getReportCaption(rep);

      const navAny = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (
        typeof navigator !== 'undefined' &&
        typeof navAny.share === 'function' &&
        (!navAny.canShare || navAny.canShare({ files }))
      ) {
        try {
          await navAny.share({
            files,
            title: `Laporan Distribusi - ${rep.namaInstansi}`,
            text: caption,
          });
          showToast(
            files.length > 1
              ? '2 file foto terpisah berhasil dibagikan.'
              : 'File foto berhasil dibagikan.',
            'success'
          );
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === 'AbortError') {
            return;
          }
          // Fallback to sequential file download below if Web Share failed
        }
      }

      preparedEntries.forEach((entry, index) => {
        if (index === 0) {
          triggerBlobDownload(entry.blob, entry.file.name);
        } else {
          setTimeout(() => {
            triggerBlobDownload(entry.blob, entry.file.name);
          }, index * 250);
        }
      });

      showToast(
        preparedEntries.length > 1
          ? '2 file foto terpisah (.jpg) berhasil diunduh.'
          : 'File foto (.jpg) berhasil diunduh.',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Gagal menyiapkan file foto distribusi.', 'error');
    } finally {
      setIsPreparingShare(null);
    }
  };

  const renderTelegramBadge = (telegramStatus?: string) => {
    const raw = String(telegramStatus || '').trim();
    if (!raw) return null;
    if (raw === 'SENT') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
          <Send className="w-2.5 h-2.5" />
          Telegram Terkirim
        </span>
      );
    }
    if (raw.startsWith('SKIPPED')) {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          title={raw}
        >
          <Send className="w-2.5 h-2.5" />
          {raw.replace(/^SKIPPED:\s*/i, 'Telegram: ')}
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
        title={raw}
      >
        <Send className="w-2.5 h-2.5" />
        {raw.startsWith('FAILED') ? 'Telegram Gagal' : raw}
      </span>
    );
  };

  const handleEnterDistribusiGate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = gateIdInput.trim().toUpperCase();
    if (!clean) {
      setGateError('Masukkan 4 karakter ID Petugas aktif terlebih dahulu.');
      gateInputRef.current?.focus();
      return;
    }
    if (!/^[A-Z]{2}\d{2}$/.test(clean)) {
      setGateError('Format ID Petugas tidak valid. Gunakan 4 karakter (2 huruf + 2 angka, contoh: HF42).');
      gateInputRef.current?.focus();
      return;
    }

    setIsEnteringGate(true);
    setGateError(null);
    try {
      const res = await fetch('/api/distribusi/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_petugas: clean, idPetugas: clean }),
      });

      const rawText = await res.text();
      let json: any = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = null;
      }

      if (res.ok && json?.success && json?.token && json?.data) {
        const nextSession = {
          token: String(json.token),
          idPetugas: String(json.data.idPetugas || clean).trim().toUpperCase(),
          nama: String(json.data.nama || '').trim(),
          jabatan: String(json.data.jabatan || '').trim(),
          divisi: String(json.data.divisi || '').trim(),
        };
        setDistribusiSession(nextSession);
        setGateIdInput('');
        setGateError(null);
        setSubmitStatus(null);
        setFormData((prev) => ({ ...prev, driverId: '' }));
        showToast(`Selamat datang, ${nextSession.nama} (${nextSession.idPetugas}).`, 'success');
        return;
      }

      const errMsg =
        json?.message || json?.error || 'ID Petugas tidak terdaftar atau sedang tidak aktif.';
      setGateError(errMsg);
    } catch {
      setGateError('Gagal terhubung ke server verifikasi ID Petugas. Periksa koneksi Anda.');
    } finally {
      setIsEnteringGate(false);
    }
  };

  const handleExitDistribusiGate = () => {
    setDistribusiSession(null);
    setReports([]);
    setDrivers([]);
    setSelectedReportDetail(null);
    setLastSavedResult(null);
    setSubmitStatus(null);
    setGateIdInput('');
    setGateError(null);
    setShowGateId(false);
    setFormData((prev) => ({
      ...prev,
      driverId: '',
      instansiId: '',
      namaInstansi: '',
      jumlahPenerimaManfaat: 0,
      dokPengiriman: '',
      dokPenjemputan: '',
      catatan: '',
    }));
    showToast('Sesi petugas ditutup. Masukkan ID Petugas untuk masuk kembali.', 'info');
  };

  // Submit Form Distribusi langsung ke POST /api/laporan-distribusi (MySQL + Telegram)
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus(null);

    if (!hasDistribusiAccess) {
      showToast('Sesi ID Petugas belum aktif. Silakan masuk terlebih dahulu.', 'error');
      return;
    }

    if (!formData.tanggal) {
      showToast('Tanggal pengiriman wajib diisi.', 'error');
      return;
    }
    if (!formData.driverId) {
      showToast('Silakan pilih Distributor / Driver.', 'error');
      return;
    }
    if (!formData.namaInstansi) {
      showToast('Silakan pilih atau isi Nama Sekolah / Instansi.', 'error');
      return;
    }

    const selectedDriver = drivers.find(d => d.id === formData.driverId);
    const distributorNama = selectedDriver?.nama?.trim() || '';
    if (!distributorNama) {
      showToast('Nama Distributor tidak ditemukan pada dropdown. Silakan pilih kembali.', 'error');
      return;
    }

    const driverFoto = selectedDriver?.foto || '';
    const driverKendaraan = selectedDriver
      ? [selectedDriver.kendaraan, selectedDriver.platNomor && selectedDriver.platNomor !== '-' ? selectedDriver.platNomor : '']
          .filter(Boolean)
          .join(' • ') || 'Armada Distribusi'
      : '';

    setIsSubmitting(true);

    try {
      // 1. Kompres fotoPengiriman dan fotoPenjemputan secara terpisah (maks lebar 800px, JPEG kualitas 0.8)
      const [compressedPengiriman, compressedPenjemputan] = await Promise.all([
        prepareCompressedDistributionPhoto(dokPengirimanFile, formData.dokPengiriman),
        prepareCompressedDistributionPhoto(dokPenjemputanFile, formData.dokPenjemputan),
      ]);

      const finalDokPengiriman = compressedPengiriman?.dataUrl || formData.dokPengiriman || '';
      const finalDokPenjemputan = compressedPenjemputan?.dataUrl || formData.dokPenjemputan || '';

      const trimmedOfficerId = distribusiSession?.idPetugas
        ? distribusiSession.idPetugas.trim().toUpperCase()
        : 'ADMIN';
      const trimmedOfficerName = distribusiSession?.nama
        ? distribusiSession.nama.trim()
        : String(user?.nama || user?.username || 'Admin Penuh').trim();
      const payload = {
        tanggal: formData.tanggal,
        id_petugas: trimmedOfficerId,
        idPetugas: trimmedOfficerId,
        id_petugas_penginput: trimmedOfficerId,
        idPetugasPenginput: trimmedOfficerId,
        kode_petugas: trimmedOfficerId,
        petugas_id: trimmedOfficerId,
        nama_petugas_pengisi: trimmedOfficerName,
        namaPetugasPengisi: trimmedOfficerName,
        nama_petugas_penginput: trimmedOfficerName,
        namaPetugasPenginput: trimmedOfficerName,
        distributor: distributorNama,
        armada: distributorNama,
        sekolah: formData.namaInstansi,
        porsi: formData.jumlahPenerimaManfaat,
        jam_kirim: formData.jamPengiriman,
        jam_jemput: formData.jamPenjemputan,
        catatan: formData.catatan,
        foto_pengiriman: finalDokPengiriman,
        foto_penjemputan: finalDokPenjemputan,
        driverId: formData.driverId,
        driverNama: distributorNama,
        driverFoto,
        driverKendaraan,
        instansiId: formData.instansiId,
        namaInstansi: formData.namaInstansi,
        jumlahPenerimaManfaat: formData.jumlahPenerimaManfaat,
        jamPengiriman: formData.jamPengiriman,
        jamPenjemputan: formData.jamPenjemputan,
        dokPengiriman: finalDokPengiriman,
        dokPenjemputan: finalDokPenjemputan,
        status: formData.status,
      };

      const res = await fetch('/api/laporan-distribusi', {
        method: 'POST',
        headers: getDistribusiHeaders(distribusiSession?.token, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let json: any = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = null;
      }

      if (res.status === 401) {
        if (distribusiSession) {
          const expiredMsg =
            json?.message ||
            'Sesi ID Petugas telah berakhir. Silakan masuk kembali menggunakan ID Petugas.';
          setDistribusiSession(null);
          setGateError(expiredMsg);
          showToast(expiredMsg, 'error');
        } else {
          const adminExpiredMsg =
            json?.message ||
            'Sesi Admin Penuh tidak valid atau telah berakhir. Silakan login ulang.';
          setSubmitStatus({ type: 'error', text: adminExpiredMsg });
          showToast(adminExpiredMsg, 'error');
        }
        return;
      }

      const isSaved = res.ok && (json?.status === 'success' || json?.success === true);
      if (isSaved) {
        const telegramStatus = String(json?.telegramStatus || '');
        const mysqlSaved = Boolean(json?.mysqlSaved ?? true);
        const savedOfficerId =
          json?.data?.idPetugasPenginput ||
          json?.data?.idPetugas ||
          trimmedOfficerId;
        const savedOfficerName =
          json?.data?.namaPetugasPenginput ||
          json?.data?.namaPetugasPengisi ||
          trimmedOfficerName;

        const savedItem: DistributionReport = {
          ...(json?.data || {}),
          id: String(json?.data?.id || json?.id || `DST-${Date.now()}`),
          tanggal: formData.tanggal,
          idPetugas: savedOfficerId,
          namaPetugasPengisi: savedOfficerName,
          idPetugasPenginput: savedOfficerId,
          namaPetugasPenginput: savedOfficerName,
          driverId: formData.driverId,
          driverNama: distributorNama,
          driverFoto,
          driverKendaraan,
          instansiId: formData.instansiId,
          namaInstansi: formData.namaInstansi,
          jumlahPenerimaManfaat: formData.jumlahPenerimaManfaat,
          jamPengiriman: formData.jamPengiriman,
          jamPenjemputan: formData.jamPenjemputan,
          dokPengiriman: finalDokPengiriman,
          dokPenjemputan: finalDokPenjemputan,
          catatan: formData.catatan,
          status: formData.status,
          telegramStatus,
          mysqlSaved,
          createdBy: json?.data?.createdBy || savedOfficerName,
          createdAt: json?.data?.createdAt || new Date().toISOString(),
        };

        setReports(prev => [savedItem, ...prev.filter(r => r.id !== savedItem.id)]);

        const generatedCaption =
          String(json?.caption || '').trim() || getReportCaption(savedItem);

        setLastSavedResult({
          report: savedItem,
          caption: generatedCaption,
          fotoPengiriman: finalDokPengiriman,
          fotoPenjemputan: finalDokPenjemputan,
          mysqlSaved,
          telegramStatus,
        });

        const noticeText =
          telegramStatus === 'SENT'
            ? 'Laporan distribusi berhasil disimpan ke MySQL dan terkirim ke Grup Telegram.'
            : 'Laporan distribusi berhasil disimpan ke database MySQL.';
        setSubmitStatus({
          type: 'success',
          text: noticeText,
        });
        showToast(noticeText, 'success');

        setFormData({
          tanggal: getLocalDateInputValue(),
          driverId: formData.driverId || drivers[0]?.id || '',
          instansiId: '',
          namaInstansi: '',
          jumlahPenerimaManfaat: 0,
          jamPengiriman: '07:30',
          jamPenjemputan: '11:30',
          dokPengiriman: '',
          dokPenjemputan: '',
          catatan: '',
          status: 'Selesai',
        });
        setDokPengirimanFile(null);
        setDokPenjemputanFile(null);
        setSelectedLocationDetail('');
      } else {
        const failMsg =
          json?.message ||
          json?.error ||
          `Gagal menyimpan laporan ke server (HTTP ${res.status}).`;
        setSubmitStatus({ type: 'error', text: failMsg });
        showToast(failMsg, 'error');
      }
    } catch (err: any) {
      console.error('Error saving distribution report:', err);
      const rawMsg = String(err?.message || '');
      const friendlyMsg = rawMsg.toLowerCase().includes('failed to fetch')
        ? 'Tidak dapat terhubung ke server API aplikasi. Pastikan koneksi internet aktif dan server berjalan.'
        : rawMsg || 'Terjadi kesalahan saat menyimpan laporan distribusi.';
      setSubmitStatus({ type: 'error', text: friendlyMsg });
      showToast(friendlyMsg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Keep new-form date synced on menu switch or midnight rollover
  useEffect(() => {
    const prevToday = lastAutoSyncTodayRef.current;
    if (todayStr !== prevToday) {
      lastAutoSyncTodayRef.current = todayStr;
      setFormData((prev) => (prev.tanggal === prevToday ? { ...prev, tanggal: todayStr } : prev));
    }
  }, [todayStr]);

  // Date Presets Handler for Data Distribusi
  const handlePresetChange = (preset: 'today' | 'week' | 'month' | 'all') => {
    setFilterPreset(preset);
    const liveToday = getLocalDateInputValue();
    if (preset === 'today') {
      setFilterStartDate(liveToday);
      setFilterEndDate(liveToday);
    } else if (preset === 'week') {
      setFilterStartDate(shiftDateInputValue(liveToday, -7));
      setFilterEndDate(liveToday);
    } else if (preset === 'month') {
      setFilterStartDate(shiftDateInputValue(liveToday, -30));
      setFilterEndDate(liveToday);
    } else {
      setFilterStartDate('');
      setFilterEndDate('');
    }
  };

  const handleResetFilters = () => {
    setFilterPreset('all');
    setFilterStartDate('');
    setFilterEndDate('');
    setSelectedDistributorFilter('');
    setSearchQuery('');
  };

  // Daftar opsi Armada / Distributor unik (dari Daftar Driver + riwayat laporan historis)
  const distributorFilterOptions = useMemo(() => {
    const optionMap = new Map<string, { value: string; label: string }>();

    for (const drv of drivers) {
      const nama = (drv.nama || '').trim();
      if (!nama) continue;
      const key = nama.toLowerCase();
      if (!optionMap.has(key)) {
        const armadaInfo = [drv.kendaraan, drv.platNomor].filter(Boolean).join(' • ');
        optionMap.set(key, {
          value: nama,
          label: armadaInfo ? `${nama} (${armadaInfo})` : nama,
        });
      }
    }

    for (const rep of reports) {
      const rawName = (rep.driverNama || '').trim();
      if (!rawName) continue;
      const key = rawName.toLowerCase();
      const baseFromLegacy = rawName.split('(')[0].trim().toLowerCase();
      if (!optionMap.has(key) && (!baseFromLegacy || !optionMap.has(baseFromLegacy))) {
        optionMap.set(key, {
          value: rawName,
          label: rawName,
        });
      }
    }

    return Array.from(optionMap.values()).sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [drivers, reports]);

  // Filtered Reports Array
  const filteredReports = useMemo(() => {
    const effectiveStart =
      filterStartDate && filterEndDate && filterStartDate > filterEndDate
        ? filterEndDate
        : filterStartDate;
    const effectiveEnd =
      filterStartDate && filterEndDate && filterStartDate > filterEndDate
        ? filterStartDate
        : filterEndDate;

    const normDistFilter = selectedDistributorFilter.trim().toLowerCase();
    const matchedDriverIds = new Set(
      drivers
        .filter((d) => (d.nama || '').trim().toLowerCase() === normDistFilter)
        .map((d) => d.id)
    );
    const q = searchQuery.trim().toLowerCase();

    return reports
      .filter((rep) => {
        const matchStart = !effectiveStart || rep.tanggal >= effectiveStart;
        const matchEnd = !effectiveEnd || rep.tanggal <= effectiveEnd;
        if (!matchStart || !matchEnd) return false;

        if (normDistFilter) {
          const repDriverName = (rep.driverNama || '').trim().toLowerCase();
          const repKendaraan = (rep.driverKendaraan || '').trim().toLowerCase();
          const repArmada = ((rep as any).armada || '').trim().toLowerCase();
          const matchDistributor =
            (rep.driverId && matchedDriverIds.has(rep.driverId)) ||
            repDriverName === normDistFilter ||
            repDriverName.startsWith(`${normDistFilter} (`) ||
            repDriverName.includes(normDistFilter) ||
            repArmada === normDistFilter ||
            repArmada.includes(normDistFilter) ||
            repKendaraan.includes(normDistFilter);
          if (!matchDistributor) return false;
        }

        if (q) {
          const matchSearch =
            rep.namaInstansi.toLowerCase().includes(q) ||
            rep.driverNama.toLowerCase().includes(q) ||
            (rep.namaPetugasPenginput && rep.namaPetugasPenginput.toLowerCase().includes(q)) ||
            (rep.idPetugasPenginput && rep.idPetugasPenginput.toLowerCase().includes(q)) ||
            (rep.namaPetugasPengisi && rep.namaPetugasPengisi.toLowerCase().includes(q)) ||
            (rep.idPetugas && rep.idPetugas.toLowerCase().includes(q)) ||
            (rep.driverKendaraan && rep.driverKendaraan.toLowerCase().includes(q)) ||
            rep.tanggal.toLowerCase().includes(q) ||
            rep.id.toLowerCase().includes(q) ||
            (rep.catatan && rep.catatan.toLowerCase().includes(q));
          if (!matchSearch) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (b.tanggal !== a.tanggal) {
          return b.tanggal.localeCompare(a.tanggal);
        }
        return new Date(b.createdAt || b.tanggal).getTime() - new Date(a.createdAt || a.tanggal).getTime();
      });
  }, [reports, drivers, filterStartDate, filterEndDate, selectedDistributorFilter, searchQuery]);

  const hasActiveHistoryFilters =
    filterPreset !== 'all' ||
    Boolean(filterStartDate) ||
    Boolean(filterEndDate) ||
    Boolean(selectedDistributorFilter) ||
    Boolean(searchQuery.trim());

  const filterPeriodLabel = useMemo(() => {
    const start =
      filterStartDate && filterEndDate && filterStartDate > filterEndDate
        ? filterEndDate
        : filterStartDate;
    const end =
      filterStartDate && filterEndDate && filterStartDate > filterEndDate
        ? filterStartDate
        : filterEndDate;

    if (start && end) {
      return start === end ? `Tanggal ${start}` : `${start} s/d ${end}`;
    }
    if (start) return `Mulai ${start}`;
    if (end) return `Sampai ${end}`;
    return 'Semua Periode';
  }, [filterStartDate, filterEndDate]);

  // Calculate totals for summary cards
  const totalPorsiTerdistribusi = filteredReports.reduce((acc, r) => acc + (Number(r.jumlahPenerimaManfaat) || 0), 0);
  const totalLaporanSelesai = filteredReports.filter(r => r.status === 'Selesai').length;

  // Driver Photo Upload Handler
  const handleDriverPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 5MB.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setDriverFormData(prev => ({ ...prev, foto: base64 }));
      showToast('Foto profil driver berhasil diunggah.', 'info');
    };
    reader.readAsDataURL(file);
  };

  // Driver Modal Handler
  const handleOpenDriverModal = (driver?: DriverStaff) => {
    if (driver) {
      setEditingDriver(driver);
      setDriverFormData({
        nama: driver.nama,
        telepon: driver.telepon,
        noSim: driver.noSim,
        kendaraan: driver.kendaraan || '',
        platNomor: driver.platNomor || '',
        foto: driver.foto || '',
        status: driver.status,
        catatan: driver.catatan || ''
      });
    } else {
      setEditingDriver(null);
      setDriverFormData({
        nama: '',
        telepon: '',
        noSim: '',
        kendaraan: '',
        platNomor: '',
        foto: '',
        status: 'Aktif',
        catatan: ''
      });
    }
    setIsDriverModalOpen(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!driverFormData.nama) {
      showToast('Nama Driver wajib diisi.', 'error');
      return;
    }

    try {
      if (editingDriver) {
        // Edit Driver
        const res = await fetch(`/api/v1/distribusi/drivers/${editingDriver.id}`, {
          method: 'PUT',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(driverFormData)
        });
        const json = await res.json();
        if (json.success && json.data) {
          setDrivers(prev => prev.map(d => d.id === editingDriver.id ? json.data : d));
          showToast(`Data driver ${driverFormData.nama} berhasil diperbarui.`, 'success');
        }
      } else {
        // Add New Driver
        const res = await fetch('/api/v1/distribusi/drivers', {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(driverFormData)
        });
        const json = await res.json();
        if (json.success && json.data) {
          setDrivers(prev => [json.data, ...prev]);
          showToast(`Driver baru ${driverFormData.nama} berhasil ditambahkan.`, 'success');
        }
      }
      setIsDriverModalOpen(false);
    } catch (err) {
      console.error('Error saving driver:', err);
      showToast('Terjadi kesalahan saat menyimpan data driver.', 'error');
    }
  };

  const handleDeleteDriver = async (driverId: string, driverNama: string) => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus data driver ${driverNama}?`)) return;

    try {
      const res = await fetch(`/api/v1/distribusi/drivers/${driverId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setDrivers(prev => prev.filter(d => d.id !== driverId));
        showToast(`Driver ${driverNama} berhasil dihapus.`, 'info');
      }
    } catch (err) {
      console.error('Error deleting driver:', err);
    }
  };

  const handleDeleteReport = async (reportId: string, namaInstansi: string) => {
    if (!window.confirm(`Hapus laporan distribusi untuk ${namaInstansi}?`)) return;

    try {
      const res = await fetch(`/api/v1/distribusi/reports/${reportId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        setReports(prev => prev.filter(r => r.id !== reportId));
        showToast('Laporan distribusi berhasil dihapus.', 'info');
      }
    } catch (err) {
      console.error('Error deleting report:', err);
    }
  };

  const handleOpenEditReportModal = (rep: DistributionReport) => {
    const repDriverNorm = String(rep.driverNama || '').trim().toLowerCase();
    const matchedDriver = drivers.find((d) => {
      if (rep.driverId && d.id === rep.driverId) return true;
      const dName = String(d.nama || '').trim().toLowerCase();
      return Boolean(
        repDriverNorm &&
          dName &&
          (dName === repDriverNorm ||
            dName.startsWith(`${repDriverNorm} (`) ||
            repDriverNorm.startsWith(`${dName} (`))
      );
    });
    const repInstansiNorm = String(rep.namaInstansi || (rep as any).sekolah || '').trim().toLowerCase();
    const matchedLocation = locations.find(
      (l) =>
        (rep.instansiId && l.id === rep.instansiId) ||
        (repInstansiNorm && l.namaInstansi.trim().toLowerCase() === repInstansiNorm)
    );

    setEditModalError(null);
    setEditDokPengirimanFile(null);
    setEditDokPenjemputanFile(null);
    setEditReportFormData({
      tanggal: rep.tanggal || todayStr,
      driverId: matchedDriver ? matchedDriver.id : '__CUSTOM__',
      driverNamaCustom: rep.driverNama || '',
      instansiId: matchedLocation ? matchedLocation.id : '__CUSTOM__',
      namaInstansi: matchedLocation ? matchedLocation.namaInstansi : rep.namaInstansi || (rep as any).sekolah || '',
      jumlahPenerimaManfaat: Number(rep.jumlahPenerimaManfaat) || 0,
      jamPengiriman: normalizeTimeForInput(rep.jamPengiriman, '07:30'),
      jamPenjemputan: normalizeTimeForInput(rep.jamPenjemputan, ''),
      dokPengiriman: rep.dokPengiriman || '',
      dokPenjemputan: rep.dokPenjemputan || '',
      catatan: rep.catatan || '',
      status: (rep.status as 'Selesai' | 'Dalam Proses' | 'Dibatalkan') || 'Selesai',
    });
    setEditingReport(rep);
  };

  const handleEditReportImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'dokPengiriman' | 'dokPenjemputan'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setEditModalError('Ukuran foto maksimal 15MB.');
      showToast('Ukuran foto maksimal 15MB.', 'error');
      return;
    }

    if (field === 'dokPengiriman') {
      setEditDokPengirimanFile(file);
    } else {
      setEditDokPenjemputanFile(file);
    }

    try {
      const compressed = await compressImageByMaxWidthToJpeg(file, 800, 0.8);
      setEditModalError(null);
      setEditReportFormData((prev) => ({ ...prev, [field]: compressed.dataUrl }));
      showToast(`Foto berhasil dikompres (${compressed.sizeKb} KB).`, 'info');
    } catch (err: any) {
      const msg = err?.message || 'Gagal memproses kompresi foto.';
      setEditModalError(msg);
      showToast(msg, 'error');
    }
  };

  const handleSaveReportEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReport) return;
    setEditModalError(null);

    const selectedDriver =
      editReportFormData.driverId && editReportFormData.driverId !== '__CUSTOM__'
        ? drivers.find((d) => d.id === editReportFormData.driverId)
        : undefined;
    const distributorNama =
      selectedDriver?.nama?.trim() || editReportFormData.driverNamaCustom.trim();
    const namaInstansi = editReportFormData.namaInstansi.trim();

    if (!editReportFormData.tanggal) {
      const msg = 'Tanggal pengiriman wajib diisi.';
      setEditModalError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!distributorNama) {
      const msg = 'Silakan pilih atau isi nama Distributor / Driver.';
      setEditModalError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!namaInstansi) {
      const msg = 'Nama Sekolah / Instansi wajib diisi.';
      setEditModalError(msg);
      showToast(msg, 'error');
      return;
    }

    setIsSavingReportEdit(true);
    try {
      const [compressedPengiriman, compressedPenjemputan] = await Promise.all([
        prepareCompressedDistributionPhoto(editDokPengirimanFile, editReportFormData.dokPengiriman),
        prepareCompressedDistributionPhoto(editDokPenjemputanFile, editReportFormData.dokPenjemputan),
      ]);

      const finalDokPengiriman = compressedPengiriman?.dataUrl ?? editReportFormData.dokPengiriman ?? '';
      const finalDokPenjemputan = compressedPenjemputan?.dataUrl ?? editReportFormData.dokPenjemputan ?? '';

      const driverKendaraan = selectedDriver
        ? [
            selectedDriver.kendaraan,
            selectedDriver.platNomor && selectedDriver.platNomor !== '-' ? selectedDriver.platNomor : '',
          ]
            .filter(Boolean)
            .join(' • ') || 'Armada Distribusi'
        : editingReport.driverKendaraan || distributorNama;

      const payload = {
        tanggal: editReportFormData.tanggal,
        driverId: selectedDriver?.id || editingReport.driverId || 'DRV-GENERAL',
        distributor: distributorNama,
        armada: distributorNama,
        driverNama: distributorNama,
        driverFoto: selectedDriver?.foto ?? editingReport.driverFoto ?? '',
        driverKendaraan,
        instansiId:
          editReportFormData.instansiId && editReportFormData.instansiId !== '__CUSTOM__'
            ? editReportFormData.instansiId
            : editingReport.instansiId || '',
        sekolah: namaInstansi,
        namaInstansi,
        porsi: Number(editReportFormData.jumlahPenerimaManfaat) || 0,
        jumlahPenerimaManfaat: Number(editReportFormData.jumlahPenerimaManfaat) || 0,
        jam_kirim: editReportFormData.jamPengiriman,
        jamPengiriman: editReportFormData.jamPengiriman,
        jam_jemput: editReportFormData.jamPenjemputan,
        jamPenjemputan: editReportFormData.jamPenjemputan,
        foto_pengiriman: finalDokPengiriman,
        dokPengiriman: finalDokPengiriman,
        foto_penjemputan: finalDokPenjemputan,
        dokPenjemputan: finalDokPenjemputan,
        catatan: editReportFormData.catatan.trim(),
        status: editReportFormData.status,
      };

      const res = await fetch(`/api/laporan-distribusi/${encodeURIComponent(editingReport.id)}`, {
        method: 'PUT',
        headers: getDistribusiHeaders(distribusiSession?.token, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let json: any = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = null;
      }

      if (res.status === 401) {
        if (distribusiSession) {
          const expiredMsg =
            json?.message ||
            'Sesi ID Petugas telah berakhir. Silakan masuk kembali menggunakan ID Petugas.';
          setEditingReport(null);
          setDistribusiSession(null);
          setGateError(expiredMsg);
          showToast(expiredMsg, 'error');
        } else {
          const adminExpiredMsg =
            json?.message || 'Sesi Admin Penuh tidak valid atau telah berakhir.';
          setEditModalError(adminExpiredMsg);
          showToast(adminExpiredMsg, 'error');
        }
        return;
      }

      const isSaved = res.ok && (json?.success === true || json?.status === 'success');
      if (isSaved) {
        const updatedReport: DistributionReport = {
          ...editingReport,
          ...(json?.data || {}),
          tanggal: json?.data?.tanggal || editReportFormData.tanggal,
          driverId: json?.data?.driverId || payload.driverId,
          driverNama: json?.data?.driverNama || distributorNama,
          driverKendaraan: json?.data?.driverKendaraan || driverKendaraan,
          instansiId: json?.data?.instansiId || payload.instansiId,
          namaInstansi: json?.data?.namaInstansi || namaInstansi,
          jumlahPenerimaManfaat: Number(json?.data?.jumlahPenerimaManfaat ?? payload.jumlahPenerimaManfaat) || 0,
          jamPengiriman: json?.data?.jamPengiriman ?? editReportFormData.jamPengiriman,
          jamPenjemputan: json?.data?.jamPenjemputan ?? editReportFormData.jamPenjemputan,
          catatan: json?.data?.catatan ?? editReportFormData.catatan.trim(),
          status: (json?.data?.status || editReportFormData.status) as 'Selesai' | 'Dalam Proses' | 'Dibatalkan',
          dokPengiriman: finalDokPengiriman,
          dokPenjemputan: finalDokPenjemputan,
        };
        const targetId = String(editingReport.id);
        setReports((prev) =>
          prev.map((r) => (String(r.id) === targetId ? updatedReport : r))
        );
        setSelectedReportDetail((prev) =>
          prev && String(prev.id) === targetId ? updatedReport : prev
        );
        setLastSavedResult((prev) =>
          prev && String(prev.report.id) === targetId
            ? {
                ...prev,
                report: updatedReport,
                caption: getReportCaption(updatedReport),
                fotoPengiriman: finalDokPengiriman,
                fotoPenjemputan: finalDokPenjemputan,
              }
            : prev
        );
        setEditingReport(null);
        setEditModalError(null);
        setEditDokPengirimanFile(null);
        setEditDokPenjemputanFile(null);
        showToast(`Laporan ${namaInstansi} berhasil diperbarui.`, 'success');
      } else {
        const errMsg =
          json?.message || json?.error || `Gagal memperbarui laporan (HTTP ${res.status}).`;
        setEditModalError(errMsg);
        showToast(errMsg, 'error');
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Terjadi kesalahan saat memperbarui laporan distribusi.';
      setEditModalError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setIsSavingReportEdit(false);
    }
  };

  // Sample Presets for Documentation Photos (local CORS-safe Canvas JPEG max 800px, quality 0.75)
  const setSamplePhoto = (field: 'dokPengiriman' | 'dokPenjemputan', type: 'pengiriman' | 'penjemputan') => {
    try {
      const sample = createLocalSamplePhoto(type, formData.namaInstansi, formData.tanggal);
      if (field === 'dokPengiriman') {
        setDokPengirimanFile(null);
      } else {
        setDokPenjemputanFile(null);
      }
      setFormData(prev => ({ ...prev, [field]: sample.dataUrl }));
      showToast(`Dokumentasi ${type} sampel siap (${sample.sizeKb} KB).`, 'info');
    } catch (err: any) {
      showToast(err?.message || `Gagal membuat sampel foto ${type}.`, 'error');
    }
  };

  const masterReportsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = activeTab === 'data' ? filteredReports : reports;
    return base.filter((rep) => {
      if (!q) return true;
      return (
        rep.namaInstansi.toLowerCase().includes(q) ||
        rep.driverNama.toLowerCase().includes(q) ||
        (rep.namaPetugasPenginput && rep.namaPetugasPenginput.toLowerCase().includes(q)) ||
        (rep.idPetugasPenginput && rep.idPetugasPenginput.toLowerCase().includes(q)) ||
        (rep.namaPetugasPengisi && rep.namaPetugasPengisi.toLowerCase().includes(q)) ||
        (rep.idPetugas && rep.idPetugas.toLowerCase().includes(q)) ||
        rep.tanggal.toLowerCase().includes(q) ||
        (rep.catatan && rep.catatan.toLowerCase().includes(q))
      );
    });
  }, [activeTab, filteredReports, reports, searchQuery]);

  const filteredDriversList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter(
      (d) =>
        d.nama.toLowerCase().includes(q) ||
        (d.telepon && d.telepon.toLowerCase().includes(q)) ||
        (d.noSim && d.noSim.toLowerCase().includes(q))
    );
  }, [drivers, searchQuery]);

  return (
    <div className="w-full h-full bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 print:h-auto print:overflow-visible">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed top-16 right-5 z-[70] flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border ${
          toastMessage.type === 'success'
            ? 'bg-emerald-600 text-white border-emerald-500'
            : toastMessage.type === 'error'
            ? 'bg-rose-600 text-white border-rose-500'
            : 'bg-slate-900 text-white border-slate-700'
        }`}>
          {toastMessage.type === 'error' ? (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          )}
          <span className="text-sm font-medium">{toastMessage.text}</span>
        </div>
      )}

      {isAuthLoading && !distribusiSession ? (
        <div className="min-h-[calc(100dvh-7rem)] flex items-center justify-center p-4 sm:p-6 pb-24 md:pb-8">
          <div className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs font-semibold text-slate-600 dark:text-slate-300">
            <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
            <span>Memeriksa sesi akses Laporan Distribusi...</span>
          </div>
        </div>
      ) : !hasDistribusiAccess ? (
        <div className="min-h-[calc(100dvh-7rem)] flex items-center justify-center p-4 sm:p-6 pb-24 md:pb-8">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            <div className="p-6 sm:p-7 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-center space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <Truck className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Akses Khusus Petugas Distribusi
                </span>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                  Gerbang Masuk Laporan Distribusi
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Masukkan 4 karakter ID Petugas aktif untuk mengakses form pengisian dan riwayat laporan distribusi.
                </p>
              </div>
            </div>

            <form onSubmit={handleEnterDistribusiGate} className="p-6 sm:p-7 space-y-5">
              <div className="space-y-2">
                <label
                  htmlFor="distribusi-gate-id"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200"
                >
                  ID Petugas <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                  <input
                    ref={gateInputRef}
                    id="distribusi-gate-id"
                    type={showGateId ? 'text' : 'password'}
                    maxLength={4}
                    autoComplete="off"
                    autoFocus
                    placeholder="Contoh: HF42"
                    value={gateIdInput}
                    onChange={(e) => {
                      const cleaned = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, 4);
                      setGateIdInput(cleaned);
                      if (gateError) setGateError(null);
                    }}
                    className="w-full pl-10 pr-11 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-mono font-bold tracking-[0.25em] uppercase text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowGateId((prev) => !prev)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
                    aria-label={showGateId ? 'Sembunyikan ID Petugas' : 'Tampilkan ID Petugas'}
                  >
                    {showGateId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Tidak memerlukan login akun atau kata sandi. Semua laporan otomatis tercatat atas nama dan ID Anda.
                </p>
              </div>

              {gateError && (
                <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{gateError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isEnteringGate || gateIdInput.trim().length < 4}
                className="w-full min-h-[46px] py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer shadow-sm shadow-emerald-600/20"
              >
                {isEnteringGate ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi ID Petugas...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Masuk ke Laporan Distribusi</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      ) : (
      <MasterDetailLayout
        title={activeTab === 'driver' ? 'Armada & Driver' : 'Laporan Distribusi'}
        subtitle={
          activeTab === 'driver'
            ? 'Daftar petugas pengantaran ompreng'
            : distribusiSession
              ? `Petugas: ${distribusiSession.nama} (${distribusiSession.idPetugas})`
              : `Admin Penuh: ${user?.nama || user?.username || 'Admin'}`
        }
        countLabel={
          activeTab === 'driver'
            ? `${filteredDriversList.length} Driver`
            : `${masterReportsList.length} Laporan`
        }
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={
          activeTab === 'driver' ? 'Cari nama atau SIM driver...' : 'Cari sekolah, driver, petugas...'
        }
        addButtonLabel={activeTab === 'driver' ? 'Tambah Driver' : 'Input Baru'}
        onAddNew={() => {
          if (activeTab === 'driver') {
            handleOpenDriverModal();
            return;
          }
          setSelectedReportDetail(null);
          setSubmitStatus(null);
          setDetailMode('form');
          setMobileShowDetail(true);
          if (activeTab !== 'form' && onNavigate) {
            onNavigate('/laporan-distribusi/form');
          }
        }}
        mobileShowDetail={mobileShowDetail}
        onMobileBack={() => setMobileShowDetail(false)}
        mobileBackLabel="Kembali ke Daftar Laporan"
        topSlot={
          <div className="space-y-2">
            {distribusiSession ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-100 truncate">
                      {distribusiSession.nama}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300 block pl-5">
                    ID: {distribusiSession.idPetugas}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleExitDistribusiGate}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Keluar / Ganti ID</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-[11px] font-bold text-blue-950 dark:text-blue-100 truncate">
                      {user?.nama || user?.username || 'Admin Penuh'}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300 block pl-5">
                    Sesi Admin Penuh • Akses Langsung
                  </span>
                </div>
              </div>
            )}

            <div className={`grid ${user ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-[11px] font-semibold`}>
              <button
                type="button"
                onClick={() => {
                  handleTabChange('form');
                  setDetailMode('form');
                  setMobileShowDetail(true);
                }}
                className={`py-1.5 px-2 rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
                  activeTab === 'form'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <ClipboardEdit className="w-3.5 h-3.5 shrink-0" />
                <span>Form</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleTabChange('data');
                  setDetailMode('table');
                  setMobileShowDetail(true);
                }}
                className={`py-1.5 px-2 rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
                  activeTab === 'data'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <TableProperties className="w-3.5 h-3.5 shrink-0" />
                <span>Tabel</span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    handleTabChange('driver');
                    setDetailMode('driver');
                    setMobileShowDetail(true);
                  }}
                  className={`py-1.5 px-2 rounded-lg transition-all whitespace-nowrap cursor-pointer flex items-center justify-center gap-1 ${
                    activeTab === 'driver'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Driver</span>
                </button>
              )}
            </div>
          </div>
        }
        listContent={
          activeTab === 'driver' ? (
            filteredDriversList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Belum ada data driver ditemukan.
              </div>
            ) : (
              <div>
                {filteredDriversList.map((drv) => (
                  <button
                    key={drv.id}
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, driverId: drv.id }));
                      setDetailMode('driver');
                      setMobileShowDetail(true);
                    }}
                    className="w-full text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center gap-3 cursor-pointer"
                  >
                    {isSafeImageSrc(drv.foto) ? (
                      <img
                        src={drv.foto}
                        alt={drv.nama}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-sm flex items-center justify-center shrink-0">
                        {drv.nama?.charAt(0).toUpperCase() || 'D'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {drv.nama}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                            drv.status === 'Aktif'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : drv.status === 'Tugas'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {drv.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums mt-0.5">
                        {drv.telepon || 'Tanpa telepon'} {drv.noSim ? `• SIM ${drv.noSim}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div>
              {activeTab === 'data' && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailMode('table');
                    setSelectedReportDetail(null);
                    setMobileShowDetail(true);
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    detailMode === 'table'
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Ringkasan Tabel &amp; Cetak A4
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredReports.length} lokasi • {totalPorsiTerdistribusi.toLocaleString('id-ID')} porsi
                    </p>
                  </div>
                  <TableProperties className="w-4 h-4 text-emerald-600 shrink-0" />
                </button>
              )}

              {masterReportsList.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Belum ada laporan distribusi pada filter ini.
                </div>
              ) : (
                masterReportsList.map((rep) => {
                  const isActive = detailMode === 'report' && selectedReportDetail?.id === rep.id;
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => {
                        setSelectedReportDetail(rep);
                        setDetailMode('report');
                        setMobileShowDetail(true);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1.5 ${
                        isActive
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                          {rep.namaInstansi}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold tabular-nums shrink-0">
                          {rep.jumlahPenerimaManfaat} Porsi
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
                        <span className="truncate">{rep.driverNama || 'Driver'}</span>
                        <span className="tabular-nums shrink-0 font-medium">
                          {rep.tanggal}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          Kirim {rep.jamPengiriman || '-'} • Jemput {rep.jamPenjemputan || '-'}
                        </span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {rep.status || 'Selesai'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )
        }
        detailContent={
          <div className="space-y-6">
            {/* Bar Identitas Petugas / Sesi Admin Aktif (khususnya tampil jelas di layar mobile & tablet) */}
            {distribusiSession ? (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100 truncate">
                      {distribusiSession.nama}
                      {distribusiSession.jabatan ? ` • ${distribusiSession.jabatan}` : ''}
                    </p>
                    <p className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      ID Petugas Aktif: {distribusiSession.idPetugas}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExitDistribusiGate}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar / Ganti ID</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-blue-950 dark:text-blue-100 truncate">
                      {user?.nama || user?.username || 'Admin Penuh'} • {user?.role || 'Admin Penuh'}
                    </p>
                    <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                      Akses Langsung Admin Penuh (Tanpa Gerbang ID Petugas)
                    </p>
                  </div>
                </div>
              </div>
            )}

      {/* ========================================================================= */}
      {/* DETAIL INLINE: SELECTED REPORT WORKSPACE */}
      {/* ========================================================================= */}
      {detailMode === 'report' && selectedReportDetail && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 overflow-hidden mb-24 md:mb-6">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                  {selectedReportDetail.status || 'Selesai'}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                  <Database className="w-2.5 h-2.5" />
                  MySQL Tersimpan
                </span>
                {renderTelegramBadge(selectedReportDetail.telegramStatus)}
                <span className="text-xs font-mono text-slate-400">#{selectedReportDetail.id}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                {selectedReportDetail.namaInstansi}
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => void handleCopyCaption(selectedReportDetail)}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Teks</span>
              </button>
              <button
                type="button"
                disabled={isPreparingShare === selectedReportDetail.id}
                onClick={() => void handleShareOrDownloadPhotos(selectedReportDetail)}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>
                  {isPreparingShare === selectedReportDetail.id
                    ? 'Menyiapkan...'
                    : 'Bagikan ke WA / Unduh Foto'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenEditReportModal(selectedReportDetail)}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedReportDetail(null);
                  setDetailMode('form');
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Input Baru</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPrintModalOpen(true)}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak A4</span>
              </button>
              {user && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleDeleteReport(selectedReportDetail.id, selectedReportDetail.namaInstansi);
                    setSelectedReportDetail(null);
                    setDetailMode(activeTab === 'data' ? 'table' : 'form');
                  }}
                  className="min-h-[38px] px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 block">Tanggal Kirim</span>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1 block">
                  {selectedReportDetail.tanggal}
                </span>
              </div>
              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60">
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 block">Total Porsi</span>
                <span className="text-sm font-bold text-emerald-800 dark:text-emerald-200 tabular-nums mt-1 block">
                  {selectedReportDetail.jumlahPenerimaManfaat.toLocaleString('id-ID')} Porsi
                </span>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 block">Distributor / Driver</span>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1 block truncate">
                  {selectedReportDetail.driverNama}
                </span>
                {(selectedReportDetail.namaPetugasPenginput || selectedReportDetail.namaPetugasPengisi || selectedReportDetail.idPetugasPenginput || selectedReportDetail.idPetugas) && (
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">
                    Penginput: {selectedReportDetail.namaPetugasPenginput || selectedReportDetail.namaPetugasPengisi || 'Petugas'}
                    {(selectedReportDetail.idPetugasPenginput || selectedReportDetail.idPetugas)
                      ? ` (${selectedReportDetail.idPetugasPenginput || selectedReportDetail.idPetugas})`
                      : ''}
                  </span>
                )}
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 block">Jam Kirim / Jemput</span>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1 block">
                  {selectedReportDetail.jamPengiriman || '-'} / {selectedReportDetail.jamPenjemputan || '-'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  1. Dokumentasi Pengiriman
                </span>
                {isSafeImageSrc(selectedReportDetail.dokPengiriman) ? (
                  <img
                    src={selectedReportDetail.dokPengiriman}
                    alt="Foto Pengiriman"
                    referrerPolicy="no-referrer"
                    className="w-full h-64 object-cover rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs"
                  />
                ) : (
                  <div className="w-full h-64 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto pengiriman
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  2. Dokumentasi Penjemputan
                </span>
                {isSafeImageSrc(selectedReportDetail.dokPenjemputan) ? (
                  <img
                    src={selectedReportDetail.dokPenjemputan}
                    alt="Foto Penjemputan"
                    referrerPolicy="no-referrer"
                    className="w-full h-64 object-cover rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs"
                  />
                ) : (
                  <div className="w-full h-64 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto penjemputan
                  </div>
                )}
              </div>
            </div>

            {selectedReportDetail.catatan && (
              <div className="bg-amber-50 dark:bg-amber-950/40 p-4 rounded-xl border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
                <span className="font-bold block mb-1">Catatan Operasional:</span>
                {selectedReportDetail.catatan}
              </div>
            )}

            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Format Teks Siap Bagikan (WhatsApp / Telegram)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCaption(selectedReportDetail)}
                  className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Teks
                </button>
              </div>
              <pre className="text-xs font-sans whitespace-pre-wrap text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                {getReportCaption(selectedReportDetail)}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB MENU 1: FORM DISTRIBUSI */}
      {/* ========================================================================= */}
      {detailMode === 'form' && (
        <div className="w-full bg-white dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 overflow-hidden">
          <div className="bg-slate-50/80 dark:bg-slate-800/60 px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold">
                <ClipboardEdit className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">Form Pengisian Distribusi Makanan</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Isi detail pengiriman dan penjemputan ompreng ke sekolah/instansi sasaran
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchInitialData()}
              className="p-2 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Sinkronisasi Data Terkini"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmitForm} className="p-6 space-y-6">
            {/* Row 1: Tanggal & Distributor (Driver Dropdown) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Tanggal */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  Tanggal Pengiriman <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="date"
                    value={formData.tanggal}
                    onChange={(e) => setFormData(prev => ({ ...prev, tanggal: e.target.value }))}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Distributor Dropdown (From Driver Sub Menu) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Distributor / Driver <span className="text-rose-500">*</span>
                  </label>
                  {user && (
                    <button
                      type="button"
                      onClick={() => handleTabChange('driver')}
                      className="text-[11px] text-blue-600 hover:underline font-medium flex items-center gap-1"
                    >
                      + Kelola Driver
                    </button>
                  )}
                </div>
                <div className="relative">
                  <UserCheck className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <select
                    value={formData.driverId}
                    onChange={(e) => setFormData(prev => ({ ...prev, driverId: e.target.value }))}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  >
                    <option value="">-- Pilih Distributor / Driver --</option>
                    {drivers
                      .filter(drv => Boolean(drv.nama && drv.nama.trim()))
                      .map(drv => (
                        <option key={drv.id} value={drv.id}>
                          {drv.nama}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Row 2: Nama Sekolah / Instansi (Dropdown from Penerima Manfaat) & Jumlah Penerima Manfaat */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 bg-blue-50/50 dark:bg-blue-950/20 p-4 rounded-xl border border-blue-100 dark:border-blue-900/50">
              {/* Nama Sekolah / Instansi */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-200 mb-2">
                  Nama Sekolah / Instansi <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 absolute left-3.5 top-3.5 text-blue-500" />
                  <select
                    value={formData.instansiId || formData.namaInstansi}
                    onChange={(e) => handleSelectInstansi(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  >
                    <option value="">
                      {locations.length > 0 && availableLocations.length === 0
                        ? `-- Semua lembaga pada ${formData.tanggal} sudah terinput --`
                        : '-- Pilih Sekolah / Instansi Sasaran --'}
                    </option>
                    {availableLocations.length > 0 && (
                      <optgroup label={`Lembaga Belum Terinput (${availableLocations.length} Tersisa • ${formData.tanggal})`}>
                        {availableLocations.map(loc => {
                          const { count, synced } = getBeneficiaryCountForLocation(loc);
                          return (
                            <option key={loc.id} value={loc.id}>
                              {loc.namaInstansi} ({count ? `${count} Porsi` : '0 Porsi'}{synced ? ' • Hari Ini' : ''})
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
                  </select>
                </div>
                {locations.length > 0 && availableLocations.length === 0 && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1.5 flex items-center gap-1 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Semua lembaga sasaran pada tanggal {formData.tanggal} sudah terinput.
                  </p>
                )}
                {selectedLocationDetail && (
                  <p className="text-[11px] text-blue-700 dark:text-blue-300 mt-1.5 flex items-center gap-1 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                    {selectedLocationDetail}
                  </p>
                )}
              </div>

              {/* Jumlah Penerima Manfaat (Auto-filled from Penerima Manfaat total porsi) */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-200 mb-2">
                  Jumlah Penerima Manfaat (Porsi) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Users className="w-4 h-4 absolute left-3.5 top-3.5 text-blue-500" />
                  <input
                    type="number"
                    min="0"
                    value={formData.jumlahPenerimaManfaat || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, jumlahPenerimaManfaat: parseInt(e.target.value) || 0 }))}
                    className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800 rounded-xl text-sm font-bold text-blue-900 dark:text-blue-100 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    placeholder="Otomatis mengikuti data Penerima Manfaat"
                    required
                  />
                </div>
                <p className={`text-[11px] mt-1.5 flex items-center gap-1 ${isSyncedFromDaily ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400'}`}>
                  <CheckCircle2 className={`w-3.5 h-3.5 ${isSyncedFromDaily ? 'text-emerald-500' : 'text-slate-400'}`} />
                  {isSyncedFromDaily
                    ? `Tersinkronisasi otomatis dengan Data Penerima Hari Ini (${formData.tanggal}).`
                    : `Otomatis ditarik dari data Penerima Manfaat (default lembaga jika belum ada input tanggal ${formData.tanggal}).`}
                </p>
              </div>
            </div>

            {/* Row 3: Jam Pengiriman & Jam Penjemputan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Jam Pengiriman */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  Jam Pengiriman (Antar Pagi)
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="time"
                    value={formData.jamPengiriman}
                    onChange={(e) => setFormData(prev => ({ ...prev, jamPengiriman: e.target.value }))}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Jam Penjemputan */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  Jam Penjemputan (Tarik Ompreng)
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="time"
                    value={formData.jamPenjemputan}
                    onChange={(e) => setFormData(prev => ({ ...prev, jamPenjemputan: e.target.value }))}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Row 4: Dokumentasi Pengiriman & Dokumentasi Penjemputan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              {/* Dokumentasi Pengiriman */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50/50 dark:bg-slate-800/50">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between">
                  <span>Dokumentasi Pengiriman</span>
                  <button
                    type="button"
                    onClick={() => setSamplePhoto('dokPengiriman', 'pengiriman')}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-medium normal-case"
                  >
                    + Pakai Sampel
                  </button>
                </label>

                {isSafeImageSrc(formData.dokPengiriman) ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 group h-40 bg-slate-900">
                    <img
                      src={formData.dokPengiriman}
                      alt="Dokumentasi Pengiriman"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setDokPengirimanFile(null);
                        setFormData(prev => ({ ...prev, dokPengiriman: '' }));
                      }}
                      className="absolute top-2 right-2 bg-rose-600 text-white p-1.5 rounded-lg shadow hover:bg-rose-700 transition"
                      title="Hapus Foto"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-md text-[11px] text-white">
                      Foto Pengiriman Siap
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800 transition p-4 text-center">
                    <Camera className="w-8 h-8 text-slate-400 mb-2" />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Upload Foto Pengiriman</span>
                    <span className="text-[10px] text-slate-400 mt-1">PNG/JPG maks 5MB</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, 'dokPengiriman')}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Dokumentasi Penjemputan */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 bg-slate-50/50 dark:bg-slate-800/50">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 mb-2 flex items-center justify-between">
                  <span>Dokumentasi Penjemputan</span>
                  <button
                    type="button"
                    onClick={() => setSamplePhoto('dokPenjemputan', 'penjemputan')}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-medium normal-case"
                  >
                    + Pakai Sampel
                  </button>
                </label>

                {isSafeImageSrc(formData.dokPenjemputan) ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 group h-40 bg-slate-900">
                    <img
                      src={formData.dokPenjemputan}
                      alt="Dokumentasi Penjemputan"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setDokPenjemputanFile(null);
                        setFormData(prev => ({ ...prev, dokPenjemputan: '' }));
                      }}
                      className="absolute top-2 right-2 bg-rose-600 text-white p-1.5 rounded-lg shadow hover:bg-rose-700 transition"
                      title="Hapus Foto"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-md text-[11px] text-white">
                      Foto Penjemputan Siap
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800 transition p-4 text-center">
                    <Camera className="w-8 h-8 text-slate-400 mb-2" />
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Upload Foto Penjemputan</span>
                    <span className="text-[10px] text-slate-400 mt-1">PNG/JPG maks 5MB</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, 'dokPenjemputan')}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Catatan Lapangan */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                Catatan Operasional Distribusi (Opsional)
              </label>
              <textarea
                rows={2}
                value={formData.catatan}
                onChange={(e) => setFormData(prev => ({ ...prev, catatan: e.target.value }))}
                placeholder="Catatan penyerahan, kondisi ompreng, penerima di lokasi..."
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            {/* Banner Indikator Proses Penyimpanan */}
            {isSubmitting && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl border bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 text-xs font-medium">
                <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5 animate-spin" />
                <div>
                  <p className="font-bold">Menyimpan laporan ke database...</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    Mohon tunggu, data distribusi dan foto dokumentasi sedang dikompres dan disimpan ke database MySQL.
                  </p>
                </div>
              </div>
            )}

            {!isSubmitting && submitStatus && (
              <div
                className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs font-medium ${
                  submitStatus.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                }`}
              >
                {submitStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <span>{submitStatus.text}</span>
              </div>
            )}

            {/* Kartu Konfirmasi Setelah Simpan: Status MySQL/Telegram + 2 Foto Terpisah & Quick Share WA */}
            {!isSubmitting && lastSavedResult && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-600 text-white">
                        <Database className="w-3 h-3" />
                        {lastSavedResult.mysqlSaved ? 'MySQL Tersimpan' : 'Tersimpan'} (#{lastSavedResult.report.id})
                      </span>
                      {renderTelegramBadge(lastSavedResult.telegramStatus)}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1.5">
                      {lastSavedResult.report.namaInstansi} — {lastSavedResult.report.jumlahPenerimaManfaat} Porsi
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Distributor: <strong>{lastSavedResult.report.driverNama}</strong> • {lastSavedResult.report.tanggal}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastSavedResult(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                    title="Tutup kartu konfirmasi"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {(isSafeImageSrc(lastSavedResult.fotoPengiriman) ||
                    isSafeImageSrc(lastSavedResult.fotoPenjemputan)) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {isSafeImageSrc(lastSavedResult.fotoPengiriman) && (
                        <div className="rounded-xl overflow-hidden border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 flex flex-col">
                          <div className="px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-100 dark:border-emerald-900 flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                              1. Foto Pengiriman
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDownloadSinglePhoto(
                                  lastSavedResult.report,
                                  lastSavedResult.fotoPengiriman,
                                  'pengiriman'
                                )
                              }
                              className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              title="Unduh Foto Pengiriman (.jpg)"
                            >
                              <Download className="w-3 h-3" />
                              <span>Unduh</span>
                            </button>
                          </div>
                          <img
                            src={lastSavedResult.fotoPengiriman}
                            alt="Foto Pengiriman"
                            referrerPolicy="no-referrer"
                            className="w-full h-44 object-contain bg-white dark:bg-slate-950"
                          />
                        </div>
                      )}
                      {isSafeImageSrc(lastSavedResult.fotoPenjemputan) && (
                        <div className="rounded-xl overflow-hidden border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 flex flex-col">
                          <div className="px-2.5 py-1.5 bg-blue-50 dark:bg-blue-950/50 border-b border-blue-100 dark:border-blue-900 flex items-center justify-between gap-1">
                            <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">
                              2. Foto Penjemputan
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleDownloadSinglePhoto(
                                  lastSavedResult.report,
                                  lastSavedResult.fotoPenjemputan,
                                  'penjemputan'
                                )
                              }
                              className="text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              title="Unduh Foto Penjemputan (.jpg)"
                            >
                              <Download className="w-3 h-3" />
                              <span>Unduh</span>
                            </button>
                          </div>
                          <img
                            src={lastSavedResult.fotoPenjemputan}
                            alt="Foto Penjemputan"
                            referrerPolicy="no-referrer"
                            className="w-full h-44 object-contain bg-white dark:bg-slate-950"
                          />
                        </div>
                      )}
                    </div>
                  )}
                  <div className="space-y-3">
                    <pre className="text-xs font-sans whitespace-pre-wrap bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70">
                      {lastSavedResult.caption}
                    </pre>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyCaption(lastSavedResult.report, lastSavedResult.caption)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Teks</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPreparingShare === lastSavedResult.report.id}
                        onClick={() =>
                          void handleShareOrDownloadPhotos(lastSavedResult.report, {
                            fotoPengiriman: lastSavedResult.fotoPengiriman,
                            fotoPenjemputan: lastSavedResult.fotoPenjemputan,
                          })
                        }
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {isPreparingShare === lastSavedResult.report.id
                            ? 'Menyiapkan Foto...'
                            : isSafeImageSrc(lastSavedResult.fotoPengiriman) &&
                              isSafeImageSrc(lastSavedResult.fotoPenjemputan)
                            ? 'Bagikan ke WA / Unduh 2 Foto'
                            : 'Bagikan ke WA / Unduh Foto'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Prominent Save Button at Bottom */}
            <div className="pt-4 pb-24 md:pb-6 border-t border-slate-200 dark:border-slate-800">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] py-3.5 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all text-sm sm:text-base disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Menyimpan laporan ke database...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-5 h-5" />
                    Simpan Laporan Distribusi
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB MENU 2: DATA DISTRIBUSI */}
      {/* ========================================================================= */}
      {detailMode === 'table' && (
        <div className="space-y-5 pb-24 md:pb-6">
          {/* Filter & Summary Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              {/* Presets & Custom Date Range */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => handlePresetChange('today')}
                    className={`min-h-[40px] md:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterPreset === 'today' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePresetChange('week')}
                    className={`min-h-[40px] md:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterPreset === 'week' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    7 Hari
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePresetChange('month')}
                    className={`min-h-[40px] md:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterPreset === 'month' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    30 Hari
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePresetChange('all')}
                    className={`min-h-[40px] md:min-h-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      filterPreset === 'all' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Semua
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                  <span className="text-slate-500 font-medium">Dari:</span>
                  <input
                    type="date"
                    aria-label="Tanggal Mulai"
                    value={filterStartDate}
                    onChange={(e) => {
                      setFilterStartDate(e.target.value);
                      setFilterPreset('custom');
                    }}
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
                  />
                  <span className="text-slate-500 font-medium">s/d:</span>
                  <input
                    type="date"
                    aria-label="Tanggal Selesai"
                    value={filterEndDate}
                    onChange={(e) => {
                      setFilterEndDate(e.target.value);
                      setFilterPreset('custom');
                    }}
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
                  />
                </div>
              </div>

              {/* Action Buttons: Reset & Print Out */}
              <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto xl:justify-end">
                {hasActiveHistoryFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reset Filter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Cetak & PDF Master Template
                </button>
              </div>
            </div>

            {/* Search, Armada Distributor Filter & Summary Stats */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto flex-1">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari sekolah, catatan, atau tanggal..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Hapus kata kunci pencarian"
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Filter Armada / Distributor Tertentu */}
                <div className="relative w-full sm:w-72">
                  <Truck className="w-4 h-4 absolute left-3 top-2.5 text-emerald-600 dark:text-emerald-400 pointer-events-none" />
                  <select
                    aria-label="Filter Armada Distributor"
                    value={selectedDistributorFilter}
                    onChange={(e) => setSelectedDistributorFilter(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-emerald-500 focus:outline-none cursor-pointer"
                  >
                    <option value="">Semua Armada / Distributor</option>
                    {distributorFilterOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {isLoadingHistoryFilter && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    Memuat riwayat...
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                {selectedDistributorFilter && (
                  <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="font-bold text-amber-800 dark:text-amber-200">{selectedDistributorFilter}</span>
                  </div>
                )}
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 px-3 py-1.5 rounded-xl">
                  <span className="text-slate-500 dark:text-slate-400">Total Laporan:</span>{' '}
                  <span className="font-bold text-blue-700 dark:text-blue-300">{filteredReports.length} Lokasi</span>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900 px-3 py-1.5 rounded-xl">
                  <span className="text-slate-500 dark:text-slate-400">Total Porsi Terdistribusi:</span>{' '}
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">{totalPorsiTerdistribusi.toLocaleString('id-ID')} Porsi</span>
                </div>
              </div>
            </div>
          </div>

          {/* Reports Table / Card View */}
          {filteredReports.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
              <TableProperties className="w-12 h-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-700 dark:text-slate-200">
                Tidak Ada Laporan Distribusi yang Cocok
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                Tidak ditemukan riwayat pengiriman untuk {filterPeriodLabel}
                {selectedDistributorFilter ? ` pada armada/distributor "${selectedDistributorFilter}"` : ''}
                {searchQuery.trim() ? ` dengan kata kunci "${searchQuery.trim()}"` : ''}.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasActiveHistoryFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    Tampilkan Semua Riwayat
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleTabChange('form')}
                  className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
                >
                  + Input Form Distribusi Baru
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="p-3.5">No & Tanggal</th>
                      <th className="p-3.5">Sekolah / Instansi</th>
                      <th className="p-3.5">Distributor / Driver</th>
                      <th className="p-3.5 text-center">Porsi (Penerima)</th>
                      <th className="p-3.5 text-center">Jam Kirim & Jemput</th>
                      <th className="p-3.5 text-center">Dokumentasi</th>
                      <th className="p-3.5 text-center">Status</th>
                      <th className="p-3.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredReports.map((rep, idx) => (
                      <tr key={rep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                        <td className="p-3.5">
                          <span className="font-bold text-slate-900 dark:text-slate-100 block">{idx + 1}. {rep.tanggal}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{rep.id}</span>
                        </td>
                        <td className="p-3.5">
                          <span className="font-bold text-blue-900 dark:text-blue-200 block text-sm">{rep.namaInstansi}</span>
                          {rep.catatan && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 italic">
                              "{rep.catatan}"
                            </span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2">
                            {isSafeImageSrc(rep.driverFoto) ? (
                              <img src={rep.driverFoto} alt={rep.driverNama} referrerPolicy="no-referrer" className="w-7 h-7 rounded-full object-cover border border-slate-300" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-xs">
                                {rep.driverNama?.charAt(0) || 'D'}
                              </div>
                            )}
                            <div>
                              <span className="font-semibold text-slate-800 dark:text-slate-200 block">{rep.driverNama}</span>
                              <span className="text-[10px] text-slate-400 block">{rep.driverKendaraan}</span>
                              {(rep.namaPetugasPenginput || rep.namaPetugasPengisi || rep.idPetugasPenginput || rep.idPetugas) && (
                                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block">
                                  Penginput: {rep.namaPetugasPenginput || rep.namaPetugasPengisi || 'Petugas'}
                                  {(rep.idPetugasPenginput || rep.idPetugas)
                                    ? ` (${rep.idPetugasPenginput || rep.idPetugas})`
                                    : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5 text-center">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold text-xs">
                            {rep.jumlahPenerimaManfaat} Porsi
                          </span>
                        </td>
                        <td className="p-3.5 text-center">
                          <div className="text-[11px] font-medium space-y-0.5">
                            <span className="text-emerald-600 dark:text-emerald-400 block">Kirim: {rep.jamPengiriman || '-'}</span>
                            <span className="text-amber-600 dark:text-amber-400 block">Jemput: {rep.jamPenjemputan || '-'}</span>
                          </div>
                        </td>
                        <td className="p-3.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {isSafeImageSrc(rep.dokPengiriman) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedReportDetail(rep);
                                  setDetailMode('report');
                                  setMobileShowDetail(true);
                                }}
                                className="relative w-12 h-9 rounded-md overflow-hidden border border-emerald-300 dark:border-emerald-700 bg-slate-900 cursor-pointer"
                                title="Foto Pengiriman"
                              >
                                <img
                                  src={rep.dokPengiriman}
                                  alt="Kirim"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px]">
                                No Kirim
                              </span>
                            )}
                            {isSafeImageSrc(rep.dokPenjemputan) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedReportDetail(rep);
                                  setDetailMode('report');
                                  setMobileShowDetail(true);
                                }}
                                className="relative w-12 h-9 rounded-md overflow-hidden border border-blue-300 dark:border-blue-700 bg-slate-900 cursor-pointer"
                                title="Foto Penjemputan"
                              >
                                <img
                                  src={rep.dokPenjemputan}
                                  alt="Jemput"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px]">
                                No Jemput
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                              {rep.status || 'Selesai'}
                            </span>
                            {renderTelegramBadge(rep.telegramStatus)}
                          </div>
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="flex items-center justify-end gap-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() => void handleCopyCaption(rep)}
                              className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-slate-300 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title="Salin Teks Caption WhatsApp"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isPreparingShare === rep.id}
                              onClick={() => void handleShareOrDownloadPhotos(rep)}
                              className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer disabled:opacity-50"
                              title="Bagikan ke WA / Unduh Foto"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                  setSelectedReportDetail(rep);
                                  setDetailMode('report');
                                  setMobileShowDetail(true);
                                }}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title="Detail Dokumentasi & Laporan"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditReportModal(rep)}
                              className="p-1.5 text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                              title={`Edit Laporan ${rep.namaInstansi}`}
                              aria-label={`Edit Laporan ${rep.namaInstansi}`}
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            {user && (
                              <button
                                type="button"
                                onClick={() => handleDeleteReport(rep.id, rep.namaInstansi)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg transition cursor-pointer"
                                title="Hapus"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB MENU 3: DRIVER */}
      {/* ========================================================================= */}
      {detailMode === 'driver' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-emerald-600" />
                Daftar Petugas Driver
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Terisi otomatis dari menu Daftar Petugas dengan jabatan <strong>Divisi Distribusi</strong> dan <strong>Ketua Divisi Distribusi</strong> ({drivers.length} petugas).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => void fetchDriversFromPetugas(true)}
                className="w-full sm:w-auto min-h-[44px] px-3.5 py-2.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold rounded-xl shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Sinkronkan Daftar Petugas
              </button>
              <button
                onClick={() => handleOpenDriverModal()}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah Driver Baru
              </button>
            </div>
          </div>

          {filteredDriversList.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
              <UserCheck className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Belum Ada Petugas Jabatan Divisi Distribusi
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                Tambahkan atau ubah jabatan petugas pada menu Daftar Petugas menjadi <strong>Divisi Distribusi</strong> atau <strong>Ketua Divisi Distribusi</strong> agar tampil otomatis di sini.
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredDriversList.map(drv => (
              <div
                key={drv.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs hover:shadow-md transition relative overflow-hidden group"
              >
                <div className="flex items-start gap-4">
                  {/* Foto Driver */}
                  <div className="relative">
                    {isSafeImageSrc(drv.foto) ? (
                      <img
                        src={drv.foto}
                        alt={drv.nama}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500/30 shadow-xs"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-xl flex items-center justify-center border border-emerald-200 dark:border-emerald-800">
                        {drv.nama?.charAt(0).toUpperCase() || 'D'}
                      </div>
                    )}
                    <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-white dark:border-slate-900 ${
                      drv.status === 'Aktif' ? 'bg-emerald-500' : drv.status === 'Tugas' ? 'bg-amber-500' : 'bg-slate-400'
                    }`} />
                  </div>

                  {/* Profile Driver Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400">
                        {drv.idPetugas ? `${drv.id} • ${drv.idPetugas}` : drv.id}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        drv.status === 'Aktif'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : drv.status === 'Tugas'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {drv.status}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">{drv.nama}</h3>
                    {drv.jabatan && (
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        drv.jabatan.toLowerCase().includes('ketua')
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                          : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                      }`}>
                        {drv.jabatan}
                      </span>
                    )}

                    <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <p className="flex items-center gap-1.5 truncate">
                        <Phone className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                        <span>{drv.telepon}</span>
                      </p>
                      <p className="flex items-center gap-1.5 truncate">
                        <CreditCard className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
                        <span>SIM: {drv.noSim}</span>
                      </p>
                      <p className="flex items-center gap-1.5 truncate">
                        <Truck className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                        <span>{drv.kendaraan}{drv.platNomor && drv.platNomor !== '-' ? ` (${drv.platNomor})` : ''}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {drv.catatan && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 italic">
                    "{drv.catatan}"
                  </div>
                )}

                {/* Actions Bar */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <button
                    onClick={() => {
                      setFormData(prev => ({ ...prev, driverId: drv.id }));
                      handleTabChange('form');
                      showToast(`Driver ${drv.nama} dipilih untuk Form Distribusi.`, 'info');
                    }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 flex items-center gap-1"
                  >
                    Gunakan di Form <ChevronRight className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenDriverModal(drv)}
                      className="p-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Edit Driver"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteDriver(drv.id, drv.nama)}
                      className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-slate-800 transition"
                      title="Hapus Driver"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}
          </div>
        }
      />
      )}

      {/* ========================================================================= */}
      {/* MODAL: REPORT DETAIL & DOKUMENTASI (LEGACY FALLBACK WHEN OPENED FROM TABLE) */}
      {/* ========================================================================= */}
      {false && selectedReportDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-8">
            <div className="bg-blue-600 p-5 text-white flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-blue-200 uppercase tracking-wider">Detail Laporan Distribusi</span>
                <h3 className="text-xl font-bold">{selectedReportDetail.namaInstansi}</h3>
              </div>
              <button
                onClick={() => setSelectedReportDetail(null)}
                className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl text-xs">
                <div>
                  <span className="text-slate-400 block">Tanggal Pengiriman:</span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">{selectedReportDetail.tanggal}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Total Porsi (Penerima):</span>
                  <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">{selectedReportDetail.jumlahPenerimaManfaat} Porsi</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Distributor / Driver:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedReportDetail.driverNama}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Armada Kendaraan:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedReportDetail.driverKendaraan || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Jam Pengiriman:</span>
                  <span className="font-bold text-emerald-600">{selectedReportDetail.jamPengiriman || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Jam Penjemputan:</span>
                  <span className="font-bold text-amber-600">{selectedReportDetail.jamPenjemputan || '-'}</span>
                </div>
              </div>

              {/* Documentation Photos */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Dokumentasi Serah Terima Ompreng</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs font-semibold block mb-1.5 text-slate-700 dark:text-slate-300">1. Foto Pengiriman</span>
                    {isSafeImageSrc(selectedReportDetail.dokPengiriman) ? (
                      <img src={selectedReportDetail.dokPengiriman} alt="Foto Pengiriman" referrerPolicy="no-referrer" className="w-full h-48 object-cover rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm" />
                    ) : (
                      <div className="w-full h-48 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs text-slate-400">
                        Tidak ada foto pengiriman
                      </div>
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-semibold block mb-1.5 text-slate-700 dark:text-slate-300">2. Foto Penjemputan</span>
                    {isSafeImageSrc(selectedReportDetail.dokPenjemputan) ? (
                      <img src={selectedReportDetail.dokPenjemputan} alt="Foto Penjemputan" referrerPolicy="no-referrer" className="w-full h-48 object-cover rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm" />
                    ) : (
                      <div className="w-full h-48 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-xs text-slate-400">
                        Tidak ada foto penjemputan
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {selectedReportDetail.catatan && (
                <div className="bg-amber-50 dark:bg-amber-950/40 p-3.5 rounded-xl border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200">
                  <span className="font-bold block mb-0.5">Catatan Operasional:</span>
                  {selectedReportDetail.catatan}
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedReportDetail(null)}
                className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-semibold hover:bg-slate-900"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: PRINT PREVIEW MASTER TEMPLATE DOKUMEN */}
      {/* ========================================================================= */}
      {isPrintModalOpen && (
        <div className="print-modal-root fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[85dvh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-800 my-auto print:max-h-none print:overflow-visible print:shadow-none print:border-none print:my-0 print:max-w-none print:rounded-none">
            <div className="bg-slate-900 p-3 sm:p-4 text-white flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10 no-print">
              <div className="flex items-center gap-2 min-w-0">
                <Printer className="w-5 h-5 text-blue-400 shrink-0" />
                <span className="font-bold text-xs sm:text-sm truncate">Cetak Master Template Dokumen Laporan Distribusi</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="min-h-[44px] px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                >
                  Print / Export PDF
                </button>
                <button
                  onClick={() => setIsPrintModalOpen(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Print Document Content */}
            <div className="p-4 sm:p-8 bg-white text-slate-900 font-serif print:p-0">
              <PrintableReportShell
                kop={
                  <GlobalReportHeader
                    documentTypeId="laporan-distribusi"
                    defaultTitle="LAPORAN REKAPITULASI DISTRIBUSI & PENYERAHAN MAKANAN BERGIZI"
                    defaultSubTitle={`Periode Distribusi: ${filterPeriodLabel}${selectedDistributorFilter ? ` • Armada: ${selectedDistributorFilter}` : ''}`}
                  />
                }
              >
                <div className="my-6 space-y-4 text-xs font-sans">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 border-b pb-2 print:flex-row">
                  <div>
                    <p><span className="font-bold">Nomor Dokumen:</span> DIST/SPPG/{(filterStartDate || todayStr).replace(/-/g, '')}/001</p>
                    <p><span className="font-bold">Armada / Distributor:</span> {selectedDistributorFilter || 'Semua Armada / Distributor'}</p>
                    <p><span className="font-bold">Tanggal Cetak:</span> {formatRealtimeDateId()}</p>
                  </div>
                  <div className="sm:text-right print:text-right">
                    <p><span className="font-bold">Total Porsi Terdistribusi:</span> {totalPorsiTerdistribusi} Porsi</p>
                    <p><span className="font-bold">Total Laporan Selesai:</span> {totalLaporanSelesai} Lokasi</p>
                  </div>
                </div>

                <div className="w-full overflow-x-auto print:overflow-visible">
                  <table className="w-full border-collapse border border-slate-300 text-xs min-w-[700px] print:min-w-0">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                      <th className="border border-slate-300 p-2 text-center w-8">No</th>
                      <th className="border border-slate-300 p-2">Tanggal</th>
                      <th className="border border-slate-300 p-2">Sekolah / Instansi Sasaran</th>
                      <th className="border border-slate-300 p-2">Distributor / Driver</th>
                      <th className="border border-slate-300 p-2 text-center">Jumlah Porsi</th>
                      <th className="border border-slate-300 p-2 text-center">Jam Kirim / Jemput</th>
                      <th className="border border-slate-300 p-2 text-center">Dokumentasi Pengiriman</th>
                      <th className="border border-slate-300 p-2 text-center">Dokumentasi Penjemputan</th>
                      <th className="border border-slate-300 p-2 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredReports.map((r, i) => (
                      <tr key={r.id} className="border-b border-slate-200">
                        <td className="border border-slate-300 p-2 text-center align-middle">{i + 1}</td>
                        <td className="border border-slate-300 p-2 align-middle">{r.tanggal}</td>
                        <td className="border border-slate-300 p-2 align-middle font-bold">
                          {r.namaInstansi}
                          {r.catatan && (
                            <span className="block text-[10px] font-normal italic text-slate-600 mt-0.5">
                              "{r.catatan}"
                            </span>
                          )}
                        </td>
                        <td className="border border-slate-300 p-2 align-middle">{r.driverNama} ({r.driverKendaraan || 'Armada'})</td>
                        <td className="border border-slate-300 p-2 text-center align-middle font-bold">{r.jumlahPenerimaManfaat} Porsi</td>
                        <td className="border border-slate-300 p-2 text-center align-middle font-semibold">
                          <span className="text-emerald-800 block">Kirim: {r.jamPengiriman || '-'}</span>
                          <span className="text-amber-800 block">Jemput: {r.jamPenjemputan || '-'}</span>
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center align-middle">
                          {isSafeImageSrc(r.dokPengiriman) ? (
                            <div className="flex flex-col items-center justify-center">
                              <img
                                src={r.dokPengiriman}
                                alt="Dokumentasi Pengiriman"
                                referrerPolicy="no-referrer"
                                className="w-20 h-16 object-cover rounded border border-slate-400 print:w-20 print:h-16 shadow-sm"
                              />
                              <span className="text-[9px] text-slate-600 font-semibold mt-0.5">Serah Terima</span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">- (Tidak ada foto)</span>
                          )}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center align-middle">
                          {isSafeImageSrc(r.dokPenjemputan) ? (
                            <div className="flex flex-col items-center justify-center">
                              <img
                                src={r.dokPenjemputan}
                                alt="Dokumentasi Penjemputan"
                                referrerPolicy="no-referrer"
                                className="w-20 h-16 object-cover rounded border border-slate-400 print:w-20 print:h-16 shadow-sm"
                              />
                              <span className="text-[9px] text-slate-600 font-semibold mt-0.5">Penjemputan</span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">- (Tidak ada foto)</span>
                          )}
                        </td>
                        <td className="border border-slate-300 p-2 text-center align-middle font-bold text-emerald-700">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>

                {/* Tanda Tangan Master Template Dokumen */}
                <div className="mt-8">
                  <DocumentSignatures documentTypeId="laporan-distribusi" />
                </div>

                {/* Footer Master Template Dokumen */}
                <div className="mt-6 border-t pt-2">
                  <GlobalReportFooter documentTypeId="laporan-distribusi" />
                </div>
              </div>
              </PrintableReportShell>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: TAMBAH / EDIT DRIVER */}
      {/* ========================================================================= */}
      {isDriverModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full max-h-[85dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="bg-blue-600 p-4 text-white flex items-center justify-between shrink-0">
              <h3 className="font-bold text-base">
                {editingDriver ? 'Edit Data Driver' : 'Tambah Driver Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsDriverModalOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Tutup Modal Driver"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDriver} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Nama Lengkap Driver *</label>
                <input
                  type="text"
                  value={driverFormData.nama}
                  onChange={(e) => setDriverFormData(prev => ({ ...prev, nama: e.target.value }))}
                  placeholder="e.g. Joko Susilo"
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">No. Telepon / WhatsApp</label>
                  <input
                    type="text"
                    value={driverFormData.telepon}
                    onChange={(e) => setDriverFormData(prev => ({ ...prev, telepon: e.target.value }))}
                    placeholder="0812-3456-7890"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">No. SIM</label>
                  <input
                    type="text"
                    value={driverFormData.noSim}
                    onChange={(e) => setDriverFormData(prev => ({ ...prev, noSim: e.target.value }))}
                    placeholder="92817263541"
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                  />
                </div>
              </div>

              {/* Foto Profile Driver Upload */}
              <div>
                <label className="block font-semibold mb-1.5 text-slate-700 dark:text-slate-300">Foto Profile Driver *</label>
                <div className="flex items-center gap-4 p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                  <div className="relative flex-shrink-0">
                    {isSafeImageSrc(driverFormData.foto) ? (
                      <img
                        src={driverFormData.foto}
                        alt="Preview Foto Driver"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border-2 border-emerald-500/40 shadow-sm"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-lg flex items-center justify-center border border-emerald-200 dark:border-emerald-800">
                        {driverFormData.nama?.charAt(0).toUpperCase() || 'D'}
                      </div>
                    )}
                    {driverFormData.foto && (
                      <button
                        type="button"
                        onClick={() => setDriverFormData(prev => ({ ...prev, foto: '' }))}
                        className="absolute -top-1.5 -right-1.5 bg-rose-500 text-white p-0.5 rounded-full hover:bg-rose-600 shadow"
                        title="Hapus Foto"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="driver-photo-file-upload"
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm transition"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Unggah Foto Profile
                      </label>
                      <input
                        id="driver-photo-file-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleDriverPhotoUpload}
                        className="hidden"
                      />
                    </div>
                    <p className="text-[10px] text-slate-400">
                      Format JPG, PNG, WEBP (Maksimal 5MB)
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Status Driver</label>
                <select
                  value={driverFormData.status}
                  onChange={(e) => setDriverFormData(prev => ({ ...prev, status: e.target.value as any }))}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Tugas">Dalam Tugas</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Catatan / Rute Penugasan</label>
                <textarea
                  rows={2}
                  value={driverFormData.catatan}
                  onChange={(e) => setDriverFormData(prev => ({ ...prev, catatan: e.target.value }))}
                  placeholder="Catatan penugasan rute..."
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              <div className="pt-3 border-t flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDriverModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md cursor-pointer"
                >
                  Simpan Driver
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIT LAPORAN DISTRIBUSI PER LEMBAGA */}
      {/* ========================================================================= */}
      {editingReport && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="bg-amber-600 dark:bg-amber-700 p-4 text-white flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-100 block">
                  Edit Laporan Distribusi #{editingReport.id}
                </span>
                <h3 className="font-bold text-base truncate">
                  {editingReport.namaInstansi}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Tutup Modal Edit Laporan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveReportEdit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Tanggal Pengiriman <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={editReportFormData.tanggal}
                    onChange={(e) => {
                      setEditModalError(null);
                      setEditReportFormData((prev) => ({ ...prev, tanggal: e.target.value }));
                    }}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Distributor / Driver <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={editReportFormData.driverId}
                    onChange={(e) => {
                      const val = e.target.value;
                      const drv = drivers.find((d) => d.id === val);
                      setEditModalError(null);
                      setEditReportFormData((prev) => ({
                        ...prev,
                        driverId: val,
                        driverNamaCustom: drv ? drv.nama : val === '__CUSTOM__' ? prev.driverNamaCustom : '',
                      }));
                    }}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                  >
                    <option value="">-- Pilih Distributor / Driver --</option>
                    <option value="__CUSTOM__">
                      {editReportFormData.driverNamaCustom
                        ? `${editReportFormData.driverNamaCustom} (Tersimpan / Manual)`
                        : 'Input Manual Nama Distributor'}
                    </option>
                    {drivers
                      .filter((drv) => Boolean(drv.nama && drv.nama.trim()))
                      .map((drv) => (
                        <option key={drv.id} value={drv.id}>
                          {drv.nama}
                        </option>
                      ))}
                  </select>
                  {editReportFormData.driverId === '__CUSTOM__' && (
                    <input
                      type="text"
                      value={editReportFormData.driverNamaCustom}
                      onChange={(e) => {
                        setEditModalError(null);
                        setEditReportFormData((prev) => ({ ...prev, driverNamaCustom: e.target.value }));
                      }}
                      placeholder="Masukkan nama distributor / driver..."
                      className="mt-2 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Sekolah / Instansi Sasaran <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={editReportFormData.instansiId}
                    onChange={(e) => {
                      const val = e.target.value;
                      const loc = locations.find((l) => l.id === val);
                      setEditModalError(null);
                      if (loc) {
                        const { count } = getBeneficiaryCountForLocation(loc);
                        setEditReportFormData((prev) => ({
                          ...prev,
                          instansiId: loc.id,
                          namaInstansi: loc.namaInstansi,
                          jumlahPenerimaManfaat: count > 0 ? count : prev.jumlahPenerimaManfaat,
                        }));
                      } else {
                        setEditReportFormData((prev) => ({
                          ...prev,
                          instansiId: val,
                        }));
                      }
                    }}
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                  >
                    <option value="__CUSTOM__">
                      {editReportFormData.namaInstansi
                        ? `${editReportFormData.namaInstansi} (Manual / Tersimpan)`
                        : 'Input Manual Nama Sekolah / Instansi'}
                    </option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.namaInstansi}
                      </option>
                    ))}
                  </select>
                  {editReportFormData.instansiId === '__CUSTOM__' && (
                    <input
                      type="text"
                      value={editReportFormData.namaInstansi}
                      onChange={(e) => {
                        setEditModalError(null);
                        setEditReportFormData((prev) => ({ ...prev, namaInstansi: e.target.value }));
                      }}
                      placeholder="Masukkan nama sekolah / instansi..."
                      className="mt-2 w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Jumlah Penerima Manfaat (Porsi) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editReportFormData.jumlahPenerimaManfaat}
                    onChange={(e) =>
                      setEditReportFormData((prev) => ({
                        ...prev,
                        jumlahPenerimaManfaat: parseInt(e.target.value, 10) || 0,
                      }))
                    }
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Jam Pengiriman
                  </label>
                  <input
                    type="time"
                    value={editReportFormData.jamPengiriman}
                    onChange={(e) =>
                      setEditReportFormData((prev) => ({ ...prev, jamPengiriman: e.target.value }))
                    }
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Jam Penjemputan
                  </label>
                  <input
                    type="time"
                    value={editReportFormData.jamPenjemputan}
                    onChange={(e) =>
                      setEditReportFormData((prev) => ({ ...prev, jamPenjemputan: e.target.value }))
                    }
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Status Laporan
                  </label>
                  <select
                    value={editReportFormData.status}
                    onChange={(e) =>
                      setEditReportFormData((prev) => ({
                        ...prev,
                        status: e.target.value as 'Selesai' | 'Dalam Proses' | 'Dibatalkan',
                      }))
                    }
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold"
                  >
                    <option value="Selesai">Selesai</option>
                    <option value="Dalam Proses">Dalam Proses</option>
                    <option value="Dibatalkan">Dibatalkan</option>
                  </select>
                </div>
              </div>

              {/* Edit Dokumentasi Pengiriman & Penjemputan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-800/40">
                  <span className="block font-bold text-slate-700 dark:text-slate-200 mb-2">
                    1. Dokumentasi Pengiriman
                  </span>
                  {isSafeImageSrc(editReportFormData.dokPengiriman) ? (
                    <div className="relative rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 h-32 bg-slate-900">
                      <img
                        src={editReportFormData.dokPengiriman}
                        alt="Foto Pengiriman"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditDokPengirimanFile(null);
                          setEditReportFormData((prev) => ({ ...prev, dokPengiriman: '' }));
                        }}
                        className="absolute top-1.5 right-1.5 bg-rose-600 text-white p-1 rounded-md shadow hover:bg-rose-700 transition cursor-pointer"
                        title="Hapus Foto Pengiriman"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800 transition p-3 text-center">
                      <Camera className="w-6 h-6 text-slate-400 mb-1" />
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Upload Foto Pengiriman
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleEditReportImageUpload(e, 'dokPengiriman')}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-800/40">
                  <span className="block font-bold text-slate-700 dark:text-slate-200 mb-2">
                    2. Dokumentasi Penjemputan
                  </span>
                  {isSafeImageSrc(editReportFormData.dokPenjemputan) ? (
                    <div className="relative rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 h-32 bg-slate-900">
                      <img
                        src={editReportFormData.dokPenjemputan}
                        alt="Foto Penjemputan"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditDokPenjemputanFile(null);
                          setEditReportFormData((prev) => ({ ...prev, dokPenjemputan: '' }));
                        }}
                        className="absolute top-1.5 right-1.5 bg-rose-600 text-white p-1 rounded-md shadow hover:bg-rose-700 transition cursor-pointer"
                        title="Hapus Foto Penjemputan"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800 transition p-3 text-center">
                      <Camera className="w-6 h-6 text-slate-400 mb-1" />
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        Upload Foto Penjemputan
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleEditReportImageUpload(e, 'dokPenjemputan')}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Catatan Operasional
                </label>
                <textarea
                  rows={2}
                  value={editReportFormData.catatan}
                  onChange={(e) =>
                    setEditReportFormData((prev) => ({ ...prev, catatan: e.target.value }))
                  }
                  placeholder="Catatan tambahan pengantaran atau penjemputan..."
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                />
              </div>

              {editModalError && (
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editModalError}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalError(null);
                    setEditingReport(null);
                  }}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingReportEdit}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl font-bold shadow-md inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSavingReportEdit ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Simpan Perubahan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LaporanDistribusiView;
