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
import { AbsensiWajahRecord, AbsensiWajahRekapItem, AbsensiWajahRekapScanPoint } from '../../src/types';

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
    const todayIzinRec = todayScans.find((s) => s.jenisAbsen === 'IZIN') || null;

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
          todayIzin: Boolean(todayIzinRec),
          todayIzinTime: todayIzinRec?.jamAbsen || null,
          todayIzinKategori: todayIzinRec?.kategoriIzin || null,
          todayIzinKeterangan: todayIzinRec?.keteranganIzin || null,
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

function toScanPoint(rec: AbsensiWajahRecord): AbsensiWajahRekapScanPoint {
  return {
    id: rec.id,
    tanggal: rec.tanggal,
    jamAbsen: rec.jamAbsen,
    fotoWajah: rec.fotoWajah,
    fotoBukti: rec.fotoBukti || null,
    kategoriIzin: rec.kategoriIzin || null,
    keteranganIzin: rec.keteranganIzin || null,
    latitude: rec.latitude,
    longitude: rec.longitude,
    jarakMeter: rec.jarakMeter,
    statusLokasi: rec.statusLokasi,
  };
}

function computeDurasiKerja(
  masuk: AbsensiWajahRekapScanPoint | null,
  pulang: AbsensiWajahRekapScanPoint | null
): string {
  if (!masuk || !pulang) return '-';
  try {
    const normTime = (t: string) => {
      const parts = String(t || '').trim().split(':');
      const hh = (parts[0] || '00').padStart(2, '0');
      const mm = (parts[1] || '00').padStart(2, '0');
      const ss = (parts[2] || '00').padStart(2, '0');
      return `${hh}:${mm}:${ss}`;
    };
    const startMs = Date.parse(`${masuk.tanggal}T${normTime(masuk.jamAbsen)}Z`);
    const endMs = Date.parse(`${pulang.tanggal}T${normTime(pulang.jamAbsen)}Z`);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return '-';
    const totalMinutes = Math.round((endMs - startMs) / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return hours > 0 ? `${hours}j ${mins}m` : `${mins}m`;
  } catch {
    return '-';
  }
}

async function getMergedAbsensiWajahList(filters?: {
  tanggal?: string;
  dates?: string[];
  jenisAbsen?: string;
  search?: string;
}): Promise<AbsensiWajahRecord[]> {
  const byId = new Map<string, AbsensiWajahRecord>();
  const dateSet =
    Array.isArray(filters?.dates) && filters.dates.length > 0
      ? new Set(filters.dates.map((d) => String(d || '').trim()).filter(Boolean))
      : null;

  for (const rec of dbStore.getAbsensiWajahList({
    tanggal: dateSet ? undefined : filters?.tanggal,
    jenisAbsen: filters?.jenisAbsen,
    search: filters?.search,
  })) {
    if (dateSet && !dateSet.has(rec.tanggal)) continue;
    byId.set(rec.id, rec);
  }

  try {
    const mysqlRows = await mysqlAbsensiPetugas.list(filters);
    if (Array.isArray(mysqlRows) && mysqlRows.length > 0) {
      dbStore.mergeAbsensiWajahRecords(mysqlRows);
      for (const rec of mysqlRows) {
        byId.set(rec.id, rec);
      }
    }
  } catch {
    // Keep dbStore records on MySQL unavailability
  }

  return Array.from(byId.values()).sort((a, b) => {
    const tCmp = String(b.tanggal).localeCompare(String(a.tanggal));
    if (tCmp !== 0) return tCmp;
    return String(b.jamAbsen).localeCompare(String(a.jamAbsen));
  });
}

function buildPairedRekapItems(
  allScans: AbsensiWajahRecord[],
  options: { targetTanggal?: string; search?: string }
): AbsensiWajahRekapItem[] {
  const petugasList = dbStore.getPetugasList();
  const petugasByCode = new Map(
    petugasList.filter((p) => p.idPetugas).map((p) => [p.idPetugas!.trim().toUpperCase(), p])
  );
  const petugasByNama = new Map(
    petugasList.filter((p) => p.nama).map((p) => [p.nama.trim().toLowerCase(), p])
  );

  const resolveOfficer = (rec: AbsensiWajahRecord) => {
    const codeUpper = String(rec.idPetugas || '').trim().toUpperCase();
    const nameLower = String(rec.namaPetugas || '').trim().toLowerCase();
    const matched =
      (codeUpper ? petugasByCode.get(codeUpper) : undefined) ||
      (nameLower ? petugasByNama.get(nameLower) : undefined);
    const groupKey = matched
      ? `PTG:${matched.id}`
      : codeUpper
      ? `CODE:${codeUpper}`
      : `NAME:${nameLower}`;
    return {
      groupKey,
      idPetugas: codeUpper || matched?.idPetugas || '-',
      nomorPetugas: matched?.nomor || '-',
      namaPetugas: matched?.nama || rec.namaPetugas,
      jabatan: matched?.jabatan || rec.jabatan || 'Staf Operasional',
    };
  };

  const rekapRows: AbsensiWajahRekapItem[] = [];

  if (options.targetTanggal) {
    const tanggal = options.targetTanggal;
    const priorDates = new Set([
      shiftDateString(tanggal, -3),
      shiftDateString(tanggal, -2),
      shiftDateString(tanggal, -1),
    ]);

    const priorScans = allScans
      .filter((r) => priorDates.has(r.tanggal))
      .sort((a, b) => `${a.tanggal}T${a.jamAbsen}`.localeCompare(`${b.tanggal}T${b.jamAbsen}`));

    const openCarryOverByGroup = new Map<string, AbsensiWajahRecord | null>();
    for (const rec of priorScans) {
      if (rec.jenisAbsen === 'IZIN') continue;
      const info = resolveOfficer(rec);
      if (rec.jenisAbsen === 'PULANG') {
        openCarryOverByGroup.set(info.groupKey, null);
      } else if (rec.jenisAbsen === 'MASUK') {
        openCarryOverByGroup.set(info.groupKey, rec);
      }
    }

    const todayScans = allScans
      .filter((r) => r.tanggal === tanggal)
      .sort((a, b) => `${a.tanggal}T${a.jamAbsen}`.localeCompare(`${b.tanggal}T${b.jamAbsen}`));

    const groupedToday = new Map<
      string,
      {
        idPetugas: string;
        nomorPetugas: string;
        namaPetugas: string;
        jabatan: string;
        masuk: AbsensiWajahRecord | null;
        pulang: AbsensiWajahRecord | null;
        izin: AbsensiWajahRecord | null;
      }
    >();

    for (const rec of todayScans) {
      const info = resolveOfficer(rec);
      let entry = groupedToday.get(info.groupKey);
      if (!entry) {
        entry = {
          idPetugas: info.idPetugas,
          nomorPetugas: info.nomorPetugas,
          namaPetugas: info.namaPetugas,
          jabatan: info.jabatan,
          masuk: null,
          pulang: null,
          izin: null,
        };
        groupedToday.set(info.groupKey, entry);
      }
      if (rec.jenisAbsen === 'IZIN') {
        entry.izin = rec;
      } else if (rec.jenisAbsen === 'PULANG') {
        entry.pulang = rec;
      } else if (!entry.masuk) {
        entry.masuk = rec;
      }
    }

    for (const [groupKey, entry] of groupedToday.entries()) {
      const carryOverMasuk = !entry.masuk && entry.pulang ? openCarryOverByGroup.get(groupKey) || null : null;
      const effectiveMasuk = entry.masuk || carryOverMasuk;
      const masukPoint = effectiveMasuk ? toScanPoint(effectiveMasuk) : null;
      const pulangPoint = entry.pulang ? toScanPoint(entry.pulang) : null;
      const izinPoint = entry.izin ? toScanPoint(entry.izin) : null;
      const statusKelengkapan: AbsensiWajahRekapItem['statusKelengkapan'] =
        masukPoint && pulangPoint
          ? 'Lengkap'
          : masukPoint
          ? 'Belum Pulang'
          : pulangPoint
          ? 'Pulang Saja'
          : 'Izin';

      rekapRows.push({
        key: `${groupKey}:${tanggal}`,
        idPetugas: entry.idPetugas,
        nomorPetugas: entry.nomorPetugas,
        namaPetugas: entry.namaPetugas,
        jabatan: entry.jabatan,
        tanggal,
        masuk: masukPoint,
        pulang: pulangPoint,
        izin: izinPoint,
        isCarryOver: Boolean(carryOverMasuk),
        durasiKerja: computeDurasiKerja(masukPoint, pulangPoint),
        statusKelengkapan,
      });
    }
  } else {
    // All dates mode: pair chronological MASUK -> PULANG sessions per officer, plus standalone IZIN entries
    const chronological = [...allScans].sort((a, b) =>
      `${a.tanggal}T${a.jamAbsen}`.localeCompare(`${b.tanggal}T${b.jamAbsen}`)
    );
    const openSessionByGroup = new Map<string, AbsensiWajahRekapItem>();

    for (const rec of chronological) {
      const info = resolveOfficer(rec);
      if (rec.jenisAbsen === 'IZIN') {
        const izinPoint = toScanPoint(rec);
        rekapRows.push({
          key: `${info.groupKey}:${rec.tanggal}:${rec.id}`,
          idPetugas: info.idPetugas,
          nomorPetugas: info.nomorPetugas,
          namaPetugas: info.namaPetugas,
          jabatan: info.jabatan,
          tanggal: rec.tanggal,
          masuk: null,
          pulang: null,
          izin: izinPoint,
          isCarryOver: false,
          durasiKerja: '-',
          statusKelengkapan: 'Izin',
        });
      } else if (rec.jenisAbsen === 'MASUK') {
        const prevOpen = openSessionByGroup.get(info.groupKey);
        if (prevOpen && prevOpen.masuk && prevOpen.masuk.tanggal === rec.tanggal) {
          continue;
        }
        const masukPoint = toScanPoint(rec);
        const row: AbsensiWajahRekapItem = {
          key: `${info.groupKey}:${rec.tanggal}:${rec.id}`,
          idPetugas: info.idPetugas,
          nomorPetugas: info.nomorPetugas,
          namaPetugas: info.namaPetugas,
          jabatan: info.jabatan,
          tanggal: rec.tanggal,
          masuk: masukPoint,
          pulang: null,
          izin: null,
          isCarryOver: false,
          durasiKerja: '-',
          statusKelengkapan: 'Belum Pulang',
        };
        rekapRows.push(row);
        openSessionByGroup.set(info.groupKey, row);
      } else {
        const pulangPoint = toScanPoint(rec);
        const openRow = openSessionByGroup.get(info.groupKey);
        if (openRow && !openRow.pulang) {
          openRow.pulang = pulangPoint;
          openRow.tanggal = rec.tanggal;
          openRow.isCarryOver = Boolean(openRow.masuk && openRow.masuk.tanggal < rec.tanggal);
          openRow.durasiKerja = computeDurasiKerja(openRow.masuk, pulangPoint);
          openRow.statusKelengkapan = 'Lengkap';
          openSessionByGroup.delete(info.groupKey);
        } else {
          rekapRows.push({
            key: `${info.groupKey}:${rec.tanggal}:${rec.id}`,
            idPetugas: info.idPetugas,
            nomorPetugas: info.nomorPetugas,
            namaPetugas: info.namaPetugas,
            jabatan: info.jabatan,
            tanggal: rec.tanggal,
            masuk: null,
            pulang: pulangPoint,
            izin: null,
            isCarryOver: false,
            durasiKerja: '-',
            statusKelengkapan: 'Pulang Saja',
          });
        }
      }
    }
  }

  const searchLower = options.search?.trim().toLowerCase() || '';
  const filtered = searchLower
    ? rekapRows.filter(
        (r) =>
          r.namaPetugas.toLowerCase().includes(searchLower) ||
          r.idPetugas.toLowerCase().includes(searchLower) ||
          r.jabatan.toLowerCase().includes(searchLower) ||
          r.nomorPetugas.toLowerCase().includes(searchLower) ||
          String(r.izin?.keteranganIzin || '').toLowerCase().includes(searchLower) ||
          String(r.izin?.kategoriIzin || '').toLowerCase().includes(searchLower)
      )
    : rekapRows;

  return filtered.sort((a, b) => {
    const tCmp = String(b.tanggal).localeCompare(String(a.tanggal));
    if (tCmp !== 0) return tCmp;
    const aTime = a.pulang?.jamAbsen || a.masuk?.jamAbsen || a.izin?.jamAbsen || '';
    const bTime = b.pulang?.jamAbsen || b.masuk?.jamAbsen || b.izin?.jamAbsen || '';
    return String(bTime).localeCompare(String(aTime));
  });
}

/**
 * GET /api/absensi-petugas
 * Admin endpoint to list face + GPS attendance records.
 */
absensiPetugasRouter.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal.trim() : undefined;
    const jenisAbsen = typeof req.query.jenisAbsen === 'string' ? req.query.jenisAbsen.trim() : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    const list = await getMergedAbsensiWajahList({ tanggal, jenisAbsen, search });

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
 * GET /api/absensi-petugas/rekap
 * Admin endpoint to retrieve paired MASUK & PULANG face + GPS attendance recap per officer.
 */
absensiPetugasRouter.get('/rekap', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const showAll = req.query.all === 'true' || req.query.all === '1';
    const rawTanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal.trim() : '';
    const targetTanggal = showAll ? undefined : rawTanggal || getWibDateStr();
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

    const queryDates = targetTanggal
      ? [
          targetTanggal,
          shiftDateString(targetTanggal, -1),
          shiftDateString(targetTanggal, -2),
          shiftDateString(targetTanggal, -3),
        ]
      : undefined;

    const allScans = await getMergedAbsensiWajahList(queryDates ? { dates: queryDates } : undefined);
    const paired = buildPairedRekapItems(allScans, { targetTanggal, search });

    return res.json({
      success: true,
      tanggal: targetTanggal || 'ALL',
      total: paired.length,
      data: paired,
    });
  } catch (error: any) {
    console.error('Error fetching rekap absensi gps:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal menyusun rekap absensi GPS scan wajah masuk dan pulang.',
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
    const jenisAbsen: 'MASUK' | 'PULANG' | 'IZIN' =
      jenisRaw === 'PULANG' ? 'PULANG' : jenisRaw === 'IZIN' ? 'IZIN' : 'MASUK';
    const rawFoto = String(req.body?.foto_wajah ?? req.body?.fotoWajah ?? '').trim();
    const rawLat = req.body?.latitude;
    const rawLng = req.body?.longitude;
    const hasCoordsInput =
      rawLat !== undefined &&
      rawLat !== null &&
      rawLat !== '' &&
      rawLng !== undefined &&
      rawLng !== null &&
      rawLng !== '';
    const latitude = hasCoordsInput ? Number(rawLat) : NaN;
    const longitude = hasCoordsInput ? Number(rawLng) : NaN;

    if (!isValidPetugasCode(idPetugas)) {
      return res.status(400).json({
        success: false,
        message: 'ID Petugas tidak valid. Masukkan 4 karakter (2 huruf + 2 angka).',
      });
    }

    // Lookup officer upfront for all attendance modes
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
        message: `Petugas berstatus ${matched.status} dan tidak diizinkan melakukan pencatatan absensi/izin.`,
      });
    }

    const now = new Date();
    const wibDateStr = getWibDateStr(now);
    const wibTimeStr = getWibTimeStr(now);
    const targetLokasi = await resolveLokasiSppgServer();
    const maxRadius = Math.max(5, Number(targetLokasi.radiusMeter) || 15);
    const hasValidCoords =
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180;

    // MODE IZIN: Dapat diinput dari lokasi mana pun tanpa blokir radius 15m maupun scan wajah wajib
    if (jenisAbsen === 'IZIN') {
      const rawKat = String(req.body?.kategori_izin ?? req.body?.kategoriIzin ?? 'IZIN')
        .trim()
        .toUpperCase();
      const kategoriIzin: 'SAKIT' | 'IZIN' | 'LAINNYA' =
        rawKat === 'SAKIT' ? 'SAKIT' : rawKat === 'LAINNYA' ? 'LAINNYA' : 'IZIN';
      const keteranganIzin = String(req.body?.keterangan_izin ?? req.body?.keteranganIzin ?? '')
        .trim()
        .slice(0, 500);
      const rawTanggalIzin = String(
        req.body?.tanggal_izin ?? req.body?.tanggalIzin ?? req.body?.tanggal ?? wibDateStr
      ).trim();
      const targetTanggal = rawTanggalIzin || wibDateStr;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetTanggal)) {
        return res.status(400).json({
          success: false,
          message: 'Format tanggal izin tidak valid (gunakan YYYY-MM-DD).',
        });
      }

      if (!keteranganIzin || keteranganIzin.length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Alasan atau keterangan izin wajib diisi minimal 3 karakter.',
        });
      }

      const rawFotoBukti = String(req.body?.foto_bukti ?? req.body?.fotoBukti ?? '').trim();
      let safeFotoBukti: string | null = null;
      if (rawFotoBukti) {
        if (!rawFotoBukti.startsWith('data:image/')) {
          return res.status(400).json({
            success: false,
            message: 'Format file bukti pendukung harus berupa gambar (JPG/PNG/WebP).',
          });
        }
        const cleanedBukti = sanitizeMysqlImageUrl(rawFotoBukti);
        if (!cleanedBukti) {
          return res.status(400).json({
            success: false,
            message: 'Ukuran gambar bukti pendukung terlalu besar atau format tidak didukung.',
          });
        }
        safeFotoBukti = cleanedBukti;
      }

      const existingTargetScans = await getOfficerScansAcrossDates(matched.idPetugas, [targetTanggal]);
      const alreadyIzinOnDate = existingTargetScans.some(
        (s) => s.tanggal === targetTanggal && s.jenisAbsen === 'IZIN'
      );
      if (alreadyIzinOnDate) {
        return res.status(409).json({
          success: false,
          message: `Pengajuan izin atas nama ${matched.nama} untuk tanggal ${targetTanggal} sudah tercatat sebelumnya.`,
        });
      }

      let jarakMeter = 0;
      let finalLat = 0;
      let finalLng = 0;
      let statusLokasi = 'Tanpa Koordinat GPS (Input Izin)';

      if (hasValidCoords) {
        finalLat = Number(latitude.toFixed(7));
        finalLng = Number(longitude.toFixed(7));
        jarakMeter = calculateHaversineDistanceMeters(
          finalLat,
          finalLng,
          targetLokasi.latitude,
          targetLokasi.longitude
        );
        statusLokasi =
          jarakMeter <= maxRadius
            ? `Dalam Area SPPG (Input Izin ${jarakMeter.toFixed(1)}m)`
            : `Luar Area SPPG (Input Izin ${jarakMeter.toFixed(1)}m)`;
      }

      const safeOptionalWajah = rawFoto && rawFoto.startsWith('data:image/')
        ? sanitizeMysqlImageUrl(rawFoto) || ''
        : '';

      const record: AbsensiWajahRecord = {
        id: `ABI-${targetTanggal.replace(/-/g, '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        idPetugas: matched.idPetugas,
        namaPetugas: matched.nama,
        jabatan: matched.jabatan,
        tanggal: targetTanggal,
        jamAbsen: wibTimeStr,
        jenisAbsen: 'IZIN',
        kategoriIzin,
        keteranganIzin,
        fotoWajah: safeOptionalWajah,
        fotoBukti: safeFotoBukti,
        latitude: finalLat,
        longitude: finalLng,
        jarakMeter,
        statusLokasi,
        createdAt: now.toISOString(),
      };

      await mysqlAbsensiPetugas.insert(record).catch(() => false);
      dbStore.saveAbsensiWajahRecord(record);
      await syncSaveDocNow('absensiPetugasRecords', record.id, record, { name: matched.nama });
      saveSnapshotToDiskNow();

      const katLabel =
        kategoriIzin === 'SAKIT' ? 'Sakit' : kategoriIzin === 'LAINNYA' ? 'Keperluan Lainnya' : 'Izin';

      return res.status(201).json({
        success: true,
        message: `Pengajuan ${katLabel} atas nama ${matched.nama} untuk tanggal ${targetTanggal} berhasil dikirim dan tercatat di Rekap Absensi Admin.`,
        data: {
          id: record.id,
          idPetugas: record.idPetugas,
          namaPetugas: record.namaPetugas,
          jabatan: record.jabatan,
          tanggal: record.tanggal,
          jamAbsen: record.jamAbsen,
          jenisAbsen: record.jenisAbsen,
          kategoriIzin: record.kategoriIzin,
          keteranganIzin: record.keteranganIzin,
          jarakMeter: record.jarakMeter,
          statusLokasi: record.statusLokasi,
          hasFotoBukti: Boolean(safeFotoBukti),
          completedAttendanceSaved: false,
        },
      });
    }

    // MODE MASUK / PULANG: Wajib scan wajah kamera depan + validasi GPS ketat <= radius SPPG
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

    if (!hasValidCoords) {
      return res.status(400).json({
        success: false,
        message: 'Koordinat GPS perangkat tidak valid. Aktifkan GPS akurasi tinggi dan coba lagi.',
      });
    }

    // Server-side authoritative Haversine radius validation (<= 15m)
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

    const prev1 = shiftDateString(wibDateStr, -1);
    const prev2 = shiftDateString(wibDateStr, -2);
    const prev3 = shiftDateString(wibDateStr, -3);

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
