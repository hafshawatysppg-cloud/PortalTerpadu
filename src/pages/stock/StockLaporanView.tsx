import React, { useState, useEffect, useMemo } from 'react';
import { 
  FileSpreadsheet, 
  Printer, 
  Download, 
  Search, 
  Calendar, 
  Boxes, 
  ArrowUpRight, 
  Sparkles, 
  Coins, 
  Lightbulb, 
  Layers
} from 'lucide-react';
import { MasterBarang, StockMovement } from '../../types';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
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
import {
  fetchMasterDivisiList,
  resolveOfficialReportSigners,
  drawOfficialThreeColumnSignaturePdf
} from '../../utils/divisiDistribusiHelper';

type QuickRange = 'Hari Ini' | 'Kemarin' | '7 Hari' | 'Bulan Ini' | 'Custom';

const getLocalDateStr = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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

export const StockLaporanView: React.FC = () => {
  const { config: docTemplateConfig } = useDocumentTemplate();
  const [barangList, setBarangList] = useState<MasterBarang[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const todayStr = useMemo(() => getLocalDateStr(new Date()), []);
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedKategori, setSelectedKategori] = useState<string>('Semua Kategori');
  const [quickRange, setQuickRange] = useState<QuickRange>('Hari Ini');

  // Custom unit prices edited directly in the report table (map of barangId -> price)
  const [customPrices, setCustomPrices] = useState<Record<string, number | ''>>({});

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resB, resM] = await Promise.all([
        fetch('/api/v1/stock/barang'),
        fetch('/api/v1/stock/movements')
      ]);

      const dB = await resB.json();
      if (dB.success) {
        setBarangList(dB.data);
        const initPrices: Record<string, number | ''> = {};
        (dB.data as MasterBarang[]).forEach(b => {
          initPrices[b.id] = Number(b.hargaSatuan) || 0;
        });
        setCustomPrices(initPrices);
      }

      const dM = await resM.json();
      if (dM.success) {
        setMovements(
          (dM.data as StockMovement[]).filter((m) => !isMasterStokGeneratedMovement(m))
        );
      }
    } catch (err) {
      console.error('Error fetching stock report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Quick Date Range Handler
  const handleQuickRange = (range: QuickRange) => {
    setQuickRange(range);
    const now = new Date();

    if (range === 'Hari Ini') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (range === 'Kemarin') {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      const yStr = getLocalDateStr(yesterday);
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (range === '7 Hari') {
      const sevenDaysAgo = new Date(now);
      sevenDaysAgo.setDate(now.getDate() - 6);
      setStartDate(getLocalDateStr(sevenDaysAgo));
      setEndDate(todayStr);
    } else if (range === 'Bulan Ini') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(getLocalDateStr(firstDay));
      setEndDate(todayStr);
    }
  };

  // Movements in Selected Date Range
  const movementsInPeriod = useMemo(() => {
    return movements.filter(m => {
      const mDate = (m.tanggal || '').split(' ')[0];
      const matchStart = !startDate || mDate >= startDate;
      const matchEnd = !endDate || mDate <= endDate;
      return matchStart && matchEnd;
    });
  }, [movements, startDate, endDate]);

  // Filtered Stock Barang List (always includes 0-stock items in master & historical items unless manually deleted via HAPUS-)
  const filteredBarang = useMemo(() => {
    const combinedList: MasterBarang[] = [...barangList];
    const existingIds = new Set(barangList.map(b => b.id));
    const existingCodes = new Set(barangList.map(b => b.kodeBarang));

    // Group latest movement per barang key to recover items previously auto-purged when hitting 0
    const latestByKey = new Map<string, StockMovement>();
    const sortedMovements = [...movements].sort((a, b) =>
      String(b.tanggal || b.createdAt || '').localeCompare(String(a.tanggal || a.createdAt || ''))
    );

    sortedMovements.forEach(m => {
      const key = m.barangId || m.kodeBarang;
      if (!key) return;
      if (!latestByKey.has(key)) {
        latestByKey.set(key, m);
      }
    });

    latestByKey.forEach(m => {
      // Abaikan record yang berasal dari Master Stok & hanya pulihkan item yang memang habis (stok 0) via transaksi keluar/opname
      if (isMasterStokGeneratedMovement(m)) return;
      if ((Number(m.sisaStock) || 0) > 0) return;
      if (existingIds.has(m.barangId) || existingCodes.has(m.kodeBarang)) return;

      existingIds.add(m.barangId);
      existingCodes.add(m.kodeBarang);

      const isOpsHint = /operasional|ops/i.test(`${m.kodeBarang || ''} ${m.keterangan || ''}`);
      combinedList.push({
        id: m.barangId,
        kodeBarang: m.kodeBarang,
        namaBarang: m.namaBarang,
        kategoriId: isOpsHint ? 'KAT-002' : 'KAT-001',
        kategoriNama: isOpsHint ? 'Operasional' : 'Bahan Baku',
        gudangId: m.gudangId || 'GDG-001',
        gudangNama: m.gudangNama || 'Gudang Utama',
        satuan: m.satuan || 'Pcs',
        stokSekarang: Math.max(0, Number(m.sisaStock) || 0),
        barcode: m.kodeBarang || '',
        status: 'Aktif',
        hargaSatuan: Number(m.hargaSatuan) || 0,
        updatedAt: m.tanggal
      });
    });

    return combinedList.filter(b => {
      const matchKategori = 
        selectedKategori === 'Semua Kategori' || 
        (b.kategoriNama || '').toLowerCase() === selectedKategori.toLowerCase();

      const q = searchQuery.toLowerCase().trim();
      const matchSearch = 
        !q ||
        b.namaBarang.toLowerCase().includes(q) ||
        b.kodeBarang.toLowerCase().includes(q) ||
        (b.kategoriNama && b.kategoriNama.toLowerCase().includes(q));

      return matchKategori && matchSearch;
    });
  }, [barangList, movements, selectedKategori, searchQuery]);

  // Inbound (Barang Masuk) Movements in Selected Date Range
  const inboundMovementsInPeriod = useMemo(() => {
    return movementsInPeriod
      .filter(m => {
        if (m.jenis !== 'Masuk') return false;

        const q = searchQuery.toLowerCase().trim();
        const matchSearch =
          !q ||
          m.namaBarang.toLowerCase().includes(q) ||
          m.kodeBarang.toLowerCase().includes(q) ||
          (m.referensiNota && m.referensiNota.toLowerCase().includes(q)) ||
          (m.sumberSupplier && m.sumberSupplier.toLowerCase().includes(q)) ||
          (m.petugas && m.petugas.toLowerCase().includes(q));

        const matchedBarang = barangList.find(b => b.id === m.barangId || b.kodeBarang === m.kodeBarang);
        const mKat = matchedBarang?.kategoriNama || 'Bahan Baku';
        const matchKategori =
          selectedKategori === 'Semua Kategori' ||
          mKat.toLowerCase() === selectedKategori.toLowerCase();

        return matchSearch && matchKategori;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [movementsInPeriod, searchQuery, selectedKategori, barangList]);

  // Outbound (Barang Keluar) Movements in Selected Date Range
  const outboundMovementsInPeriod = useMemo(() => {
    return movementsInPeriod
      .filter(m => {
        if (m.jenis !== 'Keluar') return false;

        const q = searchQuery.toLowerCase().trim();
        const matchSearch = 
          !q ||
          m.namaBarang.toLowerCase().includes(q) ||
          m.kodeBarang.toLowerCase().includes(q) ||
          (m.referensiNota && m.referensiNota.toLowerCase().includes(q)) ||
          (m.penerimaTujuan && m.penerimaTujuan.toLowerCase().includes(q)) ||
          (m.petugas && m.petugas.toLowerCase().includes(q));

        const matchedBarang = barangList.find(b => b.id === m.barangId || b.kodeBarang === m.kodeBarang);
        const mKat = matchedBarang?.kategoriNama || 'Bahan Baku';
        const matchKategori = 
          selectedKategori === 'Semua Kategori' || 
          mKat.toLowerCase() === selectedKategori.toLowerCase();

        return matchSearch && matchKategori;
      })
      .sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
  }, [movementsInPeriod, searchQuery, selectedKategori, barangList]);

  // Calculate per-item statistics for the main report table (hapus/sembunyikan baris dengan Stock Akhir <= 0)
  const reportRows = useMemo(() => {
    const roundQty = (val: number) => Math.round(val * 1000) / 1000;

    return filteredBarang
      .map((b) => {
        const itemMovements = movementsInPeriod.filter(
          m => m.barangId === b.id || m.kodeBarang === b.kodeBarang
        );

        const barangKeluarCount = roundQty(
          itemMovements
            .filter(m => m.jenis === 'Keluar')
            .reduce((sum, m) => sum + (Number(m.jumlah) || 0), 0)
        );

        // Jika endDate sebelum hari ini, sesuaikan stockAkhir terhadap mutasi Masuk/Keluar setelah endDate
        const itemMovementsAfterEnd = endDate
          ? movements.filter(m => {
              const isSameItem = m.barangId === b.id || m.kodeBarang === b.kodeBarang;
              if (!isSameItem) return false;
              const mDate = (m.tanggal || '').split(' ')[0];
              return mDate > endDate;
            })
          : [];

        const keluarAfterEnd = itemMovementsAfterEnd
          .filter(m => m.jenis === 'Keluar')
          .reduce((sum, m) => sum + (Number(m.jumlah) || 0), 0);

        const masukAfterEnd = itemMovementsAfterEnd
          .filter(m => m.jenis === 'Masuk')
          .reduce((sum, m) => sum + (Number(m.jumlah) || 0), 0);

        const liveMasterStock = Number(b.stokSekarang) || 0;
        const stockAkhir = Math.max(0, roundQty(liveMasterStock + keluarAfterEnd - masukAfterEnd));

        // Stock Awal = Barang Masuk + Sisa Stok Sebelumnya (= Master Stok sebelum Barang Keluar)
        const stockAwal = Math.max(0, roundQty(stockAkhir + barangKeluarCount));

        const currentPrice = customPrices[b.id] !== undefined ? customPrices[b.id] : (Number(b.hargaSatuan) || 0);
        const numPrice = typeof currentPrice === 'number' ? currentPrice : 0;
        const totalNilai = stockAkhir * numPrice;

        return {
          item: b,
          stockAwal,
          barangKeluar: barangKeluarCount,
          stockAkhir,
          hargaSatuan: currentPrice,
          totalNilai
        };
      })
      .filter((r) => r.stockAkhir > 0)
      .map((r, idx) => ({
        no: idx + 1,
        ...r
      }));
  }, [filteredBarang, movements, movementsInPeriod, endDate, customPrices]);

  // KPI Summary Calculations
  const totalBahanBakuCount = reportRows.length;
  const totalBarangKeluarVolume = reportRows.reduce((sum, r) => sum + r.barangKeluar, 0);
  const totalStockAkhirVolume = reportRows.reduce((sum, r) => sum + r.stockAkhir, 0);
  const totalEstimasiNilaiStock = reportRows.reduce((sum, r) => sum + r.totalNilai, 0);

  // Inbound Table Summary Stats
  const totalInboundTransCount = inboundMovementsInPeriod.length;
  const totalInboundVolume = inboundMovementsInPeriod.reduce((sum, m) => sum + (Number(m.jumlah) || 0), 0);
  const totalInboundNilai = inboundMovementsInPeriod.reduce((sum, m) => {
    const itemPrice = typeof customPrices[m.barangId] === 'number' ? (customPrices[m.barangId] as number) : (m.hargaSatuan || 0);
    return sum + (m.totalHarga || (m.jumlah * itemPrice));
  }, 0);

  // Outbound Table Summary Stats
  const totalOutboundTransCount = outboundMovementsInPeriod.length;
  const totalOutboundVolume = outboundMovementsInPeriod.reduce((sum, m) => sum + (Number(m.jumlah) || 0), 0);
  const totalOutboundNilai = outboundMovementsInPeriod.reduce((sum, m) => {
    const itemPrice = typeof customPrices[m.barangId] === 'number' ? (customPrices[m.barangId] as number) : (m.hargaSatuan || 0);
    return sum + (m.totalHarga || (m.jumlah * itemPrice));
  }, 0);

  // Handle Price Change for a row
  const handlePriceChange = (barangId: string, valStr: string) => {
    if (valStr === '') {
      setCustomPrices(prev => ({ ...prev, [barangId]: '' }));
      return;
    }
    const cleanNum = parseFloat(valStr.replace(/[^0-9]/g, ''));
    setCustomPrices(prev => ({ ...prev, [barangId]: isNaN(cleanNum) ? '' : cleanNum }));
  };

  // Date Label Formatter (timezone-safe for YYYY-MM-DD)
  const formatHariTanggal = (dStr: string) => {
    if (!dStr) return '';
    const parts = dStr.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  const periodHariLabel = useMemo(() => {
    if (startDate === endDate) {
      return formatHariTanggal(startDate);
    }
    return `${formatHariTanggal(startDate)} s/d ${formatHariTanggal(endDate)}`;
  }, [startDate, endDate]);

  // Export to Excel
  const handleExportExcel = () => {
    const workbook = XLSX.utils.book_new();

    // Sheet 1: Rekapitulasi Stock Opname
    const stockData = reportRows.map((r) => ({
      'No': r.no,
      'Nama Bahan Baku': r.item.namaBarang,
      'Satuan': r.item.satuan || 'Pcs',
      'Stock Awal': r.stockAwal,
      'Barang Keluar': r.barangKeluar,
      'Stock Akhir': r.stockAkhir,
      'Harga Satuan (Opsional)': r.hargaSatuan || 0,
      'Total Nilai (Rp)': r.totalNilai || 0
    }));

    const worksheet1 = XLSX.utils.json_to_sheet(stockData);
    XLSX.utils.book_append_sheet(workbook, worksheet1, 'Stock_Opname');

    // Sheet 2: Laporan History Barang Masuk
    const inboundData = inboundMovementsInPeriod.map((m, idx) => {
      const itemPrice = typeof customPrices[m.barangId] === 'number' ? (customPrices[m.barangId] as number) : (m.hargaSatuan || 0);
      const totalRp = m.totalHarga || (m.jumlah * itemPrice);

      return {
        'No': idx + 1,
        'Tanggal Barang Masuk': m.tanggal,
        'Nama Barang': m.namaBarang,
        'Satuan': m.satuan || 'Pcs',
        'Jumlah Masuk': m.jumlah,
        'Harga Satuan': itemPrice || 0,
        'Total Nilai': totalRp || 0,
        'Supplier / Catatan': m.sumberSupplier || m.keterangan || '-',
        'Petugas': m.petugas || 'Admin'
      };
    });

    const worksheet2 = XLSX.utils.json_to_sheet(inboundData);
    XLSX.utils.book_append_sheet(workbook, worksheet2, 'History_Barang_Masuk');

    // Sheet 3: Laporan History Barang Keluar (Updated Columns)
    const outboundData = outboundMovementsInPeriod.map((m, idx) => {
      const itemPrice = typeof customPrices[m.barangId] === 'number' ? (customPrices[m.barangId] as number) : (m.hargaSatuan || 0);
      const totalRp = m.totalHarga || (m.jumlah * itemPrice);
      const matchedItem = barangList.find(b => b.id === m.barangId || b.kodeBarang === m.kodeBarang);
      const sisaStock = m.sisaStock !== undefined ? m.sisaStock : (matchedItem ? matchedItem.stokSekarang : '-');

      return {
        'No': idx + 1,
        'Tanggal Barang Keluar': m.tanggal,
        'Nama Barang': m.namaBarang,
        'Satuan': m.satuan || 'Pcs',
        'Jumlah Keluar': m.jumlah,
        'Harga Satuan': itemPrice || 0,
        'Total Nilai': totalRp || 0,
        'Sisa Stock': sisaStock,
        'Petugas': m.petugas || 'Admin'
      };
    });

    const worksheet3 = XLSX.utils.json_to_sheet(outboundData);
    XLSX.utils.book_append_sheet(workbook, worksheet3, 'History_Barang_Keluar');

    XLSX.writeFile(workbook, `Laporan_Stock_Opname_${startDate}_sd_${endDate}.xlsx`);
  };

  // Export to PDF matching exact official Kop & Layout
  const handleExportPDF = async () => {
    const config = await resolveMasterDocumentTemplateConfig(docTemplateConfig);
    const logoDataUrl = await loadImageAsPngDataUrl(
      resolveLetterheadLogoUrl(config.letterhead.logoUrl)
    );
    const doc = new jsPDF('portrait', 'mm', 'a4');

    const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
      marginLeft: 12,
      marginRight: 12,
      topY: 10,
      compact: false,
      extraAfterKopMm: 2
    });

    const titleY = kopCtrl.firstAfterKopY + 3;
    const sppgHeaderSub =
      config.letterhead.namaSppg || config.profile.namaSppg || 'SPPG KREJENGAN TEMENGGUNGAN';

    // Judul Laporan
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('LAPORAN STOCK OPNAME BAHAN BAKU', 105, titleY, { align: 'center' });
    doc.setFontSize(9);
    doc.text(sppgHeaderSub.toUpperCase(), 105, titleY + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Hari & Tanggal: ${periodHariLabel}`, 105, titleY + 10, { align: 'center' });

    // Table 1: Stock Opname Table
    const stockColumns = ['No', 'Nama Bahan Baku', 'Satuan', 'Stock Awal', 'Barang Keluar', 'Stock Akhir', 'Harga Satuan (Opsional)', 'Total Nilai (Rp)'];
    const stockRows: any[] = reportRows.map(r => [
      r.no,
      r.item.namaBarang,
      r.item.satuan || 'Pcs',
      r.stockAwal,
      r.barangKeluar,
      r.stockAkhir,
      typeof r.hargaSatuan === 'number' ? `Rp ${r.hargaSatuan.toLocaleString('id-ID')}` : 'Rp 0',
      `Rp ${(r.totalNilai || 0).toLocaleString('id-ID')}`
    ]);

    // Total Row
    const totalStockAwal = reportRows.reduce((a, b) => a + b.stockAwal, 0);
    const totalStockAkhir = reportRows.reduce((a, b) => a + b.stockAkhir, 0);
    stockRows.push([
      'TOTAL',
      `Total (${reportRows.length} Bahan)`,
      '-',
      totalStockAwal,
      totalBarangKeluarVolume,
      totalStockAkhir,
      '-',
      `Rp ${(totalEstimasiNilaiStock || 0).toLocaleString('id-ID')}`
    ]);

    autoTable(doc, {
      head: [stockColumns],
      body: stockRows,
      startY: titleY + 14,
      margin: { left: 12, right: 12, top: kopCtrl.kopMarginTop, bottom: 14 },
      theme: 'grid',
      headStyles: { fillColor: [245, 245, 245], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 8, halign: 'center' },
      styles: { fontSize: 8, cellPadding: 1.5, textColor: [0, 0, 0] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        2: { halign: 'center', cellWidth: 15 },
        3: { halign: 'center', cellWidth: 18 },
        4: { halign: 'center', cellWidth: 18 },
        5: { halign: 'center', cellWidth: 18 },
        6: { halign: 'center', cellWidth: 30 },
        7: { halign: 'right', cellWidth: 30 }
      },
      didDrawPage: () => {
        kopCtrl.ensureKopOnCurrentPage();
      }
    });

    // Table 2: Laporan History Barang Masuk — SELALU mulai di halaman baru dengan Kop Resmi
    const inboundTitleY = kopCtrl.addPageWithKop() + 3;

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('LAPORAN HISTORY BARANG MASUK', 105, inboundTitleY, { align: 'center' });
    doc.setFontSize(9);
    doc.text(sppgHeaderSub.toUpperCase(), 105, inboundTitleY + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Hari & Tanggal: ${periodHariLabel}`, 105, inboundTitleY + 10, { align: 'center' });

    const inboundColumns = ['No', 'Tgl Barang Masuk', 'Nama Barang', 'Satuan', 'Jumlah Masuk', 'Harga Satuan', 'Total Nilai', 'Petugas'];
    const inboundRows: any[] = inboundMovementsInPeriod.map((m, idx) => {
      const itemPrice = typeof customPrices[m.barangId] === 'number'
        ? (customPrices[m.barangId] as number)
        : (m.hargaSatuan || 0);
      const totalRp = m.totalHarga || (m.jumlah * itemPrice);

      return [
        idx + 1,
        m.tanggal,
        m.namaBarang,
        m.satuan || 'Pcs',
        `+${m.jumlah}`,
        `Rp ${(itemPrice || 0).toLocaleString('id-ID')}`,
        `Rp ${(totalRp || 0).toLocaleString('id-ID')}`,
        m.petugas || 'Admin'
      ];
    });

    if (inboundRows.length > 0) {
      inboundRows.push([
        { content: 'TOTAL', styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'center' } },
        { content: `Total (${inboundRows.length} Transaksi)`, colSpan: 3, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: `+${totalInboundVolume}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'center' } },
        { content: '-', styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'right' } },
        { content: `Rp ${(totalInboundNilai || 0).toLocaleString('id-ID')}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'right' } },
        { content: '', styles: { fillColor: [245, 245, 245] } }
      ]);
    }

    autoTable(doc, {
      head: [inboundColumns],
      body: inboundRows.length > 0 ? inboundRows : [['-', '-', 'Tidak ada data barang masuk', '-', '-', '-', '-', '-']],
      startY: inboundTitleY + 14,
      margin: { left: 12, right: 12, top: kopCtrl.kopMarginTop, bottom: 14 },
      theme: 'grid',
      headStyles: { fillColor: [245, 245, 245], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 7.5, halign: 'center' },
      styles: { fontSize: 7.5, cellPadding: 1.5, textColor: [0, 0, 0] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 28 },
        3: { halign: 'center', cellWidth: 14 },
        4: { halign: 'center', cellWidth: 18 },
        5: { halign: 'right', cellWidth: 24 },
        6: { halign: 'right', cellWidth: 26 },
        7: { cellWidth: 22 }
      },
      didDrawPage: () => {
        kopCtrl.ensureKopOnCurrentPage();
      }
    });

    // Table 3: Laporan History Barang Keluar — SELALU mulai di halaman baru dengan Kop Resmi
    const outboundTitleY = kopCtrl.addPageWithKop() + 3;

    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('LAPORAN HISTORY BARANG KELUAR', 105, outboundTitleY, { align: 'center' });
    doc.setFontSize(9);
    doc.text(sppgHeaderSub.toUpperCase(), 105, outboundTitleY + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Hari & Tanggal: ${periodHariLabel}`, 105, outboundTitleY + 10, { align: 'center' });

    const outboundColumns = ['No', 'Tgl Barang Keluar', 'Nama Barang', 'Satuan', 'Jumlah Keluar', 'Harga Satuan', 'Total Nilai', 'Sisa Stock', 'Petugas'];
    const outboundRows: any[] = outboundMovementsInPeriod.map((m, idx) => {
      const itemPrice = typeof customPrices[m.barangId] === 'number' 
        ? (customPrices[m.barangId] as number) 
        : (m.hargaSatuan || 0);
      const totalRp = m.totalHarga || (m.jumlah * itemPrice);
      const matchedItem = barangList.find(b => b.id === m.barangId || b.kodeBarang === m.kodeBarang);
      const sisaStock = m.sisaStock !== undefined ? m.sisaStock : (matchedItem ? matchedItem.stokSekarang : '-');

      return [
        idx + 1,
        m.tanggal,
        m.namaBarang,
        m.satuan || 'Pcs',
        `-${m.jumlah}`,
        `Rp ${(itemPrice || 0).toLocaleString('id-ID')}`,
        `Rp ${(totalRp || 0).toLocaleString('id-ID')}`,
        sisaStock,
        m.petugas || 'Admin'
      ];
    });

    if (outboundRows.length > 0) {
      outboundRows.push([
        { content: 'TOTAL', styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'center' } },
        { content: `Total (${outboundRows.length} Transaksi)`, colSpan: 3, styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: `-${totalOutboundVolume}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'center' } },
        { content: '-', styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'right' } },
        { content: `Rp ${(totalOutboundNilai || 0).toLocaleString('id-ID')}`, styles: { fontStyle: 'bold', fillColor: [245, 245, 245], halign: 'right' } },
        { content: '', colSpan: 2, styles: { fillColor: [245, 245, 245] } }
      ]);
    }

    autoTable(doc, {
      head: [outboundColumns],
      body: outboundRows.length > 0 ? outboundRows : [['-', '-', 'Tidak ada data barang keluar', '-', '-', '-', '-', '-', '-']],
      startY: outboundTitleY + 14,
      margin: { left: 12, right: 12, top: kopCtrl.kopMarginTop, bottom: 14 },
      theme: 'grid',
      headStyles: { fillColor: [245, 245, 245], textColor: [0, 0, 0], fontStyle: 'bold', fontSize: 7.5, halign: 'center' },
      styles: { fontSize: 7.5, cellPadding: 1.5, textColor: [0, 0, 0] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { cellWidth: 26 },
        3: { halign: 'center', cellWidth: 14 },
        4: { halign: 'center', cellWidth: 18 },
        5: { halign: 'right', cellWidth: 22 },
        6: { halign: 'right', cellWidth: 24 },
        7: { halign: 'center', cellWidth: 16 },
        8: { cellWidth: 18 }
      },
      didDrawPage: () => {
        kopCtrl.ensureKopOnCurrentPage();
      }
    });

    const divisiList = await fetchMasterDivisiList();
    const officialSigners = resolveOfficialReportSigners(divisiList, config);

    drawOfficialThreeColumnSignaturePdf(doc, officialSigners, {
      startY: ((doc as any).lastAutoTable?.finalY || outboundTitleY + 30) + 12,
      marginLeft: 12,
      marginRight: 12,
      bottomMargin: 14,
      fontName: 'helvetica',
      fontSize: 9,
      signatureSpaceMm: 22,
      onAddPage: () => kopCtrl.ensureKopOnCurrentPage() + 2
    });

    doc.save(`Laporan_Stock_Opname_${startDate}_sd_${endDate}.pdf`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 pb-12 print:p-0 print:m-0 print:space-y-0">
      {/* 1. TOP HEADER BANNER (Screen only) */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-950/80 rounded-xl text-emerald-700 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            Cetak Laporan Stock {selectedKategori !== 'Semua Kategori' ? selectedKategori : ''}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Rekapitulasi persediaan stock awal (barang masuk + sisa stok sebelumnya / master stok), barang keluar, dan stock akhir per periode tanggal.
          </p>
        </div>

        {/* Action Export Buttons */}
        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            onClick={handleExportExcel}
            className="flex-1 md:flex-initial px-4 py-2.5 bg-[#046c4e] hover:bg-[#03523b] active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={handleExportPDF}
            className="flex-1 md:flex-initial px-4 py-2.5 bg-[#e11d48] hover:bg-[#be123c] active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export PDF
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 md:flex-initial px-4 py-2.5 bg-[#1e293b] hover:bg-[#0f172a] active:scale-95 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Cetak / Print
          </button>
        </div>
      </div>

      {/* 2. FILTER BOX SECTION (PILIH TANGGAL LAPORAN - Screen only) */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-extrabold text-xs tracking-wider uppercase">PILIH TANGGAL LAPORAN</span>
          </div>

          {/* Quick Date Range Pills */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
            {(['Hari Ini', 'Kemarin', '7 Hari', 'Bulan Ini'] as QuickRange[]).map((range) => (
              <button
                key={range}
                onClick={() => handleQuickRange(range)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  quickRange === range
                    ? 'bg-[#046c4e] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        {/* Form Inputs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Dari Tanggal */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
              DARI TANGGAL
            </label>
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setQuickRange('Custom');
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          {/* Sampai Tanggal */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
              SAMPAI TANGGAL
            </label>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setQuickRange('Custom');
                }}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          {/* Cari Nama / ID */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
              CARI NAMA / ID
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari bahan baku..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          {/* Kategori */}
          <div className="space-y-1">
            <label className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
              KATEGORI
            </label>
            <select
              value={selectedKategori}
              onChange={(e) => setSelectedKategori(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
            >
              <option value="Semua Kategori">Semua Kategori</option>
              <option value="Bahan Baku">Bahan Baku</option>
              <option value="Operasional">Operasional</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. KPI SUMMARY CARDS (Screen only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        {/* Card 1: Total Bahan Baku / Items */}
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              TOTAL BAHAN BAKU
            </span>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {totalBahanBakuCount} <span className="text-xs font-medium text-slate-400">Jenis</span>
            </div>
          </div>
          <div className="w-11 h-11 bg-blue-50 dark:bg-blue-950/60 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        {/* Card 2: Total Barang Keluar */}
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              TOTAL BARANG KELUAR
            </span>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {totalBarangKeluarVolume.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="w-11 h-11 bg-rose-50 dark:bg-rose-950/60 rounded-2xl flex items-center justify-center text-rose-600 dark:text-rose-400">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        {/* Card 3: Total Stock Akhir */}
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              TOTAL STOCK AKHIR
            </span>
            <div className="text-2xl font-black text-[#046c4e] dark:text-emerald-400 mt-1">
              {totalStockAkhirVolume.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="w-11 h-11 bg-emerald-50 dark:bg-emerald-950/60 rounded-2xl flex items-center justify-center text-[#046c4e] dark:text-emerald-400">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>

        {/* Card 4: Estimasi Nilai Stock */}
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">
              ESTIMASI NILAI STOCK
            </span>
            <div className="text-lg font-black text-[#046c4e] dark:text-emerald-400 mt-1">
              {totalEstimasiNilaiStock > 0 ? (
                `Rp ${totalEstimasiNilaiStock.toLocaleString('id-ID')}`
              ) : (
                <span className="text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                  Rp 0 <span className="text-xs font-normal text-slate-400">(Opsional)</span>
                </span>
              )}
            </div>
          </div>
          <div className="w-11 h-11 bg-emerald-50 dark:bg-emerald-950/60 rounded-2xl flex items-center justify-center text-[#046c4e] dark:text-emerald-400">
            <Coins className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 4. MAIN STOCK SUMMARY TABLE CONTAINER (Screen View) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden print:hidden">
        {/* Banner Bar Above Table */}
        <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-[#046c4e] dark:text-emerald-400 font-bold text-xs rounded-xl border border-emerald-200 dark:border-emerald-900">
              <Calendar className="w-3.5 h-3.5" />
              Periode Laporan: <span className="font-extrabold">{periodHariLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" /> Harga bersifat opsional
            </span>
            <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-950/80 text-[#046c4e] dark:text-emerald-300 text-xs font-black rounded-full">
              {totalBahanBakuCount} {selectedKategori !== 'Semua Kategori' ? selectedKategori : 'Bahan Baku'}
            </span>
          </div>
        </div>

        {/* Main Stock Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#046c4e] text-white font-black uppercase text-[11px] tracking-wider">
                <th className="py-3.5 px-4 text-center w-12">NO</th>
                <th className="py-3.5 px-4">NAMA BAHAN BAKU</th>
                <th className="py-3.5 px-4 text-center">SATUAN</th>
                <th className="py-3.5 px-4 text-center">STOCK AWAL</th>
                <th className="py-3.5 px-4 text-center">BARANG KELUAR</th>
                <th className="py-3.5 px-4 text-center">STOCK AKHIR</th>
                <th className="py-3.5 px-4 text-center">
                  HARGA SATUAN (RP)
                  <span className="block text-[9px] font-normal normal-case opacity-90">(input opsional)</span>
                </th>
                <th className="py-3.5 px-4 text-right">TOTAL NILAI STOCK</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {reportRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 italic">
                    Tidak ada data barang ditemukan sesuai filter.
                  </td>
                </tr>
              ) : (
                reportRows.map((r) => {
                  const isOps = (r.item.kategoriNama || '').toLowerCase().includes('operasional');

                  return (
                    <tr key={r.item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3.5 px-4 text-center font-mono text-slate-400 font-medium">
                        {r.no}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                          {r.item.namaBarang}
                        </div>
                        <div className="mt-0.5">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md inline-block ${
                            isOps 
                              ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300' 
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}>
                            {r.item.kategoriNama || 'Bahan Baku'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[11px] rounded-lg">
                          {r.item.satuan || 'Pcs'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center font-bold font-mono text-slate-700 dark:text-slate-300">
                        {r.stockAwal}
                      </td>

                      <td className="py-3.5 px-4 text-center font-bold font-mono text-slate-500">
                        {r.barangKeluar}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className={`px-3 py-1 font-extrabold text-xs rounded-lg inline-block shadow-2xs ${
                          r.stockAkhir <= 0
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#046c4e] text-white'
                        }`}>
                          {r.stockAkhir}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus-within:ring-2 focus-within:ring-emerald-500/30 max-w-[160px] mx-auto">
                          <span className="text-xs font-bold text-slate-400">Rp</span>
                          <input
                            type="text"
                            placeholder="Opsional"
                            value={r.hargaSatuan === '' ? '' : r.hargaSatuan.toLocaleString('id-ID')}
                            onChange={(e) => handlePriceChange(r.item.id, e.target.value)}
                            className="w-full bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none placeholder:text-slate-400/60"
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 dark:text-slate-100 font-mono">
                        Rp {(r.totalNilai || 0).toLocaleString('id-ID')}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 dark:bg-slate-800/90 font-extrabold text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
                <td colSpan={3} className="py-3.5 px-4 text-right uppercase text-xs tracking-wider">
                  TOTAL REKAPITULASI PERSEDIAN:
                </td>
                <td className="py-3.5 px-4 text-center font-mono">
                  {reportRows.reduce((acc, r) => acc + r.stockAwal, 0)}
                </td>
                <td className="py-3.5 px-4 text-center font-mono text-rose-600 dark:text-rose-400">
                  {totalBarangKeluarVolume}
                </td>
                <td className="py-3.5 px-4 text-center font-mono text-[#046c4e] dark:text-emerald-400 text-sm">
                  {totalStockAkhirVolume}
                </td>
                <td className="py-3.5 px-4 text-center text-xs text-slate-400 font-normal">
                  -
                </td>
                <td className="py-3.5 px-4 text-right text-emerald-700 dark:text-emerald-400 font-mono text-sm">
                  Rp {(totalEstimasiNilaiStock || 0).toLocaleString('id-ID')}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* 5. SECOND TABLE: LAPORAN HISTORY BARANG KELUAR (Screen View) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden print:hidden space-y-0">
        {/* Section Header */}
        <div className="p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 bg-rose-500/20 border border-rose-400/30 text-rose-300 text-[10px] font-extrabold uppercase rounded-full">
                Audit Outbound History
              </span>
              <span className="text-xs text-slate-300">
                Periode: {periodHariLabel}
              </span>
            </div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <ArrowUpRight className="w-5 h-5 text-rose-400" />
              Laporan History Barang Keluar
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Rincian transaksi pengeluaran barang dan distribusi yang mengacu pada history barang keluar.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-1.5 bg-slate-800/80 border border-slate-700 rounded-xl text-right">
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Total Transaksi</span>
              <span className="text-sm font-black text-white">{totalOutboundTransCount} Tx</span>
            </div>
            <div className="px-3.5 py-1.5 bg-slate-800/80 border border-slate-700 rounded-xl text-right">
              <span className="text-[10px] text-slate-400 block uppercase font-bold">Total Volume</span>
              <span className="text-sm font-black text-rose-400">-{totalOutboundVolume} Pcs/Kg</span>
            </div>
          </div>
        </div>

        {/* History Barang Keluar Table (Requested Exact 9 Columns) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-slate-200 font-extrabold uppercase text-[11px] tracking-wider border-b border-slate-700">
                <th className="py-3.5 px-4 text-center w-12">NO</th>
                <th className="py-3.5 px-4">TANGGAL & JAM</th>
                <th className="py-3.5 px-4">NAMA BARANG</th>
                <th className="py-3.5 px-4 text-center">SATUAN</th>
                <th className="py-3.5 px-4 text-center">JUMLAH KELUAR</th>
                <th className="py-3.5 px-4 text-right">HARGA SATUAN</th>
                <th className="py-3.5 px-4 text-right">TOTAL NILAI</th>
                <th className="py-3.5 px-4 text-center">SISA STOCK</th>
                <th className="py-3.5 px-4">PETUGAS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {outboundMovementsInPeriod.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 italic">
                    Tidak ada riwayat barang keluar ditemukan dalam periode tanggal {periodHariLabel}.
                  </td>
                </tr>
              ) : (
                outboundMovementsInPeriod.map((m, idx) => {
                  const itemPrice = typeof customPrices[m.barangId] === 'number' 
                    ? (customPrices[m.barangId] as number) 
                    : (m.hargaSatuan || 0);
                  const totalRp = m.totalHarga || (m.jumlah * itemPrice);
                  const matchedItem = barangList.find(b => b.id === m.barangId || b.kodeBarang === m.kodeBarang);
                  const sisaStock = m.sisaStock !== undefined ? m.sisaStock : (matchedItem ? matchedItem.stokSekarang : '-');

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3.5 px-4 text-center font-mono text-slate-400 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {m.tanggal}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {m.namaBarang}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {m.kodeBarang}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium">
                        {m.satuan || 'Pcs'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-extrabold text-xs rounded-lg inline-block font-mono">
                          -{m.jumlah}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-600 dark:text-slate-400">
                        Rp {(itemPrice || 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        Rp {(totalRp || 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-[#046c4e] dark:text-emerald-400 font-bold text-xs rounded-lg inline-block font-mono">
                          {sisaStock}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-medium">
                        {m.petugas || 'Admin'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {outboundMovementsInPeriod.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 dark:bg-slate-800/90 font-extrabold text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
                  <td colSpan={4} className="py-3.5 px-4 text-right uppercase text-xs tracking-wider">
                    TOTAL TRANSAKSI KELUAR ({periodHariLabel}):
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono text-rose-600 dark:text-rose-400 text-sm">
                    -{totalOutboundVolume}
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs text-slate-400">
                    -
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-slate-900 dark:text-white text-sm">
                    Rp {(totalOutboundNilai || 0).toLocaleString('id-ID')}
                  </td>
                  <td className="py-3.5 px-4"></td>
                  <td className="py-3.5 px-4"></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* 5B. THIRD TABLE: LAPORAN HISTORY BARANG MASUK (Screen View) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden print:hidden space-y-0">
        <div className="p-5 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 bg-emerald-400/20 border border-emerald-300/30 text-emerald-200 text-[10px] font-extrabold uppercase rounded-md">
                Audit Inbound History
              </span>
              <span className="text-xs text-emerald-100">
                Periode: {periodHariLabel}
              </span>
            </div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Boxes className="w-5 h-5 text-emerald-300" />
              Laporan History Barang Masuk
            </h2>
            <p className="text-xs text-emerald-100/80 mt-0.5">
              Rincian penerimaan barang masuk gudang sesuai tanggal barang masuk yang tercatat.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3.5 py-1.5 bg-emerald-950/60 border border-emerald-700 rounded-xl text-right">
              <span className="text-[10px] text-emerald-200 block uppercase font-bold">Total Transaksi</span>
              <span className="text-sm font-black text-white tabular-nums">{totalInboundTransCount} Tx</span>
            </div>
            <div className="px-3.5 py-1.5 bg-emerald-950/60 border border-emerald-700 rounded-xl text-right">
              <span className="text-[10px] text-emerald-200 block uppercase font-bold">Total Volume</span>
              <span className="text-sm font-black text-emerald-300 tabular-nums">+{totalInboundVolume} Pcs/Kg</span>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-800 text-slate-200 font-extrabold uppercase text-[11px] tracking-wider border-b border-slate-700">
                <th className="py-3.5 px-4 text-center w-12">NO</th>
                <th className="py-3.5 px-4">TGL BARANG MASUK</th>
                <th className="py-3.5 px-4">NAMA BARANG</th>
                <th className="py-3.5 px-4 text-center">SATUAN</th>
                <th className="py-3.5 px-4 text-center">JUMLAH MASUK</th>
                <th className="py-3.5 px-4 text-right">HARGA SATUAN</th>
                <th className="py-3.5 px-4 text-right">TOTAL NILAI</th>
                <th className="py-3.5 px-4">SUPPLIER / CATATAN</th>
                <th className="py-3.5 px-4">PETUGAS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {inboundMovementsInPeriod.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 italic">
                    Tidak ada riwayat barang masuk ditemukan dalam periode tanggal {periodHariLabel}.
                  </td>
                </tr>
              ) : (
                inboundMovementsInPeriod.map((m, idx) => {
                  const itemPrice = typeof customPrices[m.barangId] === 'number'
                    ? (customPrices[m.barangId] as number)
                    : (m.hargaSatuan || 0);
                  const totalRp = m.totalHarga || (m.jumlah * itemPrice);

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                      <td className="py-3.5 px-4 text-center font-mono text-slate-400 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {m.tanggal}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {m.namaBarang}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {m.kodeBarang}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium">
                        {m.satuan || 'Pcs'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs rounded-lg inline-block font-mono">
                          +{m.jumlah}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-600 dark:text-slate-400">
                        Rp {(itemPrice || 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        Rp {(totalRp || 0).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400">
                        {m.sumberSupplier || m.keterangan || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-medium">
                        {m.petugas || 'Admin'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {inboundMovementsInPeriod.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 dark:bg-slate-800/90 font-extrabold text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
                  <td colSpan={4} className="py-3.5 px-4 text-right uppercase text-xs tracking-wider">
                    TOTAL TRANSAKSI MASUK ({periodHariLabel}):
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                    +{totalInboundVolume}
                  </td>
                  <td className="py-3.5 px-4 text-right text-xs text-slate-400">-</td>
                  <td className="py-3.5 px-4 text-right font-mono text-slate-900 dark:text-white text-sm">
                    Rp {(totalInboundNilai || 0).toLocaleString('id-ID')}
                  </td>
                  <td className="py-3.5 px-4" colSpan={2}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 6. OFFICIAL PRINT DOCUMENT CONTAINER (Rendered only when window.print())   */}
      {/*    Setiap judul laporan berada di halaman baru beserta Kop Resmi         */}
      {/* ========================================================================= */}
      <div className="hidden print:block text-slate-900 bg-white p-2 font-sans">
        {/* HALAMAN 1: LAPORAN STOCK OPNAME BAHAN BAKU */}
        <PrintableReportShell
          kop={
            <GlobalReportHeader
              documentTypeId="stock-laporan"
              title="LAPORAN STOCK OPNAME BAHAN BAKU"
              subTitle={
                selectedKategori !== 'Semua Kategori'
                  ? `Rekapitulasi Persediaan Kategori ${selectedKategori}`
                  : 'Rekapitulasi Persediaan Stock Awal, Barang Keluar, & Stock Akhir'
              }
              documentDate={periodHariLabel}
              metadata={[
                { label: 'Hari & Tanggal', value: periodHariLabel },
                { label: 'Rentang Tanggal', value: startDate === endDate ? startDate : `${startDate} s/d ${endDate}` },
                { label: 'Kategori', value: selectedKategori },
                { label: 'Total Bahan', value: `${reportRows.length} Jenis` }
              ]}
            />
          }
        >
          <table className="w-full border-collapse border border-slate-900 text-[11px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-900 font-bold text-center">
                <th className="border border-slate-900 p-1.5 w-8">No</th>
                <th className="border border-slate-900 p-1.5 text-left">Nama Bahan Baku</th>
                <th className="border border-slate-900 p-1.5 w-14">Satuan</th>
                <th className="border border-slate-900 p-1.5 w-16">Stock Awal</th>
                <th className="border border-slate-900 p-1.5 w-16">Barang Keluar</th>
                <th className="border border-slate-900 p-1.5 w-16">Stock Akhir</th>
                <th className="border border-slate-900 p-1.5 w-28">Harga Satuan (Opsional)</th>
                <th className="border border-slate-900 p-1.5 w-28">Total Nilai (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {reportRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="border border-slate-900 p-3 text-center italic">
                    Tidak ada data persediaan pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                reportRows.map((r) => (
                  <tr key={r.item.id} className="border-b border-slate-800">
                    <td className="border border-slate-900 p-1.5 text-center font-mono">{r.no}</td>
                    <td className="border border-slate-900 p-1.5 font-bold">{r.item.namaBarang}</td>
                    <td className="border border-slate-900 p-1.5 text-center">{r.item.satuan || 'Pcs'}</td>
                    <td className="border border-slate-900 p-1.5 text-center font-mono">{r.stockAwal}</td>
                    <td className="border border-slate-900 p-1.5 text-center font-mono">{r.barangKeluar}</td>
                    <td className="border border-slate-900 p-1.5 text-center font-mono font-bold">{r.stockAkhir}</td>
                    <td className="border border-slate-900 p-1.5 text-center font-mono">
                      Rp {((typeof r.hargaSatuan === 'number' ? r.hargaSatuan : 0) || 0).toLocaleString('id-ID')}
                    </td>
                    <td className="border border-slate-900 p-1.5 text-right font-mono">
                      Rp {(r.totalNilai || 0).toLocaleString('id-ID')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="font-extrabold bg-slate-100 border-t-2 border-slate-900">
                <td className="border border-slate-900 p-1.5 text-center">TOTAL</td>
                <td className="border border-slate-900 p-1.5">Total ({reportRows.length} Bahan)</td>
                <td className="border border-slate-900 p-1.5 text-center">-</td>
                <td className="border border-slate-900 p-1.5 text-center font-mono">{reportRows.reduce((a, b) => a + b.stockAwal, 0)}</td>
                <td className="border border-slate-900 p-1.5 text-center font-mono">{totalBarangKeluarVolume}</td>
                <td className="border border-slate-900 p-1.5 text-center font-mono">{totalStockAkhirVolume}</td>
                <td className="border border-slate-900 p-1.5 text-center">-</td>
                <td className="border border-slate-900 p-1.5 text-right font-mono">
                  Rp {(totalEstimasiNilaiStock || 0).toLocaleString('id-ID')}
                </td>
              </tr>
            </tfoot>
          </table>
        </PrintableReportShell>

        {/* HALAMAN BARU 2: LAPORAN HISTORY BARANG MASUK */}
        <div className="page-break-before-always">
          <PrintableReportShell
            kop={
              <GlobalReportHeader
                documentTypeId="stock-laporan"
                title="LAPORAN HISTORY BARANG MASUK"
                subTitle="Rincian Transaksi Penerimaan & Penambahan Stok Gudang"
                documentDate={periodHariLabel}
                metadata={[
                  { label: 'Hari & Tanggal', value: periodHariLabel },
                  { label: 'Rentang Tanggal', value: startDate === endDate ? startDate : `${startDate} s/d ${endDate}` },
                  { label: 'Total Transaksi', value: `${totalInboundTransCount} Tx` },
                  { label: 'Total Nilai Masuk', value: `Rp ${(totalInboundNilai || 0).toLocaleString('id-ID')}` }
                ]}
              />
            }
          >
            <table className="w-full border-collapse border border-slate-900 text-[10px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-900 font-bold text-center">
                  <th className="border border-slate-900 p-1 w-6">No</th>
                  <th className="border border-slate-900 p-1 w-24">Tgl Barang Masuk</th>
                  <th className="border border-slate-900 p-1 text-left">Nama Barang</th>
                  <th className="border border-slate-900 p-1 w-12">Satuan</th>
                  <th className="border border-slate-900 p-1 w-16">Jumlah Masuk</th>
                  <th className="border border-slate-900 p-1 w-20">Harga Satuan</th>
                  <th className="border border-slate-900 p-1 w-22">Total Nilai</th>
                  <th className="border border-slate-900 p-1 w-24">Supplier / Catatan</th>
                  <th className="border border-slate-900 p-1 w-16">Petugas</th>
                </tr>
              </thead>
              <tbody>
                {inboundMovementsInPeriod.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="border border-slate-900 p-2 text-center italic">
                      Tidak ada data barang masuk
                    </td>
                  </tr>
                ) : (
                  inboundMovementsInPeriod.map((m, idx) => {
                    const itemPrice = typeof customPrices[m.barangId] === 'number'
                      ? (customPrices[m.barangId] as number)
                      : (m.hargaSatuan || 0);
                    const totalRp = m.totalHarga || (m.jumlah * itemPrice);

                    return (
                      <tr key={m.id} className="border-b border-slate-800">
                        <td className="border border-slate-900 p-1 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-900 p-1 font-mono text-[9px] tabular-nums">{m.tanggal}</td>
                        <td className="border border-slate-900 p-1 font-bold">{m.namaBarang}</td>
                        <td className="border border-slate-900 p-1 text-center">{m.satuan || 'Pcs'}</td>
                        <td className="border border-slate-900 p-1 text-center font-mono font-bold">+{m.jumlah}</td>
                        <td className="border border-slate-900 p-1 text-right font-mono">
                          Rp {(itemPrice || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="border border-slate-900 p-1 text-right font-mono font-bold">
                          Rp {(totalRp || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="border border-slate-900 p-1">{m.sumberSupplier || m.keterangan || '-'}</td>
                        <td className="border border-slate-900 p-1 text-center">{m.petugas || 'Admin'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {inboundMovementsInPeriod.length > 0 && (
                <tfoot>
                  <tr className="font-extrabold bg-slate-100 border-t-2 border-slate-900">
                    <td className="border border-slate-900 p-1 text-center">TOTAL</td>
                    <td colSpan={3} className="border border-slate-900 p-1">Total ({totalInboundTransCount} Transaksi)</td>
                    <td className="border border-slate-900 p-1 text-center font-mono">+{totalInboundVolume}</td>
                    <td className="border border-slate-900 p-1 text-center">-</td>
                    <td className="border border-slate-900 p-1 text-right font-mono">
                      Rp {(totalInboundNilai || 0).toLocaleString('id-ID')}
                    </td>
                    <td colSpan={2} className="border border-slate-900 p-1"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </PrintableReportShell>
        </div>

        {/* HALAMAN BARU 3: LAPORAN HISTORY BARANG KELUAR */}
        <div className="page-break-before-always">
          <PrintableReportShell
            kop={
              <GlobalReportHeader
                documentTypeId="stock-laporan"
                title="LAPORAN HISTORY BARANG KELUAR"
                subTitle="Rincian Transaksi Pengeluaran & Pemakaian Persediaan Gudang"
                documentDate={periodHariLabel}
                metadata={[
                  { label: 'Hari & Tanggal', value: periodHariLabel },
                  { label: 'Rentang Tanggal', value: startDate === endDate ? startDate : `${startDate} s/d ${endDate}` },
                  { label: 'Total Transaksi', value: `${totalOutboundTransCount} Tx` },
                  { label: 'Total Nilai Keluar', value: `Rp ${(totalOutboundNilai || 0).toLocaleString('id-ID')}` }
                ]}
              />
            }
          >
            <div className="space-y-4">
              <table className="w-full border-collapse border border-slate-900 text-[10px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-900 font-bold text-center">
                    <th className="border border-slate-900 p-1 w-6">No</th>
                    <th className="border border-slate-900 p-1 w-24">Tgl Barang Keluar</th>
                    <th className="border border-slate-900 p-1 text-left">Nama Barang</th>
                    <th className="border border-slate-900 p-1 w-12">Satuan</th>
                    <th className="border border-slate-900 p-1 w-16">Jumlah Keluar</th>
                    <th className="border border-slate-900 p-1 w-20">Harga Satuan</th>
                    <th className="border border-slate-900 p-1 w-22">Total Nilai</th>
                    <th className="border border-slate-900 p-1 w-14">Sisa Stock</th>
                    <th className="border border-slate-900 p-1 w-16">Petugas</th>
                  </tr>
                </thead>
                <tbody>
                  {outboundMovementsInPeriod.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="border border-slate-900 p-2 text-center italic">
                        Tidak ada data barang keluar
                      </td>
                    </tr>
                  ) : (
                    outboundMovementsInPeriod.map((m, idx) => {
                      const itemPrice = typeof customPrices[m.barangId] === 'number' 
                        ? (customPrices[m.barangId] as number) 
                        : (m.hargaSatuan || 0);
                      const totalRp = m.totalHarga || (m.jumlah * itemPrice);
                      const matchedItem = barangList.find(b => b.id === m.barangId || b.kodeBarang === m.kodeBarang);
                      const sisaStock = m.sisaStock !== undefined ? m.sisaStock : (matchedItem ? matchedItem.stokSekarang : '-');

                      return (
                        <tr key={m.id} className="border-b border-slate-800">
                          <td className="border border-slate-900 p-1 text-center font-mono">{idx + 1}</td>
                          <td className="border border-slate-900 p-1 font-mono text-[9px] tabular-nums">{m.tanggal}</td>
                          <td className="border border-slate-900 p-1 font-bold">{m.namaBarang}</td>
                          <td className="border border-slate-900 p-1 text-center">{m.satuan || 'Pcs'}</td>
                          <td className="border border-slate-900 p-1 text-center font-mono font-bold">-{m.jumlah}</td>
                          <td className="border border-slate-900 p-1 text-right font-mono">
                            Rp {(itemPrice || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="border border-slate-900 p-1 text-right font-mono font-bold">
                            Rp {(totalRp || 0).toLocaleString('id-ID')}
                          </td>
                          <td className="border border-slate-900 p-1 text-center font-mono font-bold">{sisaStock}</td>
                          <td className="border border-slate-900 p-1 text-center">{m.petugas || 'Admin'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {outboundMovementsInPeriod.length > 0 && (
                  <tfoot>
                    <tr className="font-extrabold bg-slate-100 border-t-2 border-slate-900">
                      <td className="border border-slate-900 p-1 text-center">TOTAL</td>
                      <td colSpan={3} className="border border-slate-900 p-1">Total ({totalOutboundTransCount} Transaksi)</td>
                      <td className="border border-slate-900 p-1 text-center font-mono">-{totalOutboundVolume}</td>
                      <td className="border border-slate-900 p-1 text-center">-</td>
                      <td className="border border-slate-900 p-1 text-right font-mono">
                        Rp {(totalOutboundNilai || 0).toLocaleString('id-ID')}
                      </td>
                      <td colSpan={2} className="border border-slate-900 p-1"></td>
                    </tr>
                  </tfoot>
                )}
              </table>

              {/* Legalisasi / Mengetahui Section dari Master Template Dokumen */}
              <DocumentSignatures documentTypeId="stock-laporan" />
              <GlobalReportFooter documentTypeId="stock-laporan" />
            </div>
          </PrintableReportShell>
        </div>
      </div>
    </div>
  );
};
