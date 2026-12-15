import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { dbStore, JWT_SECRET } from '../services/store';
import {
  isMysqlConfigured,
  mysqlPortalSettings,
  sanitizeMysqlImageUrl,
} from '../db';
import type { PortalSettings } from '../../src/types/index';

const router = Router();
const PORTAL_MAIN_SETTINGS_KEY = 'portal_main_settings';

function resolveActorName(req: Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1]?.trim();
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as { nama?: string; username?: string };
        if (decoded?.nama || decoded?.username) {
          return String(decoded.nama || decoded.username);
        }
      } catch {
        // Fallback ke header atau default
      }
    }
  }
  const headerName = req.headers['x-user-name'];
  if (typeof headerName === 'string' && headerName.trim()) {
    return headerName.trim().slice(0, 120);
  }
  return 'System Administrator';
}

function buildUpdatedSettings(current: PortalSettings, rawBody: Record<string, any>): PortalSettings {
  const body = rawBody && typeof rawBody === 'object' ? rawBody : {};
  const next: PortalSettings = {
    ...current,
  };

  if (typeof body.namaPortal === 'string') {
    next.namaPortal = body.namaPortal.trim() || current.namaPortal;
  }
  if (typeof body.deskripsi === 'string') {
    next.deskripsi = body.deskripsi.trim();
  }
  if (body.logoUrl !== undefined) {
    next.logoUrl =
      body.logoUrl === null || body.logoUrl === ''
        ? ''
        : sanitizeMysqlImageUrl(body.logoUrl, 2_000_000) || current.logoUrl;
  }
  if (body.dashboardBackgroundUrl !== undefined) {
    next.dashboardBackgroundUrl =
      body.dashboardBackgroundUrl === null || body.dashboardBackgroundUrl === ''
        ? ''
        : sanitizeMysqlImageUrl(body.dashboardBackgroundUrl, 4_000_000);
  }
  if (body.theme === 'light' || body.theme === 'dark' || body.theme === 'system') {
    next.theme = body.theme;
  }
  if (typeof body.primaryColor === 'string' && body.primaryColor.trim()) {
    next.primaryColor = body.primaryColor.trim().slice(0, 32);
  }
  if (typeof body.smtpHost === 'string') {
    next.smtpHost = body.smtpHost.trim();
  }
  if (body.smtpPort !== undefined && !Number.isNaN(Number(body.smtpPort))) {
    next.smtpPort = Number(body.smtpPort);
  }
  if (typeof body.smtpUser === 'string') {
    next.smtpUser = body.smtpUser.trim();
  }
  if (typeof body.maintenanceMode === 'boolean') {
    next.maintenanceMode = body.maintenanceMode;
  }
  if (body.sessionTimeoutMinutes !== undefined && !Number.isNaN(Number(body.sessionTimeoutMinutes))) {
    next.sessionTimeoutMinutes = Number(body.sessionTimeoutMinutes);
  }
  if (body.rateLimitPerMin !== undefined && !Number.isNaN(Number(body.rateLimitPerMin))) {
    next.rateLimitPerMin = Number(body.rateLimitPerMin);
  }

  return next;
}

// Get Portal Settings (reads from MySQL portal_settings if available)
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    if (isMysqlConfigured()) {
      const saved = await mysqlPortalSettings.get(PORTAL_MAIN_SETTINGS_KEY);
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        dbStore.settings = buildUpdatedSettings(dbStore.settings, saved);
        res.json({ success: true, source: 'mysql', data: dbStore.settings });
        return;
      }
    }
  } catch (err: any) {
    console.warn('[Settings] Gagal membaca pengaturan portal dari MySQL:', err?.message || err);
  }

  res.json({ success: true, source: 'memory', data: dbStore.settings });
});

async function handleUpsertPortalSettings(req: Request, res: Response): Promise<void> {
  try {
    const rawBody = req.body && typeof req.body === 'object' ? req.body : {};

    // Hydrate latest MySQL baseline before merging partial/full updates
    let currentSettings = dbStore.settings;
    if (isMysqlConfigured()) {
      try {
        const existing = await mysqlPortalSettings.get(PORTAL_MAIN_SETTINGS_KEY);
        if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
          currentSettings = buildUpdatedSettings(currentSettings, existing);
        }
      } catch {
        // Ignore transient read failure and continue with in-memory baseline
      }
    }

    const nextSettings = buildUpdatedSettings(currentSettings, rawBody);
    dbStore.settings = nextSettings;

    const actor = resolveActorName(req);
    let persistedToMysql = false;
    if (isMysqlConfigured()) {
      persistedToMysql = await mysqlPortalSettings.upsert(
        PORTAL_MAIN_SETTINGS_KEY,
        nextSettings,
        'general',
        actor
      );
    }

    dbStore.addLog(
      'ADMIN',
      actor,
      'Pengaturan Portal',
      'Update Configuration',
      'Memperbarui konfigurasi utama portal dan latar belakang Dashboard',
      req.ip
    );

    res.json({
      success: true,
      persistedToMysql,
      message: 'Pengaturan Portal berhasil disimpan ke database',
      data: nextSettings,
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      message: err?.message || 'Gagal menyimpan pengaturan portal ke MySQL',
    });
  }
}

// Update Settings (PUT & POST)
router.put('/', handleUpsertPortalSettings);
router.post('/', handleUpsertPortalSettings);

// Backup System State (JSON Export)
router.get('/backup/export', (req: Request, res: Response): void => {
  const snapshot = {
    timestamp: new Date().toISOString(),
    version: '2026.1.0-Enterprise',
    settings: dbStore.settings,
    users: dbStore.users,
    roles: dbStore.roles,
    menus: dbStore.menus,
    pegawai: dbStore.pegawai,
    divisi: dbStore.divisi,
    jabatan: dbStore.jabatan,
    gudang: dbStore.gudang,
    kategori: dbStore.kategori,
    instansi: dbStore.instansi,
    suratMasuk: dbStore.suratMasuk,
    suratKeluar: dbStore.suratKeluar,
    disposisi: dbStore.disposisi,
    templates: dbStore.templates,
    barang: dbStore.barang,
    stockMovements: dbStore.stockMovements,
    opnameSessions: dbStore.opnameSessions,
    notifications: dbStore.notifications,
    activityLogs: dbStore.activityLogs,
  };

  dbStore.addLog(
    'ADMIN',
    'System Administrator',
    'Pengaturan Portal',
    'Database Backup Export',
    'Mengekspor cadangan sistem JSON',
    req.ip
  );

  res.json({ success: true, data: snapshot });
});

// Restore System State (JSON Import)
router.post('/backup/restore', async (req: Request, res: Response): Promise<void> => {
  const { data } = req.body;
  if (!data) {
    res.status(400).json({ success: false, message: 'Payload restore data tidak valid.' });
    return;
  }

  if (data.users) dbStore.users = data.users;
  if (data.menus) dbStore.menus = data.menus;
  if (data.pegawai) dbStore.pegawai = data.pegawai;
  if (data.barang) dbStore.barang = data.barang;
  if (data.suratMasuk) dbStore.suratMasuk = data.suratMasuk;
  if (data.settings && typeof data.settings === 'object') {
    dbStore.settings = buildUpdatedSettings(dbStore.settings, data.settings);
    if (isMysqlConfigured()) {
      try {
        await mysqlPortalSettings.upsert(
          PORTAL_MAIN_SETTINGS_KEY,
          dbStore.settings,
          'general',
          resolveActorName(req)
        );
      } catch {
        // Ignore MySQL write warning during restore
      }
    }
  }

  dbStore.addLog(
    'ADMIN',
    'System Administrator',
    'Pengaturan Portal',
    'Database Restore',
    'Memulihkan data sistem dari cadangan JSON',
    req.ip
  );

  res.json({ success: true, message: 'Restore data sistem berhasil diselesaikan.' });
});

export default router;
