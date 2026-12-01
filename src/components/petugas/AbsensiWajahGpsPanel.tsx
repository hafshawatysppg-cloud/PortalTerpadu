import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  LocateFixed,
  MapPin,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AbsensiWajahRecord, PengaturanLokasiSppg } from '../../types';
import { getAuthHeaders } from '../../lib/authHeaders';
import { safeParseJson } from '../../lib/safeJson';
import { ConfirmModal } from '../common/ConfirmModal';

interface AbsensiWajahGpsPanelProps {
  onNotify?: (type: 'success' | 'error', text: string) => void;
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

export const AbsensiWajahGpsPanel: React.FC<AbsensiWajahGpsPanelProps> = ({ onNotify }) => {
  const todayStr = new Date().toISOString().split('T')[0];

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

  // Attendance Logs
  const [records, setRecords] = useState<AbsensiWajahRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState<boolean>(true);
  const [filterTanggal, setFilterTanggal] = useState<string>(todayStr);
  const [showAllDates, setShowAllDates] = useState<boolean>(false);
  const [filterJenis, setFilterJenis] = useState<'Semua' | 'MASUK' | 'PULANG'>('Semua');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [previewRecord, setPreviewRecord] = useState<AbsensiWajahRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AbsensiWajahRecord | null>(null);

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

  const fetchRecords = useCallback(async () => {
    setLoadingRecords(true);
    try {
      const params = new URLSearchParams();
      if (!showAllDates && filterTanggal) params.set('tanggal', filterTanggal);
      if (filterJenis !== 'Semua') params.set('jenisAbsen', filterJenis);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await fetch(`/api/absensi-petugas?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = await safeParseJson<{ success?: boolean; data?: AbsensiWajahRecord[]; message?: string }>(res);
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setRecords(json.data);
      } else if (!res.ok) {
        notify('error', json?.message || `Gagal memuat data absensi wajah (HTTP ${res.status})`);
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

  const handleExportCsv = () => {
    if (records.length === 0) {
      notify('error', 'Tidak ada data absensi untuk diekspor.');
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
    link.download = `rekap-absensi-wajah-gps-${showAllDates ? 'semua' : filterTanggal}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', `Berhasil mengekspor ${records.length} baris absensi ke file CSV.`);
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
        setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
        notify('success', 'Catatan absensi scan wajah berhasil dihapus.');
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
    const masuk = records.filter((r) => r.jenisAbsen === 'MASUK').length;
    const pulang = records.filter((r) => r.jenisAbsen === 'PULANG').length;
    const uniqueIds = new Set(records.map((r) => r.idPetugas)).size;
    return { total: records.length, masuk, pulang, uniqueIds };
  }, [records]);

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
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Log Scan</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {stats.total}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Absen Masuk
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {stats.masuk}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Absen Pulang
          </div>
          <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums mt-1">
            {stats.pulang}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Petugas Unik</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {stats.uniqueIds}
          </div>
        </div>
      </div>

      {/* 3. Log Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Camera className="w-5 h-5 text-emerald-600" />
              <span>Rekap Hasil Absensi Scan Wajah &amp; GPS</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar kehadiran petugas yang diverifikasi melalui PIN 4 karakter, foto wajah langsung, dan jarak GPS SPPG.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value as 'Semua' | 'MASUK' | 'PULANG')}
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
            >
              <option value="Semua">Semua Jenis</option>
              <option value="MASUK">MASUK</option>
              <option value="PULANG">PULANG</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 text-xs uppercase font-bold tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 px-4 text-center w-12">No</th>
                <th className="py-3 px-4">Waktu Absen</th>
                <th className="py-3 px-4 text-center">ID Petugas</th>
                <th className="py-3 px-4">Nama &amp; Jabatan</th>
                <th className="py-3 px-4 text-center">Jenis</th>
                <th className="py-3 px-4 text-center">Foto Wajah</th>
                <th className="py-3 px-4">Lokasi GPS &amp; Jarak</th>
                <th className="py-3 px-4 text-center w-20">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {loadingRecords ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                    Memuat data absensi scan wajah...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Camera className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    Belum ada catatan absensi scan wajah pada filter tanggal ini.
                  </td>
                </tr>
              ) : (
                records.map((rec, idx) => (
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
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                        }`}
                      >
                        {rec.jenisAbsen}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      {isSafeImageSrc(rec.fotoWajah) ? (
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(rec)}
                          className="relative group inline-flex items-center justify-center rounded-full overflow-hidden w-11 h-11 border-2 border-emerald-300 dark:border-emerald-700 cursor-pointer"
                          title="Klik untuk memperbesar foto wajah"
                        >
                          <img
                            src={rec.fotoWajah}
                            alt={`Wajah ${rec.namaPetugas}`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Eye className="w-4 h-4 text-white" />
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Tidak ada foto</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{rec.jarakMeter.toFixed(1)} meter</span>
                      </div>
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Preview Face Photo Modal */}
      {previewRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {previewRecord.namaPetugas} ({previewRecord.idPetugas})
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {previewRecord.tanggal} • {previewRecord.jamAbsen} WIB • {previewRecord.jenisAbsen}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 flex flex-col items-center gap-4">
              {isSafeImageSrc(previewRecord.fotoWajah) ? (
                <img
                  src={previewRecord.fotoWajah}
                  alt={`Foto ${previewRecord.namaPetugas}`}
                  className="w-64 h-64 rounded-full object-cover border-4 border-emerald-500"
                />
              ) : (
                <div className="w-64 h-64 rounded-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <AlertCircle className="w-8 h-8" />
                </div>
              )}
              <div className="w-full text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                  Jarak: {previewRecord.jarakMeter.toFixed(1)} meter
                </span>
                <a
                  href={`https://www.google.com/maps?q=${previewRecord.latitude},${previewRecord.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <span>Buka Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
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
