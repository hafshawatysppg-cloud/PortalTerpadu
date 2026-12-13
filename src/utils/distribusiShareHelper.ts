const HARI_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function formatHariTanggalLengkapIndo(tanggalYmd: string): string {
  const trimmed = String(tanggalYmd || '').trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return trimmed || '-';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, monthIdx, day));
  if (Number.isNaN(dt.getTime())) return trimmed;
  const hari = HARI_ID[dt.getUTCDay()] || '';
  const bulan = BULAN_ID[dt.getUTCMonth()] || '';
  return `${hari}, ${day} ${bulan} ${year}`;
}

export interface DistribusiCaptionParams {
  namaSekolah: string;
  tanggal: string;
  jamKirim?: string;
  jamJemput?: string;
  jumlahPorsi: number;
  distributor: string;
  catatan?: string;
}

export function buildDistribusiCaption(params: DistribusiCaptionParams): string {
  const namaSekolah = String(params.namaSekolah || '').trim() || '-';
  const distributor = String(params.distributor || '').trim() || '-';
  const jamKirim = String(params.jamKirim || '').trim() || '-';
  const jamJemput = String(params.jamJemput || '').trim();
  const catatan = String(params.catatan || '').trim();
  const jumlahPorsi = Number(params.jumlahPorsi) || 0;

  const lines = [
    `*${namaSekolah}*`,
    `📅 ${formatHariTanggalLengkapIndo(params.tanggal)}`,
    `🕒 Jam Kirim: ${jamKirim} WIB`,
    `🍱 Jumlah Porsi: ${jumlahPorsi}`,
    `👤 Distributor: ${distributor}`,
  ];

  if (jamJemput) {
    lines.push(`🔄 Jam Jemput: ${jamJemput} WIB`);
  }
  if (catatan) {
    lines.push(`📝 Catatan: ${catatan}`);
  }

  return lines.join('\n');
}
