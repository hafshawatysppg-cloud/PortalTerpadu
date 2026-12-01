import { MasterDivisi } from '../types';

const isValidSignerName = (val?: string | null): val is string => {
  const clean = String(val || '').trim();
  return Boolean(clean && clean !== '-' && clean !== '—');
};

/**
 * Mengambil nama penandatangan Tim Distribusi dari data Master Divisi (bagian Divisi Distribusi).
 * Memprioritaskan kecocokan nama "Divisi Distribusi", lalu divisi yang mengandung kata "distribusi".
 */
export function resolveDivisiDistribusiName(
  divisiList: Array<Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi'>>
): string | null {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return null;

  // 1. Persis "Divisi Distribusi" dengan kepalaDivisi terisi
  const exactMatch = divisiList.find(
    (d) =>
      String(d?.nama || '').trim().toLowerCase() === 'divisi distribusi' &&
      isValidSignerName(d?.kepalaDivisi)
  );
  if (exactMatch) return exactMatch.kepalaDivisi!.trim();

  // 2. Mengandung "Divisi Distribusi" dengan kepalaDivisi terisi
  const containsDivisiDistribusi = divisiList.find(
    (d) =>
      String(d?.nama || '').trim().toLowerCase().includes('divisi distribusi') &&
      isValidSignerName(d?.kepalaDivisi)
  );
  if (containsDivisiDistribusi) return containsDivisiDistribusi.kepalaDivisi!.trim();

  // 3. Mengandung kata "distribusi" atau berkode DIST / DST dengan kepalaDivisi terisi
  const containsDistribusi = divisiList.find(
    (d) =>
      (String(d?.nama || '').trim().toLowerCase().includes('distribusi') ||
        ['DIST', 'DST'].includes(String(d?.kode || '').trim().toUpperCase())) &&
      isValidSignerName(d?.kepalaDivisi)
  );
  if (containsDistribusi) return containsDistribusi.kepalaDivisi!.trim();

  return null;
}

/**
 * Mengambil nama Pengawas Keuangan dari Master Divisi (fallback: Muhammad Fadil, S.Akun).
 */
export function resolvePengawasKeuanganName(
  divisiList: Array<Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi'>>,
  fallback = 'Muhammad Fadil, S.Akun'
): string {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return fallback;

  const exactMatch = divisiList.find(
    (d) =>
      String(d?.nama || '').trim().toLowerCase() === 'pengawas keuangan' &&
      isValidSignerName(d?.kepalaDivisi)
  );
  if (exactMatch) return exactMatch.kepalaDivisi!.trim();

  const containsPengawasKeuangan = divisiList.find(
    (d) =>
      (String(d?.nama || '').trim().toLowerCase().includes('pengawas keuangan') ||
        ['PK', 'KEU-PK', 'PENGAWAS-KEUANGAN'].includes(String(d?.kode || '').trim().toUpperCase())) &&
      isValidSignerName(d?.kepalaDivisi)
  );
  if (containsPengawasKeuangan) return containsPengawasKeuangan.kepalaDivisi!.trim();

  // Hanya gunakan divisi "Keuangan" jika user telah mengubah nama default placeholder seed
  const containsKeuangan = divisiList.find(
    (d) =>
      String(d?.nama || '').trim().toLowerCase().includes('keuangan') &&
      isValidSignerName(d?.kepalaDivisi) &&
      d.kepalaDivisi!.trim() !== 'Drs. Bambang Hariyanto, M.Si'
  );
  if (containsKeuangan) return containsKeuangan.kepalaDivisi!.trim();

  return fallback;
}

/**
 * Mengambil nama Kepala SPPG (Ka. SPPG) dari Master Divisi (fallback: Sri Rohayu, S.Pd).
 */
export function resolveKepalaSppgName(
  divisiList: Array<Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi'>>,
  fallback = 'Sri Rohayu, S.Pd'
): string {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return fallback;

  const exactMatch = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    return (
      (namaLower === 'kepala sppg' || namaLower === 'ka. sppg' || namaLower === 'ka sppg') &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (exactMatch) return exactMatch.kepalaDivisi!.trim();

  const containsKepala = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const kodeUpper = String(d?.kode || '').trim().toUpperCase();
    return (
      (namaLower.includes('kepala sppg') ||
        namaLower.includes('ka. sppg') ||
        namaLower.includes('ka sppg') ||
        ['KA-SPPG', 'KSPPG', 'SPPG'].includes(kodeUpper)) &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (containsKepala) return containsKepala.kepalaDivisi!.trim();

  return fallback;
}

export interface BastFasilitasSignerInfo {
  pihakPertamaNama: string;
  pihakPertamaJabatan: string;
  pihakPertamaJabatanTtd: string;
  pihakKeduaNama: string;
  pihakKeduaJabatan: string;
  pihakKeduaJabatanTtd: string;
}

type DivisiSignerCandidate = Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi' | 'jabatanNama'>;

function findDivisiByMatchers(
  divisiList: Array<DivisiSignerCandidate>,
  exactNames: string[],
  containsTerms: string[],
  exactCodes: string[]
): DivisiSignerCandidate | undefined {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return undefined;

  const matchesExact = (d: DivisiSignerCandidate) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return exactNames.includes(namaLower) || (Boolean(jabLower) && exactNames.includes(jabLower));
  };

  const matchesContainsOrCode = (d: DivisiSignerCandidate) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    const kodeUpper = String(d?.kode || '').trim().toUpperCase();
    return (
      containsTerms.some((t) => namaLower.includes(t) || jabLower.includes(t)) ||
      exactCodes.includes(kodeUpper)
    );
  };

  return (
    divisiList.find((d) => matchesExact(d) && isValidSignerName(d?.kepalaDivisi)) ||
    divisiList.find((d) => matchesContainsOrCode(d) && isValidSignerName(d?.kepalaDivisi)) ||
    divisiList.find((d) => matchesExact(d)) ||
    divisiList.find((d) => matchesContainsOrCode(d))
  );
}

/**
 * Menyinkronkan nama dan jabatan penandatangan Pihak Pertama (Pemberi Dana) &
 * Pihak Kedua (Penerima Dana) untuk Dokumen Berita Acara Fasilitas dari Master Divisi.
 */
export function resolveBastFasilitasSigners(
  divisiList: Array<DivisiSignerCandidate>,
  options?: {
    fallbackPihakPertamaNama?: string;
    fallbackPihakKeduaNama?: string;
  }
): BastFasilitasSignerInfo {
  const defaultPertamaNama = options?.fallbackPihakPertamaNama || 'Sri Rohayu, S.Pd';
  const rawFacilityKedua = String(options?.fallbackPihakKeduaNama || '').trim();
  const defaultKeduaNama =
    isValidSignerName(rawFacilityKedua) &&
    rawFacilityKedua !== 'KH. Moh. Hasan Mutawakkil Alallah, S.H., M.M.'
      ? rawFacilityKedua
      : 'Hayatul Millah, M.M';

  const matchedPertama = findDivisiByMatchers(
    divisiList,
    ['kepala sppg', 'ka. sppg', 'ka sppg', 'pihak pertama', 'pemberi dana'],
    ['kepala sppg', 'ka. sppg', 'ka sppg', 'pihak pertama', 'pemberi dana'],
    ['KA-SPPG', 'KSPPG', 'SPPG', 'PIHAK-1']
  );

  const matchedKedua = findDivisiByMatchers(
    divisiList,
    [
      'perwakilan yayasan',
      'perwakilan yayasan hafshawaty',
      'penanggungjawab lembaga',
      'penanggung jawab lembaga',
      'pic lembaga',
      'pihak kedua',
      'penerima dana'
    ],
    [
      'perwakilan yayasan',
      'yayasan',
      'penanggungjawab lembaga',
      'penanggung jawab lembaga',
      'pic lembaga',
      'pihak kedua',
      'penerima dana'
    ],
    ['YYS', 'YAYASAN', 'PW-YYS', 'PJ-LMB', 'PJL', 'PIHAK-2']
  );

  const rawJabatanPertama = String(matchedPertama?.jabatanNama || matchedPertama?.nama || '').trim();
  const rawJabatanKedua = String(matchedKedua?.jabatanNama || matchedKedua?.nama || '').trim();

  return {
    pihakPertamaNama: isValidSignerName(matchedPertama?.kepalaDivisi)
      ? matchedPertama!.kepalaDivisi!.trim()
      : defaultPertamaNama,
    pihakPertamaJabatan: rawJabatanPertama || 'Kepala SPPG',
    pihakPertamaJabatanTtd: rawJabatanPertama || 'Ka. SPPG',
    pihakKeduaNama: isValidSignerName(matchedKedua?.kepalaDivisi)
      ? matchedKedua!.kepalaDivisi!.trim()
      : defaultKeduaNama,
    pihakKeduaJabatan: rawJabatanKedua || 'Perwakilan Yayasan Hafshawaty',
    pihakKeduaJabatanTtd: rawJabatanKedua || 'Perwakilan Yayasan'
  };
}

