import { MenuHarianHargaItem, MenuHarianRecord, MenuHarianSasaran } from '../types';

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
