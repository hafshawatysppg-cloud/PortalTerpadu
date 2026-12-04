import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import {
  calculateHaversineDistanceMeters,
  isValidPetugasCode,
  mysqlAbsensiPetugas,
  mysqlDaftarPetugas,
  mysqlLokasiSppg,
  sanitizeMysqlImageUrl,
} from '../db';
import { dbStore } from '../services/store';
import { syncDeleteDocNow, syncSaveDocNow, syncSaveBatchNow, saveSnapshotToDiskNow } from '../services/syncService';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { AbsensiWajahRecord } from '../../src/types';

function getWibDateStr(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function getWibTimeStr(now = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);
}

function shiftDateString(dateStr: string, deltaDays: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
  const utc = Date.UTC(parts[0], parts[1] - 1, parts[2]) + deltaDays * 86_400_000;
  const d = new Date(utc);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

async function getOfficerScansAcrossDates(
  idPetugas: string,
  dates: string[]
): Promise<AbsensiWajahRecord[]> {
  const codeUpper = idPetugas.trim().toUpperCase();
  const dateSet = new Set(dates);
  const byId = new Map<string, AbsensiWajahRecord>();

  for (const r of dbStore.getAbsensiWajahList({})) {
    if (String(r.idPetugas || '').trim().toUpperCase() === codeUpper && dateSet.has(r.tanggal)) {
      byId.set(r.id, r);
    }
  }

  try {
    const mysqlRows = await mysqlAbsensiPetugas.list({ dates, search: codeUpper });
    if (Array.isArray(mysqlRows)) {
      dbStore.mergeAbsensiWajahRecords(mysqlRows);
      for (const r of mysqlRows) {
        if (String(r.idPetugas || '').trim().toUpperCase() === codeUpper && dateSet.has(r.tanggal)) {
          byId.set(r.id, r);
        }
      }
    }
  } catch {
    // Fallback to memory store records
  }

  return Array.from(byId.values());
}

const ALLOWED_ADMIN_ROLES = new Set([
  'Admin Penuh',
  'Super Admin',
  'Admin',
  'Staff Kantor',
  'Kepala SPPG',
  'Supervisor',
  'Manager',
  'Operator',
]);

function hasAdminWritePermission(req: AuthRequest): boolean {
  const role = String(req.user?.role || '').trim();
  if (!role) return true;
  return ALLOWED_ADMIN_ROLES.has(role);
}

// Lightweight in-memory rate limiter per IP for public PIN verification & attendance submission
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkPublicRateLimit(keyPrefix: string, ip: string, maxRequests = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const key = `${keyPrefix}:${ip || 'unknown'}`;
  const existing = rateLimitBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

export async function resolveLokasiSppgServer() {
  try {
    const fromMysql = await mysqlLokasiSppg.get();
    if (fromMysql && Number.isFinite(fromMysql.latitude) && Number.isFinite(fromMysql.longitude)) {
      const normalized = {
        ...fromMysql,
        radiusMeter: Number(fromMysql.radiusMeter) || 15,
      };
      dbStore.saveLokasiSppg(normalized);
      return normalized;
    }
  } catch {
    // Fallback to in-memory store
  }
  return dbStore.getLokasiSppg();
}

export async function handleVerifyPetugasCode(req: Request, res: Response) {
  try {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!checkPublicRateLimit('verify-id', ip, 25, 60_000)) {
      return res.status(429).json({
        success: false,
        message: 'Terlalu banyak percobaan verifikasi ID. Silakan tunggu 1 menit.',
      });
    }

    const rawCode = String(req.body?.idPetugas ?? req.body?.id_petugas ?? '')
      .trim()
      .toUpperCase();

    if (!isValidPetugasCode(rawCode)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID Petugas harus 4 karakter (2 huruf kapital + 2 angka, contoh: HF42).',
      });
    }

    let matched = await mysqlDaftarPetugas.findByCode(rawCode).catch(() => null);
    if (!matched) {
      const fromStore = dbStore.findPetugasByCode(rawCode);
      if (fromStore) {
        matched = {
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

    if (!matched) {
      return res.status(404).json({
        success: false,
        message: 'ID Petugas tidak ditemukan. Periksa kembali kartu ID Anda.',
      });
    }

    if (matched.status !== 'Aktif') {
      return res.status(403).json({
        success: false,
        message: `ID Petugas ${rawCode} sedang berstatus ${matched.status} dan tidak dapat melakukan absensi.`,
      });
    }

    const todayWib = getWibDateStr();
    const prev1 = shiftDateString(todayWib, -1);
    const prev2 = shiftDateString(todayWib, -2);
    const prev3 = shiftDateString(todayWib, -3);
    const scans = await getOfficerScansAcrossDates(matched.idPetugas, [todayWib, prev1, prev2, prev3]);
    const todayScans = scans.filter((s) => s.tanggal === todayWib);
    const priorScans = scans
      .filter((s) => s.tanggal < todayWib)
      .sort((a, b) => `${a.tanggal}T${a.jamAbsen}`.localeCompare(`${b.tanggal}T${b.jamAbsen}`));

    const todayMasukRec = todayScans.find((s) => s.jenisAbsen === 'MASUK') || null;
    const todayPulangRec = todayScans.find((s) => s.jenisAbsen === 'PULANG') || null;

    let openPriorMasuk: AbsensiWajahRecord | null = null;
    for (const s of priorScans) {
      if (s.jenisAbsen === 'MASUK') {
        openPriorMasuk = s;
      } else if (s.jenisAbsen === 'PULANG') {
        openPriorMasuk = null;
      }
    }
    const hasCarryOverMasuk = !todayMasukRec && Boolean(openPriorMasuk);

    return res.json({
      success: true,
      data: {
        idPetugas: matched.idPetugas,
        nama: matched.nama,
        jabatan: matched.jabatan,
        status: matched.status,
        attendanceStatus: {
          tanggal: todayWib,
          todayMasuk: Boolean(todayMasukRec),
          todayMasukTime: todayMasukRec?.jamAbsen || null,
          todayPulang: Boolean(todayPulangRec),
          todayPulangTime: todayPulangRec?.jamAbsen || null,
          carryOverMasukDate: hasCarryOverMasuk ? openPriorMasuk?.tanggal || null : null,
          carryOverMasukTime: hasCarryOverMasuk ? openPriorMasuk?.jamAbsen || null : null,
          isCompletedToday: Boolean(todayPulangRec),
        },
      },
    });
  } catch (error: any) {
    console.error('Error verifying petugas code:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal memverifikasi ID Petugas.',
    });
  }
}

export async function handleGetLokasiSppg(_req: Request, res: Response) {
  try {
    const lokasi = await resolveLokasiSppgServer();
    return res.json({
      success: true,
      data: lokasi,
    });
  } catch (error: any) {
    console.error('Error fetching lokasi SPPG:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil pengaturan titik koordinat SPPG.',
    });
  }
}

export async function handleUpdateLokasiSppg(req: AuthRequest, res: Response) {
  try {
    if (!hasAdminWritePermission(req)) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki hak akses untuk mengubah titik koordinat SPPG.',
      });
    }

    const lat = Number(req.body?.latitude);
    const lng = Number(req.body?.longitude);
    const rawRadius = req.body?.radiusMeter ?? req.body?.radius_meter;
    const radiusMeter = rawRadius !== undefined ? Math.max(5, Math.min(500, Math.round(Number(rawRadius) || 15))) : 15;
    const namaLokasi = String(req.body?.namaLokasi ?? req.body?.nama_lokasi ?? 'SPPG Probolinggo Krejengan Temenggungan')
      .trim()
      .slice(0, 200);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({
        success: false,
        message: 'Koordinat Latitude atau Longitude tidak valid.',
      });
    }

    const updatedBy = String(req.user?.nama || req.user?.username || 'Admin SPPG').slice(0, 120);
    const saved = dbStore.saveLokasiSppg({
      namaLokasi,
      latitude: Number(lat.toFixed(7)),
      longitude: Number(lng.toFixed(7)),
      radiusMeter,
      updatedBy,
    });

    await mysqlLokasiSppg
      .upsert({
        namaLokasi: saved.namaLokasi,
        latitude: saved.latitude,
        longitude: saved.longitude,
        radiusMeter: saved.radiusMeter,
        updatedBy: saved.updatedBy,
      })
      .catch(() => false);

    await syncSaveDocNow('pengaturanLokasiSppg', 'settings', saved, { name: updatedBy });
    saveSnapshotToDiskNow();

    return res.json({
      success: true,
      message: `Titik pusat GPS SPPG berhasil dikunci (Radius maksimal ${saved.radiusMeter} meter).`,
      data: saved,
    });
  } catch (error: any) {
    console.error('Error updating lokasi SPPG:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menyimpan titik koordinat SPPG.',
    });
  }
}

export const lokasiSppgRouter = Router();
lokasiSppgRouter.get('/', handleGetLokasiSppg);
lokasiSppgRouter.put('/', requireAuth, handleUpdateLokasiSppg);

export const absensiPetugasRouter = Router();

/**
 * GET /api/absensi-petugas
 * Admin endpoint to list face + GPS attendance records.
 */
absensiPetugasRouter.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal.trim() : undefined;
    const jenisAbsen = typeof req.query.jenisAbsen === 'string' ? req.query.jenisAbsen.trim() : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    let list: AbsensiWajahRecord[] | null = null;
    try {
      list = await mysqlAbsensiPetugas.list({ tanggal, jenisAbsen, search });
    } catch {
      list = null;
    }

    if (!Array.isArray(list)) {
      list = dbStore.getAbsensiWajahList({ tanggal, jenisAbsen, search });
    }

    return res.json({
      success: true,
      total: list.length,
      data: list,
    });
  } catch (error: any) {
    console.error('Error fetching absensi petugas:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil riwayat absensi scan wajah.',
    });
  }
});

/**
 * POST /api/absensi-petugas
 * Public endpoint for field staff attendance (4-char PIN + front-camera JPEG + GPS <= 15m).
 */
absensiPetugasRouter.post('/', async (req: Request, res: Response) => {
  try {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!checkPublicRateLimit('submit-absensi', ip, 20, 60_000)) {
      return res.status(429).json({
        success: false,
        message: 'Terlalu banyak permintaan absensi dari perangkat ini. Silakan tunggu sebentar.',
      });
    }

    const idPetugas = String(req.body?.id_petugas ?? req.body?.idPetugas ?? '')
      .trim()
      .toUpperCase();
    const jenisRaw = String(req.body?.jenis_absen ?? req.body?.jenisAbsen ?? 'MASUK')
      .trim()
      .toUpperCase();
    const jenisAbsen: 'MASUK' | 'PULANG' = jenisRaw === 'PULANG' ? 'PULANG' : 'MASUK';
    const rawFoto = String(req.body?.foto_wajah ?? req.body?.fotoWajah ?? '').trim();
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);

    if (!isValidPetugasCode(idPetugas)) {
      return res.status(400).json({
        success: false,
        message: 'ID Petugas tidak valid. Masukkan 4 karakter (2 huruf + 2 angka).',
      });
    }

    if (!rawFoto || !rawFoto.startsWith('data:image/')) {
      return res.status(400).json({
        success: false,
        message: 'Foto wajah wajib diambil menggunakan kamera depan.',
      });
    }

    const safePhoto = sanitizeMysqlImageUrl(rawFoto);
    if (!safePhoto) {
      return res.status(400).json({
        success: false,
        message: 'Format foto wajah tidak didukung atau melebihi batas ukuran.',
      });
    }

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return res.status(400).json({
        success: false,
        message: 'Koordinat GPS perangkat tidak valid. Aktifkan GPS akurasi tinggi dan coba lagi.',
      });
    }

    // Lookup officer
    let matched = await mysqlDaftarPetugas.findByCode(idPetugas).catch(() => null);
    if (!matched) {
      const fromStore = dbStore.findPetugasByCode(idPetugas);
      if (fromStore) {
        matched = {
          id: fromStore.id,
          idPetugas: fromStore.idPetugas || idPetugas,
          nomor: fromStore.nomor,
          nama: fromStore.nama,
          jabatan: fromStore.jabatan,
          divisi: fromStore.divisi || '',
          status: fromStore.status,
        };
      }
    }

    if (!matched) {
      return res.status(404).json({
        success: false,
        message: 'ID Petugas tidak terdaftar pada sistem SPPG.',
      });
    }

    if (matched.status !== 'Aktif') {
      return res.status(403).json({
        success: false,
        message: `Petugas berstatus ${matched.status} dan tidak diizinkan melakukan absensi.`,
      });
    }

    // Server-side authoritative Haversine radius validation (<= 15m)
    const targetLokasi = await resolveLokasiSppgServer();
    const maxRadius = Math.max(5, Number(targetLokasi.radiusMeter) || 15);
    const jarakMeter = calculateHaversineDistanceMeters(
      latitude,
      longitude,
      targetLokasi.latitude,
      targetLokasi.longitude
    );

    if (jarakMeter > maxRadius) {
      return res.status(403).json({
        success: false,
        message: `Anda berada ${jarakMeter.toFixed(1)} meter dari titik lokasi SPPG (batas maksimal ${maxRadius} meter). Absensi ditolak.`,
        jarakMeter,
        radiusMeter: maxRadius,
      });
    }

    // Current Indonesia/WIB local date & time
    const now = new Date();
    const wibDateStr = getWibDateStr(now);
    const prev1 = shiftDateString(wibDateStr, -1);
    const prev2 = shiftDateString(wibDateStr, -2);
    const prev3 = shiftDateString(wibDateStr, -3);
    const wibTimeStr = getWibTimeStr(now);

    // Single-entry & completion enforcement per officer (supporting cross-midnight PULANG)
    const existingScans = await getOfficerScansAcrossDates(matched.idPetugas, [wibDateStr, prev1, prev2, prev3]);
    const todayScans = existingScans.filter((s) => s.tanggal === wibDateStr);
    const priorScans = existingScans
      .filter((s) => s.tanggal < wibDateStr)
      .sort((a, b) => `${a.tanggal}T${a.jamAbsen}`.localeCompare(`${b.tanggal}T${b.jamAbsen}`));

    const hasTodayMasuk = todayScans.some((s) => s.jenisAbsen === 'MASUK');
    const hasTodayPulang = todayScans.some((s) => s.jenisAbsen === 'PULANG');

    let openPriorMasuk: AbsensiWajahRecord | null = null;
    for (const s of priorScans) {
      if (s.jenisAbsen === 'MASUK') {
        openPriorMasuk = s;
      } else if (s.jenisAbsen === 'PULANG') {
        openPriorMasuk = null;
      }
    }
    const hasCarryOverMasuk = !hasTodayMasuk && Boolean(openPriorMasuk);

    if (jenisAbsen === 'MASUK') {
      if (hasTodayMasuk) {
        return res.status(409).json({
          success: false,
          message: `Petugas ${matched.nama} sudah melakukan presensi MASUK hari ini. Pengisian presensi MASUK hanya diizinkan 1 kali (tidak boleh double).`,
        });
      }
      if (hasTodayPulang) {
        return res.status(409).json({
          success: false,
          message: `Presensi petugas ${matched.nama} hari ini sudah selesai hingga PULANG.`,
        });
      }
    } else {
      if (hasTodayPulang) {
        return res.status(409).json({
          success: false,
          message: `Petugas ${matched.nama} sudah melakukan presensi PULANG hari ini. Pengisian presensi PULANG hanya diizinkan 1 kali (tidak boleh double).`,
        });
      }
      if (!hasTodayMasuk && !hasCarryOverMasuk) {
        return res.status(400).json({
          success: false,
          message: `Petugas ${matched.nama} belum memiliki presensi MASUK hari ini maupun presensi MASUK terbuka dari hari sebelumnya. Silakan lakukan presensi MASUK terlebih dahulu.`,
        });
      }
    }

    const record: AbsensiWajahRecord = {
      id: `ABW-${wibDateStr.replace(/-/g, '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      idPetugas: matched.idPetugas,
      namaPetugas: matched.nama,
      jabatan: matched.jabatan,
      tanggal: wibDateStr,
      jamAbsen: wibTimeStr,
      jenisAbsen,
      fotoWajah: safePhoto,
      latitude: Number(latitude.toFixed(7)),
      longitude: Number(longitude.toFixed(7)),
      jarakMeter,
      statusLokasi: `DALAM_RADIUS (${jarakMeter.toFixed(1)}m / <= ${maxRadius}m)`,
      createdAt: now.toISOString(),
    };

    await mysqlAbsensiPetugas.insert(record).catch(() => false);
    dbStore.saveAbsensiWajahRecord(record);
    await syncSaveDocNow('absensiPetugasRecords', record.id, record, { name: matched.nama });
    saveSnapshotToDiskNow();

    // Presensi PULANG muncul di Draf Rekap Absensi Harian pada tanggal PULANG (wibDateStr)
    // dan HANYA masuk ke Riwayat Absensi setelah Admin menekan tombol Simpan di menu Rekap Absensi Harian.
    const successMsg =
      jenisAbsen === 'PULANG'
        ? hasCarryOverMasuk && openPriorMasuk
          ? `Presensi PULANG atas nama ${matched.nama} selesai (${jarakMeter.toFixed(1)}m dari SPPG). Kehadiran lanjutan dari masuk ${openPriorMasuk.tanggal} dihitung pada tanggal pulang ${wibDateStr} di Draf Rekap Absensi Harian.`
          : `Presensi PULANG atas nama ${matched.nama} selesai (${jarakMeter.toFixed(1)}m dari SPPG) dan masuk ke Draf Rekap Absensi Harian (tersimpan ke Riwayat setelah Admin klik Simpan).`
        : `Presensi MASUK atas nama ${matched.nama} tercatat (${jarakMeter.toFixed(1)}m dari SPPG). Kehadiran akan dihitung pada tanggal Anda menyelesaikan presensi PULANG.`;

    return res.status(201).json({
      success: true,
      message: successMsg,
      data: {
        id: record.id,
        idPetugas: record.idPetugas,
        namaPetugas: record.namaPetugas,
        jabatan: record.jabatan,
        tanggal: record.tanggal,
        jamAbsen: record.jamAbsen,
        jenisAbsen: record.jenisAbsen,
        jarakMeter: record.jarakMeter,
        statusLokasi: record.statusLokasi,
        completedAttendanceSaved: false,
      },
    });
  } catch (error: any) {
    console.error('Error submitting face+GPS absensi:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menyimpan absensi petugas.',
    });
  }
});

/**
 * DELETE /api/absensi-petugas/:id
 * Admin endpoint to remove an attendance scan entry.
 */
absensiPetugasRouter.delete('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!hasAdminWritePermission(req)) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki hak akses untuk menghapus log absensi.',
      });
    }

    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      return res.status(400).json({ success: false, message: 'ID absensi tidak valid.' });
    }

    const deletedMysql = await mysqlAbsensiPetugas.delete(targetId).catch(() => false);
    const deletedLocal = dbStore.deleteAbsensiWajahRecord(targetId);

    if (!deletedMysql && !deletedLocal) {
      return res.status(404).json({
        success: false,
        message: 'Data log absensi tidak ditemukan.',
      });
    }

    await syncDeleteDocNow('absensiPetugasRecords', targetId);
    saveSnapshotToDiskNow();

    return res.json({
      success: true,
      message: 'Catatan absensi berhasil dihapus.',
    });
  } catch (error: any) {
    console.error('Error deleting absensi petugas:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus catatan absensi.',
    });
  }
});
