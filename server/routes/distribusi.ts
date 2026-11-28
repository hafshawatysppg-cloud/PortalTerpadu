import { Router, Request, Response } from 'express';
import { dbStore } from '../services/store';
import { DriverStaff, DistributionReport } from '../../src/types';
import { syncSaveDoc, syncDeleteDoc } from '../services/syncService';
import { isMysqlConfigured, mysqlLaporanDistribusi } from '../db';
import { sendDistributionReportToFonnte } from '../services/fonnteService';
import { requireAuth } from '../middleware/auth';

const router = Router();
export const laporanDistribusiRouter = Router();

// --- DRIVERS ENDPOINTS ---

// GET /api/v1/distribusi/drivers
router.get('/drivers', (_req: Request, res: Response): void => {
  res.json({ success: true, data: dbStore.drivers });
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
  const index = dbStore.drivers.findIndex(d => d.id === id);

  if (index === -1) {
    res.status(404).json({ success: false, message: 'Driver tidak ditemukan.' });
    return;
  }

  dbStore.drivers[index] = {
    ...dbStore.drivers[index],
    ...req.body
  };

  await syncSaveDoc('drivers', id, dbStore.drivers[index]);
  dbStore.addLog('ADMIN', 'Operator Distribusi', 'Laporan Distribusi', 'Edit Driver', `Memperbarui data driver ${dbStore.drivers[index].nama}`, req.ip);

  res.json({ success: true, message: 'Driver berhasil diperbarui', data: dbStore.drivers[index] });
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
  const { tanggal, startDate, endDate, search } = req.query;

  let results = [...dbStore.distributionReports];
  if (isMysqlConfigured()) {
    try {
      const mysqlRows = await mysqlLaporanDistribusi.list();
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

  if (tanggal && typeof tanggal === 'string') {
    results = results.filter(r => r.tanggal === tanggal);
  }

  if (startDate && typeof startDate === 'string') {
    results = results.filter(r => r.tanggal >= startDate);
  }

  if (endDate && typeof endDate === 'string') {
    results = results.filter(r => r.tanggal <= endDate);
  }

  if (search && typeof search === 'string') {
    const q = search.toLowerCase();
    results = results.filter(r =>
      r.namaInstansi.toLowerCase().includes(q) ||
      r.driverNama.toLowerCase().includes(q) ||
      (r.catatan && r.catatan.toLowerCase().includes(q))
    );
  }

  results.sort((a, b) => new Date(b.createdAt || b.tanggal).getTime() - new Date(a.createdAt || a.tanggal).getTime());

  res.json({ success: true, data: results });
}

async function handleCreateReport(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body || {};
    const tanggal = String(body.tanggal || '').trim();
    const sekolah = String(body.sekolah || body.namaInstansi || '').trim();
    const driverNama = String(body.driverNama || body.armada || '').trim();
    const driverKendaraan = String(body.driverKendaraan || '').trim();
    const armada = String(
      body.armada || (driverKendaraan ? `${driverNama} - ${driverKendaraan}` : driverNama)
    ).trim();
    const porsi = Number(body.porsi ?? body.jumlahPenerimaManfaat) || 0;
    const jamKirim = String(body.jam_kirim || body.jamPengiriman || '08:00').trim();
    const jamJemput = String(body.jam_jemput || body.jamPenjemputan || '').trim();
    const fotoPengiriman = String(body.foto_pengiriman || body.fotoPengiriman || body.dokPengiriman || '').trim();
    const fotoPenjemputan = String(body.foto_penjemputan || body.fotoPenjemputan || body.dokPenjemputan || '').trim();
    const fotoKolase = String(body.foto_kolase || body.fotoKolase || '').trim();
    const catatan = String(body.catatan || '').trim();

    if (!tanggal || !sekolah || !armada) {
      res.status(400).json({
        status: 'error',
        success: false,
        message: 'Tanggal, Distributor/Armada, dan Nama Sekolah/Instansi wajib diisi.'
      });
      return;
    }

    // Step 1: Simpan terlebih dahulu ke database MySQL (laporan_distribusi_mysql) & ambil insertId
    let insertedMysqlId: string | null = null;
    if (isMysqlConfigured()) {
      insertedMysqlId = await mysqlLaporanDistribusi.insert({
        tanggal,
        armada,
        sekolah,
        porsi,
        jam_kirim: jamKirim,
        jam_jemput: jamJemput,
        catatan,
        foto_pengiriman: fotoPengiriman,
        foto_penjemputan: fotoPenjemputan,
        wa_status: 'Memproses WA...'
      });
    }

    const reportId =
      insertedMysqlId ||
      `DST-${tanggal.replace(/-/g, '')}-${String(dbStore.distributionReports.length + 1).padStart(3, '0')}`;

    const newReport: DistributionReport = {
      id: reportId,
      tanggal,
      driverId: String(body.driverId || 'DRV-GENERAL'),
      driverNama: driverNama || armada,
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
      waStatus: 'Memproses WA...',
      waReason: null,
      waSent: false,
      status: body.status || 'Selesai',
      createdBy: driverNama || armada || 'Petugas Distribusi',
      createdAt: new Date().toISOString()
    };

    // Step 2: Kirim 1 foto kolase + caption terformat ke API Fonnte
    const waResult = await sendDistributionReportToFonnte({
      tanggal,
      sekolah,
      porsi,
      armada,
      driverNama: driverNama || armada,
      jamKirim,
      jamJemput,
      catatan,
      fotoKolase,
      fotoPengiriman,
      fotoPenjemputan
    });

    newReport.waStatus = waResult.waStatus;
    newReport.waReason = waResult.waReason;
    newReport.waSent = waResult.sent;

    // Step 3: Update wa_status pada laporan_distribusi_mysql
    if (insertedMysqlId && isMysqlConfigured()) {
      await mysqlLaporanDistribusi.updateWaStatus(insertedMysqlId, waResult.waStatus).catch((err) => {
        console.warn('[MySQL] Gagal memperbarui wa_status:', err?.message || err);
      });
    }

    dbStore.distributionReports.unshift(newReport);
    await syncSaveDoc('distributionReports', newReport.id, newReport);
    await syncSaveDoc('distribution_reports', newReport.id, newReport);

    dbStore.addLog(
      'DISTRIBUSI',
      driverNama || armada || 'Petugas Distribusi',
      'Laporan Distribusi',
      'Tambah Laporan Distribusi',
      `Input laporan distribusi untuk ${sekolah} (${waResult.waStatus})`,
      req.ip
    );

    const parsedNumericId = insertedMysqlId && /^\d+$/.test(insertedMysqlId) ? Number(insertedMysqlId) : reportId;

    res.status(201).json({
      status: 'success',
      success: true,
      id: parsedNumericId,
      waStatus: waResult.sent,
      waReason: waResult.waReason,
      waStatusLabel: waResult.waStatus,
      waSent: waResult.sent,
      message: waResult.sent
        ? `Laporan distribusi ${sekolah} berhasil disimpan ke MySQL & foto kolase terkirim ke Grup WhatsApp!`
        : `Laporan distribusi ${sekolah} tersimpan ke database (${waResult.waStatus}).`,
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

async function handleUpdateReport(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const index = dbStore.distributionReports.findIndex(r => r.id === id);

  if (index === -1 && !isMysqlConfigured()) {
    res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    return;
  }

  const existing = index >= 0 ? dbStore.distributionReports[index] : ({ id } as DistributionReport);
  const updated = {
    ...existing,
    ...req.body,
    updatedAt: new Date().toISOString()
  };

  if (index >= 0) {
    dbStore.distributionReports[index] = updated;
  }

  if (isMysqlConfigured()) {
    await mysqlLaporanDistribusi.upsert(updated);
  }
  await syncSaveDoc('distributionReports', id, updated);
  await syncSaveDoc('distribution_reports', id, updated);

  dbStore.addLog('DISTRIBUSI', 'Petugas Distribusi', 'Laporan Distribusi', 'Edit Laporan Distribusi', `Update laporan ID ${id}`, req.ip);

  res.json({ success: true, message: 'Laporan distribusi berhasil diperbarui', data: updated });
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

// Legacy /api/v1/distribusi/reports routes
router.get('/reports', handleListReports);
router.post('/reports', requireAuth, handleCreateReport);
router.put('/reports/:id', requireAuth, handleUpdateReport);
router.delete('/reports/:id', requireAuth, handleDeleteReport);

// Direct /api/laporan-distribusi routes
laporanDistribusiRouter.get('/', handleListReports);
laporanDistribusiRouter.post('/', requireAuth, handleCreateReport);
laporanDistribusiRouter.put('/:id', requireAuth, handleUpdateReport);
laporanDistribusiRouter.delete('/:id', requireAuth, handleDeleteReport);

export default router;
