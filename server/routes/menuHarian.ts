import { Router, Request, Response } from 'express';
import { dbStore } from '../services/store';
import { MenuHarianRecord } from '../../src/types';
import { syncSaveDoc, syncDeleteDoc } from '../services/syncService';
import { isMysqlConfigured, mysqlMenuHarian, sanitizeMysqlImageUrl } from '../db';
import { requireAuth } from '../middleware/auth';

const router = Router();

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function formatIndonesianDate(dateStr: string): { hari: string; formatted: string } {
  try {
    const parts = dateStr.split('-');
    const d = parts.length === 3
      ? new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
      : new Date(dateStr);
    const hari = NAMA_HARI[d.getDay()] || 'Senin';
    const dateNum = String(d.getDate()).padStart(2, '0');
    const monthName = NAMA_BULAN[d.getMonth()] || 'Januari';
    const year = d.getFullYear();
    return {
      hari,
      formatted: `${hari}, ${dateNum} ${monthName} ${year}`
    };
  } catch {
    return { hari: 'Senin', formatted: dateStr };
  }
}

// GET all menu harian with optional filters
router.get('/', async (req: Request, res: Response): Promise<void> => {
  const { tanggal, startDate, endDate, search } = req.query;

  let results = [...dbStore.menuHarian];
  if (isMysqlConfigured()) {
    try {
      const mysqlRows = await mysqlMenuHarian.list();
      if (Array.isArray(mysqlRows) && mysqlRows.length > 0) {
        const mergedMap = new Map<string, MenuHarianRecord>();
        for (const row of results) mergedMap.set(row.id, row);
        for (const row of mysqlRows as unknown as MenuHarianRecord[]) {
          mergedMap.set(row.id, row);
        }
        results = Array.from(mergedMap.values());
      }
    } catch (err: any) {
      console.warn('[MySQL] Fallback to memory store on GET /menu-harian:', err?.message || err);
    }
  }

  if (tanggal && typeof tanggal === 'string' && tanggal.trim() !== '') {
    results = results.filter(m => m.tanggalOperasional === tanggal.trim());
  }

  if (startDate && typeof startDate === 'string' && startDate.trim() !== '') {
    results = results.filter(m => m.tanggalOperasional >= startDate.trim());
  }

  if (endDate && typeof endDate === 'string' && endDate.trim() !== '') {
    results = results.filter(m => m.tanggalOperasional <= endDate.trim());
  }

  if (search && typeof search === 'string' && search.trim() !== '') {
    const q = search.toLowerCase().trim();
    results = results.filter(m =>
      m.namaMenu?.toLowerCase().includes(q) ||
      m.kategoriPorsi?.toLowerCase().includes(q) ||
      m.catatanGizi?.toLowerCase().includes(q) ||
      m.hariTanggalFormatted?.toLowerCase().includes(q) ||
      m.petugas?.toLowerCase().includes(q)
    );
  }

  results.sort((a, b) => {
    if (a.tanggalOperasional !== b.tanggalOperasional) {
      return b.tanggalOperasional.localeCompare(a.tanggalOperasional);
    }
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  res.json({
    success: true,
    count: results.length,
    data: results
  });
});

// GET single menu harian by ID
router.get('/:id', (req: Request, res: Response): void => {
  const item = dbStore.menuHarian.find(m => m.id === req.params.id);
  if (!item) {
    res.status(404).json({ success: false, message: 'Data menu harian tidak ditemukan' });
    return;
  }
  res.json({ success: true, data: item });
});

const DEFAULT_IDENTITY = {
  namaSppg: 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001',
  yayasan: 'YAYASAN HAFSHAWATY',
  kaSppg: 'Sri Rohayu, S. Pd',
  plog: 'Fitria, S. ST',
  plok: 'Muhammad Fadil, S.Akun',
};

function sanitizePriceItems(raw: unknown): Array<{ nama: string; harga: number }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item: any) => ({
      nama: String(item?.nama || '').trim(),
      harga: Math.max(0, Math.round(Number(item?.harga) || 0)),
    }))
    .filter((item) => item.nama.length > 0 || item.harga > 0);
}

function sanitizeSasaran(raw: any) {
  return {
    tk: Math.max(0, Math.round(Number(raw?.tk) || 0)),
    sd: Math.max(0, Math.round(Number(raw?.sd) || 0)),
    smp: Math.max(0, Math.round(Number(raw?.smp) || 0)),
    sma: Math.max(0, Math.round(Number(raw?.sma) || 0)),
    balita: Math.max(0, Math.round(Number(raw?.balita) || 0)),
    bumil_busui: Math.max(0, Math.round(Number(raw?.bumil_busui ?? raw?.bumilBusui) || 0)),
  };
}

// POST create new menu harian
router.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const {
      tanggalOperasional,
      tanggal,
      namaMenu,
      kategoriPorsi,
      energiKkal,
      proteinGram,
      lemakGram,
      karbohidratGram,
      seratGram,
      giziPorsiBesar,
      gizi_porsi_besar,
      giziPorsiKecil,
      gizi_porsi_kecil,
      rincianKomponen,
      catatanGizi,
      fotoMenuUrl,
      foto_menu,
      image_url,
      fotoFileName,
      fotoFileSizeKb,
      petugas,
    } = body;

    const itemsPorsiKecil = sanitizePriceItems(body.itemsPorsiKecil ?? body.items_porsi_kecil);
    const itemsPorsiBesar = sanitizePriceItems(body.itemsPorsiBesar ?? body.items_porsi_besar);
    const totalHargaKecil = itemsPorsiKecil.reduce((s, it) => s + it.harga, 0);
    const totalHargaBesar = itemsPorsiBesar.reduce((s, it) => s + it.harga, 0);

    const derivedNamaMenu =
      String(namaMenu || '').trim() ||
      (itemsPorsiKecil.length > 0
        ? itemsPorsiKecil.map((i) => i.nama).filter(Boolean).join(', ')
        : itemsPorsiBesar.map((i) => i.nama).filter(Boolean).join(', '));

    if (!derivedNamaMenu) {
      res.status(400).json({ success: false, message: 'Nama Menu atau rincian item menu wajib diisi' });
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const rawTanggal = tanggalOperasional ?? tanggal;
    const finalTanggal = rawTanggal && String(rawTanggal).trim() !== ''
      ? String(rawTanggal).trim()
      : todayStr;
    const { hari, formatted } = formatIndonesianDate(finalTanggal);

    const rawGiziBesar = giziPorsiBesar ?? gizi_porsi_besar ?? {};
    const rawGiziKecil = giziPorsiKecil ?? gizi_porsi_kecil ?? {};

    const parsedBesar = {
      energiKkal: Number(rawGiziBesar?.energiKkal ?? rawGiziBesar?.energi ?? energiKkal) || 0,
      proteinGram: Number(rawGiziBesar?.proteinGram ?? rawGiziBesar?.protein ?? proteinGram) || 0,
      lemakGram: Number(rawGiziBesar?.lemakGram ?? rawGiziBesar?.lemak ?? lemakGram) || 0,
      karbohidratGram: Number(rawGiziBesar?.karbohidratGram ?? rawGiziBesar?.karbo ?? karbohidratGram) || 0,
      seratGram: Number(rawGiziBesar?.seratGram ?? rawGiziBesar?.serat ?? seratGram) || 0,
      keterangan: rawGiziBesar?.keterangan ? String(rawGiziBesar.keterangan).trim() : '',
    };

    const parsedKecil = {
      energiKkal: Number(rawGiziKecil?.energiKkal ?? rawGiziKecil?.energi) || 0,
      proteinGram: Number(rawGiziKecil?.proteinGram ?? rawGiziKecil?.protein) || 0,
      lemakGram: Number(rawGiziKecil?.lemakGram ?? rawGiziKecil?.lemak) || 0,
      karbohidratGram: Number(rawGiziKecil?.karbohidratGram ?? rawGiziKecil?.karbo) || 0,
      seratGram: Number(rawGiziKecil?.seratGram ?? rawGiziKecil?.serat) || 0,
      keterangan: rawGiziKecil?.keterangan ? String(rawGiziKecil.keterangan).trim() : '',
    };

    const sasaran = sanitizeSasaran(body.sasaran);
    const totalDistribusi =
      sasaran.tk + sasaran.sd + sasaran.smp + sasaran.sma + sasaran.balita + sasaran.bumil_busui;

    const finalFotoUrl = sanitizeMysqlImageUrl(fotoMenuUrl ?? foto_menu ?? image_url) || '';

    const newItem = dbStore.addMenuHarian({
      tanggalOperasional: finalTanggal,
      hari,
      hariTanggalFormatted: formatted,
      namaMenu: derivedNamaMenu,
      kategoriPorsi: kategoriPorsi ? String(kategoriPorsi).trim() : 'Porsi Besar & Porsi Kecil',
      namaSppg: String(body.namaSppg ?? body.nama_sppg ?? DEFAULT_IDENTITY.namaSppg).trim() || DEFAULT_IDENTITY.namaSppg,
      yayasan: String(body.yayasan ?? DEFAULT_IDENTITY.yayasan).trim() || DEFAULT_IDENTITY.yayasan,
      kaSppg: String(body.kaSppg ?? body.ka_sppg ?? DEFAULT_IDENTITY.kaSppg).trim() || DEFAULT_IDENTITY.kaSppg,
      plog: String(body.plog ?? DEFAULT_IDENTITY.plog).trim() || DEFAULT_IDENTITY.plog,
      plok: String(body.plok ?? DEFAULT_IDENTITY.plok).trim() || DEFAULT_IDENTITY.plok,
      itemsPorsiKecil,
      itemsPorsiBesar,
      totalHargaKecil,
      totalHargaBesar,
      energiKkal: parsedBesar.energiKkal,
      proteinGram: parsedBesar.proteinGram,
      lemakGram: parsedBesar.lemakGram,
      karbohidratGram: parsedBesar.karbohidratGram,
      seratGram: parsedBesar.seratGram,
      giziPorsiBesar: parsedBesar,
      giziPorsiKecil: parsedKecil,
      sasaran,
      totalDistribusi,
      rincianKomponen: rincianKomponen || {},
      catatanGizi: catatanGizi ? String(catatanGizi).trim() : '',
      fotoMenuUrl: finalFotoUrl,
      fotoFileName: fotoFileName || '',
      fotoFileSizeKb: Number(fotoFileSizeKb) || 0,
      petugas: petugas?.trim() || 'Ahli Gizi SPPG',
      createdBy: petugas?.trim() || 'Ahli Gizi SPPG',
    });

    if (isMysqlConfigured()) {
      await mysqlMenuHarian.upsert(newItem);
    }

    await syncSaveDoc('menuHarian', newItem.id, newItem, {
      name: newItem.petugas,
      userId: 'API-USER'
    });

    dbStore.addLog(
      'SYSTEM',
      newItem.petugas || 'Ahli Gizi SPPG',
      'Menu Harian',
      'Input Form Menu Harian',
      `Menyimpan Menu Harian (${newItem.hariTanggalFormatted}): ${newItem.namaMenu} — Total Distribusi: ${totalDistribusi}`
    );

    dbStore.addNotification(
      'Menu Harian',
      `Menu Harian: ${newItem.hariTanggalFormatted}`,
      `${newItem.namaMenu} (Distribusi: ${totalDistribusi} porsi) berhasil disimpan.`,
      'success',
      '/menu-harian/form'
    );

    res.status(201).json({
      success: true,
      message: 'Data Menu Harian berhasil disimpan',
      data: newItem
    });
  } catch (err: any) {
    console.error('Error in POST /api/v1/menu-harian:', err);
    res.status(500).json({ success: false, message: err?.message || 'Gagal menyimpan data menu harian' });
  }
});

// PUT update menu harian
router.put('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const existingMem = dbStore.menuHarian.find((m) => m.id === id);

    const rawTanggal = body.tanggalOperasional ?? body.tanggal ?? existingMem?.tanggalOperasional;
    const updates: Partial<MenuHarianRecord> = {
      ...body,
    };

    if (rawTanggal) {
      const finalTanggal = String(rawTanggal).trim();
      const { hari, formatted } = formatIndonesianDate(finalTanggal);
      updates.tanggalOperasional = finalTanggal;
      updates.hari = hari;
      updates.hariTanggalFormatted = formatted;
    }

    if (body.itemsPorsiKecil !== undefined || body.items_porsi_kecil !== undefined) {
      const itemsKecil = sanitizePriceItems(body.itemsPorsiKecil ?? body.items_porsi_kecil);
      updates.itemsPorsiKecil = itemsKecil;
      updates.totalHargaKecil = itemsKecil.reduce((s, it) => s + it.harga, 0);
    } else if (existingMem?.itemsPorsiKecil) {
      updates.totalHargaKecil = existingMem.itemsPorsiKecil.reduce((s, it) => s + (Number(it.harga) || 0), 0);
    }

    if (body.itemsPorsiBesar !== undefined || body.items_porsi_besar !== undefined) {
      const itemsBesar = sanitizePriceItems(body.itemsPorsiBesar ?? body.items_porsi_besar);
      updates.itemsPorsiBesar = itemsBesar;
      updates.totalHargaBesar = itemsBesar.reduce((s, it) => s + it.harga, 0);
    } else if (existingMem?.itemsPorsiBesar) {
      updates.totalHargaBesar = existingMem.itemsPorsiBesar.reduce((s, it) => s + (Number(it.harga) || 0), 0);
    }

    if (body.sasaran !== undefined) {
      const sasaran = sanitizeSasaran(body.sasaran);
      updates.sasaran = sasaran;
      updates.totalDistribusi =
        sasaran.tk + sasaran.sd + sasaran.smp + sasaran.sma + sasaran.balita + sasaran.bumil_busui;
    } else if (existingMem?.sasaran) {
      const s = sanitizeSasaran(existingMem.sasaran);
      updates.sasaran = s;
      updates.totalDistribusi = s.tk + s.sd + s.smp + s.sma + s.balita + s.bumil_busui;
    }

    if (body.namaSppg !== undefined || body.nama_sppg !== undefined) {
      updates.namaSppg = String(body.namaSppg ?? body.nama_sppg).trim() || DEFAULT_IDENTITY.namaSppg;
    }
    if (body.yayasan !== undefined) {
      updates.yayasan = String(body.yayasan).trim() || DEFAULT_IDENTITY.yayasan;
    }
    if (body.kaSppg !== undefined || body.ka_sppg !== undefined) {
      updates.kaSppg = String(body.kaSppg ?? body.ka_sppg).trim() || DEFAULT_IDENTITY.kaSppg;
    }
    if (body.plog !== undefined) {
      updates.plog = String(body.plog).trim() || DEFAULT_IDENTITY.plog;
    }
    if (body.plok !== undefined) {
      updates.plok = String(body.plok).trim() || DEFAULT_IDENTITY.plok;
    }

    if (body.fotoMenuUrl !== undefined || body.foto_menu !== undefined || body.image_url !== undefined) {
      updates.fotoMenuUrl = sanitizeMysqlImageUrl(body.fotoMenuUrl ?? body.foto_menu ?? body.image_url) || '';
    }

    const updated = dbStore.updateMenuHarian(id, updates);
    if (!updated) {
      if (isMysqlConfigured()) {
        const upsertedRecord = {
          ...updates,
          id,
          namaMenu: String(updates.namaMenu || 'Menu Harian'),
        } as Record<string, any>;
        await mysqlMenuHarian.upsert(upsertedRecord);
        res.json({ success: true, message: 'Data Menu Harian berhasil diperbarui', data: upsertedRecord });
        return;
      }
      res.status(404).json({ success: false, message: 'Data menu harian tidak ditemukan' });
      return;
    }

    if (isMysqlConfigured()) {
      await mysqlMenuHarian.upsert(updated);
    }

    await syncSaveDoc('menuHarian', id, updated, {
      name: updated.petugas || 'Ahli Gizi SPPG',
      userId: 'API-USER'
    });

    res.json({
      success: true,
      message: 'Data Menu Harian berhasil diperbarui',
      data: updated
    });
  } catch (err: any) {
    console.error('Error in PUT /api/v1/menu-harian/:id:', err);
    res.status(500).json({ success: false, message: err?.message || 'Gagal memperbarui data menu harian' });
  }
});

// DELETE menu harian
router.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const deletedFromMysql = isMysqlConfigured() ? await mysqlMenuHarian.delete(id) : false;
    const deleted = dbStore.deleteMenuHarian(id);
    if (!deleted && !deletedFromMysql) {
      res.status(404).json({ success: false, message: 'Data menu harian tidak ditemukan' });
      return;
    }

    await syncDeleteDoc('menuHarian', id);

    res.json({
      success: true,
      message: 'Data Menu Harian berhasil dihapus'
    });
  } catch (err: any) {
    console.error('Error in DELETE /api/v1/menu-harian/:id:', err);
    res.status(500).json({ success: false, message: err?.message || 'Gagal menghapus data menu harian' });
  }
});

export default router;
