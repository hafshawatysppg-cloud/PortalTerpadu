import { jsPDF } from 'jspdf';
import { MasterDivisi } from '../types';
import type { MasterDocumentTemplateConfig, MasterSignature } from '../types/documentTemplate';

const isValidSignerName = (val?: string | null): val is string => {
  const clean = String(val || '').trim();
  return Boolean(clean && clean !== '-' && clean !== '—');
};

type DivisiSignerCandidate = Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi' | 'jabatanNama'>;

const escapeSigHtml = (val: string): string =>
  String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getPdfImgFormat = (dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' => {
  const lower = String(dataUrl || '').toLowerCase();
  if (lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg')) return 'JPEG';
  if (lower.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
};

// Short-lived cache for Master Divisi list used by async print/PDF helpers
let cachedDivisiList: MasterDivisi[] | null = null;
let cachedDivisiAt = 0;
let divisiFetchPromise: Promise<MasterDivisi[]> | null = null;
const DIVISI_CACHE_TTL_MS = 5000;

export function invalidateMasterDivisiCache(): void {
  cachedDivisiList = null;
  cachedDivisiAt = 0;
}

if (typeof window !== 'undefined') {
  window.addEventListener('sppg-mysql-collection-refresh', (ev: Event) => {
    const detail = (ev as CustomEvent<{ collection?: string }>).detail;
    if (!detail?.collection || detail.collection === 'divisi') {
      invalidateMasterDivisiCache();
    }
  });
}

export async function fetchMasterDivisiList(forceRefresh = false): Promise<MasterDivisi[]> {
  const now = Date.now();
  if (!forceRefresh && cachedDivisiList && now - cachedDivisiAt < DIVISI_CACHE_TTL_MS) {
    return cachedDivisiList;
  }
  if (!forceRefresh && divisiFetchPromise) {
    return divisiFetchPromise;
  }

  divisiFetchPromise = (async () => {
    try {
      const res = await fetch('/api/v1/master/divisi');
      if (!res.ok) return cachedDivisiList || [];
      const json = (await res.json()) as { success?: boolean; data?: MasterDivisi[] };
      if (Array.isArray(json?.data)) {
        cachedDivisiList = json.data;
        cachedDivisiAt = Date.now();
        return json.data;
      }
      return cachedDivisiList || [];
    } catch {
      return cachedDivisiList || [];
    } finally {
      divisiFetchPromise = null;
    }
  })();

  return divisiFetchPromise;
}

/**
 * Mengambil nama penandatangan Tim Distribusi dari data Master Divisi (bagian Divisi Distribusi).
 * Memprioritaskan kecocokan nama "Divisi Distribusi", lalu divisi yang mengandung kata "distribusi".
 */
export function resolveDivisiDistribusiName(
  divisiList: Array<Partial<DivisiSignerCandidate>>
): string | null {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return null;

  const exactMatch = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return (
      (namaLower === 'divisi distribusi' || jabLower === 'divisi distribusi') &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (exactMatch) return exactMatch.kepalaDivisi!.trim();

  const containsDivisiDistribusi = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return (
      (namaLower.includes('divisi distribusi') || jabLower.includes('divisi distribusi')) &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (containsDivisiDistribusi) return containsDivisiDistribusi.kepalaDivisi!.trim();

  const containsDistribusi = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    const kodeUpper = String(d?.kode || '').trim().toUpperCase();
    return (
      (namaLower.includes('distribusi') ||
        jabLower.includes('distribusi') ||
        ['DIST', 'DST'].includes(kodeUpper)) &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (containsDistribusi) return containsDistribusi.kepalaDivisi!.trim();

  return null;
}

/**
 * Mengambil nama Pengawas Keuangan dari Master Divisi (fallback: Muhammad Fadil, S. E).
 */
export function resolvePengawasKeuanganName(
  divisiList: Array<Partial<DivisiSignerCandidate>>,
  fallback = 'Muhammad Fadil, S. E'
): string {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return fallback;

  const exactMatch = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return (
      (namaLower === 'pengawas keuangan' || jabLower === 'pengawas keuangan') &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (exactMatch) return exactMatch.kepalaDivisi!.trim();

  const containsPengawasKeuangan = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    const kodeUpper = String(d?.kode || '').trim().toUpperCase();
    return (
      (namaLower.includes('pengawas keuangan') ||
        jabLower.includes('pengawas keuangan') ||
        ['PK', 'KEU-PK', 'PENGAWAS-KEUANGAN'].includes(kodeUpper)) &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (containsPengawasKeuangan) return containsPengawasKeuangan.kepalaDivisi!.trim();

  const containsKeuangan = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return (
      (namaLower.includes('keuangan') || jabLower.includes('keuangan') || jabLower.includes('akuntan')) &&
      isValidSignerName(d?.kepalaDivisi) &&
      d.kepalaDivisi!.trim() !== 'Drs. Bambang Hariyanto, M.Si'
    );
  });
  if (containsKeuangan) return containsKeuangan.kepalaDivisi!.trim();

  return fallback;
}

/**
 * Mengambil nama Kepala SPPG (Ka. SPPG) dari Master Divisi (fallback: SRI ROHAYU, S. Pd).
 */
export function resolveKepalaSppgName(
  divisiList: Array<Partial<DivisiSignerCandidate>>,
  fallback = 'SRI ROHAYU, S. Pd'
): string {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return fallback;

  const exactMatch = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return (
      (['kepala sppg', 'ka. sppg', 'ka sppg'].includes(namaLower) ||
        ['kepala sppg', 'ka. sppg', 'ka sppg'].includes(jabLower)) &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (exactMatch) return exactMatch.kepalaDivisi!.trim();

  const containsKepala = divisiList.find((d) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    const kodeUpper = String(d?.kode || '').trim().toUpperCase();
    return (
      (namaLower.includes('kepala sppg') ||
        namaLower.includes('ka. sppg') ||
        namaLower.includes('ka sppg') ||
        jabLower.includes('kepala sppg') ||
        jabLower.includes('ka. sppg') ||
        jabLower.includes('ka sppg') ||
        ['KA-SPPG', 'KSPPG', 'SPPG'].includes(kodeUpper)) &&
      isValidSignerName(d?.kepalaDivisi)
    );
  });
  if (containsKepala) return containsKepala.kepalaDivisi!.trim();

  return fallback;
}

function findDivisiByMatchers(
  divisiList: Array<Partial<DivisiSignerCandidate>>,
  exactNames: string[],
  containsTerms: string[],
  exactCodes: string[]
): Partial<DivisiSignerCandidate> | undefined {
  if (!Array.isArray(divisiList) || divisiList.length === 0) return undefined;

  const matchesExact = (d: Partial<DivisiSignerCandidate>) => {
    const namaLower = String(d?.nama || '').trim().toLowerCase();
    const jabLower = String(d?.jabatanNama || '').trim().toLowerCase();
    return exactNames.includes(namaLower) || (Boolean(jabLower) && exactNames.includes(jabLower));
  };

  const matchesContainsOrCode = (d: Partial<DivisiSignerCandidate>) => {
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

export interface OfficialReportSignerItem {
  roleLabel: string;
  jabatan: string;
  nama: string;
  signatureImageUrl?: string;
  stampImageUrl?: string;
}

export interface OfficialReportSignersTriple {
  col1: OfficialReportSignerItem;
  col2: OfficialReportSignerItem;
  col3: OfficialReportSignerItem;
}

const formatNameInParentheses = (name: string): string => {
  const clean = String(name || '').trim();
  if (!clean) return '(-)';
  if (clean.startsWith('(') && clean.endsWith(')')) return clean;
  return `(${clean})`;
};

const findTemplateSignatureByKeywords = (
  signatures: MasterSignature[] | undefined,
  keywords: string[]
): MasterSignature | undefined => {
  if (!Array.isArray(signatures) || signatures.length === 0) return undefined;
  return signatures.find((s) => {
    if (s.isActive === false) return false;
    const hay = `${s.jabatan || ''} ${s.keterangan || ''} ${s.nama || ''}`.toLowerCase();
    return keywords.some((kw) => hay.includes(kw));
  });
};

/**
 * Menyinkronkan 3 kolom tanda tangan resmi standar:
 * - Col 1: Disusun Oleh / Asisten Lapangan
 * - Col 2: Diperiksa Oleh / Pengawas Keuangan
 * - Col 3: Disetujui Oleh / Kepala SPPG
 * Prioritas nama & jabatan langsung dari Master Divisi, dengan fallback ke Master Template Dokumen & default.
 */
export function resolveOfficialReportSigners(
  divisiList: Array<Partial<DivisiSignerCandidate>>,
  templateConfig?: MasterDocumentTemplateConfig
): OfficialReportSignersTriple {
  const sigs = templateConfig?.signatures || [];

  // 1. Disusun Oleh - Asisten Lapangan
  const matchedAslap = findDivisiByMatchers(
    divisiList,
    ['asisten lapangan', 'aslap'],
    ['asisten lapangan', 'aslap', 'lapangan'],
    ['ASLAP', 'ASL', 'LAP']
  );
  const templateAslap = findTemplateSignatureByKeywords(sigs, ['asisten lapangan', 'aslap']);
  const aslapJabatan =
    String(matchedAslap?.jabatanNama || matchedAslap?.nama || '').trim() ||
    'Asisten Lapangan';
  const aslapNama = isValidSignerName(matchedAslap?.kepalaDivisi)
    ? matchedAslap!.kepalaDivisi!.trim()
    : isValidSignerName(templateAslap?.nama)
    ? templateAslap!.nama.trim()
    : 'Qoidul Muttaqin, M. E';

  // 2. Diperiksa Oleh - Pengawas Keuangan
  const matchedPengawas = findDivisiByMatchers(
    divisiList,
    ['pengawas keuangan', 'akuntan', 'bendahara'],
    ['pengawas keuangan', 'keuangan', 'akuntan', 'bendahara'],
    ['PK', 'KEU-PK', 'PENGAWAS-KEUANGAN', 'AKN']
  );
  const templatePengawas = findTemplateSignatureByKeywords(sigs, [
    'pengawas keuangan',
    'pengawas',
    'keuangan',
    'akuntan',
    'bendahara'
  ]);
  const isSeedPlaceholderBambang =
    String(matchedPengawas?.kepalaDivisi || '').trim() === 'Drs. Bambang Hariyanto, M.Si';
  const pengawasJabatanRaw = String(
    matchedPengawas?.jabatanNama || matchedPengawas?.nama || ''
  ).trim();
  const pengawasJabatan =
    pengawasJabatanRaw && !isSeedPlaceholderBambang ? pengawasJabatanRaw : 'Pengawas Keuangan';
  const pengawasNama =
    isValidSignerName(matchedPengawas?.kepalaDivisi) && !isSeedPlaceholderBambang
      ? matchedPengawas!.kepalaDivisi!.trim()
      : isValidSignerName(templatePengawas?.nama)
      ? templatePengawas!.nama.trim()
      : 'Muhammad Fadil, S. E';

  // 3. Disetujui Oleh - Kepala SPPG
  const matchedKepala = findDivisiByMatchers(
    divisiList,
    ['kepala sppg', 'ka. sppg', 'ka sppg'],
    ['kepala sppg', 'ka. sppg', 'ka sppg'],
    ['KA-SPPG', 'KSPPG', 'SPPG']
  );
  const templateKepala = findTemplateSignatureByKeywords(sigs, ['kepala sppg', 'ka. sppg', 'kepala']);
  const profileKepala = String(templateConfig?.profile?.penanggungJawabNama || '').trim();
  const isSeedPlaceholderAhmad = profileKepala === 'Dr. H. Ahmad Pratama, M.Kom';
  const kepalaJabatan =
    String(matchedKepala?.jabatanNama || matchedKepala?.nama || '').trim() ||
    'Kepala SPPG';
  const kepalaNama = isValidSignerName(matchedKepala?.kepalaDivisi)
    ? matchedKepala!.kepalaDivisi!.trim()
    : isValidSignerName(templateKepala?.nama)
    ? templateKepala!.nama.trim()
    : isValidSignerName(profileKepala) && !isSeedPlaceholderAhmad
    ? profileKepala
    : 'SRI ROHAYU, S. Pd';

  return {
    col1: {
      roleLabel: 'Disusun Oleh',
      jabatan: aslapJabatan,
      nama: aslapNama,
      signatureImageUrl: templateAslap?.signatureImageUrl,
      stampImageUrl: templateAslap?.stampImageUrl
    },
    col2: {
      roleLabel: 'Diperiksa Oleh',
      jabatan: pengawasJabatan,
      nama: pengawasNama,
      signatureImageUrl: templatePengawas?.signatureImageUrl,
      stampImageUrl: templatePengawas?.stampImageUrl
    },
    col3: {
      roleLabel: 'Disetujui Oleh',
      jabatan: kepalaJabatan,
      nama: kepalaNama,
      signatureImageUrl: templateKepala?.signatureImageUrl,
      stampImageUrl: templateKepala?.stampImageUrl
    }
  };
}

/**
 * Menghasilkan blok HTML tanda tangan standar sesuai format:
 * Mengetahui
 * Disusun Oleh / Asisten Lapangan / (Nama) | Diperiksa Oleh / Pengawas Keuangan / (Nama) | Disetujui Oleh / Kepala SPPG / (Nama)
 */
export function buildOfficialThreeColumnSignatureHtml(
  signers: OfficialReportSignersTriple,
  options?: {
    marginTopPx?: number;
    fontSizePt?: string;
    gapHeightPx?: number;
    fontFamily?: string;
    imageMap?: Partial<Record<'col1' | 'col2' | 'col3', { sigUrl?: string; stampUrl?: string }>>;
  }
): string {
  const marginTop = options?.marginTopPx ?? 22;
  const fontSize = options?.fontSizePt ?? '9.5pt';
  const gapHeight = options?.gapHeightPx ?? 52;
  const fontFamCss = options?.fontFamily ? `font-family: ${options.fontFamily};` : '';
  const cols: Array<{ key: 'col1' | 'col2' | 'col3'; item: OfficialReportSignerItem }> = [
    { key: 'col1', item: signers.col1 },
    { key: 'col2', item: signers.col2 },
    { key: 'col3', item: signers.col3 }
  ];

  const colsHtml = cols
    .map(({ key, item }) => {
      const customImgs = options?.imageMap?.[key];
      const sigSrc = customImgs?.sigUrl || item.signatureImageUrl || '';
      const stampSrc = customImgs?.stampUrl || item.stampImageUrl || '';
      return `
        <div style="text-align: left; display: flex; flex-direction: column; align-items: flex-start;">
          <div style="line-height: 1.38;">
            <div style="font-weight: 400;">${escapeSigHtml(item.roleLabel)}</div>
            <div style="font-weight: 400;">${escapeSigHtml(item.jabatan)}</div>
          </div>
          <div style="position: relative; height: ${gapHeight}px; width: 100%; display: flex; align-items: center; justify-content: flex-start; margin: 4px 0;">
            ${
              stampSrc
                ? `<img src="${escapeSigHtml(stampSrc)}" alt="Stempel" style="max-height: ${Math.max(36, gapHeight - 6)}px; max-width: 52px; object-fit: contain; opacity: 0.78; position: absolute; left: 48px; z-index: 1;" />`
                : ''
            }
            ${
              sigSrc
                ? `<img src="${escapeSigHtml(sigSrc)}" alt="TTD ${escapeSigHtml(item.nama)}" style="max-height: ${Math.max(36, gapHeight - 6)}px; max-width: 130px; object-fit: contain; position: relative; z-index: 2;" />`
                : ''
            }
          </div>
          <div style="font-weight: 700; text-decoration: none; text-align: left;">${escapeSigHtml(
            formatNameInParentheses(item.nama)
          )}</div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="official-sig-block" style="width: 100%; margin-top: ${marginTop}px; page-break-inside: avoid; text-align: left; font-size: ${fontSize}; color: #0f172a; ${fontFamCss}">
      <div style="font-weight: 700; margin-bottom: 4px; text-align: left;">Mengetahui</div>
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; width: 100%; align-items: start; text-align: left;">
        ${colsHtml}
      </div>
    </div>
  `;
}

/**
 * Menggambar blok tanda tangan standar 3 kolom rata kiri pada jsPDF sesuai format:
 * Mengetahui
 * Disusun Oleh / Asisten Lapangan / (Nama) | Diperiksa Oleh / Pengawas Keuangan / (Nama) | Disetujui Oleh / Kepala SPPG / (Nama)
 */
export function drawOfficialThreeColumnSignaturePdf(
  doc: jsPDF,
  signers: OfficialReportSignersTriple,
  options?: {
    startY: number;
    marginLeft?: number;
    marginRight?: number;
    bottomMargin?: number;
    fontName?: 'helvetica' | 'times' | 'courier';
    fontSize?: number;
    signatureSpaceMm?: number;
    onAddPage?: () => number | void;
    imageMap?: Partial<Record<'col1' | 'col2' | 'col3', { sigUrl?: string }>>;
  }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginLeft = options?.marginLeft ?? 12;
  const marginRight = options?.marginRight ?? 12;
  const bottomMargin = options?.bottomMargin ?? 14;
  const fontName = options?.fontName ?? 'helvetica';
  const fontSize = options?.fontSize ?? 9;
  const sigSpaceMm = options?.signatureSpaceMm ?? 20;

  let y = options?.startY ?? 20;
  const requiredHeight = 14 + sigSpaceMm + 8;

  if (y + requiredHeight > pageHeight - bottomMargin) {
    doc.addPage();
    const nextY = options?.onAddPage?.();
    y = typeof nextY === 'number' ? nextY : 20;
  }

  const contentWidth = pageWidth - marginLeft - marginRight;
  const colPositions = [
    marginLeft,
    marginLeft + contentWidth * 0.35,
    marginLeft + contentWidth * 0.70
  ];
  const items: Array<{ key: 'col1' | 'col2' | 'col3'; item: OfficialReportSignerItem }> = [
    { key: 'col1', item: signers.col1 },
    { key: 'col2', item: signers.col2 },
    { key: 'col3', item: signers.col3 }
  ];

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(fontSize);
  doc.setFont(fontName, 'bold');
  doc.text('Mengetahui', marginLeft, y);

  const labelY = y + 5.5;
  const jabatanY = labelY + 4.3;
  const nameY = jabatanY + sigSpaceMm;

  items.forEach(({ key, item }, idx) => {
    const colX = colPositions[idx];
    doc.setFont(fontName, 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(15, 23, 42);
    doc.text(item.roleLabel, colX, labelY);
    doc.text(item.jabatan, colX, jabatanY);

    const imgUrl = options?.imageMap?.[key]?.sigUrl;
    if (imgUrl) {
      try {
        doc.addImage(imgUrl, getPdfImgFormat(imgUrl), colX, jabatanY + 2, 26, Math.max(10, sigSpaceMm - 5));
      } catch {
        // ignore invalid signature image
      }
    }

    doc.setFont(fontName, 'bold');
    doc.text(formatNameInParentheses(item.nama), colX, nameY);
  });

  return nameY + 4;
}

export interface OfficialReportSignersDouble {
  col1: OfficialReportSignerItem;
  col2: OfficialReportSignerItem;
}

/**
 * Penandatangan Cetak Laporan Terpadu Modul Akuntan (2 kolom, tanpa Kepala Lapangan):
 * - Col 1: Diperiksa Oleh / Pengawas Keuangan
 * - Col 2: Disetujui Oleh / Kepala SPPG
 */
export function resolveAkuntanTwoColumnSigners(
  divisiList: Array<Partial<DivisiSignerCandidate>>,
  templateConfig?: MasterDocumentTemplateConfig
): OfficialReportSignersDouble {
  const triple = resolveOfficialReportSigners(divisiList, templateConfig);
  return {
    col1: triple.col2,
    col2: triple.col3
  };
}

/**
 * Penandatangan seluruh dokumen laporan Menu Gizi (2 kolom, tanpa Akuntan & Kepala Lapangan):
 * - Col 1: Disusun Oleh / Pengawas Gizi
 * - Col 2: Disetujui Oleh / Kepala SPPG
 */
export function resolveGiziReportSigners(
  divisiList: Array<Partial<DivisiSignerCandidate>>,
  templateConfig?: MasterDocumentTemplateConfig
): OfficialReportSignersDouble {
  const sigs = templateConfig?.signatures || [];
  const triple = resolveOfficialReportSigners(divisiList, templateConfig);

  const matchedGizi = findDivisiByMatchers(
    divisiList,
    ['pengawas gizi', 'ahli gizi', 'tenaga ahli gizi', 'divisi gizi', 'gizi'],
    ['pengawas gizi', 'ahli gizi', 'gizi'],
    ['GIZI', 'PG', 'AG', 'AHLI-GIZI']
  );
  const templateGizi = findTemplateSignatureByKeywords(sigs, [
    'pengawas gizi',
    'ahli gizi',
    'nutrisionis',
    'gizi'
  ]);

  const rawJabatanGizi = String(matchedGizi?.jabatanNama || '').trim();
  const rawNamaDivisiGizi = String(matchedGizi?.nama || '').trim();
  const giziJabatan =
    rawJabatanGizi ||
    (rawNamaDivisiGizi.toLowerCase().includes('pengawas') ? rawNamaDivisiGizi : 'Pengawas Gizi');

  const giziNama = isValidSignerName(matchedGizi?.kepalaDivisi)
    ? matchedGizi!.kepalaDivisi!.trim()
    : isValidSignerName(templateGizi?.nama)
    ? templateGizi!.nama.trim()
    : 'Fitria, S. ST';

  return {
    col1: {
      roleLabel: 'Disusun Oleh',
      jabatan: giziJabatan,
      nama: giziNama,
      signatureImageUrl: templateGizi?.signatureImageUrl,
      stampImageUrl: templateGizi?.stampImageUrl
    },
    col2: triple.col3
  };
}

/**
 * Menghasilkan blok HTML tanda tangan 2 kolom rata kiri.
 */
export function buildOfficialTwoColumnSignatureHtml(
  signers: OfficialReportSignersDouble,
  options?: {
    marginTopPx?: number;
    fontSizePt?: string;
    gapHeightPx?: number;
    fontFamily?: string;
    imageMap?: Partial<Record<'col1' | 'col2', { sigUrl?: string; stampUrl?: string }>>;
  }
): string {
  const marginTop = options?.marginTopPx ?? 22;
  const fontSize = options?.fontSizePt ?? '9.5pt';
  const gapHeight = options?.gapHeightPx ?? 52;
  const fontFamCss = options?.fontFamily ? `font-family: ${options.fontFamily};` : '';
  const cols: Array<{ key: 'col1' | 'col2'; item: OfficialReportSignerItem }> = [
    { key: 'col1', item: signers.col1 },
    { key: 'col2', item: signers.col2 }
  ];

  const colsHtml = cols
    .map(({ key, item }) => {
      const customImgs = options?.imageMap?.[key];
      const sigSrc = customImgs?.sigUrl || item.signatureImageUrl || '';
      const stampSrc = customImgs?.stampUrl || item.stampImageUrl || '';
      return `
        <div style="text-align: left; display: flex; flex-direction: column; align-items: flex-start;">
          <div style="line-height: 1.38;">
            <div style="font-weight: 400;">${escapeSigHtml(item.roleLabel)}</div>
            <div style="font-weight: 400;">${escapeSigHtml(item.jabatan)}</div>
          </div>
          <div style="position: relative; height: ${gapHeight}px; width: 100%; display: flex; align-items: center; justify-content: flex-start; margin: 4px 0;">
            ${
              stampSrc
                ? `<img src="${escapeSigHtml(stampSrc)}" alt="Stempel" style="max-height: ${Math.max(36, gapHeight - 6)}px; max-width: 52px; object-fit: contain; opacity: 0.78; position: absolute; left: 48px; z-index: 1;" />`
                : ''
            }
            ${
              sigSrc
                ? `<img src="${escapeSigHtml(sigSrc)}" alt="TTD ${escapeSigHtml(item.nama)}" style="max-height: ${Math.max(36, gapHeight - 6)}px; max-width: 130px; object-fit: contain; position: relative; z-index: 2;" />`
                : ''
            }
          </div>
          <div style="font-weight: 700; text-decoration: none; text-align: left;">${escapeSigHtml(
            formatNameInParentheses(item.nama)
          )}</div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="official-sig-block" style="width: 100%; margin-top: ${marginTop}px; page-break-inside: avoid; text-align: left; font-size: ${fontSize}; color: #0f172a; ${fontFamCss}">
      <div style="font-weight: 700; margin-bottom: 4px; text-align: left;">Mengetahui</div>
      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 28px; width: 100%; align-items: start; text-align: left;">
        ${colsHtml}
      </div>
    </div>
  `;
}

/**
 * Menggambar blok tanda tangan 2 kolom rata kiri pada jsPDF.
 */
export function drawOfficialTwoColumnSignaturePdf(
  doc: jsPDF,
  signers: OfficialReportSignersDouble,
  options?: {
    startY: number;
    marginLeft?: number;
    marginRight?: number;
    bottomMargin?: number;
    fontName?: 'helvetica' | 'times' | 'courier';
    fontSize?: number;
    signatureSpaceMm?: number;
    onAddPage?: () => number | void;
    imageMap?: Partial<Record<'col1' | 'col2', { sigUrl?: string }>>;
  }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginLeft = options?.marginLeft ?? 12;
  const marginRight = options?.marginRight ?? 12;
  const bottomMargin = options?.bottomMargin ?? 14;
  const fontName = options?.fontName ?? 'helvetica';
  const fontSize = options?.fontSize ?? 9;
  const sigSpaceMm = options?.signatureSpaceMm ?? 20;

  let y = options?.startY ?? 20;
  const requiredHeight = 14 + sigSpaceMm + 8;

  if (y + requiredHeight > pageHeight - bottomMargin) {
    doc.addPage();
    const nextY = options?.onAddPage?.();
    y = typeof nextY === 'number' ? nextY : 20;
  }

  const contentWidth = pageWidth - marginLeft - marginRight;
  const colPositions = [
    marginLeft,
    marginLeft + contentWidth * 0.56
  ];
  const items: Array<{ key: 'col1' | 'col2'; item: OfficialReportSignerItem }> = [
    { key: 'col1', item: signers.col1 },
    { key: 'col2', item: signers.col2 }
  ];

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(fontSize);
  doc.setFont(fontName, 'bold');
  doc.text('Mengetahui', marginLeft, y);

  const labelY = y + 5.5;
  const jabatanY = labelY + 4.3;
  const nameY = jabatanY + sigSpaceMm;

  items.forEach(({ key, item }, idx) => {
    const colX = colPositions[idx];
    doc.setFont(fontName, 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(15, 23, 42);
    doc.text(item.roleLabel, colX, labelY);
    doc.text(item.jabatan, colX, jabatanY);

    const imgUrl = options?.imageMap?.[key]?.sigUrl;
    if (imgUrl) {
      try {
        doc.addImage(imgUrl, getPdfImgFormat(imgUrl), colX, jabatanY + 2, 26, Math.max(10, sigSpaceMm - 5));
      } catch {
        // ignore invalid signature image
      }
    }

    doc.setFont(fontName, 'bold');
    doc.text(formatNameInParentheses(item.nama), colX, nameY);
  });

  return nameY + 4;
}

export interface BastFasilitasSignerInfo {
  pihakPertamaNama: string;
  pihakPertamaJabatan: string;
  pihakPertamaJabatanTtd: string;
  pihakKeduaNama: string;
  pihakKeduaJabatan: string;
  pihakKeduaJabatanTtd: string;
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
  const defaultPertamaNama = options?.fallbackPihakPertamaNama || 'SRI ROHAYU, S. Pd';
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


