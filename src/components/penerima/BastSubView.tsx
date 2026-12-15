import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileText,
  FileCheck,
  Printer,
  Download,
  Search,
  Filter,
  Calendar,
  Building2,
  UserCheck,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  Phone,
  User,
  Plus,
  Edit3,
  Trash2,
  Eye,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  X,
  ShieldCheck,
  AlertTriangle,
  Settings,
  Sliders
} from 'lucide-react';
import { BastDocument, BastStatus, MasterDivisi } from '../../types';
import { downloadBastDocx } from '../../utils/bastDocxGenerator';
import { printBastDocumentDirectly, printAllBastDocumentsDirectly } from '../../utils/bastPrintHelper';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { resolveDivisiDistribusiName } from '../../utils/divisiDistribusiHelper';
import { useDocumentTemplate } from '../../contexts/DocumentTemplateContext';
import { resolveLetterheadLogoUrl } from '../../utils/akuntanDocGenerator';
import { getLocalDateInputValue, shiftDateInputValue } from '../../utils/realtimeDate';

interface BastSubViewProps {
  initialDate?: string;
  onShowToast: (text: string, type?: 'success' | 'error') => void;
  openConfirmModal: (config: {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  }) => void;
}

export const BastSubView: React.FC<BastSubViewProps> = ({
  initialDate,
  onShowToast,
  openConfirmModal
}) => {
  const { config: docTemplateConfig } = useDocumentTemplate();
  const [selectedDate, setSelectedDate] = useState<string>(
    () => initialDate || getLocalDateInputValue()
  );
  const [bastList, setBastList] = useState<BastDocument[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState<'single' | 'range'>('single');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Modals
  const [previewDoc, setPreviewDoc] = useState<BastDocument | null>(null);
  const [editDoc, setEditDoc] = useState<BastDocument | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);

  // Configuration for BAST numbering
  const [bastConfig, setBastConfig] = useState<{
    startNumber: number;
    digitCount: number;
    kodeJenisSurat: string;
    kodeInstansi: string;
    resetMonthly: boolean;
  }>({
    startNumber: 1,
    digitCount: 4,
    kodeJenisSurat: 'BAST',
    kodeInstansi: 'SPPG-TMG',
    resetMonthly: true
  });
  const [groupsMaster, setGroupsMaster] = useState<any[]>([]);

  // Real-time sinkronisasi Master Divisi (bagian Divisi Distribusi) untuk tanda tangan Tim Distribusi
  const fetchMasterDivisiFallback = useCallback(async (): Promise<MasterDivisi[]> => {
    try {
      const res = await fetch('/api/v1/master/divisi');
      const json = await res.json();
      return json?.success && Array.isArray(json.data) ? json.data : [];
    } catch {
      return [];
    }
  }, []);
  const { data: realtimeDivisi } = useFirestoreRealtime<MasterDivisi>('divisi', fetchMasterDivisiFallback);
  const [apiDivisiList, setApiDivisiList] = useState<MasterDivisi[]>([]);

  useEffect(() => {
    let active = true;
    fetchMasterDivisiFallback().then((list) => {
      if (active && list.length > 0) setApiDivisiList(list);
    });
    return () => {
      active = false;
    };
  }, [fetchMasterDivisiFallback]);

  const masterDistribusiSignerName = useMemo(() => {
    const sourceList = realtimeDivisi && realtimeDivisi.length > 0 ? realtimeDivisi : apiDivisiList;
    return resolveDivisiDistribusiName(sourceList);
  }, [realtimeDivisi, apiDivisiList]);

  const withSyncedDistribusiName = useCallback(
    (doc: BastDocument): BastDocument => {
      if (!masterDistribusiSignerName) return doc;
      return {
        ...doc,
        namaPetugasDistribusi: masterDistribusiSignerName
      };
    },
    [masterDistribusiSignerName]
  );

  // Form for manual creation or editing
  const [formData, setFormData] = useState<Partial<BastDocument>>({});

  // Fetch BAST configuration
  const fetchBastConfig = async () => {
    try {
      const res = await fetch('/api/v1/penerima-manfaat/bast/config');
      const json = await res.json();
      if (json.success && json.data) {
        setBastConfig(json.data);
      }
    } catch (e) {
      console.error('Error fetching BAST config:', e);
    }
  };

  // Fetch Master Groups (for PIC & Contact auto-fill)
  const fetchGroupsMaster = async () => {
    try {
      const res = await fetch('/api/v1/penerima-manfaat/groups');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setGroupsMaster(json.data);
      }
    } catch (e) {
      console.error('Error fetching master groups:', e);
    }
  };

  // Save BAST numbering configuration
  const handleSaveBastConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSavingConfig(true);
    try {
      const res = await fetch('/api/v1/penerima-manfaat/bast/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bastConfig)
      });
      const json = await res.json();
      if (json.success) {
        onShowToast('Konfigurasi nomor urut surat BAST berhasil disimpan!', 'success');
        setIsConfigModalOpen(false);
        fetchBastList();
      } else {
        onShowToast(json.message || 'Gagal menyimpan konfigurasi nomor BAST', 'error');
      }
    } catch (err) {
      onShowToast('Gagal terhubung ke server', 'error');
    } finally {
      setIsSavingConfig(false);
    }
  };

  // Auto-fill PIC and contact when institution is selected
  const handleSelectLembaga = (namaLembaga: string) => {
    let pic = '';
    let telp = '';
    let porsi = 0;
    let alamat = '';
    let npsn = '';

    for (const grp of groupsMaster) {
      if (grp.lembagaList) {
        const found = grp.lembagaList.find((l: any) => (l.namaInstansi || '').trim().toLowerCase() === namaLembaga.trim().toLowerCase());
        if (found) {
          pic = found.picNama || grp.picNama || '';
          telp = found.nomorKontak || found.picKontak || grp.nomorKontak || grp.picKontak || '';
          porsi = found.total || 0;
          alamat = found.alamat || grp.alamat || '';
          npsn = found.npsn || '';
          break;
        }
      }
      if ((grp.nama || '').trim().toLowerCase() === namaLembaga.trim().toLowerCase()) {
        pic = grp.picNama || '';
        telp = grp.nomorKontak || grp.picKontak || '';
        alamat = grp.alamat || '';
      }
    }

    setFormData(prev => ({
      ...prev,
      namaSekolah: namaLembaga,
      npsn: npsn || prev.npsn || '',
      namaPic: pic || prev.namaPic || '',
      telponPic: telp || prev.telponPic || '',
      alamatSekolah: alamat || prev.alamatSekolah || '',
      jumlahPaketMakanan: porsi > 0 ? porsi : prev.jumlahPaketMakanan,
      jumlahAlatMakan: porsi > 0 ? porsi : prev.jumlahAlatMakan
    }));
  };

  // Fetch BAST list
  const fetchBastList = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateRangeFilter === 'single') {
        params.append('tanggal', selectedDate);
      } else {
        if (startDate) params.append('startDate', startDate);
        if (endDate) params.append('endDate', endDate);
      }
      if (searchQuery.trim()) {
        params.append('search', searchQuery.trim());
      }

      const res = await fetch(`/api/v1/penerima-manfaat/bast?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setBastList(json.data || []);
      } else {
        onShowToast(json.message || 'Gagal memuat data BAST', 'error');
      }
    } catch (err) {
      console.error('Error fetching BAST documents:', err);
      onShowToast('Gagal terhubung ke server', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBastConfig();
    fetchGroupsMaster();
  }, []);

  useEffect(() => {
    fetchBastList();
  }, [selectedDate, dateRangeFilter, startDate, endDate]);

  // Handle batch generation for selected date
  const handleGenerateBatch = async (force: boolean = false) => {
    setIsGenerating(true);
    try {
      const res = await fetch('/api/v1/penerima-manfaat/bast/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tanggal: selectedDate, force })
      });
      const json = await res.json();
      if (json.success) {
        onShowToast(json.message || 'BAST berhasil digenerate otomatis', 'success');
        fetchBastList();
      } else {
        onShowToast(json.message || 'Gagal generate BAST', 'error');
      }
    } catch (err) {
      onShowToast('Terjadi kesalahan saat generate BAST', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle Regenerate single BAST
  const handleRegenerateSingle = (doc: BastDocument) => {
    openConfirmModal({
      isOpen: true,
      title: 'Generate Ulang Dokumen BAST',
      message: `Apakah Anda yakin ingin memperbarui data BAST "${doc.nomorBast}" untuk ${doc.namaSekolah}? Jumlah paket akan disesuaikan dengan data penerima manfaat harian terbaru pada tanggal ${doc.tanggal}.`,
      confirmText: 'Ya, Generate Ulang',
      danger: false,
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/penerima-manfaat/bast/${doc.id}/regenerate`, {
            method: 'POST'
          });
          const json = await res.json();
          if (json.success) {
            onShowToast(json.message || 'BAST berhasil diperbarui', 'success');
            fetchBastList();
            if (previewDoc?.id === doc.id) {
              setPreviewDoc(json.data);
            }
          } else {
            onShowToast(json.message || 'Gagal meregenerasi dokumen', 'error');
          }
        } catch (err) {
          onShowToast('Gagal menghubungi server', 'error');
        }
      }
    });
  };

  // Handle Delete BAST
  const handleDeleteBast = (doc: BastDocument) => {
    openConfirmModal({
      isOpen: true,
      title: 'Hapus Dokumen BAST',
      message: `Konfirmasi: Hapus dokumen BAST "${doc.nomorBast}" (${doc.namaSekolah})? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus Dokumen',
      danger: true,
      onConfirm: async () => {
        try {
          const res = await fetch(`/api/v1/penerima-manfaat/bast/${doc.id}`, {
            method: 'DELETE'
          });
          const json = await res.json();
          if (json.success) {
            onShowToast('Dokumen BAST berhasil dihapus', 'success');
            fetchBastList();
            if (previewDoc?.id === doc.id) setPreviewDoc(null);
          } else {
            onShowToast(json.message || 'Gagal menghapus dokumen', 'error');
          }
        } catch (err) {
          onShowToast('Terjadi kesalahan saat menghapus BAST', 'error');
        }
      }
    });
  };

  // Handle Save Edit Form
  const handleSaveEdit = async () => {
    if (!editDoc && !formData.namaSekolah) {
      onShowToast('Nama sekolah/lembaga wajib diisi', 'error');
      return;
    }

    const docId = editDoc ? editDoc.id : formData.id;
    const isEdit = Boolean(editDoc);

    try {
      const url = isEdit
        ? `/api/v1/penerima-manfaat/bast/${docId}`
        : '/api/v1/penerima-manfaat/bast';
      const method = isEdit ? 'PUT' : 'POST';

      const payload = {
        ...formData,
        isDataLengkap: Boolean(
          formData.namaPic?.trim() &&
          formData.telponPic?.trim() &&
          formData.namaPetugasDistribusi?.trim()
        )
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();

      if (json.success) {
        onShowToast(
          isEdit ? 'Dokumen BAST berhasil diperbarui' : 'Dokumen BAST berhasil dibuat',
          'success'
        );
        setEditDoc(null);
        setIsCreateModalOpen(false);
        setFormData({});
        fetchBastList();
        if (previewDoc?.id === docId) {
          setPreviewDoc(json.data);
        }
      } else {
        onShowToast(json.message || 'Gagal menyimpan perubahan', 'error');
      }
    } catch (err) {
      onShowToast('Gagal menghubungi server', 'error');
    }
  };

  // Open Edit Modal
  const openEditModal = (doc: BastDocument) => {
    const synced = withSyncedDistribusiName(doc);
    setEditDoc(synced);
    setFormData({
      ...synced
    });
  };

  // Open Create Manual Modal
  const openCreateModal = () => {
    setIsCreateModalOpen(true);
    setFormData({
      tanggal: selectedDate,
      waktuPenerimaan: '................ WIB',
      namaSekolah: '',
      namaPic: '',
      telponPic: '',
      jumlahPaketMakanan: 0,
      jumlahAlatMakan: 0,
      namaPetugasDistribusi: masterDistribusiSignerName || 'Abdus Salam',
      telponPetugasDistribusi: '085212581665',
      namaTimDistribusi: 'Tim Distribusi SPPG Hafshawaty 001 Genggong',
      namaKepalaSppg: docTemplateConfig.profile.penanggungJawabNama || 'Sri Rohayu, S.Pd.',
      jabatanKepalaSppg: docTemplateConfig.profile.penanggungJawabJabatan || 'Kepala SPPG Probolinggo Krejengan Temenggungan',
      status: 'SIAP_DICETAK'
    });
  };

  // Print Document Trigger: Pops up the browser print dialog immediately with complete content!
  const handlePrintDocument = async (doc?: BastDocument) => {
    const target = doc || previewDoc;
    if (!target) return;
    const synced = withSyncedDistribusiName(target);
    onShowToast(`Membuka kotak dialog cetak ${synced.nomorBast}...`, 'success');
    await printBastDocumentDirectly(synced, false, docTemplateConfig);
  };

  // Print All BAST Documents simultaneously (Batch Print Out All)
  const handlePrintAll = async () => {
    if (filteredBast.length === 0) {
      onShowToast('Tidak ada dokumen BAST yang siap dicetak untuk filter saat ini', 'error');
      return;
    }
    const syncedList = filteredBast.map(withSyncedDistribusiName);
    onShowToast(`Membuka kotak dialog cetak untuk seluruh ${syncedList.length} dokumen BAST sekaligus...`, 'success');
    await printAllBastDocumentsDirectly(syncedList, false, docTemplateConfig);
  };

  // Download Word (.docx)
  const handleDownloadWord = async (doc: BastDocument) => {
    const synced = withSyncedDistribusiName(doc);
    try {
      onShowToast(`Menyiapkan unduhan Word: ${synced.nomorBast}...`, 'success');
      await downloadBastDocx(synced);
      onShowToast('File Word (.docx) berhasil diunduh', 'success');
    } catch (err) {
      console.error('Download error:', err);
      // Fallback to server route
      window.location.href = `/api/v1/penerima-manfaat/bast/${synced.id}/docx`;
    }
  };

  // Filtered List
  const filteredBast = bastList.filter((doc) => {
    const matchesSearch =
      doc.namaSekolah.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.nomorBast.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (doc.namaPic && doc.namaPic.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (filterStatus === 'ALL') return true;
    if (filterStatus === 'INCOMPLETE') return !doc.isDataLengkap;
    return doc.status === filterStatus;
  });

  // KPI Calculations
  const totalDocs = bastList.length;
  const readyDocs = bastList.filter((d) => d.status === 'SIAP_DICETAK' || d.status === 'FINAL').length;
  const incompleteDocs = bastList.filter((d) => !d.isDataLengkap).length;
  const totalPaket = bastList.reduce((acc, d) => acc + (d.jumlahPaketMakanan || 0), 0);

  // Quick Date Navigation
  const changeDateByDays = (delta: number) => {
    setSelectedDate((prev) => shiftDateInputValue(prev || getLocalDateInputValue(), delta));
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP TOOLBAR: Date Selector, Generate Actions & Navigation */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        {/* Date Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200/70">
            <button
              onClick={() => changeDateByDays(-1)}
              className="p-1.5 hover:bg-white text-slate-600 rounded-xl transition-all"
              title="Hari Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 px-2.5 py-1">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setDateRangeFilter('single');
                }}
                className="bg-transparent text-sm font-bold text-slate-800 outline-none cursor-pointer"
              />
            </div>
            <button
              onClick={() => changeDateByDays(1)}
              className="p-1.5 hover:bg-white text-slate-600 rounded-xl transition-all"
              title="Hari Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => {
              setSelectedDate(getLocalDateInputValue());
              setDateRangeFilter('single');
            }}
            className="px-3.5 py-2 text-xs font-semibold rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all"
          >
            Hari Ini
          </button>

          <button
            onClick={() => fetchBastList()}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl transition-all"
            title="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Action Buttons: Auto Generate, Manual Create, Print All & Number Config */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setIsConfigModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 text-xs sm:text-sm font-bold rounded-2xl border border-slate-200 transition-all cursor-pointer"
            title="Atur penomoran surat otomatis BAST sesuai etika administrasi persuratan"
          >
            <Settings className="w-4 h-4 text-slate-500" />
            <span>⚙️ Atur Nomor Urut</span>
          </button>

          <button
            type="button"
            onClick={() => handleGenerateBatch(false)}
            disabled={isGenerating}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-sm font-bold rounded-2xl shadow-sm shadow-emerald-600/20 transition-all duration-150 disabled:opacity-60 cursor-pointer"
            title="Buat dokumen BAST otomatis untuk semua sekolah di tanggal terpilih"
          >
            <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
            <span>{isGenerating ? 'Memproses...' : '⚡ Generate BAST Otomatis'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrintAll}
            disabled={filteredBast.length === 0}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-sm font-bold rounded-2xl shadow-sm shadow-blue-600/25 transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            title="Cetak seluruh dokumen BAST sekaligus (Semua Lembaga)"
          >
            <Printer className="w-4 h-4" />
            <span>Print Out All</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 active:scale-95 text-white text-sm font-semibold rounded-2xl shadow-sm transition-all duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Buat BAST Baru</span>
          </button>
        </div>
      </div>

      {/* 2. KPI SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Total Dokumen BAST
            </span>
            <div className="text-2xl font-black text-slate-900">{totalDocs}</div>
            <p className="text-[11px] text-slate-500">Sekolah/lembaga terdistribusi</p>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
            <FileText className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Siap Cetak / Final
            </span>
            <div className="text-2xl font-black text-emerald-600">{readyDocs}</div>
            <p className="text-[11px] text-slate-500">Dokumen lengkap & valid</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <FileCheck className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Data Belum Lengkap
            </span>
            <div className={`text-2xl font-black ${incompleteDocs > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
              {incompleteDocs}
            </div>
            <p className="text-[11px] text-slate-500">Perlu melengkapi PIC / Kontak</p>
          </div>
          <div className={`p-3 rounded-2xl ${incompleteDocs > 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-400'}`}>
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Total Paket Makanan
            </span>
            <div className="text-2xl font-black text-indigo-600">
              {totalPaket.toLocaleString('id-ID')}
            </div>
            <p className="text-[11px] text-slate-500">Porsi makanan & alat makan</p>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 3. SEARCH & FILTER TOOLBAR */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Bar */}
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder="Cari nama sekolah, no. BAST, atau PIC..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 focus:bg-white text-sm rounded-2xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all"
          />
        </div>

        {/* Status Filter Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          {[
            { id: 'ALL', label: 'Semua Status' },
            { id: 'SIAP_DICETAK', label: 'Siap Dicetak' },
            { id: 'FINAL', label: 'Final' },
            { id: 'DRAFT', label: 'Draft' },
            { id: 'INCOMPLETE', label: 'Belum Lengkap' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                filterStatus === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. TABLE OF BAST DOCUMENTS */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-slate-800 text-base">
              Daftar Berita Acara Serah Terima (BAST)
            </h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
              {filteredBast.length} dokumen
            </span>
          </div>

          {filteredBast.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintAll}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-xs transition-all cursor-pointer border border-blue-200"
                title="Cetak seluruh dokumen BAST sekaligus"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Out All ({filteredBast.length})</span>
              </button>

              <button
                onClick={() => handleGenerateBatch(true)}
                className="text-xs font-semibold text-slate-500 hover:text-emerald-600 flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-emerald-50 transition-all cursor-pointer"
                title="Generate ulang seluruh data BAST tanggal ini"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Perbarui Semua</span>
              </button>
            </div>
          )}

      {/* ========================================================= */}
      {/* 7. MODAL: PENGATURAN NOMOR URUT SURAT BAST (ETIKA PERSURATAN) */}
      {/* ========================================================= */}
      {isConfigModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-3xl border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Pengaturan Penomoran Surat BAST
                  </h3>
                  <p className="text-xs text-slate-500">
                    Sesuai Standar Etika Administrasi Persuratan SPPG
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfigModalOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="Tutup Pengaturan BAST"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Preview Box */}
            <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-2 shadow-xs">
              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                📄 Contoh Format Penomoran Surat
              </div>
              <div className="text-lg font-black text-amber-300 font-mono tracking-wide">
                {String(bastConfig.startNumber || 1).padStart(bastConfig.digitCount || 4, '0')}/
                {bastConfig.kodeJenisSurat || 'BAST'}/
                {bastConfig.kodeInstansi || 'SPPG-TMG'}/
                X/2026
              </div>
              <div className="text-[11px] text-slate-300 grid grid-cols-5 gap-1 pt-1 border-t border-slate-800 text-center">
                <div>
                  <span className="block text-[9px] text-slate-400">1. Urut</span>
                  <span className="font-bold text-emerald-400">
                    {String(bastConfig.startNumber || 1).padStart(bastConfig.digitCount || 4, '0')}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">2. Jenis</span>
                  <span className="font-bold text-cyan-400">{bastConfig.kodeJenisSurat}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">3. Instansi</span>
                  <span className="font-bold text-purple-400">{bastConfig.kodeInstansi}</span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">4. Bulan</span>
                  <span className="font-bold text-amber-400">Romawi</span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">5. Tahun</span>
                  <span className="font-bold text-rose-400">Masehi</span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveBastConfig} className="space-y-4 text-xs">
              {/* Nomor Urut Pertama & Jumlah Digit */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Nomor Urut Pertama (Awal)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={bastConfig.startNumber}
                    onChange={(e) =>
                      setBastConfig({ ...bastConfig, startNumber: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Surat berikutnya akan bertambah (+1) secara otomatis.
                  </p>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Format Digit Padding
                  </label>
                  <select
                    value={bastConfig.digitCount}
                    onChange={(e) =>
                      setBastConfig({ ...bastConfig, digitCount: Number(e.target.value) || 4 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-bold text-slate-800 outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value={3}>3 Digit (001, 002, ...)</option>
                    <option value={4}>4 Digit (0001, 0002, ...)</option>
                    <option value={5}>5 Digit (00001, 00002, ...)</option>
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Standar administrasi resmi: 4 digit.
                  </p>
                </div>
              </div>

              {/* Kode Jenis Surat & Kode Instansi */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Kode Jenis Surat
                  </label>
                  <input
                    type="text"
                    value={bastConfig.kodeJenisSurat}
                    onChange={(e) =>
                      setBastConfig({ ...bastConfig, kodeJenisSurat: e.target.value.toUpperCase() })
                    }
                    placeholder="BAST"
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-bold uppercase text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Kode Instansi SPPG
                  </label>
                  <input
                    type="text"
                    value={bastConfig.kodeInstansi}
                    onChange={(e) =>
                      setBastConfig({ ...bastConfig, kodeInstansi: e.target.value.toUpperCase() })
                    }
                    placeholder="SPPG-TMG"
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-bold uppercase text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Toggle Reset Bulanan */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-800">Reset Nomor Urut Tiap Bulan</div>
                  <div className="text-[10px] text-slate-500">
                    Jika aktif, nomor urut akan kembali ke nomor awal saat berganti bulan/tahun baru.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={bastConfig.resetMonthly}
                  onChange={(e) =>
                    setBastConfig({ ...bastConfig, resetMonthly: e.target.checked })
                  }
                  className="w-5 h-5 accent-emerald-600 rounded cursor-pointer"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsConfigModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer flex items-center justify-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white cursor-pointer shadow-xs transition-all disabled:opacity-50 flex items-center justify-center"
                >
                  {isSavingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Nomor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </div>

        {isLoading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-slate-400">
            <RefreshCw className="w-7 h-7 animate-spin text-emerald-500" />
            <p className="text-sm font-medium">Memuat data BAST...</p>
          </div>
        ) : filteredBast.length === 0 ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3 text-center">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-3xl flex items-center justify-center">
              <FileCheck className="w-8 h-8" />
            </div>
            <h4 className="font-bold text-slate-800 text-base">Belum Ada Dokumen BAST</h4>
            <p className="text-slate-500 text-sm max-w-md">
              Belum ada berita acara serah terima untuk tanggal{' '}
              <strong className="text-slate-700">{selectedDate}</strong>. Anda dapat mengklik tombol
              generate otomatis di bawah ini untuk membuat dokumen bagi seluruh sekolah terdistribusi.
            </p>
            <button
              onClick={() => handleGenerateBatch(false)}
              disabled={isGenerating}
              className="mt-2 flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-sm font-bold rounded-2xl shadow-sm transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate BAST Otomatis Sekarang</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-slate-500 font-bold text-xs uppercase tracking-wider">
                  <th className="px-5 py-3.5 w-12 text-center">No</th>
                  <th className="px-5 py-3.5">Nomor BAST</th>
                  <th className="px-5 py-3.5">Sekolah / Lembaga</th>
                  <th className="px-5 py-3.5 text-center">Jumlah Paket</th>
                  <th className="px-5 py-3.5">PIC Sekolah</th>
                  <th className="px-5 py-3.5 text-center">Status</th>
                  <th className="px-5 py-3.5 text-right">Aksi Dokumen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBast.map((doc, idx) => {
                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* 1. No */}
                      <td className="px-5 py-3.5 text-center text-slate-400 font-semibold text-xs">
                        {idx + 1}
                      </td>

                      {/* 2. Nomor BAST */}
                      <td className="px-5 py-3.5">
                        <div className="font-mono font-bold text-xs text-slate-900 group-hover:text-emerald-700 transition-colors">
                          {doc.nomorBast}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>{doc.hariTanggalFormatted}</span>
                        </div>
                      </td>

                      {/* 3. Sekolah / Lembaga */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-800">{doc.namaSekolah}</span>
                          {doc.npsn && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                              NPSN: {doc.npsn}
                            </span>
                          )}
                        </div>
                        {doc.alamatSekolah && (
                          <div className="text-[11px] text-slate-400 pl-6 truncate max-w-xs">
                            {doc.alamatSekolah}
                          </div>
                        )}
                      </td>

                      {/* 4. Jumlah Paket */}
                      <td className="px-5 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 font-black text-xs border border-emerald-200/60">
                          {doc.jumlahPaketMakanan.toLocaleString('id-ID')} Porsi
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Alat Makan: {doc.jumlahAlatMakan}
                        </div>
                      </td>

                      {/* 5. PIC & Kontak */}
                      <td className="px-5 py-3.5">
                        {doc.namaPic ? (
                          <div>
                            <div className="font-semibold text-slate-800 flex items-center gap-1.5 text-xs">
                              <User className="w-3 h-3 text-slate-400" />
                              <span>{doc.namaPic}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{doc.telponPic || '-'}</span>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => openEditModal(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-xs font-bold border border-amber-200/60 hover:bg-amber-100 transition-all"
                          >
                            <AlertCircle className="w-3 h-3" />
                            <span>Lengkapi PIC</span>
                          </button>
                        )}
                      </td>

                      {/* 6. Status */}
                      <td className="px-5 py-3.5 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {doc.status === 'FINAL' && (
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                              FINAL
                            </span>
                          )}
                          {doc.status === 'SIAP_DICETAK' && (
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                              SIAP DICETAK
                            </span>
                          )}
                          {doc.status === 'DRAFT' && (
                            <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-slate-100 text-slate-600 border border-slate-200">
                              DRAFT
                            </span>
                          )}

                          {!doc.isDataLengkap && (
                            <span className="text-[10px] font-semibold text-amber-600 flex items-center gap-0.5">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              <span>Belum Lengkap</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 7. Action Buttons */}
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Pratinjau Dokumen */}
                          <button
                            onClick={() => setPreviewDoc(doc)}
                            className="p-2 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-all"
                            title="Pratinjau Dokumen BAST"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Unduh Word (.docx) */}
                          <button
                            onClick={() => handleDownloadWord(doc)}
                            className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-xl transition-all"
                            title="Unduh Microsoft Word (.docx)"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {/* Cetak Langsung */}
                          <button
                            onClick={() => handlePrintDocument(doc)}
                            className="p-2 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-xl transition-all cursor-pointer"
                            title="Cetak Dokumen BAST (Munculkan Kotak Print)"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {/* Edit / Lengkapi */}
                          <button
                            onClick={() => openEditModal(doc)}
                            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all"
                            title="Edit Data / PIC"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {/* Generate Ulang */}
                          <button
                            onClick={() => handleRegenerateSingle(doc)}
                            className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-all"
                            title="Generate Ulang Data"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>

                          {/* Hapus */}
                          <button
                            onClick={() => handleDeleteBast(doc)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                            title="Hapus Dokumen"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* ========================================================= */}
      {/* 5. MODAL: PRATINJAU DOKUMEN BAST (HIGH FIDELITY TO PDF)   */}
      {/* ========================================================= */}
      {previewDoc && (
        <div className="print-modal-root fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static">
          <div className="bg-white w-full max-w-4xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col my-auto max-h-[85dvh] print:max-h-none print:shadow-none print:border-none print:w-full print:rounded-none">
            {/* Modal Header (Hidden on Print) */}
            <div className="p-4 md:p-5 bg-slate-900 text-white flex items-center justify-between print:hidden">
              <div className="flex items-center gap-3">
                <span className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
                  <FileCheck className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-bold text-sm md:text-base">
                    Pratinjau Berita Acara Serah Terima (BAST)
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    Nomor: {previewDoc.nomorBast} • {previewDoc.namaSekolah}
                  </p>
                </div>
              </div>

              {/* Action Buttons in Modal Header */}
              <div className="flex flex-wrap items-center gap-2">

                <button
                  onClick={() => handleDownloadWord(previewDoc)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-all"
                  title="Unduh Dokumen Word (.docx)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Unduh Word</span>
                </button>

                <button
                  onClick={() => handlePrintDocument(previewDoc)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-all"
                  title="Cetak Dokumen atau Simpan PDF"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / PDF</span>
                </button>

                <button
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl transition-all ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Document Body (Printable Container) */}
            <div className="p-4 md:p-8 overflow-y-auto bg-slate-100/50 text-slate-900 select-text print:p-0 print:bg-white print:overflow-visible">
              {/* STYLES FOR PRINT ONLY */}
              <style>{`
                @media print {
                  body * {
                    visibility: hidden;
                  }
                  #bast-print-sheet, #bast-print-sheet * {
                    visibility: visible;
                  }
                  #bast-print-sheet {
                    position: absolute;
                    left: 0;
                    top: 0;
                    width: 100%;
                    max-width: 100% !important;
                    padding: 8mm 14mm !important;
                    margin: 0 !important;
                    font-family: 'Times New Roman', Times, serif !important;
                    font-size: 10.5pt !important;
                    line-height: 1.25 !important;
                    color: black !important;
                    background: white !important;
                    box-shadow: none !important;
                    border: none !important;
                  }
                  @page {
                    size: A4 portrait;
                    margin: 6mm 10mm;
                  }
                }
              `}</style>

              {/* A4 Sheet Container */}
              <div
                id="bast-print-sheet"
                className="max-w-[760px] mx-auto bg-white p-6 sm:p-10 shadow-lg print:shadow-none border border-slate-200/60 print:border-none text-black font-serif leading-tight select-text"
                style={{ fontFamily: "'Times New Roman', Times, serif" }}
              >
                {(() => {
                  const cleanDate = previewDoc.hariTanggalFormatted.includes(',')
                    ? previewDoc.hariTanggalFormatted.split(',')[1].trim()
                    : previewDoc.hariTanggalFormatted;
                  const cleanWaktu = previewDoc.waktuPenerimaan && previewDoc.waktuPenerimaan !== 'Jam 07:30 WIB' && previewDoc.waktuPenerimaan !== '07:30 WIB' && !previewDoc.waktuPenerimaan.includes('…………')
                    ? previewDoc.waktuPenerimaan.replace(/^Jam\s*/i, '').trim()
                    : '................ WIB';

                  return (
                    <div className="space-y-6">
                      {/* ========================================================= */}
                      {/* BAGIAN A: BERITA ACARA PENERIMAAN PAKET MAKANAN         */}
                      {/* ========================================================= */}
                      <div className="space-y-3">
                        {/* Header dengan Logo Master Template & Judul Terpusat */}
                        <div className="relative flex items-center justify-center min-h-[54px]">
                          {docTemplateConfig.letterhead.showLogo !== false && (
                            <div className="absolute left-0 top-0">
                              <img
                                src={resolveLetterheadLogoUrl(docTemplateConfig.letterhead.logoUrl)}
                                alt="Logo Instansi"
                                className="w-12 h-12 object-contain"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            </div>
                          )}
                          <div className="text-center px-14">
                            <p className="text-[8.5pt] font-bold uppercase tracking-wide text-slate-900 leading-tight mb-0.5">
                              {docTemplateConfig.letterhead.namaInstansi || docTemplateConfig.profile.namaInstansi} • {docTemplateConfig.letterhead.namaSppg || docTemplateConfig.profile.namaSppg}
                            </p>
                            <h2 className="text-[12.5pt] font-bold underline uppercase tracking-wide leading-tight">
                              BERITA ACARA PENERIMAAN PAKET MAKANAN
                            </h2>
                            <h3 className="text-[11.5pt] font-bold underline uppercase tracking-wide leading-tight mt-0.5">
                              PROGRAM MAKAN BERGIZI
                            </h3>
                            <p className="text-[10.5pt] font-normal leading-tight mt-0.5">
                              Nomor: {previewDoc.nomorBast}
                            </p>
                          </div>
                        </div>

                        {/* Paragraf Narasi Bagian A */}
                        <p className="text-justify text-[10.5pt] leading-normal mt-2">
                          Pada Hari <strong className="font-bold">{previewDoc.hari}</strong> Tanggal{' '}
                          <strong className="font-bold">{cleanDate}</strong> Jam{' '}
                          <span className="underline">................ WIB</span> Telah Diterima Paket
                          Makanan Bergizi Gratis (MBG) Sejumlah :{' '}
                          <strong className="font-bold">{previewDoc.jumlahPaketMakanan}</strong> dalam
                          keadaan baik dan layak dikonsumsi dari {previewDoc.namaSppg}.
                        </p>

                        {/* Yang Menyerahkan (Atas) */}
                        <div className="space-y-0.5 text-[10.5pt] pt-1">
                          <div className="flex items-baseline">
                            <span className="w-44">Yang Menyerahkan</span>
                            <span>
                              : <strong className="font-bold">{previewDoc.namaTimDistribusi}</strong>
                            </span>
                          </div>
                          <div className="flex items-baseline">
                            <span className="w-44">Nomor Telpon</span>
                            <span>
                              : <strong className="font-bold">{previewDoc.telponPetugasDistribusi || '085212581665'}</strong>
                            </span>
                          </div>
                          <div className="pt-16">
                            <span className="font-bold">
                              ({masterDistribusiSignerName || previewDoc.namaPetugasDistribusi || 'Abdus Salam'} )
                            </span>
                            <div className="w-56 border-b border-black mt-0.5"></div>
                          </div>
                        </div>

                        {/* Grid Bagian Bawah: Kiri Diterima Lembaga, Kanan Kotak Mengetahui */}
                        <div className="grid grid-cols-12 gap-3 text-[10.5pt] items-start pt-1">
                          {/* Kiri: Diterima Oleh Lembaga */}
                          <div className="col-span-7 space-y-0.5">
                            <div className="flex items-baseline">
                              <span className="w-44 font-bold">Diterima Oleh Lembaga:</span>
                              <strong className="font-bold uppercase">{previewDoc.namaSekolah}</strong>
                              {previewDoc.npsn && (
                                <span className="text-[9.5pt] font-normal text-slate-700 ml-1.5">(NPSN: {previewDoc.npsn})</span>
                              )}
                            </div>
                            <div className="flex items-baseline">
                              <span className="w-44">PIC</span>
                              <span>: {previewDoc.namaPic || 'Lulut Biyadillah'}</span>
                            </div>
                            <div className="flex items-baseline">
                              <span className="w-44">Nomor Telpon</span>
                              <span>: {previewDoc.telponPic || '085234834095'}</span>
                            </div>
                            <div className="pt-16">
                              <div className="font-bold">
                                ( {previewDoc.namaPic || 'Lulut Biyadillah'} )
                              </div>
                              <div className="w-56 border-b border-black mt-0.5"></div>
                            </div>
                          </div>

                          {/* Kanan: Kotak Mengetahui */}
                          <div className="col-span-5 border border-black p-2.5 rounded-none text-[10pt] min-h-[142px] flex flex-col justify-between">
                            <div>
                              <div>Mengetahui:</div>
                              <div className="h-14 flex items-center justify-start my-0.5">
                                <img
                                  src="/assets/aistudio/Untitled_design__4__71e57967.png"
                                  alt="TTD Kepala SPPG Probolinggo Krejengan Temenggungan"
                                  className="max-h-14 w-auto object-contain mix-blend-multiply"
                                />
                              </div>
                            </div>
                            <div>
                              <div className="font-bold underline leading-tight">
                                {previewDoc.namaKepalaSppg || docTemplateConfig.profile.penanggungJawabNama || 'Sri Rohayu, S.Pd.'}
                              </div>
                              <div className="leading-tight text-[9.5pt]">
                                {previewDoc.jabatanKepalaSppg || docTemplateConfig.profile.penanggungJawabJabatan || 'Kepala SPPG'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* ========================================================= */}
                      {/* BAGIAN B: BERITA ACARA PENYERAHAN ALAT MAKAN             */}
                      {/* ========================================================= */}
                      <div className="space-y-3 pt-2">
                        {/* Header dengan Logo Master Template & Judul Terpusat */}
                        <div className="relative flex items-center justify-center min-h-[54px]">
                          {docTemplateConfig.letterhead.showLogo !== false && (
                            <div className="absolute left-0 top-0">
                              <img
                                src={resolveLetterheadLogoUrl(docTemplateConfig.letterhead.logoUrl)}
                                alt="Logo Instansi"
                                className="w-12 h-12 object-contain"
                                onError={(e) => {
                                  (e.target as HTMLElement).style.display = 'none';
                                }}
                              />
                            </div>
                          )}
                          <div className="text-center px-14">
                            <p className="text-[8.5pt] font-bold uppercase tracking-wide text-slate-900 leading-tight mb-0.5">
                              {docTemplateConfig.letterhead.namaInstansi || docTemplateConfig.profile.namaInstansi} • {docTemplateConfig.letterhead.namaSppg || docTemplateConfig.profile.namaSppg}
                            </p>
                            <h2 className="text-[12.5pt] font-bold underline uppercase tracking-wide leading-tight">
                              BERITA ACARA PENYERAHAN ALAT MAKAN
                            </h2>
                            <h3 className="text-[11.5pt] font-bold underline uppercase tracking-wide leading-tight mt-0.5">
                              PROGRAM MAKAN BERGIZI
                            </h3>
                            <p className="text-[10.5pt] font-normal leading-tight mt-0.5">
                              Nomor: {previewDoc.nomorBast}
                            </p>
                          </div>
                        </div>

                        {/* Paragraf Narasi Bagian B */}
                        <p className="text-justify text-[10.5pt] leading-normal mt-2">
                          Pada Hari <strong className="font-bold">{previewDoc.hari}</strong> Tanggal{' '}
                          <strong className="font-bold">{cleanDate}</strong> Jam{' '}
                          <span className="underline">................ WIB</span> Telah Diterima Kembali
                          Alat Makan Sejumlah :{' '}
                          <strong className="font-bold">
                            {previewDoc.jumlahAlatMakan || previewDoc.jumlahPaketMakanan}
                          </strong>{' '}
                          Paket Alat Makan Bergizi Dari {previewDoc.namaSppg}.
                        </p>

                        {/* Yang Menyerahkan (diisi oleh Lembaga) (Atas) */}
                        <div className="space-y-0.5 text-[10.5pt] pt-1">
                          <div className="flex items-baseline">
                            <span className="w-72 font-bold">
                              Yang Menyerahkan (diisi oleh Lembaga):
                            </span>
                            <strong className="font-bold uppercase">{previewDoc.namaSekolah}</strong>
                            {previewDoc.npsn && (
                              <span className="text-[9.5pt] font-normal text-slate-700 ml-1.5">(NPSN: {previewDoc.npsn})</span>
                            )}
                          </div>
                          <div className="flex items-baseline">
                            <span className="w-72">PIC</span>
                            <span>: {previewDoc.namaPic || 'Lulut Biyadillah'}</span>
                          </div>
                          <div className="flex items-baseline">
                            <span className="w-72">Nomor Telpon</span>
                            <span>: {previewDoc.telponPic || '085234834095'}</span>
                          </div>
                          <div className="pt-16">
                            <span className="font-bold">
                              ({previewDoc.namaPic || 'Lulut Biyadillah'})
                            </span>
                            <div className="w-56 border-b border-black mt-0.5"></div>
                          </div>
                        </div>

                        {/* Grid Bagian Bawah: Kiri Diterima Tim Distribusi, Kanan Kotak Mengetahui */}
                        <div className="grid grid-cols-12 gap-3 text-[10.5pt] items-start pt-1">
                          {/* Kiri: Diterima Oleh Tim Distribusi */}
                          <div className="col-span-7 space-y-0.5">
                            <div className="flex items-baseline">
                              <span className="w-36">Diterima Oleh</span>
                              <span>
                                : <strong className="font-bold">Tim Distribusi</strong>
                              </span>
                            </div>
                            <div className="flex items-baseline">
                              <span className="w-36"></span>
                              <strong className="font-bold">
                                SPPG Hafshawaty 001 Genggong
                              </strong>
                            </div>
                            <div className="flex items-baseline">
                              <span className="w-36">Nomor Telpon</span>
                              <span>
                                : <strong className="font-bold">{previewDoc.telponPetugasDistribusi || '085212581665'}</strong>
                              </span>
                            </div>
                            <div className="pt-16">
                              <div className="font-bold">
                                ({masterDistribusiSignerName || previewDoc.namaPetugasDistribusi || 'Abdus Salam'})
                              </div>
                              <div className="w-56 border-b border-black mt-0.5"></div>
                            </div>
                          </div>

                          {/* Kanan: Kotak Mengetahui */}
                          <div className="col-span-5 border border-black p-2.5 rounded-none text-[10pt] min-h-[142px] flex flex-col justify-between">
                            <div>
                              <div>Mengetahui:</div>
                              <div className="h-14 flex items-center justify-start my-0.5">
                                <img
                                  src="/assets/aistudio/Untitled_design__4__71e57967.png"
                                  alt="TTD Kepala SPPG Probolinggo Krejengan Temenggungan"
                                  className="max-h-14 w-auto object-contain mix-blend-multiply"
                                />
                              </div>
                            </div>
                            <div>
                              <div className="font-bold underline leading-tight">
                                {previewDoc.namaKepalaSppg || docTemplateConfig.profile.penanggungJawabNama || 'Sri Rohayu, S.Pd.'}
                              </div>
                              <div className="leading-tight text-[9.5pt]">
                                {previewDoc.jabatanKepalaSppg || docTemplateConfig.profile.penanggungJawabJabatan || 'Kepala SPPG'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Modal Footer (Hidden on Print) */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Status Dokumen:</span>
                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800">
                  {previewDoc.status}
                </span>
                {!previewDoc.isDataLengkap && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800">
                    Perlu Melengkapi Data
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => openEditModal(previewDoc)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 transition-all"
                >
                  Edit / Lengkapi PIC
                </button>
                <button
                  onClick={() => handleDownloadWord(previewDoc)}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all"
                >
                  Unduh Word (.docx)
                </button>
                <button
                  onClick={() => handlePrintDocument(previewDoc)}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition-all"
                >
                  Cetak / PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 6. MODAL: EDIT / LENGKAPI DATA BAST & PIC SEKOLAH         */}
      {/* ========================================================= */}
      {(editDoc || isCreateModalOpen) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-xl max-h-[85dvh] rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editDoc ? 'Edit / Lengkapi Data BAST' : 'Buat Dokumen BAST Baru'}
                </h3>
                <p className="text-xs text-slate-500">
                  Perubahan nama PIC dan telepon akan otomatis diperbarui pada profil sekolah
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditDoc(null);
                  setIsCreateModalOpen(false);
                }}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="Tutup Form BAST"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 flex-1 overflow-y-auto pr-1">
              {/* Tanggal & Waktu */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Tanggal Distribusi
                  </label>
                  <input
                    type="date"
                    value={formData.tanggal || ''}
                    onChange={(e) => setFormData({ ...formData, tanggal: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-semibold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Waktu Penerimaan
                  </label>
                  <input
                    type="text"
                    value={formData.waktuPenerimaan || ''}
                    placeholder="Contoh: ................ WIB"
                    onChange={(e) =>
                      setFormData({ ...formData, waktuPenerimaan: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Nama Sekolah & Alamat */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Nama Sekolah / Lembaga
                  </label>
                  {formData.namaSekolah && (
                    <button
                      type="button"
                      onClick={() => handleSelectLembaga(formData.namaSekolah!)}
                      className="text-[10px] text-emerald-600 hover:text-emerald-700 font-bold flex items-center gap-1 cursor-pointer"
                      title="Isi otomatis PIC dan kontak dari Pengaturan Kelompok"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Sinkron PIC dari Kelompok</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      list="sekolah-lembaga-datalist"
                      value={formData.namaSekolah || ''}
                      placeholder="Contoh: TK ZAINUL HASAN, SMP ZAINUL HASAN 1 GENGGONG, dll."
                      onChange={(e) => handleSelectLembaga(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-semibold outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={formData.npsn || ''}
                      placeholder="NPSN (e.g. 20512345)"
                      onChange={(e) => setFormData({ ...formData, npsn: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-semibold outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
                <datalist id="sekolah-lembaga-datalist">
                  {groupsMaster.flatMap(g => (g.lembagaList || []).map((l: any) => l.namaInstansi || l.nama)).filter(Boolean).map((name, i) => (
                    <option key={i} value={name} />
                  ))}
                  {groupsMaster.map((g, i) => (
                    <option key={`grp-${i}`} value={g.nama} />
                  ))}
                </datalist>
                <p className="text-[10px] text-slate-400 mt-1">
                  Pilih atau ketik nama lembaga sasaran. Nama PIC & Nomor Kontak akan terisi otomatis dari data kelompok.
                </p>
              </div>

              {/* Data PIC Sekolah */}
              <div className="p-3.5 bg-emerald-50/70 rounded-2xl border border-emerald-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Data PIC Sekolah / Lembaga Penerima</span>
                  </span>
                  <span className="text-[10px] text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md font-semibold">
                    Tersinkron Kelompok
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">
                      Nama PIC
                    </label>
                    <input
                      type="text"
                      value={formData.namaPic || ''}
                      placeholder="Contoh: Lulut Biyadillah"
                      onChange={(e) => setFormData({ ...formData, namaPic: e.target.value })}
                      className="w-full px-3 py-2 bg-white rounded-xl border border-emerald-200 text-sm font-medium outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">
                      Nomor HP / WA PIC
                    </label>
                    <input
                      type="text"
                      value={formData.telponPic || ''}
                      placeholder="Contoh: 085234834095"
                      onChange={(e) => setFormData({ ...formData, telponPic: e.target.value })}
                      className="w-full px-3 py-2 bg-white rounded-xl border border-emerald-200 text-sm font-medium outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* Jumlah Paket Makanan & Alat Makan */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Jumlah Paket Makanan
                  </label>
                  <input
                    type="number"
                    value={formData.jumlahPaketMakanan || 0}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        jumlahPaketMakanan: Number(e.target.value),
                        jumlahAlatMakan: Number(e.target.value)
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Jumlah Paket Alat Makan
                  </label>
                  <input
                    type="number"
                    value={formData.jumlahAlatMakan || 0}
                    onChange={(e) =>
                      setFormData({ ...formData, jumlahAlatMakan: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Petugas Distribusi */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Nama Petugas Distribusi
                  </label>
                  <input
                    type="text"
                    value={formData.namaPetugasDistribusi || ''}
                    placeholder="Contoh: Abdus Salam"
                    onChange={(e) =>
                      setFormData({ ...formData, namaPetugasDistribusi: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500"
                  />
                  {masterDistribusiSignerName && (
                    <p className="text-[10px] text-emerald-700 font-medium mt-1">
                      Otomatis menyesuaikan dari Master Divisi (Divisi Distribusi): <strong>{masterDistribusiSignerName}</strong>
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    No HP Petugas Distribusi
                  </label>
                  <input
                    type="text"
                    value={formData.telponPetugasDistribusi || ''}
                    placeholder="Contoh: 085212581665"
                    onChange={(e) =>
                      setFormData({ ...formData, telponPetugasDistribusi: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Status Dokumen */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Status Dokumen
                </label>
                <select
                  value={formData.status || 'SIAP_DICETAK'}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value as BastStatus })
                  }
                  className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 text-sm font-semibold outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="SIAP_DICETAK">SIAP DICETAK</option>
                  <option value="FINAL">FINAL</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditDoc(null);
                  setIsCreateModalOpen(false);
                }}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-all cursor-pointer flex items-center justify-center"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white transition-all cursor-pointer flex items-center justify-center"
              >
                Simpan BAST
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
