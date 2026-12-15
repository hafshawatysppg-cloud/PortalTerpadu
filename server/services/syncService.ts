import fs from 'node:fs';
import path from 'node:path';
import { dbStore, initialMenus } from './store';
import type { MasterBarang } from '../../src/types';
import {
  getMysqlPool,
  isMysqlConfigured,
  mysqlPortalSettings,
  mysqlDaftarPetugas,
  mysqlAbsensiPetugas,
  mysqlLokasiSppg,
  mysqlMasterBahan,
  pingMysql,
} from '../db';

let isConnected = false;
let lastFullSyncAt = 0;
const SYNC_COOLDOWN_MS = 10 * 60 * 1000;

const operationalSnapshot: Record<string, any> = {};

const SNAPSHOT_DIR = path.resolve(process.cwd(), '.cloud-sync-cache');
const SNAPSHOT_FILE = path.join(SNAPSHOT_DIR, 'db-snapshot.json');
let snapshotSaveTimer: NodeJS.Timeout | null = null;

export function hydrateFromLocalSnapshot(): boolean {
  try {
    if (!fs.existsSync(SNAPSHOT_FILE)) return false;
    const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf8');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;

    if (parsed.collections && typeof parsed.collections === 'object') {
      for (const item of SYNCED_COLLECTIONS) {
        if (parsed.collections[item.key] !== undefined) {
          (dbStore as any)[item.key] = parsed.collections[item.key];
        }
      }
    }
    if (parsed.appStateSync && typeof parsed.appStateSync === 'object') {
      dbStore.appStateSync = { ...dbStore.appStateSync, ...parsed.appStateSync };
    }
    if (parsed.operationalSnapshot && typeof parsed.operationalSnapshot === 'object') {
      Object.assign(operationalSnapshot, parsed.operationalSnapshot);
    }
    if (typeof parsed.lastFullSyncAt === 'number') {
      lastFullSyncAt = parsed.lastFullSyncAt;
    }
    console.log(
      `[MySQL Sync] Hydrated local fallback cache (${Object.keys(dbStore.appStateSync).length} state keys, ${Object.keys(operationalSnapshot).length} operational slices).`
    );
    return true;
  } catch (err: any) {
    console.warn('[MySQL Sync] Failed hydrating fallback cache:', err?.message || err);
    return false;
  }
}

export function saveSnapshotToDiskNow(): void {
  try {
    if (!fs.existsSync(SNAPSHOT_DIR)) {
      fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    }
    const collections: Record<string, any> = {};
    for (const item of SYNCED_COLLECTIONS) {
      collections[item.key] = (dbStore as any)[item.key];
    }
    const payload = {
      savedAt: new Date().toISOString(),
      lastFullSyncAt,
      collections,
      appStateSync: dbStore.appStateSync,
      operationalSnapshot,
    };
    const tmpFile = `${SNAPSHOT_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmpFile, SNAPSHOT_FILE);
  } catch (err: any) {
    console.warn('[MySQL Sync] Failed saving local snapshot cache:', err?.message || err);
  }
}

export function scheduleSnapshotSave(delayMs = 250): void {
  if (snapshotSaveTimer) return;
  snapshotSaveTimer = setTimeout(() => {
    snapshotSaveTimer = null;
    saveSnapshotToDiskNow();
  }, delayMs);
}

export function getAppStateEntries(): Record<string, string> {
  return dbStore.appStateSync || {};
}

export async function saveAppStateEntries(
  entries: Record<string, string | null>,
  userMeta?: { name?: string; userId?: string }
): Promise<number> {
  if (!entries || typeof entries !== 'object') return 0;
  let updatedCount = 0;

  for (const [key, val] of Object.entries(entries)) {
    if (!key || !key.startsWith('sppg_') || key.startsWith('sppg_fs_cache_')) continue;
    if (val === null || val === undefined) {
      if (dbStore.appStateSync[key] !== undefined) {
        delete dbStore.appStateSync[key];
        updatedCount++;
      }
    } else {
      const strVal = typeof val === 'string' ? val : JSON.stringify(val);
      if (dbStore.appStateSync[key] !== strVal) {
        dbStore.appStateSync[key] = strVal;
        updatedCount++;
      }
    }
  }

  if (updatedCount > 0) {
    scheduleSnapshotSave(150);
    if (isMysqlConfigured()) {
      await mysqlPortalSettings
        .upsert('app_state_sync', dbStore.appStateSync, 'app_state', userMeta?.name || 'Web Client')
        .catch(() => {});
    }
  }
  return updatedCount;
}

export function getOperationalSnapshot(): Record<string, any> {
  return operationalSnapshot;
}

export function saveOperationalSnapshotSlices(slices: Record<string, any>): void {
  if (!slices || typeof slices !== 'object') return;
  for (const [k, v] of Object.entries(slices)) {
    if (k && v !== undefined) {
      operationalSnapshot[k] = v;
    }
  }
  scheduleSnapshotSave(150);
  if (isMysqlConfigured()) {
    mysqlPortalSettings
      .upsert('operational_snapshot', operationalSnapshot, 'operational', 'Web Client')
      .catch(() => {});
  }
}

export function getCollectionSnapshot(collectionName: string): any[] | null {
  const entry = SYNCED_COLLECTIONS.find((c) => c.coll === collectionName || c.key === collectionName);
  if (entry) {
    const val = (dbStore as any)[entry.key];
    if (Array.isArray(val)) return val;
  }
  const opVal = operationalSnapshot[collectionName];
  if (Array.isArray(opVal)) return opVal;
  return null;
}

export function saveCollectionSnapshot(collectionName: string, data: any[]): void {
  if (!collectionName || !Array.isArray(data)) return;
  const entry = SYNCED_COLLECTIONS.find((c) => c.coll === collectionName || c.key === collectionName);
  if (entry) {
    (dbStore as any)[entry.key] = data;
  } else {
    operationalSnapshot[collectionName] = data;
  }
  scheduleSnapshotSave(200);
  if (isMysqlConfigured()) {
    const storageKey = `collection:${entry ? entry.coll : collectionName}`;
    mysqlPortalSettings.upsert(storageKey, data, 'collection', 'Web Client').catch(() => {});
  }
}

export function getFirestoreDb() {
  return getMysqlPool();
}

export function getCloudInfo() {
  const configured = isMysqlConfigured();
  const host = (process.env.SQL_HOST || '127.0.0.1').trim() || '127.0.0.1';
  const database = (process.env.SQL_DB_NAME || '').trim() || 'u570823791_sppg';
  const activelyConnected = configured && isConnected;
  return {
    provider: 'mysql',
    isConnected: activelyConnected,
    status: activelyConnected ? 'online' : configured ? 'connecting' : 'local-cache',
    quotaExceeded: false,
    lastQuotaErrorAt: null,
    lastFullSyncAt: lastFullSyncAt ? new Date(lastFullSyncAt).toISOString() : null,
    appStateKeysCount: Object.keys(dbStore.appStateSync || {}).length,
    projectId: host,
    databaseId: database,
    authDomain: host,
    appId: database,
    apiKey: '',
    mysqlConfigured: configured,
    jwtSecretConfigured: Boolean(process.env.JWT_SECRET),
    githubOAuthConfigured: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    syncedCollectionsCount: SYNCED_COLLECTIONS.length,
    collections: SYNCED_COLLECTIONS.map((s) => s.coll),
    mode: activelyConnected
      ? `MySQL Hostinger (${database})`
      : 'MySQL Server (Menunggu Konfigurasi Hostinger .env)',
    writeQueue: getQueueStatus(),
  };
}

export async function testFirestoreConnection(): Promise<{
  success: boolean;
  latencyMs: number;
  message: string;
  projectId?: string;
  databaseId?: string;
  probeTimestamp?: string;
}> {
  const probe = await pingMysql();
  isConnected = probe.connected;

  if (!probe.configured) {
    return {
      success: false,
      latencyMs: probe.latencyMs,
      message: 'Variabel SQL_USER dan SQL_DB_NAME belum diisi pada environment server.',
      projectId: probe.host,
      databaseId: probe.database || 'local-cache',
    };
  }

  if (!probe.connected) {
    return {
      success: false,
      latencyMs: probe.latencyMs,
      message: probe.error || 'Gagal terhubung ke server MySQL Hostinger',
      projectId: probe.host,
      databaseId: probe.database,
    };
  }

  return {
    success: true,
    latencyMs: probe.latencyMs,
    message: `Terhubung ke MySQL Hostinger (${probe.database})!`,
    projectId: probe.host,
    databaseId: probe.database,
    probeTimestamp: new Date().toISOString(),
  };
}

// Asynchronous Write-Behind Queue -> MySQL portal_settings
interface PendingWriteItem {
  type: 'set' | 'delete';
  collectionName: string;
  docId: string;
  data?: any;
  userMeta?: { name?: string; userId?: string };
  queuedAt: number;
}

const pendingWriteQueue = new Map<string, PendingWriteItem>();
let flushTimeout: NodeJS.Timeout | null = null;
let isFlushing = false;
let totalWritesQueued = 0;
let totalWritesCommitted = 0;
let writeErrors = 0;

export function getQueueStatus() {
  return {
    pendingCount: pendingWriteQueue.size,
    totalQueued: totalWritesQueued,
    totalCommitted: totalWritesCommitted,
    errors: writeErrors,
    isFlushing,
  };
}

function scheduleFlush(delayMs = 25) {
  if (flushTimeout) return;
  flushTimeout = setTimeout(async () => {
    flushTimeout = null;
    await flushWriteQueue();
  }, delayMs);
}

export async function flushWriteQueue(): Promise<void> {
  if (isFlushing || pendingWriteQueue.size === 0) return;

  isFlushing = true;
  try {
    const entries = Array.from(pendingWriteQueue.entries());
    const touchedCollections = new Set<string>();

    for (const [key, item] of entries) {
      const collEntry = SYNCED_COLLECTIONS.find(
        (c) => c.coll === item.collectionName || c.key === item.collectionName
      );
      const targetKey = collEntry ? collEntry.coll : item.collectionName;

      if (collEntry?.isSingleDoc) {
        if (item.type === 'set') {
          (dbStore as any)[collEntry.key] = item.data;
        }
      } else if (collEntry) {
        const arr: any[] = Array.isArray((dbStore as any)[collEntry.key])
          ? (dbStore as any)[collEntry.key]
          : [];
        if (item.type === 'delete') {
          (dbStore as any)[collEntry.key] = arr.filter((d: any) => d?.id !== item.docId);
        } else {
          const idx = arr.findIndex((d: any) => d?.id === item.docId);
          const nextDoc = { ...(item.data || {}), id: item.docId };
          if (idx >= 0) {
            arr[idx] = nextDoc;
          } else {
            arr.unshift(nextDoc);
          }
          (dbStore as any)[collEntry.key] = arr;
        }
      } else {
        const arr: any[] = Array.isArray(operationalSnapshot[targetKey])
          ? operationalSnapshot[targetKey]
          : [];
        if (item.type === 'delete') {
          operationalSnapshot[targetKey] = arr.filter((d: any) => d?.id !== item.docId);
        } else {
          const idx = arr.findIndex((d: any) => d?.id === item.docId);
          const nextDoc = { ...(item.data || {}), id: item.docId };
          if (idx >= 0) {
            arr[idx] = nextDoc;
          } else {
            arr.unshift(nextDoc);
          }
          operationalSnapshot[targetKey] = arr;
        }
      }

      touchedCollections.add(targetKey);
      pendingWriteQueue.delete(key);
    }

    if (isMysqlConfigured() && touchedCollections.size > 0) {
      for (const coll of touchedCollections) {
        try {
          const entry = SYNCED_COLLECTIONS.find((c) => c.coll === coll || c.key === coll);
          const payload = entry
            ? (dbStore as any)[entry.key]
            : operationalSnapshot[coll] || [];
          await mysqlPortalSettings.upsert(`collection:${coll}`, payload, 'collection', 'Portal SPPG');
          totalWritesCommitted++;
        } catch (err: any) {
          writeErrors++;
          console.warn(`[MySQL Sync] Error persisting collection ${coll}:`, err?.message || err);
        }
      }
      isConnected = true;
    }

    scheduleSnapshotSave(100);
  } finally {
    isFlushing = false;
    if (pendingWriteQueue.size > 0) {
      scheduleFlush(30);
    }
  }
}

export async function syncSaveDoc(
  collectionName: string,
  docId: string,
  data: any,
  userMeta?: { name?: string; userId?: string }
): Promise<void> {
  if (!collectionName || !docId) return;
  totalWritesQueued++;
  const key = `${collectionName}/${docId}`;
  pendingWriteQueue.set(key, {
    type: 'set',
    collectionName,
    docId,
    data,
    userMeta,
    queuedAt: Date.now(),
  });
  scheduleSnapshotSave();
  scheduleFlush(25);
}

export async function syncSaveBatch(
  collectionName: string,
  items: Array<{ id: string; data?: any; [key: string]: any }>,
  userMeta?: { name?: string; userId?: string }
): Promise<void> {
  if (!collectionName || !items || items.length === 0) return;
  for (const rawItem of items) {
    const docId = rawItem.id;
    if (!docId) continue;
    const rawData = rawItem.data !== undefined ? rawItem.data : rawItem;
    totalWritesQueued++;
    const key = `${collectionName}/${docId}`;
    pendingWriteQueue.set(key, {
      type: 'set',
      collectionName,
      docId,
      data: rawData,
      userMeta,
      queuedAt: Date.now(),
    });
  }
  scheduleSnapshotSave();
  scheduleFlush(25);
}

export async function syncDeleteDoc(collectionName: string, docId: string): Promise<void> {
  if (!collectionName || !docId) return;
  totalWritesQueued++;
  const key = `${collectionName}/${docId}`;
  pendingWriteQueue.set(key, {
    type: 'delete',
    collectionName,
    docId,
    queuedAt: Date.now(),
  });
  scheduleSnapshotSave();
  scheduleFlush(25);
}

export async function syncSaveDocNow(
  collectionName: string,
  docId: string,
  data: any,
  userMeta?: { name?: string; userId?: string }
): Promise<void> {
  await syncSaveDoc(collectionName, docId, data, userMeta);
  if (flushTimeout) {
    clearTimeout(flushTimeout);
    flushTimeout = null;
  }
  await flushWriteQueue();
  saveSnapshotToDiskNow();
}

export async function syncSaveBatchNow(
  collectionName: string,
  items: Array<{ id: string; data?: any; [key: string]: any }>,
  userMeta?: { name?: string; userId?: string }
): Promise<void> {
  await syncSaveBatch(collectionName, items, userMeta);
  if (flushTimeout) {
    clearTimeout(flushTimeout);
    flushTimeout = null;
  }
  await flushWriteQueue();
  saveSnapshotToDiskNow();
}

export async function syncDeleteDocNow(collectionName: string, docId: string): Promise<void> {
  await syncDeleteDoc(collectionName, docId);
  if (flushTimeout) {
    clearTimeout(flushTimeout);
    flushTimeout = null;
  }
  await flushWriteQueue();
  saveSnapshotToDiskNow();
}

export function generateUniqueId(prefix: string): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `${prefix}-${timestamp}-${randomPart}`;
}

/**
 * ATOMIC STOCK MOVEMENT HANDLER (MySQL Server + Local Store Fallback):
 * Enforces: STOK AKHIR = STOK AWAL + BARANG MASUK - BARANG KELUAR ± PENYESUAIAN
 */
function normalizeStockTanggal(customTanggal?: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const currentTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const currentLocalDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  if (!customTanggal || !String(customTanggal).trim()) {
    return `${currentLocalDate} ${currentTime}`;
  }

  const raw = String(customTanggal).trim();
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?$/);
  if (!match) {
    throw new Error('Format tanggal tidak valid. Gunakan format YYYY-MM-DD.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    throw new Error('Tanggal transaksi tidak valid pada kalender.');
  }

  const datePart = `${match[1]}-${match[2]}-${match[3]}`;
  if (match[4] !== undefined && match[5] !== undefined) {
    const hh = Number(match[4]);
    const mm = Number(match[5]);
    if (hh > 23 || mm > 59) {
      throw new Error('Format jam transaksi tidak valid.');
    }
    return `${datePart} ${match[4]}:${match[5]}`;
  }

  return `${datePart} ${currentTime}`;
}

export async function runStockTransaction(params: {
  barangId: string;
  jenis: 'Masuk' | 'Keluar' | 'Penyesuaian Opname' | 'Stock Awal';
  jumlah: number;
  referensiNota?: string;
  keterangan?: string;
  petugas?: string;
  sumberSupplier?: string;
  penerimaTujuan?: string;
  hargaSatuan?: number;
  customMovementId?: string;
  tanggal?: string;
}) {
  const {
    barangId,
    jenis,
    jumlah,
    referensiNota,
    keterangan,
    petugas = 'Petugas Logistik',
    sumberSupplier = '',
    penerimaTujuan = '',
    hargaSatuan,
    customMovementId,
    tanggal: customTanggal,
  } = params;

  const now = new Date();
  const nowIso = now.toISOString();
  const tanggal = normalizeStockTanggal(customTanggal);
  const movementId = customMovementId || generateUniqueId('MOV');

  const itemData: MasterBarang | null = dbStore.barang.find((b) => b.id === barangId) || null;
  if (!itemData) {
    throw new Error(`Barang dengan ID "${barangId}" tidak ditemukan.`);
  }

  const currentStock = Number(itemData.stokSekarang) || 0;
  const qty = Number(jumlah);
  if (isNaN(qty) || (jenis !== 'Stock Awal' && jenis !== 'Penyesuaian Opname' && qty <= 0)) {
    throw new Error('Jumlah barang harus berupa angka positif.');
  }
  if (jenis === 'Keluar' && currentStock < qty) {
    throw new Error(
      `Stok tidak mencukupi! Stok saat ini ${currentStock} ${itemData.satuan}, permintaan keluar: ${qty} ${itemData.satuan}.`
    );
  }

  let newStock = currentStock;
  if (jenis === 'Masuk') newStock = currentStock + qty;
  else if (jenis === 'Keluar') newStock = currentStock - qty;
  else if (jenis === 'Stock Awal' || jenis === 'Penyesuaian Opname') newStock = qty;

  const unitPrice = typeof hargaSatuan === 'number' && !isNaN(hargaSatuan)
    ? Math.max(0, hargaSatuan)
    : (jenis === 'Masuk' ? 0 : (Number(itemData.hargaSatuan) || 0));
  const effectiveDelta =
    jenis === 'Stock Awal' || jenis === 'Penyesuaian Opname' ? Math.abs(qty - currentStock) : qty;

  const updatedBarang: MasterBarang = {
    ...itemData,
    stokSekarang: newStock,
    hargaSatuan: jenis === 'Masuk' ? unitPrice : (Number(itemData.hargaSatuan) || 0),
    updatedAt: nowIso,
  };

  const movement = {
    id: movementId,
    jenis,
    barangId: itemData.id,
    kodeBarang: itemData.kodeBarang,
    namaBarang: itemData.namaBarang,
    satuan: itemData.satuan || 'Pcs',
    jumlah: effectiveDelta,
    gudangId: itemData.gudangId || 'GDG-001',
    gudangNama: itemData.gudangNama || 'Gudang Utama',
    referensiNota: referensiNota || `REF-${now.getTime().toString().slice(-6)}`,
    keterangan: keterangan || `Transaksi Stok ${jenis}`,
    tanggal,
    petugas,
    sumberSupplier,
    penerimaTujuan,
    hargaSatuan: unitPrice,
    totalHarga: effectiveDelta * unitPrice,
    sisaStock: newStock,
    createdAt: nowIso,
    createdBy: petugas,
    updatedAt: nowIso,
    updatedBy: petugas,
  };

  const localIdx = dbStore.barang.findIndex((b) => b.id === barangId);
  if (localIdx >= 0) {
    dbStore.barang[localIdx] = updatedBarang;
  } else {
    dbStore.barang.unshift(updatedBarang);
  }
  dbStore.stockMovements.unshift(movement as any);

  await syncSaveDocNow('barang', barangId, updatedBarang, { name: petugas });
  await syncSaveDocNow('stockMovements', movementId, movement, { name: petugas });

  return { updatedBarang, movement };
}

export const SYNCED_COLLECTIONS = [
  { key: 'users', coll: 'users' },
  { key: 'roles', coll: 'roles' },
  { key: 'pegawai', coll: 'pegawai' },
  { key: 'divisi', coll: 'divisi' },
  { key: 'jabatan', coll: 'jabatan' },
  { key: 'gudang', coll: 'gudang' },
  { key: 'kategori', coll: 'kategori' },
  { key: 'instansi', coll: 'instansi' },
  { key: 'kendaraan', coll: 'kendaraan' },
  { key: 'laporanBbm', coll: 'laporanBbm' },
  { key: 'barang', coll: 'barang' },
  { key: 'barangDatang', coll: 'barangDatang' },
  { key: 'menuHarian', coll: 'menuHarian' },
  { key: 'stockMovements', coll: 'stockMovements' },
  { key: 'opnameSessions', coll: 'opnameSessions' },
  { key: 'tugasDivisiRecords', coll: 'tugasDivisi' },
  { key: 'taskTemplates', coll: 'taskTemplates' },
  { key: 'waDivisiSettings', coll: 'whatsappDivisiSettings' },
  { key: 'beneficiaryGroups', coll: 'beneficiaryGroups' },
  { key: 'beneficiaryLocations', coll: 'beneficiaryLocations' },
  { key: 'dailyBeneficiaryRecords', coll: 'dailyBeneficiaryRecords' },
  { key: 'beneficiaryAuditLogs', coll: 'beneficiaryAuditLogs' },
  { key: 'bastDocuments', coll: 'bastDocuments' },
  { key: 'drivers', coll: 'drivers' },
  { key: 'distributionReports', coll: 'distributionReports' },
  { key: 'suratMasuk', coll: 'suratMasuk' },
  { key: 'suratKeluar', coll: 'suratKeluar' },
  { key: 'disposisi', coll: 'disposisi' },
  { key: 'templateSurat', coll: 'templateSurat' },
  { key: 'masterBahanPangan', coll: 'masterBahanPangan' },
  { key: 'masterMenuResep', coll: 'masterMenuResep' },
  { key: 'nutritionPlans', coll: 'nutritionPlans' },
  { key: 'rabPlans', coll: 'rabPlans' },
  { key: 'purchaseOrders', coll: 'purchaseOrders' },
  { key: 'suppliers', coll: 'suppliers' },
  { key: 'notifications', coll: 'notifications' },
  { key: 'activityLogs', coll: 'activityLogs' },
  { key: 'menus', coll: 'menus' },
  { key: 'foodWasteRecords', coll: 'foodWasteRecords' },
  { key: 'petugasList', coll: 'petugasList' },
  { key: 'absensiPetugasRecords', coll: 'absensiPetugasRecords' },
  { key: 'slipGajiList', coll: 'slipGajiList' },
  { key: 'rekapAbsensiList', coll: 'rekapAbsensiList' },
  { key: 'suhuPengolahan', coll: 'suhu_pengolahan_v2' },
  { key: 'suhuMasukOmpreng', coll: 'suhu_masuk_ompreng_v2' },
  { key: 'organoleptikRecords', coll: 'organoleptik_v1' },
  { key: 'settings', coll: 'settings', isSingleDoc: true },
  { key: 'documentTemplate', coll: 'documentTemplate', isSingleDoc: true },
  { key: 'pengaturanLokasiSppg', coll: 'pengaturanLokasiSppg', isSingleDoc: true },
];

let isSyncing = false;

export async function initFirestoreSync(force = false) {
  if (isSyncing) return;

  const hadLocalSnapshot = hydrateFromLocalSnapshot();

  if (!force && hadLocalSnapshot && lastFullSyncAt > 0 && Date.now() - lastFullSyncAt < SYNC_COOLDOWN_MS) {
    return;
  }

  if (!isMysqlConfigured()) {
    dbStore.sanitizeCategories();
    saveSnapshotToDiskNow();
    return;
  }

  isSyncing = true;
  try {
    const probe = await pingMysql();
    isConnected = probe.connected;
    if (!probe.connected) {
      dbStore.sanitizeCategories();
      saveSnapshotToDiskNow();
      return;
    }

    const storedSettings = await mysqlPortalSettings.list();
    if (Array.isArray(storedSettings)) {
      const byKey = new Map(storedSettings.map((s) => [s.key, s.payload]));

      for (const item of SYNCED_COLLECTIONS) {
        const storageKey = `collection:${item.coll}`;
        const existingPayload = byKey.get(storageKey);
        if (existingPayload !== undefined && existingPayload !== null) {
          if (item.isSingleDoc && typeof existingPayload === 'object') {
            (dbStore as any)[item.key] = existingPayload;
          } else if (Array.isArray(existingPayload)) {
            (dbStore as any)[item.key] = existingPayload;
          }
        } else {
          const initialPayload = (dbStore as any)[item.key];
          if (initialPayload !== undefined) {
            await mysqlPortalSettings.upsert(storageKey, initialPayload, 'collection', 'System Seed');
          }
        }
      }

      const appStatePayload = byKey.get('app_state_sync');
      if (appStatePayload && typeof appStatePayload === 'object') {
        dbStore.appStateSync = { ...dbStore.appStateSync, ...appStatePayload };
      }

      const opPayload = byKey.get('operational_snapshot');
      if (opPayload && typeof opPayload === 'object') {
        Object.assign(operationalSnapshot, opPayload);
      }
    }

    for (const defMenu of initialMenus) {
      if (!dbStore.menus.some((m) => m.id === defMenu.id || m.path === defMenu.path)) {
        dbStore.menus.push({ ...defMenu });
      }
    }

    // Sinkronisasi tabel MySQL khusus: daftar_petugas, pengaturan_lokasi_sppg, absensi_petugas
    dbStore.ensurePetugasCodes();
    try {
      const mysqlPetugas = await mysqlDaftarPetugas.list();
      if (Array.isArray(mysqlPetugas) && mysqlPetugas.length > 0) {
        const byId = new Map(dbStore.petugasList.map((p) => [p.id, p]));
        for (const mp of mysqlPetugas) {
          byId.set(mp.id, { ...byId.get(mp.id), ...mp });
        }
        dbStore.petugasList = Array.from(byId.values());
        dbStore.ensurePetugasCodes();
      } else if (dbStore.petugasList.length > 0) {
        await mysqlDaftarPetugas.upsertBatch(dbStore.petugasList);
      }

      const mysqlLoc = await mysqlLokasiSppg.get();
      if (mysqlLoc) {
        dbStore.saveLokasiSppg({
          ...mysqlLoc,
          radiusMeter: 15,
        });
      } else {
        await mysqlLokasiSppg.upsert(dbStore.getLokasiSppg());
      }

      const mysqlAbs = await mysqlAbsensiPetugas.list();
      if (Array.isArray(mysqlAbs) && mysqlAbs.length > 0) {
        const existingIds = new Set(mysqlAbs.map((a) => a.id));
        const extraLocal = dbStore.absensiPetugasRecords.filter((a) => !existingIds.has(a.id));
        dbStore.absensiPetugasRecords = [...mysqlAbs, ...extraLocal];
      }

      const mysqlBahanList = await mysqlMasterBahan.list();
      if (Array.isArray(mysqlBahanList) && mysqlBahanList.length > 0) {
        const mysqlNorms = new Set(
          mysqlBahanList.map((b) => b.namaBahan.trim().replace(/\s+/g, ' ').toLowerCase())
        );
        const missingLocal = dbStore.masterBahanPangan.filter(
          (b) => !mysqlNorms.has(b.namaBahan.trim().replace(/\s+/g, ' ').toLowerCase())
        );
        if (missingLocal.length > 0) {
          const synced = await mysqlMasterBahan.bulkUpsert(missingLocal, 'skip');
          dbStore.masterBahanPangan = synced.items;
        } else {
          dbStore.masterBahanPangan = mysqlBahanList;
        }
      } else if (dbStore.masterBahanPangan.length > 0) {
        const seeded = await mysqlMasterBahan.bulkUpsert(dbStore.masterBahanPangan, 'skip');
        dbStore.masterBahanPangan = seeded.items;
      }
    } catch (tableErr: any) {
      console.warn('[MySQL Sync] Notice tabel petugas/absensi/master_bahan:', tableErr?.message || tableErr);
    }

    dbStore.sanitizeCategories();
    lastFullSyncAt = Date.now();
    saveSnapshotToDiskNow();
    console.log(
      `[MySQL Sync] Sinkronisasi penuh dengan MySQL Hostinger selesai (${SYNCED_COLLECTIONS.length} koleksi).`
    );
  } catch (err: any) {
    console.warn('[MySQL Sync] Notice:', err?.message || err);
  } finally {
    isSyncing = false;
  }
}
