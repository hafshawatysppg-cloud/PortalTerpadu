import { Router, Request, Response } from 'express';
import { dbStore } from '../services/store';
import { 
  NutritionPlan, 
  NutritionPlanItem, 
  MasterBahanPangan, 
  MasterMenuResep,
  NutritionPlanRekapItem 
} from '../../src/types';
import {
  syncSaveDoc,
  syncDeleteDoc,
  syncSaveBatch,
  saveCollectionSnapshot,
  saveSnapshotToDiskNow,
} from '../services/syncService';
import {
  cleanMasterBahanText,
  isMysqlConfigured,
  mysqlMasterBahan,
  normalizeMasterBahanKey,
} from '../db';
import { AuthRequest, requireAuth } from '../middleware/auth';

const router = Router();

// Helper calculation function
function computePlanItem(
  planId: string,
  menuName: string,
  targetGroup: string,
  targetCount: number,
  itemData: any,
  idx: number
): NutritionPlanItem {
  const ingredient = dbStore.masterBahanPangan.find(b => b.id === itemData.ingredientId);
  const ingredientName = itemData.ingredientName || ingredient?.namaBahan || 'Bahan Pangan Baru';
  const netWeightGram = Number(itemData.netWeightGram) || 0;
  
  let bddPercent = Number(itemData.bddPercent);
  if (isNaN(bddPercent) || bddPercent <= 0) {
    bddPercent = ingredient?.bddDefault || 100;
  }
  bddPercent = Math.min(100, Math.max(0.1, bddPercent));

  // Formula 1: Berat Kotor (gr) = Berat Bersih / (BDD / 100)
  const grossWeightGram = Number((netWeightGram / (bddPercent / 100)).toFixed(2));

  // Formula 2: Kebutuhan Bahan Pangan (kg) = (Berat Kotor * Jumlah Sasaran) / 1000
  const requiredKg = Number(((grossWeightGram * targetCount) / 1000).toFixed(4));

  // Price & Total
  const pricePerKg = Number(itemData.pricePerKg ?? ingredient?.hargaDasarPerKg ?? 0);
  
  // Formula 3: Harga Total = Kebutuhan (kg) * Harga Dasar / kg
  const totalPrice = Math.round(requiredKg * pricePerKg);

  // Stock & Deficit from Stock Opname / Master Barang
  let stockAvailable = Number(itemData.stockAvailable ?? 0);
  if (ingredient) {
    // Search matching barang in stock opname store by name
    const matchingStockBarang = dbStore.barang.find(b => 
      b.namaBarang.toLowerCase().includes(ingredient.namaBahan.toLowerCase()) ||
      ingredient.namaBahan.toLowerCase().includes(b.namaBarang.toLowerCase())
    );
    if (matchingStockBarang) {
      stockAvailable = matchingStockBarang.stokSekarang;
    } else {
      stockAvailable = 50; // default stock available fallback
    }
  }

  // Formula 4: Shortage = Kebutuhan (kg) - Stock Tersedia
  const shortageKg = Number(Math.max(0, requiredKg - stockAvailable).toFixed(4));

  let status: 'CUKUP' | 'PERLU PENGADAAN' | 'HARGA BELUM ADA' | 'DATA BELUM LENGKAP' = 'CUKUP';
  if (!ingredient && !itemData.ingredientId) {
    status = 'DATA BELUM LENGKAP';
  } else if (pricePerKg <= 0) {
    status = 'HARGA BELUM ADA';
  } else if (shortageKg > 0) {
    status = 'PERLU PENGADAAN';
  } else {
    status = 'CUKUP';
  }

  return {
    id: itemData.id || `PLI-${Date.now()}-${idx + 1}`,
    planId,
    menuName: itemData.menuName || menuName,
    ingredientId: itemData.ingredientId || `CUSTOM-${Date.now()}`,
    ingredientName,
    targetGroup: itemData.targetGroup || targetGroup,
    netWeightGram,
    bddPercent,
    grossWeightGram,
    targetCount,
    requiredKg,
    pricePerKg,
    totalPrice,
    stockAvailable,
    shortageKg,
    status,
    notes: itemData.notes || (shortageKg > 0 ? `Defisit ${shortageKg} kg` : 'Stok Cukup')
  };
}

// 1. GET TARGET COUNT AUTOMATICALLY FROM PENERIMA MANFAAT
router.get('/target-count', (req: Request, res: Response): void => {
  const tanggal = (req.query.tanggal as string) || new Date().toISOString().split('T')[0];
  const targetGroup = (req.query.targetGroup as string) || 'Porsi Besar';

  const count = dbStore.getTargetCountForDateAndGroup(tanggal, targetGroup);

  res.json({
    success: true,
    tanggal,
    targetGroup,
    targetCount: count
  });
});

// 1.1 GET REAL-TIME SYNC CONTEXT (Menu Harian Tugas Divisi + Penerima Manfaat + Existing Plan)
router.get('/sync-context', (req: Request, res: Response): void => {
  const todayStr = new Date().toISOString().split('T')[0];
  const tanggal = (req.query.tanggal as string) || todayStr;

  // 1. Get menu from Tugas Divisi
  const tugasRecords = dbStore.getTugasDivisiForDate(tanggal);
  const foundMenuTugas = tugasRecords.find(r => r.menuHarian && r.menuHarian.trim() !== '')?.menuHarian || '';

  // 2. Get beneficiary summary & target counts from SINGLE SOURCE OF TRUTH
  const summary = dbStore.getBeneficiarySummaryForDate(tanggal);
  const pb = summary.portionBreakdown || {
    porsiBesar: 0,
    porsiKecil: 0,
    balita: 0,
    bumilBusui: 0
  };

  const hasBeneficiary = Boolean(summary.hasPlanning && summary.totalPenerima > 0);

  let porsiKecil = pb.porsiKecil || 0;
  let porsiBesar = pb.porsiBesar || 0;
  const balita = pb.balita ?? summary.totalBalita ?? 0;
  const bumilBusui = pb.bumilBusui ?? (summary.totalIbuHamil + summary.totalIbuMenyusui) ?? 0;

  // Safeguard: if sum of 4 groups > totalPenerima (legacy overlapping detected), deduct balita & bumilBusui
  const sum4 = porsiKecil + porsiBesar + balita + bumilBusui;
  if (sum4 > summary.totalPenerima && summary.totalPenerima > 0) {
    if (porsiKecil + porsiBesar === summary.totalPenerima) {
      porsiKecil = Math.max(0, porsiKecil - balita);
      porsiBesar = Math.max(0, porsiBesar - bumilBusui);
    }
    const rem = summary.totalPenerima - (porsiKecil + balita + bumilBusui);
    porsiBesar = Math.max(0, rem);
  } else if (sum4 < summary.totalPenerima && summary.totalPenerima > 0 && hasBeneficiary) {
    porsiBesar += (summary.totalPenerima - sum4);
  }

  const targetCounts = hasBeneficiary ? {
    porsiKecil,
    porsiBesar,
    balita,
    bumilBusui,
    total: summary.totalPenerima
  } : {
    porsiKecil: 0,
    porsiBesar: 0,
    balita: 0,
    bumilBusui: 0,
    total: 0
  };

  // 3. Existing plan
  const existingPlan = dbStore.nutritionPlans.find(p => p.tanggalPelaksanaan === tanggal) || null;

  // Synchronize target counts in existing plan so it never diverges from daily beneficiaries
  if (existingPlan) {
    existingPlan.targetCount = targetCounts.total;
    existingPlan.targetCountsConfig = {
      porsiKecil: targetCounts.porsiKecil,
      porsiBesar: targetCounts.porsiBesar,
      balita: targetCounts.balita,
      bumilBusui: targetCounts.bumilBusui
    };
  }

  res.json({
    success: true,
    tanggal,
    hasPlanningActivity: Boolean(existingPlan),
    menuTugasDivisi: foundMenuTugas,
    hasTugasDivisiMenu: Boolean(foundMenuTugas && foundMenuTugas.trim().length > 0),
    targetCounts,
    beneficiarySummary: summary,
    existingPlan
  });
});

// 2. GET MASTER INGREDIENTS (Bahan Pangan)
export const handleGetMasterIngredients = async (_req: Request, res: Response): Promise<void> => {
  try {
    if (isMysqlConfigured()) {
      const mysqlRows = await mysqlMasterBahan.list();
      if (Array.isArray(mysqlRows)) {
        if (mysqlRows.length > 0) {
          dbStore.masterBahanPangan = mysqlRows;
        } else if (dbStore.masterBahanPangan.length > 0) {
          const seeded = await mysqlMasterBahan.bulkUpsert(dbStore.masterBahanPangan, 'skip');
          dbStore.masterBahanPangan = seeded.items;
        }
      }
    }
    const sorted = [...dbStore.masterBahanPangan].sort((a, b) =>
      String(a.namaBahan || '').localeCompare(String(b.namaBahan || ''), 'id', { sensitivity: 'base' })
    );
    dbStore.masterBahanPangan = sorted;
    res.json({
      success: true,
      data: sorted,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err?.message || 'Gagal memuat Master Bahan Pangan',
    });
  }
};

router.get('/master/ingredients', handleGetMasterIngredients);

// 3. POST / PUT / DELETE / BULK MASTER INGREDIENT
router.post('/master/ingredients', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      namaBahan,
      kategori,
      satuanPembelian,
      satuanPerhitungan,
      bddDefault,
      hargaDasarPerKg,
      supplier,
      lokasi,
      keterangan,
      faktorKonversi,
    } = req.body;

    const cleanNama = cleanMasterBahanText(namaBahan).slice(0, 255);
    if (!cleanNama) {
      res.status(400).json({ success: false, message: 'Nama bahan pangan wajib diisi' });
      return;
    }

    const normKey = normalizeMasterBahanKey(cleanNama);
    const duplicate = dbStore.masterBahanPangan.find(
      (b) => normalizeMasterBahanKey(b.namaBahan) === normKey
    );
    if (duplicate) {
      res.status(409).json({
        success: false,
        message: `Bahan pangan "${cleanNama}" sudah ada di Master Data (${duplicate.id}).`,
      });
      return;
    }

    const maxIdNum = dbStore.masterBahanPangan.reduce((max, item) => {
      const m = String(item.id || '').match(/^ING-(\d+)$/i);
      const n = m ? parseInt(m[1], 10) : 0;
      return n > max ? n : max;
    }, 0);

    const newIng: MasterBahanPangan = {
      id: `ING-${String(maxIdNum + 1).padStart(3, '0')}`,
      namaBahan: cleanNama,
      kategori: cleanMasterBahanText(kategori || 'Lain-lain') || 'Lain-lain',
      satuanPembelian: cleanMasterBahanText(satuanPembelian || 'Kg') || 'Kg',
      satuanPerhitungan: cleanMasterBahanText(satuanPerhitungan || 'gram') || 'gram',
      bddDefault: Number(bddDefault) || 100,
      hargaDasarPerKg: Number(hargaDasarPerKg) || 0,
      supplier: cleanMasterBahanText(supplier || ''),
      lokasi: cleanMasterBahanText(lokasi || ''),
      keterangan: cleanMasterBahanText(keterangan || ''),
      statusAktif: 'Aktif',
      faktorKonversi: cleanMasterBahanText(faktorKonversi || '1 kg = 1000 gram') || '1 kg = 1000 gram',
      updatedAt: new Date().toISOString(),
    };

    if (isMysqlConfigured()) {
      await mysqlMasterBahan.upsert(newIng);
      const refreshed = await mysqlMasterBahan.list();
      if (Array.isArray(refreshed) && refreshed.length > 0) {
        dbStore.masterBahanPangan = refreshed;
      } else {
        dbStore.masterBahanPangan.push(newIng);
      }
    } else {
      dbStore.masterBahanPangan.push(newIng);
    }

    dbStore.masterBahanPangan.sort((a, b) =>
      String(a.namaBahan || '').localeCompare(String(b.namaBahan || ''), 'id', { sensitivity: 'base' })
    );
    saveCollectionSnapshot('masterBahanPangan', dbStore.masterBahanPangan);
    saveSnapshotToDiskNow();
    dbStore.addLog('USR-SYSTEM', 'Ahli Gizi', 'Perencanaan Bahan', 'Tambah Master Bahan', `Menambahkan bahan: ${cleanNama}`);

    res.json({ success: true, data: newIng, message: 'Bahan pangan berhasil ditambahkan ke master data' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menambah master bahan' });
  }
});

export const handleBulkMasterIngredients = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const body = req.body;
    const rawItems = Array.isArray(body) ? body : body?.items;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Daftar bahan baku tidak boleh kosong.',
      });
      return;
    }

    if (rawItems.length > 1000) {
      res.status(400).json({
        success: false,
        message: `Jumlah baris (${rawItems.length}) melebihi batas maksimal 1.000 baris per sekali unggah.`,
      });
      return;
    }

    const duplicateMode: 'skip' | 'update' =
      body?.duplicateMode === 'update' ? 'update' : 'skip';

    const normalizedItems = rawItems
      .map((row: any) => {
        const namaBahan = cleanMasterBahanText(
          row?.nama_barang ?? row?.namaBarang ?? row?.namaBahan ?? row?.nama ?? ''
        ).slice(0, 255);
        const satuanPembelian = (
          cleanMasterBahanText(row?.satuan ?? row?.satuanPembelian ?? row?.unit ?? '') || 'Kg'
        ).slice(0, 60);
        return {
          namaBahan,
          satuanPembelian,
          kategori: cleanMasterBahanText(row?.kategori || 'Bahan Baku') || 'Bahan Baku',
        };
      })
      .filter((item) => item.namaBahan.length > 0);

    if (normalizedItems.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Tidak ada baris valid dengan kolom Nama Barang yang terisi.',
      });
      return;
    }

    let inserted = 0;
    let updated = 0;
    let skipped = rawItems.length - normalizedItems.length;

    if (isMysqlConfigured()) {
      const result = await mysqlMasterBahan.bulkUpsert(normalizedItems, duplicateMode);
      inserted = result.inserted;
      updated = result.updated;
      skipped += result.skipped;
      dbStore.masterBahanPangan = result.items;
    } else {
      const existingByNorm = new Map<string, number>();
      let maxIdNum = 0;
      dbStore.masterBahanPangan.forEach((b, idx) => {
        const k = normalizeMasterBahanKey(b.namaBahan);
        if (k) existingByNorm.set(k, idx);
        const m = String(b.id || '').match(/^ING-(\d+)$/i);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxIdNum) maxIdNum = n;
        }
      });

      const seenBatch = new Set<string>();
      const nowIso = new Date().toISOString();

      for (const item of normalizedItems) {
        const normKey = normalizeMasterBahanKey(item.namaBahan);
        if (!normKey || seenBatch.has(normKey)) {
          skipped += 1;
          continue;
        }
        seenBatch.add(normKey);

        const existingIdx = existingByNorm.get(normKey);
        if (existingIdx !== undefined) {
          if (duplicateMode === 'update') {
            dbStore.masterBahanPangan[existingIdx] = {
              ...dbStore.masterBahanPangan[existingIdx],
              namaBahan: item.namaBahan,
              satuanPembelian: item.satuanPembelian,
              updatedAt: nowIso,
            };
            updated += 1;
          } else {
            skipped += 1;
          }
          continue;
        }

        maxIdNum += 1;
        const newIng: MasterBahanPangan = {
          id: `ING-${String(maxIdNum).padStart(3, '0')}`,
          namaBahan: item.namaBahan,
          kategori: item.kategori,
          satuanPembelian: item.satuanPembelian,
          satuanPerhitungan: 'gram',
          bddDefault: 100,
          hargaDasarPerKg: 0,
          supplier: '',
          lokasi: '',
          keterangan: '',
          statusAktif: 'Aktif',
          faktorKonversi: '1 kg = 1000 gram',
          updatedAt: nowIso,
        };
        existingByNorm.set(normKey, dbStore.masterBahanPangan.length);
        dbStore.masterBahanPangan.push(newIng);
        inserted += 1;
      }
    }

    dbStore.masterBahanPangan.sort((a, b) =>
      String(a.namaBahan || '').localeCompare(String(b.namaBahan || ''), 'id', { sensitivity: 'base' })
    );
    saveCollectionSnapshot('masterBahanPangan', dbStore.masterBahanPangan);
    saveSnapshotToDiskNow();

    const actorName = req.user?.nama || req.user?.username || 'Ahli Gizi / Admin';
    dbStore.addLog(
      req.user?.id || 'USR-SYSTEM',
      actorName,
      'Perencanaan Bahan',
      'Upload Massal Master Bahan',
      `Upload Excel Master Bahan (${normalizedItems.length} baris): ${inserted} ditambahkan, ${updated} diperbarui, ${skipped} dilewati.`
    );

    res.json({
      success: true,
      inserted,
      updated,
      skipped,
      summary: {
        totalReceived: rawItems.length,
        inserted,
        updated,
        skipped,
      },
      data: dbStore.masterBahanPangan,
      message: `Berhasil memproses ${rawItems.length} baris: ${inserted} baru, ${updated} diperbarui, ${skipped} dilewati.`,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err?.message || 'Gagal melakukan upload massal Master Bahan Pangan',
    });
  }
};

router.post('/master/ingredients/bulk', requireAuth, handleBulkMasterIngredients);

export const handleUpdateMasterIngredient = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    const idx = dbStore.masterBahanPangan.findIndex(b => b.id === id);
    if (idx === -1) {
      res.status(404).json({ success: false, message: 'Bahan pangan tidak ditemukan' });
      return;
    }

    const cleanNama = cleanMasterBahanText(
      req.body?.namaBahan ?? req.body?.nama_barang ?? dbStore.masterBahanPangan[idx].namaBahan
    ).slice(0, 255);
    if (!cleanNama) {
      res.status(400).json({ success: false, message: 'Nama bahan pangan tidak boleh kosong' });
      return;
    }

    const normKey = normalizeMasterBahanKey(cleanNama);
    const duplicate = dbStore.masterBahanPangan.find(
      (b) => b.id !== id && normalizeMasterBahanKey(b.namaBahan) === normKey
    );
    if (duplicate) {
      res.status(409).json({
        success: false,
        message: `Nama barang "${cleanNama}" sudah terdaftar pada kode ${duplicate.id}.`,
      });
      return;
    }

    const cleanSatuan =
      cleanMasterBahanText(
        req.body?.satuanPembelian ?? req.body?.satuan ?? dbStore.masterBahanPangan[idx].satuanPembelian
      ).slice(0, 60) || 'Kg';

    const cleanKategori =
      cleanMasterBahanText(req.body?.kategori ?? dbStore.masterBahanPangan[idx].kategori).slice(0, 100) ||
      'Bahan Baku';

    const parsedBdd = Number(req.body?.bddDefault ?? dbStore.masterBahanPangan[idx].bddDefault);
    const safeBdd = Number.isFinite(parsedBdd) ? Math.min(100, Math.max(1, parsedBdd)) : 100;

    const updatedItem: MasterBahanPangan = {
      ...dbStore.masterBahanPangan[idx],
      id,
      namaBahan: cleanNama,
      kategori: cleanKategori,
      satuanPembelian: cleanSatuan,
      bddDefault: safeBdd,
      updatedAt: new Date().toISOString(),
    };

    dbStore.masterBahanPangan[idx] = updatedItem;

    if (isMysqlConfigured()) {
      await mysqlMasterBahan.upsert(updatedItem);
      const refreshed = await mysqlMasterBahan.list();
      if (Array.isArray(refreshed) && refreshed.length > 0) {
        dbStore.masterBahanPangan = refreshed;
      }
    }

    dbStore.masterBahanPangan.sort((a, b) =>
      String(a.namaBahan || '').localeCompare(String(b.namaBahan || ''), 'id', { sensitivity: 'base' })
    );
    saveCollectionSnapshot('masterBahanPangan', dbStore.masterBahanPangan);
    saveSnapshotToDiskNow();

    const actorName = req.user?.nama || req.user?.username || 'Ahli Gizi';
    dbStore.addLog(req.user?.id || 'USR-SYSTEM', actorName, 'Perencanaan Bahan', 'Update Master Bahan', `Update bahan: ${updatedItem.namaBahan}`);
    res.json({
      success: true,
      data: updatedItem,
      list: dbStore.masterBahanPangan,
      message: 'Data bahan pangan berhasil diperbarui',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal memperbarui bahan pangan' });
  }
};

export const handleDeleteMasterIngredient = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id || '').trim();
    const idx = dbStore.masterBahanPangan.findIndex(b => b.id === id);
    if (idx === -1) {
      res.status(404).json({ success: false, message: 'Bahan pangan tidak ditemukan' });
      return;
    }

    const removed = dbStore.masterBahanPangan.splice(idx, 1)[0];

    if (isMysqlConfigured()) {
      await mysqlMasterBahan.delete(id);
    }

    saveCollectionSnapshot('masterBahanPangan', dbStore.masterBahanPangan);
    saveSnapshotToDiskNow();

    const actorName = req.user?.nama || req.user?.username || 'Ahli Gizi';
    dbStore.addLog(req.user?.id || 'USR-SYSTEM', actorName, 'Perencanaan Bahan', 'Hapus Master Bahan', `Menghapus bahan: ${removed.namaBahan} (${removed.id})`);

    res.json({
      success: true,
      deletedId: id,
      list: dbStore.masterBahanPangan,
      message: `Bahan pangan "${removed.namaBahan}" berhasil dihapus`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus bahan pangan' });
  }
};

router.put('/master/ingredients/:id', requireAuth, handleUpdateMasterIngredient);
router.delete('/master/ingredients/:id', requireAuth, handleDeleteMasterIngredient);

// 4. GET MASTER RECIPES (Menu Resep)
router.get('/master/recipes', (req: Request, res: Response): void => {
  res.json({
    success: true,
    data: dbStore.masterMenuResep
  });
});

// 5. GET ALL NUTRITION PLANS
router.get('/', (req: Request, res: Response): void => {
  const { tanggal, status, q } = req.query;

  let plans = [...dbStore.nutritionPlans];

  if (tanggal) {
    plans = plans.filter(p => p.tanggalPelaksanaan === tanggal || p.tanggalPerencanaan === tanggal);
  }

  if (status) {
    plans = plans.filter(p => p.status === status);
  }

  if (q) {
    const query = (q as string).toLowerCase();
    plans = plans.filter(p => 
      p.menuName.toLowerCase().includes(query) ||
      p.targetGroup.toLowerCase().includes(query) ||
      p.nutritionistName.toLowerCase().includes(query)
    );
  }

  // Attach items to each plan and synchronize target counts with single source of truth
  const plansWithItems = plans.map(p => {
    const benSummary = dbStore.getBeneficiarySummaryForDate(p.tanggalPelaksanaan);
    if (benSummary && benSummary.hasPlanning && benSummary.totalPenerima > 0) {
      p.targetCount = benSummary.totalPenerima;
      p.targetCountsConfig = {
        porsiKecil: benSummary.portionBreakdown.porsiKecil || 0,
        porsiBesar: benSummary.portionBreakdown.porsiBesar || 0,
        balita: benSummary.portionBreakdown.balita || 0,
        bumilBusui: benSummary.portionBreakdown.bumilBusui || 0
      };
    }
    return {
      ...p,
      items: dbStore.nutritionPlanItems.filter(i => i.planId === p.id)
    };
  });

  res.json({
    success: true,
    total: plansWithItems.length,
    data: plansWithItems
  });
});

// 6. GET SINGLE NUTRITION PLAN BY ID
router.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const plan = dbStore.nutritionPlans.find(p => p.id === id);

  if (!plan) {
    res.status(404).json({ success: false, message: 'Perencanaan bahan pangan tidak ditemukan' });
    return;
  }

  const benSummary = dbStore.getBeneficiarySummaryForDate(plan.tanggalPelaksanaan);
  if (benSummary && benSummary.hasPlanning && benSummary.totalPenerima > 0) {
    plan.targetCount = benSummary.totalPenerima;
    plan.targetCountsConfig = {
      porsiKecil: benSummary.portionBreakdown.porsiKecil || 0,
      porsiBesar: benSummary.portionBreakdown.porsiBesar || 0,
      balita: benSummary.portionBreakdown.balita || 0,
      bumilBusui: benSummary.portionBreakdown.bumilBusui || 0
    };
  }

  const items = dbStore.nutritionPlanItems.filter(i => i.planId === plan.id);

  res.json({
    success: true,
    data: {
      ...plan,
      items
    }
  });
});

// 6.1 GET PLAN BY TANGGAL PELAKSANAAN
router.get('/by-date/:tanggal', (req: Request, res: Response): void => {
  const { tanggal } = req.params;
  const plan = dbStore.nutritionPlans.find(p => p.tanggalPelaksanaan === tanggal);

  if (!plan) {
    res.status(404).json({ success: false, message: `Belum ada perencanaan menu untuk tanggal ${tanggal}` });
    return;
  }

  const benSummary = dbStore.getBeneficiarySummaryForDate(plan.tanggalPelaksanaan);
  if (benSummary && benSummary.hasPlanning && benSummary.totalPenerima > 0) {
    plan.targetCount = benSummary.totalPenerima;
    plan.targetCountsConfig = {
      porsiKecil: benSummary.portionBreakdown.porsiKecil || 0,
      porsiBesar: benSummary.portionBreakdown.porsiBesar || 0,
      balita: benSummary.portionBreakdown.balita || 0,
      bumilBusui: benSummary.portionBreakdown.bumilBusui || 0
    };
  }

  const items = dbStore.nutritionPlanItems.filter(i => i.planId === plan.id);

  res.json({
    success: true,
    data: {
      ...plan,
      items
    }
  });
});

// 6.2 SAVE OR UPDATE PLAN SPECIFICALLY BY TANGGAL PELAKSANAAN
router.post('/save-by-date', (req: Request, res: Response): void => {
  const {
    tanggalPerencanaan,
    tanggalPelaksanaan,
    menuId,
    menuName,
    targetGroup,
    targetCount,
    periode,
    keterangan,
    nutritionistId,
    nutritionistName,
    kepalaSppgName,
    status,
    items,
    ingredientsData,
    targetCountsConfig,
    totalCost: customCost,
    totalWeightKg: customWeight
  } = req.body;

  if (!tanggalPelaksanaan) {
    res.status(400).json({ success: false, message: 'Tanggal pelaksanaan wajib dipilih' });
    return;
  }

  if (!menuName) {
    res.status(400).json({ success: false, message: 'Nama menu utama wajib diisi' });
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const planDate = tanggalPerencanaan || todayStr;
  const execDate = tanggalPelaksanaan;

  const totalSasaran = targetCountsConfig 
    ? ((Number(targetCountsConfig.porsiKecil) || 0) + (Number(targetCountsConfig.porsiBesar) || 0) + (Number(targetCountsConfig.balita) || 0) + (Number(targetCountsConfig.bumilBusui) || 0))
    : (Number(targetCount) || 0);

  // Check if an existing plan exists for this tanggalPelaksanaan
  const existingIdx = dbStore.nutritionPlans.findIndex(p => p.tanggalPelaksanaan === execDate);

  // If existing plan is already FINAL, prevent saving/overwriting unless explicitly authorized
  if (existingIdx !== -1 && dbStore.nutritionPlans[existingIdx].status === 'Final' && !req.body.allowRevision) {
    res.status(403).json({
      success: false,
      message: `Perencanaan menu untuk tanggal pelaksanaan ${execDate} sudah berstatus FINAL & TERKUNCI (${dbStore.nutritionPlans[existingIdx].menuName}). Buka kunci revisi terlebih dahulu untuk mengubah data.`
    });
    return;
  }

  let planId: string;
  let isUpdate = false;

  if (existingIdx !== -1) {
    planId = dbStore.nutritionPlans[existingIdx].id;
    isUpdate = true;
  } else {
    planId = `PLAN-${execDate.replace(/-/g, '')}-${String(dbStore.nutritionPlans.length + 1).padStart(3, '0')}`;
  }

  // Process items if provided
  let processedItems: NutritionPlanItem[] = [];
  if (Array.isArray(items) && items.length > 0) {
    dbStore.nutritionPlanItems = dbStore.nutritionPlanItems.filter(i => i.planId !== planId);
    processedItems = items.map((it, idx) => computePlanItem(planId, menuName, targetGroup || 'Multi-Kelompok', totalSasaran, it, idx));
    dbStore.nutritionPlanItems.push(...processedItems);
  }

  const calculatedCost = processedItems.length > 0 
    ? processedItems.reduce((acc, curr) => acc + curr.totalPrice, 0)
    : (Number(customCost) || 0);

  const calculatedWeight = processedItems.length > 0 
    ? Number(processedItems.reduce((acc, curr) => acc + curr.requiredKg, 0).toFixed(2))
    : (Number(customWeight) || 0);

  const planPayload: NutritionPlan = {
    id: planId,
    tanggalPerencanaan: planDate,
    tanggalPelaksanaan: execDate,
    menuId: menuId || undefined,
    menuName,
    targetGroup: targetGroup || 'Multi-Kelompok (Porsi Kecil, Besar, Balita, Bumil/Busui)',
    targetCount: totalSasaran,
    periode: periode || 'Harian',
    keterangan: keterangan || 'Standar Menu SPPG Probolinggo Krejengan Temenggungan',
    nutritionistId: nutritionistId || 'USR-006',
    nutritionistName: nutritionistName || 'Fitria, S. ST',
    kepalaSppgName: kepalaSppgName || 'Sri Rohayu, S. Pd',
    status: status || 'Draft',
    totalCost: calculatedCost,
    totalWeightKg: calculatedWeight,
    ingredientsData: ingredientsData || undefined,
    targetCountsConfig: targetCountsConfig || undefined,
    createdAt: isUpdate ? dbStore.nutritionPlans[existingIdx].createdAt : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (isUpdate) {
    dbStore.nutritionPlans[existingIdx] = planPayload;
  } else {
    dbStore.nutritionPlans.unshift(planPayload);
  }

  // Persist Nutrition Plan to Firestore
  syncSaveDoc('nutritionPlans', planPayload.id, planPayload);
  if (processedItems && processedItems.length > 0) {
    syncSaveBatch('nutritionPlanItems', processedItems);
  }

  // Synchronize Final / Revisi status to RAB Plan for same execution date
  const rabPlan = dbStore.getOrCreateRABForDate(execDate);
  if (status === 'Final') {
    rabPlan.status = 'Final';
    rabPlan.approvedAt = new Date().toISOString();
    rabPlan.approvedBy = kepalaSppgName || 'Sri Rohayu, S. Pd (Kepala SPPG)';
    rabPlan.updatedAt = new Date().toISOString();
  } else if (status === 'Revisi' || status === 'Draft') {
    if (rabPlan.status === 'Final' && req.body.allowRevision) {
      rabPlan.status = 'Draft';
      rabPlan.updatedAt = new Date().toISOString();
    }
  }
  syncSaveDoc('rabPlans', rabPlan.id, rabPlan);

  // Real-time synchronization to Tugas Divisi menu harian
  if (req.body.syncToTugasDivisi !== false && menuName) {
    const tugasRecords = dbStore.getOrCreateTugasDivisiForDate(execDate);
    tugasRecords.forEach(r => {
      r.menuHarian = menuName;
    });
    syncSaveBatch('tugasDivisi', tugasRecords);
  }

  dbStore.addLog(
    planPayload.nutritionistId,
    planPayload.nutritionistName,
    'Perencanaan Bahan',
    isUpdate ? 'Update Perencanaan Menu' : 'Simpan Perencanaan Menu',
    `Menyimpan perencanaan menu untuk tanggal pelaksanaan ${execDate}: ${menuName} (${totalSasaran} sasaran)`
  );

  dbStore.addNotification(
    'Tugas Divisi',
    `Perencanaan Menu Tanggal ${execDate}`,
    `Perencanaan menu "${menuName}" untuk tanggal pelaksanaan ${execDate} berhasil disimpan.`,
    'info',
    '/perencanaan-bahan'
  );

  res.json({
    success: true,
    message: `Perencanaan menu untuk tanggal pelaksanaan ${execDate} berhasil disimpan!`,
    data: {
      ...planPayload,
      items: processedItems
    }
  });
});

// 7. CREATE NEW NUTRITION PLAN
router.post('/', (req: Request, res: Response): void => {
  const {
    tanggalPerencanaan,
    tanggalPelaksanaan,
    menuId,
    menuName,
    targetGroup,
    targetCount,
    periode,
    keterangan,
    nutritionistId,
    nutritionistName,
    status,
    items
  } = req.body;

  if (!menuName || !targetGroup) {
    res.status(400).json({ success: false, message: 'Nama menu dan kelompok sasaran wajib diisi' });
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const planDate = tanggalPerencanaan || todayStr;
  const execDate = tanggalPelaksanaan || todayStr;

  const finalTargetCount = Number(targetCount) || dbStore.getTargetCountForDateAndGroup(execDate, targetGroup);

  const planId = `PLAN-${execDate.replace(/-/g, '')}-${String(dbStore.nutritionPlans.length + 1).padStart(3, '0')}`;

  // Process items
  const processedItems: NutritionPlanItem[] = Array.isArray(items) 
    ? items.map((it, idx) => computePlanItem(planId, menuName, targetGroup, finalTargetCount, it, idx))
    : [];

  const totalCost = processedItems.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const totalWeightKg = Number(processedItems.reduce((acc, curr) => acc + curr.requiredKg, 0).toFixed(2));

  const newPlan: NutritionPlan = {
    id: planId,
    tanggalPerencanaan: planDate,
    tanggalPelaksanaan: execDate,
    menuId: menuId || undefined,
    menuName,
    targetGroup,
    targetCount: finalTargetCount,
    periode: periode || 'Harian',
    keterangan: keterangan || '',
    nutritionistId: nutritionistId || 'USR-006',
    nutritionistName: nutritionistName || 'Rina Wijaya, S.Gz., M.Gizi',
    status: status || 'Draft',
    totalCost,
    totalWeightKg,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  dbStore.nutritionPlans.unshift(newPlan);
  dbStore.nutritionPlanItems.push(...processedItems);

  dbStore.addLog(
    newPlan.nutritionistId,
    newPlan.nutritionistName,
    'Perencanaan Bahan',
    'Buat Perencanaan',
    `Membuat perencanaan bahan pangan: ${menuName} (${finalTargetCount} sasaran)`
  );

  dbStore.addNotification(
    'Tugas Divisi',
    'Perencanaan Bahan Pangan Baru',
    `Perencanaan bahan pangan "${menuName}" untuk ${finalTargetCount} sasaran telah dibuat.`,
    'info',
    '/perencanaan-bahan'
  );

  res.json({
    success: true,
    message: 'Perencanaan kebutuhan bahan pangan berhasil disimpan',
    data: {
      ...newPlan,
      items: processedItems
    }
  });
});

// 8. UPDATE EXISTING NUTRITION PLAN
router.put('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const idx = dbStore.nutritionPlans.findIndex(p => p.id === id);

  if (idx === -1) {
    res.status(404).json({ success: false, message: 'Perencanaan tidak ditemukan' });
    return;
  }

  const existing = dbStore.nutritionPlans[idx];
  if (existing.status === 'Final' && !req.body.allowRevision) {
    if (!req.body.allowPriceSyncOnly) {
      res.status(403).json({
        success: false,
        message: `Perencanaan menu "${existing.menuName}" sudah berstatus FINAL & TERKUNCI. Buka kunci revisi terlebih dahulu untuk mengubah data.`
      });
      return;
    }

    // Izinkan hanya sinkronisasi harga dasar dari RAB Bahan Baku sambil mempertahankan seluruh struktur terkunci
    const incomingIngs = Array.isArray(req.body.ingredientsData) ? req.body.ingredientsData : [];
    const priceByKey = new Map<string, number>();
    incomingIngs.forEach((ing: any) => {
      const key = String(ing?.bahanPangan || ing?.ingredientName || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
      if (key) {
        priceByKey.set(key, Math.max(0, Number(ing?.hargaPerKg) || 0));
      }
    });

    const existingIngs = Array.isArray((existing as any).ingredientsData) ? (existing as any).ingredientsData : [];
    const syncedIngs = existingIngs.map((ing: any) => {
      const key = String(ing?.bahanPangan || ing?.ingredientName || '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
      if (key && priceByKey.has(key)) {
        return { ...ing, hargaPerKg: priceByKey.get(key)! };
      }
      return ing;
    });

    const existingItems = dbStore.nutritionPlanItems.filter(i => i.planId === id);
    existingItems.forEach((item) => {
      const itemKey = String(item.ingredientName || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (itemKey && priceByKey.has(itemKey)) {
        const nextPrice = priceByKey.get(itemKey)!;
        item.pricePerKg = nextPrice;
        item.totalPrice = Math.round((Number(item.requiredKg) || 0) * nextPrice);
      }
    });

    let syncedTotalCost = existingItems.reduce((acc, curr) => acc + (Number(curr.totalPrice) || 0), 0);
    if (syncedTotalCost === 0 && syncedIngs.length > 0 && (existing as any).targetCountsConfig) {
      const tc = (existing as any).targetCountsConfig;
      syncedTotalCost = syncedIngs.reduce((acc: number, it: any) => {
        const bdd = Number(it.bddPercent) || 100;
        const safeBdd = bdd > 0 ? bdd / 100 : 1;
        const calcKg = (net: number, count: number) => (((net / safeBdd) * count) / 1000);
        const totalKg =
          calcKg(Number(it.porsiKecilNet) || 0, Number(tc.porsiKecil) || 0) +
          calcKg(Number(it.porsiBesarNet) || 0, Number(tc.porsiBesar) || 0) +
          calcKg(Number(it.balitaNet) || 0, Number(tc.balita) || 0) +
          calcKg(Number(it.bumilBusuiNet) || 0, Number(tc.bumilBusui) || 0);
        const plusBuf = totalKg + totalKg * 0.05;
        return acc + Math.round(plusBuf * (Number(it.hargaPerKg) || 0));
      }, 0);
    }

    dbStore.nutritionPlans[idx] = {
      ...existing,
      ingredientsData: syncedIngs,
      totalCost: syncedTotalCost || existing.totalCost,
      updatedAt: new Date().toISOString()
    } as NutritionPlan;

    res.json({
      success: true,
      message: 'Harga dasar RAB pada perencanaan terkunci berhasil disinkronkan',
      data: {
        ...dbStore.nutritionPlans[idx],
        items: existingItems
      }
    });
    return;
  }
  const body = req.body;

  const targetGroup = body.targetGroup || existing.targetGroup;
  const execDate = body.tanggalPelaksanaan || existing.tanggalPelaksanaan;
  const targetCount = Number(body.targetCount) || dbStore.getTargetCountForDateAndGroup(execDate, targetGroup);
  const menuName = body.menuName || existing.menuName;

  let processedItems: NutritionPlanItem[] = [];

  if (Array.isArray(body.items)) {
    // Replace items
    dbStore.nutritionPlanItems = dbStore.nutritionPlanItems.filter(i => i.planId !== id);
    processedItems = body.items.map((it: any, itemIdx: number) => 
      computePlanItem(id, menuName, targetGroup, targetCount, it, itemIdx)
    );
    dbStore.nutritionPlanItems.push(...processedItems);
  } else {
    processedItems = dbStore.nutritionPlanItems.filter(i => i.planId === id);
  }

  const totalCost = processedItems.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const totalWeightKg = Number(processedItems.reduce((acc, curr) => acc + curr.requiredKg, 0).toFixed(2));

  dbStore.nutritionPlans[idx] = {
    ...existing,
    ...body,
    targetCount,
    totalCost,
    totalWeightKg,
    updatedAt: new Date().toISOString()
  };

  dbStore.addLog(
    dbStore.nutritionPlans[idx].nutritionistId,
    dbStore.nutritionPlans[idx].nutritionistName,
    'Perencanaan Bahan',
    'Edit Perencanaan',
    `Memperbarui perencanaan: ${menuName}`
  );

  res.json({
    success: true,
    message: 'Perencanaan berhasil diperbarui',
    data: {
      ...dbStore.nutritionPlans[idx],
      items: processedItems
    }
  });
});

// 9. FINALIZE NUTRITION PLAN
router.post('/:id/finalize', (req: Request, res: Response): void => {
  const { id } = req.params;
  const idx = dbStore.nutritionPlans.findIndex(p => p.id === id);

  if (idx === -1) {
    res.status(404).json({ success: false, message: 'Perencanaan tidak ditemukan' });
    return;
  }

  const now = new Date().toISOString();
  dbStore.nutritionPlans[idx].status = 'Final';
  dbStore.nutritionPlans[idx].finalizedAt = now;
  dbStore.nutritionPlans[idx].finalizedBy = req.body.nutritionistName || dbStore.nutritionPlans[idx].nutritionistName;
  dbStore.nutritionPlans[idx].updatedAt = now;

  // Also finalize corresponding RAB
  const execDate = dbStore.nutritionPlans[idx].tanggalPelaksanaan;
  if (execDate) {
    const rabPlan = dbStore.getOrCreateRABForDate(execDate);
    rabPlan.status = 'Final';
    rabPlan.approvedAt = now;
    rabPlan.approvedBy = req.body.kepalaSppgName || 'Sri Rohayu, S. Pd (Kepala SPPG)';
    rabPlan.updatedAt = now;
  }

  dbStore.addLog(
    dbStore.nutritionPlans[idx].nutritionistId,
    dbStore.nutritionPlans[idx].nutritionistName,
    'Perencanaan Bahan',
    'Finalisasi Perencanaan',
    `Finalisasi & Kunci perencanaan bahan: ${dbStore.nutritionPlans[idx].menuName}`
  );

  res.json({
    success: true,
    message: 'Perencanaan berhasil difinalisasi dan dikunci',
    data: dbStore.nutritionPlans[idx]
  });
});

// 9b. UNLOCK / REQUEST REVISION FOR NUTRITION PLAN
router.post('/:id/unlock-revision', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { reason, revisedBy } = req.body;

  const idx = dbStore.nutritionPlans.findIndex(p => p.id === id);
  if (idx === -1) {
    res.status(404).json({ success: false, message: 'Perencanaan tidak ditemukan' });
    return;
  }

  const existing = dbStore.nutritionPlans[idx];
  const now = new Date().toISOString();
  const revReason = (reason && String(reason).trim()) || 'Perubahan dan penyesuaian bahan baku';
  const revUser = revisedBy || existing.nutritionistName || 'Petugas Gizi / Logistik';

  const historyRecord = {
    version: (existing.revisionCount || 0) + 1,
    reason: revReason,
    revisedBy: revUser,
    revisedAt: now,
    snapshotMenuName: existing.menuName,
    snapshotTotalCost: existing.totalCost,
    snapshotTotalWeightKg: existing.totalWeightKg
  };

  const updatedHistory = Array.isArray(existing.revisionHistory) 
    ? [...existing.revisionHistory, historyRecord] 
    : [historyRecord];

  dbStore.nutritionPlans[idx] = {
    ...existing,
    status: 'Revisi',
    revisionReason: revReason,
    revisionCount: (existing.revisionCount || 0) + 1,
    revisionRequestedAt: now,
    revisionRequestedBy: revUser,
    revisionHistory: updatedHistory,
    updatedAt: now
  };

  dbStore.addLog(
    existing.nutritionistId,
    revUser,
    'Perencanaan Bahan',
    'Buka Kunci Revisi Menu',
    `Membuka kunci status Final untuk revisi bahan menu "${existing.menuName}" (${existing.tanggalPelaksanaan}). Alasan: ${revReason}`
  );

  dbStore.addNotification(
    'Perencanaan Bahan',
    `Kunci Menu Dibuka: ${existing.tanggalPelaksanaan}`,
    `Menu "${existing.menuName}" untuk tanggal ${existing.tanggalPelaksanaan} telah dibuka untuk revisi bahan baku. Alasan: ${revReason}`,
    'warning',
    '/perencanaan-bahan'
  );

  res.json({
    success: true,
    message: `Kunci menu "${existing.menuName}" berhasil dibuka untuk revisi bahan baku.`,
    data: dbStore.nutritionPlans[idx]
  });
});

// 9c. UNLOCK / REVISE BY EXECUTION DATE
router.post('/unlock-revision-by-date', (req: Request, res: Response): void => {
  const { tanggalPelaksanaan, reason, revisedBy } = req.body;
  if (!tanggalPelaksanaan) {
    res.status(400).json({ success: false, message: 'Tanggal pelaksanaan wajib disertakan' });
    return;
  }

  const idx = dbStore.nutritionPlans.findIndex(p => p.tanggalPelaksanaan === tanggalPelaksanaan);
  if (idx === -1) {
    res.status(404).json({ success: false, message: `Perencanaan untuk tanggal ${tanggalPelaksanaan} tidak ditemukan` });
    return;
  }

  const existing = dbStore.nutritionPlans[idx];
  const now = new Date().toISOString();
  const revReason = (reason && String(reason).trim()) || 'Perubahan dan penyesuaian bahan baku';
  const revUser = revisedBy || existing.nutritionistName || 'Petugas Gizi / Logistik';

  const historyRecord = {
    version: (existing.revisionCount || 0) + 1,
    reason: revReason,
    revisedBy: revUser,
    revisedAt: now,
    snapshotMenuName: existing.menuName,
    snapshotTotalCost: existing.totalCost,
    snapshotTotalWeightKg: existing.totalWeightKg
  };

  const updatedHistory = Array.isArray(existing.revisionHistory) 
    ? [...existing.revisionHistory, historyRecord] 
    : [historyRecord];

  dbStore.nutritionPlans[idx] = {
    ...existing,
    status: 'Revisi',
    revisionReason: revReason,
    revisionCount: (existing.revisionCount || 0) + 1,
    revisionRequestedAt: now,
    revisionRequestedBy: revUser,
    revisionHistory: updatedHistory,
    updatedAt: now
  };

  // Synchronize unlock to RAB Plan for same execution date
  const targetRabByDate = dbStore.rabPlans.find(r => r.tanggalPelaksanaan === tanggalPelaksanaan);
  if (targetRabByDate) {
    targetRabByDate.status = 'Draft';
    targetRabByDate.updatedAt = now;
  }

  dbStore.addLog(
    existing.nutritionistId,
    revUser,
    'Perencanaan Bahan',
    'Buka Kunci Revisi Menu',
    `Membuka kunci status Final untuk revisi bahan menu "${existing.menuName}" (${existing.tanggalPelaksanaan}). Alasan: ${revReason}`
  );

  dbStore.addNotification(
    'Perencanaan Bahan',
    `Kunci Menu Dibuka: ${existing.tanggalPelaksanaan}`,
    `Menu "${existing.menuName}" untuk tanggal ${existing.tanggalPelaksanaan} telah dibuka untuk revisi bahan baku. Alasan: ${revReason}`,
    'warning',
    '/perencanaan-bahan'
  );

  res.json({
    success: true,
    message: `Kunci menu "${existing.menuName}" untuk tanggal ${tanggalPelaksanaan} berhasil dibuka untuk revisi bahan baku.`,
    data: dbStore.nutritionPlans[idx]
  });
});

// 10. DUPLICATE NUTRITION PLAN
router.post('/:id/duplicate', (req: Request, res: Response): void => {
  const { id } = req.params;
  const { newTanggalPelaksanaan, newTargetGroup } = req.body;

  const original = dbStore.nutritionPlans.find(p => p.id === id);
  if (!original) {
    res.status(404).json({ success: false, message: 'Perencanaan asal tidak ditemukan' });
    return;
  }

  const targetDate = newTanggalPelaksanaan || original.tanggalPelaksanaan;
  const targetGroup = newTargetGroup || original.targetGroup;
  const targetCount = dbStore.getTargetCountForDateAndGroup(targetDate, targetGroup);

  const newPlanId = `PLAN-${targetDate.replace(/-/g, '')}-${String(dbStore.nutritionPlans.length + 1).padStart(3, '0')}`;

  const originalItems = dbStore.nutritionPlanItems.filter(i => i.planId === id);
  const duplicatedItems = originalItems.map((it, idx) => computePlanItem(
    newPlanId,
    original.menuName,
    targetGroup,
    targetCount,
    { ...it, id: undefined },
    idx
  ));

  const totalCost = duplicatedItems.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const totalWeightKg = Number(duplicatedItems.reduce((acc, curr) => acc + curr.requiredKg, 0).toFixed(2));

  const newPlan: NutritionPlan = {
    ...original,
    id: newPlanId,
    tanggalPerencanaan: new Date().toISOString().split('T')[0],
    tanggalPelaksanaan: targetDate,
    targetGroup,
    targetCount,
    status: 'Draft',
    totalCost,
    totalWeightKg,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    finalizedAt: undefined,
    finalizedBy: undefined
  };

  dbStore.nutritionPlans.unshift(newPlan);
  dbStore.nutritionPlanItems.push(...duplicatedItems);

  dbStore.addLog('USR-SYSTEM', 'Ahli Gizi', 'Perencanaan Bahan', 'Duplikasi Perencanaan', `Duplikasi perencanaan ke tanggal ${targetDate}`);

  res.json({
    success: true,
    message: 'Perencanaan berhasil diduplikasi',
    data: {
      ...newPlan,
      items: duplicatedItems
    }
  });
});

// 11. DELETE NUTRITION PLAN
router.delete('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const idx = dbStore.nutritionPlans.findIndex(p => p.id === id);

  if (idx === -1) {
    res.status(404).json({ success: false, message: 'Perencanaan tidak ditemukan' });
    return;
  }

  const removed = dbStore.nutritionPlans.splice(idx, 1)[0];
  dbStore.nutritionPlanItems = dbStore.nutritionPlanItems.filter(i => i.planId !== id);
  syncDeleteDoc('nutritionPlans', id);

  dbStore.addLog('USR-SYSTEM', 'Ahli Gizi', 'Perencanaan Bahan', 'Hapus Perencanaan', `Menghapus perencanaan: ${removed.menuName}`);

  res.json({
    success: true,
    message: `Perencanaan "${removed.menuName}" berhasil dihapus`
  });
});

// 12. GET REKAP & AGGREGATED PENGADAAN
router.get('/rekap/aggregate', (req: Request, res: Response): void => {
  const { tanggal } = req.query;

  let plans = dbStore.nutritionPlans;
  if (tanggal) {
    plans = plans.filter(p => p.tanggalPelaksanaan === tanggal);
  }

  const planIds = plans.map(p => p.id);
  const items = dbStore.nutritionPlanItems.filter(i => planIds.includes(i.planId));

  const rekapMap: Record<string, NutritionPlanRekapItem> = {};

  items.forEach(it => {
    const ing = dbStore.masterBahanPangan.find(b => b.id === it.ingredientId);
    const key = it.ingredientId || it.ingredientName;

    if (!rekapMap[key]) {
      rekapMap[key] = {
        ingredientId: it.ingredientId,
        ingredientName: it.ingredientName,
        category: ing?.kategori || 'Bahan Pangan',
        unit: ing?.satuanPembelian || 'kg',
        totalNetWeightGram: 0,
        totalGrossWeightGram: 0,
        totalRequiredKg: 0,
        pricePerKg: it.pricePerKg,
        totalPrice: 0,
        stockAvailable: it.stockAvailable,
        shortageKg: 0,
        status: 'CUKUP',
        menusInvolved: []
      };
    }

    rekapMap[key].totalNetWeightGram += it.netWeightGram * it.targetCount;
    rekapMap[key].totalGrossWeightGram += it.grossWeightGram * it.targetCount;
    rekapMap[key].totalRequiredKg += it.requiredKg;
    rekapMap[key].totalPrice += it.totalPrice;

    if (!rekapMap[key].menusInvolved.includes(it.menuName)) {
      rekapMap[key].menusInvolved.push(it.menuName);
    }
  });

  // Recompute shortage & status for each aggregate
  const rekapList: NutritionPlanRekapItem[] = Object.values(rekapMap).map(rk => {
    const totalReqKg = Number(rk.totalRequiredKg.toFixed(2));
    const bufferKg = Number((totalReqKg * 0.05).toFixed(2));
    const totalWithBufferKg = Number((totalReqKg + bufferKg).toFixed(2));

    rk.totalRequiredKg = totalReqKg;
    rk.bufferPercent = 5;
    rk.bufferKg = bufferKg;
    rk.totalWithBufferKg = totalWithBufferKg;
    rk.satuanBeli = rk.unit || 'Kg';
    
    // Auto default pembulatan
    if (rk.unit === 'pcs' || rk.unit === 'renteng' || rk.unit === 'ikat') {
      rk.pembulatan = Math.ceil(totalWithBufferKg);
    } else {
      rk.pembulatan = Math.round(totalWithBufferKg);
    }

    rk.shortageKg = Number(Math.max(0, totalWithBufferKg - rk.stockAvailable).toFixed(2));
    
    if (rk.pricePerKg <= 0) {
      rk.status = 'HARGA BELUM ADA';
    } else if (rk.shortageKg > 0) {
      rk.status = 'PERLU PENGADAAN';
    } else {
      rk.status = 'CUKUP';
    }

    return rk;
  });

  const totalRekapCost = rekapList.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const totalRekapKg = Number(rekapList.reduce((acc, curr) => acc + curr.totalRequiredKg, 0).toFixed(2));

  res.json({
    success: true,
    tanggal: tanggal || 'Semua Periode',
    totalIngredients: rekapList.length,
    totalRekapCost,
    totalRekapKg,
    data: rekapList
  });
});

// =========================================================
// 8. RENCANA ANGGARAN BELANJA (RAB) API ENDPOINTS
// =========================================================

// 8.1 Get Live Synced RAB for a specific date
router.get('/rab/sync-context', (req: Request, res: Response): void => {
  const todayStr = new Date().toISOString().split('T')[0];
  const tanggal = (req.query.tanggal as string) || todayStr;

  const hasPlan = dbStore.nutritionPlans.some(p => p.tanggalPelaksanaan === tanggal);
  const hasSavedRab = dbStore.rabPlans.some(
    r => r.tanggalPelaksanaan === tanggal && ((r.itemsBahanBaku && r.itemsBahanBaku.length > 0) || (r.biayaOperasionalItems && r.biayaOperasionalItems.length > 0))
  );
  const rabPlan = dbStore.getOrCreateRABForDate(tanggal);

  res.json({
    success: true,
    hasPlanningActivity: hasPlan || hasSavedRab,
    data: rabPlan,
    message: `RAB tersinkronisasi untuk tanggal ${tanggal}`
  });
});

// 8.2 Calculate RAB simulation on-the-fly with custom inputs
router.post('/rab/calculate', (req: Request, res: Response): void => {
  const { tanggal, targetCounts, tarifConfig, komposisiConfig, itemsBahanBaku, biayaOperasionalItems, biayaKemasanDistribusiItems, cadanganTakTerduga, namaMenu } = req.body;
  const targetDate = tanggal || new Date().toISOString().split('T')[0];

  const calculated = dbStore.calculateRABPlan(targetDate, {
    namaMenu,
    targetCounts,
    tarifConfig,
    komposisiConfig,
    itemsBahanBaku,
    biayaOperasionalItems,
    biayaKemasanDistribusiItems,
    cadanganTakTerduga
  });

  res.json({
    success: true,
    data: calculated
  });
});

// 8.25 Get Global Tarif & Pagu Configuration
router.get('/rab/global-tarif', (req: Request, res: Response): void => {
  res.json({
    success: true,
    data: dbStore.globalTarifConfig
  });
});

// 8.26 Save Global Tarif & Pagu Configuration (Permanent for all menus)
router.post('/rab/global-tarif', async (req: Request, res: Response): Promise<void> => {
  try {
    const updated = dbStore.saveGlobalTarifConfig(req.body);
    await syncSaveDoc('configs', 'globalTarifConfig', updated);
    dbStore.addLog('USR-SYSTEM', req.body.adminName || 'Admin SPPG', 'Perencanaan Anggaran', 'Update Tarif Global', `Mengubah tarif dasar pagu global: Porsi Kecil Rp ${updated.porsiKecil}, Porsi Besar Rp ${updated.porsiBesar}, Balita Rp ${updated.balita}, Bumil/Busui Rp ${updated.bumilBusui}`);
    res.json({
      success: true,
      message: 'Pengaturan Tarif & Pagu berhasil disimpan permanen. Seluruh perencanaan menu otomatis mengikuti tarif ini!',
      data: updated
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Gagal menyimpan pengaturan tarif global', error: error.message });
  }
});

// 8.3 Save or Update RAB Plan
router.post('/rab/save', (req: Request, res: Response): void => {
  const rabData = req.body;
  if (!rabData.tanggalPelaksanaan) {
    res.status(400).json({ success: false, message: 'Tanggal pelaksanaan wajib diisi' });
    return;
  }

  const existingIdx = dbStore.rabPlans.findIndex(r => r.tanggalPelaksanaan === rabData.tanggalPelaksanaan || r.id === rabData.id);
  if (existingIdx >= 0) {
    const existing = dbStore.rabPlans[existingIdx];
    if ((existing.status === 'Final' || existing.status === 'Disetujui') && !req.body.allowRevision) {
      res.status(403).json({
        success: false,
        message: 'RAB dan Biaya Operasional sudah berstatus FINAL & TERKUNCI. Buka kunci terlebih dahulu untuk melakukan perubahan.'
      });
      return;
    }
  }

  const calculated = dbStore.calculateRABPlan(rabData.tanggalPelaksanaan, rabData);

  if (existingIdx >= 0) {
    dbStore.rabPlans[existingIdx] = calculated;
  } else {
    dbStore.rabPlans.push(calculated);
  }

  syncSaveDoc('rabPlans', calculated.id, calculated);

  dbStore.addLog('USR-SYSTEM', 'Ahli Gizi & Bendahara', 'Perencanaan Anggaran', 'Simpan RAB', `Menyimpan RAB ${calculated.id} (${calculated.namaMenu}) - Total Rp ${calculated.grandTotalRAB.toLocaleString('id-ID')}`);

  res.json({
    success: true,
    data: calculated,
    message: 'Rencana Anggaran Belanja (RAB) berhasil disimpan'
  });
});

// 8.4 Approve RAB Plan
router.post('/rab/status', (req: Request, res: Response): void => {
  const { id, tanggal, status, approverName } = req.body;
  const targetRAB = dbStore.rabPlans.find(r => r.id === id || r.tanggalPelaksanaan === tanggal);

  if (!targetRAB) {
    res.status(404).json({ success: false, message: 'Data RAB tidak ditemukan' });
    return;
  }

  targetRAB.status = status || 'Disetujui';
  const now = new Date().toISOString();
  let menuPlan: any = null;
  if (status === 'Disetujui' || status === 'Final') {
    targetRAB.approvedAt = now;
    targetRAB.approvedBy = approverName || 'Sri Rohayu, S. Pd (Kepala SPPG)';

    // Synchronize status to corresponding Nutrition Plan
    menuPlan = dbStore.nutritionPlans.find(p => p.tanggalPelaksanaan === targetRAB.tanggalPelaksanaan);
    if (menuPlan) {
      menuPlan.status = 'Final';
      menuPlan.finalizedAt = now;
      menuPlan.finalizedBy = approverName || 'Sri Rohayu, S. Pd (Kepala SPPG)';
      menuPlan.updatedAt = now;
      syncSaveDoc('nutritionPlans', menuPlan.id, menuPlan);
    }
  } else if (status === 'Revisi' || status === 'Draft') {
    menuPlan = dbStore.nutritionPlans.find(p => p.tanggalPelaksanaan === targetRAB.tanggalPelaksanaan);
    if (menuPlan) {
      menuPlan.status = status;
      menuPlan.updatedAt = now;
      syncSaveDoc('nutritionPlans', menuPlan.id, menuPlan);
    }
  }
  targetRAB.updatedAt = now;
  syncSaveDoc('rabPlans', targetRAB.id, targetRAB);

  dbStore.addLog('USR-SYSTEM', 'Kepala SPPG', 'Perencanaan Anggaran', 'Persetujuan RAB', `Mengubah status RAB ${targetRAB.id} & Perencanaan Menu menjadi ${status}`);

  res.json({
    success: true,
    data: targetRAB,
    message: `Status RAB berhasil diperbarui menjadi ${status}`
  });
});

// 8.5 Get List of All Saved RAB Plans
router.get('/rab/list', (req: Request, res: Response): void => {
  res.json({
    success: true,
    data: dbStore.rabPlans
  });
});

// 9. Purchase Order (PO) 5-Hari Period Aggregation & Management Endpoints
router.get('/po/list', (req: Request, res: Response): void => {
  res.json({
    success: true,
    data: dbStore.getAllPO()
  });
});

router.post('/po/aggregate', (req: Request, res: Response): void => {
  const { startDate, dates, rabBahanBaku, rabOpBarang, operasionalLainnya } = req.body;
  const result = dbStore.aggregatePeriodPO(startDate || new Date().toISOString().split('T')[0], dates, {
    rabBahanBaku,
    rabOpBarang,
    operasionalLainnya
  });
  res.json({
    success: true,
    data: result
  });
});

router.post('/po/save', (req: Request, res: Response): void => {
  const poDoc = dbStore.savePO(req.body);
  syncSaveDoc('purchaseOrders', poDoc.id, poDoc);
  dbStore.addLog('USR-SYSTEM', req.body.pemesan || 'Admin SPPG', 'Purchase Order', 'Simpan PO', `Menyimpan Purchase Order ${poDoc.poNumber} (${poDoc.poType})`);
  res.json({
    success: true,
    data: poDoc,
    message: `Purchase Order ${poDoc.poNumber} berhasil disimpan!`
  });
});

router.post('/po/save-batch', (req: Request, res: Response): void => {
  const batch = req.body.batch || [];
  const saved = dbStore.savePOBatch(batch);
  syncSaveBatch('purchaseOrders', saved);
  dbStore.addLog('USR-SYSTEM', 'Admin SPPG', 'Purchase Order', 'Simpan Paket PO 5-Hari', `Menyimpan ${saved.length} Dokumen PO Harian Paket Periode`);
  res.json({
    success: true,
    data: saved,
    message: `Berhasil menerbitkan ${saved.length} Dokumen PO Harian Paket Periode 5 Hari!`
  });
});

router.post('/po/confirm-admin', (req: Request, res: Response): void => {
  const { poId, confirmedBy, notes } = req.body;
  if (!poId) {
    res.status(400).json({ success: false, message: 'poId wajib dikirim' });
    return;
  }
  const updated = dbStore.confirmPOByAdmin(poId, confirmedBy, notes);
  if (updated) {
    syncSaveDoc('purchaseOrders', updated.id, updated);
    dbStore.addLog('USR-ADMIN', confirmedBy || 'Sri Rohayu, S. Pd', 'Purchase Order', 'Konfirmasi Admin', `Admin mengonfirmasi PO ${updated.poNumber} dan merilis ke Portal Supplier`);
    res.json({
      success: true,
      data: updated,
      message: `PO ${updated.poNumber} berhasil dikonfirmasi oleh Admin dan kini tampil di Status Pemesanan Portal Supplier!`
    });
  } else {
    res.status(404).json({
      success: false,
      message: `Dokumen PO ${poId} tidak ditemukan`
    });
  }
});

router.post('/po/confirm-admin-batch', (req: Request, res: Response): void => {
  const { poIds, confirmedBy, notes } = req.body;
  if (!Array.isArray(poIds) || poIds.length === 0) {
    res.status(400).json({ success: false, message: 'poIds (array) wajib dikirim' });
    return;
  }
  const confirmed = dbStore.confirmPOBatchByAdmin(poIds, confirmedBy, notes);
  syncSaveBatch('purchaseOrders', confirmed);
  dbStore.addLog('USR-ADMIN', confirmedBy || 'Sri Rohayu, S. Pd', 'Purchase Order', 'Konfirmasi Admin Batch', `Admin mengonfirmasi ${confirmed.length} Dokumen PO dan merilis ke Portal Supplier`);
  res.json({
    success: true,
    data: confirmed,
    message: `Berhasil mengonfirmasi ${confirmed.length} PO! Dokumen kini aktif dan muncul di Status Pemesanan Supplier.`
  });
});

router.get('/po/supplier-list', (req: Request, res: Response): void => {
  const list = dbStore.getSupplierPortalPOs();
  res.json({
    success: true,
    data: list
  });
});

router.post('/po/supplier-progress', (req: Request, res: Response): void => {
  const { poId, status, supplierData } = req.body;
  if (!poId || !status) {
    res.status(400).json({ success: false, message: 'poId dan status wajib dikirim' });
    return;
  }
  const updated = dbStore.updatePOSupplierShoppingProgress(poId, status, supplierData);
  if (updated) {
    syncSaveDoc('purchaseOrders', updated.id, updated);
    dbStore.addLog('USR-SUPPLIER', supplierData?.acceptedBy || 'Mitra Supplier SPPG', 'Portal Supplier', `Update Status PO: ${status}`, `Status PO ${updated.poNumber} diperbarui menjadi ${status}`);
    res.json({
      success: true,
      data: updated,
      message: `Status pesanan ${updated.poNumber} berhasil diperbarui menjadi '${status}'!`
    });
  } else {
    res.status(404).json({
      success: false,
      message: `Dokumen PO ${poId} tidak ditemukan`
    });
  }
});

router.post('/po/supplier-progress-batch', (req: Request, res: Response): void => {
  const { poIds, status, supplierData } = req.body;
  if (!Array.isArray(poIds) || poIds.length === 0 || !status) {
    res.status(400).json({ success: false, message: 'poIds (array) dan status wajib dikirim' });
    return;
  }
  const updatedList: any[] = [];
  poIds.forEach((id: string) => {
    const updated = dbStore.updatePOSupplierShoppingProgress(id, status, supplierData);
    if (updated) updatedList.push(updated);
  });
  syncSaveBatch('purchaseOrders', updatedList);
  dbStore.addLog(
    'USR-SUPPLIER',
    supplierData?.acceptedBy || 'Mitra Supplier SPPG',
    'Portal Supplier',
    `Update Status Batch PO: ${status}`,
    `Status ${updatedList.length} PO diperbarui menjadi ${status}`
  );
  res.json({
    success: true,
    data: updatedList,
    message: `Status ${updatedList.length} pesanan berhasil diperbarui menjadi '${status}'!`
  });
});

router.post('/po/confirm-supplier', (req: Request, res: Response): void => {
  const { poId, confirmedBy, notes } = req.body;
  const updated = dbStore.confirmPOBySupplier(poId, confirmedBy, notes);
  if (updated) {
    syncSaveDoc('purchaseOrders', updated.id, updated);
    dbStore.addLog('USR-SYSTEM', confirmedBy || 'Koperasi Zantara', 'Purchase Order', 'Konfirmasi Supplier', `Konfirmasi PO Online ${poId}`);
    res.json({
      success: true,
      data: updated,
      message: `Status PO ${poId} berhasil dikonfirmasi & disetujui oleh Supplier!`
    });
  } else {
    res.status(404).json({
      success: false,
      message: `Dokumen PO ${poId} tidak ditemukan`
    });
  }
});

router.delete('/po/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const deleted = dbStore.deletePO(id);
  if (deleted) {
    syncDeleteDoc('purchaseOrders', id);
  }
  res.json({
    success: deleted,
    message: deleted ? 'Purchase Order berhasil dihapus' : 'Purchase Order tidak ditemukan'
  });
});

export default router;

