import React, { useState, useEffect, useMemo } from 'react';
import { ArrowUpRight, Search, FileSpreadsheet, FileText, RefreshCw, Printer, Pencil, X, Save, CheckCircle2, AlertCircle, ChevronDown, ChevronRight } from 'lucide-react';
import { StockMovement, MasterBarang } from '../../types';
import { groupOutboundMovements, GroupedOutboundMovement } from '../../utils/stockOutboundGrouping';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
autoTable; // side effect import check
import autoTable from 'jspdf-autotable';
import { GlobalReportHeader } from '../../components/document/GlobalReportHeader';
import { GlobalReportFooter } from '../../components/document/GlobalReportFooter';
import { DocumentSignatures } from '../../components/document/DocumentSignatures';
import { PrintableReportShell } from '../../components/document/PrintableReportShell';
import { useDocumentTemplate } from '../../contexts/DocumentTemplateContext';
import {
  resolveMasterDocumentTemplateConfig,
  resolveLetterheadLogoUrl,
  loadImageAsPngDataUrl,
  createPdfRepeatingKopController
} from '../../utils/akuntanDocGenerator';
import { getLocalDateInputValue, getRealtimeTimestampWib } from '../../utils/realtimeDate';

const isMasterStokGeneratedMovement = (m: StockMovement): boolean => {
  const ref = String(m?.referensiNota || '').toUpperCase();
  const ket = String(m?.keterangan || '').toLowerCase();
  const pet = String(m?.petugas || '').toLowerCase();
  return (
    ref.startsWith('HAPUS-') ||
    ket.startsWith('penghapusan master barang') ||
    pet === 'admin master stok' ||
    (m?.jenis === 'Stock Awal' && ref.startsWith('INIT-'))
  );
};

export const HistoryBarangKeluarView: React.FC = () => {
  const { config: docTemplateConfig } = useDocumentTemplate();
  const { data: realtimeMovements } = useFirestoreRealtime<StockMovement>('stockMovements');
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [barangList, setBarangList] = useState<MasterBarang[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');

  // Grouping Expand & Edit Modal State
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [editingItem, setEditingItem] = useState<StockMovement | null>(null);
  const [editingGroupItems, setEditingGroupItems] = useState<StockMovement[]>([]);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('08:00');
  const [editReferensiNota, setEditReferensiNota] = useState('');
  const [editSatuan, setEditSatuan] = useState('');
  const [editJumlah, setEditJumlah] = useState('');
  const [editHargaSatuan, setEditHargaSatuan] = useState('');
  const [editPenerimaTujuan, setEditPenerimaTujuan] = useState('');
  const [editPetugas, setEditPetugas] = useState('');
  const [editKeterangan, setEditKeterangan] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const toggleGroupExpand = (groupKey: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const populateEditFields = (item: StockMovement) => {
    const rawTgl = String(item.tanggal || '').trim();
    const datePart = rawTgl.split(/[\sT]/)[0] || '';
    const timeMatch = rawTgl.match(/[\sT](\d{2}:\d{2})/);
    setEditingItem(item);
    setEditDate(datePart);
    setEditTime(timeMatch ? timeMatch[1] : '08:00');
    setEditReferensiNota(item.referensiNota || '');
    setEditSatuan(item.satuan || barangMap[item.barangId]?.satuan || 'Pcs');
    setEditJumlah(String(item.jumlah ?? ''));
    setEditHargaSatuan(String(item.hargaSatuan ?? 0));
    setEditPenerimaTujuan(item.penerimaTujuan || '');
    setEditPetugas(item.petugas || '');
    setEditKeterangan(item.keterangan || '');
    setEditError(null);
  };

  const openEditModal = (item: StockMovement, groupItems?: StockMovement[]) => {
    setEditingGroupItems(groupItems && groupItems.length > 1 ? groupItems : []);
    populateEditFields(item);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const qtyNum = Number(editJumlah);
    const priceNum = Number(editHargaSatuan || 0);
    if (!editDate) {
      setEditError('Tanggal transaksi wajib diisi.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      setEditError('Jumlah barang keluar tidak valid.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setEditError('Harga satuan tidak boleh bernilai negatif.');
      return;
    }

    setIsSavingEdit(true);
    setEditError(null);
    try {
      const formattedTanggal = editTime ? `${editDate} ${editTime}` : editDate;
      const res = await fetch(`/api/v1/stock/movements/${encodeURIComponent(editingItem.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tanggal: formattedTanggal,
          referensiNota: editReferensiNota.trim(),
          satuan: editSatuan.trim() || 'Pcs',
          jumlah: qtyNum,
          hargaSatuan: priceNum,
          penerimaTujuan: editPenerimaTujuan.trim(),
          petugas: editPetugas.trim() || 'Petugas Logistik',
          keterangan: editKeterangan.trim()
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setEditError(json?.message || 'Gagal memperbarui data barang keluar.');
        return;
      }

      if (json.data) {
        setMovements((prev) => prev.map((m) => (m.id === editingItem.id ? json.data : m)));
      }
      setEditingItem(null);
      showToast(`Riwayat barang keluar "${editingItem.namaBarang}" berhasil diperbarui.`, 'success');
      void fetchHistory();
    } catch (err: any) {
      setEditError(err?.message || 'Terjadi kesalahan saat menghubungi server.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  useEffect(() => {
    if (realtimeMovements && realtimeMovements.length > 0) {
      const outMovements = realtimeMovements.filter(m =>
        !isMasterStokGeneratedMovement(m) && (
          m.jenis === 'Keluar' ||
          (m.keterangan && (m.keterangan.toLowerCase().includes('stok kosong') || m.keterangan.toLowerCase().includes('stok habis') || m.keterangan.toLowerCase().includes('auto hapus')))
        )
      );
      setMovements(outMovements);
      setLoading(false);
    }
  }, [realtimeMovements]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const [resMov, resBrg] = await Promise.all([
        fetch('/api/v1/stock/movements'),
        fetch('/api/v1/stock/barang')
      ]);
      const dataMov = await resMov.json();
      const dataBrg = await resBrg.json();

      if (dataMov.success) {
        const outMovements = (dataMov.data as StockMovement[]).filter(m =>
          !isMasterStokGeneratedMovement(m) && (
            m.jenis === 'Keluar' ||
            (m.keterangan && (m.keterangan.toLowerCase().includes('stok kosong') || m.keterangan.toLowerCase().includes('stok habis') || m.keterangan.toLowerCase().includes('auto hapus')))
          )
        );
        setMovements(outMovements);
      }
      if (dataBrg.success) {
        setBarangList(dataBrg.data || []);
      }
    } catch (err) {
      console.error('Error fetching outbound history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const barangMap = React.useMemo(() => {
    const map: Record<string, MasterBarang> = {};
    barangList.forEach(b => {
      map[b.id] = b;
    });
    return map;
  }, [barangList]);

  const filtered = useMemo(() => {
    return movements
      .filter(m => {
        const matchSearch =
          m.namaBarang.toLowerCase().includes(search.toLowerCase()) ||
          m.kodeBarang.toLowerCase().includes(search.toLowerCase()) ||
          (m.referensiNota || '').toLowerCase().includes(search.toLowerCase()) ||
          (m.penerimaTujuan && m.penerimaTujuan.toLowerCase().includes(search.toLowerCase())) ||
          (m.petugas && m.petugas.toLowerCase().includes(search.toLowerCase()));

        const mDate = (m.tanggal || '').split(' ')[0];
        const matchStart = !dateStart || mDate >= dateStart;
        const matchEnd = !dateEnd || mDate <= dateEnd;

        return matchSearch && matchStart && matchEnd;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [movements, search, dateStart, dateEnd]);

  const periodLabel = useMemo(() => {
    if (!dateStart && !dateEnd) return 'Semua Periode';
    if (dateStart && dateEnd && dateStart === dateEnd) return dateStart;
    return `${dateStart || '...'} s/d ${dateEnd || '...'}`;
  }, [dateStart, dateEnd]);

  const totalVolume = filtered.reduce((acc, m) => acc + (Number(m.jumlah) || 0), 0);
  const totalNilai = filtered.reduce((acc, m) => acc + (Number(m.totalHarga) || (m.jumlah * (m.hargaSatuan || 0))), 0);

  const getItemSatuan = (m: StockMovement) => m.satuan || barangMap[m.barangId]?.satuan || 'Pcs';
  const getItemSisaStock = (m: StockMovement) => m.sisaStock !== undefined ? m.sisaStock : (barangMap[m.barangId]?.stokSekarang ?? 0);

  const groupedRows: GroupedOutboundMovement[] = useMemo(() => {
    return groupOutboundMovements(filtered, {
      getSatuan: (m) => m.satuan || barangMap[m.barangId]?.satuan || 'Pcs',
      getSisaStock: (m) => m.sisaStock !== undefined ? m.sisaStock : (barangMap[m.barangId]?.stokSekarang ?? 0),
      getUnitPrice: (m) => Number(m.hargaSatuan) || 0
    });
  }, [filtered, barangMap]);

  const exportExcel = () => {
    const dataToExport = groupedRows.map((g, idx) => ({
      No: idx + 1,
      'Tanggal & Jam': g.tanggal,
      'Nama Barang': g.namaBarang,
      Satuan: g.satuan,
      'Jumlah Keluar': g.totalJumlah,
      'Harga Satuan (Rp)': g.hargaSatuan,
      'Total Nilai (Rp)': g.totalNilai,
      'Sisa Stock': g.sisaStock,
      Petugas: g.petugas
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Riwayat_Barang_Keluar');
    XLSX.writeFile(workbook, `History_Barang_Keluar_${getLocalDateInputValue()}.xlsx`);
  };

  const exportPDF = async () => {
    const config = await resolveMasterDocumentTemplateConfig(docTemplateConfig);
    const logoDataUrl = await loadImageAsPngDataUrl(
      resolveLetterheadLogoUrl(config.letterhead.logoUrl)
    );
    const doc = new jsPDF('landscape');
    const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
      marginLeft: 14,
      marginRight: 14,
      topY: 10,
      compact: false,
      extraAfterKopMm: 2
    });
    const titleY = kopCtrl.firstAfterKopY + 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('LAPORAN HISTORY BARANG KELUAR', 14, titleY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(`Periode Tanggal: ${periodLabel} | Dicetak pada: ${getRealtimeTimestampWib()} | Total Barang: ${groupedRows.length} Jenis (${filtered.length} Transaksi)`, 14, titleY + 5.5);

    const tableColumn = ['No', 'Tgl Barang Keluar', 'Nama Barang', 'Satuan', 'Jumlah Keluar', 'Harga Satuan (Rp)', 'Total Nilai (Rp)', 'Sisa Stock', 'Petugas'];
    const tableRows = groupedRows.map((g, idx) => [
      idx + 1,
      g.tanggal,
      g.items.length > 1 ? `${g.namaBarang} (${g.items.length}x)` : g.namaBarang,
      g.satuan,
      g.totalJumlah,
      g.hargaSatuan.toLocaleString('id-ID'),
      g.totalNilai.toLocaleString('id-ID'),
      g.sisaStock,
      g.petugas
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: titleY + 10,
      margin: { left: 14, right: 14, top: kopCtrl.kopMarginTop, bottom: 14 },
      theme: 'grid',
      styles: { fontSize: 8 },
      didDrawPage: () => {
        kopCtrl.ensureKopOnCurrentPage();
      }
    });

    const d = new Date();
    const localDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    doc.save(`History_Barang_Keluar_${localDate}.pdf`);
  };

  return (
    <div className="space-y-6 print:space-y-0">
      {toastMsg && (
        <div
          className={`fixed bottom-24 md:bottom-5 right-4 md:right-5 left-4 sm:left-auto z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-bold print:hidden ${
            toastMsg.type === 'success'
              ? 'bg-emerald-900 text-emerald-100 border-emerald-700'
              : 'bg-rose-900 text-rose-100 border-rose-700'
          }`}
        >
          {toastMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Top Banner Header */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 text-[10px] font-extrabold uppercase rounded-md">
              Audit Outbound Log
            </span>
            <span className="text-xs text-slate-500">Pengeluaran Bahan Baku & Distribusi Dapur / Operasional</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ArrowUpRight className="w-6 h-6 text-rose-600" /> Riwayat Transaksi Barang Keluar
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchHistory}
            className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl hover:bg-slate-200 transition cursor-pointer"
            title="Refresh Log"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={exportExcel}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={exportPDF}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4" /> Export PDF
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Cetak / Print
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:hidden">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Total Barang Keluar (Digabung)</span>
          <span className="text-2xl font-black text-slate-900 dark:text-slate-100 tabular-nums">{groupedRows.length} Jenis</span>
          {filtered.length !== groupedRows.length && (
            <span className="text-[11px] text-slate-500 block mt-0.5">
              Akumulasi dari {filtered.length} transaksi tercatat
            </span>
          )}
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Total Volume Barang Keluar</span>
          <span className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums">-{totalVolume.toLocaleString('id-ID')} Pcs/Kg</span>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-xs font-medium text-slate-500 block">Total Nilai Outbound (Rp)</span>
          <span className="text-xl font-black text-blue-600 dark:text-blue-400 tabular-nums">
            Rp {totalNilai.toLocaleString('id-ID')}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs flex flex-col md:flex-row items-center gap-3 print:hidden">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nota, barang, tujuan/penerima, petugas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <input
            type="date"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs tabular-nums"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs tabular-nums"
          />
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-x-auto print:hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              <th className="p-3 w-12 text-center">No</th>
              <th className="p-3">Tgl Barang Keluar</th>
              <th className="p-3">Nama Barang</th>
              <th className="p-3">Satuan</th>
              <th className="p-3 text-right">Jumlah Keluar</th>
              <th className="p-3 text-right">Harga Satuan</th>
              <th className="p-3 text-right">Total Nilai</th>
              <th className="p-3 text-right">Sisa Stock</th>
              <th className="p-3">Petugas</th>
              <th className="p-3 text-center w-24">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
            {groupedRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-400 italic">
                  Tidak ada riwayat barang keluar ditemukan.
                </td>
              </tr>
            ) : (
              groupedRows.map((g, idx) => {
                const isMerged = g.items.length > 1;
                const isExpanded = !!expandedGroups[g.groupKey];
                return (
                  <React.Fragment key={g.groupKey}>
                    <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="p-3 text-center font-medium text-slate-400">{idx + 1}</td>
                      <td className="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        <div>{g.tanggal}</div>
                        {isMerged && g.oldestTanggal && g.oldestTanggal.split(' ')[0] !== g.tanggal.split(' ')[0] && (
                          <div className="text-[10px] text-slate-400">
                            s/d {g.oldestTanggal.split(' ')[0]}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{g.namaBarang}</span>
                          {isMerged && (
                            <button
                              type="button"
                              onClick={() => toggleGroupExpand(g.groupKey)}
                              className="px-2 py-0.5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer transition"
                              title="Lihat rincian transaksi yang digabung"
                            >
                              {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                              <span>{g.items.length} data digabung</span>
                            </button>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono flex items-center flex-wrap gap-1.5">
                          <span>{g.kodeBarang}</span>
                          {g.referensiNota && (
                            <span className="text-slate-500 font-mono">({g.referensiNota})</span>
                          )}
                        </div>
                        {g.keterangan && (
                          <div className="text-[10px] text-amber-700 dark:text-amber-400 font-medium mt-0.5 max-w-sm leading-tight">
                            {g.keterangan}
                          </div>
                        )}
                      </td>
                      <td className="p-3 font-medium text-slate-600 dark:text-slate-400">{g.satuan}</td>
                      <td className="p-3 text-right font-black text-rose-600 dark:text-rose-400 tabular-nums">
                        -{g.totalJumlah}
                      </td>
                      <td className="p-3 text-right font-medium tabular-nums">
                        <div>Rp {g.hargaSatuan.toLocaleString('id-ID')}</div>
                        {g.isAveragePrice && (
                          <span className="text-[9px] text-slate-400 font-normal block">rata-rata</span>
                        )}
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        Rp {g.totalNilai.toLocaleString('id-ID')}
                      </td>
                      <td className="p-3 text-right font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {g.sisaStock} {g.satuan}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-400 font-medium">{g.petugas}</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => openEditModal(g.items[0], g.items)}
                          className="min-h-[36px] md:min-h-0 px-2.5 py-1.5 bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
                          title={isMerged ? 'Pilih & edit transaksi dalam grup ini' : 'Edit riwayat barang keluar'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                    {isMerged && isExpanded && g.items.map((sub, subIdx) => (
                      <tr key={sub.id} className="bg-slate-50/90 dark:bg-slate-800/35 text-[11px]">
                        <td className="p-2.5 text-center text-slate-400 font-mono">↳ {subIdx + 1}</td>
                        <td className="p-2.5 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">{sub.tanggal}</td>
                        <td className="p-2.5 pl-5">
                          <div className="font-semibold text-slate-700 dark:text-slate-200">{sub.namaBarang}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {sub.kodeBarang}
                            {sub.referensiNota ? ` (${sub.referensiNota})` : ''}
                          </div>
                          {sub.keterangan && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5">{sub.keterangan}</div>
                          )}
                        </td>
                        <td className="p-2.5 text-slate-500">{getItemSatuan(sub)}</td>
                        <td className="p-2.5 text-right font-bold text-rose-500 tabular-nums">-{sub.jumlah}</td>
                        <td className="p-2.5 text-right tabular-nums">Rp {(sub.hargaSatuan || 0).toLocaleString('id-ID')}</td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">
                          Rp {(sub.totalHarga || (sub.jumlah * (sub.hargaSatuan || 0))).toLocaleString('id-ID')}
                        </td>
                        <td className="p-2.5 text-right text-blue-600/80 dark:text-blue-400/80 tabular-nums">
                          {getItemSisaStock(sub)} {getItemSatuan(sub)}
                        </td>
                        <td className="p-2.5 text-slate-500">{sub.petugas}</td>
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => openEditModal(sub, g.items)}
                            className="px-2 py-1 bg-white dark:bg-slate-900 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-200 dark:border-amber-800 rounded-md text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* EDIT MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Edit History Barang Keluar
                </span>
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 truncate">
                  {editingItem.namaBarang} ({editingItem.kodeBarang})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Tutup modal edit"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              {editingGroupItems.length > 1 && (
                <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5">
                  <label className="block text-[11px] font-extrabold text-amber-800 dark:text-amber-300 uppercase">
                    Pilih Transaksi yang Diedit ({editingGroupItems.length} Data Digabung)
                  </label>
                  <select
                    value={editingItem.id}
                    onChange={(e) => {
                      const next = editingGroupItems.find((item) => item.id === e.target.value);
                      if (next) populateEditFields(next);
                    }}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {editingGroupItems.map((item, idx) => (
                      <option key={item.id} value={item.id}>
                        #{idx + 1} • {item.tanggal} • -{item.jumlah} {getItemSatuan(item)} ({item.petugas || 'Petugas'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tanggal Keluar</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Jam</label>
                  <input
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Ref Nota / Kode</label>
                  <input
                    type="text"
                    value={editReferensiNota}
                    onChange={(e) => setEditReferensiNota(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={editSatuan}
                    onChange={(e) => setEditSatuan(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Jumlah Keluar ({editSatuan || 'Pcs'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={editJumlah}
                    onChange={(e) => setEditJumlah(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editHargaSatuan}
                    onChange={(e) => setEditHargaSatuan(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 flex items-center justify-between">
                <span className="font-bold text-rose-800 dark:text-rose-300">Estimasi Total Nilai</span>
                <span className="font-black text-rose-700 dark:text-rose-300 text-sm tabular-nums">
                  Rp {Math.round((Number(editJumlah) || 0) * (Number(editHargaSatuan) || 0)).toLocaleString('id-ID')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Penerima / Tujuan</label>
                  <input
                    type="text"
                    value={editPenerimaTujuan}
                    onChange={(e) => setEditPenerimaTujuan(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Petugas</label>
                  <input
                    type="text"
                    value={editPetugas}
                    onChange={(e) => setEditPetugas(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Keterangan</label>
                <textarea
                  rows={2}
                  value={editKeterangan}
                  onChange={(e) => setEditKeterangan(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRINT DOCUMENT */}
      <div className="hidden print:block text-slate-900 bg-white p-2 font-sans">
        <PrintableReportShell
          kop={
            <GlobalReportHeader
              documentTypeId="stock-laporan"
              title="LAPORAN HISTORY BARANG KELUAR"
              subTitle="Rekapitulasi Pengeluaran & Distribusi Bahan Baku Gudang"
              documentDate={periodLabel}
              metadata={[
                { label: 'Periode Tanggal', value: periodLabel },
                { label: 'Total Barang Keluar', value: `${groupedRows.length} Jenis (${filtered.length} Tx)` },
                { label: 'Total Volume Keluar', value: `-${totalVolume.toLocaleString('id-ID')} Pcs/Kg` },
                { label: 'Total Nilai Outbound', value: `Rp ${totalNilai.toLocaleString('id-ID')}` }
              ]}
            />
          }
        >
          <div className="space-y-4">
            <table className="w-full border-collapse border border-slate-900 text-[10px]">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-900 font-bold text-center">
              <th className="border border-slate-900 p-1.5 w-8">No</th>
              <th className="border border-slate-900 p-1.5 w-28">Tgl Barang Keluar</th>
              <th className="border border-slate-900 p-1.5 text-left">Nama Barang</th>
              <th className="border border-slate-900 p-1.5 w-14">Satuan</th>
              <th className="border border-slate-900 p-1.5 w-16">Jumlah</th>
              <th className="border border-slate-900 p-1.5 w-22">Harga Satuan</th>
              <th className="border border-slate-900 p-1.5 w-24">Total Nilai</th>
              <th className="border border-slate-900 p-1.5 w-16">Sisa Stock</th>
              <th className="border border-slate-900 p-1.5 w-20">Petugas</th>
            </tr>
          </thead>
          <tbody>
            {groupedRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="border border-slate-900 p-3 text-center italic">
                  Tidak ada riwayat barang keluar pada periode ini.
                </td>
              </tr>
            ) : (
              groupedRows.map((g, idx) => (
                <tr key={g.groupKey} className="border-b border-slate-800">
                  <td className="border border-slate-900 p-1.5 text-center font-mono">{idx + 1}</td>
                  <td className="border border-slate-900 p-1.5 font-mono tabular-nums">{g.tanggal}</td>
                  <td className="border border-slate-900 p-1.5 font-bold">
                    {g.namaBarang}
                    {g.items.length > 1 ? ` (${g.items.length}x)` : ''}
                  </td>
                  <td className="border border-slate-900 p-1.5 text-center">{g.satuan}</td>
                  <td className="border border-slate-900 p-1.5 text-center font-mono font-bold">-{g.totalJumlah}</td>
                  <td className="border border-slate-900 p-1.5 text-right font-mono">
                    Rp {g.hargaSatuan.toLocaleString('id-ID')}
                  </td>
                  <td className="border border-slate-900 p-1.5 text-right font-mono font-bold">
                    Rp {g.totalNilai.toLocaleString('id-ID')}
                  </td>
                  <td className="border border-slate-900 p-1.5 text-center font-mono">{g.sisaStock}</td>
                  <td className="border border-slate-900 p-1.5 text-center">{g.petugas}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

            <DocumentSignatures documentTypeId="stock-laporan" />
            <GlobalReportFooter documentTypeId="stock-laporan" />
          </div>
        </PrintableReportShell>
      </div>
    </div>
  );
};
