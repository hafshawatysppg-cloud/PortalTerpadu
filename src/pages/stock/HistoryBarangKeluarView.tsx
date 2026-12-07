import React, { useState, useEffect, useMemo } from 'react';
import { ArrowUpRight, Search, FileSpreadsheet, FileText, RefreshCw, Printer } from 'lucide-react';
import { StockMovement, MasterBarang } from '../../types';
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

  const exportExcel = () => {
    const dataToExport = filtered.map((m, idx) => ({
      No: idx + 1,
      'Tanggal & Jam': m.tanggal,
      'Nama Barang': m.namaBarang,
      Satuan: getItemSatuan(m),
      'Jumlah Keluar': m.jumlah,
      'Harga Satuan (Rp)': m.hargaSatuan || 0,
      'Total Nilai (Rp)': m.totalHarga || (m.jumlah * (m.hargaSatuan || 0)),
      'Sisa Stock': getItemSisaStock(m),
      Petugas: m.petugas
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Riwayat_Barang_Keluar');
    XLSX.writeFile(workbook, `History_Barang_Keluar_${new Date().toISOString().split('T')[0]}.xlsx`);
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
    doc.text(`Periode Tanggal: ${periodLabel} | Dicetak pada: ${new Date().toLocaleString('id-ID')} | Total Item: ${filtered.length}`, 14, titleY + 5.5);

    const tableColumn = ['No', 'Tgl Barang Keluar', 'Nama Barang', 'Satuan', 'Jumlah Keluar', 'Harga Satuan (Rp)', 'Total Nilai (Rp)', 'Sisa Stock', 'Petugas'];
    const tableRows = filtered.map((m, idx) => [
      idx + 1,
      m.tanggal,
      m.namaBarang,
      getItemSatuan(m),
      m.jumlah,
      (m.hargaSatuan || 0).toLocaleString('id-ID'),
      (m.totalHarga || (m.jumlah * (m.hargaSatuan || 0))).toLocaleString('id-ID'),
      getItemSisaStock(m),
      m.petugas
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
          <span className="text-xs font-medium text-slate-500 block">Total Transaksi Keluar</span>
          <span className="text-2xl font-black text-slate-900 dark:text-slate-100 tabular-nums">{filtered.length} Transaksi</span>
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
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400 italic">
                  Tidak ada riwayat barang keluar ditemukan.
                </td>
              </tr>
            ) : (
              filtered.map((m, idx) => (
                <tr key={m.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                  <td className="p-3 text-center font-medium text-slate-400">{idx + 1}</td>
                  <td className="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">{m.tanggal}</td>
                  <td className="p-3">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{m.namaBarang}</div>
                    <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                      <span>{m.kodeBarang}</span>
                      {m.referensiNota && (
                        <span className="text-slate-500 font-mono">({m.referensiNota})</span>
                      )}
                    </div>
                    {m.keterangan && (
                      <div className="text-[10px] text-amber-700 dark:text-amber-400 font-medium mt-0.5 max-w-sm leading-tight">
                        {m.keterangan}
                      </div>
                    )}
                  </td>
                  <td className="p-3 font-medium text-slate-600 dark:text-slate-400">{getItemSatuan(m)}</td>
                  <td className="p-3 text-right font-black text-rose-600 dark:text-rose-400 tabular-nums">
                    -{m.jumlah}
                  </td>
                  <td className="p-3 text-right font-medium tabular-nums">Rp {(m.hargaSatuan || 0).toLocaleString('id-ID')}</td>
                  <td className="p-3 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    Rp {(m.totalHarga || (m.jumlah * (m.hargaSatuan || 0))).toLocaleString('id-ID')}
                  </td>
                  <td className="p-3 text-right font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {getItemSisaStock(m)} {getItemSatuan(m)}
                  </td>
                  <td className="p-3 text-slate-600 dark:text-slate-400 font-medium">{m.petugas}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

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
                { label: 'Total Transaksi', value: `${filtered.length} Transaksi` },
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
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="border border-slate-900 p-3 text-center italic">
                  Tidak ada riwayat barang keluar pada periode ini.
                </td>
              </tr>
            ) : (
              filtered.map((m, idx) => (
                <tr key={m.id} className="border-b border-slate-800">
                  <td className="border border-slate-900 p-1.5 text-center font-mono">{idx + 1}</td>
                  <td className="border border-slate-900 p-1.5 font-mono tabular-nums">{m.tanggal}</td>
                  <td className="border border-slate-900 p-1.5 font-bold">{m.namaBarang}</td>
                  <td className="border border-slate-900 p-1.5 text-center">{getItemSatuan(m)}</td>
                  <td className="border border-slate-900 p-1.5 text-center font-mono font-bold">-{m.jumlah}</td>
                  <td className="border border-slate-900 p-1.5 text-right font-mono">
                    Rp {(m.hargaSatuan || 0).toLocaleString('id-ID')}
                  </td>
                  <td className="border border-slate-900 p-1.5 text-right font-mono font-bold">
                    Rp {(m.totalHarga || (m.jumlah * (m.hargaSatuan || 0))).toLocaleString('id-ID')}
                  </td>
                  <td className="border border-slate-900 p-1.5 text-center font-mono">{getItemSisaStock(m)}</td>
                  <td className="border border-slate-900 p-1.5 text-center">{m.petugas}</td>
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
