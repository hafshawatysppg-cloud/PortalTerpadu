import React, { useState, useEffect, useMemo } from 'react';
import {
  Eye,
  ArrowRight,
  Utensils,
  Plus,
  X,
  Pencil,
  Maximize2,
  Copy,
  CheckCheck,
  Building2,
  Users
} from 'lucide-react';
import { MenuHarianRecord, NilaiGiziPorsi } from '../../types';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { isSafeImageSrc } from '../../utils/imageCompression';
import {
  DEFAULT_MENU_HARIAN_IDENTITY,
  buildMenuHarianReportText,
  copyTextToClipboard,
  formatAngkaGiziId,
  formatRibuanId,
  formatTanggalMenuHarianLengkap,
  normalizeHargaItems,
  normalizeSasaran,
  sumHargaItems,
  sumSasaranDistribusi
} from '../../utils/menuHarianReportHelper';
import { useRealtimeClock } from '../../utils/realtimeDate';

interface DaftarMenuHarianDashboardWidgetProps {
  onNavigate?: (path: string) => void;
}

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatIndoLongDate(dateStr: string): string {
  try {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    const d = parts.length === 3
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(dateStr);
    const hari = NAMA_HARI[d.getDay()] || 'Senin';
    const day = String(d.getDate()).padStart(2, '0');
    const month = NAMA_BULAN[d.getMonth()] || 'Januari';
    const year = d.getFullYear();
    return `${hari}, ${day} ${month} ${year}`;
  } catch {
    return dateStr;
  }
}

function formatDDMMYYYY(dateStr: string): string {
  try {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    const d = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  } catch {
    return dateStr;
  }
}

function formatPlusMenuTitle(namaMenu: string): string {
  if (!namaMenu) return 'MENU HARIAN MBG';
  const parts = namaMenu
    .split(/[,+]/)
    .map(s => s.trim())
    .filter(Boolean);
  if (parts.length > 1) {
    return parts.join(' + ').toUpperCase();
  }
  return namaMenu.toUpperCase();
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
  const besar = getGiziBesar(rec);
  if (rec.giziPorsiKecil && (
    Number(rec.giziPorsiKecil.energiKkal) > 0 ||
    Number(rec.giziPorsiKecil.proteinGram) > 0 ||
    Number(rec.giziPorsiKecil.lemakGram) > 0 ||
    Number(rec.giziPorsiKecil.karbohidratGram) > 0
  )) {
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
    energiKkal: Math.round(besar.energiKkal * 0.7),
    proteinGram: Number((besar.proteinGram * 0.7).toFixed(1)),
    lemakGram: Number((besar.lemakGram * 0.7).toFixed(1)),
    karbohidratGram: Number((besar.karbohidratGram * 0.7).toFixed(1)),
    seratGram: Number(((besar.seratGram || 0) * 0.7).toFixed(1)),
    keterangan: ''
  };
}

function formatDecimalIndo(val: number | undefined): string {
  const num = Number(val) || 0;
  return num.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

export const DaftarMenuHarianDashboardWidget: React.FC<DaftarMenuHarianDashboardWidgetProps> = ({
  onNavigate
}) => {
  const { data: realtimeMenus } = useFirestoreRealtime<MenuHarianRecord>('menuHarian');
  const [menus, setMenus] = useState<MenuHarianRecord[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<MenuHarianRecord | null>(null);
  const [fullscreenImageRec, setFullscreenImageRec] = useState<MenuHarianRecord | null>(null);
  const [showAllCards, setShowAllCards] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  const { todayInput: todayStr } = useRealtimeClock('', 30000);

  const handleCopyReport = async (rec: MenuHarianRecord) => {
    const text = buildMenuHarianReportText(rec);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(rec.id);
      setCopyToast('Teks laporan Menu Harian berhasil disalin!');
      setTimeout(() => {
        setCopiedId((prev) => (prev === rec.id ? null : prev));
      }, 2500);
      setTimeout(() => {
        setCopyToast(null);
      }, 3000);
    } else {
      setCopyToast('Gagal menyalin teks laporan.');
      setTimeout(() => setCopyToast(null), 3000);
    }
  };

  useEffect(() => {
    const fetchMenus = async () => {
      try {
        const res = await fetch('/api/v1/menu-harian');
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            setMenus(json.data);
          }
        }
      } catch (err) {
        console.error('Failed to load menu harian for dashboard:', err);
      }
    };
    fetchMenus();
  }, []);

  useEffect(() => {
    if (realtimeMenus && realtimeMenus.length > 0) {
      setMenus(realtimeMenus);
    }
  }, [realtimeMenus]);

  // Sort menus chronologically so "Menu MBG Sebelumnya" is on the left and "Menu MBG Hari Ini" on the right
  const displayMenus = useMemo(() => {
    const sortedDesc = [...menus].sort((a, b) =>
      (b.tanggalOperasional || '').localeCompare(a.tanggalOperasional || '')
    );
    const subset = showAllCards ? sortedDesc : sortedDesc.slice(0, 2);
    return !showAllCards && subset.length === 2 ? [...subset].reverse() : subset;
  }, [menus, showAllCards]);

  const getMenuStatusLabel = (tanggal: string, index: number, total: number): string => {
    if (tanggal === todayStr) return 'Menu MBG Hari Ini';
    if (tanggal < todayStr) return 'Menu MBG Sebelumnya';
    if (tanggal > todayStr) return 'Menu MBG Selanjutnya';
    return index === 0 && total > 1 ? 'Menu MBG Sebelumnya' : 'Menu MBG Hari Ini';
  };

  return (
    <section className="space-y-4 pb-6">
      {copyToast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-xl flex items-center gap-2">
          <CheckCheck className="w-4 h-4 shrink-0" />
          <span>{copyToast}</span>
        </div>
      )}
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Utensils className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Daftar Menu Harian Makan Bergizi Gratis (MBG)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Informasi sajian menu harian dan analisis kandungan gizi (Porsi Besar &amp; Porsi Kecil)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {menus.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAllCards(!showAllCards)}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 transition cursor-pointer"
            >
              {showAllCards ? 'Tampilkan 2 Terbaru' : `Lihat Semua (${menus.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate && onNavigate('/menu-harian/form')}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Input Menu Harian</span>
          </button>
        </div>
      </div>

      {/* Cards Grid */}
      {displayMenus.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Utensils className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
            Belum ada data Menu Harian
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Silakan tambahkan menu harian melalui sub menu Form Menu Harian untuk menampilkan kartu Menu Makan Bergizi Gratis di Dashboard.
          </p>
          <button
            type="button"
            onClick={() => onNavigate && onNavigate('/menu-harian/form')}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buka Form Menu Harian</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {displayMenus.map((rec, index) => {
            const gb = getGiziBesar(rec);
            const gk = getGiziKecil(rec);
            const statusLabel = getMenuStatusLabel(rec.tanggalOperasional, index, displayMenus.length);
            const dateHyphen = formatDDMMYYYY(rec.tanggalOperasional);
            const dateLongIndo = rec.hariTanggalFormatted || formatTanggalMenuHarianLengkap(rec.tanggalOperasional) || formatIndoLongDate(rec.tanggalOperasional);
            const plusTitle = formatPlusMenuTitle(rec.namaMenu);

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

            const recSasaran = normalizeSasaran(rec.sasaran);
            const totalDist =
              sumSasaranDistribusi(recSasaran) || Number(rec.totalDistribusi) || 0;
            const isCopied = copiedId === rec.id;

            const compItems = [
              rec.rincianKomponen?.sayur,
              rec.rincianKomponen?.laukHewani,
              rec.rincianKomponen?.laukNabati,
              rec.rincianKomponen?.buahSusu,
              rec.rincianKomponen?.karbohidrat
            ].filter(Boolean);

            return (
              <div
                key={rec.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow p-4 sm:p-6 flex flex-col justify-between"
              >
                {/* ========================================================= */}
                {/* TOP VISUAL POSTER AREA ("Menu Makan Bergizi Gratis")      */}
                {/* ========================================================= */}
                <div>
                  <div className="relative rounded-xl bg-white dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80 pt-4 pb-4 px-3 sm:px-5 overflow-hidden">
                    {/* Poster Header Title */}
                    <div className="text-center space-y-0.5">
                      <div className="text-xl sm:text-2xl font-black leading-none tracking-tight">
                        <span className="text-[#091E5A] dark:text-slate-100">Menu </span>
                        <span className="text-[#1D4ED8] dark:text-blue-400">Makan</span>
                      </div>
                      <div className="text-xl sm:text-2xl font-black leading-tight tracking-tight">
                        <span className="text-[#091E5A] dark:text-slate-100">Bergizi </span>
                        <span className="text-[#1D4ED8] dark:text-blue-400">Gratis</span>
                      </div>

                      <div className="pt-1.5 text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                        {recNamaSppg}
                      </div>
                      <div className="text-[10px] font-bold text-blue-700 dark:text-blue-400">
                        {recYayasan}
                      </div>

                      <div className="pt-1 flex justify-center">
                        <span className="inline-block px-4 py-0.5 rounded-full border border-slate-700 dark:border-slate-500 text-[11px] font-extrabold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900">
                          {dateLongIndo}
                        </span>
                      </div>

                      {/* Daftar Pejabat */}
                      <div className="pt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[10px] text-slate-600 dark:text-slate-300">
                        <span><strong>Ka SPPG:</strong> {recKaSppg}</span>
                        <span>&bull; <strong>PLOG:</strong> {recPlog}</span>
                        <span>&bull; <strong>PLOK:</strong> {recPlok}</span>
                      </div>
                    </div>

                    {/* Full Uncropped Menu Image Container */}
                    <div className="my-4 relative flex items-center justify-center">
                      {rec.fotoMenuUrl && isSafeImageSrc(rec.fotoMenuUrl) ? (
                        <div
                          onClick={() => setFullscreenImageRec(rec)}
                          className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-sm bg-slate-50 dark:bg-slate-900 relative group cursor-pointer flex items-center justify-center"
                          title="Klik untuk melihat gambar ukuran penuh"
                        >
                          <img
                            src={rec.fotoMenuUrl}
                            alt={rec.namaMenu}
                            referrerPolicy="no-referrer"
                            className="w-full h-auto max-h-[480px] object-contain block transition-transform duration-300 group-hover:scale-[1.01]"
                          />
                          <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-slate-900/70 backdrop-blur-xs text-white text-[10px] font-bold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                            <Maximize2 className="w-3 h-3" />
                            <span>Perbesar Gambar</span>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full min-h-[180px] rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 text-slate-400 p-6 text-center">
                          <Utensils className="w-10 h-10 mb-2 text-slate-400" />
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                            {rec.namaMenu}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Optional Component Callout Line */}
                    {compItems.length > 0 && (
                      <div className="text-center text-[11px] text-slate-500 dark:text-slate-400 font-medium mb-2.5">
                        {compItems.join(' • ')}
                      </div>
                    )}

                    {/* "Analisis Gizi" Header */}
                    <div className="flex justify-center mt-1 mb-2.5">
                      <span className="inline-block px-5 py-0.5 rounded-full border border-slate-700 dark:border-slate-500 text-[11px] font-extrabold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900">
                        Analisis Gizi
                      </span>
                    </div>

                    {/* 2-Column Analisis Gizi Table (Left: Porsi Besar, Right: Porsi Kecil) */}
                    <div className="grid grid-cols-2 gap-4 sm:gap-6 max-w-[400px] mx-auto text-[11px] leading-snug relative z-10">
                      {/* Left Column: Porsi Besar */}
                      <div className="space-y-0.5">
                        <div className="text-[9px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-1 text-center border-b border-slate-200 dark:border-slate-800 pb-0.5">
                          Porsi Besar
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Energi</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gb.energiKkal)} Kkal</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Protein</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gb.proteinGram)} gr</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Lemak</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gb.lemakGram)} gr</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Karbo</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gb.karbohidratGram)} gr</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Serat</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gb.seratGram)} gr</span>
                        </div>
                      </div>

                      {/* Right Column: Porsi Kecil */}
                      <div className="space-y-0.5">
                        <div className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1 text-center border-b border-slate-200 dark:border-slate-800 pb-0.5">
                          Porsi Kecil
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Energi</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gk.energiKkal)} Kkal</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Protein</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gk.proteinGram)} gr</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Lemak</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gk.lemakGram)} gr</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Karbo</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gk.karbohidratGram)} gr</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="font-bold text-[#091E5A] dark:text-slate-300">Serat</span>
                          <span className="font-extrabold text-[#091E5A] dark:text-white tabular-nums">{formatAngkaGiziId(gk.seratGram)} gr</span>
                        </div>
                      </div>
                    </div>

                    {/* Kartu Rincian Harga per Item (Porsi Kecil & Porsi Besar) */}
                    {(itemsKecil.length > 0 || itemsBesar.length > 0 || totalKecil > 0 || totalBesar > 0) && (
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                        <div className="p-3 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 space-y-1.5">
                          <div className="font-extrabold text-emerald-800 dark:text-emerald-300 border-b border-emerald-200/60 dark:border-emerald-800/50 pb-1">
                            Rincian Harga — Porsi Kecil
                          </div>
                          <ol className="space-y-0.5 text-slate-700 dark:text-slate-300">
                            {itemsKecil.map((item, idxItem) => (
                              <li key={`${rec.id}-dash-k-${idxItem}`} className="flex justify-between gap-2">
                                <span className="truncate">{idxItem + 1}. {item.nama}</span>
                                <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                                  Rp.{formatRibuanId(item.harga)}
                                </span>
                              </li>
                            ))}
                          </ol>
                          <div className="pt-1 border-t border-emerald-200/60 dark:border-emerald-800/50 flex justify-between font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            <span>TOTAL</span>
                            <span>Rp.{formatRibuanId(totalKecil)}</span>
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-1.5">
                          <div className="font-extrabold text-indigo-800 dark:text-indigo-300 border-b border-indigo-200/60 dark:border-indigo-800/50 pb-1">
                            Rincian Harga — Porsi Besar
                          </div>
                          <ol className="space-y-0.5 text-slate-700 dark:text-slate-300">
                            {itemsBesar.map((item, idxItem) => (
                              <li key={`${rec.id}-dash-b-${idxItem}`} className="flex justify-between gap-2">
                                <span className="truncate">{idxItem + 1}. {item.nama}</span>
                                <span className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                                  Rp.{formatRibuanId(item.harga)}
                                </span>
                              </li>
                            ))}
                          </ol>
                          <div className="pt-1 border-t border-indigo-200/60 dark:border-indigo-800/50 flex justify-between font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                            <span>TOTAL</span>
                            <span>Rp.{formatRibuanId(totalBesar)}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Kartu Sasaran Penerima & Total Distribusi */}
                    <div className="mt-3 p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" />
                          <span>SASARAN PENERIMA</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-amber-600 text-white font-extrabold tabular-nums">
                          Total Distribusi: {formatRibuanId(totalDist)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center tabular-nums">
                        {[
                          { label: 'TK', val: recSasaran.tk },
                          { label: 'SD', val: recSasaran.sd },
                          { label: 'SMP', val: recSasaran.smp },
                          { label: 'SMA', val: recSasaran.sma },
                          { label: 'Balita', val: recSasaran.balita },
                          { label: 'Bumil/Busui', val: recSasaran.bumil_busui },
                        ].map((s) => (
                          <div key={s.label} className="px-1.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800/60">
                            <div className="text-[9px] font-bold text-slate-500">{s.label}</div>
                            <div className="font-extrabold text-slate-900 dark:text-white">{formatRibuanId(s.val)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* ========================================================= */}
                  {/* MIDDLE INFO: STATUS DATE & MENU TITLE                     */}
                  {/* ========================================================= */}
                  <div className="mt-4 space-y-2">
                    <div className="text-xs sm:text-sm text-slate-400 dark:text-slate-400 font-medium">
                      {statusLabel}{' '}
                      <span className="italic font-bold text-slate-400 dark:text-slate-300 tabular-nums">
                        {dateHyphen}
                      </span>
                    </div>

                    <h3
                      className="text-base sm:text-lg font-extrabold text-slate-800 dark:text-slate-100 uppercase leading-snug"
                      title={plusTitle}
                    >
                      {plusTitle}
                    </h3>
                  </div>
                </div>

                {/* ========================================================= */}
                {/* BOTTOM ACTION BUTTONS ("Salin Teks Laporan", "Rincian", "Selebihnya") */}
                {/* ========================================================= */}
                <div className="mt-5 pt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyReport(rec)}
                    className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer ${
                      isCopied
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    }`}
                  >
                    {isCopied ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{isCopied ? 'Tersalin!' : 'Salin Teks Laporan'}</span>
                  </button>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedDetail(rec)}
                      className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-lg bg-[#0D7FF2] hover:bg-blue-600 active:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Rincian</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onNavigate && onNavigate('/menu-harian/form')}
                      className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <span>Selebihnya</span>
                      <ArrowRight className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal for Menu Image */}
      {fullscreenImageRec && isSafeImageSrc(fullscreenImageRec.fotoMenuUrl) && (
        <div
          onClick={() => setFullscreenImageRec(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85dvh]"
          >
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                  {fullscreenImageRec.hariTanggalFormatted || formatIndoLongDate(fullscreenImageRec.tanggalOperasional)}
                </div>
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white uppercase">
                  {formatPlusMenuTitle(fullscreenImageRec.namaMenu)}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenImageRec(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center overflow-auto">
              <img
                src={fullscreenImageRec.fotoMenuUrl}
                alt={fullscreenImageRec.namaMenu}
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[78vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Rincian Menu Harian */}
      {selectedDetail && (() => {
        const gb = getGiziBesar(selectedDetail);
        const gk = getGiziKecil(selectedDetail);
        const dateLongIndo = selectedDetail.hariTanggalFormatted || formatTanggalMenuHarianLengkap(selectedDetail.tanggalOperasional) || formatIndoLongDate(selectedDetail.tanggalOperasional);
        const itemsKecil = normalizeHargaItems(selectedDetail.itemsPorsiKecil);
        const itemsBesar = normalizeHargaItems(selectedDetail.itemsPorsiBesar);
        const totalKecil =
          itemsKecil.length > 0 ? sumHargaItems(itemsKecil) : Number(selectedDetail.totalHargaKecil) || 0;
        const totalBesar =
          itemsBesar.length > 0 ? sumHargaItems(itemsBesar) : Number(selectedDetail.totalHargaBesar) || 0;
        const recSasaran = normalizeSasaran(selectedDetail.sasaran);
        const totalDist =
          sumSasaranDistribusi(recSasaran) || Number(selectedDetail.totalDistribusi) || 0;
        const isModalCopied = copiedId === selectedDetail.id;

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl max-h-[85dvh] flex flex-col">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                    Rincian Menu Makan Bergizi Gratis (MBG)
                  </div>
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    {dateLongIndo}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
                {/* Identitas & Pejabat SPPG */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-1 text-xs">
                  <div className="flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
                    <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>{selectedDetail.namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg}</span>
                  </div>
                  <div className="font-bold text-blue-600 dark:text-blue-400">
                    {selectedDetail.yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div><strong>Ka SPPG:</strong> {selectedDetail.kaSppg || DEFAULT_MENU_HARIAN_IDENTITY.kaSppg}</div>
                    <div><strong>PLOG:</strong> {selectedDetail.plog || DEFAULT_MENU_HARIAN_IDENTITY.plog}</div>
                    <div><strong>PLOK:</strong> {selectedDetail.plok || DEFAULT_MENU_HARIAN_IDENTITY.plok}</div>
                  </div>
                </div>

                {selectedDetail.fotoMenuUrl && isSafeImageSrc(selectedDetail.fotoMenuUrl) && (
                  <div className="w-full rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                    <img
                      src={selectedDetail.fotoMenuUrl}
                      alt={selectedDetail.namaMenu}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto max-h-[65vh] object-contain block"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-400">Komposisi Nama Menu</div>
                  <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white uppercase">
                    {formatPlusMenuTitle(selectedDetail.namaMenu)}
                  </div>
                </div>

                {/* Rincian Harga per Item */}
                {(itemsKecil.length > 0 || itemsBesar.length > 0 || totalKecil > 0 || totalBesar > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2">
                      <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                        Rincian Harga — Porsi Kecil
                      </div>
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {itemsKecil.map((item, i) => (
                          <li key={`mod-k-${i}`} className="flex justify-between gap-2">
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

                    <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-2">
                      <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                        Rincian Harga — Porsi Besar
                      </div>
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {itemsBesar.map((item, i) => (
                          <li key={`mod-b-${i}`} className="flex justify-between gap-2">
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

                {/* Analisis Gizi Porsi Besar & Porsi Kecil */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/50 space-y-2">
                    <div className="text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                      Analisis Gizi — Porsi Besar
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between"><span>Energi</span><span className="font-bold tabular-nums">{formatDecimalIndo(gb.energiKkal)} Kkal</span></div>
                      <div className="flex justify-between"><span>Protein</span><span className="font-bold tabular-nums">{formatDecimalIndo(gb.proteinGram)} gr</span></div>
                      <div className="flex justify-between"><span>Lemak</span><span className="font-bold tabular-nums">{formatDecimalIndo(gb.lemakGram)} gr</span></div>
                      <div className="flex justify-between"><span>Karbo</span><span className="font-bold tabular-nums">{formatDecimalIndo(gb.karbohidratGram)} gr</span></div>
                      <div className="flex justify-between"><span>Serat</span><span className="font-bold tabular-nums">{formatDecimalIndo(gb.seratGram)} gr</span></div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 space-y-2">
                    <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                      Analisis Gizi — Porsi Kecil
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between"><span>Energi</span><span className="font-bold tabular-nums">{formatDecimalIndo(gk.energiKkal)} Kkal</span></div>
                      <div className="flex justify-between"><span>Protein</span><span className="font-bold tabular-nums">{formatDecimalIndo(gk.proteinGram)} gr</span></div>
                      <div className="flex justify-between"><span>Lemak</span><span className="font-bold tabular-nums">{formatDecimalIndo(gk.lemakGram)} gr</span></div>
                      <div className="flex justify-between"><span>Karbo</span><span className="font-bold tabular-nums">{formatDecimalIndo(gk.karbohidratGram)} gr</span></div>
                      <div className="flex justify-between"><span>Serat</span><span className="font-bold tabular-nums">{formatDecimalIndo(gk.seratGram)} gr</span></div>
                    </div>
                  </div>
                </div>

                {/* Sasaran Penerima */}
                <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                      Sasaran Penerima Manfaat
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold tabular-nums">
                      Total Distribusi: {formatRibuanId(totalDist)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
                    {[
                      { label: 'TK', val: recSasaran.tk },
                      { label: 'SD', val: recSasaran.sd },
                      { label: 'SMP', val: recSasaran.smp },
                      { label: 'SMA', val: recSasaran.sma },
                      { label: 'Balita', val: recSasaran.balita },
                      { label: 'Bumil/Busui', val: recSasaran.bumil_busui },
                    ].map((s) => (
                      <div key={s.label} className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-800">
                        <div className="text-[10px] font-bold text-slate-500">{s.label}</div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">{formatRibuanId(s.val)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyReport(selectedDetail)}
                  className={`min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                    isModalCopied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200'
                  }`}
                >
                  {isModalCopied ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isModalCopied ? 'Tersalin!' : 'Salin Teks Laporan'}</span>
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDetail(null);
                      if (onNavigate) onNavigate('/menu-harian/form');
                    }}
                    className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Kelola di Form Menu Harian</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(null)}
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
    </section>
  );
};
