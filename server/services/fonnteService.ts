export interface FonnteSendResult {
  sent: boolean;
  waStatus: string;
  waReason: string | null;
  detail?: string;
}

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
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

export function formatTanggalIndonesiaLengkap(tanggalStr: string): string {
  const trimmed = String(tanggalStr || '').trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const dateObj = new Date(year, month - 1, day);
    if (!Number.isNaN(dateObj.getTime())) {
      const hari = HARI_ID[dateObj.getDay()] || '';
      const bulan = BULAN_ID[month - 1] || '';
      return `${hari}, ${day} ${bulan} ${year}`;
    }
  }
  return trimmed || '-';
}

export function cleanSchoolName(sekolah: string): string {
  const stripped = String(sekolah || '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return (stripped || String(sekolah || '').trim()).toUpperCase();
}

function formatWibTime(jam: string): string {
  const trimmed = String(jam || '').trim();
  if (!trimmed) return '-';
  if (/\bwib\b/i.test(trimmed)) return trimmed;
  return `${trimmed} WIB`;
}

export function buildDistributionCaption(input: {
  tanggal: string;
  sekolah: string;
  porsi: number;
  distributor: string;
  jamKirim: string;
  jamJemput?: string;
  catatan?: string;
}): string {
  const namaSekolahBersih = cleanSchoolName(input.sekolah);
  const hariTanggalLengkap = formatTanggalIndonesiaLengkap(input.tanggal);
  const jamKirimFormatted = formatWibTime(input.jamKirim);
  const namaDistributor = String(input.distributor || '').trim() || '-';

  const lines = [
    `*${namaSekolahBersih}*`,
    `📅 ${hariTanggalLengkap}`,
    `🕒 Jam Kirim: ${jamKirimFormatted}`,
    `🍱 Jumlah Porsi: ${Number(input.porsi) || 0}`,
    `👤 Distributor: ${namaDistributor}`,
  ];

  const jamJemputTrimmed = String(input.jamJemput || '').trim();
  if (jamJemputTrimmed) {
    lines.push(`🔄 Jam Jemput: ${formatWibTime(jamJemputTrimmed)}`);
  }

  const catatanTrimmed = String(input.catatan || '').trim();
  if (catatanTrimmed) {
    lines.push(`📝 Catatan: ${catatanTrimmed}`);
  }

  return lines.join('\n');
}

function base64ToJpegBlob(rawInput: string): Blob | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  // Reject arbitrary URLs; only accept Base64 image data URI or raw Base64
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return null;
  }

  const base64Clean = trimmed
    .replace(/^data:image\/\w+;base64,/i, '')
    .replace(/\s+/g, '');

  if (!base64Clean || !/^[A-Za-z0-9+/=]+$/.test(base64Clean)) {
    return null;
  }

  const imageBuffer = Buffer.from(base64Clean, 'base64');
  if (!imageBuffer.length) return null;

  return new Blob([imageBuffer], { type: 'image/jpeg' });
}

export async function sendDistributionReportToFonnte(input: {
  tanggal: string;
  sekolah: string;
  porsi: number;
  armada: string;
  driverNama?: string;
  jamKirim: string;
  jamJemput?: string;
  catatan?: string;
  fotoKolase?: string;
  fotoPengiriman?: string;
  fotoPenjemputan?: string;
}): Promise<FonnteSendResult> {
  const token = (process.env.FONNTE_TOKEN || '').trim();
  const groupId = (process.env.FONNTE_GROUP_ID || '').trim();

  if (!token) {
    const reason = 'FONNTE_TOKEN belum dikonfigurasi';
    return {
      sent: false,
      waStatus: `Gagal WA: ${reason}`,
      waReason: reason,
      detail: 'FONNTE_TOKEN belum diisi pada environment server.',
    };
  }

  if (!groupId) {
    const reason = 'FONNTE_GROUP_ID belum dikonfigurasi';
    return {
      sent: false,
      waStatus: `Gagal WA: ${reason}`,
      waReason: reason,
      detail: 'FONNTE_GROUP_ID belum diisi pada environment server.',
    };
  }

  const namaDistributor =
    String(input.driverNama || '').trim() ||
    String(input.armada || '').trim() ||
    '-';

  const captionMessage = buildDistributionCaption({
    tanggal: input.tanggal,
    sekolah: input.sekolah,
    porsi: input.porsi,
    distributor: namaDistributor,
    jamKirim: input.jamKirim,
    jamJemput: input.jamJemput,
    catatan: input.catatan,
  });

  try {
    const formData = new FormData();
    formData.append('target', groupId);
    formData.append('message', captionMessage);

    const imageToSend = input.fotoKolase || input.fotoPengiriman || input.fotoPenjemputan;
    let hasAttachedPhoto = false;
    if (imageToSend) {
      const imageBlob = base64ToJpegBlob(imageToSend);
      if (imageBlob) {
        formData.append('file', imageBlob, 'laporan-distribusi.jpg');
        hasAttachedPhoto = true;
      }
    }

    const fonnteResponse = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: token,
      },
      body: formData,
      signal: AbortSignal.timeout(25_000),
    });

    const rawText = await fonnteResponse.text();
    let fonnteResult: any = null;
    try {
      fonnteResult = rawText ? JSON.parse(rawText) : null;
    } catch {
      fonnteResult = null;
    }

    const isSuccess = fonnteResponse.ok && fonnteResult?.status === true;
    if (!isSuccess) {
      const reason = String(
        fonnteResult?.reason ||
          fonnteResult?.message ||
          fonnteResult?.detail ||
          (rawText ? rawText.slice(0, 140) : '') ||
          `HTTP ${fonnteResponse.status}`
      ).trim();

      return {
        sent: false,
        waStatus: `Gagal WA: ${reason.slice(0, 220)}`,
        waReason: reason,
        detail: reason,
      };
    }

    return {
      sent: true,
      waStatus: 'Terkirim ke WA',
      waReason: null,
      detail: hasAttachedPhoto
        ? 'Laporan lengkap + foto kolase berhasil dikirim ke Grup WhatsApp.'
        : 'Laporan teks berhasil dikirim ke Grup WhatsApp.',
    };
  } catch (err: any) {
    const errText =
      err?.name === 'TimeoutError' || err?.name === 'AbortError'
        ? 'Koneksi ke API Fonnte timeout'
        : String(err?.message || 'Gagal menghubungi API Fonnte');
    return {
      sent: false,
      waStatus: `Gagal WA: ${errText.slice(0, 220)}`,
      waReason: errText,
      detail: errText,
    };
  }
}
