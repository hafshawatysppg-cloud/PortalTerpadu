import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Hash,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  UserCheck,
  Wallet,
  X
} from 'lucide-react';
import { MasterDivisi } from '../../types';
import { InsentifFasilitasRecord, SlipGajiNumberingConfig } from '../../types/akuntan';
import { safeParseJson } from '../../lib/safeJson';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { useDocumentTemplate } from '../../contexts/DocumentTemplateContext';
import {
  DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING,
  getAkuntanConfigsSnapshot,
  subscribeOperationalSlice,
  updateAkuntanConfigDoc
} from '../../lib/firestoreOperationalStore';
import {
  resolveBastFasilitasSigners,
  resolveKepalaSppgName,
  resolvePengawasKeuanganName
} from '../../utils/divisiDistribusiHelper';
import { getLocalDateInputValue } from '../../utils/realtimeDate';
import {
  resolveContactLineFromTemplate,
  resolveFullAddressFromTemplate,
  resolveLetterheadLogoUrl
} from '../../utils/akuntanDocGenerator';
import {
  formatTanggalIndoLong,
  getRomanMonthFromDate,
  getYearFromDate,
  padNomorUrutSurat
} from '../../utils/slipGajiPrintHelper';
import {
  BeritaAcaraFasilitasPeriodeData,
  downloadAllBeritaAcaraFasilitasPeriodePdf,
  downloadBeritaAcaraFasilitasPeriodePdf,
  formatNomorBeritaAcaraFasilitas,
  formatRupiahBastFasilitas,
  formatTerbilangFasilitas,
  getBastFasilitasClosingText,
  getBastFasilitasDocTitleLines,
  getBastFasilitasIntroText,
  printAllBeritaAcaraFasilitasDirectly,
  printBeritaAcaraFasilitasDirectly,
  resolveBastPihakKeduaAlamat,
  resolveBastPihakKeduaInstansi,
  resolveBastPihakPertamaAlamat,
  resolveBastPihakPertamaInstansi,
  resolveBastTempatLokasi,
  resolveBastTempatTtd
} from '../../utils/beritaAcaraFasilitasPrintHelper';

interface FasilitasPeriodeResponse {
  startDate: string;
  endDate: string;
  tarifPerPm: number;
  recordedDates: string[];
  jumlahHari: number;
  totalSasaran: number;
  rataRataSasaran: number;
  totalInsentif: number;
  detailHarian: Array<{
    tanggal: string;
    jumlahSasaran: number;
    tarifPerPm: number;
    nominalHarian: number;
  }>;
}

interface BeritaAcaraFasilitasPeriodeViewProps {
  defaultDate?: string;
  fasilitasList: InsentifFasilitasRecord[];
  beneficiaryInfo?: {
    porsiBesar: number;
    porsiKecil: number;
    totalPm: number;
  };
  onToast?: (msg: string, type?: 'success' | 'error') => void;
}

function getMondayOfWeek(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const day = d.getUTCDay();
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

export const BeritaAcaraFasilitasPeriodeView: React.FC<BeritaAcaraFasilitasPeriodeViewProps> = ({
  defaultDate,
  fasilitasList,
  beneficiaryInfo,
  onToast
}) => {
  const { config: docTemplateConfig } = useDocumentTemplate();
  const initialRefDate = defaultDate || getLocalDateInputValue();

  const readNumberingFromSnapshot = useCallback((): SlipGajiNumberingConfig => {
    const snap = getAkuntanConfigsSnapshot();
    const raw = snap?.beritaAcaraFasilitasNumbering;
    return {
      ...DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING,
      ...(raw || {})
    };
  }, []);

  const [startDate, setStartDate] = useState<string>(() => getMondayOfWeek(initialRefDate));
  const [endDate, setEndDate] = useState<string>(() => initialRefDate);
  const [tanggalCetak, setTanggalCetak] = useState<string>(() => initialRefDate);
  const [isTanggalCetakManual, setIsTanggalCetakManual] = useState<boolean>(false);

  const initialNumbering = useMemo<SlipGajiNumberingConfig>(
    () => readNumberingFromSnapshot(),
    [readNumberingFromSnapshot]
  );

  const [startNumberSetting, setStartNumberSetting] = useState<number>(
    () => Math.max(1, Number(initialNumbering.startNumber ?? initialNumbering.nextNomorUrut) || 1)
  );
  const [nextNomorUrutSetting, setNextNomorUrutSetting] = useState<number>(
    () => Math.max(1, Number(initialNumbering.nextNomorUrut) || 1)
  );
  const [digitLength, setDigitLength] = useState<number>(() => initialNumbering.digitLength || 3);
  const [kodeJenisSurat, setKodeJenisSurat] = useState<string>(
    () => initialNumbering.kodeJenis || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis
  );
  const [kodeInstansi, setKodeInstansi] = useState<string>(
    () => initialNumbering.kodeInstansi || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi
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
    startNumber: 1,
    nextNomorUrut: 1,
    digitLength: 3,
    kodeJenis: DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis,
    kodeInstansi: DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi,
    resetMonthly: true,
    autoIncrementAfterPrint: true
  });

  const [savingNumbering, setSavingNumbering] = useState<boolean>(false);
  const [sessionIssuedSeqMap, setSessionIssuedSeqMap] = useState<Record<string, number>>({});

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [periodeData, setPeriodeData] = useState<FasilitasPeriodeResponse | null>(null);
  const [selectedFasilitasId, setSelectedFasilitasId] = useState<string>(() => fasilitasList[0]?.id || '');

  // Sinkronisasi pengaturan nomor surat dari AkuntanConfig
  useEffect(() => {
    const applyConfig = () => {
      if (isModalOpenRef.current) return;
      const cfg = readNumberingFromSnapshot();
      const safeDigits = Math.max(2, Math.min(6, Number(cfg.digitLength) || 3));
      const safeNext = Math.max(1, Number(cfg.nextNomorUrut) || 1);
      const safeStart = Math.max(1, Number(cfg.startNumber ?? cfg.nextNomorUrut) || 1);
      setDigitLength(safeDigits);
      setStartNumberSetting(safeStart);
      setNextNomorUrutSetting(safeNext);
      setKodeJenisSurat(cfg.kodeJenis || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis);
      setKodeInstansi(cfg.kodeInstansi || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi);
      setResetMonthly(cfg.resetMonthly !== false);
      setLastPeriodKey(cfg.lastPeriodKey || '');
      setAutoIncrementAfterPrint(cfg.autoIncrementAfterPrint !== false);
    };

    applyConfig();
    const unsub = subscribeOperationalSlice('akuntanConfigs', applyConfig);
    return () => unsub();
  }, [readNumberingFromSnapshot]);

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

  const pengawasKeuangan = useMemo(
    () => resolvePengawasKeuanganName(effectiveDivisiList, 'Muhammad Fadil, S.Akun'),
    [effectiveDivisiList]
  );

  const kepalaSppg = useMemo(
    () => resolveKepalaSppgName(effectiveDivisiList, 'Sri Rohayu, S.Pd'),
    [effectiveDivisiList]
  );

  const masterBastSigners = useMemo(
    () =>
      resolveBastFasilitasSigners(effectiveDivisiList, {
        fallbackPihakPertamaNama: kepalaSppg
      }),
    [effectiveDivisiList, kepalaSppg]
  );

  const fetchPeriodeData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/penerima-manfaat/fasilitas-insentif/periode?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await safeParseJson<{
        success?: boolean;
        data?: FasilitasPeriodeResponse;
        message?: string;
      }>(res);
      if (json?.success && json.data) {
        setPeriodeData(json.data);
      }
    } catch (err: any) {
      console.error('Error fetching periode BAST fasilitas:', err);
      onToast?.(err?.message || 'Gagal memuat akumulasi insentif fasilitas periode', 'error');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, onToast]);

  useEffect(() => {
    fetchPeriodeData();
  }, [fetchPeriodeData]);

  // Hitung nilai periode tetap mengikuti skema Rp 2.000 / PM
  const effectivePeriodeMetrics = useMemo(() => {
    const serverPm = periodeData?.totalSasaran ?? 0;
    const serverHari = periodeData?.jumlahHari ?? 0;
    if (periodeData && (serverHari > 0 || startDate !== endDate)) {
      return {
        jumlahHari: serverHari,
        totalSasaran: serverPm,
        tarifPerPm: 2000,
        totalInsentif: serverPm * 2000,
        detailHarian: periodeData.detailHarian || []
      };
    }
    const fallbackPm = Number(beneficiaryInfo?.totalPm || 0);
    return {
      jumlahHari: serverHari > 0 ? serverHari : fallbackPm > 0 ? 1 : 0,
      totalSasaran: serverPm > 0 ? serverPm : fallbackPm,
      tarifPerPm: 2000,
      totalInsentif: (serverPm > 0 ? serverPm : fallbackPm) * 2000,
      detailHarian: periodeData?.detailHarian || []
    };
  }, [periodeData, beneficiaryInfo, startDate, endDate]);

  const filteredFacilities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fasilitasList.filter((f) => {
      if (!q) return true;
      return (
        f.namaFasilitas.toLowerCase().includes(q) ||
        f.lokasi.toLowerCase().includes(q) ||
        f.pemilikPenyedia.toLowerCase().includes(q) ||
        f.pihakKedua.toLowerCase().includes(q) ||
        f.nomorBa.toLowerCase().includes(q)
      );
    });
  }, [fasilitasList, searchQuery]);

  useEffect(() => {
    if (filteredFacilities.length === 0) return;
    if (!selectedFasilitasId || !filteredFacilities.some((f) => f.id === selectedFasilitasId)) {
      setSelectedFasilitasId(filteredFacilities[0].id);
    }
  }, [filteredFacilities, selectedFasilitasId]);

  const selectedIndex = useMemo(() => {
    const idx = filteredFacilities.findIndex((f) => f.id === selectedFasilitasId);
    return idx >= 0 ? idx : 0;
  }, [filteredFacilities, selectedFasilitasId]);

  const selectedFacility = filteredFacilities[selectedIndex] || fasilitasList[0] || null;

  const baseSeqNum = useMemo(() => {
    if (lastPeriodKey && lastPeriodKey !== activePeriodKey) {
      return Math.max(1, Number(startNumberSetting) || 1);
    }
    return Math.max(1, Number(nextNomorUrutSetting) || 1);
  }, [lastPeriodKey, activePeriodKey, startNumberSetting, nextNomorUrutSetting]);

  const assignedSeqMap = useMemo(() => {
    const map: Record<string, number> = {};
    let unprintedOffset = 0;
    filteredFacilities.forEach((fas) => {
      const alreadyIssued = sessionIssuedSeqMap[fas.id];
      if (typeof alreadyIssued === 'number' && Number.isFinite(alreadyIssued)) {
        map[fas.id] = alreadyIssued;
      } else {
        map[fas.id] = baseSeqNum + unprintedOffset;
        unprintedOffset += 1;
      }
    });
    return map;
  }, [filteredFacilities, sessionIssuedSeqMap, baseSeqNum]);

  const buildBastDataWithSeq = useCallback(
    (fas: InsentifFasilitasRecord, seqNum: number): BeritaAcaraFasilitasPeriodeData => {
      const signers = resolveBastFasilitasSigners(effectiveDivisiList, {
        fallbackPihakPertamaNama: kepalaSppg,
        fallbackPihakKeduaNama: fas.pihakKedua
      });
      const tempatLokasi = resolveBastTempatLokasi(docTemplateConfig);
      const tempatTtd = resolveBastTempatTtd(docTemplateConfig);
      const pihakPertamaInstansi = resolveBastPihakPertamaInstansi(docTemplateConfig);
      const pihakPertamaAlamat = resolveBastPihakPertamaAlamat(docTemplateConfig);
      const rawInstansi2 = String(fas.pemilikPenyedia || '').trim();
      const pihakKeduaInstansi =
        !rawInstansi2 || rawInstansi2 === 'Yayasan Hafshawaty Zainul Hasan'
          ? 'Yayasan Hafshawaty'
          : rawInstansi2;
      const rawAlamat2 = String(fas.lokasi || '').trim();
      const pihakKeduaAlamat =
        !rawAlamat2 || rawAlamat2 === 'Kompleks Pesantren Zainul Hasan Genggong'
          ? 'Jl. Raya Condong Area Pendidikan Hafshawaty'
          : rawAlamat2;

      return {
        fasilitasId: fas.id,
        nomorUrut: padNomorUrutSurat(seqNum, digitLength),
        digitLength,
        kodeJenis: kodeJenisSurat,
        kodeInstansi,
        tanggalCetak,
        startDate: startDate <= endDate ? startDate : endDate,
        endDate: startDate <= endDate ? endDate : startDate,
        namaFasilitas: fas.namaFasilitas,
        lokasi: fas.lokasi,
        pemilikPenyedia: fas.pemilikPenyedia,
        pihakPertama: signers.pihakPertamaNama,
        pihakKedua: signers.pihakKeduaNama,
        fasilitasRincian: fas.fasilitasRincian || [],
        status: fas.status || 'Aktif',
        jumlahHari: effectivePeriodeMetrics.jumlahHari,
        totalSasaran: effectivePeriodeMetrics.totalSasaran,
        tarifPerPm: 2000,
        totalInsentif: effectivePeriodeMetrics.totalInsentif,
        pengawasKeuangan,
        kepalaSppg: signers.pihakPertamaNama,
        pihakPertamaJabatan: signers.pihakPertamaJabatan,
        pihakPertamaJabatanTtd: signers.pihakPertamaJabatanTtd,
        pihakPertamaInstansi,
        pihakPertamaAlamat,
        pihakKeduaJabatan: signers.pihakKeduaJabatan,
        pihakKeduaJabatanTtd: signers.pihakKeduaJabatanTtd,
        pihakKeduaInstansi,
        pihakKeduaAlamat,
        tempatLokasi,
        tempatTtd
      };
    },
    [
      effectiveDivisiList,
      docTemplateConfig,
      digitLength,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      startDate,
      endDate,
      effectivePeriodeMetrics,
      pengawasKeuangan,
      kepalaSppg
    ]
  );

  const selectedBastData = useMemo(() => {
    if (!selectedFacility) return null;
    const seqNum = assignedSeqMap[selectedFacility.id] ?? baseSeqNum + selectedIndex;
    return buildBastDataWithSeq(selectedFacility, seqNum);
  }, [selectedFacility, assignedSeqMap, baseSeqNum, selectedIndex, buildBastDataWithSeq]);

  const allBatchBast = useMemo(() => {
    return filteredFacilities.map((fas, idx) => {
      const seqNum = assignedSeqMap[fas.id] ?? baseSeqNum + idx;
      return buildBastDataWithSeq(fas, seqNum);
    });
  }, [filteredFacilities, assignedSeqMap, baseSeqNum, buildBastDataWithSeq]);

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
        String(override?.kodeJenis ?? kodeJenisSurat ?? DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis)
          .trim()
          .toUpperCase() || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis;
      const cleanInstansi =
        String(
          override?.kodeInstansi ?? kodeInstansi ?? DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi
        )
          .trim()
          .toUpperCase() || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi;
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

      await updateAkuntanConfigDoc({ beritaAcaraFasilitasNumbering: payload });
      if (!silent) {
        const preview = formatNomorBeritaAcaraFasilitas(
          safeNextSeq,
          cleanJenis,
          cleanInstansi,
          tanggalCetak,
          safeDigits
        );
        onToast?.(
          `Pengaturan penomoran surat BAST Fasilitas disimpan! Nomor aktif: ${preview}`
        );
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
    async (fas: InsentifFasilitasRecord, issuedSeq: number) => {
      if (!autoIncrementAfterPrint) return;
      const nextSeq = Math.max(baseSeqNum, issuedSeq + 1);
      setSessionIssuedSeqMap((prev) => ({
        ...prev,
        [fas.id]: issuedSeq
      }));
      try {
        await persistNumberingConfig(nextSeq, true);
        const nextPreview = formatNomorBeritaAcaraFasilitas(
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
    async (batch: BeritaAcaraFasilitasPeriodeData[]) => {
      if (!autoIncrementAfterPrint || batch.length === 0) return;
      const seqNumbers = batch
        .map((s) => parseInt(String(s.nomorUrut).replace(/\D/g, ''), 10))
        .filter((n) => Number.isFinite(n));
      const highestSeq =
        seqNumbers.length > 0 ? Math.max(...seqNumbers) : baseSeqNum + batch.length - 1;
      const firstSeq = seqNumbers.length > 0 ? Math.min(...seqNumbers) : baseSeqNum;
      const nextSeq = highestSeq + 1;

      setSessionIssuedSeqMap({});
      try {
        await persistNumberingConfig(nextSeq, true);
        onToast?.(
          `${batch.length} BAST Fasilitas (${padNomorUrutSurat(firstSeq, digitLength)} s/d ${padNomorUrutSurat(highestSeq, digitLength)}) diterbitkan. Urutan berikutnya otomatis ke ${padNomorUrutSurat(nextSeq, digitLength)}.`
        );
      } catch (err) {
        console.error('Gagal memperbarui nomor urut batch:', err);
      }
    },
    [autoIncrementAfterPrint, baseSeqNum, digitLength, persistNumberingConfig, onToast]
  );

  const handleApplyPreset = (preset: 'today' | 'week' | 'month') => {
    const ref = defaultDate || getLocalDateInputValue();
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
    if (!selectedBastData || !selectedFacility) return;
    const issuedSeq = assignedSeqMap[selectedFacility.id] ?? baseSeqNum + selectedIndex;
    await printBeritaAcaraFasilitasDirectly(selectedBastData, docTemplateConfig);
    await advanceAfterSingleIssue(selectedFacility, issuedSeq);
  };

  const handlePrintAll = async () => {
    if (allBatchBast.length === 0) {
      onToast?.('Tidak ada data fasilitas pada daftar untuk dicetak.', 'error');
      return;
    }
    await printAllBeritaAcaraFasilitasDirectly(allBatchBast, docTemplateConfig);
    await advanceAfterBatchIssue(allBatchBast);
  };

  const handleDownloadSinglePdf = async () => {
    if (!selectedBastData || !selectedFacility) return;
    const issuedSeq = assignedSeqMap[selectedFacility.id] ?? baseSeqNum + selectedIndex;
    setDownloadingPdf(true);
    try {
      await downloadBeritaAcaraFasilitasPeriodePdf(selectedBastData, docTemplateConfig);
      onToast?.(`PDF BAST ${selectedBastData.namaFasilitas} berhasil diunduh.`);
      await advanceAfterSingleIssue(selectedFacility, issuedSeq);
    } catch (err: any) {
      onToast?.(err?.message || 'Gagal membuat PDF BAST Fasilitas', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (allBatchBast.length === 0) {
      onToast?.('Tidak ada data fasilitas untuk diunduh.', 'error');
      return;
    }
    setDownloadingPdf(true);
    try {
      await downloadAllBeritaAcaraFasilitasPeriodePdf(allBatchBast, docTemplateConfig);
      if (!autoIncrementAfterPrint) {
        onToast?.(`PDF Gabungan ${allBatchBast.length} BAST Fasilitas berhasil diunduh.`);
      }
      await advanceAfterBatchIssue(allBatchBast);
    } catch (err: any) {
      onToast?.(err?.message || 'Gagal membuat PDF Gabungan BAST Fasilitas', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const romanPreview = getRomanMonthFromDate(tanggalCetak);
  const yearPreview = getYearFromDate(tanggalCetak);
  const nomorSuratPreview = selectedBastData
    ? formatNomorBeritaAcaraFasilitas(
        selectedBastData.nomorUrut,
        selectedBastData.kodeJenis,
        selectedBastData.kodeInstansi,
        selectedBastData.tanggalCetak,
        digitLength
      )
    : `${padNomorUrutSurat(baseSeqNum, digitLength)}/${kodeJenisSurat}/${kodeInstansi}/${romanPreview}/${yearPreview}`;

  const nomorBerikutnyaSingle = useMemo(() => {
    const currentSeq = selectedFacility
      ? assignedSeqMap[selectedFacility.id] ?? baseSeqNum + selectedIndex
      : baseSeqNum;
    return formatNomorBeritaAcaraFasilitas(
      currentSeq + 1,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      digitLength
    );
  }, [
    selectedFacility,
    assignedSeqMap,
    baseSeqNum,
    selectedIndex,
    kodeJenisSurat,
    kodeInstansi,
    tanggalCetak,
    digitLength
  ]);

  const nomorBerikutnyaBatch = useMemo(() => {
    const count = Math.max(1, allBatchBast.length);
    const highestSeq =
      allBatchBast.length > 0
        ? Math.max(
            ...allBatchBast.map(
              (s) => parseInt(String(s.nomorUrut).replace(/\D/g, ''), 10) || baseSeqNum
            )
          )
        : baseSeqNum + count - 1;
    return formatNomorBeritaAcaraFasilitas(
      highestSeq + 1,
      kodeJenisSurat,
      kodeInstansi,
      tanggalCetak,
      digitLength
    );
  }, [allBatchBast, baseSeqNum, kodeJenisSurat, kodeInstansi, tanggalCetak, digitLength]);

  const issuedCountInSession = Object.keys(sessionIssuedSeqMap).length;

  // Kop Resmi Live Preview metadata
  const lh = docTemplateConfig.letterhead;
  const profile = docTemplateConfig.profile;
  const fullAddress = resolveFullAddressFromTemplate(docTemplateConfig);
  const contactLine = resolveContactLineFromTemplate(docTemplateConfig);
  const kopLogoUrl = resolveLetterheadLogoUrl(lh.logoUrl);

  return (
    <div className="space-y-5">
      {/* Control Panel: Rentang Tanggal Periode & Tanggal Cetak */}
      <div className="bg-slate-50/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-600" />
              <span>Periode &amp; Dokumen Berita Acara Fasilitas (BAST)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Akumulasi sasaran PM &amp; kompensasi fasilitas dihitung otomatis sesuai skema tetap Rp 2.000 / PM pada rentang tanggal dipilih. Kop Resmi &amp; penandatangan tersinkronisasi dari Master Template &amp; Master Divisi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleApplyPreset('today')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-500 cursor-pointer"
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('week')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-500 cursor-pointer"
            >
              7 Hari Terakhir
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('month')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-500 cursor-pointer"
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={fetchPeriodeData}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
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
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tanggal Cetak Berita Acara
              </label>
              {isTanggalCetakManual && (
                <button
                  type="button"
                  onClick={() => {
                    setIsTanggalCetakManual(false);
                    setTanggalCetak(endDate);
                  }}
                  className="text-[10px] font-bold text-amber-600 hover:underline cursor-pointer"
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
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {/* Ringkasan Sistem Penomoran Surat (Model BAST & Slip Gaji) */}
        <div className="bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/70 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <Hash className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-slate-100">
                Penomoran Surat Resmi Berita Acara Fasilitas
              </h4>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-900 text-amber-300 font-mono">
                {formatNomorBeritaAcaraFasilitas(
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
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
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
                    Setelah Cetak BAST Ini:{' '}
                    <strong className="font-mono text-amber-700 dark:text-amber-300">
                      {nomorBerikutnyaSingle}
                    </strong>
                  </span>
                  {allBatchBast.length > 1 && (
                    <span>
                      Setelah Cetak Semua ({allBatchBast.length}):{' '}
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
              title="Atur penomoran surat otomatis Berita Acara Fasilitas"
            >
              <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span>⚙️ Atur Nomor Urut</span>
            </button>
          </div>
        </div>

        {/* Summary Strip & Master Divisi Signer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <Building2 className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Fasilitas Terdaftar</div>
              <div className="text-sm font-black text-slate-900 dark:text-slate-100 tabular-nums">
                {filteredFacilities.length} Fasilitas
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <Calendar className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Hari Operasional / Total PM</div>
              <div className="text-sm font-black text-slate-900 dark:text-slate-100 tabular-nums">
                {effectivePeriodeMetrics.jumlahHari} Hari • {effectivePeriodeMetrics.totalSasaran.toLocaleString('id-ID')} PM
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">
                Kompensasi Periode (Rp 2.000/PM)
              </div>
              <div className="text-sm font-black text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                {formatRupiah(effectivePeriodeMetrics.totalInsentif)}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Master Divisi Penandatangan</div>
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                {masterBastSigners.pihakPertamaNama} • {masterBastSigners.pihakKeduaNama}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Daftar Fasilitas (Kiri) + Live Preview A4 BAST (Kanan) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Panel: Facility Selector & Daily Summary */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Daftar Fasilitas &amp; Urutan BAST
            </h4>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              <Coins className="w-3 h-3" />
              <span>Skema: Rp 2.000 / PM</span>
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama fasilitas, lokasi, atau pengelola..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Batch Print / PDF Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintAll}
              disabled={allBatchBast.length === 0}
              className="flex-1 min-w-[140px] px-3 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-amber-700 dark:hover:bg-amber-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Semua ({allBatchBast.length})</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadAllPdf}
              disabled={allBatchBast.length === 0 || downloadingPdf}
              className="flex-1 min-w-[140px] px-3 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF Semua ({allBatchBast.length})</span>
            </button>
          </div>

          {/* Facility Table */}
          <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-2 text-center w-9">No</th>
                  <th className="py-2.5 px-2 text-center w-16">No. Urut</th>
                  <th className="py-2.5 px-2.5">Fasilitas / Penyedia</th>
                  <th className="py-2.5 px-2 text-center">Hari / PM</th>
                  <th className="py-2.5 px-2.5 text-right">Insentif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredFacilities.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 text-xs">
                      Tidak ada fasilitas yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredFacilities.map((fas, idx) => {
                    const isSelected = selectedFacility?.id === fas.id;
                    const seqNum = assignedSeqMap[fas.id] ?? baseSeqNum + idx;
                    const seqPadded = padNomorUrutSurat(seqNum, digitLength);
                    const wasIssuedInSession = typeof sessionIssuedSeqMap[fas.id] === 'number';
                    return (
                      <tr
                        key={fas.id}
                        onClick={() => setSelectedFasilitasId(fas.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-amber-50 dark:bg-amber-950/60'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-2 text-center font-bold text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded-md font-mono text-[11px] font-black tabular-nums ${
                              wasIssuedInSession
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {seqPadded}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5">
                          <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <span className="truncate">{fas.namaFasilitas}</span>
                            {isSelected && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {fas.pihakKedua} • {fas.pemilikPenyedia}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            {effectivePeriodeMetrics.jumlahHari}h /{' '}
                            {effectivePeriodeMetrics.totalSasaran.toLocaleString('id-ID')}
                          </span>
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-black text-slate-900 dark:text-slate-100 tabular-nums">
                          {Math.round(effectivePeriodeMetrics.totalInsentif).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Rincian Harian Periode & Fasilitas */}
          {effectivePeriodeMetrics.detailHarian.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40 space-y-2">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Rincian Harian Rentang Periode ({effectivePeriodeMetrics.detailHarian.length} Hari)
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1 text-[11px]">
                {effectivePeriodeMetrics.detailHarian.map((d) => (
                  <div
                    key={d.tanggal}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800"
                  >
                    <span className="font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      {d.tanggal}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {d.jumlahSasaran.toLocaleString('id-ID')} PM × Rp 2.000
                    </span>
                    <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatRupiah(d.nominalHarian)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedFacility && selectedFacility.fasilitasRincian.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Rincian Area &amp; Sarana Fasilitas Terpilih
              </div>
              <div className="space-y-1">
                {selectedFacility.fasilitasRincian.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Panel: Exact PDF-Matching A4 Preview with Master Template Kop Resmi */}
        <div className="xl:col-span-7 space-y-3">
          {/* Action Toolbar above Paper Preview */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Preview Cetak Berita Acara Fasilitas (Format A4 • Kop Resmi)
              </div>
              <div className="text-xs font-black text-slate-800 dark:text-slate-100 font-mono truncate mt-0.5">
                {nomorSuratPreview}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrintSingle}
                disabled={!selectedBastData}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak BAST Ini</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSinglePdf}
                disabled={!selectedBastData || downloadingPdf}
                className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingPdf ? 'Memproses...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>

          {/* Crisp White A4 Paper Canvas */}
          <div className="bg-slate-200/70 dark:bg-slate-800/60 p-3 sm:p-6 rounded-2xl border border-slate-300/70 dark:border-slate-700 overflow-x-auto">
            {!selectedBastData ? (
              <div className="bg-white text-slate-500 rounded-lg p-12 text-center text-xs max-w-[760px] mx-auto shadow-md">
                Pilih fasilitas di sebelah kiri untuk menampilkan preview Berita Acara.
              </div>
            ) : (
              <div
                className="bg-white text-black mx-auto shadow-lg border border-slate-200 px-8 sm:px-12 py-9 sm:py-11 min-w-[620px] max-w-[780px]"
                style={{ fontFamily: "'Times New Roman', Times, serif" }}
              >
                {/* KOP SURAT RESMI (Tersinkronisasi dengan Master Template Dokumen) */}
                <div
                  className={`flex items-center pb-2.5 gap-4 ${
                    lh.logoPosition === 'center'
                      ? 'flex-col justify-center text-center'
                      : lh.logoPosition === 'right'
                      ? 'flex-row-reverse justify-between'
                      : 'flex-row justify-between'
                  }`}
                >
                  {lh.showLogo && kopLogoUrl && (
                    <img
                      src={kopLogoUrl}
                      alt="Logo Instansi"
                      className="object-contain shrink-0"
                      style={{
                        width: `${Math.max(40, Math.min(96, Number(lh.logoSize) || 68))}px`,
                        height: `${Math.max(40, Math.min(96, Number(lh.logoSize) || 68))}px`
                      }}
                    />
                  )}
                  <div
                    className="flex-1 min-w-0 leading-snug"
                    style={{
                      textAlign:
                        lh.textAlign === 'left'
                          ? 'left'
                          : lh.textAlign === 'right'
                          ? 'right'
                          : 'center'
                    }}
                  >
                    <div
                      className="uppercase tracking-wide"
                      style={{
                        fontSize: `${lh.instansiFontSize || 15}px`,
                        fontWeight: lh.isBoldInstansi ? 800 : 500,
                        color: '#020617'
                      }}
                    >
                      {lh.namaInstansi || profile.namaInstansi}
                    </div>
                    <div
                      className="uppercase mt-0.5"
                      style={{
                        fontSize: `${lh.sppgFontSize || 13}px`,
                        fontWeight: lh.isBoldSppg ? 700 : 400,
                        color: '#0f172a'
                      }}
                    >
                      {lh.namaSppg || profile.namaSppg}
                    </div>
                    {(lh.namaYayasan || profile.namaYayasan) && (
                      <div
                        className="mt-0.5"
                        style={{
                          fontSize: `${lh.yayasanFontSize || 12}px`,
                          fontWeight: lh.isBoldYayasan ? 600 : 400,
                          color: '#1e293b'
                        }}
                      >
                        {lh.namaYayasan || profile.namaYayasan}
                      </div>
                    )}
                    <div
                      className="mt-0.5"
                      style={{
                        fontSize: `${lh.alamatFontSize || 10}px`,
                        fontStyle: lh.isItalicAlamat ? 'italic' : 'normal',
                        color: '#334155'
                      }}
                    >
                      {fullAddress}
                    </div>
                    {contactLine && (
                      <div
                        className="mt-0.5"
                        style={{
                          fontSize: `${Math.max((lh.alamatFontSize || 10) - 1, 8)}px`,
                          color: '#475569'
                        }}
                      >
                        {contactLine}
                      </div>
                    )}
                  </div>
                </div>

                {/* Garis Kop Surat */}
                {lh.borderStyle === 'double' ? (
                  <div
                    className="mb-5"
                    style={{
                      borderTop: `${Math.max(1, Number(lh.borderThickness) || 3)}px solid ${lh.borderColor || '#0f172a'}`,
                      borderBottom: `1px solid ${lh.borderColor || '#0f172a'}`,
                      height: '5px'
                    }}
                  />
                ) : (
                  <div
                    className="mb-5"
                    style={{
                      borderBottom: `${Math.max(1, Number(lh.borderThickness) || 3)}px ${lh.borderStyle || 'solid'} ${lh.borderColor || '#0f172a'}`
                    }}
                  />
                )}

                {/* Judul & Nomor Surat */}
                {(() => {
                  const titleLines = getBastFasilitasDocTitleLines();
                  const tempatLokasi =
                    selectedBastData.tempatLokasi || resolveBastTempatLokasi(docTemplateConfig);
                  const pihakPertamaInstansi =
                    selectedBastData.pihakPertamaInstansi ||
                    resolveBastPihakPertamaInstansi(docTemplateConfig);
                  const pihakPertamaAlamat =
                    selectedBastData.pihakPertamaAlamat ||
                    resolveBastPihakPertamaAlamat(docTemplateConfig);
                  const pihakKeduaInstansi = resolveBastPihakKeduaInstansi(selectedBastData);
                  const pihakKeduaAlamat = resolveBastPihakKeduaAlamat(selectedBastData);
                  const tempatTtd =
                    selectedBastData.tempatTtd || resolveBastTempatTtd(docTemplateConfig);

                  return (
                    <>
                      <div className="text-center font-bold leading-snug mb-6">
                        <div className="uppercase text-[15px]">{titleLines.line1}</div>
                        <div className="uppercase text-[14.5px]">{titleLines.line2}</div>
                        <div className="text-[14.5px] mt-0.5">Nomor : {nomorSuratPreview}</div>
                      </div>

                      {/* Basmalah & Paragraf Pembuka */}
                      <div className="italic text-[14.5px] leading-snug">
                        Bismillahirrahmanirrahiim
                      </div>
                      <p className="text-left text-[14.5px] leading-relaxed mb-4">
                        {getBastFasilitasIntroText(selectedBastData.tanggalCetak, tempatLokasi)}
                      </p>

                      {/* 1. Pihak Pertama (Pemberi Dana) */}
                      <div className="mb-4 text-[14.5px]">
                        <div className="font-bold mb-1.5">1. Pihak Pertama (Pemberi Dana)</div>
                        <table className="w-[calc(100%-28px)] ml-7 border-collapse leading-snug">
                          <tbody>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">Nama</td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">{selectedBastData.pihakPertama}</td>
                            </tr>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">Jabatan</td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">
                                {selectedBastData.pihakPertamaJabatan || 'Kepala SPPG'}
                              </td>
                            </tr>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">Instansi</td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">{pihakPertamaInstansi}</td>
                            </tr>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">
                                Alamat Instansi
                              </td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">{pihakPertamaAlamat}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* 2. Pihak Kedua (Penerima Dana) */}
                      <div className="mb-4 text-[14.5px]">
                        <div className="font-bold mb-1.5">2. Pihak Kedua (Penerima Dana)</div>
                        <table className="w-[calc(100%-28px)] ml-7 border-collapse leading-snug">
                          <tbody>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">Nama</td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">{selectedBastData.pihakKedua}</td>
                            </tr>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">Jabatan</td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">
                                {selectedBastData.pihakKeduaJabatan ||
                                  'Perwakilan Yayasan Hafshawaty'}
                              </td>
                            </tr>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">Instansi</td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">{pihakKeduaInstansi}</td>
                            </tr>
                            <tr>
                              <td className="w-[130px] align-top py-0.5 whitespace-nowrap">
                                Alamat Instansi
                              </td>
                              <td className="w-[16px] align-top py-0.5 text-center">:</td>
                              <td className="align-top py-0.5">{pihakKeduaAlamat}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* Pernyataan Penyerahan */}
                      <p className="text-left text-[14.5px] leading-relaxed mb-3">
                        Dengan ini menyatakan bahwa <strong>pihak pertama</strong> telah menyerahkan
                        dana insentif kepada <strong>pihak kedua</strong> dengan rincian sebagai
                        berikut:
                      </p>

                      {/* Rincian Bullet */}
                      <table className="w-[calc(100%-22px)] ml-6 border-collapse text-[14.5px] leading-snug mb-4">
                        <tbody>
                          <tr>
                            <td className="w-[22px] align-top py-0.5 text-center">&bull;</td>
                            <td className="w-[110px] align-top py-0.5 whitespace-nowrap">
                              Jenis Dana
                            </td>
                            <td className="w-[16px] align-top py-0.5 text-center">:</td>
                            <td className="align-top py-0.5">
                              Dana Insentif Penanggungjawab Lembaga
                            </td>
                          </tr>
                          <tr>
                            <td className="w-[22px] align-top py-0.5 text-center">&bull;</td>
                            <td className="w-[110px] align-top py-0.5 whitespace-nowrap">
                              Periode
                            </td>
                            <td className="w-[16px] align-top py-0.5 text-center">:</td>
                            <td className="align-top py-0.5 tabular-nums">
                              {formatTanggalIndoLong(selectedBastData.startDate)} s/d{' '}
                              {formatTanggalIndoLong(selectedBastData.endDate)}
                            </td>
                          </tr>
                          <tr>
                            <td className="w-[22px] align-top py-0.5 text-center">&bull;</td>
                            <td className="w-[110px] align-top py-0.5 whitespace-nowrap">
                              Jumlah Dana
                            </td>
                            <td className="w-[16px] align-top py-0.5 text-center">:</td>
                            <td className="align-top py-0.5">
                              <span className="tabular-nums">
                                {formatRupiahBastFasilitas(selectedBastData.totalInsentif)}
                              </span>{' '}
                              (<em>{formatTerbilangFasilitas(selectedBastData.totalInsentif)}</em>)
                            </td>
                          </tr>
                        </tbody>
                      </table>

                      {/* Paragraf Penutup */}
                      <p className="text-left text-[14.5px] leading-relaxed mb-7">
                        {getBastFasilitasClosingText()}
                      </p>

                      {/* Area Tanda Tangan: Pihak Pertama (Kiri) & Pihak Kedua (Kanan) */}
                      <table className="w-full border-collapse text-[14.5px] leading-snug">
                        <tbody>
                          <tr>
                            <td className="w-[58%] align-top">
                              <div>&nbsp;</div>
                              <div className="font-bold">Pihak Pertama</div>
                              <div className="h-16" />
                              <div className="underline">{selectedBastData.pihakPertama}</div>
                              <div>
                                {selectedBastData.pihakPertamaJabatanTtd || 'Ka. SPPG'}
                              </div>
                            </td>
                            <td className="w-[42%] align-top">
                              <div>
                                {tempatTtd}, {formatTanggalIndoLong(selectedBastData.tanggalCetak)}
                              </div>
                              <div className="font-bold">Pihak Kedua</div>
                              <div className="h-16" />
                              <div className="underline">{selectedBastData.pihakKedua}</div>
                              <div>
                                {selectedBastData.pihakKeduaJabatanTtd || 'Perwakilan Yayasan'}
                              </div>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL: PENGATURAN PENOMORAN SURAT BAST FASILITAS (MODEL BAST & SLIP GAJI) */}
      {isNumberingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-amber-50 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 rounded-2xl shrink-0">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Pengaturan Penomoran BAST Fasilitas
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sesuai Standar Etika Administrasi Persuratan SPPG
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNumberingModalOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                aria-label="Tutup Modal Penomoran"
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
                {(modalNumberConfig.kodeJenis || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis).toUpperCase()}/
                {(modalNumberConfig.kodeInstansi || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi).toUpperCase()}/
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
                    {(modalNumberConfig.kodeJenis || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis).toUpperCase()}
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] text-slate-400">3. Instansi</span>
                  <span className="font-bold text-purple-400 truncate block">
                    {(modalNumberConfig.kodeInstansi || DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeInstansi).toUpperCase()}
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
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-amber-500"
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
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-amber-500 cursor-pointer"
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

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700 dark:text-slate-300">
                    Nomor Urut Aktif Berikutnya (Fasilitas Pertama di Daftar)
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
                      className="text-[10px] font-bold text-amber-600 hover:underline cursor-pointer"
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
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-amber-500"
                />
              </div>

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
                    placeholder={DEFAULT_BERITA_ACARA_FASILITAS_NUMBERING.kodeJenis}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold uppercase font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-amber-500"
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
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold uppercase font-mono text-slate-800 dark:text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    Reset Nomor Urut Setiap Bulan Baru
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Otomatis kembali ke Nomor Urut Awal ketika berganti bulan/tahun.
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
                  className="w-5 h-5 rounded accent-emerald-600 cursor-pointer shrink-0"
                />
              </div>

              <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-2xl border border-amber-200/70 dark:border-amber-800/60 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-amber-900 dark:text-amber-200">
                    Naikkan Nomor Otomatis (+1) Setelah Cetak / Unduh PDF
                  </div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-300">
                    Mencetak atau mengunduh PDF langsung menyimpan urutan berikutnya.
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
                  className="w-5 h-5 rounded accent-amber-600 cursor-pointer shrink-0"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNumberingModalOpen(false)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer flex items-center justify-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingNumbering}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50 flex items-center justify-center"
                >
                  {savingNumbering ? 'Menyimpan...' : 'Simpan Pengaturan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
