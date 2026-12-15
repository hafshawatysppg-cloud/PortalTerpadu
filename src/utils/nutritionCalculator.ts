export type TkpiCategory =
  | 'Karbohidrat'
  | 'Lauk Hewani'
  | 'Lauk Nabati'
  | 'Sayur'
  | 'Buah'
  | 'Bumbu & Minyak';

export const TKPI_CATEGORIES: TkpiCategory[] = [
  'Karbohidrat',
  'Lauk Hewani',
  'Lauk Nabati',
  'Sayur',
  'Buah',
  'Bumbu & Minyak',
];

export interface BahanTkpiItem {
  id: string;
  namaBahan: string;
  kategori: TkpiCategory;
  bddPersen: number; // % Berat Dapat Dimakan (default 100)
  energiKkal: number; // per 100g berat bersih
  proteinG: number; // per 100g berat bersih
  lemakG: number; // per 100g berat bersih
  karbohidratG: number; // per 100g berat bersih
  seratG: number; // per 100g berat bersih
  // Extended Indonesian TKPI (Columns A-AA per 100g BDD)
  kelompokPangan?: string;
  jenis?: string;
  kodeTkpi?: string;
  sumber?: string;
  airG?: number;
  abuG?: number;
  kalsiumMg?: number;
  fosforMg?: number;
  besiMg?: number;
  natriumMg?: number;
  kaliumMg?: number;
  tembagaMg?: number;
  sengMg?: number;
  retinolMcg?: number;
  bKarotenMcg?: number;
  karotenTotalMcg?: number;
  thiaminMg?: number;
  riboflavinMg?: number;
  niasinMg?: number;
  vitCMg?: number;
}

/**
 * Parser angka standar Indonesia untuk file TKPI:
 * - Mengubah koma desimal menjadi titik ("12,0" -> 12, "77,1" -> 77.1, "0,2" -> 0.2)
 * - Menangani koma trailing tanpa desimal ("357," -> 357, "100," -> 100)
 * - Menangani sel kosong, "-", "NA", "trace", "tr" -> fallback (0) tanpa menghasilkan NaN
 */
export function parseTkpiNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (val === null || val === undefined) {
    return fallback;
  }
  let str = String(val).trim();
  if (!str) return fallback;

  const lower = str.toLowerCase();
  if (
    lower === '-' ||
    lower === '--' ||
    lower === 'na' ||
    lower === 'n/a' ||
    lower === 'tr' ||
    lower === 'trace' ||
    lower === 'bdd' ||
    lower === 'null'
  ) {
    return fallback;
  }

  // Strip non-numeric characters except digits, comma, dot, minus
  str = str.replace(/\s+/g, '').replace(/[^0-9,.-]/g, '');
  if (!str || str === '-' || str === '.' || str === ',') {
    return fallback;
  }

  // Trailing comma without fractional digits, e.g. "357," or "100,"
  if (str.endsWith(',') && !str.includes('.')) {
    str = str.slice(0, -1);
  }

  // Handle both comma and dot present (thousand separator vs decimal)
  if (str.includes(',') && str.includes('.')) {
    const lastComma = str.lastIndexOf(',');
    const lastDot = str.lastIndexOf('.');
    if (lastComma > lastDot) {
      // Indonesian/European: "1.234,5"
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US: "1,234.5"
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    const commaCount = (str.match(/,/g) || []).length;
    if (commaCount > 1) {
      str = str.replace(/,/g, '');
    } else {
      str = str.replace(',', '.');
    }
  }

  // Strip trailing dot if any
  if (str.endsWith('.')) {
    str = str.slice(0, -1);
  }

  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function mapKelompokToTkpiCategory(
  kelompokPangan: string,
  namaBahan?: string
): TkpiCategory {
  const haystack = `${kelompokPangan} ${namaBahan || ''}`.toLowerCase();
  if (/(sayur|daun|bayam|kangkung|wortel|buncis|brokoli|kubis|sawi|tomat|terong|labu)/.test(haystack)) {
    return 'Sayur';
  }
  if (/(buah|pisang|pepaya|jeruk|apel|mangga|semangka|melon|nanas|anggur|jambu)/.test(haystack)) {
    return 'Buah';
  }
  if (/(daging|ikan|telur|susu|unggas|ayam|sapi|kambing|udang|kerang|cumi|hewani|keju|yogurt)/.test(haystack)) {
    return 'Lauk Hewani';
  }
  if (/(kacang|biji|polong|nabati|tempe|tahu|kedelai|oncom|tauco)/.test(haystack)) {
    return 'Lauk Nabati';
  }
  if (/(minyak|lemak|gula|bumbu|rempah|sirup|madu|kecap|saus|garam|mentega|margarin|minuman|teh|kopi)/.test(haystack)) {
    return 'Bumbu & Minyak';
  }
  if (/(serealia|umbi|pati|beras|nasi|jagung|terigu|tepung|roti|mie|bihun|singkong|ubi|kentang|sagu)/.test(haystack)) {
    return 'Karbohidrat';
  }
  return 'Karbohidrat';
}

export type TargetGroupKey =
  | 'PAUD/TK'
  | 'SD 1-3'
  | 'SD 4-6'
  | 'SMP/SMA'
  | 'Ibu Hamil/Menyusui';

export interface AkgTargetProfile {
  key: TargetGroupKey;
  label: string;
  energi: number; // kkal per porsi makan siang (~30-35% AKG harian)
  protein: number; // g
  lemak: number; // g
  karbohidrat: number; // g
  serat: number; // g
}

export const AKG_TARGET_GROUPS: Record<TargetGroupKey, AkgTargetProfile> = {
  'PAUD/TK': {
    key: 'PAUD/TK',
    label: 'PAUD / TK (Usia 3-6 Thn)',
    energi: 490,
    protein: 14.0,
    lemak: 16.0,
    karbohidrat: 72.0,
    serat: 7.0,
  },
  'SD 1-3': {
    key: 'SD 1-3',
    label: 'SD Kelas 1-3 (Usia 7-9 Thn)',
    energi: 580,
    protein: 17.5,
    lemak: 19.0,
    karbohidrat: 87.0,
    serat: 8.0,
  },
  'SD 4-6': {
    key: 'SD 4-6',
    label: 'SD Kelas 4-6 (Usia 10-12 Thn)',
    energi: 675,
    protein: 21.0,
    lemak: 22.0,
    karbohidrat: 100.0,
    serat: 9.5,
  },
  'SMP/SMA': {
    key: 'SMP/SMA',
    label: 'SMP / SMA (Usia 13-18 Thn)',
    energi: 780,
    protein: 25.0,
    lemak: 25.0,
    karbohidrat: 115.0,
    serat: 11.0,
  },
  'Ibu Hamil/Menyusui': {
    key: 'Ibu Hamil/Menyusui',
    label: 'Ibu Hamil & Menyusui (3B)',
    energi: 800,
    protein: 27.0,
    lemak: 25.0,
    karbohidrat: 120.0,
    serat: 11.5,
  },
};

/**
 * Standar Data Komposisi Pangan Indonesia (TKPI Kemenkes RI) per 100 gram Berat Bersih (BDD)
 */
export const DEFAULT_TKPI_BAHAN: BahanTkpiItem[] = [
  // Karbohidrat
  {
    id: 'tkpi-beras',
    namaBahan: 'Beras',
    kategori: 'Karbohidrat',
    bddPersen: 100,
    energiKkal: 357.0,
    proteinG: 8.4,
    lemakG: 1.7,
    karbohidratG: 77.1,
    seratG: 0.2,
  },
  {
    id: 'tkpi-nasi',
    namaBahan: 'Nasi Putih',
    kategori: 'Karbohidrat',
    bddPersen: 100,
    energiKkal: 180.0,
    proteinG: 3.0,
    lemakG: 0.3,
    karbohidratG: 39.8,
    seratG: 0.2,
  },
  {
    id: 'tkpi-jagung',
    namaBahan: 'Jagung Pipil Kuning',
    kategori: 'Karbohidrat',
    bddPersen: 90,
    energiKkal: 147.0,
    proteinG: 5.1,
    lemakG: 0.7,
    karbohidratG: 31.5,
    seratG: 2.8,
  },
  {
    id: 'tkpi-kentang',
    namaBahan: 'Kentang',
    kategori: 'Karbohidrat',
    bddPersen: 85,
    energiKkal: 62.0,
    proteinG: 2.1,
    lemakG: 0.2,
    karbohidratG: 13.5,
    seratG: 0.5,
  },
  {
    id: 'tkpi-terigu',
    namaBahan: 'Tepung Terigu',
    kategori: 'Karbohidrat',
    bddPersen: 100,
    energiKkal: 333.0,
    proteinG: 9.0,
    lemakG: 1.0,
    karbohidratG: 77.2,
    seratG: 0.3,
  },
  // Lauk Hewani
  {
    id: 'tkpi-ayam',
    namaBahan: 'Daging Ayam',
    kategori: 'Lauk Hewani',
    bddPersen: 58,
    energiKkal: 298.0,
    proteinG: 18.2,
    lemakG: 25.0,
    karbohidratG: 0.0,
    seratG: 0.0,
  },
  {
    id: 'tkpi-ayam-fillet',
    namaBahan: 'Daging Ayam Fillet (Dada)',
    kategori: 'Lauk Hewani',
    bddPersen: 100,
    energiKkal: 165.0,
    proteinG: 23.0,
    lemakG: 3.6,
    karbohidratG: 0.0,
    seratG: 0.0,
  },
  {
    id: 'tkpi-telur',
    namaBahan: 'Telur Ayam',
    kategori: 'Lauk Hewani',
    bddPersen: 89,
    energiKkal: 154.0,
    proteinG: 12.4,
    lemakG: 10.8,
    karbohidratG: 0.7,
    seratG: 0.0,
  },
  {
    id: 'tkpi-sapi',
    namaBahan: 'Daging Sapi',
    kategori: 'Lauk Hewani',
    bddPersen: 100,
    energiKkal: 273.0,
    proteinG: 17.5,
    lemakG: 22.0,
    karbohidratG: 0.0,
    seratG: 0.0,
  },
  {
    id: 'tkpi-ikan-tuna',
    namaBahan: 'Ikan Tuna Segar',
    kategori: 'Lauk Hewani',
    bddPersen: 80,
    energiKkal: 108.0,
    proteinG: 23.4,
    lemakG: 1.0,
    karbohidratG: 0.0,
    seratG: 0.0,
  },
  {
    id: 'tkpi-ikan-kembung',
    namaBahan: 'Ikan Kembung',
    kategori: 'Lauk Hewani',
    bddPersen: 80,
    energiKkal: 125.0,
    proteinG: 21.3,
    lemakG: 3.4,
    karbohidratG: 2.2,
    seratG: 0.0,
  },
  // Lauk Nabati
  {
    id: 'tkpi-tempe',
    namaBahan: 'Tempe',
    kategori: 'Lauk Nabati',
    bddPersen: 100,
    energiKkal: 201.0,
    proteinG: 20.8,
    lemakG: 8.8,
    karbohidratG: 13.5,
    seratG: 1.4,
  },
  {
    id: 'tkpi-tahu',
    namaBahan: 'Tahu',
    kategori: 'Lauk Nabati',
    bddPersen: 100,
    energiKkal: 80.0,
    proteinG: 10.9,
    lemakG: 4.7,
    karbohidratG: 0.8,
    seratG: 0.1,
  },
  // Sayur
  {
    id: 'tkpi-wortel',
    namaBahan: 'Wortel',
    kategori: 'Sayur',
    bddPersen: 80,
    energiKkal: 36.0,
    proteinG: 1.0,
    lemakG: 0.6,
    karbohidratG: 7.9,
    seratG: 1.0,
  },
  {
    id: 'tkpi-bayam',
    namaBahan: 'Bayam',
    kategori: 'Sayur',
    bddPersen: 71,
    energiKkal: 16.0,
    proteinG: 0.9,
    lemakG: 0.4,
    karbohidratG: 2.9,
    seratG: 0.7,
  },
  {
    id: 'tkpi-buncis',
    namaBahan: 'Buncis',
    kategori: 'Sayur',
    bddPersen: 90,
    energiKkal: 34.0,
    proteinG: 2.4,
    lemakG: 0.3,
    karbohidratG: 7.2,
    seratG: 1.9,
  },
  {
    id: 'tkpi-brokoli',
    namaBahan: 'Brokoli',
    kategori: 'Sayur',
    bddPersen: 75,
    energiKkal: 34.0,
    proteinG: 2.8,
    lemakG: 0.4,
    karbohidratG: 6.6,
    seratG: 2.6,
  },
  {
    id: 'tkpi-tauge',
    namaBahan: 'Tauge Kacang Hijau',
    kategori: 'Sayur',
    bddPersen: 100,
    energiKkal: 34.0,
    proteinG: 3.7,
    lemakG: 1.2,
    karbohidratG: 4.3,
    seratG: 1.1,
  },
  // Buah
  {
    id: 'tkpi-pisang',
    namaBahan: 'Pisang',
    kategori: 'Buah',
    bddPersen: 75,
    energiKkal: 108.0,
    proteinG: 1.0,
    lemakG: 0.8,
    karbohidratG: 24.3,
    seratG: 1.9,
  },
  {
    id: 'tkpi-pepaya',
    namaBahan: 'Pepaya',
    kategori: 'Buah',
    bddPersen: 75,
    energiKkal: 46.0,
    proteinG: 0.5,
    lemakG: 0.1,
    karbohidratG: 12.2,
    seratG: 1.6,
  },
  {
    id: 'tkpi-semangka',
    namaBahan: 'Semangka',
    kategori: 'Buah',
    bddPersen: 46,
    energiKkal: 28.0,
    proteinG: 0.5,
    lemakG: 0.2,
    karbohidratG: 6.9,
    seratG: 0.4,
  },
  {
    id: 'tkpi-jeruk',
    namaBahan: 'Jeruk Manis',
    kategori: 'Buah',
    bddPersen: 72,
    energiKkal: 45.0,
    proteinG: 0.9,
    lemakG: 0.2,
    karbohidratG: 11.2,
    seratG: 1.4,
  },
  {
    id: 'tkpi-kelengkeng',
    namaBahan: 'Kelengkeng',
    kategori: 'Buah',
    bddPersen: 60,
    energiKkal: 60.0,
    proteinG: 1.3,
    lemakG: 0.1,
    karbohidratG: 15.1,
    seratG: 1.1,
  },
  // Bumbu & Minyak
  {
    id: 'tkpi-minyak-sawit',
    namaBahan: 'Minyak Sawit',
    kategori: 'Bumbu & Minyak',
    bddPersen: 100,
    energiKkal: 884.0,
    proteinG: 0.0,
    lemakG: 100.0,
    karbohidratG: 0.0,
    seratG: 0.0,
  },
  {
    id: 'tkpi-gula-pasir',
    namaBahan: 'Gula Pasir',
    kategori: 'Bumbu & Minyak',
    bddPersen: 100,
    energiKkal: 394.0,
    proteinG: 0.0,
    lemakG: 0.0,
    karbohidratG: 94.0,
    seratG: 0.0,
  },
  {
    id: 'tkpi-bawang-merah',
    namaBahan: 'Bawang Merah',
    kategori: 'Bumbu & Minyak',
    bddPersen: 90,
    energiKkal: 46.0,
    proteinG: 1.5,
    lemakG: 0.3,
    karbohidratG: 9.2,
    seratG: 1.7,
  },
];

export const round1 = (val: number): number => {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 10) / 10;
};

export interface IngredientNutritionInput {
  namaBahan?: string;
  tkpi?: BahanTkpiItem | null;
  beratKotor?: number;
  bddPersen?: number;
  beratBersih?: number;
  // Direct nutrient fallback when no TKPI item is attached
  energi?: number;
  protein?: number;
  lemak?: number;
  karbohidrat?: number;
  serat?: number;
}

export interface CalculatedIngredientRow {
  namaBahan: string;
  beratBersih: number;
  beratKotor?: number;
  bddPersen: number;
  energi: number;
  protein: number;
  lemak: number;
  karbohidrat: number;
  serat: number;
}

export function calculateIngredientFromTkpi(
  tkpi: BahanTkpiItem,
  params: { beratBersih?: number; beratKotor?: number; bddPersen?: number }
): CalculatedIngredientRow {
  const effectiveBdd =
    params.bddPersen !== undefined && Number.isFinite(Number(params.bddPersen))
      ? Math.max(1, Math.min(100, Number(params.bddPersen)))
      : tkpi.bddPersen || 100;

  let beratBersih = 0;
  if (
    params.beratBersih !== undefined &&
    params.beratBersih !== null &&
    Number.isFinite(Number(params.beratBersih))
  ) {
    beratBersih = Math.max(0, Number(params.beratBersih));
  } else if (
    params.beratKotor !== undefined &&
    params.beratKotor !== null &&
    Number.isFinite(Number(params.beratKotor))
  ) {
    beratBersih = Math.max(0, Number(params.beratKotor) * (effectiveBdd / 100));
  }

  const beratBersihRounded = round1(beratBersih);
  const faktor = beratBersih / 100;

  return {
    namaBahan: tkpi.namaBahan,
    beratBersih: beratBersihRounded,
    beratKotor:
      params.beratKotor !== undefined ? round1(Number(params.beratKotor) || 0) : undefined,
    bddPersen: effectiveBdd,
    energi: round1((Number(tkpi.energiKkal) || 0) * faktor),
    protein: round1((Number(tkpi.proteinG) || 0) * faktor),
    lemak: round1((Number(tkpi.lemakG) || 0) * faktor),
    karbohidrat: round1((Number(tkpi.karbohidratG) || 0) * faktor),
    serat: round1((Number(tkpi.seratG) || 0) * faktor),
  };
}

export type AkgNutrientStatus = 'memenuhi' | 'mendekati' | 'kurang';

export interface NutrientAkgSummary {
  total: number;
  target: number;
  persentase: number;
  status: AkgNutrientStatus;
}

export interface NutritionCalculationResult {
  items: CalculatedIngredientRow[];
  totalBeratBersih: number;
  totalEnergi: number;
  totalProtein: number;
  totalLemak: number;
  totalKarbohidrat: number;
  totalSerat: number;
  targetGroup: TargetGroupKey;
  targetAkg: AkgTargetProfile;
  pencapaian: {
    energi: NutrientAkgSummary;
    protein: NutrientAkgSummary;
    lemak: NutrientAkgSummary;
    karbohidrat: NutrientAkgSummary;
    serat: NutrientAkgSummary;
  };
  overallStatus: AkgNutrientStatus;
}

function evalAkgMetric(total: number, target: number): NutrientAkgSummary {
  const safeTarget = target > 0 ? target : 1;
  const pct = round1((total / safeTarget) * 100);
  let status: AkgNutrientStatus = 'kurang';
  if (pct >= 90) {
    status = 'memenuhi';
  } else if (pct >= 70) {
    status = 'mendekati';
  }
  return {
    total: round1(total),
    target: round1(target),
    persentase: pct,
    status,
  };
}

/**
 * Menghitung kandungan gizi per bahan & total per porsi berdasarkan TKPI per 100g Berat Bersih (BDD)
 * beserta evaluasi % Pencapaian AKG sasaran.
 */
export function calculateNutrition(
  ingredients: IngredientNutritionInput[],
  targetGroup: TargetGroupKey = 'SD 4-6'
): NutritionCalculationResult {
  const calculatedItems: CalculatedIngredientRow[] = ingredients.map((ing) => {
    if (ing.tkpi) {
      return calculateIngredientFromTkpi(ing.tkpi, {
        beratBersih: ing.beratBersih,
        beratKotor: ing.beratKotor,
        bddPersen: ing.bddPersen,
      });
    }

    const bdd =
      ing.bddPersen !== undefined && Number.isFinite(Number(ing.bddPersen))
        ? Math.max(1, Math.min(100, Number(ing.bddPersen)))
        : 100;
    const netWeight =
      ing.beratBersih !== undefined && Number.isFinite(Number(ing.beratBersih))
        ? Math.max(0, Number(ing.beratBersih))
        : Math.max(0, (Number(ing.beratKotor) || 0) * (bdd / 100));

    return {
      namaBahan: String(ing.namaBahan || ''),
      beratBersih: round1(netWeight),
      beratKotor: ing.beratKotor !== undefined ? round1(Number(ing.beratKotor) || 0) : undefined,
      bddPersen: bdd,
      energi: round1(Number(ing.energi) || 0),
      protein: round1(Number(ing.protein) || 0),
      lemak: round1(Number(ing.lemak) || 0),
      karbohidrat: round1(Number(ing.karbohidrat) || 0),
      serat: round1(Number(ing.serat) || 0),
    };
  });

  const sumBerat = round1(calculatedItems.reduce((acc, r) => acc + (r.beratBersih || 0), 0));
  const sumEnergi = round1(calculatedItems.reduce((acc, r) => acc + (r.energi || 0), 0));
  const sumProtein = round1(calculatedItems.reduce((acc, r) => acc + (r.protein || 0), 0));
  const sumLemak = round1(calculatedItems.reduce((acc, r) => acc + (r.lemak || 0), 0));
  const sumKarbo = round1(calculatedItems.reduce((acc, r) => acc + (r.karbohidrat || 0), 0));
  const sumSerat = round1(calculatedItems.reduce((acc, r) => acc + (r.serat || 0), 0));

  const targetAkg = AKG_TARGET_GROUPS[targetGroup] || AKG_TARGET_GROUPS['SD 4-6'];
  const pEnergi = evalAkgMetric(sumEnergi, targetAkg.energi);
  const pProtein = evalAkgMetric(sumProtein, targetAkg.protein);
  const pLemak = evalAkgMetric(sumLemak, targetAkg.lemak);
  const pKarbo = evalAkgMetric(sumKarbo, targetAkg.karbohidrat);
  const pSerat = evalAkgMetric(sumSerat, targetAkg.serat);

  const avgCorePct = (pEnergi.persentase + pProtein.persentase + pKarbo.persentase) / 3;
  let overallStatus: AkgNutrientStatus = 'kurang';
  if (pEnergi.persentase >= 90 && pProtein.persentase >= 85) {
    overallStatus = 'memenuhi';
  } else if (avgCorePct >= 70) {
    overallStatus = 'mendekati';
  }

  return {
    items: calculatedItems,
    totalBeratBersih: sumBerat,
    totalEnergi: sumEnergi,
    totalProtein: sumProtein,
    totalLemak: sumLemak,
    totalKarbohidrat: sumKarbo,
    totalSerat: sumSerat,
    targetGroup: targetAkg.key,
    targetAkg,
    pencapaian: {
      energi: pEnergi,
      protein: pProtein,
      lemak: pLemak,
      karbohidrat: pKarbo,
      serat: pSerat,
    },
    overallStatus,
  };
}

/**
 * Mencocokkan nama bahan dengan referensi database TKPI secara cerdas
 */
export function findBestTkpiMatch(
  query: string,
  tkpiList: BahanTkpiItem[] = DEFAULT_TKPI_BAHAN
): BahanTkpiItem | null {
  const q = String(query || '').trim().toLowerCase();
  if (!q || tkpiList.length === 0) return null;

  // 1. Exact match
  const exact = tkpiList.find((item) => item.namaBahan.toLowerCase() === q);
  if (exact) return exact;

  // 2. Alias keyword hints
  const aliasRules: Array<{ keywords: string[]; target: string }> = [
    { keywords: ['nasi'], target: 'nasi putih' },
    { keywords: ['beras'], target: 'beras' },
    { keywords: ['minyak'], target: 'minyak sawit' },
    { keywords: ['ayam fillet', 'chicken', 'fillet', 'katsu', 'krambel'], target: 'daging ayam fillet' },
    { keywords: ['ayam'], target: 'daging ayam' },
    { keywords: ['telur'], target: 'telur ayam' },
    { keywords: ['sapi', 'rolade', 'daging'], target: 'daging sapi' },
    { keywords: ['tuna'], target: 'ikan tuna' },
    { keywords: ['ikan', 'kembung'], target: 'ikan kembung' },
    { keywords: ['tempe'], target: 'tempe' },
    { keywords: ['tahu'], target: 'tahu' },
    { keywords: ['wortel'], target: 'wortel' },
    { keywords: ['bayam'], target: 'bayam' },
    { keywords: ['buncis'], target: 'buncis' },
    { keywords: ['brokoli'], target: 'brokoli' },
    { keywords: ['jagung'], target: 'jagung' },
    { keywords: ['kentang'], target: 'kentang' },
    { keywords: ['terigu', 'tepung'], target: 'tepung terigu' },
    { keywords: ['pisang'], target: 'pisang' },
    { keywords: ['pepaya'], target: 'pepaya' },
    { keywords: ['semangka'], target: 'semangka' },
    { keywords: ['jeruk'], target: 'jeruk manis' },
    { keywords: ['kelengkeng'], target: 'kelengkeng' },
  ];

  for (const rule of aliasRules) {
    if (rule.keywords.some((kw) => q.includes(kw))) {
      const matched = tkpiList.find((item) => item.namaBahan.toLowerCase().includes(rule.target));
      if (matched) return matched;
    }
  }

  // 3. Substring inclusion
  const contains = tkpiList.find(
    (item) => item.namaBahan.toLowerCase().includes(q) || q.includes(item.namaBahan.toLowerCase())
  );
  return contains || null;
}
