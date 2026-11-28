export interface FonnteSendResult {
  sent: boolean;
  waStatus: string;
  detail?: string;
}

function base64ToImageBlob(rawInput: string): { blob: Blob; mimeType: string } | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;

  let mimeType = 'image/jpeg';
  let base64Part = trimmed;

  const dataUriMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(trimmed);
  if (dataUriMatch) {
    mimeType = dataUriMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUriMatch[1].toLowerCase();
    base64Part = dataUriMatch[2].replace(/\s+/g, '');
  } else if (/^[A-Za-z0-9+/=\s]+$/.test(trimmed)) {
    base64Part = trimmed.replace(/\s+/g, '');
  } else {
    // Reject non-Base64 strings (e.g. arbitrary URLs) to keep outbound Fonnte upload strictly confined to uploaded Base64 photos
    return null;
  }

  if (!base64Part) return null;
  const buffer = Buffer.from(base64Part, 'base64');
  if (!buffer.length) return null;

  return {
    blob: new Blob([buffer], { type: mimeType }),
    mimeType,
  };
}

async function postFonnteMultipart(params: {
  token: string;
  target: string;
  message: string;
  base64Photo?: string;
  fileName: string;
}): Promise<{ ok: boolean; detail: string }> {
  const formData = new FormData();
  formData.append('target', params.target);
  formData.append('message', params.message);

  if (params.base64Photo) {
    const converted = base64ToImageBlob(params.base64Photo);
    if (converted) {
      formData.append('file', converted.blob, params.fileName);
    }
  }

  const response = await fetch('https://api.fonnte.com/send', {
    method: 'POST',
    headers: {
      Authorization: params.token,
    },
    body: formData,
    signal: AbortSignal.timeout(20_000),
  });

  const rawText = await response.text();
  let parsed: any = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok || (parsed && parsed.status === false)) {
    const reason =
      parsed?.reason ||
      parsed?.message ||
      parsed?.detail ||
      rawText.slice(0, 140) ||
      `HTTP ${response.status}`;
    return { ok: false, detail: String(reason) };
  }

  return {
    ok: true,
    detail: parsed?.detail ? String(parsed.detail) : 'Terkirim',
  };
}

export async function sendDistributionReportToFonnte(input: {
  tanggal: string;
  sekolah: string;
  porsi: number;
  armada: string;
  jamKirim: string;
  jamJemput: string;
  catatan?: string;
  fotoPengiriman?: string;
  fotoPenjemputan?: string;
}): Promise<FonnteSendResult> {
  const token = (process.env.FONNTE_TOKEN || '').trim();
  const groupId = (process.env.FONNTE_GROUP_ID || '').trim();

  if (!token) {
    return {
      sent: false,
      waStatus: 'WA Dilewati (FONNTE_TOKEN belum dikonfigurasi)',
      detail: 'FONNTE_TOKEN belum diisi pada environment server.',
    };
  }

  if (!groupId) {
    return {
      sent: false,
      waStatus: 'WA Dilewati (FONNTE_GROUP_ID belum dikonfigurasi)',
      detail: 'FONNTE_GROUP_ID belum diisi pada environment server.',
    };
  }

  const recapMessage = [
    '*LAPORAN DISTRIBUSI HARIAN SPPG*',
    `Tanggal: ${input.tanggal}`,
    `Sekolah / Instansi: ${input.sekolah}`,
    `Jumlah Porsi: ${input.porsi} Porsi`,
    `Armada / Driver: ${input.armada || '-'}`,
    `Jam Pengiriman: ${input.jamKirim || '-'}`,
    `Jam Penjemputan: ${input.jamJemput || '-'}`,
    `Catatan: ${input.catatan?.trim() ? input.catatan.trim() : '-'}`,
  ].join('\n');

  try {
    // Pesan 1: Dokumentasi Pengiriman + Rekap Lengkap
    const msg1 = await postFonnteMultipart({
      token,
      target: groupId,
      message: recapMessage,
      base64Photo: input.fotoPengiriman,
      fileName: 'pengiriman.jpg',
    });

    if (!msg1.ok) {
      return {
        sent: false,
        waStatus: `WA Gagal (${msg1.detail.slice(0, 80)})`,
        detail: msg1.detail,
      };
    }

    // Pesan 2: Dokumentasi Penjemputan (jika tersedia)
    const pickupBlob = input.fotoPenjemputan ? base64ToImageBlob(input.fotoPenjemputan) : null;
    if (pickupBlob) {
      const msg2 = await postFonnteMultipart({
        token,
        target: groupId,
        message: `Dokumentasi Penjemputan Ompreng - ${input.sekolah} (${input.tanggal})`,
        base64Photo: input.fotoPenjemputan,
        fileName: 'penjemputan.jpg',
      });

      if (!msg2.ok) {
        return {
          sent: false,
          waStatus: `Pesan 1 terkirim, Foto Penjemputan gagal (${msg2.detail.slice(0, 60)})`,
          detail: msg2.detail,
        };
      }
    }

    return {
      sent: true,
      waStatus: 'Terkirim ke Grup WA',
      detail: pickupBlob
        ? 'Laporan lengkap + 2 foto dokumentasi berhasil dikirim ke Grup WhatsApp.'
        : 'Laporan lengkap + foto pengiriman berhasil dikirim ke Grup WhatsApp.',
    };
  } catch (err: any) {
    const errText = err?.name === 'TimeoutError' || err?.name === 'AbortError'
      ? 'Koneksi ke API Fonnte timeout'
      : err?.message || 'Gagal menghubungi API Fonnte';
    return {
      sent: false,
      waStatus: `WA Gagal (${String(errText).slice(0, 80)})`,
      detail: errText,
    };
  }
}
