import { Router, Request, Response } from 'express';
import { dbStore } from '../services/store';
import { MasterBarang, StockMovement, StockOpnameSession } from '../../src/types';
import { syncSaveDoc, syncSaveDocNow, syncDeleteDoc, syncDeleteDocNow, runStockTransaction, generateUniqueId } from '../services/syncService';

const router = Router();

function isMasterStokGeneratedMovement(m: StockMovement): boolean {
  const ref = String(m?.referensiNota || '').toUpperCase();
  const ket = String(m?.keterangan || '').toLowerCase();
  const pet = String(m?.petugas || '').toLowerCase();
  return (
    ref.startsWith('HAPUS-') ||
    ket.startsWith('penghapusan master barang') ||
    pet === 'admin master stok' ||
    (m?.jenis === 'Stock Awal' && ref.startsWith('INIT-'))
  );
}

// --- SUMMARY METRICS ---
router.get('/summary', (req: Request, res: Response): void => {
  const barang = dbStore.barang || [];
  const movements = (dbStore.stockMovements || []).filter((m) => !isMasterStokGeneratedMovement(m));
  const sessions = dbStore.opnameSessions || [];

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayStr = (typeof req.query.tanggal === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.tanggal))
    ? req.query.tanggal
    : `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  const totalBarang = barang.length;
  const totalStokPcs = barang.reduce((acc, b) => acc + (Number(b.stokSekarang) || 0), 0);
  const totalNilaiPersediaan = barang.reduce((acc, b) => acc + ((Number(b.stokSekarang) || 0) * (Number(b.hargaSatuan) || 0)), 0);

  const masukHariIni = movements
    .filter(m => m.jenis === 'Masuk' && m.tanggal.startsWith(todayStr))
    .reduce((acc, m) => acc + (Number(m.jumlah) || 0), 0);

  const keluarHariIni = movements
    .filter(m => m.jenis === 'Keluar' && m.tanggal.startsWith(todayStr))
    .reduce((acc, m) => acc + (Number(m.jumlah) || 0), 0);

  const stokRendahCount = 0;
  const opnameTerakhir = sessions.length > 0 ? sessions[0].tanggal : '-';

  res.json({
    success: true,
    data: {
      totalBarang,
      totalStokPcs,
      totalNilaiPersediaan,
      masukHariIni,
      keluarHariIni,
      stokRendahCount,
      opnameTerakhir
    }
  });
});

// --- MASTER BARANG ---
router.get('/barang', async (req: Request, res: Response): Promise<void> => {
  // Bersihkan item stok <= 0 yang sudah memiliki riwayat Keluar/Opname agar tidak menumpuk di master data
  const movements = dbStore.stockMovements || [];
  const exhaustedItems = dbStore.barang.filter((b) => {
    if ((Number(b.stokSekarang) || 0) > 0) return false;
    return movements.some(
      (m) =>
        (m.barangId === b.id || m.kodeBarang === b.kodeBarang) &&
        (m.jenis === 'Keluar' || m.jenis === 'Penyesuaian Opname')
    );
  });

  if (exhaustedItems.length > 0) {
    const exhaustedIds = new Set(exhaustedItems.map((b) => b.id));
    dbStore.barang = dbStore.barang.filter((b) => !exhaustedIds.has(b.id));
    for (const item of exhaustedItems) {
      await syncDeleteDoc('barang', item.id);
    }
  }

  res.json({ success: true, data: dbStore.barang });
});

router.post('/barang', async (req: Request, res: Response): Promise<void> => {
  const { 
    namaBarang, 
    kategoriId, 
    gudangId, 
    satuan, 
    stokMinimal, 
    stokSekarang, 
    stokAwal,
    hargaSatuan,
    sumberSupplier,
    keterangan,
    fotoUrl,
    petugas 
  } = req.body;

  const trimmedNama = typeof namaBarang === 'string' ? namaBarang.trim() : '';
  if (!trimmedNama || !kategoriId || !gudangId) {
    res.status(400).json({ success: false, message: 'Nama Barang, Kategori, dan Gudang wajib diisi.' });
    return;
  }

  const kat = dbStore.kategori.find(k => k.id === kategoriId);
  const gdg = dbStore.gudang.find(g => g.id === gudangId);

  const newId = generateUniqueId('BRG');
  const rawInitStok = typeof stokAwal === 'number' ? stokAwal : Number(stokSekarang);
  const initStok = Number.isFinite(rawInitStok) ? Math.max(0, rawInitStok) : 0;
  const parsedHarga = Number(hargaSatuan);
  const safeHarga = Number.isFinite(parsedHarga) ? Math.max(0, parsedHarga) : 0;

  const newBarang: MasterBarang = {
    id: newId,
    kodeBarang: `BRG-${kat?.kode || 'GEN'}-${Date.now().toString(36).toUpperCase().slice(-4)}`,
    namaBarang: trimmedNama,
    kategoriId,
    kategoriNama: kat?.nama || 'Bahan Baku',
    gudangId,
    gudangNama: gdg?.nama || 'Gudang Utama Central',
    satuan: (typeof satuan === 'string' && satuan.trim()) ? satuan.trim() : 'Pcs',
    stokSekarang: initStok,
    stokAwal: initStok,
    status: 'Aktif',
    hargaSatuan: safeHarga,
    barcode: `8991001${Date.now().toString().slice(-6)}`,
    qrCodeUrl: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BRG-${Date.now()}`,
    sumberSupplier: typeof sumberSupplier === 'string' ? sumberSupplier.trim() : '',
    fotoUrl: typeof fotoUrl === 'string' ? fotoUrl : '',
    keterangan: typeof keterangan === 'string' ? keterangan.trim() : '',
    updatedAt: new Date().toISOString()
  };

  dbStore.barang.unshift(newBarang);
  await syncSaveDoc('barang', newBarang.id, newBarang, { name: petugas });

  dbStore.addLog('USER', petugas || 'Staf Opname', 'Stock Opname', 'Tambah Master Barang', `Menambahkan barang baru di Master Stok: ${trimmedNama} (${newBarang.kodeBarang})`, req.ip);

  res.status(201).json({ success: true, message: 'Master Barang berhasil disimpan', data: newBarang });
});

router.put('/barang/:id', async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const item = dbStore.barang.find(b => b.id === id);

  if (!item) {
    res.status(404).json({ success: false, message: 'Barang tidak ditemukan' });
    return;
  }

  const {
    namaBarang,
    kategoriId,
    gudangId,
    satuan,
    stokSekarang,
    hargaSatuan,
    sumberSupplier,
    keterangan,
    fotoUrl,
    status,
    petugas
  } = req.body;

  if (kategoriId) {
    const kat = dbStore.kategori.find(k => k.id === kategoriId);
    if (kat) {
      item.kategoriId = kategoriId;
      item.kategoriNama = kat.nama;
    }
  }

  if (gudangId) {
    const gdg = dbStore.gudang.find(g => g.id === gudangId);
    if (gdg) {
      item.gudangId = gudangId;
      item.gudangNama = gdg.nama;
    }
  }

  if (typeof namaBarang === 'string' && namaBarang.trim()) item.namaBarang = namaBarang.trim();
  if (typeof satuan === 'string' && satuan.trim()) item.satuan = satuan.trim();
  if (typeof stokSekarang === 'number' && Number.isFinite(stokSekarang)) {
    item.stokSekarang = Math.max(0, Number(stokSekarang));
  }
  if (status) item.status = status;
  if (typeof hargaSatuan === 'number' && Number.isFinite(hargaSatuan)) {
    item.hargaSatuan = Math.max(0, Number(hargaSatuan));
  }
  if (sumberSupplier !== undefined) item.sumberSupplier = typeof sumberSupplier === 'string' ? sumberSupplier.trim() : '';
  if (keterangan !== undefined) item.keterangan = typeof keterangan === 'string' ? keterangan.trim() : '';
  if (fotoUrl !== undefined) item.fotoUrl = fotoUrl;
  item.updatedAt = new Date().toISOString();

  if (item.stokSekarang <= 0) {
    dbStore.barang = dbStore.barang.filter(b => b.id !== item.id);
    await syncDeleteDocNow('barang', item.id);
    dbStore.addLog('USER', petugas || 'Staf Opname', 'Stock Opname', 'Hapus Otomatis Stok 0', `Menghapus otomatis barang "${item.namaBarang}" (${item.kodeBarang}) karena stok akhir 0`, req.ip);
    res.json({ success: true, message: `Barang "${item.namaBarang}" dihapus otomatis karena stok akhir bernilai 0.`, data: item, isPurged: true });
    return;
  }

  await syncSaveDoc('barang', item.id, item, { name: petugas });
  dbStore.addLog('USER', petugas || 'Staf Opname', 'Stock Opname', 'Edit Master Barang', `Mengubah data barang: ${item.namaBarang} (${item.kodeBarang})`, req.ip);

  res.json({ success: true, message: 'Data Barang Berhasil Diperbarui', data: item });
});

router.delete('/barang/:id', async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const idx = dbStore.barang.findIndex(b => b.id === id);

  if (idx === -1) {
    res.status(404).json({ success: false, message: 'Barang tidak ditemukan' });
    return;
  }

  const removed = dbStore.barang.splice(idx, 1)[0];
  await syncDeleteDocNow('barang', id);

  // Penghapusan di Master Stok TIDAK dicatat ke History Barang Masuk maupun History Barang Keluar
  const opPetugas = (req.body && typeof req.body.petugas === 'string' && req.body.petugas.trim()) || 'Admin Master Stok';
  dbStore.addLog('USER', opPetugas, 'Stock Opname', 'Hapus Master Barang', `Menghapus barang dari Master Stok: ${removed.namaBarang} (${removed.kodeBarang})`, req.ip);

  res.json({ success: true, message: `Master Barang "${removed.namaBarang}" berhasil dihapus dari Master Stok.` });
});

// --- STOCK AWAL ADJUSTMENT (TRANSACTIONAL) ---
router.post('/stock-awal', async (req: Request, res: Response): Promise<void> => {
  const { barangId, stokAwal, keterangan, petugas, tanggal } = req.body;
  try {
    const qty = Number(stokAwal) || 0;
    const result = await runStockTransaction({
      barangId,
      jenis: 'Stock Awal',
      jumlah: qty,
      keterangan: keterangan || `Penyesuaian Saldo Stock Awal`,
      petugas: petugas || 'Staf Stock Opname',
      tanggal
    });

    dbStore.addLog('USER', petugas || 'Staf Opname', 'Stock Opname', 'Set Stock Awal', `Pengaturan Stock Awal ${result.updatedBarang.namaBarang} diset ke ${qty}`, req.ip);

    res.status(200).json({ success: true, message: 'Stock Awal berhasil diperbarui', data: { barang: result.updatedBarang, movement: result.movement } });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Gagal memproses stock awal.' });
  }
});

// --- STOCK MOVEMENT (IN / OUT) (TRANSACTIONAL) ---
router.get('/movements', (req: Request, res: Response): void => {
  const cleanMovements = (dbStore.stockMovements || []).filter((m) => !isMasterStokGeneratedMovement(m));
  res.json({ success: true, data: cleanMovements });
});

router.post('/movements', async (req: Request, res: Response): Promise<void> => {
  const { 
    jenis, 
    barangId, 
    jumlah, 
    referensiNota, 
    keterangan, 
    petugas,
    sumberSupplier,
    penerimaTujuan,
    hargaSatuan,
    tanggal,
    tanggalMasuk,
    tanggalKeluar
  } = req.body;

  const customTanggal = tanggal || (jenis === 'Keluar' ? tanggalKeluar : tanggalMasuk) || tanggalMasuk || tanggalKeluar;
  const txJenis = (jenis as any) || 'Masuk';
  const hasNumericPrice = hargaSatuan !== undefined && hargaSatuan !== null && String(hargaSatuan).trim() !== '' && !isNaN(Number(hargaSatuan));
  const resolvedPrice = hasNumericPrice ? Math.max(0, Number(hargaSatuan)) : (txJenis === 'Masuk' ? 0 : undefined);

  try {
    const result = await runStockTransaction({
      barangId,
      jenis: txJenis,
      jumlah: Number(jumlah),
      referensiNota,
      keterangan,
      petugas: petugas || 'Petugas Logistik',
      sumberSupplier,
      penerimaTujuan,
      hargaSatuan: resolvedPrice,
      tanggal: customTanggal
    });

    const isPurged = Boolean(result.updatedBarang && result.updatedBarang.stokSekarang <= 0);
    if (isPurged) {
      dbStore.barang = dbStore.barang.filter(b => b.id !== barangId);
      await syncDeleteDoc('barang', barangId);
    }

    const txDateLabel = result.movement?.tanggal ? ` (Tanggal: ${result.movement.tanggal.split(' ')[0]})` : '';
    dbStore.addLog(
      'USER',
      petugas || 'Staf Opname',
      'Stock Opname',
      `Stok ${jenis}`,
      isPurged
        ? `Transaksi Stok ${jenis} ${jumlah} - ${result.updatedBarang.namaBarang}${txDateLabel} (Stok Akhir 0: Data Barang Otomatis Dihapus dari Master Data)`
        : `Transaksi Stok ${jenis} ${jumlah} - ${result.updatedBarang.namaBarang}${txDateLabel}`,
      req.ip
    );

    res.status(201).json({
      success: true,
      message: isPurged
        ? `Transaksi Pengeluaran Berhasil! Barang "${result.updatedBarang.namaBarang}" telah habis (Stock Akhir 0) dan otomatis dihapus dari daftar barang.`
        : `Transaksi Stok ${jenis} Berhasil`,
      data: {
        movement: result.movement,
        barangUpdated: result.updatedBarang,
        isOutOfStock: isPurged,
        isPurged
      }
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || 'Gagal memproses transaksi stok.' });
  }
});

// --- EDIT STOCK MOVEMENT HISTORY (IN / OUT) ---
router.put('/movements/:id', async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const idx = (dbStore.stockMovements || []).findIndex((m) => m.id === id);

  if (idx === -1) {
    res.status(404).json({ success: false, message: 'Data riwayat transaksi stok tidak ditemukan.' });
    return;
  }

  const existing = dbStore.stockMovements[idx];
  if (isMasterStokGeneratedMovement(existing)) {
    res.status(400).json({ success: false, message: 'Data internal Master Stok tidak dapat diubah dari riwayat transaksi.' });
    return;
  }

  const {
    tanggal,
    referensiNota,
    sumberSupplier,
    penerimaTujuan,
    satuan,
    jumlah,
    hargaSatuan,
    petugas,
    keterangan
  } = req.body;

  // Validate jumlah
  const oldQty = Number(existing.jumlah) || 0;
  const parsedQty = jumlah !== undefined ? Number(jumlah) : oldQty;
  if (!Number.isFinite(parsedQty) || (existing.jenis === 'Masuk' ? parsedQty <= 0 : parsedQty < 0)) {
    res.status(400).json({
      success: false,
      message: existing.jenis === 'Masuk'
        ? 'Jumlah barang masuk harus lebih besar dari 0.'
        : 'Jumlah barang keluar tidak valid (minimal 0).'
    });
    return;
  }

  // Validate hargaSatuan
  const oldPrice = Number(existing.hargaSatuan) || 0;
  const parsedPrice = hargaSatuan !== undefined && hargaSatuan !== null && String(hargaSatuan).trim() !== ''
    ? Number(hargaSatuan)
    : oldPrice;
  if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
    res.status(400).json({ success: false, message: 'Harga satuan tidak boleh bernilai negatif.' });
    return;
  }

  // Validate and format tanggal
  let nextTanggal = existing.tanggal;
  if (typeof tanggal === 'string' && tanggal.trim()) {
    const rawTgl = tanggal.trim();
    const match = rawTgl.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?$/);
    if (!match) {
      res.status(400).json({ success: false, message: 'Format tanggal tidak valid. Gunakan format YYYY-MM-DD.' });
      return;
    }
    const y = Number(match[1]);
    const mo = Number(match[2]);
    const da = Number(match[3]);
    const dt = new Date(y, mo - 1, da);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== da) {
      res.status(400).json({ success: false, message: 'Tanggal tidak valid pada kalender.' });
      return;
    }
    const datePart = `${match[1]}-${match[2]}-${match[3]}`;
    if (match[4] !== undefined && match[5] !== undefined) {
      const hh = Number(match[4]);
      const mm = Number(match[5]);
      if (hh > 23 || mm > 59) {
        res.status(400).json({ success: false, message: 'Format jam transaksi tidak valid.' });
        return;
      }
      nextTanggal = `${datePart} ${match[4]}:${match[5]}`;
    } else {
      const existingTimeMatch = String(existing.tanggal || '').match(/\s(\d{2}:\d{2})$/);
      const timePart = existingTimeMatch ? existingTimeMatch[1] : '08:00';
      nextTanggal = `${datePart} ${timePart}`;
    }
  }

  const deltaQty = parsedQty - oldQty;
  const barangMatch = (dbStore.barang || []).find(
    (b) => b.id === existing.barangId || (existing.kodeBarang && b.kodeBarang === existing.kodeBarang)
  );

  let nextSisaStock = existing.sisaStock;
  const nowIso = new Date().toISOString();
  const opPetugas = (typeof petugas === 'string' && petugas.trim()) ? petugas.trim() : (existing.petugas || 'Petugas Logistik');

  if (barangMatch) {
    const currentStock = Number(barangMatch.stokSekarang) || 0;
    if (existing.jenis === 'Masuk') {
      const updatedStock = currentStock + deltaQty;
      if (updatedStock < 0) {
        res.status(400).json({
          success: false,
          message: `Stok saat ini (${currentStock} ${barangMatch.satuan}) tidak mencukupi untuk mengurangi jumlah masuk sebesar ${Math.abs(deltaQty)}.`
        });
        return;
      }
      barangMatch.stokSekarang = updatedStock;
      if (hargaSatuan !== undefined) {
        barangMatch.hargaSatuan = parsedPrice;
      }
      barangMatch.updatedAt = nowIso;
      nextSisaStock = updatedStock;
      await syncSaveDocNow('barang', barangMatch.id, barangMatch, { name: opPetugas });
    } else if (existing.jenis === 'Keluar') {
      const updatedStock = currentStock - deltaQty;
      if (updatedStock < 0) {
        res.status(400).json({
          success: false,
          message: `Stok saat ini (${currentStock} ${barangMatch.satuan}) tidak mencukupi untuk menambah jumlah keluar sebesar ${deltaQty}.`
        });
        return;
      }
      barangMatch.stokSekarang = updatedStock;
      barangMatch.updatedAt = nowIso;
      nextSisaStock = updatedStock;
      if (updatedStock <= 0) {
        dbStore.barang = dbStore.barang.filter((b) => b.id !== barangMatch.id);
        await syncDeleteDocNow('barang', barangMatch.id);
      } else {
        await syncSaveDocNow('barang', barangMatch.id, barangMatch, { name: opPetugas });
      }
    }
  } else if (existing.sisaStock !== undefined && deltaQty !== 0) {
    if (existing.jenis === 'Masuk') {
      nextSisaStock = Math.max(0, Number(existing.sisaStock) + deltaQty);
    } else if (existing.jenis === 'Keluar') {
      nextSisaStock = Math.max(0, Number(existing.sisaStock) - deltaQty);
    }
  }

  const updatedMovement: StockMovement = {
    ...existing,
    tanggal: nextTanggal,
    referensiNota: typeof referensiNota === 'string' ? referensiNota.trim() : existing.referensiNota,
    sumberSupplier: sumberSupplier !== undefined ? String(sumberSupplier).trim() : existing.sumberSupplier,
    penerimaTujuan: penerimaTujuan !== undefined ? String(penerimaTujuan).trim() : existing.penerimaTujuan,
    satuan: (typeof satuan === 'string' && satuan.trim()) ? satuan.trim() : existing.satuan,
    jumlah: parsedQty,
    hargaSatuan: parsedPrice,
    totalHarga: Math.round(parsedQty * parsedPrice),
    sisaStock: nextSisaStock,
    petugas: opPetugas,
    keterangan: keterangan !== undefined ? String(keterangan).trim() : existing.keterangan,
    updatedAt: nowIso,
    updatedBy: opPetugas
  };

  dbStore.stockMovements[idx] = updatedMovement;
  await syncSaveDocNow('stockMovements', updatedMovement.id, updatedMovement, { name: opPetugas });

  dbStore.addLog(
    'USER',
    opPetugas,
    'Stock Opname',
    `Edit History Barang ${existing.jenis}`,
    `Mengubah riwayat ${existing.jenis} ${updatedMovement.namaBarang} (${updatedMovement.kodeBarang}) - Qty: ${oldQty} -> ${parsedQty}`,
    req.ip
  );

  res.json({
    success: true,
    message: `Riwayat transaksi barang ${existing.jenis.toLowerCase()} berhasil diperbarui.`,
    data: updatedMovement
  });
});

// --- BULK / BATCH STOCK MOVEMENTS ---
router.post('/movements/bulk', async (req: Request, res: Response): Promise<void> => {
  const { items, jenis, referensiNota, sumberSupplier, petugas, keterangan, tanggal, tanggalMasuk, tanggalKeluar } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ success: false, message: 'Daftar barang tidak boleh kosong.' });
    return;
  }

  const typeJenis = jenis || 'Masuk';
  const customTanggal = tanggal || (typeJenis === 'Keluar' ? tanggalKeluar : tanggalMasuk) || tanggalMasuk || tanggalKeluar;

  if (customTanggal && !/^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2})?$/.test(String(customTanggal).trim())) {
    res.status(400).json({ success: false, message: 'Format tanggal tidak valid. Gunakan format YYYY-MM-DD.' });
    return;
  }

  const results: any[] = [];
  const updatedBarang: any[] = [];
  const refNota = referensiNota || `BULK-${(typeJenis || 'IN').toUpperCase()}-${Date.now().toString().slice(-6)}`;
  const opPetugas = petugas || 'Petugas Logistik';

  for (const row of items) {
    const { barangId, namaBarang, kategori, satuan, jumlah, hargaSatuan, sisaStok, lokasi, vendor } = row;
    
    let item = dbStore.barang.find(b => b.id === barangId);
    if (!item && namaBarang) {
      item = dbStore.barang.find(b => b.namaBarang.toLowerCase() === namaBarang.toLowerCase().trim());
    }

    let qty = Number(jumlah);
    const hasPriceProvided =
      hargaSatuan !== undefined &&
      hargaSatuan !== null &&
      String(hargaSatuan).trim() !== '' &&
      !isNaN(Number(hargaSatuan)) &&
      Number(hargaSatuan) >= 0;
    const normalizedRowPrice = hasPriceProvided ? Number(hargaSatuan) : 0;

    // Create new item if it doesn't exist yet
    if (!item && namaBarang) {
      const newId = generateUniqueId('BRG');
      item = {
        id: newId,
        kodeBarang: `ING-${Date.now().toString(36).toUpperCase()}`,
        namaBarang: namaBarang.trim(),
        kategoriId: (kategori || '').toLowerCase().includes('operasional') ? 'KAT-002' : 'KAT-001',
        kategoriNama: (kategori || '').toLowerCase().includes('operasional') ? 'Operasional' : 'Bahan Baku',
        stokSekarang: 0,
        stokMinimal: 0,
        satuan: satuan || 'Pcs',
        hargaSatuan: typeJenis === 'Masuk' ? normalizedRowPrice : (hasPriceProvided ? normalizedRowPrice : 0),
        barcode: `899${Date.now().toString().slice(-8)}`,
        gudangId: 'GDG-01',
        gudangNama: lokasi || 'Gudang Utama',
        updatedAt: new Date().toISOString()
      };
      dbStore.barang.unshift(item);
      await syncSaveDoc('barang', item.id, item, { name: opPetugas });
    } else if (item && typeJenis === 'Masuk') {
      item.hargaSatuan = normalizedRowPrice;
      await syncSaveDoc('barang', item.id, item, { name: opPetugas });
    } else if (item && hasPriceProvided && normalizedRowPrice !== item.hargaSatuan) {
      item.hargaSatuan = normalizedRowPrice;
      await syncSaveDoc('barang', item.id, item, { name: opPetugas });
    }

    if (!item) continue;

    if (typeJenis === 'Keluar' && typeof sisaStok === 'number' && !isNaN(sisaStok)) {
      qty = item.stokSekarang - sisaStok;
    }

    if (isNaN(qty) || qty <= 0) continue;

    try {
      const txResult = await runStockTransaction({
        barangId: item.id,
        jenis: typeJenis,
        jumlah: qty,
        referensiNota: refNota,
        keterangan: keterangan || (typeJenis === 'Masuk' ? 'Penerimaan Massal Restock' : 'Pengeluaran Massal'),
        petugas: opPetugas,
        sumberSupplier: sumberSupplier || vendor || '',
        penerimaTujuan: row.penerimaTujuan || '',
        hargaSatuan: typeJenis === 'Masuk' ? normalizedRowPrice : (hasPriceProvided ? normalizedRowPrice : (Number(item.hargaSatuan) || 0)),
        tanggal: row.tanggal || customTanggal
      });

      if (txResult.updatedBarang && txResult.updatedBarang.stokSekarang <= 0) {
        dbStore.barang = dbStore.barang.filter(b => b.id !== item!.id);
        await syncDeleteDoc('barang', item!.id);
      }

      results.push(txResult.movement);
      updatedBarang.push(txResult.updatedBarang);
    } catch (err: any) {
      console.warn(`Bulk stock skip for ${item.namaBarang}:`, err?.message);
    }
  }

  const txDateLabel = results[0]?.tanggal ? ` (Tanggal: ${results[0].tanggal.split(' ')[0]})` : '';
  dbStore.addLog('USER', opPetugas, 'Stock Opname', `Bulk Stok ${typeJenis}`, `Transaksi Massal ${typeJenis} sebanyak ${results.length} item barang${txDateLabel}`, req.ip);

  res.status(201).json({
    success: true,
    message: `Berhasil memproses ${results.length} transaksi barang ${typeJenis} secara massal!`,
    data: { movements: results, updatedBarang }
  });
});

// --- STOCK OPNAME SESSIONS & ADJUSTMENT (TRANSACTIONAL) ---
router.get('/opname-sessions', (req: Request, res: Response): void => {
  res.json({ success: true, data: dbStore.opnameSessions });
});

router.post('/opname-sessions', async (req: Request, res: Response): Promise<void> => {
  const { gudangId, petugas, items, catatanGeneral } = req.body;
  const gdg = dbStore.gudang.find(g => g.id === gudangId);
  const opPetugas = petugas || 'Tim Stock Opname';

  const session: StockOpnameSession = {
    id: generateUniqueId('SOP'),
    kodeOpname: `SOP-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase().slice(-4)}`,
    tanggal: new Date().toISOString().split('T')[0],
    gudangId: gudangId || 'GDG-001',
    gudangNama: gdg?.nama || 'Gudang Utama Central Enterprise',
    petugas: opPetugas,
    status: 'Selesai',
    items: items || [],
    catatanGeneral: catatanGeneral || 'Sesi perhitungan fisik opname tercatat.'
  };

  // Process adjustments to master barang stocks & create adjustment movement records using transactions
  let autoDeletedCount = 0;
  const deletedItemsInfo: string[] = [];

  if (Array.isArray(items)) {
    for (const it of items) {
      const b = dbStore.barang.find(x => x.id === it.barangId);
      if (!b || typeof it.stokFisik !== 'number') continue;

      const stokLama = Number(b.stokSekarang) || 0;
      const selisih = it.stokFisik - stokLama;

      // RULE: Jika stock barang kosong atau 0, hapus data barang dari Master Barang aktif
      // dan TETAP TEREKAM PADA HISTORY BARANG KELUAR!
      if (it.stokFisik <= 0) {
        const outQty = stokLama > 0 ? stokLama : 0;
        const nowIso = new Date().toISOString();
        const movId = generateUniqueId('MOV');

        const zeroOutMovement: StockMovement = {
          id: movId,
          jenis: 'Keluar',
          barangId: b.id,
          kodeBarang: b.kodeBarang,
          namaBarang: b.namaBarang,
          satuan: b.satuan || 'Pcs',
          jumlah: outQty,
          gudangId: b.gudangId || session.gudangId,
          gudangNama: b.gudangNama || session.gudangNama,
          referensiNota: session.kodeOpname,
          keterangan: `Stock Opname (Stok 0) - Otomatis dihapus dari Master Barang. ${it.catatan || ''}`.trim(),
          tanggal: `${nowIso.split('T')[0]} ${new Date().toTimeString().slice(0, 5)}`,
          petugas: opPetugas,
          hargaSatuan: b.hargaSatuan || 0,
          totalHarga: outQty * (b.hargaSatuan || 0),
          sisaStock: 0,
          createdAt: nowIso,
          createdBy: opPetugas,
          updatedAt: nowIso,
          updatedBy: opPetugas
        };

        dbStore.stockMovements.unshift(zeroOutMovement);
        await syncSaveDoc('stockMovements', zeroOutMovement.id, zeroOutMovement, { name: opPetugas });

        // Hapus barang dari Master Stok aktif karena Stock Akhir = 0
        dbStore.barang = dbStore.barang.filter(x => x.id !== b.id);
        await syncDeleteDoc('barang', b.id);

        autoDeletedCount++;
        deletedItemsInfo.push(`${b.namaBarang} (${b.kodeBarang})`);
      } else if (selisih !== 0) {
        // Normal variance adjustment
        try {
          await runStockTransaction({
            barangId: b.id,
            jenis: 'Penyesuaian Opname',
            jumlah: it.stokFisik,
            referensiNota: session.kodeOpname,
            keterangan: `Penyesuaian Fisik Opname (${selisih > 0 ? '+' : ''}${selisih} ${b.satuan}) - ${it.catatan || 'Koreksi Stok Fisik'}`,
            petugas: opPetugas
          });
        } catch (err: any) {
          console.error(`Opname adjustment error for ${b.namaBarang}:`, err?.message);
        }
      }
    }
  }

  dbStore.opnameSessions.unshift(session);
  await syncSaveDoc('opnameSessions', session.id, session, { name: opPetugas });

  const deleteMsg = autoDeletedCount > 0 
    ? ` (${autoDeletedCount} item stok akhir 0 otomatis dihapus dari daftar barang & dicatat di History Keluar: ${deletedItemsInfo.join(', ')})`
    : '';

  dbStore.addLog('USER', opPetugas, 'Stock Opname', 'Finish Opname Physical', `Menyelesaikan Sesi Stock Opname Kode: ${session.kodeOpname}${deleteMsg}`, req.ip);
  dbStore.addNotification('Stock Opname', 'Stock Opname Physical Selesai', `Sesi opname ${session.kodeOpname} telah diproses.${deleteMsg}`, 'success', '/stock-opname/opname');

  res.status(201).json({ 
    success: true, 
    message: `Sesi Stock Opname berhasil disimpan.${deleteMsg}`, 
    data: session,
    autoDeletedCount,
    deletedItems: deletedItemsInfo
  });
});

// Purge or Archive any zero-stock items from active master barang and record them into History Keluar
router.post('/opname/purge-zero', async (req: Request, res: Response): Promise<void> => {
  const { petugas = 'Admin Logistik', permanentDelete = false } = req.body;
  const zeroItems = dbStore.barang.filter(b => (Number(b.stokSekarang) || 0) <= 0);

  if (zeroItems.length === 0) {
    res.json({ success: true, message: 'Tidak ada barang dengan stok 0 / kosong di Master Stok.', purgedCount: 0 });
    return;
  }

  const purgedNames: string[] = [];
  const nowIso = new Date().toISOString();
  const dateStr = `${nowIso.split('T')[0]} ${new Date().toTimeString().slice(0, 5)}`;

  for (const b of zeroItems) {
    const movId = generateUniqueId('MOV');
    const mov: StockMovement = {
      id: movId,
      jenis: 'Keluar',
      barangId: b.id,
      kodeBarang: b.kodeBarang,
      namaBarang: b.namaBarang,
      satuan: b.satuan || 'Pcs',
      jumlah: 0,
      gudangId: b.gudangId,
      gudangNama: b.gudangNama,
      referensiNota: `OPN-ZERO-${Date.now().toString(36).toUpperCase()}`,
      keterangan: 'Stock Opname: Stok Kosong (0) - Dipindahkan ke Arsip / Status Tidak Aktif',
      tanggal: dateStr,
      petugas,
      hargaSatuan: b.hargaSatuan || 0,
      totalHarga: 0,
      sisaStock: 0,
      createdAt: nowIso,
      createdBy: petugas,
      updatedAt: nowIso,
      updatedBy: petugas
    };

    dbStore.stockMovements.unshift(mov as any);
    await syncSaveDoc('stockMovements', mov.id, mov, { name: petugas });

    if (permanentDelete) {
      const idx = dbStore.barang.findIndex(x => x.id === b.id);
      if (idx !== -1) {
        dbStore.barang.splice(idx, 1);
      }
      await syncDeleteDoc('barang', b.id);
    } else {
      b.stokSekarang = 0;
      b.status = 'Arsip';
      b.updatedAt = nowIso;
      await syncSaveDoc('barang', b.id, b, { name: petugas });
    }
    purgedNames.push(`${b.namaBarang} (${b.kodeBarang})`);
  }

  dbStore.addLog('USER', petugas, 'Stock Opname', 'Arsip Barang Stok Kosong', `Memindahkan ${purgedNames.length} barang stok 0 ke Arsip Tidak Aktif: ${purgedNames.join(', ')}`, req.ip);

  res.json({
    success: true,
    message: `Berhasil memindahkan ${purgedNames.length} barang stok 0 ke Arsip / Status Tidak Aktif. Riwayat tetap tersimpan di History Barang Keluar.`,
    purgedCount: purgedNames.length,
    purgedItems: purgedNames
  });
});

export default router;
