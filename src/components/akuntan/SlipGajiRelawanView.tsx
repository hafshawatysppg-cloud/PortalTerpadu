import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Calendar,
  Download,
  FileText,
  Hash,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Users,
  CheckCircle2,
  UserCheck,
  Wallet,
  X,
  Lock,
  Unlock,
  Edit
} from 'lucide-react';
import { MasterDivisi, Petugas } from '../../types';
import { SlipGajiNumberingConfig } from '../../types/akuntan';
import { safeParseJson } from '../../lib/safeJson';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import {
  DEFAULT_SLIP_GAJI_NUMBERING,
  fetchPortalSettingPayload,
  getAkuntanConfigsSnapshot,
  savePortalSettingPayload,
  subscribeOperationalSlice,
  updateAkuntanConfigDoc
} from '../../lib/firestoreOperationalStore';
import {
  resolveKepalaSppgName,
  resolvePengawasKeuanganName
} from '../../utils/divisiDistribusiHelper';
import {
  SlipGajiRelawanData,
  downloadAllSlipGajiOfficialPdf,
  downloadSlipGajiOfficialPdf,
  formatAngkaKehadiran,
  formatNomorSlipGaji,
  formatTanggalIndoLong,
  formatTerbilangRupiah,
  getRomanMonthFromDate,
  getYearFromDate,
  padNomorUrutSurat,
  printAllSlipGajiDirectly,
  printSlipGajiDirectly
} from '../../utils/slipGajiPrintHelper';

interface SlipGajiPeriodeItem {
  petugasId: string;
  nomor: string;
  nama: string;
  jabatan: string;
  status: string;
  namaBank?: string;
  nomorRekening?: string;
  gajiHarian: number;
  totalKehadiran: number;
  totalGaji: number;
  tanggalHadir: string[];
}

interface SlipGajiPeriodeResponse {
  startDate: string;
  endDate: string;
  recordedDates: string[];
  totalPetugas: number;
  totalHadirKeseluruhan: number;
  totalGajiKeseluruhan: number;
  items: SlipGajiPeriodeItem[];
}

interface LockedSlipPeriodeSnapshot {
  periodKey: string;
  startDate: string;
  endDate: string;
  locked: boolean;
  syncedAt: string;
  data: SlipGajiPeriodeResponse;
}

const SLIP_SNAPSHOT_SETTING_KEY = 'slip_gaji_locked_snapshots';

interface SlipGajiRelawanViewProps {
  defaultDate?: string;
  onToast?: (msg: string, type?: 'success' | 'error') => void;
  externalSyncTrigger?: number;
  onLockStateChange?: (state: { isLocked: boolean; isSyncing: boolean }) => void;
}

function getMondayOfWeek(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().split('T')[0];
}

function addDaysIso(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split('T')[0];
}

function formatRupiah(val: number): string {
  return 'Rp ' + Math.round(Number(val || 0)).toLocaleString('id-ID');
}

export const SlipGajiRelawanView: React.FC<SlipGajiRelawanViewProps> = ({
  defaultDate,
  onToast,
  externalSyncTrigger = 0,
  onLockStateChange
}) => {
  const initialRefDate = defaultDate || new Date().toISOString().split('T')[0];

  const [startDate, setStartDate] = useState<string>(() => getMondayOfWeek(initialRefDate));
  const [endDate, setEndDate] = useState<string>(() => initialRefDate);
  const [tanggalCetak, setTanggalCetak] = useState<string>(() => initialRefDate);
  const [isTanggalCetakManual, setIsTanggalCetakManual] = useState<boolean>(false);

  const initialNumbering = useMemo<SlipGajiNumberingConfig>(() => {
    const cfg = getAkuntanConfigsSnapshot()?.slipGajiNumbering;
    return {
      ...DEFAULT_SLIP_GAJI_NUMBERING,
      ...(cfg || {})
    };
  }, []);

  const [startNumberSetting, setStartNumberSetting] = useState<number>(
    () => Math.max(1, Number(initialNumbering.startNumber ?? initialNumbering.nextNomorUrut) || 67)
  );
  const [nextNomorUrutSetting, setNextNomorUrutSetting] = useState<number>(
    () => Math.max(1, Number(initialNumbering.nextNomorUrut) || 67)
  );
  const [digitLength, setDigitLength] = useState<number>(() => initialNumbering.digitLength || 3);
  const [kodeJenisSurat, setKodeJenisSurat] = useState<string>(
    () => initialNumbering.kodeJenis || 'SLIP.GAJI'
  );
  const [kodeInstansi, setKodeInstansi] = useState<string>(
    () => initialNumbering.kodeInstansi || 'SPPG-TMG'
  );
  const [resetMonthly, setResetMonthly] = useState<boolean>(
    () => initialNumbering.resetMonthly !== false
  );
  const [lastPeriodKey, setLastPeriodKey] = useState<string>(
    () => initialNumbering.lastPeriodKey || ''
  );
  const [autoIncrementAfterPrint, setAutoIncrementAfterPrint] = useState<boolean>(
    () => initialNumbering.autoIncrementAfterPrint !== false
  );

  const [isNumberingModalOpen, setIsNumberingModalOpen] = useState<boolean>(false);
  const isModalOpenRef = useRef<boolean>(false);
  useEffect(() => {
    isModalOpenRef.current = isNumberingModalOpen;
  }, [isNumberingModalOpen]);

  const [modalNumberConfig, setModalNumberConfig] = useState<{
    startNumber: number;
    nextNomorUrut: number;
    digitLength: number;
    kodeJenis: string;
    kodeInstansi: string;
    resetMonthly: boolean;
    autoIncrementAfterPrint: boolean;
  }>({
    startNumber: 67,
    nextNomorUrut: 67,
    digitLength: 3,
    kodeJenis: 'SLIP.GAJI',
    kodeInstansi: 'SPPG-TMG',
    resetMonthly: true,
    autoIncrementAfterPrint: true
  });

  const [savingNumbering, setSavingNumbering] = useState<boolean>(false);
  const [sessionIssuedSeqMap, setSessionIssuedSeqMap] = useState<Record<string, number>>({});

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyAttending, setOnlyAttending] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [isSyncingSlip, setIsSyncingSlip] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [periodeData, setPeriodeData] = useState<SlipGajiPeriodeResponse | null>(null);
  const [selectedPetugasId, setSelectedPetugasId] = useState<string>('');
  const [snapshotsLoaded, setSnapshotsLoaded] = useState<boolean>(false);
  const [lockedSnapshots, setLockedSnapshots] = useState<Record<string, LockedSlipPeriodeSnapshot>>({});

  // Sinkronisasi pengaturan nomor surat dari AkuntanConfig (MySQL + Snapshot)
  useEffect(() => {
    const applyConfig = () => {
      if (isModalOpenRef.current) return;
      const cfg = {
        ...DEFAULT_SLIP_GAJI_NUMBERING,
        ...(getAkuntanConfigsSnapshot()?.slipGajiNumbering || {})
      };
      const safeDigits = Math.max(2, Math.min(6, Number(cfg.digitLength) || 3));
      const safeNext = Math.max(1, Number(cfg.nextNomorUrut) || 67);
      const safeStart = Math.max(1, Number(cfg.startNumber ?? cfg.nextNomorUrut) || 67);
      setDigitLength(safeDigits);
      setStartNumberSetting(safeStart);
      setNextNomorUrutSetting(safeNext);
      setKodeJenisSurat(cfg.kodeJenis || 'SLIP.GAJI');
      setKodeInstansi(cfg.kodeInstansi || 'SPPG-TMG');
      setResetMonthly(cfg.resetMonthly !== false);
      setLastPeriodKey(cfg.lastPeriodKey || '');
      setAutoIncrementAfterPrint(cfg.autoIncrementAfterPrint !== false);
    };

    applyConfig();
    const unsub = subscribeOperationalSlice('akuntanConfigs', applyConfig);
    return () => unsub();
  }, []);

  // Sinkron tanggal cetak otomatis ke endDate selama belum diubah manual
  useEffect(() => {
    if (!isTanggalCetakManual) {
      setTanggalCetak(endDate);
    }
  }, [endDate, isTanggalCetakManual]);

  const activePeriodKey = useMemo(() => {
    const clean = String(tanggalCetak || '').trim();
    if (/^\d{4}-\d{2}/.test(clean)) {
      return resetMonthly ? clean.slice(0, 7) : clean.slice(0, 4);
    }
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return resetMonthly ? `${y}-${m}` : String(y);
  }, [tanggalCetak, resetMonthly]);

  // Reset status cetak per-sesi saat rentang tanggal atau periode nomor berubah
  useEffect(() => {
    setSessionIssuedSeqMap({});
  }, [startDate, endDate, activePeriodKey]);

  // Tarik Master Divisi secara real-time + fallback server REST
  const [masterDivisiFallback, setMasterDivisiFallback] = useState<MasterDivisi[]>([]);
  const fetchDivisiFallback = useCallback(async (): Promise<MasterDivisi[]> => {
    try {
      const res = await fetch('/api/v1/master/divisi');
      if (!res.ok) return [];
      const json = await safeParseJson<{ success?: boolean; data?: MasterDivisi[] }>(res);
      return Array.isArray(json?.data) ? json.data : [];
    } catch {
      return [];
    }
  }, []);

  const { data: realtimeDivisiList } = useFirestoreRealtime<MasterDivisi>(
    'divisi',
    fetchDivisiFallback
  );

  useEffect(() => {
    let active = true;
    fetchDivisiFallback().then((rows) => {
      if (active && rows.length > 0) setMasterDivisiFallback(rows);
    });
    return () => {
      active = false;
    };
  }, [fetchDivisiFallback]);

  const effectiveDivisiList = useMemo(
    () => (realtimeDivisiList.length > 0 ? realtimeDivisiList : masterDivisiFallback),
    [realtimeDivisiList, masterDivisiFallback]
  );

  // Tarik Daftar Petugas real-time + fallback REST agar Nama Bank & No Rekening selalu sinkron
  const [petugasFallback, setPetugasFallback] = useState<Petugas[]>([]);
  const fetchPetugasFallback = useCallback(async (): Promise<Petugas[]> => {
    try {
      const res = await fetch('/api/petugas');
      if (!res.ok) return [];
      const json = await safeParseJson<{ success?: boolean; data?: Petugas[] }>(res);
      return Array.isArray(json?.data) ? json.data : [];
    } catch {
      return [];
    }
  }, []);

  const { data: realtimePetugasList } = useFirestoreRealtime<Petugas>(
    'petugas',
    fetchPetugasFallback
  );

  useEffect(() => {
    let active = true;
    fetchPetugasFallback().then((rows) => {
      if (active && rows.length > 0) setPetugasFallback(rows);
    });
    return () => {
      active = false;
    };
  }, [fetchPetugasFallback]);

  const effectivePetugasList = useMemo(
    () => (realtimePetugasList.length > 0 ? realtimePetugasList : petugasFallback),
    [realtimePetugasList, petugasFallback]
  );

  const petugasLookup = useMemo(() => {
    const byId = new Map<string, Petugas>();
    const byNama = new Map<string, Petugas>();
    effectivePetugasList.forEach((p) => {
      if (p.id) byId.set(p.id, p);
      if (p.nama) byNama.set(p.nama.trim().toLowerCase(), p);
    });
    return { byId, byNama };
  }, [effectivePetugasList]);

  const pengawasKeuangan = useMemo(
    () => resolvePengawasKeuanganName(effectiveDivisiList, 'Muhammad Fadil, S.Akun'),
    [effectiveDivisiList]
  );

  const kepalaSppg = useMemo(
    () => resolveKepalaSppgName(effectiveDivisiList, 'Sri Rohayu, S.Pd'),
    [effectiveDivisiList]
  );

  const normalizedRange = useMemo(() => {
    const cleanStart = startDate <= endDate ? startDate : endDate;
    const cleanEnd = startDate <= endDate ? endDate : startDate;
    return {
      cleanStart,
      cleanEnd,
      periodKey: `${cleanStart}__${cleanEnd}`
    };
  }, [startDate, endDate]);

  const currentSnapshot = lockedSnapshots[normalizedRange.periodKey];
  const isPeriodeLocked = Boolean(currentSnapshot?.locked);

  useEffect(() => {
    onLockStateChange?.({ isLocked: isPeriodeLocked, isSyncing: isSyncingSlip });
  }, [isPeriodeLocked, isSyncingSlip, onLockStateChange]);

  useEffect(() => {
    let active = true;
    fetchPortalSettingPayload<Record<string, LockedSlipPeriodeSnapshot>>(SLIP_SNAPSHOT_SETTING_KEY)
      .then((payload) => {
        if (!active) return;
        if (payload && typeof payload === 'object') {
          setLockedSnapshots(payload);
        }
      })
      .finally(() => {
        if (active) setSnapshotsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistSnapshotMap = useCallback(async (nextMap: Record<string, LockedSlipPeriodeSnapshot>) => {
    const entries = Object.entries(nextMap).sort((a, b) =>
      String(b[1]?.syncedAt || '').localeCompare(String(a[1]?.syncedAt || ''))
    );
    const trimmedMap = Object.fromEntries(entries.slice(0, 25));
    setLockedSnapshots(trimmedMap);
    await savePortalSettingPayload(SLIP_SNAPSHOT_SETTING_KEY, trimmedMap, 'akuntan');
  }, []);

  const loadLivePeriodeData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/petugas/slip-gaji/periode?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await safeParseJson<{ success?: boolean; data?: SlipGajiPeriodeResponse; message?: string }>(res);
      if (json?.success && json.data) {
        setPeriodeData(json.data);
        setSelectedPetugasId((prev) => {
          const items = json.data!.items;
          if (prev && items.some((it) => it.petugasId === prev)) return prev;
          const firstPresent = items.find((it) => it.totalKehadiran > 0);
          return firstPresent?.petugasId || items[0]?.petugasId || '';
        });
      }
    } catch (err: any) {
      console.error('Error fetching periode slip gaji:', err);
      onToast?.(err?.message || 'Gagal memuat akumulasi slip gaji periode', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, onToast]);

  const fetchPeriodeData = useCallback(async () => {
    if (!snapshotsLoaded) return;
    const snap = lockedSnapshots[normalizedRange.periodKey];
    if (snap?.data) {
      setPeriodeData(snap.data);
      setSelectedPetugasId((prev) => {
        const items = snap.data.items || [];
        if (prev && items.some((it) => it.petugasId === prev)) return prev;
        const firstPresent = items.find((it) => it.totalKehadiran > 0);
        return firstPresent?.petugasId || items[0]?.petugasId || '';
      });
      return;
    }

    await loadLivePeriodeData();
  }, [snapshotsLoaded, lockedSnapshots, normalizedRange.periodKey, loadLivePeriodeData]);

  useEffect(() => {
    fetchPeriodeData();
  }, [fetchPeriodeData]);

  const handleSyncSlipPetugas = useCallback(async () => {
    if (isPeriodeLocked) {
      onToast?.(
        'Slip Gaji periode ini sudah terkunci. Klik "Edit Data" terlebih dahulu untuk menyinkronkan ulang dari Daftar Petugas.'
      );
      return;
    }
    if (isSyncingSlip) return;

    setIsSyncingSlip(true);
    try {
      const [petRows, periodeRes] = await Promise.all([
        fetchPetugasFallback(),
        fetch(
          `/api/petugas/slip-gaji/periode?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
        )
      ]);
      if (petRows.length > 0) {
        setPetugasFallback(petRows);
      }
      if (!periodeRes.ok) throw new Error(`HTTP ${periodeRes.status}`);
      const json = await safeParseJson<{ success?: boolean; data?: SlipGajiPeriodeResponse; message?: string }>(
        periodeRes
      );
      if (!json?.success || !json.data) {
        throw new Error(json?.message || 'Data periode slip gaji tidak tersedia');
      }

      const freshPetugas = petRows.length > 0 ? petRows : effectivePetugasList;
      const petById = new Map<string, Petugas>();
      const petByNomor = new Map<string, Petugas>();
      const petByNama = new Map<string, Petugas>();
      freshPetugas.forEach((p) => {
        if (p.id) petById.set(p.id, p);
        if (p.nomor) petByNomor.set(String(p.nomor).trim().toLowerCase(), p);
        if (p.nama) petByNama.set(p.nama.trim().toLowerCase(), p);
      });

      let totalGajiKeseluruhan = 0;
      const syncedItems: SlipGajiPeriodeItem[] = json.data.items.map((it) => {
        const matched =
          petById.get(it.petugasId) ||
          (it.nomor ? petByNomor.get(String(it.nomor).trim().toLowerCase()) : undefined) ||
          petByNama.get(it.nama.trim().toLowerCase());
        const gajiHarian = matched
          ? Math.max(0, Number(matched.besaranGaji ?? it.gajiHarian ?? 0))
          : Math.max(0, Number(it.gajiHarian ?? 0));
        const totalGaji = Math.round(Number(it.totalKehadiran || 0) * gajiHarian);
        totalGajiKeseluruhan += totalGaji;
        return {
          ...it,
          nomor: matched?.nomor || it.nomor,
          nama: matched?.nama || it.nama,
          jabatan: matched?.jabatan || it.jabatan,
          status: matched?.status || it.status,
          namaBank: String(matched?.namaBank ?? it.namaBank ?? '').trim() || '-',
          nomorRekening: String(matched?.nomorRekening ?? it.nomorRekening ?? '').trim() || '-',
          gajiHarian,
          totalGaji
        };
      });

      const syncedResponse: SlipGajiPeriodeResponse = {
        ...json.data,
        totalGajiKeseluruhan,
        items: syncedItems
      };

      const nextSnapshot: LockedSlipPeriodeSnapshot = {
        periodKey: normalizedRange.periodKey,
        startDate: normalizedRange.cleanStart,
        endDate: normalizedRange.cleanEnd,
        locked: true,
        syncedAt: new Date().toISOString(),
        data: syncedResponse
      };

      await persistSnapshotMap({
        ...lockedSnapshots,
        [normalizedRange.periodKey]: nextSnapshot
      });
      setPeriodeData(syncedResponse);
      setSelectedPetugasId((prev) => {
        if (prev && syncedItems.some((it) => it.petugasId === prev)) return prev;
        const firstPresent = syncedItems.find((it) => it.totalKehadiran > 0);
        return firstPresent?.petugasId || syncedItems[0]?.petugasId || '';
      });
      onToast?.(
        `Berhasil menyinkronkan ${syncedItems.length} slip gaji dari data terbaru Daftar Petugas & mengunci periode ${normalizedRange.cleanStart} s/d ${normalizedRange.cleanEnd}!`
      );
    } catch (err: any) {
      console.error('Gagal menyinkronkan slip gaji dari Daftar Petugas:', err);
      onToast?.(err?.message || 'Gagal menyinkronkan Slip Gaji dari Daftar Petugas', 'error');
    } finally {
      setIsSyncingSlip(false);
    }
  }, [
    isPeriodeLocked,
    isSyncingSlip,
    fetchPetugasFallback,
    startDate,
    endDate,
    effectivePetugasList,
    normalizedRange,
    persistSnapshotMap,
    lockedSnapshots,
    onToast
  ]);

  const handleUnlockPeriode = useCallback(async () => {
    const existing = lockedSnapshots[normalizedRange.periodKey];
    if (!existing) return;
    try {
      await persistSnapshotMap({
        ...lockedSnapshots,
        [normalizedRange.periodKey]: {
          ...existing,
          locked: false
        }
      });
      onToast?.(
        `Kunci Slip Gaji periode ${normalizedRange.cleanStart} s/d ${normalizedRange.cleanEnd} dibuka. Klik "Sinkronkan Slip Petugas" untuk memperbarui & mengunci ulang.`
      );
    } catch (err: any) {
      onToast?.(err?.message || 'Gagal membuka kunci Slip Gaji periode ini', 'error');
    }
  }, [lockedSnapshots, normalizedRange, persistSnapshotMap, onToast]);

  const prevSyncTriggerRef = useRef<number>(externalSyncTrigger);
  useEffect(() => {
    if (externalSyncTrigger > prevSyncTriggerRef.current) {
      prevSyncTriggerRef.current = externalSyncTrigger;
      void handleSyncSlipPetugas();
    }
  }, [externalSyncTrigger, handleSyncSlipPetugas]);

  const filteredItems = useMemo(() => {
    const items = periodeData?.items || [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
      if (onlyAttending && it.totalKehadiran <= 0) return false;
      if (!q) return true;
      return (
        it.nama.toLowerCase().includes(q) ||
        it.jabatan.toLowerCase().includes(q) ||
        String(it.nomor).toLowerCase().includes(q)
      );
    });
  }, [periodeData, searchQuery, onlyAttending]);

  const selectedIndex = useMemo(() => {
    const idx = filteredItems.findIndex((it) => it.petugasId === selectedPetugasId);
    return idx >= 0 ? idx : 0;
  }, [filteredItems, selectedPetugasId]);

  const selectedItem = filteredItems[selectedIndex] || periodeData?.items[0] || null;

  const baseSeqNum = useMemo(() => {
    // Jika reset bulanan/tahunan aktif dan periode berubah dari periode terakhir tersimpan, kembali ke Nomor Urut Awal
    if (lastPeriodKey && lastPeriodKey !== activePeriodKey) {
      return Math.max(1, Number(startNumberSetting) || 1);
    }
    return Math.max(1, Number(nextNomorUrutSetting) || 1);
  }, [lastPeriodKey, activePeriodKey, startNumberSetting, nextNomorUrutSetting]);

  // Tetapkan nomor urut surat otomatis per karyawan sesuai urutan daftar
  // Karyawan yang sudah tercetak pada sesi ini mempertahankan nomor yang terbit agar karyawan berikutnya tidak melompat
  const assignedSeqMap = useMemo(() => {
    const map: Record<string, number> = {};
    let unprintedOffset = 0;
    filteredItems.forEach((item) => {
      const alreadyIssued = sessionIssuedSeqMap[item.petugasId];
      if (typeof alreadyIssued === 'number' && Number.isFinite(alreadyIssued)) {
        map[item.petugasId] = alreadyIssued;
      } else {
        map[item.petugasId] = baseSeqNum + unprintedOffset;
        unprintedOffset += 1;
      }
    });
    return map;
  }, [filteredItems, sessionIssuedSeqMap, baseSeqNum]);

  const buildSlipDataWithSeq = useCallback(
    (item: SlipGajiPeriodeItem, seqNum: number): SlipGajiRelawanData => {
      const matchedPetugas = isPeriodeLocked
        ? undefined
        : petugasLookup.byId.get(item.petugasId) ||
          petugasLookup.byNama.get(item.nama.trim().toLowerCase());
      const resolvedBank =
        String(matchedPetugas?.namaBank ?? item.namaBank ?? '').trim() || '-';
      const resolvedRekening =
        String(matchedPetugas?.nomorRekening ?? item.nomorRekening ?? '').trim() || '-';

      return {
        nomorUrut: padNomorUrutSurat(seqNum, digitLength),
        digitLength,
        kodeJenis: kodeJenisSurat,
        kodeInstansi,
        tanggalCetak,
        startDate: startDate <= endDate ? startDate : endDate,
        endDate: startDate <= endDate ? endDate : startDate,
        nama: item.nama,
        jabatan: item.jabatan,
        totalKehadiran: item.totalKehadiran,
        gajiHarian: item.gajiHarian,
        totalGaji: item.totalGaji,
        namaBank: resolvedBank,
        nomorRekening: resolvedRekening,
        pengawasKeuangan,
        kepalaSppg
      };
    },
    [
      isPeriodeLocked,
      digitLength,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      startDate,
      endDate,
      pengawasKeuangan,
      kepalaSppg,
      petugasLookup
    ]
  );

  const selectedSlipData = useMemo(() => {
    if (!selectedItem) return null;
    const seqNum = assignedSeqMap[selectedItem.petugasId] ?? baseSeqNum + selectedIndex;
    return buildSlipDataWithSeq(selectedItem, seqNum);
  }, [selectedItem, assignedSeqMap, baseSeqNum, selectedIndex, buildSlipDataWithSeq]);

  const allBatchSlips = useMemo(() => {
    return filteredItems.map((it, idx) => {
      const seqNum = assignedSeqMap[it.petugasId] ?? baseSeqNum + idx;
      return buildSlipDataWithSeq(it, seqNum);
    });
  }, [filteredItems, assignedSeqMap, baseSeqNum, buildSlipDataWithSeq]);

  const persistNumberingConfig = useCallback(
    async (
      nextSeq: number,
      silent: boolean = false,
      override?: {
        startNumber?: number;
        digitLength?: number;
        kodeJenis?: string;
        kodeInstansi?: string;
        resetMonthly?: boolean;
        autoIncrementAfterPrint?: boolean;
      }
    ) => {
      const cleanJenis =
        String(override?.kodeJenis ?? kodeJenisSurat ?? 'SLIP.GAJI').trim().toUpperCase() ||
        'SLIP.GAJI';
      const cleanInstansi =
        String(override?.kodeInstansi ?? kodeInstansi ?? 'SPPG-TMG').trim().toUpperCase() ||
        'SPPG-TMG';
      const safeDigits = Math.max(
        2,
        Math.min(6, Number(override?.digitLength ?? digitLength) || 3)
      );
      const safeNextSeq = Math.max(1, Math.round(Number(nextSeq) || 1));
      const safeStartSeq = Math.max(
        1,
        Math.round(Number(override?.startNumber ?? startNumberSetting) || 1)
      );
      const nextResetMonthly =
        override?.resetMonthly !== undefined ? override.resetMonthly : resetMonthly;
      const nextAutoInc =
        override?.autoIncrementAfterPrint !== undefined
          ? override.autoIncrementAfterPrint
          : autoIncrementAfterPrint;
      const periodKeyToSave = /^\d{4}-\d{2}/.test(String(tanggalCetak || '').trim())
        ? nextResetMonthly
          ? tanggalCetak.slice(0, 7)
          : tanggalCetak.slice(0, 4)
        : activePeriodKey;

      const payload: SlipGajiNumberingConfig = {
        startNumber: safeStartSeq,
        nextNomorUrut: safeNextSeq,
        digitLength: safeDigits,
        kodeJenis: cleanJenis,
        kodeInstansi: cleanInstansi,
        resetMonthly: nextResetMonthly,
        lastPeriodKey: periodKeyToSave,
        autoIncrementAfterPrint: nextAutoInc,
        updatedAt: new Date().toISOString()
      };

      setStartNumberSetting(safeStartSeq);
      setNextNomorUrutSetting(safeNextSeq);
      setDigitLength(safeDigits);
      setKodeJenisSurat(cleanJenis);
      setKodeInstansi(cleanInstansi);
      setResetMonthly(nextResetMonthly);
      setLastPeriodKey(periodKeyToSave);
      setAutoIncrementAfterPrint(nextAutoInc);

      await updateAkuntanConfigDoc({ slipGajiNumbering: payload });
      if (!silent) {
        const preview = formatNomorSlipGaji(
          safeNextSeq,
          cleanJenis,
          cleanInstansi,
          tanggalCetak,
          safeDigits
        );
        onToast?.(`Pengaturan penomoran surat Slip Gaji disimpan! Nomor aktif: ${preview}`);
      }
    },
    [
      kodeJenisSurat,
      kodeInstansi,
      digitLength,
      startNumberSetting,
      resetMonthly,
      autoIncrementAfterPrint,
      tanggalCetak,
      activePeriodKey,
      onToast
    ]
  );

  const openNumberingModal = () => {
    setModalNumberConfig({
      startNumber: startNumberSetting,
      nextNomorUrut: baseSeqNum,
      digitLength,
      kodeJenis: kodeJenisSurat,
      kodeInstansi,
      resetMonthly,
      autoIncrementAfterPrint
    });
    setIsNumberingModalOpen(true);
  };

  const handleSaveNumberingModal = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingNumbering(true);
    try {
      setSessionIssuedSeqMap({});
      await persistNumberingConfig(modalNumberConfig.nextNomorUrut, false, {
        startNumber: modalNumberConfig.startNumber,
        digitLength: modalNumberConfig.digitLength,
        kodeJenis: modalNumberConfig.kodeJenis,
        kodeInstansi: modalNumberConfig.kodeInstansi,
        resetMonthly: modalNumberConfig.resetMonthly,
        autoIncrementAfterPrint: modalNumberConfig.autoIncrementAfterPrint
      });
      setIsNumberingModalOpen(false);
    } catch (err: any) {
      onToast?.(err?.message || 'Gagal menyimpan pengaturan penomoran surat', 'error');
    } finally {
      setSavingNumbering(false);
    }
  };

  const advanceAfterSingleIssue = useCallback(
    async (item: SlipGajiPeriodeItem, issuedSeq: number) => {
      if (!autoIncrementAfterPrint) return;
      const nextSeq = Math.max(baseSeqNum, issuedSeq + 1);
      setSessionIssuedSeqMap((prev) => ({
        ...prev,
        [item.petugasId]: issuedSeq
      }));
      try {
        await persistNumberingConfig(nextSeq, true);
        const nextPreview = formatNomorSlipGaji(
          nextSeq,
          kodeJenisSurat,
          kodeInstansi,
          tanggalCetak,
          digitLength
        );
        onToast?.(`Nomor urut berikutnya otomatis dilanjutkan ke ${nextPreview}`);
      } catch (err) {
        console.error('Gagal memperbarui nomor urut otomatis:', err);
      }
    },
    [
      autoIncrementAfterPrint,
      baseSeqNum,
      persistNumberingConfig,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      digitLength,
      onToast
    ]
  );

  const advanceAfterBatchIssue = useCallback(
    async (slips: SlipGajiRelawanData[]) => {
      if (!autoIncrementAfterPrint || slips.length === 0) return;
      const seqNumbers = slips
        .map((s) => parseInt(String(s.nomorUrut).replace(/\D/g, ''), 10))
        .filter((n) => Number.isFinite(n));
      const highestSeq = seqNumbers.length > 0 ? Math.max(...seqNumbers) : baseSeqNum + slips.length - 1;
      const firstSeq = seqNumbers.length > 0 ? Math.min(...seqNumbers) : baseSeqNum;
      const nextSeq = highestSeq + 1;

      setSessionIssuedSeqMap({});
      try {
        await persistNumberingConfig(nextSeq, true);
        onToast?.(
          `${slips.length} slip (${padNomorUrutSurat(firstSeq, digitLength)} s/d ${padNomorUrutSurat(highestSeq, digitLength)}) diterbitkan. Urutan berikutnya otomatis ke ${padNomorUrutSurat(nextSeq, digitLength)}.`
        );
      } catch (err) {
        console.error('Gagal memperbarui nomor urut batch:', err);
      }
    },
    [autoIncrementAfterPrint, baseSeqNum, digitLength, persistNumberingConfig, onToast]
  );

  const handleApplyPreset = (preset: 'today' | 'week' | 'month') => {
    const ref = defaultDate || new Date().toISOString().split('T')[0];
    if (preset === 'today') {
      setStartDate(ref);
      setEndDate(ref);
    } else if (preset === 'week') {
      setStartDate(addDaysIso(ref, -6));
      setEndDate(ref);
    } else if (preset === 'month') {
      const parts = ref.split('-');
      if (parts.length === 3) {
        setStartDate(`${parts[0]}-${parts[1]}-01`);
        setEndDate(ref);
      }
    }
  };

  const handlePrintSingle = async () => {
    if (!selectedSlipData || !selectedItem) return;
    const issuedSeq = assignedSeqMap[selectedItem.petugasId] ?? baseSeqNum + selectedIndex;
    printSlipGajiDirectly(selectedSlipData);
    await advanceAfterSingleIssue(selectedItem, issuedSeq);
  };

  const handlePrintAll = async () => {
    if (allBatchSlips.length === 0) {
      onToast?.('Tidak ada data karyawan pada daftar terfilter untuk dicetak.', 'error');
      return;
    }
    printAllSlipGajiDirectly(allBatchSlips);
    await advanceAfterBatchIssue(allBatchSlips);
  };

  const handleDownloadSinglePdf = async () => {
    if (!selectedSlipData || !selectedItem) return;
    const issuedSeq = assignedSeqMap[selectedItem.petugasId] ?? baseSeqNum + selectedIndex;
    setDownloadingPdf(true);
    try {
      await downloadSlipGajiOfficialPdf(selectedSlipData);
      onToast?.(`PDF Slip Gaji ${selectedSlipData.nama} berhasil diunduh.`);
      await advanceAfterSingleIssue(selectedItem, issuedSeq);
    } catch (err: any) {
      onToast?.(err?.message || 'Gagal membuat PDF Slip Gaji', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (allBatchSlips.length === 0) {
      onToast?.('Tidak ada data karyawan untuk diunduh.', 'error');
      return;
    }
    setDownloadingPdf(true);
    try {
      await downloadAllSlipGajiOfficialPdf(allBatchSlips);
      if (!autoIncrementAfterPrint) {
        onToast?.(`PDF Gabungan ${allBatchSlips.length} Slip Gaji berhasil diunduh.`);
      }
      await advanceAfterBatchIssue(allBatchSlips);
    } catch (err: any) {
      onToast?.(err?.message || 'Gagal membuat PDF Gabungan', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const romanPreview = getRomanMonthFromDate(tanggalCetak);
  const yearPreview = getYearFromDate(tanggalCetak);
  const nomorSuratPreview = selectedSlipData
    ? formatNomorSlipGaji(
        selectedSlipData.nomorUrut,
        selectedSlipData.kodeJenis,
        selectedSlipData.kodeInstansi,
        selectedSlipData.tanggalCetak,
        digitLength
      )
    : `${padNomorUrutSurat(baseSeqNum, digitLength)}/${kodeJenisSurat}/${kodeInstansi}/${romanPreview}/${yearPreview}`;

  const nomorBerikutnyaSingle = useMemo(() => {
    const currentSeq = selectedItem
      ? assignedSeqMap[selectedItem.petugasId] ?? baseSeqNum + selectedIndex
      : baseSeqNum;
    return formatNomorSlipGaji(
      currentSeq + 1,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      digitLength
    );
  }, [
    selectedItem,
    assignedSeqMap,
    baseSeqNum,
    selectedIndex,
    kodeJenisSurat,
    kodeInstansi,
    tanggalCetak,
    digitLength
  ]);

  const nomorBerikutnyaBatch = useMemo(() => {
    const count = Math.max(1, allBatchSlips.length);
    const highestSeq =
      allBatchSlips.length > 0
        ? Math.max(
            ...allBatchSlips.map(
              (s) => parseInt(String(s.nomorUrut).replace(/\D/g, ''), 10) || baseSeqNum
            )
          )
        : baseSeqNum + count - 1;
    return formatNomorSlipGaji(
      highestSeq + 1,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      digitLength
    );
  }, [allBatchSlips, baseSeqNum, kodeJenisSurat, kodeInstansi, tanggalCetak, digitLength]);

  const issuedCountInSession = Object.keys(sessionIssuedSeqMap).length;

  return (
    <div className="space-y-5">
      {/* Control Panel: Rentang Tanggal Periode & Tanggal Cetak */}
      <div className="bg-slate-50/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-600" />
                <span>Periode &amp; Dokumen Slip Gaji (Tanda Terima Upah Relawan)</span>
              </h3>
              {isPeriodeLocked ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                  <Lock className="w-3 h-3" />
                  Terkunci (Sinkron Manual)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-300 dark:border-teal-800">
                  <Unlock className="w-3 h-3" />
                  Belum Terkunci
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isPeriodeLocked
                ? 'Data periode ini telah dikunci sehingga tidak otomatis berubah jika ada pembaruan di menu Daftar Petugas. Klik "Edit Data" lalu "Sinkronkan Slip Petugas" untuk memperbarui.'
                : 'Klik "Sinkronkan Slip Petugas" untuk menarik data terbaru dari Daftar Petugas & mengunci rincian slip periode ini agar tidak berubah otomatis.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleApplyPreset('today')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-500 cursor-pointer"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('week')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-500 cursor-pointer"
            >
              7 Hari Terakhir
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('month')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-500 cursor-pointer"
            >
              Bulan Ini
            </button>
            {isPeriodeLocked && (
              <button
                type="button"
                onClick={handleUnlockPeriode}
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Buka kunci periode ini agar bisa disinkronkan ulang dari Daftar Petugas"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Edit Data</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSyncSlipPetugas}
              disabled={isSyncingSlip || isPeriodeLocked}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                isPeriodeLocked
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
              }`}
              title={
                isPeriodeLocked
                  ? 'Klik "Edit Data" terlebih dahulu untuk menyinkronkan ulang & mengunci dari Daftar Petugas'
                  : 'Sinkronkan rincian slip dengan data terbaru dari menu Daftar Petugas lalu kunci data'
              }
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSlip ? 'animate-spin' : ''}`} />
              <span>{isSyncingSlip ? 'Menyinkronkan...' : '⚡ Sinkronkan Slip Petugas'}</span>
            </button>
            {!isPeriodeLocked && (
              <button
                type="button"
                onClick={loadLivePeriodeData}
                disabled={loading}
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
              </button>
            )}
          </div>
        </div>

        {/* Date Range Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Dari Tanggal (Periode)
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Sampai Tanggal (Periode)
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tanggal Cetak Slip
              </label>
              {isTanggalCetakManual && (
                <button
                  type="button"
                  onClick={() => {
                    setIsTanggalCetakManual(false);
                    setTanggalCetak(endDate);
                  }}
                  className="text-[10px] font-bold text-teal-600 hover:underline cursor-pointer"
                >
                  Auto
                </button>
              )}
            </div>
            <input
              type="date"
              value={tanggalCetak}
              onChange={(e) => {
                setIsTanggalCetakManual(true);
                setTanggalCetak(e.target.value);
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        {/* Ringkasan Sistem Penomoran Surat (Model BAST Penerima Manfaat) */}
        <div className="bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Hash className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Penomoran Surat Resmi Slip Gaji
              </h4>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900 text-amber-300 font-mono">
                {formatNomorSlipGaji(
                  baseSeqNum,
                  kodeJenisSurat,
                  kodeInstansi,
                  tanggalCetak,
                  digitLength
                )}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {resetMonthly ? 'Reset Bulanan Aktif' : 'Reset Tahunan'}
              </span>
              {autoIncrementAfterPrint && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  Auto +1 Setelah Cetak
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                No. Awal Reset:{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {padNomorUrutSurat(startNumberSetting, digitLength)}
                </strong>
              </span>
              {autoIncrementAfterPrint && (
                <>
                  <span>
                    Setelah Cetak Slip Ini:{' '}
                    <strong className="font-mono text-teal-700 dark:text-teal-300">
                      {nomorBerikutnyaSingle}
                    </strong>
                  </span>
                  {allBatchSlips.length > 1 && (
                    <span>
                      Setelah Cetak Semua ({allBatchSlips.length}):{' '}
                      <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                        {nomorBerikutnyaBatch}
                      </strong>
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {issuedCountInSession > 0 && (
              <button
                type="button"
                onClick={() => setSessionIssuedSeqMap({})}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Penanda Tercetak ({issuedCountInSession})</span>
              </button>
            )}
            <button
              type="button"
              onClick={openNumberingModal}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-95 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-2xl border border-slate-200 dark:border-slate-700 transition-all cursor-pointer"
              title="Atur penomoran surat otomatis Slip Gaji seperti sistem penomoran BAST Penerima Manfaat"
            >
              <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>⚙️ Atur Nomor Urut</span>
            </button>
          </div>
        </div>

        {/* Summary Strip & Master Divisi Signer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <Users className="w-4 h-4 text-teal-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Karyawan Terfilter</div>
              <div className="text-sm font-black text-slate-900 dark:text-slate-100 tabular-nums">
                {filteredItems.length} Orang
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <Calendar className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Hari Tercatat di Rentang</div>
              <div className="text-sm font-black text-slate-900 dark:text-slate-100 tabular-nums">
                {periodeData?.recordedDates?.length || 0} Hari Kerja
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Total Gaji Periode</div>
              <div className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                {formatRupiah(
                  filteredItems.reduce((sum, it) => sum + (it.totalGaji || 0), 0)
                )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Master Divisi Penandatangan</div>
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                {pengawasKeuangan} • {kepalaSppg}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Daftar Karyawan (Kiri) + Live Preview A4 (Kanan) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Panel: Employee Selector & Attendance Summary */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Daftar Karyawan & Urutan Surat
            </h4>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAttending}
                onChange={(e) => setOnlyAttending(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>Hanya yang hadir (&gt;0)</span>
            </label>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama karyawan atau jabatan..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          {/* Batch Print / PDF Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintAll}
              disabled={allBatchSlips.length === 0}
              className="flex-1 min-w-[140px] px-3 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-teal-700 dark:hover:bg-teal-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Semua ({allBatchSlips.length})</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadAllPdf}
              disabled={allBatchSlips.length === 0 || downloadingPdf}
              className="flex-1 min-w-[140px] px-3 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF Semua ({allBatchSlips.length})</span>
            </button>
          </div>

          {/* Employee Table */}
          <div className="max-h-[640px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-2 text-center w-9">No</th>
                  <th className="py-2.5 px-2 text-center w-16">No. Surat</th>
                  <th className="py-2.5 px-2.5">Nama / Jabatan</th>
                  <th className="py-2.5 px-2 text-center">Hadir</th>
                  <th className="py-2.5 px-2.5 text-right">Total Gaji</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading && filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">
                      Menghitung akumulasi kehadiran periode...
                    </td>
                  </tr>
                ) : filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">
                      Tidak ada karyawan yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item, idx) => {
                    const isSelected = selectedItem?.petugasId === item.petugasId;
                    const seqNum = assignedSeqMap[item.petugasId] ?? baseSeqNum + idx;
                    const seqPadded = padNomorUrutSurat(seqNum, digitLength);
                    const wasIssuedInSession =
                      typeof sessionIssuedSeqMap[item.petugasId] === 'number';
                    return (
                      <tr
                        key={item.petugasId}
                        onClick={() => setSelectedPetugasId(item.petugasId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-teal-50 dark:bg-teal-950/60'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-2 text-center font-bold text-slate-500 tabular-nums">
                          {item.nomor || idx + 1}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-md font-mono text-[11px] font-black tabular-nums ${
                              wasIssuedInSession
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                            title={
                              wasIssuedInSession
                                ? 'Sudah dicetak / diunduh pada sesi ini'
                                : 'Nomor urut surat otomatis'
                            }
                          >
                            {seqPadded}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5">
                          <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span className="truncate">{item.nama}</span>
                            {isSelected && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {item.jabatan} • {formatRupiah(item.gajiHarian)}/hari
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                              item.totalKehadiran > 0
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {formatAngkaKehadiran(item.totalKehadiran)}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-black text-slate-900 dark:text-slate-100 tabular-nums">
                          {Math.round(item.totalGaji).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Panel: Exact PDF-Matching A4 Preview */}
        <div className="xl:col-span-7 space-y-3">
          {/* Action Toolbar above Paper Preview */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Preview Cetak Slip Gaji Resmi (Format A4)
              </div>
              <div className="text-xs font-black text-slate-800 dark:text-slate-100 font-mono truncate mt-0.5">
                {nomorSuratPreview}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrintSingle}
                disabled={!selectedSlipData}
                className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Slip Ini</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSinglePdf}
                disabled={!selectedSlipData || downloadingPdf}
                className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingPdf ? 'Memproses...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>

          {/* Crisp White A4 Paper Canvas */}
          <div className="bg-slate-200/70 dark:bg-slate-800/60 p-3 sm:p-6 rounded-2xl border border-slate-300/70 dark:border-slate-700 overflow-x-auto">
            {!selectedSlipData ? (
              <div className="bg-white text-slate-500 rounded-lg p-12 text-center text-xs max-w-[760px] mx-auto shadow-md">
                Pilih karyawan di sebelah kiri untuk menampilkan preview slip gaji.
              </div>
            ) : (
              <div
                className="bg-white text-black mx-auto shadow-lg border border-slate-200 px-8 sm:px-14 py-10 sm:py-12 min-w-[620px] max-w-[780px]"
                style={{ fontFamily: "'Times New Roman', Times, serif" }}
              >
                {/* KOP SURAT */}
                <div className="flex items-center gap-4 pb-2">
                  <img
                    src="/badan-gizi-nasional-seeklogo.png"
                    alt="Logo Badan Gizi Nasional"
                    className="w-16 h-16 object-contain shrink-0"
                  />
                  <div className="leading-snug">
                    <div
                      className="font-bold uppercase tracking-wide"
                      style={{ fontSize: '16.5px', color: '#1b365d' }}
                    >
                      BADAN GIZI NASIONAL (NATIONAL NUTRITION AGENCY)
                    </div>
                    <div
                      className="uppercase"
                      style={{ fontSize: '15px', color: '#1b365d' }}
                    >
                      SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN
                    </div>
                    <div
                      className="uppercase"
                      style={{ fontSize: '14px', color: '#1b365d' }}
                    >
                      YAYASAN HAFSHAWATY ZAINUL HASAN
                    </div>
                    <div className="text-gray-900 mt-0.5" style={{ fontSize: '12px' }}>
                      Dusun Krajan RT/RW 003/004, Desa Temenggungan, Kec. Krejengan, Kab. Probolinggo
                    </div>
                  </div>
                </div>

                {/* Garis Ganda Kop Surat */}
                <div className="border-t-[3px] border-b border-gray-900 h-[5px] mb-6" />

                {/* Judul & Nomor Surat */}
                <div className="text-center font-bold underline uppercase text-[14.5px]">
                  TANDA TERIMA UPAH RELAWAN
                </div>
                <div className="text-center font-bold uppercase text-[14px] mt-2 mb-6">
                  NOMOR : {nomorSuratPreview}
                </div>

                {/* Paragraf Pertama */}
                <p className="text-justify text-[14px] leading-relaxed mb-6">
                  Bersama ini kami lampirkan slip gaji Periode{' '}
                  {formatTanggalIndoLong(selectedSlipData.startDate)} s/d{' '}
                  {formatTanggalIndoLong(selectedSlipData.endDate)} atas nama relawan yang
                  bersangkutan sebagai bukti pembayaran gaji sesuai dengan periode diatas. Upah telah
                  ditransfer/dikirimkan secara harian selama periode diatas, dan tanda terima ini
                  ditandatangani sebagai bukti konfirmasi penerimaan total upah untuk periode
                  tersebut. Slip ini memuat informasi mengenai pendapatan total gaji yang diterima.
                </p>

                {/* Tabel Informasi Karyawan & Nominal Gaji */}
                <table className="w-full border-collapse text-[14px] mb-10">
                  <tbody>
                    <tr>
                      <td className="py-1 w-[195px] align-top">Nama</td>
                      <td className="py-1 w-[14px] text-center align-top">:</td>
                      <td className="py-1 align-top">{selectedSlipData.nama}</td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">Jabatan</td>
                      <td className="py-1 text-center align-top">:</td>
                      <td className="py-1 align-top">{selectedSlipData.jabatan}</td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">Total Kehadiran</td>
                      <td className="py-1 text-center align-top">:</td>
                      <td className="py-1 align-top">
                        {formatAngkaKehadiran(selectedSlipData.totalKehadiran)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">Total gaji yang diterima</td>
                      <td className="py-1 text-center align-top">:</td>
                      <td className="py-1 align-top">
                        {Math.round(selectedSlipData.totalGaji).toLocaleString('id-ID')}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">Terbilang</td>
                      <td className="py-1 text-center align-top">:</td>
                      <td className="py-1 align-top italic">
                        {formatTerbilangRupiah(selectedSlipData.totalGaji)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">Nama Bank</td>
                      <td className="py-1 text-center align-top">:</td>
                      <td className="py-1 align-top">{selectedSlipData.namaBank || '-'}</td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top">No Rekening</td>
                      <td className="py-1 text-center align-top">:</td>
                      <td className="py-1 align-top">{selectedSlipData.nomorRekening || '-'}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Area Tanda Tangan: Penerima & Pengawas Keuangan */}
                <table className="w-full border-collapse text-[14px] mt-2">
                  <tbody>
                    <tr>
                      <td className="w-[58%] align-top">
                        <div>&nbsp;</div>
                        <div>Penerima</div>
                        <div className="h-16" />
                        <div className="font-bold">{selectedSlipData.nama}</div>
                      </td>
                      <td className="w-[42%] align-top">
                        <div>Probolinggo, {formatTanggalIndoLong(selectedSlipData.tanggalCetak)}</div>
                        <div>Pengawas Keuangan</div>
                        <div className="h-16" />
                        <div className="font-bold">{selectedSlipData.pengawasKeuangan}</div>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Area Tanda Tangan: Mengetahui Ka. SPPG */}
                <div className="text-center text-[14px] mt-5">
                  <div>Mengetahui,</div>
                  <div>Ka. SPPG</div>
                  <div className="h-16" />
                  <div className="font-bold">{selectedSlipData.kepalaSppg}</div>
                </div>

                {/* Garis Tebal Bawah Halaman */}
                <div className="border-t-[3px] border-gray-900 mt-14" />
              </div>
            )}
          </div>
        </div>
      </div>
      {/* MODAL: PENGATURAN PENOMORAN SURAT SLIP GAJI (MODEL BAST PENERIMA MANFAAT) */}
      {isNumberingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 rounded-2xl">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Pengaturan Penomoran Surat Slip Gaji
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sesuai Standar Etika Administrasi Persuratan SPPG
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNumberingModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Preview Box */}
            <div className="p-4 bg-slate-900 text-white rounded-2xl space-y-2 shadow-xs">
              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                📄 Contoh Format Penomoran Surat
              </div>
              <div className="text-lg font-black text-amber-300 font-mono tracking-wide break-all">
                {padNomorUrutSurat(modalNumberConfig.nextNomorUrut || 1, modalNumberConfig.digitLength || 3)}/
                {(modalNumberConfig.kodeJenis || 'SLIP.GAJI').toUpperCase()}/
                {(modalNumberConfig.kodeInstansi || 'SPPG-TMG').toUpperCase()}/
                {romanPreview}/{yearPreview}
              </div>
              <div className="text-[11px] text-slate-300 grid grid-cols-5 gap-1 pt-1 border-t border-slate-800 text-center">
                <div>
                  <span className="block text-[9px] text-slate-400">1. Urut</span>
                  <span className="font-bold text-emerald-400 font-mono">
                    {padNomorUrutSurat(modalNumberConfig.nextNomorUrut || 1, modalNumberConfig.digitLength || 3)}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">2. Jenis</span>
                  <span className="font-bold text-cyan-400 truncate block">
                    {(modalNumberConfig.kodeJenis || 'SLIP.GAJI').toUpperCase()}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">3. Instansi</span>
                  <span className="font-bold text-purple-400 truncate block">
                    {(modalNumberConfig.kodeInstansi || 'SPPG-TMG').toUpperCase()}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">4. Bulan</span>
                  <span className="font-bold text-amber-400">Romawi ({romanPreview})</span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">5. Tahun</span>
                  <span className="font-bold text-rose-400">Masehi ({yearPreview})</span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveNumberingModal} className="space-y-4 text-xs">
              {/* Nomor Urut Pertama (Awal) & Format Digit Padding */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Nomor Urut Pertama (Awal)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={modalNumberConfig.startNumber}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 1);
                      setModalNumberConfig((prev) => ({
                        ...prev,
                        startNumber: val,
                        nextNomorUrut: val
                      }));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Acuan nomor awal saat mulai atau reset bulan baru.
                  </p>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Format Digit Padding
                  </label>
                  <select
                    value={modalNumberConfig.digitLength}
                    onChange={(e) =>
                      setModalNumberConfig((prev) => ({
                        ...prev,
                        digitLength: Math.max(2, Math.min(6, Number(e.target.value) || 3))
                      }))
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value={2}>2 Digit (01, 02, ...)</option>
                    <option value={3}>3 Digit (001, 002, ...)</option>
                    <option value={4}>4 Digit (0001, 0002, ...)</option>
                    <option value={5}>5 Digit (00001, 00002, ...)</option>
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Jumlah digit angka urut surat resmi.
                  </p>
                </div>
              </div>

              {/* Nomor Urut Aktif Berikutnya */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Nomor Urut Aktif Berikutnya (Karyawan Pertama di Daftar)
                  </label>
                  {modalNumberConfig.nextNomorUrut !== modalNumberConfig.startNumber && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalNumberConfig((prev) => ({
                          ...prev,
                          nextNomorUrut: prev.startNumber
                        }))
                      }
                      className="text-[10px] font-bold text-emerald-600 hover:underline cursor-pointer"
                    >
                      Reset ke Awal ({padNomorUrutSurat(modalNumberConfig.startNumber, modalNumberConfig.digitLength)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min={1}
                  value={modalNumberConfig.nextNomorUrut}
                  onChange={(e) =>
                    setModalNumberConfig((prev) => ({
                      ...prev,
                      nextNomorUrut: Math.max(1, Number(e.target.value) || 1)
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              {/* Kode Jenis Surat & Kode Instansi */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Kode Jenis Surat
                  </label>
                  <input
                    type="text"
                    value={modalNumberConfig.kodeJenis}
                    onChange={(e) =>
                      setModalNumberConfig((prev) => ({
                        ...prev,
                        kodeJenis: e.target.value.toUpperCase()
                      }))
                    }
                    placeholder="SLIP.GAJI"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold uppercase font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Kode Instansi SPPG
                  </label>
                  <input
                    type="text"
                    value={modalNumberConfig.kodeInstansi}
                    onChange={(e) =>
                      setModalNumberConfig((prev) => ({
                        ...prev,
                        kodeInstansi: e.target.value.toUpperCase()
                      }))
                    }
                    placeholder="SPPG-TMG"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold uppercase font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Toggle Reset Bulanan */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Reset Nomor Urut Tiap Bulan
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Jika aktif, nomor urut akan kembali ke nomor awal saat berganti bulan/tahun baru.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={modalNumberConfig.resetMonthly}
                  onChange={(e) =>
                    setModalNumberConfig((prev) => ({
                      ...prev,
                      resetMonthly: e.target.checked
                    }))
                  }
                  className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                />
              </div>

              {/* Toggle Auto Increment Setelah Cetak / PDF */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Otomatis Lanjut Urutan Setelah Cetak / PDF
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Surat berikutnya akan bertambah (+1) secara otomatis setiap selesai dicetak atau diunduh.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={modalNumberConfig.autoIncrementAfterPrint}
                  onChange={(e) =>
                    setModalNumberConfig((prev) => ({
                      ...prev,
                      autoIncrementAfterPrint: e.target.checked
                    }))
                  }
                  className="w-5 h-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNumberingModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNumbering}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white cursor-pointer shadow-xs transition-all disabled:opacity-50"
                >
                  {savingNumbering ? 'Menyimpan...' : 'Simpan Pengaturan Nomor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
