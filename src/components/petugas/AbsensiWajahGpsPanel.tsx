import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AbsensiWajahRecord,
  AbsensiWajahRekapItem,
  KategoriIzinPetugas,
  MasterDivisi,
  PengaturanLokasiSppg,
} from '../../types';
import { getAuthHeaders } from '../../lib/authHeaders';
import { safeParseJson } from '../../lib/safeJson';
import { ConfirmModal } from '../common/ConfirmModal';
import { GlobalReportHeader } from '../document/GlobalReportHeader';
import { DocumentSignatures } from '../document/DocumentSignatures';
import { PrintableReportShell } from '../document/PrintableReportShell';

interface AbsensiWajahGpsPanelProps {
  onNotify?: (type: 'success' | 'error', text: string) => void;
  divisiList?: MasterDivisi[];
}

interface PreviewPhotoPayload {
  namaPetugas: string;
  idPetugas: string;
  jabatan: string;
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
}

function getWibTodayStr(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatTanggalIndo(dateStr: string): string {
  if (!dateStr || dateStr === 'ALL') return 'Semua Tanggal';
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  return src.startsWith('data:image/') || src.startsWith('https://') || src.startsWith('http://') || src.startsWith('/');
}

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const AbsensiWajahGpsPanel: React.FC<AbsensiWajahGpsPanelProps> = ({
  onNotify,
  divisiList: externalDivisiList,
}) => {
  const todayStr = getWibTodayStr();

  // Lokasi SPPG Settings
  const [lokasi, setLokasi] = useState<PengaturanLokasiSppg>({
    id: 1,
    namaLokasi: 'SPPG Probolinggo Krejengan Temenggungan',
    latitude: -7.798934,
    longitude: 113.43521,
    radiusMeter: 15,
  });
  const [latInput, setLatInput] = useState<string>('-7.798934');
  const [lngInput, setLngInput] = useState<string>('113.435210');
  const [radiusInput, setRadiusInput] = useState<number>(15);
  const [namaLokasiInput, setNamaLokasiInput] = useState<string>('SPPG Probolinggo Krejengan Temenggungan');
  const [isLocatingNow, setIsLocatingNow] = useState<boolean>(false);
  const [isSavingLokasi, setIsSavingLokasi] = useState<boolean>(false);

  // Master Divisi fallback for signatures
  const [localDivisiList, setLocalDivisiList] = useState<MasterDivisi[]>([]);
  const resolvedDivisiList =
    externalDivisiList && externalDivisiList.length > 0 ? externalDivisiList : localDivisiList;

  // Attendance Logs & Paired Rekap
  const [viewMode, setViewMode] = useState<'rekap' | 'log'>('rekap');
  const [rekapItems, setRekapItems] = useState<AbsensiWajahRekapItem[]>([]);
  const [records, setRecords] = useState<AbsensiWajahRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState<boolean>(true);
  const [filterTanggal, setFilterTanggal] = useState<string>(todayStr);
  const [showAllDates, setShowAllDates] = useState<boolean>(false);
  const [filterJenis, setFilterJenis] = useState<'Semua' | 'MASUK' | 'PULANG' | 'IZIN'>('Semua');
  const [filterKelengkapan, setFilterKelengkapan] = useState<'Semua' | 'Lengkap' | 'Belum Pulang' | 'Izin'>('Semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [previewPhoto, setPreviewPhoto] = useState<PreviewPhotoPayload | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AbsensiWajahRecord | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);

  const notify = useCallback(
    (type: 'success' | 'error', text: string) => {
      if (onNotify) onNotify(type, text);
    },
    [onNotify]
  );

  const fetchLokasi = useCallback(async () => {
    try {
      const res = await fetch('/api/petugas/lokasi-sppg');
      const json = await safeParseJson<{ success?: boolean; data?: PengaturanLokasiSppg }>(res);
      if (res.ok && json?.success && json.data) {
        setLokasi(json.data);
        setLatInput(String(json.data.latitude));
        setLngInput(String(json.data.longitude));
        setRadiusInput(Number(json.data.radiusMeter) || 15);
        setNamaLokasiInput(json.data.namaLokasi || 'SPPG Hafshawaty');
      }
    } catch {
      // Keep default state
    }
  }, []);

  useEffect(() => {
    if (externalDivisiList && externalDivisiList.length > 0) return;
    fetch('/api/v1/master/divisi')
      .then((res) => (res.ok ? safeParseJson<{ success?: boolean; data?: MasterDivisi[] }>(res) : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.data)) {
          setLocalDivisiList(json.data);
        }
      })
      .catch(() => {});
  }, [externalDivisiList]);

  const fetchRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const logParams = new URLSearchParams();
      if (!showAllDates && filterTanggal) logParams.set('tanggal', filterTanggal);
      if (filterJenis !== 'Semua') logParams.set('jenisAbsen', filterJenis);
      if (searchQuery.trim()) logParams.set('search', searchQuery.trim());

      const rekapParams = new URLSearchParams();
      if (showAllDates) rekapParams.set('all', 'true');
      else if (filterTanggal) rekapParams.set('tanggal', filterTanggal);
      if (searchQuery.trim()) rekapParams.set('search', searchQuery.trim());

      const [resLogs, resRekap] = await Promise.all([
        fetch(`/api/absensi-petugas?${logParams.toString()}`, { headers: getAuthHeaders() }),
        fetch(`/api/absensi-petugas/rekap?${rekapParams.toString()}`, { headers: getAuthHeaders() }),
      ]);

      const [jsonLogs, jsonRekap] = await Promise.all([
        safeParseJson<{ success?: boolean; data?: AbsensiWajahRecord[]; message?: string }>(resLogs),
        safeParseJson<{ success?: boolean; data?: AbsensiWajahRekapItem[]; message?: string }>(resRekap),
      ]);

      if (resLogs.ok && jsonLogs?.success && Array.isArray(jsonLogs.data)) {
        setRecords(jsonLogs.data);
      } else if (!resLogs.ok) {
        notify('error', jsonLogs?.message || `Gagal memuat data absensi wajah (HTTP ${resLogs.status})`);
      }

      if (resRekap.ok && jsonRekap?.success && Array.isArray(jsonRekap.data)) {
        setRekapItems(jsonRekap.data);
      }
    } catch {
      notify('error', 'Gagal menghubungi server untuk memuat data absensi.');
    } finally {
      setLoadingRecords(false);
    }
  }, [filterJenis, filterTanggal, notify, searchQuery, showAllDates]);

  useEffect(() => {
    void fetchLokasi();
  }, [fetchLokasi]);

  useEffect(() => {
    void fetchRecords();
  }, [fetchRecords]);

  useEffect(() => {
    const onUpdated = () => {
      void fetchRecords();
    };
    window.addEventListener('sppg-absensi-wajah-updated', onUpdated);
    return () => {
      window.removeEventListener('sppg-absensi-wajah-updated', onUpdated);
    };
  }, [fetchRecords]);

  const saveLokasiToServer = async (payload: {
    namaLokasi: string;
    latitude: number;
    longitude: number;
    radiusMeter: number;
  }) => {
    setIsSavingLokasi(true);
    try {
      const res = await fetch('/api/petugas/lokasi-sppg', {
        method: 'PUT',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const json = await safeParseJson<{ success?: boolean; message?: string; data?: PengaturanLokasiSppg }>(res);
      if (res.ok && json?.success && json.data) {
        setLokasi(json.data);
        setLatInput(String(json.data.latitude));
        setLngInput(String(json.data.longitude));
        setRadiusInput(Number(json.data.radiusMeter) || 15);
        setNamaLokasiInput(json.data.namaLokasi);
        notify('success', json.message || 'Titik lokasi pusat SPPG berhasil diperbarui.');
      } else {
        notify('error', json?.message || `Gagal menyimpan lokasi SPPG (HTTP ${res.status}).`);
      }
    } catch {
      notify('error', 'Terjadi kesalahan saat menyimpan koordinat SPPG.');
    } finally {
      setIsSavingLokasi(false);
    }
  };

  const handleUseCurrentGpsNow = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      notify('error', 'Browser/perangkat tidak mendukung geolocation GPS.');
      return;
    }

    setIsLocatingNow(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(7));
        const nextLng = Number(pos.coords.longitude.toFixed(7));
        setLatInput(String(nextLat));
        setLngInput(String(nextLng));
        setIsLocatingNow(false);
        void saveLokasiToServer({
          namaLokasi: namaLokasiInput.trim() || lokasi.namaLokasi,
          latitude: nextLat,
          longitude: nextLng,
          radiusMeter: radiusInput || 15,
        });
      },
      (err) => {
        setIsLocatingNow(false);
        notify(
          'error',
          err.code === err.PERMISSION_DENIED
            ? 'Izin lokasi ditolak browser. Aktifkan izin lokasi untuk mengunci titik GPS SPPG.'
            : 'Gagal mendapatkan sinyal GPS akurat saat ini. Coba lagi di dekat area SPPG.'
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  const handleSaveManualLokasi = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      notify('error', 'Masukkan nilai Latitude (-90 s/d 90) dan Longitude (-180 s/d 180) yang valid.');
      return;
    }
    void saveLokasiToServer({
      namaLokasi: namaLokasiInput.trim() || 'SPPG Hafshawaty',
      latitude: lat,
      longitude: lng,
      radiusMeter: Math.max(5, Math.min(500, Math.round(Number(radiusInput) || 15))),
    });
  };

  const filteredRekapItems = useMemo(() => {
    if (filterKelengkapan === 'Semua') return rekapItems;
    if (filterKelengkapan === 'Izin') {
      return rekapItems.filter((item) => item.statusKelengkapan === 'Izin' || Boolean(item.izin));
    }
    return rekapItems.filter((item) => item.statusKelengkapan === filterKelengkapan);
  }, [rekapItems, filterKelengkapan]);

  const handleExportCsv = () => {
    if (viewMode === 'rekap') {
      if (filteredRekapItems.length === 0) {
        notify('error', 'Tidak ada data rekap absensi untuk diekspor.');
        return;
      }

      const headers = [
        'No',
        'Tanggal',
        'ID Petugas',
        'Nama Petugas',
        'Jabatan',
        'Tanggal Masuk',
        'Jam Masuk (WIB)',
        'Jarak Masuk (Meter)',
        'Tanggal Pulang',
        'Jam Pulang (WIB)',
        'Jarak Pulang (Meter)',
        'Durasi Kerja',
        'Status Kelengkapan',
        'Keterangan Izin',
      ];

      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...filteredRekapItems.map((r, idx) =>
          [
            idx + 1,
            r.tanggal,
            r.idPetugas,
            r.namaPetugas,
            r.jabatan,
            r.masuk?.tanggal || (r.izin ? r.izin.tanggal : '-'),
            r.masuk?.jamAbsen || (r.izin ? r.izin.jamAbsen : '-'),
            r.masuk ? r.masuk.jarakMeter.toFixed(2) : '-',
            r.pulang?.tanggal || '-',
            r.pulang?.jamAbsen || '-',
            r.pulang ? r.pulang.jarakMeter.toFixed(2) : '-',
            r.durasiKerja,
            r.statusKelengkapan === 'Izin' ? `Izin (${r.izin?.kategoriIzin || 'IZIN'})` : r.statusKelengkapan,
            r.izin?.keteranganIzin || '-',
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];

      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `rekap-absensi-gps-masuk-pulang-${showAllDates ? 'semua' : filterTanggal}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify('success', `Berhasil mengekspor ${filteredRekapItems.length} baris rekap absensi ke CSV.`);
      return;
    }

    if (records.length === 0) {
      notify('error', 'Tidak ada log scan absensi untuk diekspor.');
      return;
    }

    const headers = [
      'No',
      'Tanggal',
      'Jam Absen (WIB)',
      'ID Petugas',
      'Nama Petugas',
      'Jabatan',
      'Jenis Absen',
      'Kategori Izin',
      'Keterangan Izin',
      'Latitude',
      'Longitude',
      'Jarak (Meter)',
      'Status Lokasi',
    ];

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...records.map((r, idx) =>
        [
          idx + 1,
          r.tanggal,
          r.jamAbsen,
          r.idPetugas,
          r.namaPetugas,
          r.jabatan,
          r.jenisAbsen,
          r.kategoriIzin || '-',
          r.keteranganIzin || '-',
          r.latitude,
          r.longitude,
          r.jarakMeter.toFixed(2),
          r.statusLokasi,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `log-absensi-wajah-gps-${showAllDates ? 'semua' : filterTanggal}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', `Berhasil mengekspor ${records.length} baris log absensi ke file CSV.`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/absensi-petugas/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const json = await safeParseJson<{ success?: boolean; message?: string }>(res);
      if (res.ok && json?.success) {
        notify('success', 'Catatan absensi scan wajah berhasil dihapus.');
        await fetchRecords();
        window.dispatchEvent(new CustomEvent('sppg-absensi-wajah-updated', { detail: { tanggal: deleteTarget.tanggal } }));
      } else {
        notify('error', json?.message || `Gagal menghapus catatan (HTTP ${res.status}).`);
      }
    } catch {
      notify('error', 'Terjadi kesalahan saat menghapus catatan absensi.');
    } finally {
      setDeleteTarget(null);
    }
  };

  const stats = useMemo(() => {
    const masukCount = rekapItems.filter((r) => Boolean(r.masuk)).length;
    const pulangCount = rekapItems.filter((r) => Boolean(r.pulang)).length;
    const lengkapCount = rekapItems.filter((r) => r.statusKelengkapan === 'Lengkap').length;
    const belumPulangCount = rekapItems.filter((r) => r.statusKelengkapan === 'Belum Pulang').length;
    const izinCount = rekapItems.filter((r) => r.statusKelengkapan === 'Izin' || Boolean(r.izin)).length;
    return {
      totalRekap: rekapItems.length,
      masukCount,
      pulangCount,
      lengkapCount,
      belumPulangCount,
      izinCount,
      totalLogs: records.length,
    };
  }, [rekapItems, records.length]);

  return (
    <div className="space-y-6">
      {/* 1. Pengaturan Lokasi Pusat GPS SPPG */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Titik Koordinat Pusat GPS SPPG</span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums">
                  Radius Default {lokasi.radiusMeter || 15} Meter
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Petugas hanya dapat mengirim absensi scan wajah apabila posisi GPS berada di dalam radius maksimal {lokasi.radiusMeter || 15} meter dari titik ini.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`https://www.google.com/maps?q=${lokasi.latitude},${lokasi.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
              <span>Cek di Google Maps</span>
            </a>

            <button
              type="button"
              disabled={isLocatingNow || isSavingLokasi}
              onClick={handleUseCurrentGpsNow}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              {isLocatingNow ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <LocateFixed className="w-4 h-4" />
              )}
              <span>{isLocatingNow ? 'Mengunci Lokasi GPS...' : 'Gunakan Lokasi GPS Saya Sekarang'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveManualLokasi} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Nama Titik Lokasi SPPG
            </label>
            <input
              type="text"
              value={namaLokasiInput}
              onChange={(e) => setNamaLokasiInput(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Latitude
            </label>
            <input
              type="text"
              value={latInput}
              onChange={(e) => setLatInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Longitude
            </label>
            <input
              type="text"
              value={lngInput}
              onChange={(e) => setLngInput(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Radius (m)
              </label>
              <input
                type="number"
                min={5}
                max={500}
                value={radiusInput}
                onChange={(e) => setRadiusInput(Number(e.target.value) || 15)}
                className="w-full px-3 py-2 text-xs font-mono font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingLokasi}
              className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan</span>
            </button>
          </div>
        </form>
      </div>

      {/* 2. KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Petugas Terdata</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {stats.totalRekap}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {stats.totalLogs} transaksi • {stats.izinCount} izin/sakit
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Scan Masuk
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {stats.masukCount}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
            {stats.belumPulangCount} belum scan pulang
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Scan Pulang
          </div>
          <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums mt-1">
            {stats.pulangCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Tervalidasi di area SPPG</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            Lengkap &amp; Izin
          </div>
          <div className="text-2xl font-extrabold text-teal-600 dark:text-teal-400 tabular-nums mt-1">
            {stats.lengkapCount}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
            + {stats.izinCount} pengajuan izin tercatat
          </div>
        </div>
      </div>

      {/* 3. Rekap Paired & Log Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-5 h-5 text-emerald-600" />
              <span>Rekap Hasil Absensi GPS &amp; Scan Wajah (Masuk &amp; Pulang)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan pasangan absen MASUK dan PULANG beserta bukti foto wajah langsung, waktu WIB, dan jarak GPS dari SPPG.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('rekap')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  viewMode === 'rekap'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Rekap Masuk &amp; Pulang ({rekapItems.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('log')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  viewMode === 'log'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Log Transaksi ({records.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void fetchRecords()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPrintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Rekap</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama petugas, ID 4 karakter, atau jabatan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              disabled={showAllDates}
              value={filterTanggal}
              onChange={(e) => setFilterTanggal(e.target.value)}
              className="px-3 py-2 text-xs font-bold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white disabled:opacity-50"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={showAllDates}
                onChange={(e) => setShowAllDates(e.target.checked)}
                className="rounded text-emerald-600"
              />
              <span>Semua Tanggal</span>
            </label>
            {viewMode === 'rekap' ? (
              <select
                value={filterKelengkapan}
                onChange={(e) => setFilterKelengkapan(e.target.value as 'Semua' | 'Lengkap' | 'Belum Pulang' | 'Izin')}
                className="px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              >
                <option value="Semua">Semua Status</option>
                <option value="Lengkap">Lengkap (Masuk &amp; Pulang)</option>
                <option value="Belum Pulang">Baru Masuk (Belum Pulang)</option>
                <option value="Izin">Izin / Sakit</option>
              </select>
            ) : (
              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value as 'Semua' | 'MASUK' | 'PULANG' | 'IZIN')}
                className="px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              >
                <option value="Semua">Semua Jenis</option>
                <option value="MASUK">MASUK</option>
                <option value="PULANG">PULANG</option>
                <option value="IZIN">IZIN / SAKIT</option>
              </select>
            )}
          </div>
        </div>

        {/* Table Content */}
        {viewMode === 'rekap' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3 px-4 text-center w-12">No</th>
                  <th className="py-3 px-4 text-center">ID PIN</th>
                  <th className="py-3 px-4">Petugas &amp; Tanggal</th>
                  <th className="py-3 px-4">Absen Masuk (Wajah &amp; GPS)</th>
                  <th className="py-3 px-4">Absen Pulang (Wajah &amp; GPS)</th>
                  <th className="py-3 px-4 text-center">Durasi &amp; Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {loadingRecords ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                      Memuat rekap absensi GPS scan wajah...
                    </td>
                  </tr>
                ) : filteredRekapItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      <Camera className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      Belum ada hasil rekap absensi scan wajah masuk/pulang pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredRekapItems.map((item, idx) => (
                    <tr key={item.key} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3.5 px-4 text-center font-mono tabular-nums text-slate-500 font-bold">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                          {item.idPetugas}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{item.namaPetugas}</div>
                        <div className="text-[11px] text-slate-500">{item.jabatan}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">{item.tanggal}</div>
                      </td>

                      {/* MASUK / IZIN Column */}
                      <td className="py-3.5 px-4">
                        {item.masuk ? (
                          <div className="flex items-center gap-3">
                            {isSafeImageSrc(item.masuk.fotoWajah) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  item.masuk &&
                                  setPreviewPhoto({
                                    namaPetugas: item.namaPetugas,
                                    idPetugas: item.idPetugas,
                                    jabatan: item.jabatan,
                                    tanggal: item.masuk.tanggal,
                                    jamAbsen: item.masuk.jamAbsen,
                                    jenisAbsen: 'MASUK',
                                    fotoWajah: item.masuk.fotoWajah,
                                    latitude: item.masuk.latitude,
                                    longitude: item.masuk.longitude,
                                    jarakMeter: item.masuk.jarakMeter,
                                    statusLokasi: item.masuk.statusLokasi,
                                  })
                                }
                                className="relative group inline-flex items-center justify-center rounded-full overflow-hidden w-10 h-10 border-2 border-emerald-400 shrink-0 cursor-pointer"
                                title="Perbesar foto masuk"
                              >
                                <img
                                  src={item.masuk.fotoWajah}
                                  alt={`Masuk ${item.namaPetugas}`}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <Eye className="w-3.5 h-3.5 text-white" />
                                </span>
                              </button>
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                                <LogIn className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                                <LogIn className="w-3.5 h-3.5 shrink-0" />
                                <span>{item.masuk.jamAbsen} WIB</span>
                              </div>
                              {item.isCarryOver && (
                                <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                  Lanjutan tgl {item.masuk.tanggal}
                                </div>
                              )}
                              <a
                                href={`https://www.google.com/maps?q=${item.masuk.latitude},${item.masuk.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 hover:text-emerald-600 hover:underline mt-0.5"
                              >
                                <MapPin className="w-3 h-3 text-emerald-600" />
                                <span>{item.masuk.jarakMeter.toFixed(1)}m</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            </div>
                          </div>
                        ) : item.izin ? (
                          <div className="flex items-start gap-3">
                            {isSafeImageSrc(item.izin.fotoBukti || '') ? (
                              <button
                                type="button"
                                onClick={() =>
                                  item.izin &&
                                  setPreviewPhoto({
                                    namaPetugas: item.namaPetugas,
                                    idPetugas: item.idPetugas,
                                    jabatan: item.jabatan,
                                    tanggal: item.izin.tanggal,
                                    jamAbsen: item.izin.jamAbsen,
                                    jenisAbsen: 'IZIN',
                                    fotoWajah: item.izin.fotoBukti || '',
                                    latitude: item.izin.latitude,
                                    longitude: item.izin.longitude,
                                    jarakMeter: item.izin.jarakMeter,
                                    statusLokasi: item.izin.statusLokasi,
                                    kategoriIzin: item.izin.kategoriIzin,
                                    keteranganIzin: item.izin.keteranganIzin,
                                  })
                                }
                                className="relative group inline-flex items-center justify-center rounded-lg overflow-hidden w-10 h-10 border-2 border-amber-400 shrink-0 cursor-pointer"
                                title="Lihat foto bukti izin"
                              >
                                <img
                                  src={item.izin.fotoBukti || ''}
                                  alt={`Bukti ${item.namaPetugas}`}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <Eye className="w-3.5 h-3.5 text-white" />
                                </span>
                              </button>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums text-amber-700 dark:text-amber-300">
                                <FileText className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {item.izin.kategoriIzin || 'IZIN'} • {item.izin.jamAbsen} WIB
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5">
                                {item.izin.statusLokasi}
                              </div>
                              {(item.izin.latitude !== 0 || item.izin.longitude !== 0) && (
                                <a
                                  href={`https://www.google.com/maps?q=${item.izin.latitude},${item.izin.longitude}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400 hover:underline mt-0.5"
                                >
                                  <MapPin className="w-3 h-3" />
                                  <span>{item.izin.jarakMeter.toFixed(0)}m</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] italic text-slate-400">Belum ada scan masuk</span>
                        )}
                      </td>

                      {/* PULANG / KETERANGAN IZIN Column */}
                      <td className="py-3.5 px-4">
                        {item.pulang ? (
                          <div className="flex items-center gap-3">
                            {isSafeImageSrc(item.pulang.fotoWajah) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  item.pulang &&
                                  setPreviewPhoto({
                                    namaPetugas: item.namaPetugas,
                                    idPetugas: item.idPetugas,
                                    jabatan: item.jabatan,
                                    tanggal: item.pulang.tanggal,
                                    jamAbsen: item.pulang.jamAbsen,
                                    jenisAbsen: 'PULANG',
                                    fotoWajah: item.pulang.fotoWajah,
                                    latitude: item.pulang.latitude,
                                    longitude: item.pulang.longitude,
                                    jarakMeter: item.pulang.jarakMeter,
                                    statusLokasi: item.pulang.statusLokasi,
                                  })
                                }
                                className="relative group inline-flex items-center justify-center rounded-full overflow-hidden w-10 h-10 border-2 border-indigo-400 shrink-0 cursor-pointer"
                                title="Perbesar foto pulang"
                              >
                                <img
                                  src={item.pulang.fotoWajah}
                                  alt={`Pulang ${item.namaPetugas}`}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                  <Eye className="w-3.5 h-3.5 text-white" />
                                </span>
                              </button>
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-600 shrink-0">
                                <LogOut className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-mono font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                                <LogOut className="w-3.5 h-3.5 shrink-0" />
                                <span>{item.pulang.jamAbsen} WIB</span>
                              </div>
                              <a
                                href={`https://www.google.com/maps?q=${item.pulang.latitude},${item.pulang.longitude}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400 hover:text-indigo-600 hover:underline mt-0.5"
                              >
                                <MapPin className="w-3 h-3 text-indigo-600" />
                                <span>{item.pulang.jarakMeter.toFixed(1)}m</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            </div>
                          </div>
                        ) : item.izin ? (
                          <div className="max-w-xs space-y-1">
                            <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                              {item.izin.keteranganIzin || '-'}
                            </div>
                            {item.izin.fotoBukti && (
                              <button
                                type="button"
                                onClick={() =>
                                  item.izin &&
                                  setPreviewPhoto({
                                    namaPetugas: item.namaPetugas,
                                    idPetugas: item.idPetugas,
                                    jabatan: item.jabatan,
                                    tanggal: item.izin.tanggal,
                                    jamAbsen: item.izin.jamAbsen,
                                    jenisAbsen: 'IZIN',
                                    fotoWajah: item.izin.fotoBukti || '',
                                    latitude: item.izin.latitude,
                                    longitude: item.izin.longitude,
                                    jarakMeter: item.izin.jarakMeter,
                                    statusLokasi: item.izin.statusLokasi,
                                    kategoriIzin: item.izin.kategoriIzin,
                                    keteranganIzin: item.izin.keteranganIzin,
                                  })
                                }
                                className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                              >
                                Lihat Bukti Pendukung →
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                            <Clock className="w-3 h-3" />
                            <span>Menunggu Scan Pulang</span>
                          </span>
                        )}
                      </td>

                      {/* Durasi & Status */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border ${
                              item.statusKelengkapan === 'Lengkap'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : item.statusKelengkapan === 'Izin'
                                ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                                : item.statusKelengkapan === 'Belum Pulang'
                                ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                                : 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                            }`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              {item.statusKelengkapan === 'Lengkap'
                                ? 'Lengkap (Masuk & Pulang)'
                                : item.statusKelengkapan === 'Izin'
                                ? `Izin (${item.izin?.kategoriIzin || 'IZIN'})`
                                : item.statusKelengkapan === 'Belum Pulang'
                                ? 'Baru Masuk'
                                : 'Pulang Saja'}
                            </span>
                          </span>
                          {item.durasiKerja !== '-' && (
                            <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
                              Durasi: {item.durasiKerja}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3 px-4 text-center w-12">No</th>
                  <th className="py-3 px-4">Waktu Absen</th>
                  <th className="py-3 px-4 text-center">ID Petugas</th>
                  <th className="py-3 px-4">Nama &amp; Jabatan</th>
                  <th className="py-3 px-4 text-center">Jenis</th>
                  <th className="py-3 px-4 text-center">Foto / Bukti</th>
                  <th className="py-3 px-4">Lokasi GPS &amp; Keterangan</th>
                  <th className="py-3 px-4 text-center w-20">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {loadingRecords ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                      Memuat data absensi scan wajah &amp; izin...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <Camera className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      Belum ada catatan absensi atau pengajuan izin pada filter tanggal ini.
                    </td>
                  </tr>
                ) : (
                  records.map((rec, idx) => {
                    const previewSrc = rec.jenisAbsen === 'IZIN' ? rec.fotoBukti || rec.fotoWajah : rec.fotoWajah;
                    const hasCoords = rec.latitude !== 0 || rec.longitude !== 0;
                    return (
                    <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-slate-500 font-bold">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {rec.jamAbsen} WIB
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500">{rec.tanggal}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                          {rec.idPetugas}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{rec.namaPetugas}</div>
                        <div className="text-[11px] text-slate-500">{rec.jabatan}</div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold ${
                            rec.jenisAbsen === 'MASUK'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                              : rec.jenisAbsen === 'IZIN'
                              ? 'bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                          }`}
                        >
                          {rec.jenisAbsen === 'IZIN'
                            ? `IZIN (${rec.kategoriIzin || 'IZIN'})`
                            : rec.jenisAbsen}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isSafeImageSrc(previewSrc || '') ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                namaPetugas: rec.namaPetugas,
                                idPetugas: rec.idPetugas,
                                jabatan: rec.jabatan,
                                tanggal: rec.tanggal,
                                jamAbsen: rec.jamAbsen,
                                jenisAbsen: rec.jenisAbsen,
                                fotoWajah: previewSrc || '',
                                latitude: rec.latitude,
                                longitude: rec.longitude,
                                jarakMeter: rec.jarakMeter,
                                statusLokasi: rec.statusLokasi,
                                kategoriIzin: rec.kategoriIzin,
                                keteranganIzin: rec.keteranganIzin,
                              })
                            }
                            className={`relative group inline-flex items-center justify-center overflow-hidden w-11 h-11 border-2 cursor-pointer ${
                              rec.jenisAbsen === 'IZIN'
                                ? 'rounded-lg border-amber-400'
                                : 'rounded-full border-emerald-300 dark:border-emerald-700'
                            }`}
                            title={rec.jenisAbsen === 'IZIN' ? 'Lihat foto bukti izin' : 'Klik untuk memperbesar foto wajah'}
                          >
                            <img
                              src={previewSrc || ''}
                              alt={`Foto ${rec.namaPetugas}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                              <Eye className="w-4 h-4 text-white" />
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {rec.jenisAbsen === 'IZIN' ? 'Tanpa lampiran' : 'Tidak ada foto'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              rec.jenisAbsen === 'IZIN' ? 'text-amber-600' : 'text-emerald-600'
                            }`}
                          />
                          <span>
                            {rec.jenisAbsen === 'IZIN' ? rec.statusLokasi : `${rec.jarakMeter.toFixed(1)} meter`}
                          </span>
                        </div>
                        {rec.jenisAbsen === 'IZIN' && rec.keteranganIzin && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 max-w-xs line-clamp-2">
                            Alasan: {rec.keteranganIzin}
                          </div>
                        )}
                        {hasCoords && (
                          <a
                            href={`https://www.google.com/maps?q=${rec.latitude},${rec.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-indigo-600 dark:text-indigo-400 hover:underline mt-0.5"
                          >
                            <span>
                              {rec.latitude.toFixed(6)}, {rec.longitude.toFixed(6)}
                            </span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                          title="Hapus log absensi"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );})
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Preview Face Photo / Evidence Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full max-h-[85dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {previewPhoto.namaPetugas} ({previewPhoto.idPetugas})
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {previewPhoto.tanggal} • {previewPhoto.jamAbsen} WIB •{' '}
                  {previewPhoto.jenisAbsen === 'IZIN'
                    ? `BUKTI ${previewPhoto.kategoriIzin || 'IZIN'}`
                    : previewPhoto.jenisAbsen}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Tutup Foto"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-4 overflow-y-auto flex-1">
              {isSafeImageSrc(previewPhoto.fotoWajah) ? (
                previewPhoto.jenisAbsen === 'IZIN' ? (
                  <img
                    src={previewPhoto.fotoWajah}
                    alt={`Bukti Izin ${previewPhoto.namaPetugas}`}
                    className="w-full max-h-80 rounded-xl object-contain border border-amber-300 bg-slate-50"
                  />
                ) : (
                  <img
                    src={previewPhoto.fotoWajah}
                    alt={`Foto ${previewPhoto.namaPetugas}`}
                    className="w-64 h-64 rounded-full object-cover border-4 border-emerald-500"
                  />
                )
              ) : (
                <div className="w-64 h-64 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <AlertCircle className="w-8 h-8" />
                </div>
              )}
              {previewPhoto.jenisAbsen === 'IZIN' && previewPhoto.keteranganIzin && (
                <div className="w-full text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-amber-950 dark:text-amber-200">
                  <div className="text-[10px] font-bold uppercase opacity-75 mb-0.5">Alasan Izin</div>
                  <div className="font-medium">{previewPhoto.keteranganIzin}</div>
                </div>
              )}
              <div className="w-full text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  {previewPhoto.jenisAbsen === 'IZIN'
                    ? previewPhoto.statusLokasi || 'Input Izin'
                    : `Jarak: ${previewPhoto.jarakMeter.toFixed(1)} meter`}
                </span>
                {(previewPhoto.latitude !== 0 || previewPhoto.longitude !== 0) && (
                  <a
                    href={`https://www.google.com/maps?q=${previewPhoto.latitude},${previewPhoto.longitude}`}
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

      {/* Print Modal: Rekap Absensi GPS Scan Wajah (Masuk & Pulang) */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto print-modal-root">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[85dvh] flex flex-col text-slate-900 shadow-2xl overflow-hidden border border-slate-200 print:max-h-none print:overflow-visible print:block print:shadow-none print:border-none print:my-0 print:max-w-none print:rounded-none">
            <div className="p-3 sm:p-4 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 print:hidden">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                <Printer className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="line-clamp-1">Pratinjau Cetak Rekap Absensi GPS &amp; Scan Wajah (Masuk &amp; Pulang)</span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Cetak / Simpan PDF</span>
                  <span className="sm:hidden">Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintModalOpen(false)}
                  className="min-w-[44px] min-h-[44px] -mr-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label="Tutup Preview Cetak"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-8 font-sans overflow-y-auto flex-1 print:overflow-visible print:p-0">
              <PrintableReportShell
                kop={
                  <GlobalReportHeader
                    documentTypeId="laporan-keuangan"
                    title="REKAPITULASI ABSENSI PETUGAS (SCAN WAJAH & GPS MASUK / PULANG)"
                    subTitle={
                      showAllDates
                        ? 'PERIODE: SEMUA TANGGAL TERCATAT'
                        : `HARI & TANGGAL: ${formatTanggalIndo(filterTanggal).toUpperCase()}`
                    }
                    showMetaGrid={false}
                    className="mb-3"
                  />
                }
              >
                <div className="space-y-5">

              <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-3 text-center text-xs">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <span className="text-slate-500 font-medium">Total Petugas Scan:</span>
                  <div className="text-base font-bold text-slate-900 tabular-nums">{stats.totalRekap} Orang</div>
                </div>
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <span className="text-emerald-700 font-medium">Scan Masuk:</span>
                  <div className="text-base font-bold text-emerald-800 tabular-nums">{stats.masukCount} Orang</div>
                </div>
                <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg">
                  <span className="text-indigo-700 font-medium">Scan Pulang:</span>
                  <div className="text-base font-bold text-indigo-800 tabular-nums">{stats.pulangCount} Orang</div>
                </div>
                <div className="p-2.5 bg-teal-50 border border-teal-200 rounded-lg">
                  <span className="text-teal-700 font-medium">Lengkap (Masuk &amp; Pulang):</span>
                  <div className="text-base font-bold text-teal-900 tabular-nums">{stats.lengkapCount} Orang</div>
                </div>
              </div>

              <div className="w-full overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[680px] print:min-w-0 text-xs border border-slate-300 border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                    <th className="py-2 px-2 text-center border-r border-slate-300 w-10">No</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300 w-16">ID PIN</th>
                    <th className="py-2 px-3 text-left border-r border-slate-300">Nama &amp; Jabatan</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300">Tanggal</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300">Scan Masuk</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300">Jarak Masuk</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300">Scan Pulang</th>
                    <th className="py-2 px-2 text-center border-r border-slate-300">Jarak Pulang</th>
                    <th className="py-2 px-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRekapItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-400">
                        Tidak ada data scan wajah &amp; GPS pada filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredRekapItems.map((it, idx) => (
                      <tr key={it.key}>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-bold tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-mono font-bold">
                          {it.idPetugas}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200">
                          <div className="font-bold text-slate-900">{it.namaPetugas}</div>
                          <div className="text-[10px] text-slate-600">{it.jabatan}</div>
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-mono tabular-nums">
                          {it.tanggal}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-mono tabular-nums">
                          {it.masuk
                            ? `${it.masuk.jamAbsen} WIB`
                            : it.izin
                            ? `IZIN (${it.izin.kategoriIzin || 'IZIN'}) ${it.izin.jamAbsen} WIB`
                            : '-'}
                          {it.isCarryOver && it.masuk ? ` (${it.masuk.tanggal})` : ''}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-mono tabular-nums">
                          {it.masuk
                            ? `${it.masuk.jarakMeter.toFixed(1)} m`
                            : it.izin
                            ? it.izin.statusLokasi
                            : '-'}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-mono tabular-nums">
                          {it.pulang
                            ? `${it.pulang.jamAbsen} WIB`
                            : it.izin
                            ? it.izin.keteranganIzin || '-'
                            : '-'}
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-200 font-mono tabular-nums">
                          {it.pulang ? `${it.pulang.jarakMeter.toFixed(1)} m` : '-'}
                        </td>
                        <td className="py-2 px-2 text-center font-bold">
                          {it.statusKelengkapan === 'Lengkap'
                            ? `Lengkap (${it.durasiKerja})`
                            : it.statusKelengkapan === 'Izin'
                            ? `Izin (${it.izin?.kategoriIzin || 'IZIN'})`
                            : it.statusKelengkapan}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              </div>

              <DocumentSignatures
                documentTypeId="laporan-keuangan"
                divisiList={resolvedDivisiList}
              />
                </div>
              </PrintableReportShell>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Hapus Log Absensi Scan Wajah"
        message={
          deleteTarget
            ? `Hapus catatan absensi ${deleteTarget.jenisAbsen} milik ${deleteTarget.namaPetugas} (${deleteTarget.tanggal} ${deleteTarget.jamAbsen})?`
            : ''
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        danger={true}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
