import React, { useMemo, useRef, useState } from 'react';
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
  Database,
} from 'lucide-react';
import { BahanTkpiItem } from '../../utils/nutritionCalculator';
import {
  downloadTkpiExcelTemplate,
  ParsedTkpiRow,
  ParsedTkpiWorkbookResult,
  parseTkpiWorkbookFile,
} from '../../utils/tkpiImportParser';
import { getAuthHeaders } from '../../lib/authHeaders';
import { safeParseJson } from '../../lib/safeJson';

const CHUNK_SIZE = 300;
const PREVIEW_TABLE_CAP = 250;

export interface TkpiImportSummary {
  inserted: number;
  updated: number;
  skipped: number;
  totalProcessed: number;
  batchesCount: number;
}

interface AnalyzedTkpiRow extends ParsedTkpiRow {
  status: 'new' | 'existing' | 'duplicate_in_file';
}

interface AnalyzedSummary {
  parsed: ParsedTkpiWorkbookResult;
  rows: AnalyzedTkpiRow[];
  newCount: number;
  existingCount: number;
  inFileDuplicateCount: number;
}

interface BulkTkpiImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingTkpi: BahanTkpiItem[];
  onImportSuccess: (summary: TkpiImportSummary) => void;
}

function buildRowKey(
  kode: string | undefined,
  nama: string | undefined,
  kelompok: string | undefined
): string {
  const k = String(kode || '').trim().toLowerCase();
  if (k) return `k:${k}`;
  const n = String(nama || '').trim().toLowerCase();
  const g = String(kelompok || '').trim().toLowerCase();
  return `ng:${n}||${g}`;
}

export const BulkTkpiImportModal: React.FC<BulkTkpiImportModalProps> = ({
  isOpen,
  onClose,
  existingTkpi,
  onImportSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [duplicateMode, setDuplicateMode] = useState<'update' | 'skip'>('update');
  const [parsedResult, setParsedResult] = useState<ParsedTkpiWorkbookResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'new' | 'duplicate'>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progressState, setProgressState] = useState<{
    processed: number;
    total: number;
    batchIndex: number;
    totalBatches: number;
    percent: number;
  } | null>(null);

  const existingLookup = useMemo(() => {
    const kodeSet = new Set<string>();
    const ngSet = new Set<string>();
    for (const item of existingTkpi) {
      const k = String(item.kodeTkpi || '').trim().toLowerCase();
      if (k) kodeSet.add(k);
      const n = String(item.namaBahan || '').trim().toLowerCase();
      const g = String(item.kelompokPangan || '').trim().toLowerCase();
      if (n) {
        ngSet.add(`${n}||${g}`);
        ngSet.add(`${n}||`);
      }
    }
    return { kodeSet, ngSet };
  }, [existingTkpi]);

  const analyzed: AnalyzedSummary | null = useMemo(() => {
    if (!parsedResult) return null;
    const seenInFile = new Set<string>();
    const rows: AnalyzedTkpiRow[] = [];
    let newCount = 0;
    let existingCount = 0;
    let inFileDuplicateCount = 0;

    for (const row of parsedResult.rows) {
      const fileKey = buildRowKey(row.kode_tkpi, row.nama_bahan, row.kelompok_pangan);
      if (seenInFile.has(fileKey)) {
        inFileDuplicateCount += 1;
        rows.push({ ...row, status: 'duplicate_in_file' });
        continue;
      }
      seenInFile.add(fileKey);

      const kodeNorm = row.kode_tkpi.trim().toLowerCase();
      const ngNorm = `${row.nama_bahan.trim().toLowerCase()}||${row.kelompok_pangan.trim().toLowerCase()}`;
      const ngLoose = `${row.nama_bahan.trim().toLowerCase()}||`;
      const exists =
        (kodeNorm.length > 0 && existingLookup.kodeSet.has(kodeNorm)) ||
        existingLookup.ngSet.has(ngNorm) ||
        (!row.kelompok_pangan && existingLookup.ngSet.has(ngLoose));

      if (exists) {
        existingCount += 1;
        rows.push({ ...row, status: 'existing' });
      } else {
        newCount += 1;
        rows.push({ ...row, status: 'new' });
      }
    }

    return {
      parsed: parsedResult,
      rows,
      newCount,
      existingCount,
      inFileDuplicateCount,
    };
  }, [parsedResult, existingLookup]);

  const filteredPreviewRows = useMemo(() => {
    if (!analyzed) return [];
    if (previewFilter === 'new') {
      return analyzed.rows.filter((r) => r.status === 'new');
    }
    if (previewFilter === 'duplicate') {
      return analyzed.rows.filter((r) => r.status !== 'new');
    }
    return analyzed.rows;
  }, [analyzed, previewFilter]);

  const actionableCount = useMemo(() => {
    if (!analyzed) return 0;
    return duplicateMode === 'update'
      ? analyzed.newCount + analyzed.existingCount
      : analyzed.newCount;
  }, [analyzed, duplicateMode]);

  const resetFileState = () => {
    setParsedResult(null);
    setParseError(null);
    setUploadError(null);
    setProgressState(null);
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

  const handleFileLoad = async (file: File) => {
    setParseError(null);
    setUploadError(null);
    setProgressState(null);
    setIsParsing(true);
    try {
      const result = await parseTkpiWorkbookFile(file);
      setParsedResult(result);
    } catch (err: any) {
      setParsedResult(null);
      setParseError(err?.message || 'Gagal membaca file Excel/CSV TKPI.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!analyzed || isUploading) return;

    const payloadItems = analyzed.rows
      .filter((r) => r.status !== 'duplicate_in_file')
      .map(({ rowNumber: _rn, status: _st, ...item }) => item);

    if (payloadItems.length === 0) {
      setUploadError('Tidak ada baris data TKPI valid yang siap diimpor.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    const total = payloadItems.length;
    const totalBatches = Math.ceil(total / CHUNK_SIZE);
    let totalInserted = 0;
    let totalUpdated = 0;
    let totalSkipped = analyzed.inFileDuplicateCount;

    try {
      for (let b = 0; b < totalBatches; b++) {
        const start = b * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, total);
        const chunk = payloadItems.slice(start, end);

        setProgressState({
          processed: start,
          total,
          batchIndex: b + 1,
          totalBatches,
          percent: Math.round((start / total) * 100),
        });

        const res = await fetch('/api/tkpi/import-batch', {
          method: 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            duplicateMode,
            items: chunk,
          }),
        });

        const json = await safeParseJson<{
          success?: boolean;
          message?: string;
          inserted?: number;
          updated?: number;
          skipped?: number;
        }>(res);

        if (!res.ok || !json?.success) {
          throw new Error(
            json?.message ||
              `Gagal mengimpor batch ${b + 1}/${totalBatches} (HTTP ${res.status}).`
          );
        }

        totalInserted += Number(json.inserted || 0);
        totalUpdated += Number(json.updated || 0);
        totalSkipped += Number(json.skipped || 0);

        setProgressState({
          processed: end,
          total,
          batchIndex: b + 1,
          totalBatches,
          percent: Math.round((end / total) * 100),
        });
      }

      const summary: TkpiImportSummary = {
        inserted: totalInserted,
        updated: totalUpdated,
        skipped: totalSkipped,
        totalProcessed: total,
        batchesCount: totalBatches,
      };

      onImportSuccess(summary);
      resetFileState();
      onClose();
    } catch (err: any) {
      setUploadError(
        err?.message || 'Terjadi gangguan jaringan saat mengimpor batch TKPI ke MySQL.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Import Excel Database TKPI (Kolom A–AA · Tak Terbatas)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mendukung seluruh baris data TKPI Kemenkes per 100 gram BDD (.xlsx, .xls, .csv) dengan konversi desimal koma otomatis.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isUploading}
            aria-label="Tutup modal import TKPI"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Format Info & Template Download */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
            <div className="flex items-start gap-2.5 text-xs">
              <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Struktur 27 Kolom Standar TKPI (A–AA per 100g BDD)
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Otomatis mendeteksi baris header di bawah judul &amp; memproses seluruh data tanpa batas baris melalui batch bertahap ({CHUNK_SIZE} baris/batch).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={downloadTkpiExcelTemplate}
              className="min-h-[40px] px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Unduh Template TKPI (.xlsx)</span>
            </button>
          </div>

          {/* File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file && !isUploading && !isParsing) {
                void handleFileLoad(file);
              }
            }}
            onClick={() => !isUploading && !isParsing && fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                : 'border-slate-300 dark:border-slate-700 hover:border-emerald-400 bg-slate-50/50 dark:bg-slate-900/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileLoad(file);
              }}
              disabled={isUploading || isParsing}
              className="hidden"
            />
            <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-2.5">
              {isParsing ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-5 h-5" />
              )}
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
              {isParsing
                ? 'Membaca dan memetakan kolom A–AA...'
                : analyzed
                ? analyzed.parsed.fileName
                : 'Pilih atau seret file TKPI (.xlsx / .xls / .csv) di sini'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Kapasitas tidak terbatas · Mendukung angka desimal koma (misal 12,0 / 357, / 77,1)
            </p>
            {analyzed && !isUploading && !isParsing && (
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

          {(parseError || uploadError) && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="font-medium leading-relaxed">{parseError || uploadError}</div>
            </div>
          )}

          {analyzed && (
            <div className="space-y-4">
              {/* Counters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Total Data Terbaca</span>
                  <span className="text-base font-black text-slate-900 dark:text-slate-100 tabular-nums">
                    {analyzed.parsed.totalRowsRead.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">Bahan Baru</span>
                  <span className="text-base font-black text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {analyzed.newCount.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70">
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 block">Sudah Ada / Duplikat</span>
                  <span className="text-base font-black text-amber-900 dark:text-amber-200 tabular-nums">
                    {(analyzed.existingCount + analyzed.inFileDuplicateCount).toLocaleString('id-ID')}
                  </span>
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 block tabular-nums">
                    {analyzed.existingCount} di DB · {analyzed.inFileDuplicateCount} di file
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">Kosong Diabaikan</span>
                  <span className="text-base font-black text-slate-700 dark:text-slate-300 tabular-nums">
                    {analyzed.parsed.ignoredEmptyRows.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              {/* Duplicate Resolution Selector */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Penanganan jika Kode TKPI atau Nama Bahan sudah ada di database:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                      duplicateMode === 'update'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-slate-900 dark:text-slate-100'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tkpiDuplicateMode"
                      value="update"
                      checked={duplicateMode === 'update'}
                      onChange={() => setDuplicateMode('update')}
                      disabled={isUploading}
                      className="mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold">Perbarui / Timpa Data yang Sudah Ada (Disarankan)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Menambahkan bahan baru sekaligus memperbarui 27 komponen gizi &amp; BDD pada data yang sudah terdaftar.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 cursor-pointer transition-colors ${
                      duplicateMode === 'skip'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-slate-900 dark:text-slate-100'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tkpiDuplicateMode"
                      value="skip"
                      checked={duplicateMode === 'skip'}
                      onChange={() => setDuplicateMode('skip')}
                      disabled={isUploading}
                      className="mt-0.5 accent-emerald-600"
                    />
                    <div>
                      <div className="font-bold">Lewati Duplikat (Skip)</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Hanya menyisipkan data baru dan membiarkan data TKPI lama tetap utuh.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Preview Table */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Pratinjau Data TKPI ({filteredPreviewRows.length.toLocaleString('id-ID')} baris)
                    <span className="font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                      · Sheet: {analyzed.parsed.sheetName} · Header baris {analyzed.parsed.headerRowNumber}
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
                      Semua ({analyzed.rows.length.toLocaleString('id-ID')})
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
                      Baru ({analyzed.newCount.toLocaleString('id-ID')})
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
                      Duplikat ({(analyzed.existingCount + analyzed.inFileDuplicateCount).toLocaleString('id-ID')})
                    </button>
                  </div>
                </div>

                <div className="max-h-[36vh] overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse bg-white dark:bg-slate-900">
                    <thead className="sticky top-0 z-10 bg-slate-800 text-white dark:bg-slate-950 text-[11px]">
                      <tr>
                        <th className="py-2 px-2.5 font-bold w-14 text-center border-r border-slate-700">Baris</th>
                        <th className="py-2 px-2.5 font-bold w-20 border-r border-slate-700">Kode</th>
                        <th className="py-2 px-2.5 font-bold min-w-[160px] border-r border-slate-700">Kelompok Pangan</th>
                        <th className="py-2 px-2.5 font-bold min-w-[180px] border-r border-slate-700">Nama Bahan</th>
                        <th className="py-2 px-2 font-bold text-right border-r border-slate-700">Energi</th>
                        <th className="py-2 px-2 font-bold text-right border-r border-slate-700">Prot</th>
                        <th className="py-2 px-2 font-bold text-right border-r border-slate-700">Lemak</th>
                        <th className="py-2 px-2 font-bold text-right border-r border-slate-700">KH</th>
                        <th className="py-2 px-2 font-bold text-right border-r border-slate-700">Serat</th>
                        <th className="py-2 px-2 font-bold text-right border-r border-slate-700">BDD</th>
                        <th className="py-2 px-2.5 font-bold text-center min-w-[130px]">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-[11px]">
                      {filteredPreviewRows.slice(0, PREVIEW_TABLE_CAP).map((row, idx) => (
                        <tr key={`${row.rowNumber}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-1.5 px-2.5 text-center text-slate-500 tabular-nums border-r border-slate-200 dark:border-slate-800">
                            {row.rowNumber}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono text-slate-700 dark:text-slate-300 border-r border-slate-200 dark:border-slate-800">
                            {row.kode_tkpi || '-'}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-600 dark:text-slate-400 truncate max-w-[190px] border-r border-slate-200 dark:border-slate-800" title={row.kelompok_pangan}>
                            {row.kelompok_pangan || row.kategori}
                          </td>
                          <td className="py-1.5 px-2.5 font-semibold text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-slate-800">
                            {row.nama_bahan}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-semibold text-amber-700 dark:text-amber-300 border-r border-slate-200 dark:border-slate-800">
                            {row.energi_kkal}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums border-r border-slate-200 dark:border-slate-800">
                            {row.protein_g}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums border-r border-slate-200 dark:border-slate-800">
                            {row.lemak_g}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums border-r border-slate-200 dark:border-slate-800">
                            {row.karbohidrat_g}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-300 border-r border-slate-200 dark:border-slate-800">
                            {row.serat_g}
                          </td>
                          <td className="py-1.5 px-2 text-right tabular-nums border-r border-slate-200 dark:border-slate-800">
                            {row.bdd_persen}%
                          </td>
                          <td className="py-1.5 px-2.5 text-center">
                            {row.status === 'new' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Baru
                              </span>
                            ) : row.status === 'duplicate_in_file' ? (
                              <span className="font-semibold text-slate-500">
                                Duplikat File (Lewat)
                              </span>
                            ) : duplicateMode === 'update' ? (
                              <span className="font-bold text-blue-700 dark:text-blue-300">
                                Perbarui (Update)
                              </span>
                            ) : (
                              <span className="font-semibold text-amber-700 dark:text-amber-300">
                                Sudah Ada (Lewat)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredPreviewRows.length > PREVIEW_TABLE_CAP && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Pratinjau menampilkan {PREVIEW_TABLE_CAP} baris pertama agar tampilan tetap ringan; seluruh{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {filteredPreviewRows.length.toLocaleString('id-ID')}
                    </strong>{' '}
                    baris akan diimpor penuh ke database MySQL.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Chunked Batch Progress Bar */}
          {isUploading && progressState && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>
                    Mengimpor {progressState.processed.toLocaleString('id-ID')} /{' '}
                    {progressState.total.toLocaleString('id-ID')} baris (Batch{' '}
                    {progressState.batchIndex}/{progressState.totalBatches})...
                  </span>
                </span>
                <span className="tabular-nums">{progressState.percent}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-emerald-200/70 dark:bg-emerald-900 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-200"
                  style={{ width: `${progressState.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {analyzed ? (
              <span>
                Siap mengimpor{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {actionableCount.toLocaleString('id-ID')}
                </strong>{' '}
                data ({analyzed.newCount.toLocaleString('id-ID')} baru
                {duplicateMode === 'update'
                  ? `, ${analyzed.existingCount.toLocaleString('id-ID')} diperbarui`
                  : `, ${analyzed.existingCount.toLocaleString('id-ID')} dilewati`}
                ).
              </span>
            ) : (
              <span>Pilih file TKPI (.xlsx, .xls, .csv) untuk pratinjau sebelum menyimpan.</span>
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
              onClick={handleConfirmImport}
              disabled={!analyzed || isParsing || isUploading || actionableCount === 0}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {isUploading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Mengimpor...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Database TKPI ({actionableCount.toLocaleString('id-ID')})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
