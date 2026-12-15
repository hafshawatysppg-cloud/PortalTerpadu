import * as XLSX from 'xlsx';
import {
  mapKelompokToTkpiCategory,
  parseTkpiNumber,
  TkpiCategory,
} from './nutritionCalculator';

export interface ParsedTkpiRow {
  rowNumber: number;
  kelompok_pangan: string;
  jenis: string;
  kode_tkpi: string;
  nama_bahan: string;
  sumber: string;
  kategori: TkpiCategory;
  air_g: number;
  energi_kkal: number;
  protein_g: number;
  lemak_g: number;
  karbohidrat_g: number;
  serat_g: number;
  abu_g: number;
  kalsium_mg: number;
  fosfor_mg: number;
  besi_mg: number;
  natrium_mg: number;
  kalium_mg: number;
  tembaga_mg: number;
  seng_mg: number;
  retinol_mcg: number;
  b_karoten_mcg: number;
  karoten_total_mcg: number;
  thiamin_mg: number;
  riboflavin_mg: number;
  niasin_mg: number;
  vit_c_mg: number;
  bdd_persen: number;
}

export interface ParsedTkpiWorkbookResult {
  fileName: string;
  sheetName: string;
  headerRowNumber: number;
  totalRowsRead: number;
  ignoredEmptyRows: number;
  rows: ParsedTkpiRow[];
  mappingMode: 'header-and-positional' | 'positional-fallback';
}

type TkpifieldKey =
  | 'kelompok_pangan'
  | 'jenis'
  | 'kode_tkpi'
  | 'nama_bahan'
  | 'sumber'
  | 'air_g'
  | 'energi_kkal'
  | 'protein_g'
  | 'lemak_g'
  | 'karbohidrat_g'
  | 'serat_g'
  | 'abu_g'
  | 'kalsium_mg'
  | 'fosfor_mg'
  | 'besi_mg'
  | 'natrium_mg'
  | 'kalium_mg'
  | 'tembaga_mg'
  | 'seng_mg'
  | 'retinol_mcg'
  | 'b_karoten_mcg'
  | 'karoten_total_mcg'
  | 'thiamin_mg'
  | 'riboflavin_mg'
  | 'niasin_mg'
  | 'vit_c_mg'
  | 'bdd_persen';

// Standard TKPI A-AA column order (0 to 26)
const TKPI_POSITIONAL_FIELDS: TkpifieldKey[] = [
  'kelompok_pangan', // A
  'jenis', // B
  'kode_tkpi', // C
  'nama_bahan', // D
  'sumber', // E
  'air_g', // F
  'energi_kkal', // G
  'protein_g', // H
  'lemak_g', // I
  'karbohidrat_g', // J
  'serat_g', // K
  'abu_g', // L
  'kalsium_mg', // M
  'fosfor_mg', // N
  'besi_mg', // O
  'natrium_mg', // P
  'kalium_mg', // Q
  'tembaga_mg', // R
  'seng_mg', // S
  'retinol_mcg', // T
  'b_karoten_mcg', // U
  'karoten_total_mcg', // V
  'thiamin_mg', // W
  'riboflavin_mg', // X
  'niasin_mg', // Y
  'vit_c_mg', // Z
  'bdd_persen', // AA
];

function cleanCellText(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeHeaderToken(val: unknown): string {
  return cleanCellText(val)
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function stripUnits(headerNorm: string): string {
  return headerNorm
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchHeaderField(rawHeader: unknown): TkpifieldKey | null {
  const full = normalizeHeaderToken(rawHeader);
  if (!full) return null;
  const base = stripUnits(full);

  if (base === 'kelompok pangan' || base === 'kelompok' || base.includes('kelompok pangan')) {
    return 'kelompok_pangan';
  }
  if (base === 'jenis' || base === 'tipe' || base === 'type') {
    return 'jenis';
  }
  if (base === 'kode' || base === 'kode tkpi' || base === 'kode bahan') {
    return 'kode_tkpi';
  }
  if (
    base === 'nama bahan' ||
    base === 'nama bahan pangan' ||
    base === 'nama bahan makanan' ||
    base === 'nama pangan' ||
    base === 'bahan makanan' ||
    base === 'bahan'
  ) {
    return 'nama_bahan';
  }
  if (base === 'sumber' || base === 'referensi') {
    return 'sumber';
  }
  if (base === 'air' || full.startsWith('air (')) {
    return 'air_g';
  }
  if (base === 'energi' || base === 'kalori' || base.includes('energi')) {
    return 'energi_kkal';
  }
  if (base === 'protein' || base.includes('protein')) {
    return 'protein_g';
  }
  if (base === 'lemak' || base.includes('lemak')) {
    return 'lemak_g';
  }
  if (base === 'kh' || base === 'karbohidrat' || base === 'karbo' || base.includes('karbohidrat')) {
    return 'karbohidrat_g';
  }
  if (base === 'serat' || base.includes('serat')) {
    return 'serat_g';
  }
  if (base === 'abu' || full.startsWith('abu (')) {
    return 'abu_g';
  }
  if (base === 'kalsium' || base === 'ca' || base.includes('kalsium')) {
    return 'kalsium_mg';
  }
  if (base === 'fosfor' || base === 'p' || base.includes('fosfor')) {
    return 'fosfor_mg';
  }
  if (base === 'besi' || base === 'fe' || base === 'zat besi' || base.includes('besi')) {
    return 'besi_mg';
  }
  if (base === 'natrium' || base === 'na' || base.includes('natrium')) {
    return 'natrium_mg';
  }
  if (base === 'kalium' || base === 'k' || base.includes('kalium')) {
    return 'kalium_mg';
  }
  if (base === 'tembaga' || base === 'cu' || base.includes('tembaga')) {
    return 'tembaga_mg';
  }
  if (base === 'seng' || base === 'zn' || base.includes('seng')) {
    return 'seng_mg';
  }
  if (base === 'retinol' || base.includes('retinol')) {
    return 'retinol_mcg';
  }
  if (
    base === 'b karoten' ||
    base === 'beta karoten' ||
    base === 'b-karoten' ||
    base.includes('b karoten') ||
    base.includes('beta karoten')
  ) {
    return 'b_karoten_mcg';
  }
  if (base === 'karoten total' || base.includes('karoten total')) {
    return 'karoten_total_mcg';
  }
  if (base === 'thiamin' || base === 'tiamin' || base === 'vit b1' || base.includes('thiamin') || base.includes('tiamin')) {
    return 'thiamin_mg';
  }
  if (base === 'riboflavin' || base === 'vit b2' || base.includes('riboflavin')) {
    return 'riboflavin_mg';
  }
  if (base === 'niasin' || base === 'vit b3' || base.includes('niasin')) {
    return 'niasin_mg';
  }
  if (base === 'vit c' || base === 'vitamin c' || base.includes('vit c') || base.includes('vitamin c')) {
    return 'vit_c_mg';
  }
  if (base === 'bdd' || base.includes('bdd')) {
    return 'bdd_persen';
  }
  return null;
}

function isUnitSubheaderRow(row: unknown[], colMap: Partial<Record<TkpifieldKey, number>>): boolean {
  const namaIdx = colMap.nama_bahan ?? 3;
  const energiIdx = colMap.energi_kkal ?? 6;
  const namaCell = normalizeHeaderToken(row[namaIdx]);
  const energiCell = normalizeHeaderToken(row[energiIdx]);
  const nonEmptyCells = row.map((c) => cleanCellText(c)).filter(Boolean);
  if (nonEmptyCells.length === 0) return true;
  if (!namaCell && (energiCell === '(kal)' || energiCell === 'kal' || energiCell === '(kkal)')) {
    return true;
  }
  const unitOnlyCount = nonEmptyCells.filter((c) => /^\((g|gr|kal|kkal|mg|mcg|ug|%)\)$/i.test(c)).length;
  return unitOnlyCount >= 3;
}

function isHeaderEchoRow(row: unknown[], colMap: Partial<Record<TkpifieldKey, number>>): boolean {
  const namaIdx = colMap.nama_bahan ?? 3;
  const kodeIdx = colMap.kode_tkpi ?? 2;
  const namaNorm = stripUnits(normalizeHeaderToken(row[namaIdx]));
  const kodeNorm = stripUnits(normalizeHeaderToken(row[kodeIdx]));
  return namaNorm === 'nama bahan' && (kodeNorm === 'kode' || kodeNorm === 'kode tkpi');
}

function decodeCsvText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  } catch {
    return '';
  }
}

export async function parseTkpiWorkbookFile(file: File): Promise<ParsedTkpiWorkbookResult> {
  const lower = file.name.toLowerCase();
  const isCsv = lower.endsWith('.csv') || lower.endsWith('.txt');
  const isExcel = lower.endsWith('.xlsx') || lower.endsWith('.xls');

  if (!isCsv && !isExcel) {
    throw new Error('Format file harus berupa Excel (.xlsx, .xls) atau CSV (.csv).');
  }

  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;

  if (isCsv) {
    const text = decodeCsvText(buffer);
    // Support semicolon-delimited Indonesian CSV exports cleanly
    const firstLines = text.split(/\r?\n/).slice(0, 15).join('\n');
    const commaCount = (firstLines.match(/,/g) || []).length;
    const semiCount = (firstLines.match(/;/g) || []).length;
    if (semiCount > commaCount) {
      workbook = XLSX.read(text, { type: 'string', FS: ';' });
    } else {
      workbook = XLSX.read(text, { type: 'string' });
    }
  } else {
    workbook = XLSX.read(buffer, { type: 'array' });
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File tidak memiliki sheet yang dapat dibaca.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error('Sheet pertama pada file masih kosong.');
  }

  // Scan top 15 rows to locate header row containing TKPI columns
  let headerRowIndex = -1;
  let bestScore = 0;
  let colMap: Partial<Record<TkpifieldKey, number>> = {};

  const maxScan = Math.min(matrix.length, 15);
  for (let r = 0; r < maxScan; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const candidateMap: Partial<Record<TkpifieldKey, number>> = {};
    let score = 0;

    row.forEach((cell, cIdx) => {
      const matched = matchHeaderField(cell);
      if (matched && candidateMap[matched] === undefined) {
        candidateMap[matched] = cIdx;
        score += 1;
      }
    });

    const hasIdentityCol =
      candidateMap.nama_bahan !== undefined || candidateMap.kode_tkpi !== undefined;
    if (score >= 4 && hasIdentityCol && score > bestScore) {
      bestScore = score;
      headerRowIndex = r;
      colMap = candidateMap;
    }
  }

  let mappingMode: 'header-and-positional' | 'positional-fallback' = 'header-and-positional';

  if (headerRowIndex !== -1) {
    // Fill any missing header matches using standard A-AA offsets relative to kelompok_pangan / kode_tkpi / nama_bahan
    let baseOffset = 0;
    if (colMap.kelompok_pangan !== undefined) {
      baseOffset = colMap.kelompok_pangan;
    } else if (colMap.nama_bahan !== undefined) {
      baseOffset = Math.max(0, colMap.nama_bahan - 3);
    } else if (colMap.kode_tkpi !== undefined) {
      baseOffset = Math.max(0, colMap.kode_tkpi - 2);
    }

    TKPI_POSITIONAL_FIELDS.forEach((fieldKey, stdIdx) => {
      if (colMap[fieldKey] === undefined) {
        colMap[fieldKey] = baseOffset + stdIdx;
      }
    });
  } else {
    // Fallback: look for first row with >= 10 columns where Nama Bahan text exists
    mappingMode = 'positional-fallback';
    TKPI_POSITIONAL_FIELDS.forEach((fieldKey, stdIdx) => {
      colMap[fieldKey] = stdIdx;
    });
    for (let r = 0; r < maxScan; r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      if (row.length >= 10 && cleanCellText(row[3]).length > 0 && cleanCellText(row[2]).length > 0) {
        headerRowIndex = Math.max(-1, r - 1);
        break;
      }
    }
    if (headerRowIndex === -1 && matrix.length > 0) {
      headerRowIndex = 0;
    }
  }

  const dataRows = matrix.slice(headerRowIndex + 1);
  let ignoredEmptyRows = 0;
  let lastKelompokPangan = '';
  const parsedRows: ParsedTkpiRow[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const rawRow = Array.isArray(dataRows[i]) ? dataRows[i] : [];
    const hasAnyValue = rawRow.some((c) => cleanCellText(c).length > 0);
    if (!hasAnyValue) {
      ignoredEmptyRows += 1;
      continue;
    }

    if (i < 2 && isUnitSubheaderRow(rawRow, colMap)) {
      ignoredEmptyRows += 1;
      continue;
    }
    if (isHeaderEchoRow(rawRow, colMap)) {
      ignoredEmptyRows += 1;
      continue;
    }

    const getCell = (key: TkpifieldKey) => {
      const idx = colMap[key];
      return idx !== undefined ? rawRow[idx] : '';
    };

    const rawKelompok = cleanCellText(getCell('kelompok_pangan'));
    if (rawKelompok) {
      lastKelompokPangan = rawKelompok;
    }

    const namaBahan = cleanCellText(getCell('nama_bahan'));
    const kodeTkpi = cleanCellText(getCell('kode_tkpi'));

    // Skip section banner rows without Nama Bahan
    if (!namaBahan) {
      ignoredEmptyRows += 1;
      continue;
    }

    const kelompokPangan = rawKelompok || lastKelompokPangan;
    const rawBdd = parseTkpiNumber(getCell('bdd_persen'), 100);
    const bddPersen = rawBdd >= 1 && rawBdd <= 100 ? rawBdd : 100;

    parsedRows.push({
      rowNumber: headerRowIndex + 2 + i,
      kelompok_pangan: kelompokPangan,
      jenis: cleanCellText(getCell('jenis')),
      kode_tkpi: kodeTkpi,
      nama_bahan: namaBahan,
      sumber: cleanCellText(getCell('sumber')),
      kategori: mapKelompokToTkpiCategory(kelompokPangan, namaBahan),
      air_g: parseTkpiNumber(getCell('air_g'), 0),
      energi_kkal: parseTkpiNumber(getCell('energi_kkal'), 0),
      protein_g: parseTkpiNumber(getCell('protein_g'), 0),
      lemak_g: parseTkpiNumber(getCell('lemak_g'), 0),
      karbohidrat_g: parseTkpiNumber(getCell('karbohidrat_g'), 0),
      serat_g: parseTkpiNumber(getCell('serat_g'), 0),
      abu_g: parseTkpiNumber(getCell('abu_g'), 0),
      kalsium_mg: parseTkpiNumber(getCell('kalsium_mg'), 0),
      fosfor_mg: parseTkpiNumber(getCell('fosfor_mg'), 0),
      besi_mg: parseTkpiNumber(getCell('besi_mg'), 0),
      natrium_mg: parseTkpiNumber(getCell('natrium_mg'), 0),
      kalium_mg: parseTkpiNumber(getCell('kalium_mg'), 0),
      tembaga_mg: parseTkpiNumber(getCell('tembaga_mg'), 0),
      seng_mg: parseTkpiNumber(getCell('seng_mg'), 0),
      retinol_mcg: parseTkpiNumber(getCell('retinol_mcg'), 0),
      b_karoten_mcg: parseTkpiNumber(getCell('b_karoten_mcg'), 0),
      karoten_total_mcg: parseTkpiNumber(getCell('karoten_total_mcg'), 0),
      thiamin_mg: parseTkpiNumber(getCell('thiamin_mg'), 0),
      riboflavin_mg: parseTkpiNumber(getCell('riboflavin_mg'), 0),
      niasin_mg: parseTkpiNumber(getCell('niasin_mg'), 0),
      vit_c_mg: parseTkpiNumber(getCell('vit_c_mg'), 0),
      bdd_persen: bddPersen,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error(
      'Tidak ditemukan baris data TKPI yang valid (pastikan kolom Nama Bahan terisi dan sesuai format TKPI A–AA).'
    );
  }

  return {
    fileName: file.name,
    sheetName: firstSheetName,
    headerRowNumber: headerRowIndex + 1,
    totalRowsRead: parsedRows.length,
    ignoredEmptyRows,
    rows: parsedRows,
    mappingMode,
  };
}

export function downloadTkpiExcelTemplate(): void {
  const aoa: (string | number)[][] = [
    ['TABEL KOMPOSISI PANGAN INDONESIA (TKPI) — KOMPOSISI ZAT GIZI PER 100 GRAM BDD'],
    [
      'Kelompok Pangan',
      'Jenis',
      'Kode',
      'Nama Bahan',
      'Sumber',
      'Air (g)',
      'Energi (Kal)',
      'Protein (g)',
      'Lemak (g)',
      'KH (g)',
      'Serat (g)',
      'Abu (g)',
      'Kalsium (mg)',
      'Fosfor (mg)',
      'Besi (mg)',
      'Natrium (mg)',
      'Kalium (mg)',
      'Tembaga (mg)',
      'Seng (mg)',
      'Retinol (mcg)',
      'B-Karoten (mcg)',
      'Karoten Total (mcg)',
      'Thiamin (mg)',
      'Riboflavin (mg)',
      'Niasin (mg)',
      'Vit C (mg)',
      'BDD (%)',
    ],
    [
      '1.0. SEREALIA DAN HASIL OLAHANNYA',
      'TUNGGAL/SINGLE',
      'AR001',
      'Beras giling, mentah',
      'K2GMI-2001',
      '12,0',
      '357,',
      '8,4',
      '1,7',
      '77,1',
      '0,2',
      '0,8',
      '147,',
      '81,',
      '1,8',
      '27,',
      '71,',
      '0,20',
      '0,5',
      '0,',
      '0,',
      '0,',
      '0,20',
      '0,08',
      '2,6',
      '0,',
      '100,',
    ],
    [
      '6.0. DAGING, UNGGAS DAN HASIL OLAHANNYA',
      'TUNGGAL/SINGLE',
      'FR001',
      'Daging ayam, mentah',
      'K2GMI-2001',
      '55,9',
      '298,',
      '18,2',
      '25,0',
      '0,0',
      '0,0',
      '0,9',
      '14,',
      '200,',
      '1,5',
      '109,',
      '385,9',
      '0,20',
      '2,4',
      '245,',
      '0,',
      '0,',
      '0,08',
      '0,16',
      '6,8',
      '0,',
      '58,',
    ],
    [
      '7.0. IKAN, KERANG, UDANG DAN HASIL OLAHANNYA',
      'TUNGGAL/SINGLE',
      'GR012',
      'Ikan kembung, segar',
      'K2GMI-2001',
      '71,4',
      '125,',
      '21,3',
      '3,4',
      '2,2',
      '0,0',
      '1,7',
      '136,',
      '69,',
      '0,8',
      '214,',
      '245,',
      '0,20',
      '1,1',
      '30,',
      '0,',
      '0,',
      '0,26',
      '0,03',
      '0,2',
      '0,',
      '80,',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 32 },
    { wch: 16 },
    { wch: 10 },
    { wch: 30 },
    { wch: 14 },
    ...Array.from({ length: 22 }, () => ({ wch: 13 })),
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Database TKPI');
  XLSX.writeFile(wb, 'Template_Import_TKPI_A_AA_SPPG.xlsx');
}
