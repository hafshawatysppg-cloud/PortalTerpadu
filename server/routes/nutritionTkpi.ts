import { Router, Request, Response } from 'express';
import {
  DEFAULT_TKPI_SEED_ROWS,
  isMysqlConfigured,
  mysqlBahanTkpi,
  mysqlMasterMenu,
  mysqlSiklusMenu,
  sanitizeMysqlImageUrl,
} from '../db';
import { requireAuth } from '../middleware/auth';
import {
  syncSaveDoc,
  syncDeleteDoc,
  saveCollectionSnapshot,
} from '../services/syncService';
import { syncMasterMenuToOrganoleptik } from '../services/organoleptikSyncService';

// In-memory fallback stores for local development without MySQL
let tkpiMemoryStore = [...DEFAULT_TKPI_SEED_ROWS];
let masterMenuMemoryStore: Record<string, any>[] = [];
let siklusMenuMemoryStore: Record<string, any>[] = [];

function toSafeNumber(val: unknown, fallback = 0, min = 0, max = 10000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

// ============================================================================
// 1. /api/bahan-tkpi
// ============================================================================
export const bahanTkpiRouter = Router();

bahanTkpiRouter.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const kategori = typeof req.query.kategori === 'string' ? req.query.kategori : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;

    if (isMysqlConfigured()) {
      const rows = await mysqlBahanTkpi.list({ kategori, search });
      if (rows !== null) {
        res.json({ success: true, source: 'mysql', count: rows.length, data: rows });
        return;
      }
    }

    let list = [...tkpiMemoryStore];
    if (kategori && kategori !== 'Semua') {
      list = list.filter((i) => i.kategori === kategori);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((i) => i.namaBahan.toLowerCase().includes(q));
    }
    res.json({ success: true, source: 'memory', count: list.length, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memuat database bahan TKPI' });
  }
});

bahanTkpiRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const namaBahan = String(body.namaBahan || body.nama_bahan || '').trim();
    if (!namaBahan) {
      res.status(400).json({ success: false, message: 'Nama bahan TKPI wajib diisi' });
      return;
    }

    const allowedCategories = [
      'Karbohidrat',
      'Lauk Hewani',
      'Lauk Nabati',
      'Sayur',
      'Buah',
      'Bumbu & Minyak',
    ];
    const kategori = allowedCategories.includes(String(body.kategori))
      ? String(body.kategori)
      : 'Karbohidrat';

    const id = String(body.id || `tkpi-${Date.now()}`).slice(0, 64);
    const record = {
      id,
      namaBahan: namaBahan.slice(0, 255),
      kategori,
      bddPersen: toSafeNumber(body.bddPersen ?? body.bdd_persen, 100, 1, 100),
      energiKkal: toSafeNumber(body.energiKkal ?? body.energi_kkal, 0),
      proteinG: toSafeNumber(body.proteinG ?? body.protein_g, 0),
      lemakG: toSafeNumber(body.lemakG ?? body.lemak_g, 0),
      karbohidratG: toSafeNumber(body.karbohidratG ?? body.karbohidrat_g, 0),
      seratG: toSafeNumber(body.seratG ?? body.serat_g ?? body.serat, 0),
    };

    if (isMysqlConfigured()) {
      await mysqlBahanTkpi.upsert(record);
    }

    const idx = tkpiMemoryStore.findIndex((i) => i.id === id);
    if (idx >= 0) {
      tkpiMemoryStore[idx] = record;
    } else {
      tkpiMemoryStore.push(record);
    }

    res.status(201).json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan bahan TKPI' });
  }
});

bahanTkpiRouter.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ success: false, message: 'ID bahan tidak valid' });
      return;
    }
    const body = req.body || {};
    const namaBahan = String(body.namaBahan || body.nama_bahan || '').trim();
    if (!namaBahan) {
      res.status(400).json({ success: false, message: 'Nama bahan TKPI wajib diisi' });
      return;
    }

    const allowedCategories = [
      'Karbohidrat',
      'Lauk Hewani',
      'Lauk Nabati',
      'Sayur',
      'Buah',
      'Bumbu & Minyak',
    ];
    const kategori = allowedCategories.includes(String(body.kategori))
      ? String(body.kategori)
      : 'Karbohidrat';

    const record = {
      id: id.slice(0, 64),
      namaBahan: namaBahan.slice(0, 255),
      kategori,
      bddPersen: toSafeNumber(body.bddPersen ?? body.bdd_persen, 100, 1, 100),
      energiKkal: toSafeNumber(body.energiKkal ?? body.energi_kkal, 0),
      proteinG: toSafeNumber(body.proteinG ?? body.protein_g, 0),
      lemakG: toSafeNumber(body.lemakG ?? body.lemak_g, 0),
      karbohidratG: toSafeNumber(body.karbohidratG ?? body.karbohidrat_g, 0),
      seratG: toSafeNumber(body.seratG ?? body.serat_g ?? body.serat, 0),
    };

    if (isMysqlConfigured()) {
      await mysqlBahanTkpi.upsert(record);
    }

    const idx = tkpiMemoryStore.findIndex((i) => i.id === id);
    if (idx >= 0) {
      tkpiMemoryStore[idx] = record;
    } else {
      tkpiMemoryStore.push(record);
    }

    res.json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memperbarui bahan TKPI' });
  }
});

bahanTkpiRouter.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ success: false, message: 'ID bahan tidak valid' });
      return;
    }
    if (isMysqlConfigured()) {
      await mysqlBahanTkpi.delete(id);
    }
    tkpiMemoryStore = tkpiMemoryStore.filter((i) => i.id !== id);
    res.json({ success: true, message: 'Bahan TKPI berhasil dihapus' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus bahan TKPI' });
  }
});

// ============================================================================
// 2. /api/master-menu
// ============================================================================
export const masterMenuRouter = Router();

masterMenuRouter.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal : undefined;
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;

    if (isMysqlConfigured()) {
      const rows = await mysqlMasterMenu.list({ tanggal, startDate, endDate });
      if (rows !== null) {
        res.json({ success: true, source: 'mysql', count: rows.length, data: rows });
        return;
      }
    }

    res.json({
      success: true,
      source: 'memory',
      count: masterMenuMemoryStore.length,
      data: masterMenuMemoryStore,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memuat Master Menu' });
  }
});

masterMenuRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const tanggalPelaksanaan = String(
      body.tanggalPelaksanaan || body.tanggal_pelaksanaan || ''
    ).trim();
    if (!tanggalPelaksanaan) {
      res.status(400).json({ success: false, message: 'Tanggal pelaksanaan wajib diisi' });
      return;
    }

    const id = String(body.id || `MM-${tanggalPelaksanaan.replace(/[^0-9]/g, '')}-${Date.now()}`).slice(0, 64);
    const komponenBahan = Array.isArray(body.komponenBahan) ? body.komponenBahan : [];
    const totalGizi = body.totalGizi || {
      beratBersih: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.beratBersih) || 0), 0),
      energi: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.energi) || 0), 0),
      protein: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.protein) || 0), 0),
      lemak: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.lemak) || 0), 0),
      karbohidrat: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.karbohidrat) || 0), 0),
      serat: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.serat) || 0), 0),
    };

    const record = {
      id,
      tanggalPelaksanaan,
      menuItems: Array.isArray(body.menuItems) ? body.menuItems : [],
      sasaranAkg: String(body.sasaranAkg || 'SD 4-6'),
      komponenBahan,
      totalGizi,
    };

    if (isMysqlConfigured()) {
      await mysqlMasterMenu.upsert(record);
    }

    const idx = masterMenuMemoryStore.findIndex((m) => m.id === id);
    if (idx >= 0) {
      masterMenuMemoryStore[idx] = record;
    } else {
      masterMenuMemoryStore.unshift(record);
    }
    saveCollectionSnapshot('master_menus', masterMenuMemoryStore);
    await syncSaveDoc('master_menus', id, record);
    await syncMasterMenuToOrganoleptik(record);

    res.status(201).json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan Master Menu' });
  }
});

masterMenuRouter.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim().slice(0, 64);
    const body = req.body || {};
    const komponenBahan = Array.isArray(body.komponenBahan) ? body.komponenBahan : [];
    const totalGizi = body.totalGizi || {
      beratBersih: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.beratBersih) || 0), 0),
      energi: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.energi) || 0), 0),
      protein: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.protein) || 0), 0),
      lemak: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.lemak) || 0), 0),
      karbohidrat: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.karbohidrat) || 0), 0),
      serat: komponenBahan.reduce((a: number, r: any) => a + (Number(r?.serat) || 0), 0),
    };

    const record = {
      id,
      tanggalPelaksanaan: String(body.tanggalPelaksanaan || body.tanggal_pelaksanaan || ''),
      menuItems: Array.isArray(body.menuItems) ? body.menuItems : [],
      sasaranAkg: String(body.sasaranAkg || 'SD 4-6'),
      komponenBahan,
      totalGizi,
    };

    if (isMysqlConfigured()) {
      await mysqlMasterMenu.upsert(record);
    }
    const idx = masterMenuMemoryStore.findIndex((m) => m.id === id);
    if (idx >= 0) {
      masterMenuMemoryStore[idx] = record;
    } else {
      masterMenuMemoryStore.unshift(record);
    }
    saveCollectionSnapshot('master_menus', masterMenuMemoryStore);
    await syncSaveDoc('master_menus', id, record);
    await syncMasterMenuToOrganoleptik(record);

    res.json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memperbarui Master Menu' });
  }
});

masterMenuRouter.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (isMysqlConfigured()) {
      await mysqlMasterMenu.delete(id);
    }
    masterMenuMemoryStore = masterMenuMemoryStore.filter((m) => m.id !== id);
    await syncDeleteDoc('master_menus', id);
    res.json({ success: true, message: 'Master Menu berhasil dihapus' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus Master Menu' });
  }
});

// ============================================================================
// 3. /api/siklus-menu
// ============================================================================
export const siklusMenuRouter = Router();

siklusMenuRouter.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal : undefined;
    if (isMysqlConfigured()) {
      const rows = await mysqlSiklusMenu.list({ tanggal });
      if (rows !== null) {
        res.json({ success: true, source: 'mysql', count: rows.length, data: rows });
        return;
      }
    }
    const list = tanggal
      ? siklusMenuMemoryStore.filter((s) => s.tanggal === tanggal)
      : siklusMenuMemoryStore;
    res.json({ success: true, source: 'memory', count: list.length, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal membaca Siklus Menu' });
  }
});

siklusMenuRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const tanggal = String(body.tanggal || '').trim();
    if (!tanggal) {
      res.status(400).json({ success: false, message: 'Tanggal siklus menu wajib diisi' });
      return;
    }

    const imageUrl = sanitizeMysqlImageUrl(body.image_url ?? body.imageUrl ?? body.fotoUrl);
    const id = String(body.id || `SIKLUS-${tanggal.replace(/[^0-9]/g, '')}`).slice(0, 64);
    const porsiBesarArr = Array.isArray(body.porsiBesar) ? body.porsiBesar : [];
    const totalSerat =
      body.serat !== undefined
        ? Number(body.serat) || 0
        : porsiBesarArr.reduce((acc: number, row: any) => acc + (Number(row?.serat) || 0), 0);

    const record = {
      ...body,
      id,
      tanggal,
      sasaranKecil: String(body.sasaranKecil || 'SD 1-3'),
      sasaranBesar: String(body.sasaranBesar || 'SMP/SMA'),
      serat: Math.round(totalSerat * 10) / 10,
      imageUrl,
      image_url: imageUrl,
    };

    if (isMysqlConfigured()) {
      await mysqlSiklusMenu.upsert(record);
    }

    const idx = siklusMenuMemoryStore.findIndex((s) => s.tanggal === tanggal || s.id === id);
    if (idx >= 0) {
      siklusMenuMemoryStore[idx] = record;
    } else {
      siklusMenuMemoryStore.unshift(record);
    }
    await syncSaveDoc('siklus_menu', id, record);

    res.status(201).json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan Siklus Menu' });
  }
});

siklusMenuRouter.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim().slice(0, 64);
    const body = req.body || {};
    const imageUrl = sanitizeMysqlImageUrl(body.image_url ?? body.imageUrl ?? body.fotoUrl);
    const record = {
      ...body,
      id,
      tanggal: String(body.tanggal || id.replace('SIKLUS-', '')),
      sasaranKecil: String(body.sasaranKecil || 'SD 1-3'),
      sasaranBesar: String(body.sasaranBesar || 'SMP/SMA'),
      imageUrl,
      image_url: imageUrl,
    };
    if (isMysqlConfigured()) {
      await mysqlSiklusMenu.upsert(record);
    }
    const idx = siklusMenuMemoryStore.findIndex((s) => s.id === id);
    if (idx >= 0) {
      siklusMenuMemoryStore[idx] = record;
    } else {
      siklusMenuMemoryStore.unshift(record);
    }
    await syncSaveDoc('siklus_menu', id, record);
    res.json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memperbarui Siklus Menu' });
  }
});

siklusMenuRouter.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (isMysqlConfigured()) {
      await mysqlSiklusMenu.delete(id);
    }
    siklusMenuMemoryStore = siklusMenuMemoryStore.filter((s) => s.id !== id);
    await syncDeleteDoc('siklus_menu', id);
    res.json({ success: true, message: 'Siklus menu berhasil dihapus' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus Siklus Menu' });
  }
});
