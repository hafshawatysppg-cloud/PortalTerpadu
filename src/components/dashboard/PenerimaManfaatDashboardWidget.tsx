import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { 
  Users, 
  Calendar, 
  ChevronRight, 
  RefreshCw, 
  CheckCircle2, 
  Clock, 
  School, 
  Baby, 
  GraduationCap, 
  Building2, 
  Sparkles,
  AlertCircle,
  Lock
} from 'lucide-react';
import {
  BeneficiaryGroup,
  BeneficiaryLocation,
  DailyBeneficiaryRecord,
  DailyBeneficiarySummary
} from '../../types';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { getRecordDemografiCounts } from '../../utils/demografiHelper';
import {
  formatDateInputIndo,
  shiftDateInputValue,
  useRealtimeClock,
} from '../../utils/realtimeDate';

interface PenerimaManfaatDashboardWidgetProps {
  onNavigate?: (path: string) => void;
}

interface BeneficiaryDateState {
  dateStr: string;
  hasPlanning: boolean;
  isDraft: boolean;
  draftCount: number;
  records: DailyBeneficiaryRecord[];
  summary: DailyBeneficiarySummary | null;
}

// Resilient JSON fetch helper that safely handles rate limits (HTTP 429), non-JSON responses, and abort signals
const safeFetchJson = async (url: string, signal?: AbortSignal) => {
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) {
      if (res.status === 429) {
        console.warn(`[Beneficiary Widget] Rate limited on ${url}, backing off.`);
      }
      return null;
    }
    const contentType = res.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      return null;
    }
    const text = await res.text();
    if (!text || !text.trim().startsWith('{')) {
      return null;
    }
    return JSON.parse(text);
  } catch (err: any) {
    if (err.name === 'AbortError') return null;
    console.warn(`[Beneficiary Widget] Safe fetch notice on ${url}:`, err?.message || err);
    return null;
  }
};

export const PenerimaManfaatDashboardWidget: React.FC<PenerimaManfaatDashboardWidgetProps> = ({ onNavigate }) => {
  const { todayInput: liveToday } = useRealtimeClock('', 30000);
  const [selectedTab, setSelectedTab] = useState<'today' | 'upcoming'>('today');
  const [selectedUpcomingOffset, setSelectedUpcomingOffset] = useState<number>(1); // 1 = Besok, 2 = H+2, 3 = H+3

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [todayData, setTodayData] = useState<BeneficiaryDateState>({
    dateStr: '',
    hasPlanning: false,
    isDraft: false,
    draftCount: 0,
    records: [],
    summary: null
  });

  const [upcomingData, setUpcomingData] = useState<BeneficiaryDateState>({
    dateStr: '',
    hasPlanning: false,
    isDraft: false,
    draftCount: 0,
    records: [],
    summary: null
  });

  const getFormattedDate = useCallback((offsetDays: number) => {
    return shiftDateInputValue(liveToday, offsetDays);
  }, [liveToday]);

  const getDisplayDate = (dateStr: string) => {
    if (!dateStr) return '';
    return formatDateInputIndo(dateStr, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  };

  const todayStr = useMemo(() => getFormattedDate(0), [getFormattedDate]);
  const targetUpcomingStr = useMemo(() => getFormattedDate(selectedUpcomingOffset), [getFormattedDate, selectedUpcomingOffset]);

  const { data: realtimeRecords } = useFirestoreRealtime<DailyBeneficiaryRecord>('dailyBeneficiaryRecords');

  const fetchGroupsFallback = useCallback(async (): Promise<BeneficiaryGroup[]> => {
    const json = await safeFetchJson('/api/v1/penerima-manfaat/groups');
    return json?.success && Array.isArray(json.data) ? json.data : [];
  }, []);

  const fetchLocationsFallback = useCallback(async (): Promise<BeneficiaryLocation[]> => {
    const json = await safeFetchJson('/api/v1/penerima-manfaat/locations');
    return json?.success && Array.isArray(json.data) ? json.data : [];
  }, []);

  const { data: beneficiaryGroups } = useFirestoreRealtime<BeneficiaryGroup>('beneficiaryGroups', fetchGroupsFallback);
  const { data: beneficiaryLocations } = useFirestoreRealtime<BeneficiaryLocation>('beneficiaryLocations', fetchLocationsFallback);

  // Short-term cache and active abort controller references
  const cacheRef = useRef<Map<string, { data: any; timestamp: number }>>(new Map());
  const abortControllersRef = useRef<{ today?: AbortController; upcoming?: AbortController }>({});
  const isFirstRender = useRef(true);

  // Fetch Today Data (finalOnly=true so DRAFT is never shown on Dashboard)
  const fetchTodayData = useCallback(async (bypassCache = false) => {
    if (abortControllersRef.current.today) {
      abortControllersRef.current.today.abort();
    }
    const controller = new AbortController();
    abortControllersRef.current.today = controller;

    const cacheKey = `today_${todayStr}`;
    const cached = cacheRef.current.get(cacheKey);
    if (!bypassCache && cached && Date.now() - cached.timestamp < 15000) {
      const json = cached.data;
      const isFinal = json.summary?.statusLock === 'FINAL' && !json.isDraft && (json.records || []).length > 0;
      setTodayData({
        dateStr: todayStr,
        hasPlanning: Boolean(json.hasPlanning),
        isDraft: Boolean(json.isDraft),
        draftCount: Number(json.draftCount) || 0,
        records: isFinal ? (json.records || []) : [],
        summary: isFinal ? (json.summary || null) : null
      });
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const json = await safeFetchJson(`/api/v1/penerima-manfaat/by-date?tanggal=${todayStr}&finalOnly=true`, controller.signal);
      if (json && json.success) {
        cacheRef.current.set(cacheKey, { data: json, timestamp: Date.now() });
        const isFinal = json.summary?.statusLock === 'FINAL' && !json.isDraft && (json.records || []).length > 0;
        setTodayData({
          dateStr: todayStr,
          hasPlanning: Boolean(json.hasPlanning),
          isDraft: Boolean(json.isDraft),
          draftCount: Number(json.draftCount) || 0,
          records: isFinal ? (json.records || []) : [],
          summary: isFinal ? (json.summary || null) : null
        });
      }
    } finally {
      setIsLoading(false);
    }
  }, [todayStr]);

  // Fetch Upcoming Data (finalOnly=true so DRAFT is never shown on Dashboard)
  const fetchUpcomingData = useCallback(async (dateStr: string, bypassCache = false) => {
    if (abortControllersRef.current.upcoming) {
      abortControllersRef.current.upcoming.abort();
    }
    const controller = new AbortController();
    abortControllersRef.current.upcoming = controller;

    const cacheKey = `upcoming_${dateStr}`;
    const cached = cacheRef.current.get(cacheKey);
    if (!bypassCache && cached && Date.now() - cached.timestamp < 15000) {
      const json = cached.data;
      const isFinal = json.summary?.statusLock === 'FINAL' && !json.isDraft && (json.records || []).length > 0;
      setUpcomingData({
        dateStr,
        hasPlanning: Boolean(json.hasPlanning),
        isDraft: Boolean(json.isDraft),
        draftCount: Number(json.draftCount) || 0,
        records: isFinal ? (json.records || []) : [],
        summary: isFinal ? (json.summary || null) : null
      });
      return;
    }

    const json = await safeFetchJson(`/api/v1/penerima-manfaat/by-date?tanggal=${dateStr}&finalOnly=true`, controller.signal);
    if (json && json.success) {
      cacheRef.current.set(cacheKey, { data: json, timestamp: Date.now() });
      const isFinal = json.summary?.statusLock === 'FINAL' && !json.isDraft && (json.records || []).length > 0;
      setUpcomingData({
        dateStr,
        hasPlanning: Boolean(json.hasPlanning),
        isDraft: Boolean(json.isDraft),
        draftCount: Number(json.draftCount) || 0,
        records: isFinal ? (json.records || []) : [],
        summary: isFinal ? (json.summary || null) : null
      });
    }
  }, []);

  // Debounced effect for today's data so realtime Firestore events do not spam requests
  const realtimeLength = realtimeRecords?.length ?? 0;
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      fetchTodayData();
      return;
    }
    const timer = setTimeout(() => {
      fetchTodayData(true);
    }, 400);
    return () => clearTimeout(timer);
  }, [realtimeLength, fetchTodayData]);

  // Upcoming data only refetches when target date changes
  useEffect(() => {
    fetchUpcomingData(targetUpcomingStr);
  }, [targetUpcomingStr, fetchUpcomingData]);

  const activeState = selectedTab === 'today' ? todayData : upcomingData;
  const activeRecords = activeState.records;
  const activeSummary = activeState.summary;
  const activeDateStr = selectedTab === 'today' ? todayStr : targetUpcomingStr;

  const recordDemografiRows = useMemo(() => {
    return activeRecords.map((rec) => ({
      rec,
      demografi: getRecordDemografiCounts(rec, activeRecords, beneficiaryGroups, beneficiaryLocations)
    }));
  }, [activeRecords, beneficiaryGroups, beneficiaryLocations]);

  const demografiTotals = useMemo(() => {
    return recordDemografiRows.reduce(
      (acc, row) => ({
        guru: acc.guru + row.demografi.guru,
        siswaL: acc.siswaL + row.demografi.siswaL,
        siswaP: acc.siswaP + row.demografi.siswaP,
        totalPorsi: acc.totalPorsi + (Number(row.rec.totalPenerima) || 0)
      }),
      { guru: 0, siswaL: 0, siswaP: 0, totalPorsi: 0 }
    );
  }, [recordDemografiRows]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[24px] p-6 shadow-2xs space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Penerima Manfaat Hari Ini & Hari Selanjutnya
              </h3>
              <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-extrabold rounded-full border border-emerald-200 dark:border-emerald-800">
                SPPG
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribusi Porsi Makanan Bergizi • {getDisplayDate(activeDateStr)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Main Tab Switcher */}
          <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-full border border-slate-200/60 dark:border-slate-700">
            <button
              onClick={() => setSelectedTab('today')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                selectedTab === 'today'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Hari Ini
            </button>
            <button
              onClick={() => setSelectedTab('upcoming')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                selectedTab === 'upcoming'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Hari Selanjutnya
            </button>
          </div>

          <button
            onClick={() => onNavigate && onNavigate('/penerima-manfaat')}
            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer pl-2"
          >
            <span>Kelola Full</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* If Upcoming Tab is active, show days selector (Besok, H+2, H+3) */}
      {selectedTab === 'upcoming' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-semibold text-slate-500 shrink-0">Pilih Tanggal:</span>
          {[1, 2, 3, 4, 5].map((offset) => {
            const dateStr = getFormattedDate(offset);
            const dayName = offset === 1 ? 'Besok' : formatDateInputIndo(dateStr, { weekday: 'short' });
            const dateFormatted = formatDateInputIndo(dateStr, { day: 'numeric', month: 'short' });

            return (
              <button
                key={offset}
                onClick={() => setSelectedUpcomingOffset(offset)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all shrink-0 flex items-center gap-1.5 ${
                  selectedUpcomingOffset === offset
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{dayName} ({dateFormatted})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Summary KPI Highlights */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/60 rounded-2xl space-y-1">
          <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            Total Porsi
          </span>
          <div className="text-xl sm:text-2xl font-black text-emerald-950 dark:text-emerald-100">
            {activeSummary?.totalPorsi ? activeSummary.totalPorsi.toLocaleString('id-ID') : '0'}{' '}
            <span className="text-xs font-normal text-emerald-700 dark:text-emerald-400">porsi</span>
          </div>
          <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400">
            Target distribusi
          </div>
        </div>

        <div className="p-3.5 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/60 rounded-2xl space-y-1">
          <span className="text-[11px] font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1">
            <GraduationCap className="w-3.5 h-3.5" />
            Siswa & Sekolah
          </span>
          <div className="text-xl sm:text-2xl font-black text-blue-950 dark:text-blue-100">
            {activeSummary?.totalSiswa ? activeSummary.totalSiswa.toLocaleString('id-ID') : '0'}{' '}
            <span className="text-xs font-normal text-blue-700 dark:text-blue-400">siswa</span>
          </div>
          <div className="text-[10px] text-blue-700/80 dark:text-blue-400">
            {activeSummary?.totalInstansi || 0} Instansi Terdaftar
          </div>
        </div>

        <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/60 rounded-2xl space-y-1">
          <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
            <Baby className="w-3.5 h-3.5" />
            Balita & Ibu Hamil
          </span>
          <div className="text-xl sm:text-2xl font-black text-amber-950 dark:text-amber-100">
            {((activeSummary?.totalBalita || 0) + (activeSummary?.totalIbuHamil || 0) + (activeSummary?.totalIbuMenyusui || 0)).toLocaleString('id-ID')}{' '}
            <span className="text-xs font-normal text-amber-700 dark:text-amber-400">jiwa</span>
          </div>
          <div className="text-[10px] text-amber-700/80 dark:text-amber-400">
            Bumil, Busui, Balita
          </div>
        </div>

        <div className="p-3.5 bg-purple-50/70 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-900/60 rounded-2xl space-y-1">
          <span className="text-[11px] font-semibold text-purple-800 dark:text-purple-300 flex items-center gap-1">
            <School className="w-3.5 h-3.5" />
            Guru & Staf
          </span>
          <div className="text-xl sm:text-2xl font-black text-purple-950 dark:text-purple-100">
            {activeSummary?.totalGuru ? activeSummary.totalGuru.toLocaleString('id-ID') : '0'}{' '}
            <span className="text-xs font-normal text-purple-700 dark:text-purple-400">orang</span>
          </div>
          <div className="text-[10px] text-purple-700/80 dark:text-purple-400">
            Tenaga Pengajar
          </div>
        </div>
      </div>

      {/* Detail Record Table per Instansi */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
          <span>Detail Rincian Instansi / Penerima ({activeRecords.length} Lokasi)</span>
          <span className="text-[11px] font-medium text-slate-400">
            Status Perencanaan:{' '}
            {activeSummary?.statusLock === 'FINAL'
              ? '🔒 FINAL'
              : activeState.isDraft
              ? '📝 DRAFT (Disembunyikan dari Dashboard)'
              : '⚪ BELUM ADA PERENCANAAN'}
          </span>
        </div>

        {isLoading ? (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-emerald-500" />
            <span>Memuat data penerima manfaat...</span>
          </div>
        ) : activeState.isDraft ? (
          <div className="py-8 text-center bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-dashed border-amber-200 dark:border-amber-800/60 p-5 space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 rounded-full text-[11px] font-bold">
              <Clock className="w-3.5 h-3.5" />
              <span>Status Perencanaan Masih DRAFT ({activeState.draftCount} Instansi)</span>
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 max-w-lg mx-auto">
              Perencanaan penerima manfaat untuk tanggal ini ({getDisplayDate(activeDateStr)}) masih berstatus <span className="font-bold text-amber-700 dark:text-amber-400">DRAFT</span> sehingga belum ditampilkan di Dashboard.
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Silakan finalisasi perencanaan pada menu Penerima Manfaat agar data tampil di Dashboard.
            </p>
            <button
              onClick={() => onNavigate && onNavigate('/penerima-manfaat')}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Finalisasi Data di Penerima Manfaat</span>
            </button>
          </div>
        ) : activeRecords.length === 0 ? (
          <div className="py-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-5 space-y-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Belum ada perencanaan / pembuatan penerima manfaat untuk tanggal ini ({getDisplayDate(activeDateStr)}).
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Data hanya akan ditampilkan apabila telah dibuat perencanaan penerima manfaat dan berstatus FINAL.
            </p>
            <button
              onClick={() => onNavigate && onNavigate('/penerima-manfaat')}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer pt-1 inline-block"
            >
              + Buat Perencanaan Penerima Manfaat
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
                  <th className="py-3 px-4">Nama Instansi / Sekolah</th>
                  <th className="py-3 px-3">Kelompok Target</th>
                  <th className="py-3 px-3 text-right">Guru</th>
                  <th className="py-3 px-3 text-right text-blue-600 dark:text-blue-400">Siswa Laki-laki</th>
                  <th className="py-3 px-3 text-right text-rose-600 dark:text-rose-400">Siswa Perempuan</th>
                  <th className="py-3 px-4 text-right">Total Porsi</th>
                  <th className="py-3 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {recordDemografiRows.map(({ rec, demografi }) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{rec.namaInstansi}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {rec.groupNama || rec.kategori}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {demografi.guru.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                      {demografi.siswaL.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {demografi.siswaP.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-slate-100 text-sm tabular-nums">
                      {rec.totalPenerima.toLocaleString('id-ID')}{' '}
                      <span className="text-[10px] font-normal text-slate-400">porsi</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {rec.status === 'FINAL' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" /> FINAL
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3 text-amber-600" /> DRAFT
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50/90 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 font-bold text-xs text-slate-800 dark:text-slate-200">
                  <td colSpan={2} className="py-3 px-4 uppercase tracking-wide text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                    Total Keseluruhan
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-800 dark:text-slate-100">
                    {demografiTotals.guru.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-blue-600 dark:text-blue-400">
                    {demografiTotals.siswaL.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                    {demografiTotals.siswaP.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-black text-slate-900 dark:text-slate-100 text-sm">
                    {demografiTotals.totalPorsi.toLocaleString('id-ID')}{' '}
                    <span className="text-[10px] font-normal text-slate-400">porsi</span>
                  </td>
                  <td className="py-3 px-3" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
