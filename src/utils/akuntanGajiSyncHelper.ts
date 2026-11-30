import { MasterDivisi, MasterJabatan, Petugas, SlipGajiHarian } from '../types';
import { GajiKaryawanRecord, RekapGajiHarianSavedRecord } from '../types/akuntan';
import { generateUniqueDocId } from '../lib/firestoreHelper';
import {
  getAkuntanConfigsSnapshot,
  getGajiKaryawanSnapshot,
  replaceAkuntanDocsForPredicate,
  updateAkuntanConfigDoc,
  waitForOperationalHydration
} from '../lib/firestoreOperationalStore';
import { resolveJabatanAndDivisiFromMaster } from './masterDivisiJabatanHelper';

export function mapSlipsToAkuntanGajiKaryawan(
  targetDate: string,
  slips: SlipGajiHarian[],
  existingGaji: GajiKaryawanRecord[],
  petugasList: Petugas[],
  divisiList: MasterDivisi[],
  jabatanList: MasterJabatan[]
): GajiKaryawanRecord[] {
  return slips.map((s, idx) => {
    const kehadiran = Number(s.kehadiranHari !== undefined ? s.kehadiranHari : 1);
    const tarifHarian = Number(s.tarifGajiPerHari || s.gajiPokokHarian || 120000);
    const gajiPokok = Number(s.gajiPokokHarian ?? Math.round(kehadiran * tarifHarian));
    const tunjanganHadir = Number((s.uangMakanHarian || 0) + (s.uangTransportHarian || 0));
    const uangLembur = Number(s.uangLemburHarian || 0);
    const bonusKinerja = Number(s.bonusHarian || 0);
    const totalPotongan = Number(s.potonganHarian || 0);
    const totalPenerimaan = Number(
      s.totalPenghasilanKotor ?? gajiPokok + tunjanganHadir + uangLembur + bonusKinerja
    );
    const gajiBersih = Number(
      s.totalGajiBersih ?? Math.max(0, totalPenerimaan - totalPotongan)
    );

    const existing = existingGaji.find(
      (g) =>
        (s.nomorSlip && g.nomorSlip === s.nomorSlip) ||
        (s.petugasId && g.id === s.id) ||
        (s.namaPetugas && g.nama.trim().toLowerCase() === s.namaPetugas.trim().toLowerCase())
    );

    const matchedPet = petugasList.find(
      (p) =>
        p.id === s.petugasId ||
        (s.nomorPetugas && p.nomor === s.nomorPetugas) ||
        (s.namaPetugas && p.nama.trim().toLowerCase() === String(s.namaPetugas).trim().toLowerCase())
    );

    const resolvedMaster = resolveJabatanAndDivisiFromMaster({
      rawJabatan: s.jabatan,
      rawDivisi: s.divisi,
      rawKodeDivisi: s.kodeDivisi,
      petugasJabatan: matchedPet?.jabatan,
      petugasDivisi: matchedPet?.divisi,
      petugasKodeDivisi: matchedPet?.kodeDivisi,
      divisiList,
      jabatanList
    });

    return {
      id: existing?.id || s.id || generateUniqueDocId(`GK_${targetDate}`),
      nomorSlip:
        s.nomorSlip ||
        `SLIP/SPPG/${targetDate.replace(/-/g, '')}/${String(idx + 1).padStart(3, '0')}`,
      nik: s.nomorPetugas || s.petugasId || `PTG-${String(idx + 1).padStart(2, '0')}`,
      nama: s.namaPetugas || `Petugas ${idx + 1}`,
      jabatan: resolvedMaster.jabatan || s.jabatan || 'Staf Operasional',
      divisi:
        resolvedMaster.divisi ||
        s.divisi ||
        resolvedMaster.jabatan ||
        s.jabatan ||
        'Operasional SPPG',
      kodeDivisi: resolvedMaster.kodeDivisi || s.kodeDivisi || '',
      tipeGaji: 'Harian',
      hariKerja: kehadiran,
      kehadiranHari: kehadiran,
      gajiPokok,
      tunjanganHadir,
      uangLembur,
      bonusKinerja,
      potonganBpjs: 0,
      potonganAbsensi: totalPotongan,
      totalPenerimaan,
      totalPotongan,
      gajiBersih,
      periode: s.hariTanggalFormatted || `Harian (${targetDate})`,
      tanggalBayar: s.tanggalBayar || s.tanggal || targetDate,
      statusBayar:
        s.statusPembayaran === 'Lunas'
          ? 'Lunas'
          : (s.statusPembayaran as any) || 'Menunggu Verifikasi',
      rekeningBank:
        s.metodePembayaran === 'Tunai'
          ? 'Tunai (Kas Dapur)'
          : s.metodePembayaran || 'Transfer Bank'
    };
  });
}

export async function syncAbsensiAndSlipsToAkuntan(
  targetDate: string,
  slips: SlipGajiHarian[],
  petugasList: Petugas[],
  divisiList: MasterDivisi[],
  jabatanList: MasterJabatan[]
): Promise<GajiKaryawanRecord[]> {
  await waitForOperationalHydration();
  const cfg = getAkuntanConfigsSnapshot();
  if (cfg.gajiKaryawanLockedMap?.[targetDate]) {
    return cfg.rekapGajiHarianMap?.[targetDate]?.records || [];
  }
  const existingGaji = getGajiKaryawanSnapshot();

  const mappedRecords = mapSlipsToAkuntanGajiKaryawan(
    targetDate,
    slips,
    existingGaji,
    petugasList,
    divisiList,
    jabatanList
  );

  const totalPokok = mappedRecords.reduce((sum, item) => sum + (item.gajiPokok || 0), 0);
  const totalBersih = mappedRecords.reduce((sum, item) => sum + (item.gajiBersih || 0), 0);
  const allPaid =
    mappedRecords.length > 0 &&
    mappedRecords.every(
      (r) =>
        r.statusBayar === 'Lunas' ||
        r.statusBayar === 'Dibayar' ||
        r.statusBayar === 'Sudah Dibayar'
    );

  const savedEntry: RekapGajiHarianSavedRecord = {
    tanggal: targetDate,
    totalKaryawanMasuk: mappedRecords.length,
    totalGajiPokok: totalPokok,
    totalGajiBersih: totalBersih,
    statusPembayaran: allPaid ? 'Lunas / Siap Dicairkan' : 'Menunggu Verifikasi',
    savedAt: new Date().toISOString(),
    records: mappedRecords
  };

  const updatedRekapMap = {
    ...(cfg.rekapGajiHarianMap || {}),
    [targetDate]: savedEntry
  };

  const existingForDate = existingGaji.filter(
    (g) => g.tanggalBayar === targetDate || !g.tanggalBayar
  );
  await replaceAkuntanDocsForPredicate('akuntan_gaji_karyawan', mappedRecords, existingForDate);
  await updateAkuntanConfigDoc({
    gajiKaryawanConfigured: true,
    rekapGajiHarianMap: updatedRekapMap
  });

  return mappedRecords;
}

export async function removeDateFromAkuntanGaji(targetDate: string): Promise<void> {
  await waitForOperationalHydration();
  const cfg = getAkuntanConfigsSnapshot();
  if (cfg.gajiKaryawanLockedMap?.[targetDate]) {
    return;
  }
  const existingGaji = getGajiKaryawanSnapshot();

  const nextRekapMap = { ...(cfg.rekapGajiHarianMap || {}) };
  delete nextRekapMap[targetDate];

  const nextLockedMap = { ...(cfg.gajiKaryawanLockedMap || {}) };
  delete nextLockedMap[targetDate];

  const holdsDeletedDate =
    existingGaji.length > 0 &&
    existingGaji.some((rec) => rec.tanggalBayar === targetDate || rec.periode?.includes(targetDate));

  if (holdsDeletedDate) {
    const remaining = existingGaji.filter(
      (rec) => rec.tanggalBayar !== targetDate && !rec.periode?.includes(targetDate)
    );
    await replaceAkuntanDocsForPredicate('akuntan_gaji_karyawan', remaining, existingGaji);
  }

  await updateAkuntanConfigDoc({
    rekapGajiHarianMap: nextRekapMap,
    gajiKaryawanLockedMap: nextLockedMap
  });
}
