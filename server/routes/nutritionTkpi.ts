import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import {
  DEFAULT_TKPI_SEED_ROWS,
  isMysqlConfigured,
  mysqlBahanTkpi,
  mysqlMasterMenu,
  mysqlSiklusMenu,
  parseTkpiNumberServer,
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
let tkpiMemoryStore: Array<Record<string, any>> = [...DEFAULT_TKPI_SEED_ROWS];
let masterMenuMemoryStore: Record<string, any>[] = [];
let siklusMenuMemoryStore: Record<string, any>[] = [];

const ALLOWED_TKPI_CATEGORIES = [
  'Karbohidrat',
  'Lauk Hewani',
  'Lauk Nabati',
  'Sayur',
  'Buah',
  'Bumbu & Minyak',
] as const;

function mapKelompokToTkpiCategory(
  kelompokPangan: string,
  explicitKategori?: unknown,
  namaBahan?: string
): string {
  const exp = String(explicitKategori || '').trim();
  if ((ALLOWED_TKPI_CATEGORIES as readonly string[]).includes(exp)) {
    return exp;
  }
  const haystack = `${kelompokPangan} ${exp} ${namaBahan || ''}`.toLowerCase();
  if (/(sayur|daun|bayam|kangkung|wortel|buncis|brokoli|kubis|sawi|tomat|terong|labu)/.test(haystack)) {
    return 'Sayur';
  }
  if (/(buah|pisang|pepaya|jeruk|apel|mangga|semangka|melon|nanas|anggur|jambu)/.test(haystack)) {
    return 'Buah';
  }
  if (/(daging|ikan|telur|susu|unggas|ayam|sapi|kambing|udang|kerang|cumi|hewani|keju|yogurt)/.test(haystack)) {
    return 'Lauk Hewani';
  }
  if (/(kacang|biji|polong|nabati|tempe|tahu|kedelai|oncom|tauco)/.test(haystack)) {
    return 'Lauk Nabati';
  }
  if (/(minyak|lemak|gula|bumbu|rempah|sirup|madu|kecap|saus|garam|mentega|margarin|minuman|teh|kopi)/.test(haystack)) {
    return 'Bumbu & Minyak';
  }
  if (/(serealia|umbi|pati|beras|nasi|jagung|terigu|tepung|roti|mie|bihun|singkong|ubi|kentang|sagu)/.test(haystack)) {
    return 'Karbohidrat';
  }
  return 'Karbohidrat';
}

function toSafeNumber(val: unknown, fallback = 0, min = 0, max = 1000000): number {
  const n = parseTkpiNumberServer(val, fallback);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 1000) / 1000));
}

function normalizeTkpiPayloadItem(body: Record<string, any>, existingId?: string) {
  const kelompokPangan = String(body.kelompok_pangan ?? body.kelompokPangan ?? '').trim().slice(0, 255);
  const jenis = String(body.jenis ?? '').trim().slice(0, 100);
  const kodeTkpi = String(body.kode_tkpi ?? body.kodeTkpi ?? body.kode ?? '').trim().slice(0, 64);
  const namaBahan = String(body.nama_bahan ?? body.namaBahan ?? '').trim().slice(0, 255);
  const sumber = String(body.sumber ?? '').trim().slice(0, 120);
  const kategori = mapKelompokToTkpiCategory(kelompokPangan, body.kategori, namaBahan);

  const rawBdd = toSafeNumber(body.bdd_persen ?? body.bddPersen ?? 100, 100, 1, 100);
  const bddPersen = rawBdd >= 1 && rawBdd <= 100 ? rawBdd : 100;

  return {
    ...(existingId ? { id: existingId.slice(0, 64) } : body.id ? { id: String(body.id).slice(0, 64) } : {}),
    kelompokPangan,
    jenis,
    kodeTkpi,
    namaBahan,
    sumber,
    kategori,
    bddPersen,
    airG: toSafeNumber(body.air_g ?? body.airG, 0),
    energiKkal: toSafeNumber(body.energi_kkal ?? body.energiKkal, 0),
    proteinG: toSafeNumber(body.protein_g ?? body.proteinG, 0),
    lemakG: toSafeNumber(body.lemak_g ?? body.lemakG, 0),
    karbohidratG: toSafeNumber(body.karbohidrat_g ?? body.karbohidratG ?? body.kh_g, 0),
    seratG: toSafeNumber(body.serat_g ?? body.seratG ?? body.serat, 0),
    abuG: toSafeNumber(body.abu_g ?? body.abuG, 0),
    kalsiumMg: toSafeNumber(body.kalsium_mg ?? body.kalsiumMg, 0),
    fosforMg: toSafeNumber(body.fosfor_mg ?? body.fosforMg, 0),
    besiMg: toSafeNumber(body.besi_mg ?? body.besiMg, 0),
    natriumMg: toSafeNumber(body.natrium_mg ?? body.natriumMg, 0),
    kaliumMg: toSafeNumber(body.kalium_mg ?? body.kaliumMg, 0),
    tembagaMg: toSafeNumber(body.tembaga_mg ?? body.tembagaMg, 0),
    sengMg: toSafeNumber(body.seng_mg ?? body.sengMg, 0),
    retinolMcg: toSafeNumber(body.retinol_mcg ?? body.retinolMcg, 0),
    bKarotenMcg: toSafeNumber(body.b_karoten_mcg ?? body.bKarotenMcg, 0),
    karotenTotalMcg: toSafeNumber(body.karoten_total_mcg ?? body.karotenTotalMcg, 0),
    thiaminMg: toSafeNumber(body.thiamin_mg ?? body.thiaminMg, 0),
    riboflavinMg: toSafeNumber(body.riboflavin_mg ?? body.riboflavinMg, 0),
    niasinMg: toSafeNumber(body.niasin_mg ?? body.niasinMg, 0),
    vitCMg: toSafeNumber(body.vit_c_mg ?? body.vitCMg, 0),
  };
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
      list = list.filter(
        (i) =>
          String(i.namaBahan || '').toLowerCase().includes(q) ||
          String(i.kodeTkpi || '').toLowerCase().includes(q) ||
          String(i.kelompokPangan || '').toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => String(a.namaBahan || '').localeCompare(String(b.namaBahan || ''), 'id'));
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

    const id = String(body.id || `tkpi-${Date.now()}`).slice(0, 64);
    const record = normalizeTkpiPayloadItem(body, id);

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

export const handleImportTkpiBatch = async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const rawItems = Array.isArray(body) ? body : body.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Daftar data TKPI pada batch tidak boleh kosong.',
      });
      return;
    }

    const duplicateMode: 'skip' | 'update' = body.duplicateMode === 'skip' ? 'skip' : 'update';

    const normalizedItems = rawItems
      .map((row: Record<string, any>) => normalizeTkpiPayloadItem(row || {}))
      .filter((item) => item.namaBahan.length > 0);

    if (normalizedItems.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Tidak ada baris valid dengan kolom Nama Bahan yang terisi.',
      });
      return;
    }

    let inserted = 0;
    let updated = 0;
    let skipped = rawItems.length - normalizedItems.length;

    if (isMysqlConfigured()) {
      const mysqlRes = await mysqlBahanTkpi.importBatch(normalizedItems, duplicateMode);
      inserted += mysqlRes.inserted;
      updated += mysqlRes.updated;
      skipped += mysqlRes.skipped;
    } else {
      const usedIds = new Set(tkpiMemoryStore.map((i) => String(i.id)));
      const idxByKode = new Map<string, number>();
      const idxByNameGroup = new Map<string, number>();

      tkpiMemoryStore.forEach((item, idx) => {
        const k = String(item.kodeTkpi || '').trim().toLowerCase();
        if (k && !idxByKode.has(k)) idxByKode.set(k, idx);
        const ng = `${String(item.namaBahan || '').trim().toLowerCase()}||${String(item.kelompokPangan || '').trim().toLowerCase()}`;
        if (!idxByNameGroup.has(ng)) idxByNameGroup.set(ng, idx);
      });

      const seenBatch = new Set<string>();
      for (const item of normalizedItems) {
        const kodeNorm = item.kodeTkpi.toLowerCase();
        const ngKey = `${item.namaBahan.toLowerCase()}||${item.kelompokPangan.toLowerCase()}`;
        const batchKey = kodeNorm ? `k:${kodeNorm}` : `ng:${ngKey}`;
        if (seenBatch.has(batchKey)) {
          skipped += 1;
          continue;
        }
        seenBatch.add(batchKey);

        const existingIdx =
          (kodeNorm ? idxByKode.get(kodeNorm) : undefined) ?? idxByNameGroup.get(ngKey);

        if (existingIdx !== undefined) {
          if (duplicateMode === 'skip') {
            skipped += 1;
            continue;
          }
          tkpiMemoryStore[existingIdx] = {
            ...tkpiMemoryStore[existingIdx],
            ...item,
            id: tkpiMemoryStore[existingIdx].id,
          };
          updated += 1;
        } else {
          const baseSlug = kodeNorm
            ? `tkpi-${kodeNorm.replace(/[^a-z0-9_-]/g, '')}`
            : `tkpi-${crypto.createHash('sha1').update(ngKey).digest('hex').slice(0, 14)}`;
          let candidateId = baseSlug.slice(0, 64);
          let suffix = 1;
          while (usedIds.has(candidateId)) {
            candidateId = `${baseSlug.slice(0, 56)}-${suffix}`;
            suffix += 1;
          }
          usedIds.add(candidateId);
          const created = { ...item, id: candidateId };
          const newIdx = tkpiMemoryStore.length;
          tkpiMemoryStore.push(created);
          if (kodeNorm) idxByKode.set(kodeNorm, newIdx);
          idxByNameGroup.set(ngKey, newIdx);
          inserted += 1;
        }
      }
    }

    res.json({
      success: true,
      inserted,
      updated,
      skipped,
      processed: normalizedItems.length,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err?.message || 'Gagal mengimpor batch database TKPI ke MySQL',
    });
  }
};

bahanTkpiRouter.post('/import-batch', requireAuth, handleImportTkpiBatch);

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

    const record = normalizeTkpiPayloadItem(body, id);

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
