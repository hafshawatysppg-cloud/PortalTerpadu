import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Info,
  Trash2,
} from 'lucide-react';
import { MasterBahanPangan } from '../../types';
import { useAuth } from '../../context/AuthContext';

export const MAX_BULK_EXCEL_ROWS = 1000;

export function downloadMasterBahanTemplate(): void {
  const rows = [
    ['Nama Barang', 'Satuan'],
    ['Beras Medium', 'Kg'],
    ['Telur Ayam Ras', 'Kg'],
    ['Tempe Kedelai', 'Papan'],
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 36 }, { wch: 18 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Master Bahan');
  XLSX.writeFile(workbook, 'Template_Master_Bahan_Pangan_SPPG.xlsx');
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeLookupKey(value: unknown): string {
  return normalizeText(value).toLowerCase();
}

const NAMA_BARANG_ALIASES = new Set([
  'nama barang',
  'nama_barang',
  'namabarang',
  'nama bahan',
  'nama_bahan',
  'namabahan',
  'nama bahan pangan',
  'komoditas',
  'barang',
  'bahan baku',
]);

const SATUAN_ALIASES = new Set([
  'satuan',
  'satuan pembelian',
  'satuan_pembelian',
  'satuan beli',
  'unit',
  'uom',
]);

interface ParsedExcelRow {
  rowNumber: number;
  namaBarang: string;
  satuan: string;
  satuanDefaulted: boolean;
  status: 'new' | 'existing' | 'duplicate_in_file';
  existingSatuan?: string;
}

interface ParseSummary {
  fileName: string;
  sheetName: string;
  totalNonEmptyRows: number;
  emptyRowsIgnored: number;
  rows: ParsedExcelRow[];
  newCount: number;
  existingCount: number;
  inFileDuplicateCount: number;
  exceedsLimit: boolean;
}

export interface BulkUploadResultSummary {
  inserted: number;
  updated: number;
  skipped: number;
  totalReceived: number;
}

interface BulkMasterBahanModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingMasterBahan: MasterBahanPangan[];
  onUploadSuccess: (updatedList: MasterBahanPangan[], summary: BulkUploadResultSummary) => void;
}

export const BulkMasterBahanModal: React.FC<BulkMasterBahanModalProps> = ({
  isOpen,
  onClose,
  existingMasterBahan,
  onUploadSuccess,
}) => {
  const { token } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [parseSummary, setParseSummary] = useState<ParseSummary | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'new' | 'duplicate'>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const existingMap = useMemo(() => {
    const map = new Map<string, MasterBahanPangan>();
    for (const item of existingMasterBahan) {
      const key = normalizeLookupKey(item.namaBahan);
      if (key && !map.has(key)) {
        map.set(key, item);
      }
    }
    return map;
  }, [existingMasterBahan]);

  const resetFileState = () => {
    setParseSummary(null);
    setParseError(null);
    setUploadError(null);
    setUploadProgress(0);
    setPreviewFilter('all');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (isUploading) return;
    resetFileState();
    onClose();
  };

  const parseWorkbookFile = async (file: File) => {
    setParseError(null);
    setUploadError(null);
    setUploadProgress(0);

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) {
      setParseSummary(null);
      setParseError('Format file harus berupa Excel (.xlsx atau .xls).');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseSummary(null);
        setParseError('File Excel tidak memiliki sheet yang dapat dibaca.');
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        raw: false,
      });

      if (!Array.isArray(matrix) || matrix.length === 0) {
        setParseSummary(null);
        setParseError('Sheet pertama pada file Excel masih kosong.');
        return;
      }

      // Locate header row flexibly within the first 5 non-empty rows
      let headerRowIndex = -1;
      let namaColIdx = -1;
      let satuanColIdx = -1;

      const maxScan = Math.min(matrix.length, 6);
      for (let r = 0; r < maxScan; r++) {
        const row = Array.isArray(matrix[r]) ? matrix[r] : [];
        let foundNama = -1;
        let foundSatuan = -1;
        row.forEach((cell, cIdx) => {
          const norm = normalizeLookupKey(cell);
          if (!norm) return;
          if (foundNama === -1 && NAMA_BARANG_ALIASES.has(norm)) {
            foundNama = cIdx;
          } else if (foundSatuan === -1 && SATUAN_ALIASES.has(norm)) {
            foundSatuan = cIdx;
          }
        });
        if (foundNama !== -1) {
          headerRowIndex = r;
          namaColIdx = foundNama;
          satuanColIdx = foundSatuan !== -1 ? foundSatuan : foundNama === 0 ? 1 : 0;
          break;
        }
      }

      if (headerRowIndex === -1 || namaColIdx === -1) {
        setParseSummary(null);
        setParseError(
          'Header kolom "Nama Barang" tidak ditemukan pada baris awal sheet pertama. Gunakan template Excel (.xlsx) agar struktur kolom sesuai.'
        );
        return;
      }

      const dataRows = matrix.slice(headerRowIndex + 1);
      let emptyRowsIgnored = 0;
      const nonEmptyParsed: Array<{ rowNumber: number; namaBarang: string; satuan: string; satuanDefaulted: boolean }> = [];

      for (let i = 0; i < dataRows.length; i++) {
        const rawRow = Array.isArray(dataRows[i]) ? dataRows[i] : [];
        const hasAnyValue = rawRow.some((cell) => normalizeText(cell).length > 0);
        if (!hasAnyValue) {
          emptyRowsIgnored += 1;
          continue;
        }

        const namaBarang = normalizeText(rawRow[namaColIdx]);
        if (!namaBarang) {
          emptyRowsIgnored += 1;
          continue;
        }

        const rawSatuan = satuanColIdx >= 0 ? normalizeText(rawRow[satuanColIdx]) : '';
        const satuanDefaulted = rawSatuan.length === 0;
        const satuan = satuanDefaulted ? 'Kg' : rawSatuan;

        nonEmptyParsed.push({
          rowNumber: headerRowIndex + 2 + i,
          namaBarang,
          satuan,
          satuanDefaulted,
        });
      }

      if (nonEmptyParsed.length === 0) {
        setParseSummary(null);
        setParseError('Tidak ditemukan baris data yang terisi di bawah header "Nama Barang" dan "Satuan".');
        return;
      }

      const exceedsLimit = nonEmptyParsed.length > MAX_BULK_EXCEL_ROWS;
      const seenInFile = new Set<string>();
      const finalRows: ParsedExcelRow[] = [];
      let newCount = 0;
      let existingCount = 0;
      let inFileDuplicateCount = 0;

      for (const item of nonEmptyParsed) {
        const key = normalizeLookupKey(item.namaBarang);
        if (seenInFile.has(key)) {
          inFileDuplicateCount += 1;
          finalRows.push({
            ...item,
            status: 'duplicate_in_file',
          });
          continue;
        }
        seenInFile.add(key);

        const existingMatch = existingMap.get(key);
        if (existingMatch) {
          existingCount += 1;
          finalRows.push({
            ...item,
            status: 'existing',
            existingSatuan: existingMatch.satuanPembelian,
          });
        } else {
          newCount += 1;
          finalRows.push({
            ...item,
            status: 'new',
          });
        }
      }

      setParseSummary({
        fileName: file.name,
        sheetName: firstSheetName,
        totalNonEmptyRows: nonEmptyParsed.length,
        emptyRowsIgnored,
        rows: finalRows,
        newCount,
        existingCount,
        inFileDuplicateCount,
        exceedsLimit,
      });
    } catch (err: any) {
      setParseSummary(null);
      setParseError(
        err?.message ? `Gagal membaca file Excel: ${err.message}` : 'Gagal membaca file Excel. Pastikan file tidak rusak atau terproteksi password.'
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void parseWorkbookFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void parseWorkbookFile(file);
    }
  };

  const filteredPreviewRows = useMemo(() => {
    if (!parseSummary) return [];
    if (previewFilter === 'new') {
      return parseSummary.rows.filter((r) => r.status === 'new');
    }
    if (previewFilter === 'duplicate') {
      return parseSummary.rows.filter((r) => r.status !== 'new');
    }
    return parseSummary.rows;
  }, [parseSummary, previewFilter]);

  const actionableCount = useMemo(() => {
    if (!parseSummary || parseSummary.exceedsLimit) return 0;
    return duplicateMode === 'update'
      ? parseSummary.newCount + parseSummary.existingCount
      : parseSummary.newCount;
  }, [parseSummary, duplicateMode]);

  const handleConfirmUpload = async () => {
    if (!parseSummary || parseSummary.exceedsLimit || isUploading) return;

    const payloadItems = parseSummary.rows
      .filter((r) => r.status !== 'duplicate_in_file')
      .map((r) => ({
        nama_barang: r.namaBarang,
        satuan: r.satuan,
      }));

    if (payloadItems.length === 0) {
      setUploadError('Tidak ada data valid untuk diunggah.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(25);

    const progressTimer = window.setInterval(() => {
      setUploadProgress((prev) => (prev < 88 ? prev + 9 : prev));
    }, 180);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/master-bahan/bulk', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          duplicateMode,
          items: payloadItems,
        }),
      });

      const data = await res.json();
      window.clearInterval(progressTimer);

      if (!res.ok || !data?.success) {
        setUploadProgress(0);
        setUploadError(data?.message || `Gagal menyimpan data massal (HTTP ${res.status}).`);
        return;
      }

      setUploadProgress(100);
      const summary: BulkUploadResultSummary = {
        inserted: Number(data.inserted ?? data.summary?.inserted ?? 0),
        updated: Number(data.updated ?? data.summary?.updated ?? 0),
        skipped: Number(data.skipped ?? data.summary?.skipped ?? 0),
        totalReceived: Number(data.summary?.totalReceived ?? payloadItems.length),
      };

      const updatedList: MasterBahanPangan[] = Array.isArray(data.data)
        ? data.data
        : existingMasterBahan;

      onUploadSuccess(updatedList, summary);
      resetFileState();
      onClose();
    } catch (err: any) {
      window.clearInterval(progressTimer);
      setUploadProgress(0);
      setUploadError(err?.message || 'Terjadi kesalahan jaringan saat mengunggah data.');
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Upload Massal Master Bahan Pangan (Excel)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mendukung hingga 1.000 baris sekaligus dengan kolom <span className="font-semibold text-slate-700 dark:text-slate-200">Nama Barang</span> dan <span className="font-semibold text-slate-700 dark:text-slate-200">Satuan</span>.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isUploading}
            aria-label="Tutup modal upload massal"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Step 1: Template Download & Upload Zone */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-start gap-2.5 text-xs">
              <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Format Kolom Sheet Pertama: Nama Barang & Satuan
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Unduh template siap pakai agar header dan contoh isian langsung sesuai standar sistem.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={downloadMasterBahanTemplate}
              className="min-h-[40px] px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Unduh Template Excel (.xlsx)</span>
            </button>
          </div>

          {/* File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isUploading && fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                : 'border-slate-300 dark:border-slate-700 hover:border-emerald-400 bg-slate-50/50 dark:bg-slate-900/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleFileChange}
              disabled={isUploading}
              className="hidden"
            />
            <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-2.5">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
              {parseSummary ? parseSummary.fileName : 'Pilih atau seret file Excel (.xlsx / .xls) di sini'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Maksimal {MAX_BULK_EXCEL_ROWS.toLocaleString('id-ID')} baris data per unggahan · Baris kosong otomatis diabaikan
            </p>
            {parseSummary && !isUploading && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  resetFileState();
                }}
                className="mt-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-rose-600 text-[11px] font-semibold cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Ganti / Bersihkan File</span>
              </button>
            )}
          </div>

          {/* Parse or Upload Errors */}
          {(parseError || uploadError) && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{parseError || uploadError}</div>
            </div>
          )}

          {/* Parsed Summary & Preview */}
          {parseSummary && (
            <div className="space-y-4">
              {parseSummary.exceedsLimit && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      Melebihi Batas Maksimal ({parseSummary.totalNonEmptyRows.toLocaleString('id-ID')} / 1.000 baris)
                    </div>
                    <p className="mt-0.5">
                      Sistem membatasi maksimal 1.000 baris data per sekali unggah. Silakan bagi file Excel Anda menjadi beberapa bagian terlebih dahulu.
                    </p>
                  </div>
                </div>
              )}

              {/* Summary Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Total Baris Valid</span>
                  <span className="text-base font-black text-slate-900 dark:text-slate-100 tabular-nums">
                    {parseSummary.totalNonEmptyRows.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">Barang Baru</span>
                  <span className="text-base font-black text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {parseSummary.newCount.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 block">Sudah Ada / Duplikat</span>
                  <span className="text-base font-black text-amber-900 dark:text-amber-200 tabular-nums">
                    {(parseSummary.existingCount + parseSummary.inFileDuplicateCount).toLocaleString('id-ID')}
                  </span>
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 block tabular-nums">
                    {parseSummary.existingCount} di master · {parseSummary.inFileDuplicateCount} di file
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Kosong Diabaikan</span>
                  <span className="text-base font-black text-slate-700 dark:text-slate-300 tabular-nums">
                    {parseSummary.emptyRowsIgnored.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              {/* Duplicate Handling Selector */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Penanganan jika Nama Barang sudah terdaftar di Master Bahan Pangan:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                      duplicateMode === 'skip'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-slate-900 dark:text-slate-100'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="duplicateMode"
                      value="skip"
                      checked={duplicateMode === 'skip'}
                      onChange={() => setDuplicateMode('skip')}
                      disabled={isUploading}
                      className="mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold">Lewati yang sudah ada (Skip Duplikat)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Hanya menambahkan barang baru; satuan barang lama tidak diubah.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                      duplicateMode === 'update'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-slate-900 dark:text-slate-100'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="duplicateMode"
                      value="update"
                      checked={duplicateMode === 'update'}
                      onChange={() => setDuplicateMode('update')}
                      disabled={isUploading}
                      className="mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold">Perbarui Satuannya (Update)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Menambahkan barang baru sekaligus memperbarui satuan barang yang sudah ada.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Preview Table Filter & Table */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Pratinjau Data ({filteredPreviewRows.length.toLocaleString('id-ID')} baris)
                    <span className="font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                      · Sheet: {parseSummary.sheetName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        previewFilter === 'all'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Semua ({parseSummary.rows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('new')}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        previewFilter === 'new'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Baru ({parseSummary.newCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFilter('duplicate')}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        previewFilter === 'duplicate'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Duplikat ({parseSummary.existingCount + parseSummary.inFileDuplicateCount})
                    </button>
                  </div>
                </div>

                <div className="max-h-[38vh] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse bg-white dark:bg-slate-900">
                    <thead className="sticky top-0 z-10 bg-slate-800 text-white dark:bg-slate-950">
                      <tr>
                        <th className="py-2 px-3 font-bold w-16 text-center border-r border-slate-700">Baris</th>
                        <th className="py-2 px-3 font-bold border-r border-slate-700">Nama Barang</th>
                        <th className="py-2 px-3 font-bold w-28 text-center border-r border-slate-700">Satuan</th>
                        <th className="py-2 px-3 font-bold w-44 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {filteredPreviewRows.slice(0, 1000).map((row, idx) => (
                        <tr key={`${row.rowNumber}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-1.5 px-3 text-center text-slate-500 tabular-nums border-r border-slate-200 dark:border-slate-800">
                            {row.rowNumber}
                          </td>
                          <td className="py-1.5 px-3 font-semibold text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800">
                            {row.namaBarang}
                          </td>
                          <td className="py-1.5 px-3 text-center font-medium text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800">
                            <span>{row.satuan}</span>
                            {row.satuanDefaulted && (
                              <span className="block text-[9px] text-slate-400">Default</span>
                            )}
                          </td>
                          <td className="py-1.5 px-3 text-center">
                            {row.status === 'new' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Baru (Disimpan)
                              </span>
                            ) : row.status === 'duplicate_in_file' ? (
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Duplikat di Excel (Dilewati)
                              </span>
                            ) : duplicateMode === 'update' ? (
                              <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                                Perbarui Satuan ({row.existingSatuan || '-'} → {row.satuan})
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                                Sudah Ada (Dilewati)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Upload Progress Indicator */}
          {isUploading && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan data Master Bahan Pangan ke database MySQL...
                </span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-emerald-200/70 dark:bg-emerald-900 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {parseSummary && !parseSummary.exceedsLimit ? (
              <span>
                Siap memproses <strong className="text-slate-800 dark:text-slate-200">{actionableCount}</strong> data ({parseSummary.newCount} baru
                {duplicateMode === 'update' ? `, ${parseSummary.existingCount} diperbarui` : `, ${parseSummary.existingCount} dilewati`}).
              </span>
            ) : (
              <span>Pilih file Excel (.xlsx/.xls) untuk melihat pratinjau sebelum menyimpan.</span>
            )}
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={isUploading}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmUpload}
              disabled={!parseSummary || parseSummary.exceedsLimit || isUploading || actionableCount === 0}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {isUploading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Simpan ke Master Bahan ({actionableCount})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
