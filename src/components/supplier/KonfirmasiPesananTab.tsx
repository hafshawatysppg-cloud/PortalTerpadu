import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Icons from 'lucide-react';
import {
  RealisasiBahanBakuItem,
  RealisasiOperasionalItem,
  StatusKonfirmasiSupplier,
  SupplierKonfirmasiRecord,
} from '../../types/akuntan';
import { BarangDatang, MasterBarang } from '../../types';
import {
  getBarangDatangSnapshot,
  getRealisasiBbSnapshot,
  getRealisasiOpSnapshot,
  getSupplierKonfirmasiSnapshot,
  saveSupplierKonfirmasiRecords,
  subscribeOperationalSlice,
  waitForOperationalHydration,
} from '../../lib/firestoreOperationalStore';
import { compressImageToJpeg, isSafeImageSrc } from '../../utils/imageCompression';
import { useAuth } from '../../context/AuthContext';

interface KonfirmasiPesananTabProps {
  onShowToast: (text: string, type?: 'success' | 'info' | 'error') => void;
}

interface UnifiedKonfirmasiRow {
  id: string;
  idKedatangan?: string;
  itemKey: string;
  jenisRealisasi: 'Bahan Baku' | 'Operasional';
  kategoriLabel: string;
  tanggal: string;
  kodePo: string;
  namaBarang: string;
  satuan: string;
  qtyRencana: number;
  qtyRealisasi: number;
  hargaSatuanRiil: number;
  totalRencana: number;
  totalRealisasi: number;
  selisih: number;
  kualitas: string;
  supplierPetugas: string;
  petugasPenerima: string;
  statusKesesuaian: string;
  keterangan: string;
  resolvedImageUrl: string;
  imageSourceLabel: string;
  statusKonfirmasi: StatusKonfirmasiSupplier;
  catatanSupplier: string;
  dikonfirmasiOleh: string;
  waktuKonfirmasi: string;
}

const STOPWORDS = new Set([
  'dan',
  'atau',
  'untuk',
  'yang',
  'roll',
  'food',
  'grade',
  'segar',
  'fresh',
  'paket',
  'kg',
  'pcs',
  'tabung',
  'kemasan',
  'kualitas',
  'baik',
  'utuh',
  'dapur',
]);

function normalizeItemKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeItemName(name: string): string[] {
  return normalizeItemKey(name)
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function formatDateIndoShort(dStr: string): string {
  if (!dStr) return '-';
  try {
    const parts = dStr.split('-');
    const date =
      parts.length === 3
        ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
        : new Date(dStr);
    if (Number.isNaN(date.getTime())) return dStr;
    return date.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dStr;
  }
}

function formatRupiah(val: number): string {
  return `Rp ${Math.round(Number(val) || 0).toLocaleString('id-ID')}`;
}

export const KonfirmasiPesananTab: React.FC<KonfirmasiPesananTabProps> = ({ onShowToast }) => {
  const { user } = useAuth();

  const [realisasiBb, setRealisasiBb] = useState<RealisasiBahanBakuItem[]>(() => getRealisasiBbSnapshot());
  const [realisasiOp, setRealisasiOp] = useState<RealisasiOperasionalItem[]>(() => getRealisasiOpSnapshot());
  const [konfirmasiList, setKonfirmasiList] = useState<SupplierKonfirmasiRecord[]>(() =>
    getSupplierKonfirmasiSnapshot()
  );
  const [barangDatangList, setBarangDatangList] = useState<BarangDatang[]>(() => getBarangDatangSnapshot());
  const [masterBarangList, setMasterBarangList] = useState<MasterBarang[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [isBatchSaving, setIsBatchSaving] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>('Semua');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Bahan Baku' | 'Operasional'>('Semua');
  const [konfirmasiFilter, setKonfirmasiFilter] = useState<'Semua' | StatusKonfirmasiSupplier>('Semua');

  // Detail & Lightbox Modal State
  const [activeModalRow, setActiveModalRow] = useState<UnifiedKonfirmasiRow | null>(null);
  const [modalStatus, setModalStatus] = useState<StatusKonfirmasiSupplier>('Dikonfirmasi Sesuai');
  const [modalNote, setModalNote] = useState('');
  const [modalPhotoUrl, setModalPhotoUrl] = useState('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const modalFileInputRef = useRef<HTMLInputElement | null>(null);
  const quickUploadTargetRowRef = useRef<UnifiedKonfirmasiRow | null>(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchExternalReferences = useCallback(async () => {
    setLoading(true);
    try {
      await waitForOperationalHydration();
      setRealisasiBb(getRealisasiBbSnapshot());
      setRealisasiOp(getRealisasiOpSnapshot());
      setKonfirmasiList(getSupplierKonfirmasiSnapshot());

      const [bdRes, stockRes] = await Promise.allSettled([
        fetch('/api/v1/barang-datang'),
        fetch('/api/stock/barang'),
      ]);

      if (bdRes.status === 'fulfilled' && bdRes.value.ok) {
        const json = await bdRes.value.json();
        if (json?.success && Array.isArray(json.data)) {
          setBarangDatangList(json.data);
        }
      }

      if (stockRes.status === 'fulfilled' && stockRes.value.ok) {
        const json = await stockRes.value.json();
        if (Array.isArray(json?.data)) {
          setMasterBarangList(json.data);
        } else if (Array.isArray(json)) {
          setMasterBarangList(json);
        }
      }
    } catch (err) {
      console.error('Gagal memuat referensi konfirmasi pesanan:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchExternalReferences();

    const unsubBb = subscribeOperationalSlice('realisasiBb', () => {
      setRealisasiBb(getRealisasiBbSnapshot());
    });
    const unsubOp = subscribeOperationalSlice('realisasiOp', () => {
      setRealisasiOp(getRealisasiOpSnapshot());
    });
    const unsubKonf = subscribeOperationalSlice('supplierKonfirmasi', () => {
      setKonfirmasiList(getSupplierKonfirmasiSnapshot());
    });
    const unsubBd = subscribeOperationalSlice('barangDatang', () => {
      const snap = getBarangDatangSnapshot();
      if (Array.isArray(snap) && snap.length > 0) {
        setBarangDatangList(snap);
      }
    });

    return () => {
      unsubBb();
      unsubOp();
      unsubKonf();
      unsubBd();
    };
  }, [fetchExternalReferences]);

  // Lookup maps for confirmations & reference images
  const konfirmasiById = useMemo(() => {
    const map = new Map<string, SupplierKonfirmasiRecord>();
    konfirmasiList.forEach((rec) => {
      if (rec?.id) map.set(rec.id, rec);
    });
    return map;
  }, [konfirmasiList]);

  const savedPhotoByItemKey = useMemo(() => {
    const map = new Map<string, string>();
    konfirmasiList.forEach((rec) => {
      if (rec?.itemKey && isSafeImageSrc(rec.fotoAcuanUrl)) {
        map.set(rec.itemKey, rec.fotoAcuanUrl!);
      }
    });
    return map;
  }, [konfirmasiList]);

  const resolveQualityImage = useCallback(
    (
      id: string,
      idKedatangan: string | undefined,
      namaBarang: string
    ): { url: string; sourceLabel: string } => {
      const exactKonf = konfirmasiById.get(id);
      if (exactKonf && isSafeImageSrc(exactKonf.fotoAcuanUrl)) {
        return { url: exactKonf.fotoAcuanUrl!, sourceLabel: 'Foto Acuan Kualitas Tersimpan' };
      }

      const itemKey = normalizeItemKey(namaBarang);
      const sharedSaved = savedPhotoByItemKey.get(itemKey);
      if (sharedSaved && isSafeImageSrc(sharedSaved)) {
        return { url: sharedSaved, sourceLabel: 'Foto Acuan Kualitas Tersimpan' };
      }

      // 1. Match Barang Datang by idKedatangan
      if (idKedatangan) {
        const byId = barangDatangList.find((b) => b.id === idKedatangan && isSafeImageSrc(b.dokumentasiUrl));
        if (byId?.dokumentasiUrl) {
          return { url: byId.dokumentasiUrl, sourceLabel: 'Dokumentasi Kedatangan Barang' };
        }
      }

      // 2. Match Barang Datang by exact normalized name
      const exactBd = barangDatangList.find(
        (b) => normalizeItemKey(b.namaBarang) === itemKey && isSafeImageSrc(b.dokumentasiUrl)
      );
      if (exactBd?.dokumentasiUrl) {
        return { url: exactBd.dokumentasiUrl, sourceLabel: 'Dokumentasi Kedatangan Barang' };
      }

      // 3. Match Barang Datang by token similarity (minimum 2 shared meaningful tokens or full token containment)
      const tokens = tokenizeItemName(namaBarang);
      if (tokens.length > 0) {
        let bestBd: BarangDatang | null = null;
        let bestScore = 0;

        for (const b of barangDatangList) {
          if (!isSafeImageSrc(b.dokumentasiUrl)) continue;
          const bKey = normalizeItemKey(b.namaBarang);
          const bTokens = tokenizeItemName(b.namaBarang);
          const overlap = tokens.filter((t) => bTokens.includes(t)).length;
          const minRequired = tokens.length === 1 ? 1 : 2;
          if (overlap >= minRequired && overlap > bestScore) {
            bestScore = overlap;
            bestBd = b;
          } else if (
            bestScore === 0 &&
            itemKey.length >= 5 &&
            bKey.length >= 5 &&
            (bKey.includes(itemKey) || itemKey.includes(bKey))
          ) {
            bestScore = 1;
            bestBd = b;
          }
        }

        if (bestBd?.dokumentasiUrl) {
          return { url: bestBd.dokumentasiUrl, sourceLabel: 'Dokumentasi Kedatangan Barang' };
        }
      }

      // 4. Match Master Barang fotoUrl
      const exactMaster = masterBarangList.find(
        (m) => normalizeItemKey(m.namaBarang) === itemKey && isSafeImageSrc(m.fotoUrl)
      );
      if (exactMaster?.fotoUrl) {
        return { url: exactMaster.fotoUrl, sourceLabel: 'Master Barang Gudang' };
      }

      if (tokens.length > 0) {
        for (const m of masterBarangList) {
          if (!isSafeImageSrc(m.fotoUrl)) continue;
          const mTokens = tokenizeItemName(m.namaBarang);
          const overlap = tokens.filter((t) => mTokens.includes(t)).length;
          if (overlap >= (tokens.length === 1 ? 1 : 2)) {
            return { url: m.fotoUrl!, sourceLabel: 'Master Barang Gudang' };
          }
        }
      }

      return { url: '', sourceLabel: '' };
    },
    [barangDatangList, konfirmasiById, masterBarangList, savedPhotoByItemKey]
  );

  // Combine Realisasi Bahan Baku & Realisasi Operasional
  const unifiedRows: UnifiedKonfirmasiRow[] = useMemo(() => {
    const bbRows: UnifiedKonfirmasiRow[] = realisasiBb.map((item) => {
      const itemKey = normalizeItemKey(item.namaBarang);
      const konf = konfirmasiById.get(item.id);
      const img = resolveQualityImage(item.id, item.idKedatangan, item.namaBarang);

      return {
        id: item.id,
        idKedatangan: item.idKedatangan,
        itemKey,
        jenisRealisasi: 'Bahan Baku',
        kategoriLabel: 'Bahan Baku Pangan',
        tanggal: item.tanggal || '',
        kodePo: item.kodePo || '-',
        namaBarang: item.namaBarang,
        satuan: item.satuan || 'Kg',
        qtyRencana: Number(item.jumlahRencana || 0),
        qtyRealisasi: Number(item.jumlahRealisasi || 0),
        hargaSatuanRiil: Number(item.hargaSatuanRiil || 0),
        totalRencana: Number(item.totalRencana || 0),
        totalRealisasi: Number(item.totalRealisasi || 0),
        selisih: Number(item.selisih || 0),
        kualitas: item.kualitas || 'Baik',
        supplierPetugas: item.supplier || 'Penyedia Bahan SPPG',
        petugasPenerima: item.petugasPenerima || 'Petugas Gudang',
        statusKesesuaian: item.statusKesesuaian || 'Sesuai',
        keterangan: `Kualitas standar: ${item.kualitas || 'Baik'}`,
        resolvedImageUrl: img.url,
        imageSourceLabel: img.sourceLabel,
        statusKonfirmasi: konf?.statusKonfirmasi || 'Menunggu Cek',
        catatanSupplier: konf?.catatanSupplier || '',
        dikonfirmasiOleh: konf?.dikonfirmasiOleh || '',
        waktuKonfirmasi: konf?.waktuKonfirmasi || '',
      };
    });

    const opRows: UnifiedKonfirmasiRow[] = realisasiOp.map((item) => {
      const itemKey = normalizeItemKey(item.namaBarang);
      const konf = konfirmasiById.get(item.id);
      const img = resolveQualityImage(item.id, item.idKedatangan, item.namaBarang);
      const hargaUnit =
        item.hargaSatuanRiil !== undefined && item.hargaSatuanRiil > 0
          ? Number(item.hargaSatuanRiil)
          : item.jumlahRiil > 0
            ? Math.round(Number(item.biayaRiil || 0) / Number(item.jumlahRiil))
            : Number(item.biayaRiil || 0);

      return {
        id: item.id,
        idKedatangan: item.idKedatangan,
        itemKey,
        jenisRealisasi: 'Operasional',
        kategoriLabel: item.kategori || 'Operasional Dapur',
        tanggal: item.tanggal || '',
        kodePo: '-',
        namaBarang: item.namaBarang,
        satuan: item.satuan || 'Pcs',
        qtyRencana: Number(item.jumlahRencana || 0),
        qtyRealisasi: Number(item.jumlahRiil || 0),
        hargaSatuanRiil: hargaUnit,
        totalRencana: Number(item.anggaranRab || 0),
        totalRealisasi: Number(item.biayaRiil || 0),
        selisih: Number(item.selisih || 0),
        kualitas: item.keterangan || 'Utuh / Layak Pakai',
        supplierPetugas: item.supplierPetugas || 'Penyedia Operasional',
        petugasPenerima: item.supplierPetugas || 'Petugas Gudang',
        statusKesesuaian: item.statusKesesuaian || 'Tambahan',
        keterangan: item.keterangan || '-',
        resolvedImageUrl: img.url,
        imageSourceLabel: img.sourceLabel,
        statusKonfirmasi: konf?.statusKonfirmasi || 'Menunggu Cek',
        catatanSupplier: konf?.catatanSupplier || '',
        dikonfirmasiOleh: konf?.dikonfirmasiOleh || '',
        waktuKonfirmasi: konf?.waktuKonfirmasi || '',
      };
    });

    return [...bbRows, ...opRows].sort((a, b) => {
      const cmpDate = (b.tanggal || '').localeCompare(a.tanggal || '');
      if (cmpDate !== 0) return cmpDate;
      if (a.jenisRealisasi !== b.jenisRealisasi) {
        return a.jenisRealisasi === 'Bahan Baku' ? -1 : 1;
      }
      return a.namaBarang.localeCompare(b.namaBarang);
    });
  }, [konfirmasiById, realisasiBb, realisasiOp, resolveQualityImage]);

  const availableDates = useMemo(() => {
    return Array.from(new Set(unifiedRows.map((r) => r.tanggal).filter(Boolean))).sort((a, b) =>
      b.localeCompare(a)
    );
  }, [unifiedRows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return unifiedRows.filter((row) => {
      if (selectedDate !== 'Semua' && row.tanggal !== selectedDate) return false;
      if (categoryFilter !== 'Semua' && row.jenisRealisasi !== categoryFilter) return false;
      if (konfirmasiFilter !== 'Semua' && row.statusKonfirmasi !== konfirmasiFilter) return false;
      if (q) {
        const hit =
          row.namaBarang.toLowerCase().includes(q) ||
          row.kategoriLabel.toLowerCase().includes(q) ||
          row.kodePo.toLowerCase().includes(q) ||
          row.supplierPetugas.toLowerCase().includes(q) ||
          row.kualitas.toLowerCase().includes(q) ||
          row.tanggal.includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [categoryFilter, konfirmasiFilter, searchTerm, selectedDate, unifiedRows]);

  // Summary metrics
  const metrics = useMemo(() => {
    const totalItems = unifiedRows.length;
    const totalBahanBaku = unifiedRows.filter((r) => r.jenisRealisasi === 'Bahan Baku').length;
    const totalOperasional = unifiedRows.filter((r) => r.jenisRealisasi === 'Operasional').length;
    const confirmedCount = unifiedRows.filter((r) => r.statusKonfirmasi === 'Dikonfirmasi Sesuai').length;
    const pendingOrRevision = unifiedRows.filter((r) => r.statusKonfirmasi !== 'Dikonfirmasi Sesuai').length;
    const withPhotoCount = unifiedRows.filter((r) => Boolean(r.resolvedImageUrl)).length;
    const totalNilai = filteredRows.reduce((sum, r) => sum + (r.totalRealisasi || 0), 0);

    return {
      totalItems,
      totalBahanBaku,
      totalOperasional,
      confirmedCount,
      pendingOrRevision,
      withPhotoCount,
      totalNilai,
    };
  }, [filteredRows, unifiedRows]);

  const actorName = user?.name || 'Mitra Supplier SPPG';

  const handleSaveSingleStatus = async (
    row: UnifiedKonfirmasiRow,
    nextStatus: StatusKonfirmasiSupplier,
    customNote?: string,
    customPhotoUrl?: string
  ) => {
    setSavingId(row.id);
    try {
      const existing = konfirmasiById.get(row.id);
      const record: SupplierKonfirmasiRecord = {
        id: row.id,
        itemKey: row.itemKey,
        jenisRealisasi: row.jenisRealisasi,
        tanggal: row.tanggal,
        namaBarang: row.namaBarang,
        statusKonfirmasi: nextStatus,
        catatanSupplier: customNote !== undefined ? customNote : existing?.catatanSupplier || '',
        fotoAcuanUrl:
          customPhotoUrl !== undefined
            ? customPhotoUrl
            : existing?.fotoAcuanUrl || row.resolvedImageUrl || '',
        dikonfirmasiOleh: actorName,
        waktuKonfirmasi: new Date().toISOString(),
      };
      const updated = await saveSupplierKonfirmasiRecords([record]);
      setKonfirmasiList(updated);
      onShowToast(`Pesanan "${row.namaBarang}" ditandai: ${nextStatus}.`, 'success');
    } catch (err: any) {
      console.error('Gagal menyimpan konfirmasi item:', err);
      onShowToast(err?.message || 'Gagal menyimpan konfirmasi pesanan', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleBatchConfirmFiltered = async () => {
    const targets = filteredRows.filter((r) => r.statusKonfirmasi !== 'Dikonfirmasi Sesuai');
    if (targets.length === 0) {
      onShowToast('Seluruh item yang tampil sudah berstatus Dikonfirmasi Sesuai.', 'info');
      return;
    }
    setIsBatchSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const records: SupplierKonfirmasiRecord[] = targets.map((row) => {
        const existing = konfirmasiById.get(row.id);
        return {
          id: row.id,
          itemKey: row.itemKey,
          jenisRealisasi: row.jenisRealisasi,
          tanggal: row.tanggal,
          namaBarang: row.namaBarang,
          statusKonfirmasi: 'Dikonfirmasi Sesuai',
          catatanSupplier: existing?.catatanSupplier || '',
          fotoAcuanUrl: existing?.fotoAcuanUrl || row.resolvedImageUrl || '',
          dikonfirmasiOleh: actorName,
          waktuKonfirmasi: nowIso,
        };
      });
      const updated = await saveSupplierKonfirmasiRecords(records);
      setKonfirmasiList(updated);
      onShowToast(`${records.length} item pesanan berhasil dikonfirmasi sekaligus.`, 'success');
    } catch (err: any) {
      console.error('Gagal konfirmasi massal:', err);
      onShowToast(err?.message || 'Gagal melakukan konfirmasi massal', 'error');
    } finally {
      setIsBatchSaving(false);
    }
  };

  const openDetailModal = (row: UnifiedKonfirmasiRow) => {
    setActiveModalRow(row);
    setModalStatus(row.statusKonfirmasi === 'Menunggu Cek' ? 'Dikonfirmasi Sesuai' : row.statusKonfirmasi);
    setModalNote(row.catatanSupplier || '');
    setModalPhotoUrl(row.resolvedImageUrl || '');
  };

  const handleModalPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingPhoto(true);
    try {
      const compressed = await compressImageToJpeg(file, 800, 0.72);
      setModalPhotoUrl(compressed.dataUrl);
      onShowToast(`Foto acuan kualitas dikompresi (${compressed.sizeKb} KB). Klik Simpan untuk menyimpan.`, 'info');
    } catch (err: any) {
      onShowToast(err?.message || 'Gagal memproses foto acuan kualitas', 'error');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleQuickPhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetRow = quickUploadTargetRowRef.current;
    e.target.value = '';
    quickUploadTargetRowRef.current = null;
    if (!file || !targetRow) return;

    setSavingId(targetRow.id);
    try {
      const compressed = await compressImageToJpeg(file, 800, 0.72);
      const existing = konfirmasiById.get(targetRow.id);
      const record: SupplierKonfirmasiRecord = {
        id: targetRow.id,
        itemKey: targetRow.itemKey,
        jenisRealisasi: targetRow.jenisRealisasi,
        tanggal: targetRow.tanggal,
        namaBarang: targetRow.namaBarang,
        statusKonfirmasi: existing?.statusKonfirmasi || targetRow.statusKonfirmasi,
        catatanSupplier: existing?.catatanSupplier || '',
        fotoAcuanUrl: compressed.dataUrl,
        dikonfirmasiOleh: existing?.dikonfirmasiOleh || actorName,
        waktuKonfirmasi: existing?.waktuKonfirmasi || new Date().toISOString(),
      };
      const updated = await saveSupplierKonfirmasiRecords([record]);
      setKonfirmasiList(updated);
      onShowToast(`Foto acuan kualitas "${targetRow.namaBarang}" berhasil disimpan.`, 'success');
    } catch (err: any) {
      onShowToast(err?.message || 'Gagal mengunggah foto acuan kualitas', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveModal = async () => {
    if (!activeModalRow) return;
    const cleanPhoto = modalPhotoUrl.trim();
    if (cleanPhoto && !isSafeImageSrc(cleanPhoto)) {
      onShowToast('URL foto tidak valid. Gunakan https://, http://, atau unggah gambar langsung.', 'error');
      return;
    }
    await handleSaveSingleStatus(activeModalRow, modalStatus, modalNote.trim(), cleanPhoto);
    setActiveModalRow(null);
  };

  return (
    <div className="space-y-5 pb-24 md:pb-6">
      {/* Hidden quick photo uploader input */}
      <input
        ref={quickFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleQuickPhotoFileChange}
        className="hidden"
      />

      {/* Summary KPI Strip (Tabular Numbers) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Item Gabungan Akuntan
          </p>
          <p className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {metrics.totalItems} Item
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {metrics.totalBahanBaku} Bahan Baku &middot; {metrics.totalOperasional} Operasional
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Sudah Dikonfirmasi
          </p>
          <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
            {metrics.confirmedCount} / {metrics.totalItems}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {metrics.pendingOrRevision} menunggu cek / revisi
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Foto Acuan Kualitas
          </p>
          <p className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {metrics.withPhotoCount} / {metrics.totalItems}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Tersedia sebagai panduan mutu barang
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Nilai Realisasi Terfilter
          </p>
          <p className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {formatRupiah(metrics.totalNilai)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Sumber: Realisasi Bahan Baku &amp; Operasional
          </p>
        </div>
      </div>

      {/* Filters & Action Controls */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Icons.ClipboardCheck className="w-4 h-4 text-emerald-600" />
              <span>Konfirmasi Item Pesanan &amp; Acuan Kualitas Barang</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Menggabungkan data Realisasi Bahan Baku dan Realisasi Operasional dari Akuntan beserta foto acuan kualitas untuk pengecekan langsung supplier.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchExternalReferences}
              disabled={loading}
              className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Icons.RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan Data</span>
            </button>

            <button
              type="button"
              onClick={handleBatchConfirmFiltered}
              disabled={isBatchSaving || filteredRows.length === 0}
              className="min-h-[40px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
            >
              <Icons.CheckCheck className="w-4 h-4" />
              <span>{isBatchSaving ? 'Menyimpan...' : 'Konfirmasi Semua Terfilter'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          {/* Search */}
          <div className="relative flex-1 min-w-[220px]">
            <Icons.Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama item, kualitas, nomor PO, atau penyedia..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Segmented Category Filter */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
            {(['Semua', 'Bahan Baku', 'Operasional'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Date Filter */}
          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="min-h-[40px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <option value="Semua">Semua Tanggal</option>
            {availableDates.map((d) => (
              <option key={d} value={d}>
                {formatDateIndoShort(d)}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={konfirmasiFilter}
            onChange={(e) => setKonfirmasiFilter(e.target.value as 'Semua' | StatusKonfirmasiSupplier)}
            className="min-h-[40px] px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            <option value="Semua">Semua Status Cek</option>
            <option value="Menunggu Cek">Menunggu Cek</option>
            <option value="Dikonfirmasi Sesuai">Dikonfirmasi Sesuai</option>
            <option value="Perlu Revisi">Perlu Revisi</option>
          </select>
        </div>
      </div>

      {/* Content List */}
      {loading ? (
        <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <div className="w-9 h-9 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-slate-500">
            Menggabungkan data Realisasi Bahan Baku &amp; Operasional beserta foto acuan kualitas...
          </p>
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-900 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-800 p-6">
          <Icons.PackageSearch className="w-11 h-11 text-slate-300 dark:text-slate-600 mx-auto" />
          <h3 className="text-sm font-black text-slate-800 dark:text-slate-200">
            Belum ada item pesanan yang cocok
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Data diambil langsung dari Realisasi Bahan Baku dan Realisasi Operasional di menu Akuntan. Coba ubah filter tanggal atau klik Segarkan Data.
          </p>
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE */}
          <div className="hidden md:block bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-extrabold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-3 w-28">Acuan Gambar</th>
                    <th className="py-3 px-3">Tanggal &amp; Sumber</th>
                    <th className="py-3 px-3">Item &amp; Standar Kualitas</th>
                    <th className="py-3 px-3 text-right">Volume (Rencana / Riil)</th>
                    <th className="py-3 px-3 text-right">Harga &amp; Total Riil</th>
                    <th className="py-3 px-3 text-center">Status Cek Supplier</th>
                    <th className="py-3 px-3 text-center w-52">Aksi Konfirmasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRows.map((row) => {
                    const isSaving = savingId === row.id;
                    const isConfirmed = row.statusKonfirmasi === 'Dikonfirmasi Sesuai';
                    const isRevision = row.statusKonfirmasi === 'Perlu Revisi';

                    return (
                      <tr
                        key={`${row.jenisRealisasi}_${row.id}`}
                        className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors ${
                          isConfirmed ? 'bg-emerald-50/25 dark:bg-emerald-950/10' : ''
                        }`}
                      >
                        {/* Quality Reference Image Thumbnail */}
                        <td className="py-3 px-3 align-top">
                          {row.resolvedImageUrl ? (
                            <button
                              type="button"
                              onClick={() => openDetailModal(row)}
                              className="group relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 block cursor-pointer shadow-2xs"
                              title="Klik untuk memperbesar gambar acuan kualitas"
                            >
                              <img
                                src={row.resolvedImageUrl}
                                alt={row.namaBarang}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                              <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 flex items-center justify-center transition-colors">
                                <Icons.ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                quickUploadTargetRowRef.current = row;
                                quickFileInputRef.current?.click();
                              }}
                              className="w-20 h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer px-1 text-center"
                              title="Unggah foto acuan kualitas barang"
                            >
                              <Icons.ImagePlus className="w-4 h-4 shrink-0" />
                              <span className="text-[9px] font-bold leading-tight">Upload Acuan</span>
                            </button>
                          )}
                        </td>

                        {/* Date & Source */}
                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {formatDateIndoShort(row.tanggal)}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold">
                            <span
                              className={
                                row.jenisRealisasi === 'Bahan Baku'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }
                            >
                              {row.jenisRealisasi}
                            </span>
                            {row.kodePo !== '-' && (
                              <>
                                <span className="text-slate-300 dark:text-slate-600">&middot;</span>
                                <span className="font-mono text-[10px] text-slate-500">{row.kodePo}</span>
                              </>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[170px]">
                            {row.kategoriLabel}
                          </div>
                        </td>

                        {/* Item & Quality */}
                        <td className="py-3 px-3 align-top">
                          <div className="font-black text-slate-900 dark:text-slate-100 text-[13px]">
                            {row.namaBarang}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="font-semibold text-slate-400">Standar Mutu:</span>{' '}
                            <span className="font-bold">{row.kualitas}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {row.supplierPetugas} &middot; Penerima: {row.petugasPenerima}
                          </div>
                          {row.catatanSupplier && (
                            <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-[11px] text-amber-900 dark:text-amber-200">
                              Catatan Supplier: {row.catatanSupplier}
                            </div>
                          )}
                        </td>

                        {/* Volume */}
                        <td className="py-3 px-3 align-top text-right tabular-nums whitespace-nowrap">
                          <div className="font-black text-slate-900 dark:text-slate-100">
                            {row.qtyRealisasi} {row.satuan}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            RAB: {row.qtyRencana > 0 ? `${row.qtyRencana} ${row.satuan}` : '-'}
                          </div>
                          <div
                            className={`text-[10px] font-bold mt-1 ${
                              row.statusKesesuaian === 'Sesuai'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : row.statusKesesuaian === 'Tambahan'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            RAB: {row.statusKesesuaian}
                          </div>
                        </td>

                        {/* Price & Total */}
                        <td className="py-3 px-3 align-top text-right tabular-nums whitespace-nowrap">
                          <div className="font-black text-slate-900 dark:text-slate-100">
                            {formatRupiah(row.totalRealisasi)}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            @ {formatRupiah(row.hargaSatuanRiil)} / {row.satuan}
                          </div>
                        </td>

                        {/* Supplier Status */}
                        <td className="py-3 px-3 align-top text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap border ${
                              isConfirmed
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                : isRevision
                                  ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                            }`}
                          >
                            {isConfirmed ? (
                              <Icons.CheckCircle2 className="w-3.5 h-3.5" />
                            ) : isRevision ? (
                              <Icons.AlertTriangle className="w-3.5 h-3.5" />
                            ) : (
                              <Icons.Clock className="w-3.5 h-3.5" />
                            )}
                            <span>{row.statusKonfirmasi}</span>
                          </span>
                          {row.dikonfirmasiOleh && (
                            <div className="text-[10px] text-slate-400 mt-1">
                              Oleh {row.dikonfirmasiOleh}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-3 align-top">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleSaveSingleStatus(row, 'Dikonfirmasi Sesuai')}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-all ${
                                isConfirmed
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              }`}
                            >
                              <Icons.Check className="w-3.5 h-3.5" />
                              <span>{isSaving ? '...' : 'Sesuai'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openDetailModal(row)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              title="Cek gambar acuan, catat revisi, atau unggah foto"
                            >
                              <Icons.Eye className="w-3.5 h-3.5" />
                              <span>Detail / Foto</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* MOBILE CARD LIST */}
          <div className="md:hidden space-y-3">
            {filteredRows.map((row) => {
              const isSaving = savingId === row.id;
              const isConfirmed = row.statusKonfirmasi === 'Dikonfirmasi Sesuai';
              const isRevision = row.statusKonfirmasi === 'Perlu Revisi';

              return (
                <div
                  key={`${row.jenisRealisasi}_${row.id}`}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border p-4 shadow-2xs space-y-3 ${
                    isConfirmed
                      ? 'border-emerald-300 dark:border-emerald-800'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {row.resolvedImageUrl ? (
                      <button
                        type="button"
                        onClick={() => openDetailModal(row)}
                        className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 relative cursor-pointer"
                      >
                        <img
                          src={row.resolvedImageUrl}
                          alt={row.namaBarang}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          quickUploadTargetRowRef.current = row;
                          quickFileInputRef.current?.click();
                        }}
                        className="w-20 h-20 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex flex-col items-center justify-center gap-1 text-slate-400 shrink-0 cursor-pointer"
                      >
                        <Icons.ImagePlus className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Foto Acuan</span>
                      </button>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span
                          className={
                            row.jenisRealisasi === 'Bahan Baku'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {row.jenisRealisasi} &middot; {formatDateIndoShort(row.tanggal)}
                        </span>
                      </div>

                      <h3 className="font-black text-slate-900 dark:text-slate-100 text-sm mt-0.5">
                        {row.namaBarang}
                      </h3>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Mutu: <strong className="text-slate-700 dark:text-slate-200">{row.kualitas}</strong>
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                        <span className="font-black text-slate-900 dark:text-slate-100">
                          {row.qtyRealisasi} {row.satuan}
                        </span>
                        <span className="text-slate-400">&middot;</span>
                        <span className="font-black text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(row.totalRealisasi)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {row.catatanSupplier && (
                    <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-[11px] text-amber-900 dark:text-amber-200">
                      Catatan: {row.catatanSupplier}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        isConfirmed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : isRevision
                            ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                            : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {row.statusKonfirmasi}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSaveSingleStatus(row, 'Dikonfirmasi Sesuai')}
                        className="min-h-[44px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Icons.Check className="w-4 h-4" />
                        <span>{isSaving ? '...' : 'Sesuai'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openDetailModal(row)}
                        className="min-h-[44px] px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Icons.Eye className="w-4 h-4" />
                        <span>Detail</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* MODAL DETAIL & ACUAN KUALITAS BARANG */}
      {activeModalRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Acuan Kualitas Barang &middot; {activeModalRow.jenisRealisasi}
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100 truncate">
                  {activeModalRow.namaBarang}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setActiveModalRow(null)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full cursor-pointer"
                aria-label="Tutup modal detail"
              >
                <Icons.X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
              {/* Quality Reference Photo Viewer + Upload */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-slate-900 dark:text-slate-100">
                      Foto Acuan Kualitas Barang
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeModalRow.imageSourceLabel || 'Unggah foto standar mutu agar supplier dapat mencocokkan kualitas'}
                    </p>
                  </div>

                  <div>
                    <input
                      ref={modalFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleModalPhotoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingPhoto}
                      onClick={() => modalFileInputRef.current?.click()}
                      className="min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 hover:border-emerald-500 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Icons.Camera className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{isUploadingPhoto ? 'Memproses...' : modalPhotoUrl ? 'Ganti Foto Acuan' : 'Upload Foto Acuan'}</span>
                    </button>
                  </div>
                </div>

                {modalPhotoUrl && isSafeImageSrc(modalPhotoUrl) ? (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 max-h-72 flex items-center justify-center">
                    <img
                      src={modalPhotoUrl}
                      alt={activeModalRow.namaBarang}
                      referrerPolicy="no-referrer"
                      className="max-h-72 w-auto object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-44 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 gap-2">
                    <Icons.Image className="w-8 h-8" />
                    <span className="text-xs font-semibold">Belum ada gambar acuan kualitas untuk item ini</span>
                  </div>
                )}
              </div>

              {/* Realisasi Specs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 tabular-nums">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Tanggal</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatDateIndoShort(activeModalRow.tanggal)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Rencana (RAB)</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {activeModalRow.qtyRencana > 0 ? `${activeModalRow.qtyRencana} ${activeModalRow.satuan}` : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Realisasi</span>
                  <span className="font-black text-emerald-700 dark:text-emerald-400">
                    {activeModalRow.qtyRealisasi} {activeModalRow.satuan}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Realisasi</span>
                  <span className="font-black text-slate-900 dark:text-slate-100">
                    {formatRupiah(activeModalRow.totalRealisasi)}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Standar Kualitas</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{activeModalRow.kualitas}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Supplier &amp; Penerima</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {activeModalRow.supplierPetugas} &middot; {activeModalRow.petugasPenerima}
                  </span>
                </div>
              </div>

              {/* Status & Supplier Notes Form */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Status Konfirmasi Supplier
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Menunggu Cek', 'Dikonfirmasi Sesuai', 'Perlu Revisi'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setModalStatus(st)}
                        className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          modalStatus === st
                            ? st === 'Dikonfirmasi Sesuai'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : st === 'Perlu Revisi'
                                ? 'bg-rose-600 text-white border-rose-600'
                                : 'bg-amber-600 text-white border-amber-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Catatan Pengecekan / Kualitas Supplier (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={modalNote}
                    onChange={(e) => setModalNote(e.target.value)}
                    placeholder="Contoh: Barang sesuai grade A, berat akurat, siap kirim H-1..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveModalRow(null)}
                className="min-h-[44px] px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingId === activeModalRow.id}
                onClick={handleSaveModal}
                className="min-h-[44px] px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Icons.Save className="w-4 h-4" />
                <span>{savingId === activeModalRow.id ? 'Menyimpan...' : 'Simpan Konfirmasi & Acuan'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KonfirmasiPesananTab;
