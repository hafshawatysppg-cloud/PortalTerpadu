import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import cors from 'cors';

import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import roleRoutes from './routes/roles';
import menuRoutes from './routes/menus';
import masterRoutes from './routes/master';
import esuratRoutes from './routes/esurat';
import stockRoutes from './routes/stock';
import notificationRoutes from './routes/notifications';
import logRoutes from './routes/logs';
import searchRoutes from './routes/search';
import settingRoutes from './routes/settings';
import bbmRoutes from './routes/bbm';
import tugasDivisiRoutes from './routes/tugasDivisi';
import penerimaManfaatRoutes from './routes/penerimaManfaat';
import nutritionPlansRoutes, {
  handleBulkMasterIngredients,
  handleDeleteMasterIngredient,
  handleGetMasterIngredients,
  handleUpdateMasterIngredient,
} from './routes/nutritionPlans';
import { requireAuth } from './middleware/auth';
import barangDatangRoutes from './routes/barangDatang';
import menuHarianRoutes from './routes/menuHarian';
import documentTemplateRoutes from './routes/documentTemplate';
import distribusiRoutes, { laporanDistribusiRouter } from './routes/distribusi';
import foodWasteRoutes from './routes/foodWaste';
import petugasRoutes from './routes/petugas';
import { absensiPetugasRouter, lokasiSppgRouter } from './routes/absensiWajah';
import mysqlOperationalRoutes from './routes/mysqlOperational';
import {
  bahanTkpiRouter,
  handleImportTkpiBatch,
  masterMenuRouter,
  siklusMenuRouter,
} from './routes/nutritionTkpi';
import {
  monitoringSuhuRouter,
  organoleptikRouter,
  keuanganTransaksiRouter,
  foodCostRouter,
  purchaseOrderRouter,
  eSuratMysqlRouter,
  penerimaManfaatMysqlRouter,
  sdmShiftRouter,
  portalSettingsRouter,
} from './routes/mysqlModules';
import { initMysqlTables, pingMysql } from './db';
import { swaggerSpec } from './docs/swagger';
import {
  initFirestoreSync,
  getCloudInfo,
  testFirestoreConnection,
  hydrateFromLocalSnapshot,
  getAppStateEntries,
  saveAppStateEntries,
  getCollectionSnapshot,
  saveCollectionSnapshot,
  getOperationalSnapshot,
  saveOperationalSnapshotSlices,
  flushWriteQueue,
  saveSnapshotToDiskNow
} from './services/syncService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Prevent unhandled background stream rejections from crashing the process
process.on('unhandledRejection', (reason) => {
  console.warn('[Process Warning] Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.warn('[Process Warning] Uncaught Exception:', err?.message || err);
});

// Safe runtime JWT secret fallback when JWT_SECRET is not provided in .env
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
}
const DEFAULT_PROD_APP_URL = 'https://sppg-hafshawaty1.com';

async function startServer() {
  try {
    hydrateFromLocalSnapshot();
  } catch (hydrateErr: any) {
    console.warn('[Startup Warning] Gagal memuat local snapshot:', hydrateErr?.message || hydrateErr);
  }

  try {
    await initMysqlTables();
  } catch (mysqlErr: any) {
    console.warn('[Startup Warning] Gagal inisialisasi tabel MySQL:', mysqlErr?.message || mysqlErr);
  }

  const app = express();
  const httpServer = http.createServer(app);
  const rootDir = __filename.endsWith(path.join('dist', 'server.js'))
    ? path.resolve(__dirname, '..')
    : path.resolve(__dirname, '..');
  const distClientCandidate = path.resolve(rootDir, 'dist', 'client');
  const distFallbackCandidate = path.resolve(rootDir, 'dist');
  const distClientPath = fs.existsSync(path.join(distClientCandidate, 'index.html'))
    ? distClientCandidate
    : distFallbackCandidate;
  const distClientIndexHtml = path.join(distClientPath, 'index.html');
  const launchedViaRootServerJs = Boolean(
    process.argv[1] && path.basename(process.argv[1]) === 'server.js'
  );
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    __filename.endsWith(path.join('dist', 'server.js')) ||
    (launchedViaRootServerJs && fs.existsSync(distClientIndexHtml));

  const PORT = Number(process.env.PORT) || 3000;
  const APP_URL = process.env.APP_URL || (isProduction ? DEFAULT_PROD_APP_URL : `http://localhost:${PORT}`);

  // Middleware
  app.use(cors());
  app.use(express.json({ limit: '15mb' }));
  app.use(express.text({ type: 'text/plain', limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // API Health Check (MySQL Hostinger)
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const mysqlProbe = await pingMysql();
      res.status(200).json({
        status: 'ok',
        database: 'mysql',
        connected: mysqlProbe.connected,
        configured: mysqlProbe.configured,
        latencyMs: mysqlProbe.latencyMs,
        uptime: process.uptime(),
      });
    } catch (err: any) {
      res.status(500).json({
        status: 'error',
        database: 'mysql',
        message: err?.message || 'Gagal memeriksa kesehatan koneksi MySQL',
      });
    }
  });

  // Cloud Database Status Endpoint
  app.get('/api/v1/cloud/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      cloud: getCloudInfo(),
    });
  });

  // Cloud Database Live Connection Test Probe
  app.post('/api/v1/cloud/test-connection', async (_req: Request, res: Response) => {
    const result = await testFirestoreConnection();
    res.json(result);
  });

  // Unified App-State Sync
  app.get('/api/v1/cloud/app-state', (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: getAppStateEntries(),
      cloud: getCloudInfo(),
    });
  });

  app.post('/api/v1/cloud/app-state', async (req: Request, res: Response) => {
    try {
      let bodyPayload = req.body;
      if (typeof bodyPayload === 'string') {
        try {
          bodyPayload = JSON.parse(bodyPayload);
        } catch {
          bodyPayload = {};
        }
      }
      const entries = bodyPayload?.entries;
      if (!entries || typeof entries !== 'object') {
        res.status(400).json({ success: false, message: 'Payload entries tidak valid' });
        return;
      }
      const userName = (req.headers['x-user-name'] as string) || bodyPayload?.userName || 'Web Client';
      const updatedCount = await saveAppStateEntries(entries, { name: userName });
      res.json({
        success: true,
        updatedCount,
        cloud: getCloudInfo(),
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || 'Gagal menyimpan sinkronisasi app-state',
      });
    }
  });

  // Server Cached Collection Snapshot Fallback
  app.get('/api/v1/cloud/collection/:name', (req: Request, res: Response) => {
    const rawName = req.params.name;
    const aliasMap: Record<string, string> = {
      distribution_reports: 'distributionReports',
      divisiTaskRecords: 'tugasDivisi',
    };
    const resolvedName = aliasMap[rawName] || rawName;
    const data = getCollectionSnapshot(resolvedName);
    res.json({
      success: true,
      collection: rawName,
      data: Array.isArray(data) ? data : [],
    });
  });

  app.post('/api/v1/cloud/collection/:name', (req: Request, res: Response) => {
    const rawName = req.params.name;
    const aliasMap: Record<string, string> = {
      distribution_reports: 'distributionReports',
      divisiTaskRecords: 'tugasDivisi',
    };
    const resolvedName = aliasMap[rawName] || rawName;
    const items = Array.isArray(req.body?.data) ? req.body.data : [];
    saveCollectionSnapshot(resolvedName, items);
    res.json({ success: true, collection: rawName, count: items.length });
  });

  // Operational Snapshot Cache
  app.get('/api/v1/cloud/operational-snapshot', (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: getOperationalSnapshot(),
    });
  });

  app.post('/api/v1/cloud/operational-snapshot', (req: Request, res: Response) => {
    const slices = req.body?.slices;
    if (slices && typeof slices === 'object') {
      saveOperationalSnapshotSlices(slices);
    }
    res.json({ success: true });
  });

  // Flush queued writes, persist disk snapshot, and sync with MySQL Hostinger
  app.post('/api/v1/cloud/sync-all', async (req: Request, res: Response) => {
    try {
      let bodyPayload = req.body;
      if (typeof bodyPayload === 'string') {
        try {
          bodyPayload = JSON.parse(bodyPayload);
        } catch {
          bodyPayload = {};
        }
      }
      if (bodyPayload?.entries && typeof bodyPayload.entries === 'object') {
        await saveAppStateEntries(bodyPayload.entries, {
          name: (req.headers['x-user-name'] as string) || 'Manual MySQL Sync',
        });
      }
      await flushWriteQueue();
      saveSnapshotToDiskNow();
      await initFirestoreSync(Boolean(bodyPayload?.forcePull));
      res.json({
        success: true,
        message: 'Seluruh data aplikasi berhasil disinkronisasi ke database MySQL Hostinger.',
        cloud: getCloudInfo(),
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || 'Gagal melakukan sinkronisasi penuh ke MySQL',
      });
    }
  });

  // Re-seed master collections to MySQL Hostinger
  app.post('/api/v1/cloud/reseed-clean-slate', async (_req: Request, res: Response) => {
    try {
      await initFirestoreSync(true);
      res.json({
        success: true,
        message: 'Koleksi database MySQL Hostinger berhasil diinisialisasi dan disinkronisasi!',
        cloud: getCloudInfo(),
      });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        message: err?.message || 'Gagal sinkronisasi data ke MySQL',
      });
    }
  });

  // Swagger Specs Endpoint
  app.get('/api/docs/swagger.json', (_req: Request, res: Response) => {
    res.json(swaggerSpec);
  });

  // REST API Gateway Routes (/api/v1)
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/roles', roleRoutes);
  app.use('/api/v1/menus', menuRoutes);
  app.use('/api/v1/master', masterRoutes);
  app.use('/api/v1/esurat', esuratRoutes);
  app.use('/api/v1/stock', stockRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/activity-logs', logRoutes);
  app.use('/api/v1/search', searchRoutes);
  app.use('/api/v1/settings', settingRoutes);
  app.use('/api/v1/bbm', bbmRoutes);
  app.use('/api/v1/tugas-divisi', tugasDivisiRoutes);
  app.use('/api/v1/penerima-manfaat', penerimaManfaatRoutes);
  app.use('/api/v1/nutrition-plans', nutritionPlansRoutes);
  app.use('/api/nutrition', nutritionPlansRoutes);
  app.get('/api/master-bahan', handleGetMasterIngredients);
  app.post('/api/master-bahan/bulk', requireAuth, handleBulkMasterIngredients);
  app.put('/api/master-bahan/:id', requireAuth, handleUpdateMasterIngredient);
  app.delete('/api/master-bahan/:id', requireAuth, handleDeleteMasterIngredient);
  app.use('/api/v1/barang-datang', barangDatangRoutes);
  app.use('/api/v1/menu-harian', menuHarianRoutes);
  app.use('/api/v1/document-template', documentTemplateRoutes);
  app.use('/api/v1/distribusi', distribusiRoutes);
  app.use('/api/distribusi', distribusiRoutes);
  app.use('/api/laporan-distribusi', laporanDistribusiRouter);
  app.use('/api/v1/food-waste', foodWasteRoutes);
  app.use('/api/food-waste', foodWasteRoutes);
  app.use('/api/v1/petugas', petugasRoutes);
  app.use('/api/petugas', petugasRoutes);
  app.use('/api/v1/absensi-petugas', absensiPetugasRouter);
  app.use('/api/absensi-petugas', absensiPetugasRouter);
  app.use('/api/v1/lokasi-sppg', lokasiSppgRouter);
  app.use('/api/lokasi-sppg', lokasiSppgRouter);
  app.use('/api/mysql', mysqlOperationalRoutes);
  app.use('/api/bahan-tkpi', bahanTkpiRouter);
  app.post('/api/tkpi/import-batch', requireAuth, handleImportTkpiBatch);
  app.use('/api/tkpi', bahanTkpiRouter);
  app.use('/api/master-menu', masterMenuRouter);
  app.use('/api/siklus-menu', siklusMenuRouter);
  app.use('/api/monitoring-suhu', monitoringSuhuRouter);
  app.use('/api/organoleptik', organoleptikRouter);
  app.use('/api/keuangan-transaksi', keuanganTransaksiRouter);
  app.use('/api/food-cost', foodCostRouter);
  app.use('/api/purchase-order', purchaseOrderRouter);
  app.use('/api/e-surat', eSuratMysqlRouter);
  app.use('/api/penerima-manfaat', penerimaManfaatMysqlRouter);
  app.use('/api/sdm-shift', sdmShiftRouter);
  app.use('/api/portal-settings', portalSettingsRouter);

  // Prevent any unmatched /api/* endpoint from falling through to SPA HTML
  app.all('/api/*', (req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      message: `Endpoint API tidak ditemukan: ${req.method} ${req.originalUrl}`,
    });
  });

  // Global JSON error handler for /api/* routes
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      res.status(err?.status || 500).json({
        success: false,
        message: err?.message || 'Terjadi kesalahan internal pada server API',
      });
      return;
    }
    next(err);
  });

  // Development vs Production Frontend Serving
  if (!isProduction) {
    app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const windowClients = await self.clients.matchAll({ type: 'window' });
      windowClients.forEach((client) => {
        if ('navigate' in client) client.navigate(client.url);
      });
    } catch {}
  })());
});
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (fs.existsSync(distClientPath)) {
      app.use(
        express.static(distClientPath, {
          index: 'index.html',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith(`${path.sep}sw.js`) || filePath.endsWith('/sw.js')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (filePath.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        })
      );
    }
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({
          success: false,
          message: `Endpoint API tidak ditemukan: ${req.method} ${req.originalUrl}`,
        });
        return;
      }
      if (fs.existsSync(distClientIndexHtml)) {
        res.sendFile(distClientIndexHtml);
      } else {
        res
          .status(503)
          .send('Aplikasi sedang disiapkan. Silakan jalankan build atau muat ulang beberapa saat lagi.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Portal Enterprise Gateway] Running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'}, APP_URL=${APP_URL})`
    );
    setTimeout(() => {
      try {
        initFirestoreSync().catch((err) =>
          console.warn('MySQL sync initialization warning:', err?.message || err)
        );
      } catch (err: any) {
        console.warn('MySQL sync startup warning:', err?.message || err);
      }
    }, 200);
  });
}

startServer().catch((err) => {
  console.error('[Startup Warning] Server initialization issue:', err);
});
