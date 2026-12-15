import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { dbStore, JWT_SECRET } from '../services/store';
import { DriverStaff, DistributionReport } from '../../src/types';
import {
  syncSaveDoc,
  syncDeleteDoc,
  getCollectionSnapshot,
} from '../services/syncService';
import {
  isMysqlConfigured,
  isValidPetugasCode,
  mysqlDaftarPetugas,
  mysqlLaporanDistribusi,
  sanitizeMysqlImageUrl,
} from '../db';
import {
  requireAuth,
  requireDistribusiAccess,
  DistribusiAuthRequest,
} from '../middleware/auth';

const router = Router();
export const laporanDistribusiRouter = Router();

const DISTRIBUSI_AUTH_LIMIT = 30;
const DISTRIBUSI_AUTH_WINDOW_MS = 5 * 60 * 1000;
const distribusiAuthAttempts = new Map<string, { count: number; resetAt: number }>();

function checkDistribusiAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const current = distribusiAuthAttempts.get(key);
  if (!current || current.resetAt <= now) {
    distribusiAuthAttempts.set(key, { count: 1, resetAt: now + DISTRIBUSI_AUTH_WINDOW_MS });
    return true;
  }
  if (current.count >= DISTRIBUSI_AUTH_LIMIT) {
    return false;
  }
  current.count += 1;
  return true;
}

async function handleDistribusiAuth(req: Request, res: Response): Promise<void> {
  const clientIp = req.ip || 'unknown';
  if (!checkDistribusiAuthRateLimit(clientIp)) {
    res.status(429).json({
      success: false,
      error: 'Terlalu banyak percobaan verifikasi ID Petugas',
      message: 'Terlalu banyak percobaan. Silakan tunggu beberapa menit sebelum mencoba lagi.',
    });
    return;
  }

  const body = req.body || {};
  const rawCode = String(
    body.id_petugas ??
      body.idPetugas ??
      body.kode_petugas ??
      body.petugas_id ??
      body.petugasId ??
      body.id ??
      ''
  )
    .trim()
    .toUpperCase();

  if (!rawCode) {
    res.status(400).json({
      success: false,
      error: 'ID Petugas wajib diisi',
      message: 'Masukkan 4 karakter ID Petugas aktif untuk masuk ke Laporan Distribusi.',
    });
    return;
  }

  if (!isValidPetugasCode(rawCode)) {
    res.status(400).json({
      success: false,
      error: 'Format ID Petugas tidak valid',
      message: 'Format ID Petugas tidak valid. Gunakan 4 karakter (2 huruf + 2 angka, contoh: HF42).',
    });
    return;
  }

  try {
    let matchedOfficer = await mysqlDaftarPetugas.findByCode(rawCode).catch(() => null);
    if (!matchedOfficer) {
      const fromStore = dbStore.findPetugasByCode(rawCode);
      if (fromStore) {
        matchedOfficer = {
          id: fromStore.id,
          idPetugas: fromStore.idPetugas || rawCode,
          nomor: fromStore.nomor,
          nama: fromStore.nama,
          jabatan: fromStore.jabatan,
          divisi: fromStore.divisi || '',
          status: fromStore.status,
        };
      }
    }

    if (!matchedOfficer) {
      res.status(403).json({
        success: false,
        error: 'ID Petugas tidak terdaftar',
        message: `ID Petugas ${rawCode} tidak ditemukan di Daftar Petugas.`,
      });
      return;
    }

    if (String(matchedOfficer.status || '').trim().toLowerCase() !== 'aktif') {
      res.status(403).json({
        success: false,
        error: 'ID Petugas tidak aktif',
        message: `ID Petugas ${rawCode} (${matchedOfficer.nama}) berstatus ${matchedOfficer.status} dan tidak dapat mengakses modul distribusi.`,
      });
      return;
    }

    const verifiedIdPetugas = String(matchedOfficer.idPetugas || rawCode).trim().toUpperCase();
    const token = jwt.sign(
      {
        type: 'distribusi_petugas',
        id: matchedOfficer.id,
        idPetugas: verifiedIdPetugas,
        nama: matchedOfficer.nama,
        jabatan: matchedOfficer.jabatan,
        divisi: matchedOfficer.divisi || '',
      },
      JWT_SECRET,
      { expiresIn: '16h' }
    );

    dbStore.addLog(
      'DISTRIBUSI',
      `${matchedOfficer.nama} (${verifiedIdPetugas})`,
      'Laporan Distribusi',
      'Masuk Gerbang Distribusi',
      `Petugas ${matchedOfficer.nama} [${verifiedIdPetugas}] masuk ke modul Laporan Distribusi`,
      req.ip
    );

    res.json({
      success: true,
      token,
      message: `Selamat datang, ${matchedOfficer.nama}.`,
      data: {
        id: matchedOfficer.id,
        idPetugas: verifiedIdPetugas,
        nama: matchedOfficer.nama,
        jabatan: matchedOfficer.jabatan,
        divisi: matchedOfficer.divisi || '',
        status: matchedOfficer.status,
      },
    });
  } catch (err: any) {
    console.error('[Distribusi Auth] Error verifying ID Petugas:', err);
    res.status(500).json({
      success: false,
      error: 'Gagal memverifikasi ID Petugas',
      message: err?.message || 'Terjadi kesalahan saat memverifikasi ID Petugas.',
    });
  }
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

function formatHariTanggalIndoServer(tanggalYmd: string): string {
  const trimmed = String(tanggalYmd || '').trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return trimmed || '-';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, monthIdx, day));
  if (Number.isNaN(dt.getTime())) return trimmed;
  return `${HARI_ID[dt.getUTCDay()] || ''}, ${day} ${BULAN_ID[dt.getUTCMonth()] || ''} ${year}`;
}

function buildDistribusiTelegramCaption(params: {
  namaSekolah: string;
  tanggal: string;
  jamKirim: string;
  jamJemput?: string;
  jumlahPorsi: number;
  distributor: string;
  catatan?: string;
}): string {
  const lines = [
    `*${params.namaSekolah}*`,
    `📅 ${formatHariTanggalIndoServer(params.tanggal)}`,
    `🕒 Jam Kirim: ${params.jamKirim || '-'} WIB`,
    `🍱 Jumlah Porsi: ${params.jumlahPorsi}`,
    `👤 Distributor: ${params.distributor}`,
  ];
  if (params.jamJemput && params.jamJemput.trim()) {
    lines.push(`🔄 Jam Jemput: ${params.jamJemput.trim()} WIB`);
  }
  if (params.catatan && params.catatan.trim()) {
    lines.push(`📝 Catatan: ${params.catatan.trim()}`);
  }
  return lines.join('\n');
}

function base64DataUrlToJpegBlob(rawImage: string): Blob | null {
  const trimmed = String(rawImage || '').trim();
  if (!trimmed) return null;
  // Convert only data:image/* base64 payloads (never fetch external URLs on backend)
  if (!/^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmed)) return null;
  const base64Part = trimmed.split(',')[1]?.trim() || '';
  if (!base64Part) return null;
  const buffer = Buffer.from(base64Part, 'base64');
  if (!buffer.length) return null;
  return new Blob([buffer], { type: 'image/jpeg' });
}

async function sendPhotosToTelegramGroup(params: {
  fotoPengiriman?: string;
  fotoPenjemputan?: string;
  caption: string;
}): Promise<string> {
  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();

  if (!botToken || !chatId) {
    return 'SKIPPED: Token/Chat ID Telegram belum diatur';
  }

  const pengirimanBlob = params.fotoPengiriman
    ? base64DataUrlToJpegBlob(params.fotoPengiriman)
    : null;
  const penjemputanBlob = params.fotoPenjemputan
    ? base64DataUrlToJpegBlob(params.fotoPenjemputan)
    : null;

  const attachments: Array<{ fieldName: string; fileName: string; blob: Blob }> = [];
  if (pengirimanBlob) {
    attachments.push({
      fieldName: 'foto_pengiriman',
      fileName: 'foto-pengiriman.jpg',
      blob: pengirimanBlob,
    });
  }
  if (penjemputanBlob) {
    attachments.push({
      fieldName: 'foto_penjemputan',
      fileName: 'foto-penjemputan.jpg',
      blob: penjemputanBlob,
    });
  }

  if (attachments.length === 0) {
    return 'SKIPPED: Tidak ada foto untuk dikirim';
  }

  const safeCaption = params.caption.slice(0, 1024);

  const attemptSend = async (useMarkdown: boolean) => {
    const formData = new FormData();
    formData.append('chat_id', chatId);

    let endpoint = `https://api.telegram.org/bot${botToken}/sendPhoto`;
    if (attachments.length === 1) {
      const single = attachments[0];
      formData.append('photo', single.blob, single.fileName);
      formData.append('caption', safeCaption);
      if (useMarkdown) {
        formData.append('parse_mode', 'Markdown');
      }
    } else {
      endpoint = `https://api.telegram.org/bot${botToken}/sendMediaGroup`;
      const mediaItems = attachments.map((att, idx) => {
        const item: Record<string, string> = {
          type: 'photo',
          media: `attach://${att.fieldName}`,
        };
        if (idx === 0) {
          item.caption = safeCaption;
          if (useMarkdown) {
            item.parse_mode = 'Markdown';
          }
        }
        return item;
      });
      formData.append('media', JSON.stringify(mediaItems));
      for (const att of attachments) {
        formData.append(att.fieldName, att.blob, att.fileName);
      }
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(15_000),
    });
    const text = await resp.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    return {
      ok: resp.ok && parsed?.ok !== false,
      status: resp.status,
      description: parsed?.description || text,
    };
  };

  try {
    let result = await attemptSend(true);
    // Fallback to plain caption if school/note text has unmatched Markdown symbols
    if (!result.ok && result.status === 400 && /parse entities/i.test(String(result.description || ''))) {
      result = await attemptSend(false);
    }

    if (result.ok) {
      return 'SENT';
    }
    const reason = String(result.description || `HTTP ${result.status}`).replace(/\s+/g, ' ').trim();
    return `FAILED: ${reason}`.slice(0, 100);
  } catch (err: any) {
    const reason = String(err?.message || 'Koneksi Telegram gagal').replace(/\s+/g, ' ').trim();
    return `FAILED: ${reason}`.slice(0, 100);
  }
}

// --- DRIVERS ENDPOINTS ---

// POST /api/distribusi/auth & /api/v1/distribusi/auth
router.post('/auth', handleDistribusiAuth);

// GET /api/v1/distribusi/drivers
router.get('/drivers', requireDistribusiAccess, (_req: Request, res: Response): void => {
  res.json({ success: true, data: dbStore.getSyncedDrivers() });
});

// POST /api/v1/distribusi/drivers
router.post('/drivers', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { nama, telepon, noSim, kendaraan, platNomor, foto, status, catatan } = req.body;

  if (!nama) {
    res.status(400).json({ success: false, message: 'Nama driver wajib diisi.' });
    return;
  }

  const newDriver: DriverStaff = {
    id: `DRV-${Date.now().toString().slice(-6)}`,
    nama,
    telepon: telepon || '-',
    noSim: noSim || '-',
    kendaraan: kendaraan || 'Armada Box',
    platNomor: platNomor || '-',
    foto: foto || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    status: status || 'Aktif',
    catatan: catatan || '',
    createdAt: new Date().toISOString()
  };

  dbStore.drivers.unshift(newDriver);
  await syncSaveDoc('drivers', newDriver.id, newDriver);

  dbStore.addLog('ADMIN', 'Operator Distribusi', 'Laporan Distribusi', 'Tambah Driver', `Menambahkan driver baru ${nama}`, req.ip);

  res.status(201).json({ success: true, message: 'Driver berhasil ditambahkan', data: newDriver });
});

// PUT /api/v1/distribusi/drivers/:id
router.put('/drivers/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const updated = dbStore.upsertSyncedDriverMetadata(id, req.body || {});

  if (!updated) {
    res.status(404).json({ success: false, message: 'Driver tidak ditemukan.' });
    return;
  }

  await syncSaveDoc('drivers', updated.id, updated);
  dbStore.addLog('ADMIN', 'Operator Distribusi', 'Laporan Distribusi', 'Edit Driver', `Memperbarui data driver ${updated.nama}`, req.ip);

  res.json({ success: true, message: 'Driver berhasil diperbarui', data: updated });
});

// DELETE /api/v1/distribusi/drivers/:id
router.delete('/drivers/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const index = dbStore.drivers.findIndex(d => d.id === id);

  if (index === -1) {
    res.status(404).json({ success: false, message: 'Driver tidak ditemukan.' });
    return;
  }

  const deletedDriver = dbStore.drivers.splice(index, 1)[0];
  await syncDeleteDoc('drivers', id);
  dbStore.addLog('ADMIN', 'Operator Distribusi', 'Laporan Distribusi', 'Hapus Driver', `Menghapus driver ${deletedDriver.nama}`, req.ip);

  res.json({ success: true, message: 'Driver berhasil dihapus', data: deletedDriver });
});

// --- SHARED DISTRIBUTION REPORTS HANDLERS ---

async function handleListReports(req: Request, res: Response): Promise<void> {
  const { tanggal, startDate, endDate, distributor, armada, search } = req.query;

  const tanggalStr = typeof tanggal === 'string' ? tanggal.trim() : '';
  const startDateStr = typeof startDate === 'string' ? startDate.trim() : '';
  const endDateStr = typeof endDate === 'string' ? endDate.trim() : '';
  const distributorStr =
    typeof distributor === 'string' && distributor.trim()
      ? distributor.trim()
      : typeof armada === 'string' && armada.trim()
        ? armada.trim()
        : '';
  const searchStr = typeof search === 'string' ? search.trim() : '';

  let results = [...dbStore.distributionReports];
  if (isMysqlConfigured()) {
    try {
      const mysqlRows = await mysqlLaporanDistribusi.list({
        tanggal: tanggalStr || undefined,
        startDate: startDateStr || undefined,
        endDate: endDateStr || undefined,
        armada: distributorStr || undefined,
        search: searchStr || undefined,
      });
      if (Array.isArray(mysqlRows)) {
        const merged = new Map<string, DistributionReport>();
        for (const r of results) merged.set(r.id, r);
        for (const r of mysqlRows as unknown as DistributionReport[]) {
          merged.set(r.id, r);
        }
        results = Array.from(merged.values());
      }
    } catch (err: any) {
      console.warn('[MySQL] Fallback to memory store on GET laporan distribusi:', err?.message || err);
    }
  }

  if (tanggalStr) {
    results = results.filter(r => r.tanggal === tanggalStr);
  }

  if (startDateStr) {
    results = results.filter(r => r.tanggal >= startDateStr);
  }

  if (endDateStr) {
    results = results.filter(r => r.tanggal <= endDateStr);
  }

  if (distributorStr) {
    const normDist = distributorStr.toLowerCase();
    results = results.filter(r => {
      const nama = (r.driverNama || '').trim().toLowerCase();
      const armadaVal = ((r as any).armada || '').trim().toLowerCase();
      const kendaraan = (r.driverKendaraan || '').trim().toLowerCase();
      return (
        nama === normDist ||
        nama.startsWith(`${normDist} (`) ||
        nama.includes(normDist) ||
        armadaVal === normDist ||
        armadaVal.includes(normDist) ||
        kendaraan.includes(normDist)
      );
    });
  }

  if (searchStr) {
    const q = searchStr.toLowerCase();
    results = results.filter(r =>
      r.namaInstansi.toLowerCase().includes(q) ||
      r.driverNama.toLowerCase().includes(q) ||
      (r.namaPetugasPenginput && r.namaPetugasPenginput.toLowerCase().includes(q)) ||
      (r.idPetugasPenginput && r.idPetugasPenginput.toLowerCase().includes(q)) ||
      (r.namaPetugasPengisi && r.namaPetugasPengisi.toLowerCase().includes(q)) ||
      (r.idPetugas && r.idPetugas.toLowerCase().includes(q)) ||
      (r.driverKendaraan && r.driverKendaraan.toLowerCase().includes(q)) ||
      (r.tanggal && r.tanggal.toLowerCase().includes(q)) ||
      (r.catatan && r.catatan.toLowerCase().includes(q))
    );
  }

  results.sort((a, b) => new Date(b.createdAt || b.tanggal).getTime() - new Date(a.createdAt || a.tanggal).getTime());

  res.json({ success: true, data: results });
}

async function handleCreateReport(req: DistribusiAuthRequest, res: Response): Promise<void> {
  try {
    const body = req.body || {};
    const tanggal = String(body.tanggal || '').trim();
    const sekolah = String(body.sekolah || body.namaInstansi || '').trim();
    const distributor = String(
      body.distributor || body.driverNama || body.armada || ''
    ).trim();
    const driverKendaraan = String(body.driverKendaraan || '').trim();
    const armada = String(body.armada || distributor).trim();
    const porsi = Number(body.porsi ?? body.jumlahPenerimaManfaat) || 0;
    const jamKirim = String(body.jam_kirim || body.jamPengiriman || '08:00').trim();
    const jamJemput = String(body.jam_jemput || body.jamPenjemputan || '').trim();
    const fotoPengiriman = sanitizeMysqlImageUrl(
      body.foto_pengiriman || body.fotoPengiriman || body.dokPengiriman || ''
    );
    const fotoPenjemputan = sanitizeMysqlImageUrl(
      body.foto_penjemputan || body.fotoPenjemputan || body.dokPenjemputan || ''
    );
    const catatan = String(body.catatan || '').trim();

    let verifiedIdPetugas = '';
    let verifiedNamaPetugas = '';

    const sessionOfficer = req.distribusiOfficer;
    const rawIdPetugas = String(
      sessionOfficer?.idPetugas ??
        body.id_petugas_penginput ??
        body.idPetugasPenginput ??
        body.id_petugas ??
        body.idPetugas ??
        body.kode_petugas ??
        body.petugas_id ??
        body.petugasId ??
        body.id ??
        ''
    )
      .trim()
      .toUpperCase();

    const isAdminSessionWithoutCustomOfficerId =
      Boolean(req.user) &&
      !sessionOfficer &&
      (!rawIdPetugas || rawIdPetugas === 'ADMIN');

    if (sessionOfficer && sessionOfficer.idPetugas) {
      let currentOfficer = await mysqlDaftarPetugas
        .findByCode(sessionOfficer.idPetugas)
        .catch(() => null);
      if (!currentOfficer) {
        const fromStore = dbStore.findPetugasByCode(sessionOfficer.idPetugas);
        if (fromStore) {
          currentOfficer = {
            id: fromStore.id,
            idPetugas: fromStore.idPetugas || sessionOfficer.idPetugas,
            nomor: fromStore.nomor,
            nama: fromStore.nama,
            jabatan: fromStore.jabatan,
            divisi: fromStore.divisi || '',
            status: fromStore.status,
          };
        }
      }
      if (
        currentOfficer &&
        String(currentOfficer.status || '').trim().toLowerCase() !== 'aktif'
      ) {
        res.status(403).json({
          status: 'error',
          success: false,
          error: 'ID Petugas tidak aktif',
          message: `ID Petugas ${sessionOfficer.idPetugas} (${currentOfficer.nama}) berstatus ${currentOfficer.status}.`,
        });
        return;
      }
      verifiedIdPetugas =
        currentOfficer?.idPetugas || sessionOfficer.idPetugas.trim().toUpperCase();
      verifiedNamaPetugas = currentOfficer?.nama || sessionOfficer.nama || 'Petugas Distribusi';
    } else if (isAdminSessionWithoutCustomOfficerId && req.user) {
      verifiedIdPetugas = String(req.user.idPetugas || 'ADMIN').trim().toUpperCase();
      verifiedNamaPetugas = String(
        req.user.nama || req.user.username || 'Admin Penuh'
      ).trim();
    } else if (rawIdPetugas) {
      if (!isValidPetugasCode(rawIdPetugas)) {
        res.status(400).json({
          status: 'error',
          success: false,
          error: 'ID Petugas tidak valid atau tidak aktif',
          message: 'Format ID Petugas tidak valid. Gunakan 4 karakter (2 huruf + 2 angka, contoh: HF42).',
        });
        return;
      }

      let matchedOfficer = await mysqlDaftarPetugas.findByCode(rawIdPetugas).catch(() => null);
      if (!matchedOfficer) {
        const fromStore = dbStore.findPetugasByCode(rawIdPetugas);
        if (fromStore) {
          matchedOfficer = {
            id: fromStore.id,
            idPetugas: fromStore.idPetugas || rawIdPetugas,
            nomor: fromStore.nomor,
            nama: fromStore.nama,
            jabatan: fromStore.jabatan,
            divisi: fromStore.divisi || '',
            status: fromStore.status,
          };
        }
      }

      if (!matchedOfficer) {
        res.status(403).json({
          status: 'error',
          success: false,
          error: 'ID Petugas tidak valid atau tidak aktif',
          message: `ID Petugas ${rawIdPetugas} tidak terdaftar di Daftar Petugas.`,
        });
        return;
      }

      if (String(matchedOfficer.status || '').trim().toLowerCase() !== 'aktif') {
        res.status(403).json({
          status: 'error',
          success: false,
          error: 'ID Petugas tidak valid atau tidak aktif',
          message: `ID Petugas ${rawIdPetugas} (${matchedOfficer.nama}) berstatus ${matchedOfficer.status} dan tidak dapat mengisi laporan.`,
        });
        return;
      }

      verifiedIdPetugas = matchedOfficer.idPetugas || rawIdPetugas;
      verifiedNamaPetugas = matchedOfficer.nama;
    } else {
      res.status(400).json({
        status: 'error',
        success: false,
        error: 'ID Petugas tidak valid atau tidak aktif',
        message: 'ID Petugas aktif wajib terverifikasi sebelum mengirim laporan distribusi.',
      });
      return;
    }

    if (!tanggal || !sekolah || !distributor) {
      res.status(400).json({
        status: 'error',
        success: false,
        error: 'Data form distribusi belum lengkap',
        message: 'Tanggal, Distributor / Driver, dan Nama Sekolah/Instansi wajib diisi.'
      });
      return;
    }

    // 1. Prioritas utama: simpan langsung ke MySQL (laporan_distribusi_mysql) & ambil insertId
    let insertedMysqlId: string | null = null;
    if (isMysqlConfigured()) {
      insertedMysqlId = await mysqlLaporanDistribusi.insert({
        tanggal,
        id_petugas: verifiedIdPetugas,
        nama_petugas_pengisi: verifiedNamaPetugas,
        id_petugas_penginput: verifiedIdPetugas,
        nama_petugas_penginput: verifiedNamaPetugas,
        distributor,
        armada: distributor,
        sekolah,
        porsi,
        jam_kirim: jamKirim,
        jam_jemput: jamJemput,
        catatan,
        foto_pengiriman: fotoPengiriman,
        foto_penjemputan: fotoPenjemputan,
        telegram_status: 'PENDING',
      });
    }

    // 2. Susun caption teks menggunakan nama distributor terpilih dari dropdown form
    const caption = buildDistribusiTelegramCaption({
      namaSekolah: sekolah,
      tanggal,
      jamKirim,
      jamJemput,
      jumlahPorsi: porsi,
      distributor,
      catatan,
    });

    // 3. Kirim foto pengiriman & foto penjemputan sebagai 2 file terpisah ke Grup Telegram (non-blocking terhadap MySQL)
    const telegramStatus = await sendPhotosToTelegramGroup({
      fotoPengiriman,
      fotoPenjemputan,
      caption,
    });

    if (insertedMysqlId) {
      try {
        await mysqlLaporanDistribusi.updateTelegramStatus(insertedMysqlId, telegramStatus);
      } catch (statusErr: any) {
        console.warn('[Distribusi] Gagal update telegram_status di MySQL:', statusErr?.message || statusErr);
      }
    }

    const reportId =
      insertedMysqlId ||
      `DST-${tanggal.replace(/-/g, '')}-${String(dbStore.distributionReports.length + 1).padStart(3, '0')}`;

    const newReport: DistributionReport = {
      id: reportId,
      tanggal,
      idPetugas: verifiedIdPetugas,
      namaPetugasPengisi: verifiedNamaPetugas,
      idPetugasPenginput: verifiedIdPetugas,
      namaPetugasPenginput: verifiedNamaPetugas,
      driverId: String(body.driverId || 'DRV-GENERAL'),
      driverNama: distributor,
      driverFoto: String(body.driverFoto || ''),
      driverKendaraan: driverKendaraan || armada,
      instansiId: String(body.instansiId || ''),
      namaInstansi: sekolah,
      jumlahPenerimaManfaat: porsi,
      jamPengiriman: jamKirim,
      jamPenjemputan: jamJemput,
      dokPengiriman: fotoPengiriman,
      dokPenjemputan: fotoPenjemputan,
      catatan,
      status: body.status || 'Selesai',
      telegramStatus,
      mysqlSaved: Boolean(insertedMysqlId),
      createdBy: verifiedNamaPetugas || distributor || 'Petugas Distribusi',
      createdAt: new Date().toISOString()
    };

    dbStore.distributionReports.unshift(newReport);
    await syncSaveDoc('distributionReports', newReport.id, newReport);
    await syncSaveDoc('distribution_reports', newReport.id, newReport);

    dbStore.addLog(
      'DISTRIBUSI',
      `${verifiedNamaPetugas} (${verifiedIdPetugas})`,
      'Laporan Distribusi',
      'Tambah Laporan Distribusi',
      `Input laporan distribusi untuk ${sekolah} oleh ${verifiedNamaPetugas} [${verifiedIdPetugas}] (Distributor: ${distributor}, Telegram: ${telegramStatus})`,
      req.ip
    );

    const parsedNumericId = insertedMysqlId && /^\d+$/.test(insertedMysqlId) ? Number(insertedMysqlId) : reportId;

    res.status(201).json({
      status: 'success',
      success: true,
      id: parsedNumericId,
      mysqlSaved: Boolean(insertedMysqlId),
      telegramStatus,
      caption,
      message: insertedMysqlId
        ? 'Laporan distribusi berhasil disimpan ke database MySQL.'
        : 'Laporan distribusi berhasil disimpan.',
      data: newReport
    });
  } catch (err: any) {
    console.error('[Distribusi] Gagal menyimpan laporan distribusi:', err);
    res.status(500).json({
      status: 'error',
      success: false,
      message: err?.message || 'Gagal menyimpan laporan distribusi ke server.'
    });
  }
}

async function handleUpdateReport(req: DistribusiAuthRequest, res: Response): Promise<void> {
  try {
    const id = String(req.params.id || '').trim();
    const index = dbStore.distributionReports.findIndex(r => String(r.id) === id);
    const mysqlExisting =
      index === -1 && isMysqlConfigured()
        ? await mysqlLaporanDistribusi.findById(id).catch(() => null)
        : null;
    const snapshotList =
      index === -1 && !mysqlExisting
        ? getCollectionSnapshot('distributionReports') || []
        : [];
    const snapshotExisting = Array.isArray(snapshotList)
      ? snapshotList.find((r: any) => String(r?.id) === id) || null
      : null;

    if (index === -1 && !mysqlExisting && !snapshotExisting) {
      res.status(404).json({ success: false, message: 'Laporan distribusi tidak ditemukan.' });
      return;
    }

    const existing = (
      index >= 0 ? dbStore.distributionReports[index] : mysqlExisting || snapshotExisting
    ) as DistributionReport;
    const body = req.body || {};

    const tanggal = String(body.tanggal ?? existing.tanggal ?? '').trim();
    const sekolah = String(body.sekolah ?? body.namaInstansi ?? existing.namaInstansi ?? '').trim();
    const distributor = String(
      body.distributor ?? body.driverNama ?? body.armada ?? existing.driverNama ?? ''
    ).trim();
    const driverKendaraan = String(
      body.driverKendaraan ?? existing.driverKendaraan ?? distributor
    ).trim();
    const porsi =
      body.porsi !== undefined || body.jumlahPenerimaManfaat !== undefined
        ? Number(body.porsi ?? body.jumlahPenerimaManfaat) || 0
        : Number(existing.jumlahPenerimaManfaat) || 0;
    const jamKirim = String(
      body.jam_kirim ?? body.jamPengiriman ?? existing.jamPengiriman ?? ''
    ).trim();
    const jamJemput = String(
      body.jam_jemput ?? body.jamPenjemputan ?? existing.jamPenjemputan ?? ''
    ).trim();
    const catatan =
      body.catatan !== undefined
        ? String(body.catatan || '').trim()
        : String(existing.catatan || '');

    const hasFotoPengirimanField =
      body.foto_pengiriman !== undefined ||
      body.fotoPengiriman !== undefined ||
      body.dokPengiriman !== undefined;
    const hasFotoPenjemputanField =
      body.foto_penjemputan !== undefined ||
      body.fotoPenjemputan !== undefined ||
      body.dokPenjemputan !== undefined;

    const fotoPengiriman = hasFotoPengirimanField
      ? sanitizeMysqlImageUrl(body.foto_pengiriman ?? body.fotoPengiriman ?? body.dokPengiriman ?? '')
      : String(existing.dokPengiriman || '');
    const fotoPenjemputan = hasFotoPenjemputanField
      ? sanitizeMysqlImageUrl(body.foto_penjemputan ?? body.fotoPenjemputan ?? body.dokPenjemputan ?? '')
      : String(existing.dokPenjemputan || '');

    if (!tanggal || !sekolah || !distributor) {
      res.status(400).json({
        success: false,
        message: 'Tanggal, Distributor / Driver, dan Nama Sekolah / Instansi wajib diisi.',
      });
      return;
    }

    const updated: DistributionReport = {
      ...existing,
      id: String(existing.id || id),
      tanggal,
      driverId: String(body.driverId ?? existing.driverId ?? ''),
      driverNama: distributor,
      driverFoto: String(body.driverFoto ?? existing.driverFoto ?? ''),
      driverKendaraan: driverKendaraan || distributor,
      instansiId: String(body.instansiId ?? existing.instansiId ?? ''),
      namaInstansi: sekolah,
      jumlahPenerimaManfaat: porsi,
      jamPengiriman: jamKirim,
      jamPenjemputan: jamJemput,
      dokPengiriman: fotoPengiriman,
      dokPenjemputan: fotoPenjemputan,
      catatan,
      status: body.status || existing.status || 'Selesai',
      updatedAt: new Date().toISOString(),
    };

    if (index >= 0) {
      dbStore.distributionReports[index] = updated;
    } else {
      dbStore.distributionReports.unshift(updated);
    }

    let mysqlSaved = false;
    if (isMysqlConfigured()) {
      mysqlSaved = await mysqlLaporanDistribusi.upsert({
        ...updated,
        distributor,
        armada: distributor,
        sekolah,
        porsi,
        jam_kirim: jamKirim,
        jam_jemput: jamJemput,
        foto_pengiriman: fotoPengiriman,
        foto_penjemputan: fotoPenjemputan,
      });
    }
    await syncSaveDoc('distributionReports', updated.id, updated);
    await syncSaveDoc('distribution_reports', updated.id, updated);

    const actorLabel = req.distribusiOfficer
      ? `${req.distribusiOfficer.nama} (${req.distribusiOfficer.idPetugas})`
      : String(req.user?.nama || req.user?.username || 'Admin Penuh');

    dbStore.addLog(
      'DISTRIBUSI',
      actorLabel,
      'Laporan Distribusi',
      'Edit Laporan Distribusi',
      `Update laporan ID ${updated.id} (${sekolah}) oleh ${actorLabel}`,
      req.ip
    );

    res.json({
      success: true,
      status: 'success',
      mysqlSaved,
      message: 'Laporan distribusi berhasil diperbarui.',
      data: updated,
    });
  } catch (err: any) {
    console.error('[Distribusi] Gagal memperbarui laporan distribusi:', err);
    res.status(500).json({
      success: false,
      message: err?.message || 'Gagal memperbarui laporan distribusi.',
    });
  }
}

async function handleDeleteReport(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const index = dbStore.distributionReports.findIndex(r => r.id === id);
  const deletedFromMysql = isMysqlConfigured() ? await mysqlLaporanDistribusi.delete(id) : false;

  if (index === -1 && !deletedFromMysql) {
    res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    return;
  }

  const deletedReport = index >= 0 ? dbStore.distributionReports.splice(index, 1)[0] : ({ id } as DistributionReport);
  await syncDeleteDoc('distributionReports', id);
  await syncDeleteDoc('distribution_reports', id);

  dbStore.addLog('DISTRIBUSI', 'Petugas Distribusi', 'Laporan Distribusi', 'Hapus Laporan Distribusi', `Menghapus laporan ${deletedReport.id}`, req.ip);

  res.json({ success: true, message: 'Laporan distribusi berhasil dihapus', data: deletedReport });
}

// Legacy /api/v1/distribusi/reports routes (dilindungi gerbang ID Petugas / sesi admin)
router.get('/reports', requireDistribusiAccess, handleListReports);
router.post('/reports', requireDistribusiAccess, handleCreateReport);
router.put('/reports/:id', requireDistribusiAccess, handleUpdateReport);
router.delete('/reports/:id', requireAuth, handleDeleteReport);

// Direct /api/laporan-distribusi routes (dilindungi gerbang ID Petugas / sesi admin)
laporanDistribusiRouter.post('/auth', handleDistribusiAuth);
laporanDistribusiRouter.get('/', requireDistribusiAccess, handleListReports);
laporanDistribusiRouter.post('/', requireDistribusiAccess, handleCreateReport);
laporanDistribusiRouter.put('/:id', requireDistribusiAccess, handleUpdateReport);
laporanDistribusiRouter.delete('/:id', requireAuth, handleDeleteReport);

export default router;
