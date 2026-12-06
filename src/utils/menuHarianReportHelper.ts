import {
  DailyBeneficiaryRecord,
  MenuHarianHargaItem,
  MenuHarianRecord,
  MenuHarianSasaran,
} from '../types';

export const DEFAULT_MENU_HARIAN_IDENTITY = {
  namaSppg: 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001',
  yayasan: 'YAYASAN HAFSHAWATY',
  kaSppg: 'Sri Rohayu, S. Pd',
  plog: 'Fitria, S. ST',
  plok: 'Muhammad Fadil, S.Akun',
} as const;

export const EMPTY_MENU_HARIAN_SASARAN: MenuHarianSasaran = {
  tk: 0,
  sd: 0,
  smp: 0,
  sma: 0,
  balita: 0,
  bumil_busui: 0,
};

const NAMA_HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatTanggalMenuHarianLengkap(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const parts = String(dateStr).split('-');
    const d =
      parts.length === 3
        ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
        : new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    const hari = NAMA_HARI_ID[d.getDay()] || 'Senin';
    const day = String(d.getDate()).padStart(2, '0');
    const month = NAMA_BULAN_ID[d.getMonth()] || 'Januari';
    const year = d.getFullYear();
    return `${hari}, ${day} ${month} ${year}`;
  } catch {
    return String(dateStr);
  }
}

export function formatRibuanId(value: number | string | undefined | null): string {
  const num = Number(value) || 0;
  return Math.round(num).toLocaleString('id-ID');
}

export function formatAngkaGiziId(value: number | string | undefined | null): string {
  const num = Number(value) || 0;
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

export function normalizeHargaItems(raw: unknown): MenuHarianHargaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item: any) => ({
      nama: String(item?.nama || '').trim(),
      harga: Math.max(0, Math.round(Number(item?.harga) || 0)),
    }))
    .filter((item) => item.nama.length > 0 || item.harga > 0);
}

export function sumHargaItems(items: MenuHarianHargaItem[]): number {
  return items.reduce((sum, item) => sum + (Math.max(0, Number(item.harga) || 0)), 0);
}

export function normalizeSasaran(raw: any): MenuHarianSasaran {
  return {
    tk: Math.max(0, Math.round(Number(raw?.tk) || 0)),
    sd: Math.max(0, Math.round(Number(raw?.sd) || 0)),
    smp: Math.max(0, Math.round(Number(raw?.smp) || 0)),
    sma: Math.max(0, Math.round(Number(raw?.sma) || 0)),
    balita: Math.max(0, Math.round(Number(raw?.balita) || 0)),
    bumil_busui: Math.max(0, Math.round(Number(raw?.bumil_busui ?? raw?.bumilBusui) || 0)),
  };
}

export function sumSasaranDistribusi(sasaran: MenuHarianSasaran): number {
  return (
    (Number(sasaran.tk) || 0) +
    (Number(sasaran.sd) || 0) +
    (Number(sasaran.smp) || 0) +
    (Number(sasaran.sma) || 0) +
    (Number(sasaran.balita) || 0) +
    (Number(sasaran.bumil_busui) || 0)
  );
}

/**
 * Merge Master Menu dish names into a price item row list (for Porsi Kecil or Porsi Besar),
 * preserving existing entered prices when item names match (or by index on same-date sync).
 */
export function mergeMasterDishesIntoPriceRows<
  T extends { rowId: string; nama: string; harga: string }
>(
  dishes: string[],
  currentRows: T[],
  createRow: (nama: string, harga: string) => T,
  allowIndexFallback: boolean
): T[] {
  const cleaned = dishes.map((d) => String(d || '').trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return [createRow('', '')];
  }

  const priceByNormalizedName = new Map<string, string>();
  currentRows.forEach((row) => {
    const key = row.nama.trim().toLowerCase();
    if (key && row.harga && !priceByNormalizedName.has(key)) {
      priceByNormalizedName.set(key, row.harga);
    }
  });

  return cleaned.map((dishName, idx) => {
    const key = dishName.toLowerCase();
    let preservedHarga = priceByNormalizedName.get(key) || '';
    if (!preservedHarga && allowIndexFallback && currentRows[idx]?.harga) {
      preservedHarga = currentRows[idx].harga;
    }
    return createRow(dishName, preservedHarga);
  });
}

export interface AggregatedBeneficiarySasaranResult {
  sasaran: MenuHarianSasaran;
  totalDistribusi: number;
  activeInstitutionCount: number;
  liburFullCount: number;
  institutionsByBucket: Record<keyof MenuHarianSasaran, string[]>;
}

function classifyNon3BInstitutionKey(
  rawCat: string,
  groupNama: string,
  instNama: string
): keyof MenuHarianSasaran {
  const cat = rawCat.trim().toLowerCase();
  const combined = `${rawCat} ${groupNama} ${instNama}`.toLowerCase();

  if (
    cat === 'paud / tk / ra' ||
    combined.includes('paud') ||
    combined.includes('taman kanak') ||
    /\btk\b/.test(combined) ||
    /\bra\b/.test(combined) ||
    /\bkb\b/.test(combined)
  ) {
    return 'tk';
  }

  if (
    cat === 'smp / mts' ||
    combined.includes('smp') ||
    combined.includes('mts')
  ) {
    return 'smp';
  }

  if (
    cat === 'sma / smk / ma' ||
    combined.includes('sma') ||
    combined.includes('smk') ||
    combined.includes('aliyah') ||
    /\bma\b/.test(combined)
  ) {
    return 'sma';
  }

  if (
    cat === 'sd / mi' ||
    combined.includes('sekolah dasar') ||
    combined.includes('madrasah ibtidaiyah') ||
    /\bsd\b/.test(combined) ||
    /\bsdn\b/.test(combined) ||
    /\bmi\b/.test(combined) ||
    /\bmin\b/.test(combined) ||
    /\bmis\b/.test(combined)
  ) {
    return 'sd';
  }

  if (cat === 'pondok pesantren' || combined.includes('pesantren') || combined.includes('ponpes')) {
    return 'sma';
  }

  return 'sd';
}

/**
 * Aggregate DailyBeneficiaryRecord[] from Penerima Manfaat Harian into Menu Harian
 * sasaran buckets (`tk`, `sd`, `smp`, `sma`, `balita`, `bumil_busui`) by institution type (`kategoriLembaga`).
 */
export function aggregateBeneficiaryRecordsToSasaran(
  records: DailyBeneficiaryRecord[]
): AggregatedBeneficiarySasaranResult {
  const sasaran: MenuHarianSasaran = { ...EMPTY_MENU_HARIAN_SASARAN };
  const institutionsByBucket: Record<keyof MenuHarianSasaran, string[]> = {
    tk: [],
    sd: [],
    smp: [],
    sma: [],
    balita: [],
    bumil_busui: [],
  };

  let activeInstitutionCount = 0;
  let liburFullCount = 0;

  if (!Array.isArray(records) || records.length === 0) {
    return {
      sasaran,
      totalDistribusi: 0,
      activeInstitutionCount: 0,
      liburFullCount: 0,
      institutionsByBucket,
    };
  }

  records.forEach((rec) => {
    const totalPenerima = Math.max(0, Math.round(Number(rec.totalPenerima) || 0));
    if (
      rec.statusKbm === 'Libur Full' ||
      rec.catatan?.includes('Libur Full') ||
      totalPenerima === 0
    ) {
      liburFullCount += 1;
      return;
    }

    activeInstitutionCount += 1;
    const rawCat = String(rec.kategoriLembaga || '').trim();
    const groupNama = String(rec.groupNama || '').trim();
    const instNama = String(rec.namaInstansi || '').trim();
    const upperCat = rawCat.toUpperCase();
    const upperGroup = groupNama.toUpperCase();
    const lowerInst = instNama.toLowerCase();

    const rs = rec.rincianSasaran;
    const bd: Record<string, any> = rec.breakdownKelas || rs?.breakdownKelas || {};

    const is3B =
      upperCat.includes('3B') ||
      upperGroup.includes('3B') ||
      lowerInst.includes('posyandu') ||
      lowerInst.includes('3b') ||
      rawCat === 'Balita / Posyandu' ||
      rawCat === 'Bumil & Busui' ||
      rec.kategori === 'Balita' ||
      rec.kategori === 'Ibu Hamil' ||
      rec.kategori === 'Ibu Menyusui' ||
      upperGroup.includes('BALITA') ||
      upperGroup.includes('HAMIL') ||
      upperGroup.includes('MENYUSUI') ||
      upperGroup.includes('BUMIL') ||
      upperGroup.includes('BUSUI');

    if (is3B) {
      const balitaBd =
        (Number(bd.balita511_l) || 0) +
        (Number(bd.balita511_p) || 0) +
        (Number(bd.balita1259_l) || 0) +
        (Number(bd.balita1259_p) || 0) ||
        (Number(bd.baduta) || 0) + (Number(bd.balita) || 0);
      let balitaVal = Math.max(0, Math.round(Number(rs?.balita) || balitaBd || 0));

      const bumilBd = Number(bd.bumil_w ?? bd.bumil) || 0;
      const busuiBd = Number(bd.busui_w ?? bd.busui) || 0;
      const rsBumilBusui = (Number(rs?.ibuHamil) || 0) + (Number(rs?.ibuMenyusui) || 0);
      let bumilBusuiVal = Math.max(0, Math.round(rsBumilBusui || (bumilBd + busuiBd) || 0));

      if (rawCat === 'Balita / Posyandu' && bumilBusuiVal === 0) {
        balitaVal = balitaVal || totalPenerima;
      } else if (rawCat === 'Bumil & Busui' && balitaVal === 0) {
        bumilBusuiVal = bumilBusuiVal || totalPenerima;
      } else if (balitaVal === 0 && bumilBusuiVal === 0) {
        if (
          rec.kategori === 'Ibu Hamil' ||
          rec.kategori === 'Ibu Menyusui' ||
          upperGroup.includes('HAMIL') ||
          upperGroup.includes('MENYUSUI') ||
          lowerInst.includes('hamil') ||
          lowerInst.includes('menyusui')
        ) {
          bumilBusuiVal = totalPenerima;
        } else {
          balitaVal = totalPenerima;
        }
      }

      if (balitaVal > 0) {
        sasaran.balita += balitaVal;
        if (instNama) institutionsByBucket.balita.push(`${instNama} (${balitaVal})`);
      }
      if (bumilBusuiVal > 0) {
        sasaran.bumil_busui += bumilBusuiVal;
        if (instNama) institutionsByBucket.bumil_busui.push(`${instNama} (${bumilBusuiVal})`);
      }
      return;
    }

    const bucket = classifyNon3BInstitutionKey(rawCat, groupNama, instNama);
    sasaran[bucket] += totalPenerima;
    if (instNama) {
      institutionsByBucket[bucket].push(`${instNama} (${totalPenerima})`);
    }
  });

  return {
    sasaran,
    totalDistribusi: sumSasaranDistribusi(sasaran),
    activeInstitutionCount,
    liburFullCount,
    institutionsByBucket,
  };
}

export function extractGiziNumbers(rec: MenuHarianRecord) {
  const gbRaw: any = rec.giziPorsiBesar || {};
  const gkRaw: any = rec.giziPorsiKecil || {};

  const giziBesar = {
    energi: Number(gbRaw.energiKkal ?? gbRaw.energi ?? rec.energiKkal) || 0,
    protein: Number(gbRaw.proteinGram ?? gbRaw.protein ?? rec.proteinGram) || 0,
    lemak: Number(gbRaw.lemakGram ?? gbRaw.lemak ?? rec.lemakGram) || 0,
    karbo: Number(gbRaw.karbohidratGram ?? gbRaw.karbo ?? rec.karbohidratGram) || 0,
    serat: Number(gbRaw.seratGram ?? gbRaw.serat ?? rec.seratGram) || 0,
  };

  const giziKecil = {
    energi: Number(gkRaw.energiKkal ?? gkRaw.energi) || 0,
    protein: Number(gkRaw.proteinGram ?? gkRaw.protein) || 0,
    lemak: Number(gkRaw.lemakGram ?? gkRaw.lemak) || 0,
    karbo: Number(gkRaw.karbohidratGram ?? gkRaw.karbo) || 0,
    serat: Number(gkRaw.seratGram ?? gkRaw.serat) || 0,
  };

  return { giziBesar, giziKecil };
}

export function buildMenuHarianReportText(rec: MenuHarianRecord): string {
  const hariTanggalLengkap =
    rec.hariTanggalFormatted && rec.hariTanggalFormatted.includes(',')
      ? rec.hariTanggalFormatted
      : formatTanggalMenuHarianLengkap(rec.tanggalOperasional);

  const namaSppg = (rec.namaSppg ?? DEFAULT_MENU_HARIAN_IDENTITY.namaSppg).trim();
  const yayasan = (rec.yayasan ?? DEFAULT_MENU_HARIAN_IDENTITY.yayasan).trim();
  const kaSppg = (rec.kaSppg ?? DEFAULT_MENU_HARIAN_IDENTITY.kaSppg).trim();
  const plog = (rec.plog ?? DEFAULT_MENU_HARIAN_IDENTITY.plog).trim();
  const plok = (rec.plok ?? DEFAULT_MENU_HARIAN_IDENTITY.plok).trim();

  const itemsKecil = normalizeHargaItems(rec.itemsPorsiKecil);
  const itemsBesar = normalizeHargaItems(rec.itemsPorsiBesar);

  const totalKecil =
    itemsKecil.length > 0
      ? sumHargaItems(itemsKecil)
      : Math.max(0, Number(rec.totalHargaKecil) || 0);
  const totalBesar =
    itemsBesar.length > 0
      ? sumHargaItems(itemsBesar)
      : Math.max(0, Number(rec.totalHargaBesar) || 0);

  const { giziBesar, giziKecil } = extractGiziNumbers(rec);
  const sasaran = normalizeSasaran(rec.sasaran);
  const computedDistribusi = sumSasaranDistribusi(sasaran);
  const totalDistribusi =
    computedDistribusi > 0
      ? computedDistribusi
      : Math.max(0, Number(rec.totalDistribusi) || 0);

  const linesKecil =
    itemsKecil.length > 0
      ? itemsKecil.map((item, idx) => `${idx + 1}. ${item.nama}:Rp.${formatRibuanId(item.harga)}`)
      : ['1. -:Rp.0'];

  const linesBesar =
    itemsBesar.length > 0
      ? itemsBesar.map((item, idx) => `${idx + 1}. ${item.nama}:Rp.${formatRibuanId(item.harga)}`)
      : ['1. -:Rp.0'];

  return [
    hariTanggalLengkap,
    `${namaSppg}${yayasan}`,
    `* Ka SPPG: ${kaSppg}`,
    `* PLOG : ${plog}`,
    `- PLOK : ${plok}`,
    'Porsi Kecil',
    ...linesKecil,
    `* TOTAL:Rp.${formatRibuanId(totalKecil)}`,
    'Porsi Besar',
    ...linesBesar,
    `* TOTAL:Rp.${formatRibuanId(totalBesar)}`,
    '*● Analisis Gizi *',
    'Porsi Besar',
    `Energi : ${formatAngkaGiziId(giziBesar.energi)} Kkal`,
    `Protein : ${formatAngkaGiziId(giziBesar.protein)} gr`,
    `Lemak : ${formatAngkaGiziId(giziBesar.lemak)} gr`,
    `Karbo : ${formatAngkaGiziId(giziBesar.karbo)} gr`,
    `Serat : ${formatAngkaGiziId(giziBesar.serat)} gr`,
    'Porsi Kecil',
    `Energi : ${formatAngkaGiziId(giziKecil.energi)} Kkal`,
    `Protein : ${formatAngkaGiziId(giziKecil.protein)} gr`,
    `Lemak : ${formatAngkaGiziId(giziKecil.lemak)} gr`,
    `Karbo : ${formatAngkaGiziId(giziKecil.karbo)} gr`,
    `Serat : ${formatAngkaGiziId(giziKecil.serat)} gr`,
    '● SASARAN :',
    `TK : ${sasaran.tk}`,
    `SD : ${sasaran.sd}`,
    `SMP : ${sasaran.smp}`,
    `SMA : ${sasaran.sma}`,
    `Balita : ${sasaran.balita}`,
    `Bumil/Busui : ${sasaran.bumil_busui}`,
    `● Total Distribusi : ${formatRibuanId(totalDistribusi)}`,
  ].join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to execCommand below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
