import { Router, Request, Response } from 'express';
import {
  createMysqlModuleRepo,
  isMysqlConfigured,
  mysqlPortalSettings,
  mysqlSuhuOmpreng,
} from '../db';
import { requireAuth } from '../middleware/auth';
import {
  getCollectionSnapshot,
  saveCollectionSnapshot,
  syncDeleteDoc,
  syncSaveDoc,
} from '../services/syncService';
import {
  markOrganoleptikDeleted,
  syncAllMasterMenusToOrganoleptikIfNeeded,
} from '../services/organoleptikSyncService';

function buildModuleCrudRouter(options: {
  tableName: string;
  fallbackCollection: string;
  idPrefix: string;
  label: string;
  onBeforeList?: () => Promise<void>;
  onAfterSave?: (record: Record<string, any>) => Promise<void>;
  onAfterDelete?: (id: string) => Promise<void>;
}) {
  const router = Router();
  const repo = createMysqlModuleRepo(options.tableName);

  router.get('/', async (req: Request, res: Response): Promise<void> => {
    try {
      if (options.onBeforeList) {
        await options.onBeforeList();
      }
      const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal : undefined;
      const kategori = typeof req.query.kategori === 'string' ? req.query.kategori : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;

      if (isMysqlConfigured()) {
        const rows = await repo.list({ tanggal, kategori, status, search });
        if (rows !== null) {
          res.json({ success: true, source: 'mysql', count: rows.length, data: rows });
          return;
        }
      }

      let list = getCollectionSnapshot(options.fallbackCollection) || [];
      if (tanggal) list = list.filter((i: any) => String(i?.tanggal || '') === tanggal);
      if (kategori) list = list.filter((i: any) => String(i?.kategori || i?.jenisPengukuran || '') === kategori);
      if (status) list = list.filter((i: any) => String(i?.status || '') === status);
      if (search) {
        const q = search.toLowerCase();
        list = list.filter((i: any) => JSON.stringify(i).toLowerCase().includes(q));
      }
      res.json({ success: true, source: 'cache', count: list.length, data: list });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || `Gagal memuat data ${options.label}`,
      });
    }
  });

  router.get('/:id', async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'ID tidak valid' });
        return;
      }

      if (isMysqlConfigured()) {
        const row = await repo.getById(id);
        if (row) {
          res.json({ success: true, source: 'mysql', data: row });
          return;
        }
      }

      const list = getCollectionSnapshot(options.fallbackCollection) || [];
      const found = list.find((item: any) => String(item?.id) === id);
      if (!found) {
        res.status(404).json({ success: false, message: `${options.label} tidak ditemukan` });
        return;
      }
      res.json({ success: true, source: 'cache', data: found });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || `Gagal membaca detail ${options.label}`,
      });
    }
  });

  router.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body || {};
      const now = new Date().toISOString();
      const id = String(body.id || `${options.idPrefix}-${Date.now()}`).slice(0, 128);
      const record = {
        ...body,
        id,
        createdAt: body.createdAt || now,
        updatedAt: now,
      };

      if (isMysqlConfigured()) {
        await repo.upsert(record);
      }

      const current = getCollectionSnapshot(options.fallbackCollection) || [];
      const idx = current.findIndex((item: any) => String(item?.id) === id);
      if (idx >= 0) {
        current[idx] = record;
      } else {
        current.unshift(record);
      }
      saveCollectionSnapshot(options.fallbackCollection, current);
      await syncSaveDoc(options.fallbackCollection, id, record);
      if (options.onAfterSave) {
        await options.onAfterSave(record);
      }

      res.status(201).json({ success: true, data: record });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || `Gagal menyimpan data ${options.label}`,
      });
    }
  });

  router.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id || '').trim().slice(0, 128);
      if (!id) {
        res.status(400).json({ success: false, message: 'ID tidak valid' });
        return;
      }
      const body = req.body || {};
      const record = {
        ...body,
        id,
        updatedAt: new Date().toISOString(),
      };

      if (isMysqlConfigured()) {
        await repo.upsert(record);
      }

      const current = getCollectionSnapshot(options.fallbackCollection) || [];
      const idx = current.findIndex((item: any) => String(item?.id) === id);
      if (idx >= 0) {
        current[idx] = { ...current[idx], ...record };
      } else {
        current.unshift(record);
      }
      saveCollectionSnapshot(options.fallbackCollection, current);
      await syncSaveDoc(options.fallbackCollection, id, record);
      if (options.onAfterSave) {
        await options.onAfterSave(record);
      }

      res.json({ success: true, data: record });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || `Gagal memperbarui data ${options.label}`,
      });
    }
  });

  router.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ success: false, message: 'ID tidak valid' });
        return;
      }

      if (isMysqlConfigured()) {
        await repo.delete(id);
      }

      const current = getCollectionSnapshot(options.fallbackCollection) || [];
      saveCollectionSnapshot(
        options.fallbackCollection,
        current.filter((item: any) => String(item?.id) !== id)
      );
      await syncDeleteDoc(options.fallbackCollection, id);
      if (options.onAfterDelete) {
        await options.onAfterDelete(id);
      }

      res.json({ success: true, message: `${options.label} berhasil dihapus` });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || `Gagal menghapus data ${options.label}`,
      });
    }
  });

  return router;
}

// ============================================================================
// MONITORING SUHU (/api/monitoring-suhu) - mirrors to suhu_ompreng_mysql too
// ============================================================================
export const monitoringSuhuRouter = Router();
const monitoringSuhuRepo = createMysqlModuleRepo('monitoring_suhu');

monitoringSuhuRouter.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const tanggal = typeof req.query.tanggal === 'string' ? req.query.tanggal : undefined;
    const jenisPengukuran =
      typeof req.query.jenisPengukuran === 'string' ? req.query.jenisPengukuran : undefined;

    if (isMysqlConfigured()) {
      const fromModule = await monitoringSuhuRepo.list({
        tanggal,
        kategori: jenisPengukuran,
      });
      const fromOmpreng = await mysqlSuhuOmpreng.list({ tanggal, jenisPengukuran });

      const mergedMap = new Map<string, any>();
      for (const item of fromOmpreng || []) {
        if (item?.id) mergedMap.set(item.id, item);
      }
      for (const item of fromModule || []) {
        if (item?.id) mergedMap.set(item.id, item);
      }
      const data = Array.from(mergedMap.values()).sort((a, b) =>
        String(b?.tanggal || '').localeCompare(String(a?.tanggal || ''))
      );
      res.json({ success: true, source: 'mysql', count: data.length, data });
      return;
    }

    const coll = jenisPengukuran === 'Pengolahan' ? 'suhu_pengolahan_v2' : 'suhu_masuk_ompreng_v2';
    const list =
      jenisPengukuran
        ? getCollectionSnapshot(coll) || []
        : [
            ...(getCollectionSnapshot('suhu_pengolahan_v2') || []),
            ...(getCollectionSnapshot('suhu_masuk_ompreng_v2') || []),
          ];
    res.json({ success: true, source: 'cache', count: list.length, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memuat monitoring suhu' });
  }
});

monitoringSuhuRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    if (!body.tanggal) {
      res.status(400).json({ success: false, message: 'Tanggal monitoring suhu wajib diisi' });
      return;
    }
    const id = String(
      body.id || `SUHU-${String(body.tanggal).replace(/[^0-9]/g, '')}-${Date.now().toString().slice(-4)}`
    ).slice(0, 128);
    const record = { ...body, id, updatedAt: new Date().toISOString() };

    if (isMysqlConfigured()) {
      await monitoringSuhuRepo.upsert(record);
      await mysqlSuhuOmpreng.upsert(record).catch(() => {});
    }

    const coll =
      body.jenisPengukuran === 'Pengolahan' ? 'suhu_pengolahan_v2' : 'suhu_masuk_ompreng_v2';
    await syncSaveDoc(coll, id, record);
    res.status(201).json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan monitoring suhu' });
  }
});

monitoringSuhuRouter.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim().slice(0, 128);
    const body = req.body || {};
    const record = { ...body, id, updatedAt: new Date().toISOString() };

    if (isMysqlConfigured()) {
      await monitoringSuhuRepo.upsert(record);
      await mysqlSuhuOmpreng.upsert(record).catch(() => {});
    }

    const coll =
      body.jenisPengukuran === 'Pengolahan' ? 'suhu_pengolahan_v2' : 'suhu_masuk_ompreng_v2';
    await syncSaveDoc(coll, id, record);
    res.json({ success: true, data: record });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memperbarui monitoring suhu' });
  }
});

monitoringSuhuRouter.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    if (isMysqlConfigured()) {
      await monitoringSuhuRepo.delete(id);
      await mysqlSuhuOmpreng.delete(id).catch(() => {});
    }
    await syncDeleteDoc('suhu_pengolahan_v2', id);
    await syncDeleteDoc('suhu_masuk_ompreng_v2', id);
    res.json({ success: true, message: 'Data monitoring suhu berhasil dihapus' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus monitoring suhu' });
  }
});

export const organoleptikRouter = buildModuleCrudRouter({
  tableName: 'organoleptik',
  fallbackCollection: 'organoleptik_v1',
  idPrefix: 'ORG',
  label: 'Uji Organoleptik',
  onBeforeList: async () => {
    await syncAllMasterMenusToOrganoleptikIfNeeded();
  },
  onAfterDelete: async (id: string) => {
    await markOrganoleptikDeleted(id);
  },
});

export const keuanganTransaksiRouter = buildModuleCrudRouter({
  tableName: 'keuangan_transaksi',
  fallbackCollection: 'keuangan_transaksi',
  idPrefix: 'KEU',
  label: 'Transaksi Keuangan',
});

export const foodCostRouter = buildModuleCrudRouter({
  tableName: 'food_cost',
  fallbackCollection: 'rabPlans',
  idPrefix: 'FC',
  label: 'Food Cost & RAB',
});

export const purchaseOrderRouter = buildModuleCrudRouter({
  tableName: 'purchase_order',
  fallbackCollection: 'purchaseOrders',
  idPrefix: 'PO',
  label: 'Purchase Order',
});

export const eSuratMysqlRouter = buildModuleCrudRouter({
  tableName: 'e_surat',
  fallbackCollection: 'suratMasuk',
  idPrefix: 'SRT',
  label: 'e-Surat Digital',
});

export const penerimaManfaatMysqlRouter = buildModuleCrudRouter({
  tableName: 'penerima_manfaat',
  fallbackCollection: 'beneficiaryLocations',
  idPrefix: 'PM',
  label: 'Penerima Manfaat',
});

export const sdmShiftRouter = buildModuleCrudRouter({
  tableName: 'sdm_shift',
  fallbackCollection: 'petugasList',
  idPrefix: 'SDM',
  label: 'SDM & Shift',
});

// ============================================================================
// PORTAL SETTINGS (/api/portal-settings)
// ============================================================================
export const portalSettingsRouter = Router();

portalSettingsRouter.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    if (isMysqlConfigured()) {
      const list = await mysqlPortalSettings.list(category);
      if (list !== null) {
        res.json({ success: true, source: 'mysql', count: list.length, data: list });
        return;
      }
    }
    res.json({ success: true, source: 'cache', count: 0, data: [] });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memuat pengaturan portal' });
  }
});

portalSettingsRouter.get('/:key', async (req: Request, res: Response): Promise<void> => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key) {
      res.status(400).json({ success: false, message: 'Key pengaturan tidak valid' });
      return;
    }
    if (isMysqlConfigured()) {
      const payload = await mysqlPortalSettings.get(key);
      if (payload !== null) {
        res.json({ success: true, source: 'mysql', key, data: payload });
        return;
      }
    }
    res.json({ success: true, source: 'cache', key, data: null });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal membaca pengaturan portal' });
  }
});

portalSettingsRouter.put('/:key', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key) {
      res.status(400).json({ success: false, message: 'Key pengaturan tidak valid' });
      return;
    }
    const category = String(req.body?.category || 'general');
    const payload = req.body?.payload !== undefined ? req.body.payload : req.body;
    const updatedBy = String(req.body?.updatedBy || 'Portal Admin');

    if (isMysqlConfigured()) {
      await mysqlPortalSettings.upsert(key, payload, category, updatedBy);
    }
    res.json({ success: true, key, data: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan pengaturan portal' });
  }
});

portalSettingsRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const key = String(req.body?.key || '').trim();
    if (!key) {
      res.status(400).json({ success: false, message: 'Key pengaturan wajib diisi' });
      return;
    }
    const category = String(req.body?.category || 'general');
    const payload = req.body?.payload !== undefined ? req.body.payload : {};
    const updatedBy = String(req.body?.updatedBy || 'Portal Admin');

    if (isMysqlConfigured()) {
      await mysqlPortalSettings.upsert(key, payload, category, updatedBy);
    }
    res.status(201).json({ success: true, key, data: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan pengaturan portal' });
  }
});

portalSettingsRouter.delete('/:key', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key) {
      res.status(400).json({ success: false, message: 'Key pengaturan tidak valid' });
      return;
    }
    if (isMysqlConfigured()) {
      await mysqlPortalSettings.delete(key);
    }
    res.json({ success: true, message: 'Pengaturan berhasil dihapus' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus pengaturan portal' });
  }
});
