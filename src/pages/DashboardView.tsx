import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Users, 
  Activity, 
  ArrowUpRight, 
  Star, 
  Calendar, 
  Bell, 
  Clock, 
  CheckCircle2, 
  TrendingUp,
  FileSpreadsheet,
  Layers,
  Sparkles,
  Search,
  Check,
  Plus,
  ShieldCheck,
  MessageSquare,
  Send,
  X,
  FileText,
  Printer,
  Flame,
  RefreshCw,
  Boxes
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip 
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { MasterBarang, StockSummaryMetrics } from '../types';
import { useFirestoreRealtime } from '../lib/useFirestoreRealtime';
import { PenerimaManfaatDashboardWidget } from '../components/dashboard/PenerimaManfaatDashboardWidget';
import { DaftarMenuHarianDashboardWidget } from '../components/dashboard/DaftarMenuHarianDashboardWidget';
import { KeteranganTugasDivisiWidget } from '../components/dashboard/KeteranganTugasDivisiWidget';
import { AbsensiPetugasPublicCard } from '../components/dashboard/AbsensiPetugasPublicCard';
import { GlobalReportHeader } from '../components/document/GlobalReportHeader';
import { GlobalReportFooter } from '../components/document/GlobalReportFooter';
import { DocumentSignatures } from '../components/document/DocumentSignatures';
import { PrintableReportShell } from '../components/document/PrintableReportShell';
import { FirebaseSetupGuide } from '../components/common/FirebaseSetupGuide';

interface DashboardViewProps {
  onNavigate: (path: string) => void;
}

const MONTHLY_ANALYTICS_DATA = [
  { month: 'Jan', inventory: 3200, fuelExpense: 2.8, value: 1.1 },
  { month: 'Feb', inventory: 3500, fuelExpense: 2.9, value: 1.25 },
  { month: 'Mar', inventory: 3800, fuelExpense: 3.1, value: 1.32 },
  { month: 'Apr', inventory: 3600, fuelExpense: 3.0, value: 1.28 },
  { month: 'May', inventory: 4000, fuelExpense: 3.3, value: 1.40 },
  { month: 'Jun', inventory: 4150, fuelExpense: 3.4, value: 1.45 },
  { month: 'Jul', inventory: 4280, fuelExpense: 3.45, value: 1.485 },
];

const DASHBOARD_CHART_MARGIN = { top: 10, right: 10, left: -20, bottom: 0 };
const DASHBOARD_AXIS_TICK = { fill: '#64748B', fontSize: 12 };
const DASHBOARD_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  borderRadius: '16px',
  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
  border: '1px solid #E2E8F0',
  fontSize: '12px'
};

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [quickToast, setQuickToast] = useState<string | null>(null);

  const fetchBarangFromApi = useCallback(async (): Promise<MasterBarang[]> => {
    const res = await fetch('/api/v1/stock/barang');
    const json = await res.json();
    return json?.success && Array.isArray(json.data) ? json.data : [];
  }, []);

  const { data: realtimeBarang } = useFirestoreRealtime<MasterBarang>('barang', fetchBarangFromApi);
  const [barangList, setBarangList] = useState<MasterBarang[]>([]);
  const [stockSummary, setStockSummary] = useState<StockSummaryMetrics | null>(null);
  const [loadingStock, setLoadingStock] = useState(true);
  const [stockSearch, setStockSearch] = useState('');
  const [stockStatusFilter, setStockStatusFilter] = useState<'semua' | 'tersedia' | 'habis'>('semua');

  const fetchStockOverview = useCallback(async () => {
    setLoadingStock(true);
    try {
      const [resBarang, resSummary] = await Promise.all([
        fetch('/api/v1/stock/barang'),
        fetch('/api/v1/stock/summary')
      ]);
      const [dBarang, dSummary] = await Promise.all([
        resBarang.json(),
        resSummary.json()
      ]);
      if (dBarang?.success && Array.isArray(dBarang.data)) {
        setBarangList(dBarang.data);
      }
      if (dSummary?.success && dSummary.data) {
        setStockSummary(dSummary.data);
      }
    } catch (err) {
      console.error('Gagal sinkronisasi Stock Status Overview:', err);
    } finally {
      setLoadingStock(false);
    }
  }, []);

  useEffect(() => {
    if (Array.isArray(realtimeBarang) && realtimeBarang.length > 0) {
      setBarangList(realtimeBarang);
    }
  }, [realtimeBarang]);

  interface FeedbackItem {
    id: number;
    nama: string;
    kategori: 'Saran' | 'Kritik' | 'Apresiasi';
    pesan: string;
    tanggal: string;
    status: 'Ditinjau' | 'Direspon' | 'Terakomodasi';
  }

  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([
    {
      id: 1,
      nama: 'Ahmad Subagja (Staff Logistik)',
      kategori: 'Saran',
      pesan: 'Mohon tambahkan pemindaian kode QR otomatis untuk stok opname gudang.',
      tanggal: '2026-08-04 10:15',
      status: 'Terakomodasi'
    },
    {
      id: 2,
      nama: 'Siti Rahma (Distribusi BBM)',
      kategori: 'Kritik',
      pesan: 'Kecepatan pemrosesan disposisi surat digital pada jam sibuk perlu ditingkatkan.',
      tanggal: '2026-08-03 14:30',
      status: 'Direspon'
    },
    {
      id: 3,
      nama: 'Pengunjung Portal',
      kategori: 'Apresiasi',
      pesan: 'Tampilan antarmuka sangat bersih, modern, dan mempermudah pencarian arsip.',
      tanggal: '2026-08-02 09:00',
      status: 'Ditinjau'
    }
  ]);
  const [newPesan, setNewPesan] = useState('');
  const [newKategori, setNewKategori] = useState<'Saran' | 'Kritik' | 'Apresiasi'>('Saran');
  const [newNama, setNewNama] = useState('');

  // Form State for Quick Action Floating Modal
  const [modalType, setModalType] = useState<'surat' | 'stock' | 'bbm' | 'feedback'>('surat');
  const [modalTitle, setModalTitle] = useState('');
  const [modalNote, setModalNote] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const resLogs = await fetch('/api/v1/activity-logs');
        const dataLogs = await resLogs.json();
        if (dataLogs.success && Array.isArray(dataLogs.data)) {
          setRecentLogs(dataLogs.data.slice(0, 5));
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchData();
    fetchStockOverview();

    const handleCollectionRefresh = (ev: Event) => {
      const col = (ev as CustomEvent<{ collection?: string }>).detail?.collection;
      if (!col || col === 'barang' || col === 'stockMovements' || col === 'opnameSessions') {
        fetchStockOverview();
      }
    };
    window.addEventListener('sppg-mysql-collection-refresh', handleCollectionRefresh);
    return () => {
      window.removeEventListener('sppg-mysql-collection-refresh', handleCollectionRefresh);
    };
  }, [fetchStockOverview]);

  const getBarangStatus = (item: MasterBarang): 'Tersedia' | 'Stok Menipis' | 'Stok Habis' | 'Tidak Aktif' => {
    const qty = Number(item.stokSekarang) || 0;
    if (item.status === 'Tidak Aktif') return 'Tidak Aktif';
    if (qty <= 0 || item.status === 'Arsip') return 'Stok Habis';
    if (item.stokMinimal && item.stokMinimal > 0 && qty <= item.stokMinimal) return 'Stok Menipis';
    return 'Tersedia';
  };

  const stockStats = useMemo(() => {
    const totalSku = barangList.length;
    let tersedia = 0;
    let menipisOrHabis = 0;
    for (const item of barangList) {
      const status = getBarangStatus(item);
      if (status === 'Tersedia') {
        tersedia++;
      } else {
        menipisOrHabis++;
      }
    }
    return { totalSku, tersedia, menipisOrHabis };
  }, [barangList]);

  const filteredBarang = useMemo(() => {
    const kw = stockSearch.trim().toLowerCase();
    return barangList.filter((item) => {
      const status = getBarangStatus(item);
      if (stockStatusFilter === 'tersedia' && status !== 'Tersedia') return false;
      if (stockStatusFilter === 'habis' && status === 'Tersedia') return false;
      if (!kw) return true;
      return (
        (item.namaBarang || '').toLowerCase().includes(kw) ||
        (item.kodeBarang || '').toLowerCase().includes(kw) ||
        (item.kategoriNama || '').toLowerCase().includes(kw) ||
        (item.gudangNama || '').toLowerCase().includes(kw) ||
        (item.satuan || '').toLowerCase().includes(kw)
      );
    });
  }, [barangList, stockSearch, stockStatusFilter]);

  const addFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPesan.trim()) return;
    const author = newNama.trim() || (user ? `${user.nama} (${user.role})` : 'Pengunjung Portal');
    const newItem: FeedbackItem = {
      id: Date.now(),
      nama: author,
      kategori: newKategori,
      pesan: newPesan.trim(),
      tanggal: new Date().toISOString().replace('T', ' ').slice(0, 16),
      status: 'Ditinjau'
    };
    setFeedbacks([newItem, ...feedbacks]);
    setNewPesan('');
    setNewNama('');
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTitle.trim()) return;
    setQuickToast(`Transaksi ${modalType.toUpperCase()} berhasil dicatat!`);
    setTimeout(() => setQuickToast(null), 3500);
    setIsAddModalOpen(false);
    setModalTitle('');
    setModalNote('');
  };

  const quickBentoModules = [
    {
      title: 'Master Menu',
      metric: 'Resep & Jadwal',
      desc: 'Susunan menu harian SPPG',
      path: '/master-menu',
      accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/80 dark:border-emerald-800',
    },
    {
      title: 'Siklus Menu AKG',
      metric: 'TKPI + Serat',
      desc: 'Kalkulator gizi per porsi',
      path: '/siklus-menu',
      accent: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/80 dark:border-emerald-800',
    },
    {
      title: 'Laporan Distribusi',
      metric: 'Ompreng & Driver',
      desc: 'Serah terima & penjemputan',
      path: '/laporan-distribusi',
      accent: 'text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700',
    },
    {
      title: 'Monitoring Suhu',
      metric: 'CCP ≥ 75°C',
      desc: 'Pengolahan & masuk ompreng',
      path: '/monitoring-suhu',
      accent: 'text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700',
    },
    {
      title: 'Keuangan Akuntan',
      metric: 'RAB & Realisasi',
      desc: 'Bahan baku, gaji & kas',
      path: '/akuntan',
      accent: 'text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700',
    },
  ];

  return (
    <div className="space-y-5 w-full pb-6">
      {quickToast && (
        <div className="fixed top-16 right-5 z-50 px-4 py-2.5 bg-emerald-600 text-white text-xs font-semibold rounded-xl shadow-lg flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{quickToast}</span>
        </div>
      )}

      <PrintableReportShell
        kopOnlyOnPrint
        kop={
          <div className="print-official-header">
            <GlobalReportHeader
              title="LAPORAN EKSEKUTIF OPERASIONAL & INVENTARISASI TERPADU"
              subTitle="Ringkasan Kinerja Harian, Distribusi Penerima Manfaat, Logistik, dan Status Persediaan"
              documentNumber={`LAP-EKS/${new Date().getFullYear()}/${(new Date().getMonth() + 1).toString().padStart(2, '0')}/${new Date().getDate().toString().padStart(2, '0')}`}
              documentDate={new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              metadata={[
                { label: 'Sifat Dokumen', value: 'Laporan Resmi Operasional (Arsip Fisik)' },
                { label: 'Pencetak / Pemohon', value: user?.nama || 'Petugas Administrasi Portal' },
                { label: 'Status Sistem', value: 'MySQL Server Real-time Synced' },
                { label: 'Klasifikasi Pengarsipan', value: 'Eksekutif Manajerial & Audit' }
              ]}
            />
          </div>
        }
      >
        <div className="space-y-5">

      {/* Hero Greeting Banner (Full-Width) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all print:hidden">
        <div className="space-y-1 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 text-[11px] font-semibold rounded-md">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>SPPG Hafshawaty • Badan Gizi Nasional RI</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Selamat Datang{user ? `, ${user.nama}` : ' di Portal Terpadu SPPG'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Pantau menu harian, distribusi porsi penerima manfaat, monitoring suhu CCP, stok gudang, dan realisasi keuangan dalam satu layar penuh.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap"
            title="Cetak format PDF / Berkas Fisik"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Cetak Rekap Dashboard</span>
          </button>
        </div>
      </div>

      {/* Bento Quick Module Strip (Adapts cleanly up to 5 columns on Ultrawide 2xl) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5 gap-4 print:hidden">
        {quickBentoModules.map((mod) => (
          <button
            key={mod.path}
            type="button"
            onClick={() => onNavigate(mod.path)}
            className="text-left bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/60 rounded-2xl p-4 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between gap-2.5 cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                {mod.title}
              </span>
              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors shrink-0" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${mod.accent}`}>
                {mod.metric}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {mod.desc}
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Absensi Petugas Publik (Scan Wajah + GPS Radius 15 Meter) */}
      <AbsensiPetugasPublicCard />

      {/* Bento Operational Widgets Grid (Menu Harian + Penerima Manfaat + Tugas Divisi) */}
      <div className="grid grid-cols-1 2xl:grid-cols-12 gap-5 items-start">
        <div className="2xl:col-span-6 space-y-5 min-w-0">
          <DaftarMenuHarianDashboardWidget onNavigate={onNavigate} />
        </div>
        <div className="2xl:col-span-6 space-y-5 min-w-0">
          <PenerimaManfaatDashboardWidget onNavigate={onNavigate} />
        </div>
      </div>

      {/* 📋 Keterangan Tugas Divisi Berdasarkan Tanggal */}
      <KeteranganTugasDivisiWidget onNavigate={onNavigate} />

      {/* Main Bento Grid: Left Side Analytics & Stock Status, Right Side Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Side (7 columns) */}
        <div className="lg:col-span-7 space-y-8">
          {/* Large Analytics Chart Container */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-[24px] p-6 sm:p-7 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Analytics & Monthly Statistics
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Monthly inventory movement & fuel expense trend
                </p>
              </div>
              <span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-medium rounded-full">
                2026 YTD
              </span>
            </div>

            {/* Recharts Area Chart */}
            <div className="h-64 sm:h-72 w-full min-w-0 pt-2">
              <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} debounce={50}>
                <AreaChart data={MONTHLY_ANALYTICS_DATA} margin={DASHBOARD_CHART_MARGIN}>
                  <defs>
                    <linearGradient id="blueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis 
                    dataKey="month" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={DASHBOARD_AXIS_TICK} 
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={DASHBOARD_AXIS_TICK} 
                  />
                  <Tooltip contentStyle={DASHBOARD_TOOLTIP_STYLE} />
                  <Area 
                    type="monotone" 
                    dataKey="inventory" 
                    name="Inventory Items"
                    stroke="#2563EB" 
                    strokeWidth={3} 
                    fillOpacity={1} 
                    fill="url(#blueGradient)" 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Stock Status Table Overview (Synced Live with Stock Opname) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[24px] p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Stock Status Overview</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tersinkron langsung dengan Master Stok &amp; transaksi Stock Opname
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchStockOverview}
                  disabled={loadingStock}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                  title="Segarkan Data Stok"
                  aria-label="Segarkan Data Stok"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingStock ? 'animate-spin' : ''}`} />
                </button>
                <button 
                  type="button"
                  onClick={() => onNavigate('/stock-opname/barang')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  Lihat Semua Stock &rarr;
                </button>
              </div>
            </div>

            {/* Compact Stock Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Total SKU</div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                  {stockStats.totalSku.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">Stok Tersedia</div>
                <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                  {stockStats.tersedia.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60">
                <div className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">Menipis / Habis</div>
                <div className="text-lg font-bold text-rose-700 dark:text-rose-300 tabular-nums mt-0.5">
                  {stockStats.menipisOrHabis.toLocaleString('id-ID')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">Masuk / Keluar Hari Ini</div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                  <span className="text-emerald-600 dark:text-emerald-400">+{(stockSummary?.masukHariIni ?? 0).toLocaleString('id-ID')}</span>
                  <span className="text-slate-400 mx-1">/</span>
                  <span className="text-rose-600 dark:text-rose-400">-{(stockSummary?.keluarHariIni ?? 0).toLocaleString('id-ID')}</span>
                </div>
              </div>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700 text-[11px] font-semibold self-start">
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('semua')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer tabular-nums ${
                    stockStatusFilter === 'semua'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Semua ({stockStats.totalSku})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('tersedia')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer tabular-nums ${
                    stockStatusFilter === 'tersedia'
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Tersedia ({stockStats.tersedia})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('habis')}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer tabular-nums ${
                    stockStatusFilter === 'habis'
                      ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Menipis / Habis ({stockStats.menipisOrHabis})
                </button>
              </div>

              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Cari nama / kode SKU..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                />
                {stockSearch && (
                  <button
                    type="button"
                    onClick={() => setStockSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Reset pencarian stok"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[360px] overflow-y-auto border border-slate-100 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/95 z-10">
                  <tr className="border-b border-slate-200/80 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-medium">
                    <th className="py-2.5 px-3 font-semibold">Kode SKU</th>
                    <th className="py-2.5 px-3 font-semibold">Nama Item</th>
                    <th className="py-2.5 px-3 font-semibold">Kategori</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Stok Gudang</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {loadingStock && barangList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                        Memuat data stok dari Stock Opname...
                      </td>
                    </tr>
                  ) : filteredBarang.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 text-xs">
                        {barangList.length === 0
                          ? 'Belum ada data barang pada Master Stok Opname.'
                          : 'Tidak ada item stok yang cocok dengan filter.'}
                      </td>
                    </tr>
                  ) : (
                    filteredBarang.map((item) => {
                      const status = getBarangStatus(item);
                      const qty = Number(item.stokSekarang) || 0;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-3 font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {item.kodeBarang}
                          </td>
                          <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            <div>{item.namaBarang}</div>
                            {item.gudangNama && (
                              <div className="text-[10px] font-normal text-slate-400">{item.gudangNama}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {item.kategoriNama || '-'}
                          </td>
                          <td className={`py-3 px-3 font-bold text-right tabular-nums whitespace-nowrap ${
                            status === 'Stok Habis' || status === 'Tidak Aktif'
                              ? 'text-rose-600 dark:text-rose-400'
                              : status === 'Stok Menipis'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-900 dark:text-slate-100'
                          }`}>
                            {qty.toLocaleString('id-ID')}{' '}
                            <span className="font-normal text-slate-400 text-[11px]">{item.satuan || 'Pcs'}</span>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {status === 'Tersedia' && (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900">
                                Tersedia
                              </span>
                            )}
                            {status === 'Stok Menipis' && (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900">
                                Stok Menipis
                              </span>
                            )}
                            {status === 'Stok Habis' && (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/80 dark:border-rose-900">
                                Stok Habis
                              </span>
                            )}
                            {status === 'Tidak Aktif' && (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                Tidak Aktif
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Side (5 columns) */}
        <div className="lg:col-span-5 space-y-8">
          {/* Recent Activities Timeline */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-[24px] p-6 sm:p-7 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Recent Activities
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Timeline update lintas modul
                </p>
              </div>
              <button 
                onClick={() => onNavigate('/admin/logs')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
              >
                Log &rarr;
              </button>
            </div>

            {/* Timeline Items */}
            <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-100 dark:before:bg-slate-800">
              {recentLogs.length > 0 ? (
                recentLogs.map((log: any, idx: number) => (
                  <div key={log.id || idx} className="relative space-y-1">
                    <div className="absolute -left-6 top-0.5 w-4 h-4 rounded-full bg-white dark:bg-slate-900 border-2 border-blue-600 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {log.namaUser}
                      </span>
                      <span className="text-[11px] text-slate-400">{log.jam}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-blue-600 dark:text-blue-400">[{log.modul}]</span> {log.aktivitas}
                    </p>
                    {log.detail && (
                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {log.detail}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                /* Static High Quality Fallback Timeline */
                <>
                  <div className="relative space-y-1">
                    <div className="absolute -left-6 top-0.5 w-4 h-4 rounded-full bg-white dark:bg-slate-900 border-2 border-emerald-500 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">Ahmad Subagja</span>
                      <span className="text-[11px] text-slate-400">10:45 AM</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-emerald-600">[Stock]</span> Melakukan Opname Bahan Pokok Gudang
                    </p>
                  </div>

                  <div className="relative space-y-1">
                    <div className="absolute -left-6 top-0.5 w-4 h-4 rounded-full bg-white dark:bg-slate-900 border-2 border-blue-600 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">Siti Rahma</span>
                      <span className="text-[11px] text-slate-400">09:30 AM</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-blue-600">[e-Surat]</span> Membuat Disposisi Surat Dinas No. 042/BGN
                    </p>
                  </div>

                  <div className="relative space-y-1">
                    <div className="absolute -left-6 top-0.5 w-4 h-4 rounded-full bg-white dark:bg-slate-900 border-2 border-sky-500 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">Budi Santoso</span>
                      <span className="text-[11px] text-slate-400">08:15 AM</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-sky-600">[BBM]</span> Input Laporan Pengisian BBM Toyota Avanza
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Feedback & Suggestions Widget */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-[24px] p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Saran & Masukan User
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Umpan balik pengguna & staf operasional
                </p>
              </div>
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold rounded-full">
                {feedbacks.length} Items
              </span>
            </div>

            {/* Form Input */}
            <form onSubmit={addFeedback} className="space-y-3">
              {!user && (
                <input
                  type="text"
                  placeholder="Nama Anda (Opsional)..."
                  value={newNama}
                  onChange={(e) => setNewNama(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
                />
              )}
              <div className="flex gap-2">
                <select
                  value={newKategori}
                  onChange={(e) => setNewKategori(e.target.value as any)}
                  className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-700 dark:text-slate-300 font-medium shrink-0"
                >
                  <option value="Saran">Saran</option>
                  <option value="Kritik">Kritik</option>
                  <option value="Apresiasi">Apresiasi</option>
                </select>
                <input
                  type="text"
                  placeholder="Masukkan saran & kritik Anda..."
                  value={newPesan}
                  onChange={(e) => setNewPesan(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded-xl shadow-sm hover:shadow transition-all duration-200 shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim</span>
                </button>
              </div>
            </form>

            {/* List */}
            <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
              {feedbacks.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl border bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/50 dark:border-slate-700/50 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {item.nama}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                      {item.kategori}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                    "{item.pesan}"
                  </p>
                  <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-200/40 dark:border-slate-700/40 flex justify-between">
                    <span>{item.tanggal}</span>
                    <span className="text-blue-600 font-medium">{item.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Floating Circular Add Button (Bottom Right, positioned cleanly above MobileBottomDock) */}
      <button
        onClick={() => setIsAddModalOpen(true)}
        className="fixed bottom-24 md:bottom-8 right-5 md:right-8 w-12 h-12 md:w-14 md:h-14 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-full shadow-lg shadow-emerald-600/30 flex items-center justify-center transition-all duration-300 z-40 cursor-pointer hover:rotate-90 group print:hidden"
        title="Tambah Catatan Cepat"
        aria-label="Tambah Catatan Cepat"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* Official Signatures & Archival Footer for Print */}
      <div className="hidden print:block print-signatures">
        <DocumentSignatures
          leftTitle="Diperiksa & Diverifikasi Oleh"
          leftName="Budi Santoso, S.E."
          leftRole="Koordinator Verifikasi Logistik"
          rightTitle="Mengetahui & Menyetujui"
          rightName="Dr. H. Ahmad Pratama, M.Kom"
          rightRole="Kepala Pusat Layanan Terpadu"
          rightNip="19780512 200312 1 002"
        />
        <GlobalReportFooter
          qrValue="https://pat-bgn.go.id/verify/dashboard/archival-summary-2026"
          showSystemWatermark={true}
          isPrintPreview={true}
        />
      </div>
        </div>
      </PrintableReportShell>

      {/* Sleek Apple Glass Modal Dialog for Quick Action */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md">
          <div className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[24px] shadow-2xl border border-slate-200/60 dark:border-slate-800 p-6 sm:p-7 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Quick Action: Create New Record
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Input data cepat lintas modul enterprise
                </p>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Selector */}
            <div className="grid grid-cols-4 gap-2 p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-2xl text-xs font-medium">
              <button
                type="button"
                onClick={() => setModalType('surat')}
                className={`py-2 rounded-xl transition-all ${modalType === 'surat' ? 'bg-white dark:bg-slate-900 text-blue-600 font-bold shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                e-Surat
              </button>
              <button
                type="button"
                onClick={() => setModalType('stock')}
                className={`py-2 rounded-xl transition-all ${modalType === 'stock' ? 'bg-white dark:bg-slate-900 text-blue-600 font-bold shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                Stock
              </button>
              <button
                type="button"
                onClick={() => setModalType('bbm')}
                className={`py-2 rounded-xl transition-all ${modalType === 'bbm' ? 'bg-white dark:bg-slate-900 text-blue-600 font-bold shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                BBM Log
              </button>
              <button
                type="button"
                onClick={() => setModalType('feedback')}
                className={`py-2 rounded-xl transition-all ${modalType === 'feedback' ? 'bg-white dark:bg-slate-900 text-blue-600 font-bold shadow-xs' : 'text-slate-500 hover:text-slate-900'}`}
              >
                Masukan
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="space-y-4 text-xs">
              <div className="space-y-1.5">
                <label className="font-medium text-slate-700 dark:text-slate-300">
                  {modalType === 'surat' && 'Judul / Perihal Surat'}
                  {modalType === 'stock' && 'Nama Item / SKU Baru'}
                  {modalType === 'bbm' && 'Nomor Plat Kendaraan & Volume (Liter)'}
                  {modalType === 'feedback' && 'Judul Saran / Masukan'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ketik data di sini..."
                  value={modalTitle}
                  onChange={(e) => setModalTitle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-medium text-slate-700 dark:text-slate-300">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Ketik rincian atau catatan..."
                  value={modalNote}
                  onChange={(e) => setModalNote(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-full font-medium transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-full font-medium shadow-sm transition-all cursor-pointer"
                >
                  Simpan Transaksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Firebase Setup Guide Modal */}
      {showGuideModal && (
        <FirebaseSetupGuide
          isModal={true}
          onClose={() => setShowGuideModal(false)}
        />
      )}
    </div>
  );
};
