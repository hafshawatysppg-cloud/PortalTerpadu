import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from 'mysql2/promise';
import crypto from 'node:crypto';

let pool: Pool | null = null;
let poolInitialized = false;
let tablesInitialized = false;
let lastMysqlError: string | null = null;

function getMysqlConfig() {
  const host = (process.env.SQL_HOST || '127.0.0.1').trim() || '127.0.0.1';
  const user = (process.env.SQL_USER || '').trim();
  const password = process.env.SQL_PASSWORD || '';
  const database = (process.env.SQL_DB_NAME || '').trim();
  const port = Number(process.env.SQL_PORT) || 3306;
  return { host, user, password, database, port };
}

export function isMysqlConfigured(): boolean {
  const { host, user, database } = getMysqlConfig();
  return Boolean(host && user && database);
}

/**
 * Sanitizes image values stored in MySQL MEDIUMTEXT columns:
 * allows safe HTTP/HTTPS URLs, root-relative paths, and compressed image Base64 data URIs
 * while blocking executable schemes (javascript:, vbscript:, data:text/html, etc.).
 */
export function sanitizeMysqlImageUrl(rawUrl: unknown, maxLength = 2_000_000): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('blob:')) {
    return '';
  }

  if (lower.startsWith('data:')) {
    const isSafeDataImage = /^data:image\/(jpeg|jpg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(trimmed);
    return isSafeDataImage ? trimmed.slice(0, maxLength) : '';
  }

  if (trimmed.startsWith('/')) {
    return trimmed.slice(0, maxLength);
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString().slice(0, maxLength);
  } catch {
    return '';
  }
}

export function getMysqlPool(): Pool | null {
  if (pool) return pool;
  if (poolInitialized) return null;
  poolInitialized = true;

  const { host, user, password, database, port } = getMysqlConfig();
  if (!user || !database) {
    console.info(
      '[MySQL] SQL_USER atau SQL_DB_NAME belum diisi; layanan MySQL Hostinger nonaktif (menggunakan fallback store).'
    );
    return null;
  }

  try {
    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      connectTimeout: 10_000,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10_000,
      charset: 'UTF8MB4_UNICODE_CI',
    });
    lastMysqlError = null;
    return pool;
  } catch (err: any) {
    lastMysqlError = err?.message || String(err);
    console.warn('[MySQL] Gagal membuat connection pool:', lastMysqlError);
    pool = null;
    return null;
  }
}

export async function initMysqlTables(): Promise<{
  configured: boolean;
  initialized: boolean;
  error?: string;
}> {
  const activePool = getMysqlPool();
  if (!activePool) {
    return { configured: isMysqlConfigured(), initialized: false, error: lastMysqlError || undefined };
  }

  try {
    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS menu_harian_mysql (
        id VARCHAR(64) PRIMARY KEY,
        tanggal_operasional VARCHAR(20) NOT NULL,
        hari VARCHAR(30) DEFAULT '',
        hari_tanggal_formatted VARCHAR(120) DEFAULT '',
        nama_menu VARCHAR(255) NOT NULL,
        kategori_porsi VARCHAR(120) DEFAULT 'Porsi Besar & Porsi Kecil',
        nama_sppg VARCHAR(255) DEFAULT 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001',
        yayasan VARCHAR(255) DEFAULT 'YAYASAN HAFSHAWATY',
        ka_sppg VARCHAR(150) DEFAULT 'Sri Rohayu, S. Pd',
        plog VARCHAR(150) DEFAULT 'Fitria, S. ST',
        plok VARCHAR(150) DEFAULT 'Muhammad Fadil, S.Akun',
        items_porsi_kecil LONGTEXT NULL,
        items_porsi_besar LONGTEXT NULL,
        total_harga_kecil DECIMAL(12,2) DEFAULT 0,
        total_harga_besar DECIMAL(12,2) DEFAULT 0,
        energi_kkal DECIMAL(10,2) DEFAULT 0,
        protein_gram DECIMAL(10,2) DEFAULT 0,
        lemak_gram DECIMAL(10,2) DEFAULT 0,
        karbohidrat_gram DECIMAL(10,2) DEFAULT 0,
        serat_gram DECIMAL(10,2) DEFAULT 0,
        gizi_porsi_besar JSON NULL,
        gizi_porsi_kecil JSON NULL,
        sasaran TEXT NULL,
        total_distribusi INT DEFAULT 0,
        rincian_komponen JSON NULL,
        catatan_gizi TEXT NULL,
        image_url MEDIUMTEXT NULL,
        foto_file_name VARCHAR(255) DEFAULT '',
        foto_file_size_kb INT DEFAULT 0,
        petugas VARCHAR(150) DEFAULT 'Ahli Gizi SPPG',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_menu_harian_tanggal (tanggal_operasional)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS siklus_menu_mysql (
        id VARCHAR(64) PRIMARY KEY,
        tanggal VARCHAR(20) NOT NULL,
        porsi_kecil JSON NULL,
        porsi_besar JSON NULL,
        custom_columns JSON NULL,
        is_locked TINYINT(1) DEFAULT 0,
        image_url MEDIUMTEXT NULL,
        petugas VARCHAR(150) DEFAULT 'Ahli Gizi SPPG',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_siklus_tanggal (tanggal)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS laporan_distribusi_mysql (
        id INT AUTO_INCREMENT PRIMARY KEY,
        tanggal VARCHAR(30) NOT NULL,
        id_petugas VARCHAR(16) DEFAULT '',
        nama_petugas_pengisi VARCHAR(150) DEFAULT '',
        id_petugas_penginput VARCHAR(16) DEFAULT '',
        nama_petugas_penginput VARCHAR(150) DEFAULT '',
        armada VARCHAR(255) DEFAULT '',
        sekolah VARCHAR(255) NOT NULL,
        porsi INT DEFAULT 0,
        jam_kirim VARCHAR(20) DEFAULT '',
        jam_jemput VARCHAR(20) DEFAULT '',
        catatan TEXT NULL,
        foto_pengiriman MEDIUMTEXT NULL,
        foto_penjemputan MEDIUMTEXT NULL,
        status VARCHAR(50) DEFAULT 'Selesai',
        telegram_status VARCHAR(100) DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_laporan_distribusi_tanggal (tanggal)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS suhu_ompreng_mysql (
        id VARCHAR(64) PRIMARY KEY,
        tanggal VARCHAR(20) NOT NULL,
        jenis_pengukuran VARCHAR(50) DEFAULT 'Masuk Ompreng',
        sesi VARCHAR(30) DEFAULT 'Sesi 1',
        petugas VARCHAR(150) DEFAULT '',
        petugas_role VARCHAR(150) DEFAULT '',
        status VARCHAR(120) DEFAULT '',
        catatan TEXT NULL,
        sesi1 JSON NULL,
        sesi2 JSON NULL,
        sesi3 JSON NULL,
        image_url MEDIUMTEXT NULL,
        image_url_hewani MEDIUMTEXT NULL,
        image_url_nabati MEDIUMTEXT NULL,
        image_url_sayuran MEDIUMTEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_suhu_tanggal_jenis (tanggal, jenis_pengukuran)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS barang_datang_mysql (
        id VARCHAR(64) PRIMARY KEY,
        tanggal VARCHAR(20) NOT NULL,
        hari VARCHAR(30) DEFAULT '',
        hari_tanggal_formatted VARCHAR(120) DEFAULT '',
        nama_barang VARCHAR(255) NOT NULL,
        jumlah_masuk DECIMAL(12,2) DEFAULT 0,
        satuan VARCHAR(50) DEFAULT '',
        jenis_barang VARCHAR(50) DEFAULT 'Bahan Baku',
        kualitas_produk VARCHAR(30) DEFAULT 'Baik',
        image_url MEDIUMTEXT NULL,
        keterangan TEXT NULL,
        petugas VARCHAR(150) DEFAULT 'Petugas Logistik',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_barang_datang_tanggal (tanggal)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS master_bahan_tkpi (
        id VARCHAR(64) PRIMARY KEY,
        kelompok_pangan VARCHAR(255) NOT NULL DEFAULT '',
        jenis VARCHAR(100) NOT NULL DEFAULT '',
        kode_tkpi VARCHAR(64) NOT NULL DEFAULT '',
        nama_bahan VARCHAR(255) NOT NULL,
        sumber VARCHAR(120) NOT NULL DEFAULT '',
        kategori VARCHAR(60) NOT NULL DEFAULT 'Karbohidrat',
        bdd_persen DECIMAL(6,2) NOT NULL DEFAULT 100.00,
        air_g DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        energi_kkal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        protein_g DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        lemak_g DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        karbohidrat_g DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        serat_g DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        abu_g DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        kalsium_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        fosfor_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        besi_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        natrium_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        kalium_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        tembaga_mg DECIMAL(12,3) NOT NULL DEFAULT 0.000,
        seng_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        retinol_mcg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        b_karoten_mcg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        karoten_total_mcg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        thiamin_mg DECIMAL(12,3) NOT NULL DEFAULT 0.000,
        riboflavin_mg DECIMAL(12,3) NOT NULL DEFAULT 0.000,
        niasin_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        vit_c_mg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_tkpi_nama (nama_bahan),
        INDEX idx_tkpi_kategori (kategori),
        INDEX idx_tkpi_kode (kode_tkpi),
        INDEX idx_tkpi_kelompok (kelompok_pangan)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS master_menu_mysql (
        id VARCHAR(64) PRIMARY KEY,
        tanggal_pelaksanaan VARCHAR(20) NOT NULL,
        menu_items JSON NULL,
        sasaran_akg VARCHAR(40) DEFAULT 'SD 4-6',
        komponen_bahan JSON NULL,
        total_energi DECIMAL(10,2) DEFAULT 0,
        total_protein DECIMAL(10,2) DEFAULT 0,
        total_lemak DECIMAL(10,2) DEFAULT 0,
        total_karbohidrat DECIMAL(10,2) DEFAULT 0,
        serat DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_master_menu_tanggal (tanggal_pelaksanaan)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS master_bahan_pangan_mysql (
        id VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PRIMARY KEY,
        nama_bahan VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        nama_bahan_normalized VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
        kategori VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Bahan Baku',
        satuan_pembelian VARCHAR(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Kg',
        satuan_perhitungan VARCHAR(60) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'gram',
        bdd_default DECIMAL(6,2) NOT NULL DEFAULT 100.00,
        harga_dasar_per_kg DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        supplier VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
        lokasi VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '',
        keterangan TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
        status_aktif VARCHAR(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Aktif',
        faktor_konversi VARCHAR(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT '1 kg = 1000 gram',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_master_bahan_norm (nama_bahan_normalized),
        INDEX idx_master_bahan_nama (nama_bahan)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS portal_settings (
        setting_key VARCHAR(128) PRIMARY KEY,
        category VARCHAR(64) NOT NULL DEFAULT 'general',
        payload LONGTEXT NOT NULL,
        updated_by VARCHAR(150) DEFAULT 'System',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_portal_settings_category (category)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS daftar_petugas (
        id VARCHAR(64) PRIMARY KEY,
        id_petugas VARCHAR(4) NULL,
        nomor VARCHAR(20) DEFAULT '',
        nama VARCHAR(255) NOT NULL,
        jabatan VARCHAR(150) DEFAULT '',
        divisi VARCHAR(150) DEFAULT '',
        kode_divisi VARCHAR(50) DEFAULT '',
        alamat TEXT NULL,
        besaran_gaji DECIMAL(14,2) DEFAULT 0,
        telepon VARCHAR(50) DEFAULT '',
        status VARCHAR(30) DEFAULT 'Aktif',
        tanggal_mulai VARCHAR(30) DEFAULT '',
        nomor_rekening VARCHAR(100) DEFAULT '-',
        nama_bank VARCHAR(60) DEFAULT 'Tunai',
        keterangan TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_daftar_petugas_kode (id_petugas),
        INDEX idx_daftar_petugas_nama (nama)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS absensi_petugas (
        id VARCHAR(64) PRIMARY KEY,
        id_petugas VARCHAR(4) NOT NULL,
        nama_petugas VARCHAR(255) NOT NULL,
        jabatan VARCHAR(150) DEFAULT '',
        tanggal VARCHAR(20) NOT NULL,
        jam_absen VARCHAR(20) NOT NULL,
        jenis_absen ENUM('MASUK', 'PULANG', 'IZIN') NOT NULL DEFAULT 'MASUK',
        kategori_izin VARCHAR(50) NULL,
        keterangan_izin TEXT NULL,
        foto_wajah MEDIUMTEXT NULL,
        foto_bukti MEDIUMTEXT NULL,
        latitude DECIMAL(11,8) NOT NULL DEFAULT 0,
        longitude DECIMAL(11,8) NOT NULL DEFAULT 0,
        jarak_meter DECIMAL(10,2) NOT NULL DEFAULT 0,
        status_lokasi VARCHAR(120) NOT NULL DEFAULT 'DALAM_RADIUS',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_absensi_petugas_tanggal (tanggal),
        INDEX idx_absensi_petugas_kode (id_petugas)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await activePool.execute(`
      CREATE TABLE IF NOT EXISTS pengaturan_lokasi_sppg (
        id INT PRIMARY KEY DEFAULT 1,
        nama_lokasi VARCHAR(255) NOT NULL DEFAULT 'SPPG Hafshawaty',
        latitude DECIMAL(11,8) NOT NULL,
        longitude DECIMAL(11,8) NOT NULL,
        radius_meter INT NOT NULL DEFAULT 15,
        updated_by VARCHAR(150) DEFAULT 'System',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const moduleTables = [
      'master_menu',
      'siklus_menu',
      'monitoring_suhu',
      'organoleptik',
      'keuangan_transaksi',
      'food_cost',
      'purchase_order',
      'e_surat',
      'penerima_manfaat',
      'sdm_shift',
    ];
    for (const tableName of moduleTables) {
      await activePool.execute(`
        CREATE TABLE IF NOT EXISTS \`${tableName}\` (
          id VARCHAR(128) PRIMARY KEY,
          tanggal VARCHAR(32) DEFAULT '',
          kategori VARCHAR(120) DEFAULT '',
          judul VARCHAR(255) DEFAULT '',
          status VARCHAR(60) DEFAULT 'Aktif',
          payload LONGTEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_${tableName}_tanggal (tanggal)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }

    // Upgrade existing VARCHAR(500) image columns safely to MEDIUMTEXT on pre-existing DBs
    const alterStatements = [
      'ALTER TABLE menu_harian_mysql MODIFY COLUMN image_url MEDIUMTEXT NULL',
      'ALTER TABLE siklus_menu_mysql MODIFY COLUMN image_url MEDIUMTEXT NULL',
      'ALTER TABLE suhu_ompreng_mysql MODIFY COLUMN image_url MEDIUMTEXT NULL',
      'ALTER TABLE suhu_ompreng_mysql MODIFY COLUMN image_url_hewani MEDIUMTEXT NULL',
      'ALTER TABLE suhu_ompreng_mysql MODIFY COLUMN image_url_nabati MEDIUMTEXT NULL',
      'ALTER TABLE suhu_ompreng_mysql MODIFY COLUMN image_url_sayuran MEDIUMTEXT NULL',
      'ALTER TABLE barang_datang_mysql MODIFY COLUMN image_url MEDIUMTEXT NULL',
      'ALTER TABLE laporan_distribusi_mysql CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
      'ALTER TABLE daftar_petugas CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
      'ALTER TABLE master_bahan_pangan_mysql CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
      'ALTER TABLE master_bahan_tkpi CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci',
      'ALTER TABLE laporan_distribusi_mysql MODIFY COLUMN tanggal VARCHAR(30) NOT NULL',
      'ALTER TABLE laporan_distribusi_mysql MODIFY COLUMN foto_pengiriman MEDIUMTEXT NULL',
      'ALTER TABLE laporan_distribusi_mysql MODIFY COLUMN foto_penjemputan MEDIUMTEXT NULL',
      "ALTER TABLE absensi_petugas MODIFY COLUMN jenis_absen ENUM('MASUK', 'PULANG', 'IZIN') NOT NULL DEFAULT 'MASUK'",
      "ALTER TABLE absensi_petugas MODIFY COLUMN status_lokasi VARCHAR(120) NOT NULL DEFAULT 'DALAM_RADIUS'",
      'ALTER TABLE absensi_petugas MODIFY COLUMN latitude DECIMAL(11,8) NOT NULL DEFAULT 0',
      'ALTER TABLE absensi_petugas MODIFY COLUMN longitude DECIMAL(11,8) NOT NULL DEFAULT 0',
    ];
    for (const stmt of alterStatements) {
      try {
        await activePool.execute(stmt);
      } catch {
        // Ignore if already MEDIUMTEXT or permission restricted
      }
    }

    // Safely ensure serat and nutrition columns exist on legacy tables (compatible with MySQL 5.7/8.0 & MariaDB)
    const columnMigrations: Array<{ table: string; column: string; ddl: string }> = [
      { table: 'master_bahan_tkpi', column: 'kelompok_pangan', ddl: "VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''" },
      { table: 'master_bahan_tkpi', column: 'jenis', ddl: "VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''" },
      { table: 'master_bahan_tkpi', column: 'kode_tkpi', ddl: "VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''" },
      { table: 'master_bahan_tkpi', column: 'sumber', ddl: "VARCHAR(120) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT ''" },
      { table: 'master_bahan_tkpi', column: 'air_g', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'serat_g', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'abu_g', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'kalsium_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'fosfor_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'besi_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'natrium_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'kalium_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'tembaga_mg', ddl: 'DECIMAL(12,3) NOT NULL DEFAULT 0.000' },
      { table: 'master_bahan_tkpi', column: 'seng_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'retinol_mcg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'b_karoten_mcg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'karoten_total_mcg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'thiamin_mg', ddl: 'DECIMAL(12,3) NOT NULL DEFAULT 0.000' },
      { table: 'master_bahan_tkpi', column: 'riboflavin_mg', ddl: 'DECIMAL(12,3) NOT NULL DEFAULT 0.000' },
      { table: 'master_bahan_tkpi', column: 'niasin_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_bahan_tkpi', column: 'vit_c_mg', ddl: 'DECIMAL(12,2) NOT NULL DEFAULT 0.00' },
      { table: 'master_menu_mysql', column: 'serat', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'master_menu_mysql', column: 'sasaran_akg', ddl: "VARCHAR(40) DEFAULT 'SD 4-6'" },
      { table: 'master_menu_mysql', column: 'komponen_bahan', ddl: 'JSON NULL' },
      { table: 'master_menu_mysql', column: 'total_energi', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'master_menu_mysql', column: 'total_protein', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'master_menu_mysql', column: 'total_lemak', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'master_menu_mysql', column: 'total_karbohidrat', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'siklus_menu_mysql', column: 'serat', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'siklus_menu_mysql', column: 'sasaran_kecil', ddl: "VARCHAR(40) DEFAULT 'SD 1-3'" },
      { table: 'siklus_menu_mysql', column: 'sasaran_besar', ddl: "VARCHAR(40) DEFAULT 'SMP/SMA'" },
      { table: 'menu_harian_mysql', column: 'serat_gram', ddl: 'DECIMAL(10,2) DEFAULT 0' },
      { table: 'menu_harian_mysql', column: 'nama_sppg', ddl: "VARCHAR(255) DEFAULT 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001'" },
      { table: 'menu_harian_mysql', column: 'yayasan', ddl: "VARCHAR(255) DEFAULT 'YAYASAN HAFSHAWATY'" },
      { table: 'menu_harian_mysql', column: 'ka_sppg', ddl: "VARCHAR(150) DEFAULT 'Sri Rohayu, S. Pd'" },
      { table: 'menu_harian_mysql', column: 'plog', ddl: "VARCHAR(150) DEFAULT 'Fitria, S. ST'" },
      { table: 'menu_harian_mysql', column: 'plok', ddl: "VARCHAR(150) DEFAULT 'Muhammad Fadil, S.Akun'" },
      { table: 'menu_harian_mysql', column: 'items_porsi_kecil', ddl: 'LONGTEXT NULL' },
      { table: 'menu_harian_mysql', column: 'items_porsi_besar', ddl: 'LONGTEXT NULL' },
      { table: 'menu_harian_mysql', column: 'total_harga_kecil', ddl: 'DECIMAL(12,2) DEFAULT 0' },
      { table: 'menu_harian_mysql', column: 'total_harga_besar', ddl: 'DECIMAL(12,2) DEFAULT 0' },
      { table: 'menu_harian_mysql', column: 'sasaran', ddl: 'TEXT NULL' },
      { table: 'menu_harian_mysql', column: 'total_distribusi', ddl: 'INT DEFAULT 0' },
      { table: 'daftar_petugas', column: 'id_petugas', ddl: 'VARCHAR(4) NULL' },
      { table: 'daftar_petugas', column: 'divisi', ddl: "VARCHAR(150) DEFAULT ''" },
      { table: 'daftar_petugas', column: 'kode_divisi', ddl: "VARCHAR(50) DEFAULT ''" },
      { table: 'absensi_petugas', column: 'kategori_izin', ddl: 'VARCHAR(50) NULL' },
      { table: 'absensi_petugas', column: 'keterangan_izin', ddl: 'TEXT NULL' },
      { table: 'absensi_petugas', column: 'foto_bukti', ddl: 'MEDIUMTEXT NULL' },
      { table: 'laporan_distribusi_mysql', column: 'telegram_status', ddl: "VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT ''" },
      { table: 'laporan_distribusi_mysql', column: 'status', ddl: "VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'Selesai'" },
      { table: 'laporan_distribusi_mysql', column: 'id_petugas', ddl: "VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT ''" },
      { table: 'laporan_distribusi_mysql', column: 'nama_petugas_pengisi', ddl: "VARCHAR(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT ''" },
      { table: 'laporan_distribusi_mysql', column: 'id_petugas_penginput', ddl: "VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT ''" },
      { table: 'laporan_distribusi_mysql', column: 'nama_petugas_penginput', ddl: "VARCHAR(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT ''" },
    ];
    for (const mig of columnMigrations) {
      try {
        const [cols] = await activePool.query<RowDataPacket[]>(
          `SHOW COLUMNS FROM \`${mig.table}\` LIKE ?`,
          [mig.column]
        );
        if (!Array.isArray(cols) || cols.length === 0) {
          await activePool.execute(
            `ALTER TABLE \`${mig.table}\` ADD COLUMN \`${mig.column}\` ${mig.ddl}`
          );
        }
      } catch {
        // Ignore if column already exists or restricted
      }
    }

    // Ensure unique index on daftar_petugas.id_petugas and backfill missing 4-char codes
    try {
      const [idxRows] = await activePool.query<RowDataPacket[]>(
        "SHOW INDEX FROM daftar_petugas WHERE Column_name = 'id_petugas' AND Non_unique = 0"
      );
      if (!Array.isArray(idxRows) || idxRows.length === 0) {
        await activePool.execute('ALTER TABLE daftar_petugas ADD UNIQUE INDEX uniq_daftar_petugas_kode (id_petugas)');
      }
    } catch {
      // Ignore if index already exists or duplicates exist prior to backfill
    }

    try {
      const [petugasRows] = await activePool.query<RowDataPacket[]>(
        'SELECT id, id_petugas FROM daftar_petugas'
      );
      if (Array.isArray(petugasRows) && petugasRows.length > 0) {
        const usedCodes = new Set<string>();
        for (const r of petugasRows) {
          const code = String(r.id_petugas || '').trim().toUpperCase();
          if (isValidPetugasCode(code)) usedCodes.add(code);
        }
        for (const r of petugasRows) {
          const code = String(r.id_petugas || '').trim().toUpperCase();
          if (!isValidPetugasCode(code)) {
            const newCode = generateUniquePetugasCode(usedCodes);
            usedCodes.add(newCode);
            await activePool.execute(
              'UPDATE daftar_petugas SET id_petugas = ? WHERE id = ?',
              [newCode, String(r.id)]
            );
          }
        }
      }
    } catch {
      // Ignore backfill errors
    }

    // Ensure pengaturan_lokasi_sppg has default record and legacy radius values are updated to 15
    try {
      const [locRows] = await activePool.query<RowDataPacket[]>(
        'SELECT id, radius_meter FROM pengaturan_lokasi_sppg WHERE id = 1 LIMIT 1'
      );
      if (!Array.isArray(locRows) || locRows.length === 0) {
        await activePool.execute(
          `INSERT INTO pengaturan_lokasi_sppg (id, nama_lokasi, latitude, longitude, radius_meter, updated_by)
           VALUES (1, 'SPPG Probolinggo Krejengan Temenggungan', -7.78190000, 113.38940000, 15, 'System')`
        );
      } else {
        await activePool.execute(
          'UPDATE pengaturan_lokasi_sppg SET radius_meter = 15 WHERE radius_meter IS NULL OR radius_meter <> 15'
        );
      }
    } catch {
      // Ignore seed error
    }

    // Seed master_bahan_tkpi if empty
    try {
      const [countRows] = await activePool.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS total FROM master_bahan_tkpi'
      );
      const total = Number(countRows?.[0]?.total || 0);
      if (total === 0) {
        for (const item of DEFAULT_TKPI_SEED_ROWS) {
          await activePool.execute(
            `INSERT IGNORE INTO master_bahan_tkpi (
              id, nama_bahan, kategori, bdd_persen, energi_kkal, protein_g, lemak_g, karbohidrat_g, serat_g
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              item.id,
              item.namaBahan,
              item.kategori,
              item.bddPersen,
              item.energiKkal,
              item.proteinG,
              item.lemakG,
              item.karbohidratG,
              item.seratG,
            ]
          );
        }
      }
    } catch {
      // Ignore seed error
    }

    tablesInitialized = true;
    lastMysqlError = null;
    console.log('[MySQL] Tabel operasional MySQL siap digunakan.');
    return { configured: true, initialized: true };
  } catch (err: any) {
    lastMysqlError = err?.message || String(err);
    console.warn('[MySQL] Gagal menginisialisasi tabel MySQL:', lastMysqlError);
    return { configured: true, initialized: false, error: lastMysqlError || undefined };
  }
}

export async function pingMysql(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs: number;
  host: string;
  database: string;
  error?: string;
}> {
  const start = Date.now();
  const { host, database } = getMysqlConfig();
  const configured = isMysqlConfigured();
  const activePool = getMysqlPool();
  if (!activePool) {
    return {
      configured,
      connected: false,
      latencyMs: Date.now() - start,
      host: host || '127.0.0.1',
      database: database || '',
      error: lastMysqlError || undefined,
    };
  }
  try {
    await activePool.query('SELECT 1');
    lastMysqlError = null;
    return {
      configured,
      connected: true,
      latencyMs: Date.now() - start,
      host,
      database,
    };
  } catch (err: any) {
    lastMysqlError = err?.message || String(err);
    return {
      configured,
      connected: false,
      latencyMs: Date.now() - start,
      host,
      database,
      error: lastMysqlError || undefined,
    };
  }
}

export async function getMysqlStatus() {
  const { host, database } = getMysqlConfig();
  const configured = isMysqlConfigured();
  const activePool = getMysqlPool();
  let connected = false;

  if (activePool) {
    try {
      await activePool.query('SELECT 1');
      connected = true;
      lastMysqlError = null;
    } catch (err: any) {
      lastMysqlError = err?.message || String(err);
    }
  }

  return {
    configured,
    connected,
    tablesInitialized,
    host: host || 'belum-dikonfigurasi',
    database: database || 'belum-dikonfigurasi',
    tables: [
      'menu_harian_mysql',
      'siklus_menu_mysql',
      'master_menu_mysql',
      'master_bahan_tkpi',
      'master_bahan_pangan_mysql',
      'laporan_distribusi_mysql',
      'suhu_ompreng_mysql',
      'barang_datang_mysql',
      'master_menu',
      'siklus_menu',
      'monitoring_suhu',
      'organoleptik',
      'keuangan_transaksi',
      'food_cost',
      'purchase_order',
      'e_surat',
      'penerima_manfaat',
      'sdm_shift',
      'portal_settings',
      'daftar_petugas',
      'absensi_petugas',
      'pengaturan_lokasi_sppg',
    ],
    lastError: lastMysqlError,
  };
}

function safeParseJsonField<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value as T;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

// ============================================================================
// 1. MENU HARIAN MYSQL REPOSITORY
// ============================================================================
export const mysqlMenuHarian = {
  async list(filters?: { tanggal?: string; startDate?: string; endDate?: string; search?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];

    if (filters?.tanggal?.trim()) {
      conditions.push('tanggal_operasional = ?');
      params.push(filters.tanggal.trim());
    }
    if (filters?.startDate?.trim()) {
      conditions.push('tanggal_operasional >= ?');
      params.push(filters.startDate.trim());
    }
    if (filters?.endDate?.trim()) {
      conditions.push('tanggal_operasional <= ?');
      params.push(filters.endDate.trim());
    }
    if (filters?.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      conditions.push('(nama_menu LIKE ? OR catatan_gizi LIKE ? OR petugas LIKE ?)');
      params.push(like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM menu_harian_mysql ${whereClause} ORDER BY tanggal_operasional DESC, created_at DESC`,
      params
    );

    return rows.map((r) => {
      const itemsPorsiKecil = safeParseJsonField<Array<{ nama: string; harga: number }>>(r.items_porsi_kecil, []);
      const itemsPorsiBesar = safeParseJsonField<Array<{ nama: string; harga: number }>>(r.items_porsi_besar, []);
      const sasaran = safeParseJsonField<Record<string, number>>(r.sasaran, {
        tk: 0,
        sd: 0,
        smp: 0,
        sma: 0,
        balita: 0,
        bumil_busui: 0,
      });
      const computedKecil = Array.isArray(itemsPorsiKecil)
        ? itemsPorsiKecil.reduce((sum, item) => sum + (Number(item?.harga) || 0), 0)
        : 0;
      const computedBesar = Array.isArray(itemsPorsiBesar)
        ? itemsPorsiBesar.reduce((sum, item) => sum + (Number(item?.harga) || 0), 0)
        : 0;
      const computedDistribusi =
        (Number(sasaran?.tk) || 0) +
        (Number(sasaran?.sd) || 0) +
        (Number(sasaran?.smp) || 0) +
        (Number(sasaran?.sma) || 0) +
        (Number(sasaran?.balita) || 0) +
        (Number(sasaran?.bumil_busui) || 0);

      return {
        id: r.id,
        tanggalOperasional: r.tanggal_operasional,
        hari: r.hari || '',
        hariTanggalFormatted: r.hari_tanggal_formatted || '',
        namaMenu: r.nama_menu,
        kategoriPorsi: r.kategori_porsi || 'Porsi Besar & Porsi Kecil',
        namaSppg: r.nama_sppg || 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001',
        yayasan: r.yayasan || 'YAYASAN HAFSHAWATY',
        kaSppg: r.ka_sppg || 'Sri Rohayu, S. Pd',
        plog: r.plog || 'Fitria, S. ST',
        plok: r.plok || 'Muhammad Fadil, S.Akun',
        itemsPorsiKecil: Array.isArray(itemsPorsiKecil) ? itemsPorsiKecil : [],
        itemsPorsiBesar: Array.isArray(itemsPorsiBesar) ? itemsPorsiBesar : [],
        totalHargaKecil: Number(r.total_harga_kecil) || computedKecil,
        totalHargaBesar: Number(r.total_harga_besar) || computedBesar,
        energiKkal: Number(r.energi_kkal) || 0,
        proteinGram: Number(r.protein_gram) || 0,
        lemakGram: Number(r.lemak_gram) || 0,
        karbohidratGram: Number(r.karbohidrat_gram) || 0,
        seratGram: Number(r.serat_gram) || 0,
        giziPorsiBesar: safeParseJsonField(r.gizi_porsi_besar, {}),
        giziPorsiKecil: safeParseJsonField(r.gizi_porsi_kecil, {}),
        sasaran: {
          tk: Number(sasaran?.tk) || 0,
          sd: Number(sasaran?.sd) || 0,
          smp: Number(sasaran?.smp) || 0,
          sma: Number(sasaran?.sma) || 0,
          balita: Number(sasaran?.balita) || 0,
          bumil_busui: Number(sasaran?.bumil_busui) || 0,
        },
        totalDistribusi: Number(r.total_distribusi) || computedDistribusi,
        rincianKomponen: safeParseJsonField(r.rincian_komponen, {}),
        catatanGizi: r.catatan_gizi || '',
        fotoMenuUrl: r.image_url || '',
        image_url: r.image_url || '',
        fotoFileName: r.foto_file_name || '',
        fotoFileSizeKb: Number(r.foto_file_size_kb) || 0,
        petugas: r.petugas || 'Ahli Gizi SPPG',
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
        updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
      };
    });
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const imageUrl = sanitizeMysqlImageUrl(record.image_url ?? record.fotoMenuUrl ?? record.foto_menu);
    const itemsKecil = Array.isArray(record.itemsPorsiKecil ?? record.items_porsi_kecil)
      ? (record.itemsPorsiKecil ?? record.items_porsi_kecil).map((it: any) => ({
          nama: String(it?.nama || '').trim(),
          harga: Math.max(0, Math.round(Number(it?.harga) || 0)),
        }))
      : [];
    const itemsBesar = Array.isArray(record.itemsPorsiBesar ?? record.items_porsi_besar)
      ? (record.itemsPorsiBesar ?? record.items_porsi_besar).map((it: any) => ({
          nama: String(it?.nama || '').trim(),
          harga: Math.max(0, Math.round(Number(it?.harga) || 0)),
        }))
      : [];

    const totalHargaKecil = itemsKecil.reduce((s: number, it: { harga: number }) => s + it.harga, 0);
    const totalHargaBesar = itemsBesar.reduce((s: number, it: { harga: number }) => s + it.harga, 0);

    const rawSasaran = record.sasaran || {};
    const normalizedSasaran = {
      tk: Math.max(0, Math.round(Number(rawSasaran.tk) || 0)),
      sd: Math.max(0, Math.round(Number(rawSasaran.sd) || 0)),
      smp: Math.max(0, Math.round(Number(rawSasaran.smp) || 0)),
      sma: Math.max(0, Math.round(Number(rawSasaran.sma) || 0)),
      balita: Math.max(0, Math.round(Number(rawSasaran.balita) || 0)),
      bumil_busui: Math.max(0, Math.round(Number(rawSasaran.bumil_busui ?? rawSasaran.bumilBusui) || 0)),
    };
    const totalDistribusi =
      normalizedSasaran.tk +
      normalizedSasaran.sd +
      normalizedSasaran.smp +
      normalizedSasaran.sma +
      normalizedSasaran.balita +
      normalizedSasaran.bumil_busui;

    await activePool.execute<ResultSetHeader>(
      `INSERT INTO menu_harian_mysql (
        id, tanggal_operasional, hari, hari_tanggal_formatted, nama_menu, kategori_porsi,
        nama_sppg, yayasan, ka_sppg, plog, plok,
        items_porsi_kecil, items_porsi_besar, total_harga_kecil, total_harga_besar,
        energi_kkal, protein_gram, lemak_gram, karbohidrat_gram, serat_gram,
        gizi_porsi_besar, gizi_porsi_kecil, sasaran, total_distribusi,
        rincian_komponen, catatan_gizi, image_url, foto_file_name, foto_file_size_kb, petugas
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        tanggal_operasional = VALUES(tanggal_operasional),
        hari = VALUES(hari),
        hari_tanggal_formatted = VALUES(hari_tanggal_formatted),
        nama_menu = VALUES(nama_menu),
        kategori_porsi = VALUES(kategori_porsi),
        nama_sppg = VALUES(nama_sppg),
        yayasan = VALUES(yayasan),
        ka_sppg = VALUES(ka_sppg),
        plog = VALUES(plog),
        plok = VALUES(plok),
        items_porsi_kecil = VALUES(items_porsi_kecil),
        items_porsi_besar = VALUES(items_porsi_besar),
        total_harga_kecil = VALUES(total_harga_kecil),
        total_harga_besar = VALUES(total_harga_besar),
        energi_kkal = VALUES(energi_kkal),
        protein_gram = VALUES(protein_gram),
        lemak_gram = VALUES(lemak_gram),
        karbohidrat_gram = VALUES(karbohidrat_gram),
        serat_gram = VALUES(serat_gram),
        gizi_porsi_besar = VALUES(gizi_porsi_besar),
        gizi_porsi_kecil = VALUES(gizi_porsi_kecil),
        sasaran = VALUES(sasaran),
        total_distribusi = VALUES(total_distribusi),
        rincian_komponen = VALUES(rincian_komponen),
        catatan_gizi = VALUES(catatan_gizi),
        image_url = VALUES(image_url),
        foto_file_name = VALUES(foto_file_name),
        foto_file_size_kb = VALUES(foto_file_size_kb),
        petugas = VALUES(petugas)`,
      [
        String(record.id),
        String(record.tanggalOperasional || record.tanggal_operasional || record.tanggal || ''),
        String(record.hari || ''),
        String(record.hariTanggalFormatted || record.hari_tanggal_formatted || ''),
        String(record.namaMenu || record.nama_menu || ''),
        String(record.kategoriPorsi || record.kategori_porsi || 'Porsi Besar & Porsi Kecil'),
        String(record.namaSppg ?? record.nama_sppg ?? 'SPPG PROBOLINGGO KREJENGAN TEMENGGUNGAN 001'),
        String(record.yayasan ?? 'YAYASAN HAFSHAWATY'),
        String(record.kaSppg ?? record.ka_sppg ?? 'Sri Rohayu, S. Pd'),
        String(record.plog ?? 'Fitria, S. ST'),
        String(record.plok ?? 'Muhammad Fadil, S.Akun'),
        JSON.stringify(itemsKecil),
        JSON.stringify(itemsBesar),
        totalHargaKecil,
        totalHargaBesar,
        Number(record.energiKkal) || 0,
        Number(record.proteinGram) || 0,
        Number(record.lemakGram) || 0,
        Number(record.karbohidratGram) || 0,
        Number(record.seratGram) || 0,
        JSON.stringify(record.giziPorsiBesar ?? record.gizi_porsi_besar ?? {}),
        JSON.stringify(record.giziPorsiKecil ?? record.gizi_porsi_kecil ?? {}),
        JSON.stringify(normalizedSasaran),
        totalDistribusi,
        JSON.stringify(record.rincianKomponen || {}),
        String(record.catatanGizi || ''),
        imageUrl,
        String(record.fotoFileName || ''),
        Number(record.fotoFileSizeKb) || 0,
        String(record.petugas || 'Ahli Gizi SPPG'),
      ]
    );
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM menu_harian_mysql WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 2. SIKLUS MENU MYSQL REPOSITORY
// ============================================================================
export const mysqlSiklusMenu = {
  async list(filters?: { tanggal?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.tanggal?.trim()) {
      conditions.push('tanggal = ?');
      params.push(filters.tanggal.trim());
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM siklus_menu_mysql ${whereClause} ORDER BY tanggal DESC`,
      params
    );
    return rows.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      porsiKecil: safeParseJsonField(r.porsi_kecil, []),
      porsiBesar: safeParseJsonField(r.porsi_besar, []),
      customColumns: safeParseJsonField(r.custom_columns, []),
      sasaranKecil: r.sasaran_kecil || 'SD 1-3',
      sasaranBesar: r.sasaran_besar || 'SMP/SMA',
      serat: Number(r.serat) || 0,
      isLocked: Boolean(r.is_locked),
      imageUrl: r.image_url || '',
      image_url: r.image_url || '',
      petugas: r.petugas || 'Ahli Gizi SPPG',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const imageUrl = sanitizeMysqlImageUrl(record.image_url ?? record.imageUrl ?? record.fotoUrl);
    const porsiBesarArr = Array.isArray(record.porsiBesar) ? record.porsiBesar : [];
    const computedSerat =
      record.serat !== undefined
        ? Number(record.serat) || 0
        : porsiBesarArr.reduce((acc: number, row: any) => acc + (Number(row?.serat) || 0), 0);

    await activePool.execute<ResultSetHeader>(
      `INSERT INTO siklus_menu_mysql (
        id, tanggal, porsi_kecil, porsi_besar, custom_columns, sasaran_kecil, sasaran_besar, serat, is_locked, image_url, petugas
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        porsi_kecil = VALUES(porsi_kecil),
        porsi_besar = VALUES(porsi_besar),
        custom_columns = VALUES(custom_columns),
        sasaran_kecil = VALUES(sasaran_kecil),
        sasaran_besar = VALUES(sasaran_besar),
        serat = VALUES(serat),
        is_locked = VALUES(is_locked),
        image_url = VALUES(image_url),
        petugas = VALUES(petugas)`,
      [
        String(record.id),
        String(record.tanggal),
        JSON.stringify(record.porsiKecil || []),
        JSON.stringify(record.porsiBesar || []),
        JSON.stringify(record.customColumns || []),
        String(record.sasaranKecil || 'SD 1-3'),
        String(record.sasaranBesar || 'SMP/SMA'),
        Math.round(computedSerat * 10) / 10,
        record.isLocked ? 1 : 0,
        imageUrl,
        String(record.petugas || 'Ahli Gizi SPPG'),
      ]
    );
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM siklus_menu_mysql WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 3. LAPORAN DISTRIBUSI MYSQL REPOSITORY
// ============================================================================
export const mysqlLaporanDistribusi = {
  async list(filters?: {
    tanggal?: string;
    startDate?: string;
    endDate?: string;
    armada?: string;
    distributor?: string;
    search?: string;
  }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.tanggal?.trim()) {
      conditions.push('tanggal = ?');
      params.push(filters.tanggal.trim());
    }
    if (filters?.startDate?.trim()) {
      conditions.push('tanggal >= ?');
      params.push(filters.startDate.trim());
    }
    if (filters?.endDate?.trim()) {
      conditions.push('tanggal <= ?');
      params.push(filters.endDate.trim());
    }
    const armadaFilter = (filters?.distributor || filters?.armada || '').trim();
    if (armadaFilter) {
      conditions.push('(LOWER(TRIM(armada)) = LOWER(?) OR LOWER(armada) LIKE LOWER(?) OR LOWER(armada) LIKE LOWER(?))');
      params.push(armadaFilter, `${armadaFilter} (%`, `%${armadaFilter}%`);
    }
    if (filters?.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      conditions.push('(sekolah LIKE ? OR armada LIKE ? OR catatan LIKE ? OR tanggal LIKE ? OR nama_petugas_penginput LIKE ? OR id_petugas_penginput LIKE ? OR nama_petugas_pengisi LIKE ? OR id_petugas LIKE ?)');
      params.push(like, like, like, like, like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limitCount = conditions.length > 0 ? 500 : 100;
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM laporan_distribusi_mysql ${whereClause} ORDER BY tanggal DESC, id DESC LIMIT ${limitCount}`,
      params
    );

    return rows.map((r) => {
      const resolvedIdPetugas = r.id_petugas_penginput || r.id_petugas || '';
      const resolvedNamaPetugas = r.nama_petugas_penginput || r.nama_petugas_pengisi || '';
      return {
        id: String(r.id),
        tanggal: r.tanggal,
        idPetugas: resolvedIdPetugas,
        namaPetugasPengisi: resolvedNamaPetugas,
        idPetugasPenginput: resolvedIdPetugas,
        namaPetugasPenginput: resolvedNamaPetugas,
        driverId: '',
        driverNama: r.armada || '',
        armada: r.armada || '',
        driverFoto: '',
        driverKendaraan: r.armada || '',
        instansiId: '',
        namaInstansi: r.sekolah || '',
        sekolah: r.sekolah || '',
        jumlahPenerimaManfaat: Number(r.porsi) || 0,
        porsi: Number(r.porsi) || 0,
        jamPengiriman: r.jam_kirim || '',
        jamPenjemputan: r.jam_jemput || '',
        dokPengiriman: r.foto_pengiriman || '',
        dokPenjemputan: r.foto_penjemputan || '',
        fotoPengiriman: r.foto_pengiriman || '',
        fotoPenjemputan: r.foto_penjemputan || '',
        catatan: r.catatan || '',
        status: (r.status || 'Selesai') as 'Selesai' | 'Dalam Proses' | 'Dibatalkan',
        telegramStatus: r.telegram_status || '',
        mysqlSaved: true,
        createdBy: resolvedNamaPetugas || r.armada || 'Petugas Distribusi',
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      };
    });
  },

  async findById(id: string) {
    const activePool = getMysqlPool();
    if (!activePool) return null;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return null;

    const [rows] = await activePool.execute<RowDataPacket[]>(
      'SELECT * FROM laporan_distribusi_mysql WHERE id = ? LIMIT 1',
      [numericId]
    );
    const r = rows[0];
    if (!r) return null;

    const resolvedIdPetugas = r.id_petugas_penginput || r.id_petugas || '';
    const resolvedNamaPetugas = r.nama_petugas_penginput || r.nama_petugas_pengisi || '';
    return {
      id: String(r.id),
      tanggal: r.tanggal,
      idPetugas: resolvedIdPetugas,
      namaPetugasPengisi: resolvedNamaPetugas,
      idPetugasPenginput: resolvedIdPetugas,
      namaPetugasPenginput: resolvedNamaPetugas,
      driverId: '',
      driverNama: r.armada || '',
      armada: r.armada || '',
      driverFoto: '',
      driverKendaraan: r.armada || '',
      instansiId: '',
      namaInstansi: r.sekolah || '',
      sekolah: r.sekolah || '',
      jumlahPenerimaManfaat: Number(r.porsi) || 0,
      porsi: Number(r.porsi) || 0,
      jamPengiriman: r.jam_kirim || '',
      jamPenjemputan: r.jam_jemput || '',
      dokPengiriman: r.foto_pengiriman || '',
      dokPenjemputan: r.foto_penjemputan || '',
      fotoPengiriman: r.foto_pengiriman || '',
      fotoPenjemputan: r.foto_penjemputan || '',
      catatan: r.catatan || '',
      status: (r.status || 'Selesai') as 'Selesai' | 'Dalam Proses' | 'Dibatalkan',
      telegramStatus: r.telegram_status || '',
      mysqlSaved: true,
      createdBy: resolvedNamaPetugas || r.armada || 'Petugas Distribusi',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
    };
  },

  async insert(record: Record<string, any>): Promise<string | null> {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const fotoPengiriman = sanitizeMysqlImageUrl(
      record.foto_pengiriman ?? record.fotoPengiriman ?? record.dokPengiriman ?? record.image_url
    );
    const fotoPenjemputan = sanitizeMysqlImageUrl(
      record.foto_penjemputan ?? record.fotoPenjemputan ?? record.dokPenjemputan ?? record.image_url_penjemputan
    );
    const idPetugas = String(
      record.id_petugas_penginput || record.idPetugasPenginput || record.id_petugas || record.idPetugas || ''
    )
      .trim()
      .toUpperCase()
      .slice(0, 16);
    const namaPetugasPengisi = String(
      record.nama_petugas_penginput || record.namaPetugasPenginput || record.nama_petugas_pengisi || record.namaPetugasPengisi || ''
    )
      .trim()
      .slice(0, 150);
    const armada = String(record.distributor || record.armada || record.driverNama || record.driverKendaraan || '').trim();
    const sekolah = String(record.sekolah || record.namaInstansi || '').trim();
    const porsi = Number(record.porsi ?? record.jumlahPenerimaManfaat) || 0;
    const jamKirim = String(record.jam_kirim || record.jamPengiriman || '').trim();
    const jamJemput = String(record.jam_jemput || record.jamPenjemputan || '').trim();
    const status = String(record.status || 'Selesai').trim().slice(0, 50) || 'Selesai';
    const telegramStatus = String(record.telegram_status ?? record.telegramStatus ?? '').trim().slice(0, 100);

    const [result] = await activePool.execute<ResultSetHeader>(
      `INSERT INTO laporan_distribusi_mysql (
        tanggal, id_petugas, nama_petugas_pengisi, id_petugas_penginput, nama_petugas_penginput,
        armada, sekolah, porsi, jam_kirim, jam_jemput,
        catatan, foto_pengiriman, foto_penjemputan, status, telegram_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(record.tanggal || ''),
        idPetugas,
        namaPetugasPengisi,
        idPetugas,
        namaPetugasPengisi,
        armada,
        sekolah,
        porsi,
        jamKirim,
        jamJemput,
        String(record.catatan || ''),
        fotoPengiriman,
        fotoPenjemputan,
        status,
        telegramStatus,
      ]
    );

    return result.insertId ? String(result.insertId) : null;
  },

  async updateTelegramStatus(id: string, telegramStatus: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'UPDATE laporan_distribusi_mysql SET telegram_status = ? WHERE id = ?',
      [String(telegramStatus || '').trim().slice(0, 100), numericId]
    );
    return result.affectedRows > 0;
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const numericId = Number(record.id);
    const fotoPengiriman = sanitizeMysqlImageUrl(
      record.foto_pengiriman ?? record.fotoPengiriman ?? record.dokPengiriman ?? record.image_url
    );
    const fotoPenjemputan = sanitizeMysqlImageUrl(
      record.foto_penjemputan ?? record.fotoPenjemputan ?? record.dokPenjemputan ?? record.image_url_penjemputan
    );
    const idPetugas = String(
      record.id_petugas_penginput || record.idPetugasPenginput || record.id_petugas || record.idPetugas || ''
    )
      .trim()
      .toUpperCase()
      .slice(0, 16);
    const namaPetugasPengisi = String(
      record.nama_petugas_penginput || record.namaPetugasPenginput || record.nama_petugas_pengisi || record.namaPetugasPengisi || ''
    )
      .trim()
      .slice(0, 150);
    const armada = String(record.distributor || record.armada || record.driverNama || record.driverKendaraan || '').trim();
    const sekolah = String(record.sekolah || record.namaInstansi || '').trim();
    const porsi = Number(record.porsi ?? record.jumlahPenerimaManfaat) || 0;
    const jamKirim = String(record.jam_kirim || record.jamPengiriman || '').trim();
    const jamJemput = String(record.jam_jemput || record.jamPenjemputan || '').trim();
    const status = String(record.status || 'Selesai').trim().slice(0, 50) || 'Selesai';
    const telegramStatus = String(record.telegram_status ?? record.telegramStatus ?? '').trim().slice(0, 100);

    const idPetugasParam = idPetugas || null;
    const namaPetugasParam = namaPetugasPengisi || null;
    const telegramStatusParam = telegramStatus || null;

    if (Number.isInteger(numericId) && numericId > 0) {
      const [updateRes] = await activePool.execute<ResultSetHeader>(
        `UPDATE laporan_distribusi_mysql
         SET tanggal = ?,
             id_petugas = COALESCE(?, id_petugas),
             nama_petugas_pengisi = COALESCE(?, nama_petugas_pengisi),
             id_petugas_penginput = COALESCE(?, id_petugas_penginput),
             nama_petugas_penginput = COALESCE(?, nama_petugas_penginput),
             armada = ?, sekolah = ?, porsi = ?, jam_kirim = ?, jam_jemput = ?,
             catatan = ?, foto_pengiriman = ?, foto_penjemputan = ?,
             status = ?,
             telegram_status = COALESCE(?, telegram_status)
         WHERE id = ?`,
        [
          String(record.tanggal || ''),
          idPetugasParam,
          namaPetugasParam,
          idPetugasParam,
          namaPetugasParam,
          armada,
          sekolah,
          porsi,
          jamKirim,
          jamJemput,
          String(record.catatan || ''),
          fotoPengiriman,
          fotoPenjemputan,
          status,
          telegramStatusParam,
          numericId,
        ]
      );
      if (updateRes.affectedRows > 0) {
        return true;
      }
    }

    const insertedId = await mysqlLaporanDistribusi.insert(record);
    return Boolean(insertedId);
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM laporan_distribusi_mysql WHERE id = ?',
      [numericId]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 4. SUHU OMPRENG MYSQL REPOSITORY
// ============================================================================
function sanitizeSesiJsonUrls(sesiObj: any) {
  if (!sesiObj || typeof sesiObj !== 'object') return {};
  const clone = { ...sesiObj };
  for (const key of ['makananPokok', 'proteinHewani', 'proteinNabati', 'sayuran']) {
    if (clone[key] && typeof clone[key] === 'object') {
      clone[key] = {
        ...clone[key],
        fotoUrl: sanitizeMysqlImageUrl(clone[key].fotoUrl),
      };
    }
  }
  return clone;
}

export const mysqlSuhuOmpreng = {
  async list(filters?: { tanggal?: string; jenisPengukuran?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.tanggal?.trim()) {
      conditions.push('tanggal = ?');
      params.push(filters.tanggal.trim());
    }
    if (filters?.jenisPengukuran?.trim()) {
      conditions.push('jenis_pengukuran = ?');
      params.push(filters.jenisPengukuran.trim());
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM suhu_ompreng_mysql ${whereClause} ORDER BY tanggal DESC, created_at DESC`,
      params
    );

    return rows.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      jenisPengukuran: r.jenis_pengukuran || 'Masuk Ompreng',
      sesi: r.sesi || 'Sesi 1',
      petugas: r.petugas || '',
      petugasRole: r.petugas_role || '',
      status: r.status || '',
      catatan: r.catatan || '',
      sesi1: safeParseJsonField(r.sesi1, undefined),
      sesi2: safeParseJsonField(r.sesi2, undefined),
      sesi3: safeParseJsonField(r.sesi3, undefined),
      image_url: r.image_url || '',
      image_url_hewani: r.image_url_hewani || '',
      image_url_nabati: r.image_url_nabati || '',
      image_url_sayuran: r.image_url_sayuran || '',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const s1 = sanitizeSesiJsonUrls(record.sesi1);
    const s2 = sanitizeSesiJsonUrls(record.sesi2);
    const s3 = sanitizeSesiJsonUrls(record.sesi3);

    const activeSesi = s3?.makananPokok?.fotoUrl || s3?.proteinHewani?.fotoUrl
      ? s3
      : s2?.makananPokok?.fotoUrl || s2?.proteinHewani?.fotoUrl
        ? s2
        : s1;

    const imgPokok = sanitizeMysqlImageUrl(
      record.image_url ?? activeSesi?.makananPokok?.fotoUrl ?? s1?.makananPokok?.fotoUrl
    );
    const imgHewani = sanitizeMysqlImageUrl(
      record.image_url_hewani ?? activeSesi?.proteinHewani?.fotoUrl ?? s1?.proteinHewani?.fotoUrl
    );
    const imgNabati = sanitizeMysqlImageUrl(
      record.image_url_nabati ?? activeSesi?.proteinNabati?.fotoUrl ?? s1?.proteinNabati?.fotoUrl
    );
    const imgSayuran = sanitizeMysqlImageUrl(
      record.image_url_sayuran ?? activeSesi?.sayuran?.fotoUrl ?? s1?.sayuran?.fotoUrl
    );

    await activePool.execute<ResultSetHeader>(
      `INSERT INTO suhu_ompreng_mysql (
        id, tanggal, jenis_pengukuran, sesi, petugas, petugas_role, status, catatan,
        sesi1, sesi2, sesi3, image_url, image_url_hewani, image_url_nabati, image_url_sayuran
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        sesi = VALUES(sesi),
        petugas = VALUES(petugas),
        petugas_role = VALUES(petugas_role),
        status = VALUES(status),
        catatan = VALUES(catatan),
        sesi1 = VALUES(sesi1),
        sesi2 = VALUES(sesi2),
        sesi3 = VALUES(sesi3),
        image_url = VALUES(image_url),
        image_url_hewani = VALUES(image_url_hewani),
        image_url_nabati = VALUES(image_url_nabati),
        image_url_sayuran = VALUES(image_url_sayuran)`,
      [
        String(record.id),
        String(record.tanggal),
        String(record.jenisPengukuran || 'Masuk Ompreng'),
        String(record.sesi || 'Sesi 1'),
        String(record.petugas || ''),
        String(record.petugasRole || ''),
        String(record.status || ''),
        String(record.catatan || ''),
        JSON.stringify(s1),
        JSON.stringify(s2),
        JSON.stringify(s3),
        imgPokok,
        imgHewani,
        imgNabati,
        imgSayuran,
      ]
    );
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM suhu_ompreng_mysql WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 5. BARANG DATANG / LOGISTIK MYSQL REPOSITORY
// ============================================================================
export const mysqlBarangDatang = {
  async list(filters?: { tanggal?: string; startDate?: string; endDate?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.tanggal?.trim()) {
      conditions.push('tanggal = ?');
      params.push(filters.tanggal.trim());
    }
    if (filters?.startDate?.trim()) {
      conditions.push('tanggal >= ?');
      params.push(filters.startDate.trim());
    }
    if (filters?.endDate?.trim()) {
      conditions.push('tanggal <= ?');
      params.push(filters.endDate.trim());
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM barang_datang_mysql ${whereClause} ORDER BY tanggal DESC, created_at DESC`,
      params
    );

    return rows.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      hari: r.hari || '',
      hariTanggalFormatted: r.hari_tanggal_formatted || '',
      namaBarang: r.nama_barang,
      jumlahMasuk: Number(r.jumlah_masuk) || 0,
      satuan: r.satuan || '',
      jenisBarang: r.jenis_barang || 'Bahan Baku',
      kualitasProduk: r.kualitas_produk || 'Baik',
      dokumentasiUrl: r.image_url || '',
      image_url: r.image_url || '',
      keterangan: r.keterangan || '',
      petugas: r.petugas || 'Petugas Logistik',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const imageUrl = sanitizeMysqlImageUrl(record.image_url ?? record.dokumentasiUrl);
    await activePool.execute<ResultSetHeader>(
      `INSERT INTO barang_datang_mysql (
        id, tanggal, hari, hari_tanggal_formatted, nama_barang, jumlah_masuk,
        satuan, jenis_barang, kualitas_produk, image_url, keterangan, petugas
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        tanggal = VALUES(tanggal),
        hari = VALUES(hari),
        hari_tanggal_formatted = VALUES(hari_tanggal_formatted),
        nama_barang = VALUES(nama_barang),
        jumlah_masuk = VALUES(jumlah_masuk),
        satuan = VALUES(satuan),
        jenis_barang = VALUES(jenis_barang),
        kualitas_produk = VALUES(kualitas_produk),
        image_url = VALUES(image_url),
        keterangan = VALUES(keterangan),
        petugas = VALUES(petugas)`,
      [
        String(record.id),
        String(record.tanggal),
        String(record.hari || ''),
        String(record.hariTanggalFormatted || ''),
        String(record.namaBarang || ''),
        Number(record.jumlahMasuk) || 0,
        String(record.satuan || ''),
        String(record.jenisBarang || 'Bahan Baku'),
        String(record.kualitasProduk || 'Baik'),
        imageUrl,
        String(record.keterangan || ''),
        String(record.petugas || 'Petugas Logistik'),
      ]
    );
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM barang_datang_mysql WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 6. MASTER BAHAN TKPI MYSQL REPOSITORY
// ============================================================================
export const DEFAULT_TKPI_SEED_ROWS = [
  { id: 'tkpi-beras', namaBahan: 'Beras', kategori: 'Karbohidrat', bddPersen: 100, energiKkal: 357.0, proteinG: 8.4, lemakG: 1.7, karbohidratG: 77.1, seratG: 0.2 },
  { id: 'tkpi-nasi', namaBahan: 'Nasi Putih', kategori: 'Karbohidrat', bddPersen: 100, energiKkal: 180.0, proteinG: 3.0, lemakG: 0.3, karbohidratG: 39.8, seratG: 0.2 },
  { id: 'tkpi-jagung', namaBahan: 'Jagung Pipil Kuning', kategori: 'Karbohidrat', bddPersen: 90, energiKkal: 147.0, proteinG: 5.1, lemakG: 0.7, karbohidratG: 31.5, seratG: 2.8 },
  { id: 'tkpi-kentang', namaBahan: 'Kentang', kategori: 'Karbohidrat', bddPersen: 85, energiKkal: 62.0, proteinG: 2.1, lemakG: 0.2, karbohidratG: 13.5, seratG: 0.5 },
  { id: 'tkpi-terigu', namaBahan: 'Tepung Terigu', kategori: 'Karbohidrat', bddPersen: 100, energiKkal: 333.0, proteinG: 9.0, lemakG: 1.0, karbohidratG: 77.2, seratG: 0.3 },
  { id: 'tkpi-ayam', namaBahan: 'Daging Ayam', kategori: 'Lauk Hewani', bddPersen: 58, energiKkal: 298.0, proteinG: 18.2, lemakG: 25.0, karbohidratG: 0.0, seratG: 0.0 },
  { id: 'tkpi-ayam-fillet', namaBahan: 'Daging Ayam Fillet (Dada)', kategori: 'Lauk Hewani', bddPersen: 100, energiKkal: 165.0, proteinG: 23.0, lemakG: 3.6, karbohidratG: 0.0, seratG: 0.0 },
  { id: 'tkpi-telur', namaBahan: 'Telur Ayam', kategori: 'Lauk Hewani', bddPersen: 89, energiKkal: 154.0, proteinG: 12.4, lemakG: 10.8, karbohidratG: 0.7, seratG: 0.0 },
  { id: 'tkpi-sapi', namaBahan: 'Daging Sapi', kategori: 'Lauk Hewani', bddPersen: 100, energiKkal: 273.0, proteinG: 17.5, lemakG: 22.0, karbohidratG: 0.0, seratG: 0.0 },
  { id: 'tkpi-ikan-tuna', namaBahan: 'Ikan Tuna Segar', kategori: 'Lauk Hewani', bddPersen: 80, energiKkal: 108.0, proteinG: 23.4, lemakG: 1.0, karbohidratG: 0.0, seratG: 0.0 },
  { id: 'tkpi-ikan-kembung', namaBahan: 'Ikan Kembung', kategori: 'Lauk Hewani', bddPersen: 80, energiKkal: 125.0, proteinG: 21.3, lemakG: 3.4, karbohidratG: 2.2, seratG: 0.0 },
  { id: 'tkpi-tempe', namaBahan: 'Tempe', kategori: 'Lauk Nabati', bddPersen: 100, energiKkal: 201.0, proteinG: 20.8, lemakG: 8.8, karbohidratG: 13.5, seratG: 1.4 },
  { id: 'tkpi-tahu', namaBahan: 'Tahu', kategori: 'Lauk Nabati', bddPersen: 100, energiKkal: 80.0, proteinG: 10.9, lemakG: 4.7, karbohidratG: 0.8, seratG: 0.1 },
  { id: 'tkpi-wortel', namaBahan: 'Wortel', kategori: 'Sayur', bddPersen: 80, energiKkal: 36.0, proteinG: 1.0, lemakG: 0.6, karbohidratG: 7.9, seratG: 1.0 },
  { id: 'tkpi-bayam', namaBahan: 'Bayam', kategori: 'Sayur', bddPersen: 71, energiKkal: 16.0, proteinG: 0.9, lemakG: 0.4, karbohidratG: 2.9, seratG: 0.7 },
  { id: 'tkpi-buncis', namaBahan: 'Buncis', kategori: 'Sayur', bddPersen: 90, energiKkal: 34.0, proteinG: 2.4, lemakG: 0.3, karbohidratG: 7.2, seratG: 1.9 },
  { id: 'tkpi-brokoli', namaBahan: 'Brokoli', kategori: 'Sayur', bddPersen: 75, energiKkal: 34.0, proteinG: 2.8, lemakG: 0.4, karbohidratG: 6.6, seratG: 2.6 },
  { id: 'tkpi-tauge', namaBahan: 'Tauge Kacang Hijau', kategori: 'Sayur', bddPersen: 100, energiKkal: 34.0, proteinG: 3.7, lemakG: 1.2, karbohidratG: 4.3, seratG: 1.1 },
  { id: 'tkpi-pisang', namaBahan: 'Pisang', kategori: 'Buah', bddPersen: 75, energiKkal: 108.0, proteinG: 1.0, lemakG: 0.8, karbohidratG: 24.3, seratG: 1.9 },
  { id: 'tkpi-pepaya', namaBahan: 'Pepaya', kategori: 'Buah', bddPersen: 75, energiKkal: 46.0, proteinG: 0.5, lemakG: 0.1, karbohidratG: 12.2, seratG: 1.6 },
  { id: 'tkpi-semangka', namaBahan: 'Semangka', kategori: 'Buah', bddPersen: 46, energiKkal: 28.0, proteinG: 0.5, lemakG: 0.2, karbohidratG: 6.9, seratG: 0.4 },
  { id: 'tkpi-jeruk', namaBahan: 'Jeruk Manis', kategori: 'Buah', bddPersen: 72, energiKkal: 45.0, proteinG: 0.9, lemakG: 0.2, karbohidratG: 11.2, seratG: 1.4 },
  { id: 'tkpi-kelengkeng', namaBahan: 'Kelengkeng', kategori: 'Buah', bddPersen: 60, energiKkal: 60.0, proteinG: 1.3, lemakG: 0.1, karbohidratG: 15.1, seratG: 1.1 },
  { id: 'tkpi-minyak-sawit', namaBahan: 'Minyak Sawit', kategori: 'Bumbu & Minyak', bddPersen: 100, energiKkal: 884.0, proteinG: 0.0, lemakG: 100.0, karbohidratG: 0.0, seratG: 0.0 },
  { id: 'tkpi-gula-pasir', namaBahan: 'Gula Pasir', kategori: 'Bumbu & Minyak', bddPersen: 100, energiKkal: 394.0, proteinG: 0.0, lemakG: 0.0, karbohidratG: 94.0, seratG: 0.0 },
  { id: 'tkpi-bawang-merah', namaBahan: 'Bawang Merah', kategori: 'Bumbu & Minyak', bddPersen: 90, energiKkal: 46.0, proteinG: 1.5, lemakG: 0.3, karbohidratG: 9.2, seratG: 1.7 },
];

export function parseTkpiNumberServer(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  const raw = String(val).trim();
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (lower === '-' || lower === '—' || lower === 'na' || lower === 'n/a' || lower === 'tr' || lower === 'trace' || lower === 'null' || lower === 'undefined') {
    return fallback;
  }
  let cleaned = raw.replace(/\s+/g, '').replace(/[^0-9.,+-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '+' || cleaned === '.' || cleaned === ',') {
    return fallback;
  }

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const commaCount = (cleaned.match(/,/g) || []).length;
    if (commaCount === 1) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (lastDot !== -1) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  if (cleaned.endsWith('.')) {
    cleaned = cleaned.slice(0, -1);
  }
  if (!cleaned || cleaned === '-' || cleaned === '+') return fallback;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.max(0, num) : fallback;
}

export function mapTkpiRowFromMysql(r: RowDataPacket) {
  return {
    id: r.id,
    kelompokPangan: r.kelompok_pangan || '',
    jenis: r.jenis || '',
    kodeTkpi: r.kode_tkpi || '',
    namaBahan: r.nama_bahan,
    sumber: r.sumber || '',
    kategori: r.kategori || 'Karbohidrat',
    bddPersen: Number(r.bdd_persen) || 100,
    airG: Number(r.air_g) || 0,
    energiKkal: Number(r.energi_kkal) || 0,
    proteinG: Number(r.protein_g) || 0,
    lemakG: Number(r.lemak_g) || 0,
    karbohidratG: Number(r.karbohidrat_g) || 0,
    seratG: Number(r.serat_g) || 0,
    abuG: Number(r.abu_g) || 0,
    kalsiumMg: Number(r.kalsium_mg) || 0,
    fosforMg: Number(r.fosfor_mg) || 0,
    besiMg: Number(r.besi_mg) || 0,
    natriumMg: Number(r.natrium_mg) || 0,
    kaliumMg: Number(r.kalium_mg) || 0,
    tembagaMg: Number(r.tembaga_mg) || 0,
    sengMg: Number(r.seng_mg) || 0,
    retinolMcg: Number(r.retinol_mcg) || 0,
    bKarotenMcg: Number(r.b_karoten_mcg) || 0,
    karotenTotalMcg: Number(r.karoten_total_mcg) || 0,
    thiaminMg: Number(r.thiamin_mg) || 0,
    riboflavinMg: Number(r.riboflavin_mg) || 0,
    niasinMg: Number(r.niasin_mg) || 0,
    vitCMg: Number(r.vit_c_mg) || 0,
  };
}

function buildTkpiTuple(record: Record<string, any>) {
  const round2 = (v: unknown, fb = 0) => Math.round(parseTkpiNumberServer(v, fb) * 100) / 100;
  const round3 = (v: unknown, fb = 0) => Math.round(parseTkpiNumberServer(v, fb) * 1000) / 1000;
  const bddRaw = round2(record.bddPersen ?? record.bdd_persen ?? 100, 100);
  const safeBdd = bddRaw >= 1 && bddRaw <= 100 ? bddRaw : bddRaw > 100 ? 100 : 100;

  return [
    String(record.id).slice(0, 64),
    String(record.kelompokPangan ?? record.kelompok_pangan ?? '').trim().slice(0, 255),
    String(record.jenis ?? '').trim().slice(0, 100),
    String(record.kodeTkpi ?? record.kode_tkpi ?? '').trim().slice(0, 64),
    String(record.namaBahan ?? record.nama_bahan ?? '').trim().slice(0, 255),
    String(record.sumber ?? '').trim().slice(0, 120),
    String(record.kategori || 'Karbohidrat').trim().slice(0, 60),
    safeBdd,
    round2(record.airG ?? record.air_g),
    round2(record.energiKkal ?? record.energi_kkal),
    round2(record.proteinG ?? record.protein_g),
    round2(record.lemakG ?? record.lemak_g),
    round2(record.karbohidratG ?? record.karbohidrat_g),
    round2(record.seratG ?? record.serat_g),
    round2(record.abuG ?? record.abu_g),
    round2(record.kalsiumMg ?? record.kalsium_mg),
    round2(record.fosforMg ?? record.fosfor_mg),
    round2(record.besiMg ?? record.besi_mg),
    round2(record.natriumMg ?? record.natrium_mg),
    round2(record.kaliumMg ?? record.kalium_mg),
    round3(record.tembagaMg ?? record.tembaga_mg),
    round2(record.sengMg ?? record.seng_mg),
    round2(record.retinolMcg ?? record.retinol_mcg),
    round2(record.bKarotenMcg ?? record.b_karoten_mcg),
    round2(record.karotenTotalMcg ?? record.karoten_total_mcg),
    round3(record.thiaminMg ?? record.thiamin_mg),
    round3(record.riboflavinMg ?? record.riboflavin_mg),
    round2(record.niasinMg ?? record.niasin_mg),
    round2(record.vitCMg ?? record.vit_c_mg),
  ];
}

export const mysqlBahanTkpi = {
  async list(filters?: { kategori?: string; search?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.kategori?.trim() && filters.kategori !== 'Semua') {
      conditions.push('kategori = ?');
      params.push(filters.kategori.trim());
    }
    if (filters?.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      conditions.push('(nama_bahan LIKE ? OR kode_tkpi LIKE ? OR kelompok_pangan LIKE ?)');
      params.push(like, like, like);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM master_bahan_tkpi ${whereClause} ORDER BY nama_bahan ASC, id ASC`,
      params
    );

    return rows.map(mapTkpiRowFromMysql);
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const tuple = buildTkpiTuple(record);
    await activePool.execute<ResultSetHeader>(
      `INSERT INTO master_bahan_tkpi (
        id, kelompok_pangan, jenis, kode_tkpi, nama_bahan, sumber, kategori, bdd_persen,
        air_g, energi_kkal, protein_g, lemak_g, karbohidrat_g, serat_g, abu_g,
        kalsium_mg, fosfor_mg, besi_mg, natrium_mg, kalium_mg, tembaga_mg, seng_mg,
        retinol_mcg, b_karoten_mcg, karoten_total_mcg, thiamin_mg, riboflavin_mg, niasin_mg, vit_c_mg
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        kelompok_pangan = VALUES(kelompok_pangan),
        jenis = VALUES(jenis),
        kode_tkpi = VALUES(kode_tkpi),
        nama_bahan = VALUES(nama_bahan),
        sumber = VALUES(sumber),
        kategori = VALUES(kategori),
        bdd_persen = VALUES(bdd_persen),
        air_g = VALUES(air_g),
        energi_kkal = VALUES(energi_kkal),
        protein_g = VALUES(protein_g),
        lemak_g = VALUES(lemak_g),
        karbohidrat_g = VALUES(karbohidrat_g),
        serat_g = VALUES(serat_g),
        abu_g = VALUES(abu_g),
        kalsium_mg = VALUES(kalsium_mg),
        fosfor_mg = VALUES(fosfor_mg),
        besi_mg = VALUES(besi_mg),
        natrium_mg = VALUES(natrium_mg),
        kalium_mg = VALUES(kalium_mg),
        tembaga_mg = VALUES(tembaga_mg),
        seng_mg = VALUES(seng_mg),
        retinol_mcg = VALUES(retinol_mcg),
        b_karoten_mcg = VALUES(b_karoten_mcg),
        karoten_total_mcg = VALUES(karoten_total_mcg),
        thiamin_mg = VALUES(thiamin_mg),
        riboflavin_mg = VALUES(riboflavin_mg),
        niasin_mg = VALUES(niasin_mg),
        vit_c_mg = VALUES(vit_c_mg)`,
      tuple
    );
    return true;
  },

  async importBatch(
    items: Array<Record<string, any>>,
    duplicateMode: 'skip' | 'update' = 'update'
  ): Promise<{ inserted: number; updated: number; skipped: number }> {
    const activePool = getMysqlPool();
    if (!activePool) {
      throw new Error('Koneksi database MySQL belum tersedia');
    }

    const conn = await activePool.getConnection();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    try {
      await conn.beginTransaction();

      const [existingRows] = await conn.query<RowDataPacket[]>(
        'SELECT id, kode_tkpi, nama_bahan, kelompok_pangan FROM master_bahan_tkpi'
      );

      const usedIds = new Set<string>();
      const idByKode = new Map<string, string>();
      const idByNameGroup = new Map<string, string>();

      for (const row of existingRows) {
        const existingId = String(row.id || '').trim();
        if (existingId) usedIds.add(existingId);

        const kodeNorm = String(row.kode_tkpi || '').trim().toLowerCase();
        if (kodeNorm && !idByKode.has(kodeNorm)) {
          idByKode.set(kodeNorm, existingId);
        }

        const namaNorm = String(row.nama_bahan || '').trim().toLowerCase();
        const grpNorm = String(row.kelompok_pangan || '').trim().toLowerCase();
        if (namaNorm) {
          const ngKey = `${namaNorm}||${grpNorm}`;
          if (!idByNameGroup.has(ngKey)) {
            idByNameGroup.set(ngKey, existingId);
          }
        }
      }

      const toWrite: Array<Array<string | number>> = [];
      const seenBatchKeys = new Set<string>();

      for (const item of items) {
        const namaBahan = String(item.namaBahan ?? item.nama_bahan ?? '').trim();
        if (!namaBahan) {
          skipped += 1;
          continue;
        }
        const kodeTkpi = String(item.kodeTkpi ?? item.kode_tkpi ?? '').trim();
        const kelompokPangan = String(item.kelompokPangan ?? item.kelompok_pangan ?? '').trim();

        const kodeNorm = kodeTkpi.toLowerCase();
        const nameGroupKey = `${namaBahan.toLowerCase()}||${kelompokPangan.toLowerCase()}`;
        const batchDedupKey = kodeNorm ? `k:${kodeNorm}` : `ng:${nameGroupKey}`;

        if (seenBatchKeys.has(batchDedupKey)) {
          skipped += 1;
          continue;
        }
        seenBatchKeys.add(batchDedupKey);

        const matchedId =
          (kodeNorm ? idByKode.get(kodeNorm) : undefined) ||
          idByNameGroup.get(nameGroupKey);

        if (matchedId) {
          if (duplicateMode === 'skip') {
            skipped += 1;
            continue;
          }
          updated += 1;
          toWrite.push(buildTkpiTuple({ ...item, id: matchedId }));
        } else {
          const baseSlug = kodeNorm
            ? `tkpi-${kodeNorm.replace(/[^a-z0-9_-]/g, '')}`
            : `tkpi-${crypto.createHash('sha1').update(nameGroupKey).digest('hex').slice(0, 14)}`;
          let candidateId = baseSlug.slice(0, 64);
          let suffix = 1;
          while (usedIds.has(candidateId)) {
            candidateId = `${baseSlug.slice(0, 56)}-${suffix}`;
            suffix += 1;
          }
          usedIds.add(candidateId);
          if (kodeNorm) idByKode.set(kodeNorm, candidateId);
          idByNameGroup.set(nameGroupKey, candidateId);

          inserted += 1;
          toWrite.push(buildTkpiTuple({ ...item, id: candidateId }));
        }
      }

      const SUB_BATCH_SIZE = 100;
      const placeholdersPerRow = `(${new Array(29).fill('?').join(', ')})`;

      for (let i = 0; i < toWrite.length; i += SUB_BATCH_SIZE) {
        const slice = toWrite.slice(i, i + SUB_BATCH_SIZE);
        const valuesSql = slice.map(() => placeholdersPerRow).join(', ');
        const flatParams = slice.flat();

        await conn.query(
          `INSERT INTO master_bahan_tkpi (
            id, kelompok_pangan, jenis, kode_tkpi, nama_bahan, sumber, kategori, bdd_persen,
            air_g, energi_kkal, protein_g, lemak_g, karbohidrat_g, serat_g, abu_g,
            kalsium_mg, fosfor_mg, besi_mg, natrium_mg, kalium_mg, tembaga_mg, seng_mg,
            retinol_mcg, b_karoten_mcg, karoten_total_mcg, thiamin_mg, riboflavin_mg, niasin_mg, vit_c_mg
          ) VALUES ${valuesSql}
          ON DUPLICATE KEY UPDATE
            kelompok_pangan = VALUES(kelompok_pangan),
            jenis = VALUES(jenis),
            kode_tkpi = VALUES(kode_tkpi),
            nama_bahan = VALUES(nama_bahan),
            sumber = VALUES(sumber),
            kategori = VALUES(kategori),
            bdd_persen = VALUES(bdd_persen),
            air_g = VALUES(air_g),
            energi_kkal = VALUES(energi_kkal),
            protein_g = VALUES(protein_g),
            lemak_g = VALUES(lemak_g),
            karbohidrat_g = VALUES(karbohidrat_g),
            serat_g = VALUES(serat_g),
            abu_g = VALUES(abu_g),
            kalsium_mg = VALUES(kalsium_mg),
            fosfor_mg = VALUES(fosfor_mg),
            besi_mg = VALUES(besi_mg),
            natrium_mg = VALUES(natrium_mg),
            kalium_mg = VALUES(kalium_mg),
            tembaga_mg = VALUES(tembaga_mg),
            seng_mg = VALUES(seng_mg),
            retinol_mcg = VALUES(retinol_mcg),
            b_karoten_mcg = VALUES(b_karoten_mcg),
            karoten_total_mcg = VALUES(karoten_total_mcg),
            thiamin_mg = VALUES(thiamin_mg),
            riboflavin_mg = VALUES(riboflavin_mg),
            niasin_mg = VALUES(niasin_mg),
            vit_c_mg = VALUES(vit_c_mg)`,
          flatParams
        );
      }

      await conn.commit();
      return { inserted, updated, skipped };
    } catch (err) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback failure
      }
      throw err;
    } finally {
      conn.release();
    }
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM master_bahan_tkpi WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 7. MASTER MENU MYSQL REPOSITORY
// ============================================================================
export const mysqlMasterMenu = {
  async list(filters?: { tanggal?: string; startDate?: string; endDate?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (filters?.tanggal?.trim()) {
      conditions.push('tanggal_pelaksanaan = ?');
      params.push(filters.tanggal.trim());
    }
    if (filters?.startDate?.trim()) {
      conditions.push('tanggal_pelaksanaan >= ?');
      params.push(filters.startDate.trim());
    }
    if (filters?.endDate?.trim()) {
      conditions.push('tanggal_pelaksanaan <= ?');
      params.push(filters.endDate.trim());
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM master_menu_mysql ${whereClause} ORDER BY tanggal_pelaksanaan DESC, created_at DESC`,
      params
    );

    return rows.map((r) => ({
      id: r.id,
      tanggalPelaksanaan: r.tanggal_pelaksanaan,
      menuItems: safeParseJsonField(r.menu_items, []),
      sasaranAkg: r.sasaran_akg || 'SD 4-6',
      komponenBahan: safeParseJsonField(r.komponen_bahan, []),
      totalGizi: {
        beratBersih: safeParseJsonField<any[]>(r.komponen_bahan, []).reduce(
          (acc, x) => acc + (Number(x?.beratBersih) || 0),
          0
        ),
        energi: Number(r.total_energi) || 0,
        protein: Number(r.total_protein) || 0,
        lemak: Number(r.total_lemak) || 0,
        karbohidrat: Number(r.total_karbohidrat) || 0,
        serat: Number(r.serat) || 0,
      },
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const komponenBahan = Array.isArray(record.komponenBahan) ? record.komponenBahan : [];
    const totalGizi = record.totalGizi || {};
    const totalEnergi = Number(totalGizi.energi ?? record.totalEnergi ?? 0) || 0;
    const totalProtein = Number(totalGizi.protein ?? record.totalProtein ?? 0) || 0;
    const totalLemak = Number(totalGizi.lemak ?? record.totalLemak ?? 0) || 0;
    const totalKarbohidrat = Number(totalGizi.karbohidrat ?? record.totalKarbohidrat ?? 0) || 0;
    const totalSerat = Number(totalGizi.serat ?? record.serat ?? 0) || 0;

    await activePool.execute<ResultSetHeader>(
      `INSERT INTO master_menu_mysql (
        id, tanggal_pelaksanaan, menu_items, sasaran_akg, komponen_bahan,
        total_energi, total_protein, total_lemak, total_karbohidrat, serat
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        tanggal_pelaksanaan = VALUES(tanggal_pelaksanaan),
        menu_items = VALUES(menu_items),
        sasaran_akg = VALUES(sasaran_akg),
        komponen_bahan = VALUES(komponen_bahan),
        total_energi = VALUES(total_energi),
        total_protein = VALUES(total_protein),
        total_lemak = VALUES(total_lemak),
        total_karbohidrat = VALUES(total_karbohidrat),
        serat = VALUES(serat)`,
      [
        String(record.id),
        String(record.tanggalPelaksanaan || record.tanggal_pelaksanaan || ''),
        JSON.stringify(Array.isArray(record.menuItems) ? record.menuItems : []),
        String(record.sasaranAkg || 'SD 4-6'),
        JSON.stringify(komponenBahan),
        totalEnergi,
        totalProtein,
        totalLemak,
        totalKarbohidrat,
        totalSerat,
      ]
    );
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM master_menu_mysql WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

// ============================================================================
// 8. PORTAL SETTINGS & GENERIC MODULE REPOSITORY (MYSQL SINGLE SOURCE OF TRUTH)
// ============================================================================
export const mysqlPortalSettings = {
  async list(category?: string): Promise<Array<{ key: string; category: string; payload: any; updatedBy: string; updatedAt: string }> | null> {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const params: any[] = [];
    let where = '';
    if (category?.trim()) {
      where = 'WHERE category = ?';
      params.push(category.trim());
    }
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT setting_key, category, payload, updated_by, updated_at FROM portal_settings ${where} ORDER BY updated_at DESC`,
      params
    );
    return rows.map((r) => ({
      key: r.setting_key,
      category: r.category || 'general',
      payload: safeParseJsonField(r.payload, r.payload),
      updatedBy: r.updated_by || 'System',
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
  },

  async get(key: string): Promise<any | null> {
    const activePool = getMysqlPool();
    if (!activePool) return null;
    const [rows] = await activePool.execute<RowDataPacket[]>(
      'SELECT payload FROM portal_settings WHERE setting_key = ? LIMIT 1',
      [key.slice(0, 128)]
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return safeParseJsonField(rows[0].payload, rows[0].payload);
  },

  async upsert(key: string, payload: unknown, category = 'general', updatedBy = 'System'): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload ?? {});
    await activePool.execute<ResultSetHeader>(
      `INSERT INTO portal_settings (setting_key, category, payload, updated_by)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         category = VALUES(category),
         payload = VALUES(payload),
         updated_by = VALUES(updated_by)`,
      [key.slice(0, 128), category.slice(0, 64), serialized, updatedBy.slice(0, 150)]
    );
    return true;
  },

  async delete(key: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM portal_settings WHERE setting_key = ?',
      [key.slice(0, 128)]
    );
    return result.affectedRows > 0;
  },
};

const ALLOWED_MODULE_TABLES = new Set([
  'master_menu',
  'siklus_menu',
  'monitoring_suhu',
  'organoleptik',
  'keuangan_transaksi',
  'food_cost',
  'purchase_order',
  'e_surat',
  'penerima_manfaat',
  'sdm_shift',
]);

export function createMysqlModuleRepo(tableName: string) {
  if (!ALLOWED_MODULE_TABLES.has(tableName)) {
    throw new Error(`Tabel MySQL tidak terdaftar: ${tableName}`);
  }

  return {
    async list(filters?: { tanggal?: string; kategori?: string; status?: string; search?: string }) {
      const activePool = getMysqlPool();
      if (!activePool) return null;

      const conditions: string[] = [];
      const params: any[] = [];
      if (filters?.tanggal?.trim()) {
        conditions.push('tanggal = ?');
        params.push(filters.tanggal.trim());
      }
      if (filters?.kategori?.trim()) {
        conditions.push('kategori = ?');
        params.push(filters.kategori.trim());
      }
      if (filters?.status?.trim()) {
        conditions.push('status = ?');
        params.push(filters.status.trim());
      }
      if (filters?.search?.trim()) {
        const like = `%${filters.search.trim()}%`;
        conditions.push('(judul LIKE ? OR kategori LIKE ? OR payload LIKE ?)');
        params.push(like, like, like);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const [rows] = await activePool.execute<RowDataPacket[]>(
        `SELECT * FROM \`${tableName}\` ${where} ORDER BY tanggal DESC, updated_at DESC`,
        params
      );

      return rows.map((r) => {
        const parsed = safeParseJsonField<Record<string, any>>(r.payload, {});
        return {
          ...parsed,
          id: parsed.id || r.id,
          tanggal: parsed.tanggal || r.tanggal || '',
          kategori: parsed.kategori || r.kategori || '',
          judul: parsed.judul || r.judul || '',
          status: parsed.status || r.status || 'Aktif',
          createdAt: parsed.createdAt || (r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || '')),
          updatedAt: parsed.updatedAt || (r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || '')),
        };
      });
    },

    async getById(id: string) {
      const activePool = getMysqlPool();
      if (!activePool) return null;
      const [rows] = await activePool.execute<RowDataPacket[]>(
        `SELECT * FROM \`${tableName}\` WHERE id = ? LIMIT 1`,
        [id.slice(0, 128)]
      );
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const r = rows[0];
      const parsed = safeParseJsonField<Record<string, any>>(r.payload, {});
      return {
        ...parsed,
        id: parsed.id || r.id,
      };
    },

    async upsert(record: Record<string, any>): Promise<boolean> {
      const activePool = getMysqlPool();
      if (!activePool) return false;
      const id = String(record.id || `${tableName.toUpperCase()}-${Date.now()}`).slice(0, 128);
      const tanggal = String(
        record.tanggal || record.tanggalPelaksanaan || record.tanggalOperasional || record.date || ''
      ).slice(0, 32);
      const kategori = String(
        record.kategori || record.jenisPengukuran || record.jenis || record.divisi || record.type || ''
      ).slice(0, 120);
      const judul = String(
        record.judul || record.namaMenu || record.nama || record.nomorSurat || record.perihal || record.kodePo || ''
      ).slice(0, 255);
      const status = String(record.status || 'Aktif').slice(0, 60);
      const payload = JSON.stringify({ ...record, id });

      await activePool.execute<ResultSetHeader>(
        `INSERT INTO \`${tableName}\` (id, tanggal, kategori, judul, status, payload)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           tanggal = VALUES(tanggal),
           kategori = VALUES(kategori),
           judul = VALUES(judul),
           status = VALUES(status),
           payload = VALUES(payload)`,
        [id, tanggal, kategori, judul, status, payload]
      );
      return true;
    },

    async delete(id: string): Promise<boolean> {
      const activePool = getMysqlPool();
      if (!activePool) return false;
      const [result] = await activePool.execute<ResultSetHeader>(
        `DELETE FROM \`${tableName}\` WHERE id = ?`,
        [id.slice(0, 128)]
      );
      return result.affectedRows > 0;
    },
  };
}

// ============================================================================
// 9. DAFTAR PETUGAS, ABSENSI SCAN WAJAH + GPS & LOKASI SPPG REPOSITORIES
// ============================================================================
const PETUGAS_CODE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PETUGAS_CODE_DIGITS = '0123456789';

export function isValidPetugasCode(code: unknown): boolean {
  if (typeof code !== 'string') return false;
  return /^[A-Z]{2}\d{2}$/.test(code.trim().toUpperCase());
}

export function generateUniquePetugasCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const l1 = PETUGAS_CODE_LETTERS[crypto.randomInt(0, PETUGAS_CODE_LETTERS.length)];
    const l2 = PETUGAS_CODE_LETTERS[crypto.randomInt(0, PETUGAS_CODE_LETTERS.length)];
    const d1 = PETUGAS_CODE_DIGITS[crypto.randomInt(0, PETUGAS_CODE_DIGITS.length)];
    const d2 = PETUGAS_CODE_DIGITS[crypto.randomInt(0, PETUGAS_CODE_DIGITS.length)];
    const candidate = `${l1}${l2}${d1}${d2}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Gagal menghasilkan ID Petugas unik 4 karakter.');
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export const mysqlDaftarPetugas = {
  async list() {
    const activePool = getMysqlPool();
    if (!activePool) return null;
    const [rows] = await activePool.execute<RowDataPacket[]>(
      'SELECT * FROM daftar_petugas ORDER BY CASE WHEN nomor IS NULL OR CHAR_LENGTH(TRIM(nomor)) = 0 THEN 999999 ELSE CAST(nomor AS UNSIGNED) END ASC, created_at ASC'
    );
    return rows.map((r) => ({
      id: String(r.id),
      idPetugas: String(r.id_petugas || '').trim().toUpperCase(),
      nomor: String(r.nomor || ''),
      nama: String(r.nama || ''),
      jabatan: String(r.jabatan || ''),
      divisi: String(r.divisi || ''),
      kodeDivisi: String(r.kode_divisi || ''),
      alamat: String(r.alamat || ''),
      besaranGaji: Number(r.besaran_gaji) || 0,
      telepon: String(r.telepon || ''),
      status: (r.status || 'Aktif') as 'Aktif' | 'Cuti' | 'Nonaktif',
      tanggalMulai: String(r.tanggal_mulai || ''),
      nomorRekening: String(r.nomor_rekening || '-'),
      namaBank: String(r.nama_bank || 'Tunai'),
      keterangan: String(r.keterangan || ''),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
  },

  async findByCode(code: string) {
    const activePool = getMysqlPool();
    if (!activePool) return null;
    const clean = String(code || '').trim().toUpperCase();
    if (!isValidPetugasCode(clean)) return null;
    const [rows] = await activePool.execute<RowDataPacket[]>(
      'SELECT id, id_petugas, nomor, nama, jabatan, divisi, status FROM daftar_petugas WHERE UPPER(TRIM(id_petugas)) = ? LIMIT 1',
      [clean]
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      idPetugas: String(r.id_petugas || '').trim().toUpperCase(),
      nomor: String(r.nomor || ''),
      nama: String(r.nama || ''),
      jabatan: String(r.jabatan || ''),
      divisi: String(r.divisi || ''),
      status: String(r.status || 'Aktif').trim(),
    };
  },

  async upsert(record: Record<string, any>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const cleanCode = String(record.idPetugas || record.id_petugas || '').trim().toUpperCase();
    await activePool.execute<ResultSetHeader>(
      `INSERT INTO daftar_petugas (
        id, id_petugas, nomor, nama, jabatan, divisi, kode_divisi, alamat,
        besaran_gaji, telepon, status, tanggal_mulai, nomor_rekening, nama_bank, keterangan
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        id_petugas = VALUES(id_petugas),
        nomor = VALUES(nomor),
        nama = VALUES(nama),
        jabatan = VALUES(jabatan),
        divisi = VALUES(divisi),
        kode_divisi = VALUES(kode_divisi),
        alamat = VALUES(alamat),
        besaran_gaji = VALUES(besaran_gaji),
        telepon = VALUES(telepon),
        status = VALUES(status),
        tanggal_mulai = VALUES(tanggal_mulai),
        nomor_rekening = VALUES(nomor_rekening),
        nama_bank = VALUES(nama_bank),
        keterangan = VALUES(keterangan)`,
      [
        String(record.id),
        isValidPetugasCode(cleanCode) ? cleanCode : null,
        String(record.nomor || ''),
        String(record.nama || ''),
        String(record.jabatan || ''),
        String(record.divisi || ''),
        String(record.kodeDivisi || record.kode_divisi || ''),
        String(record.alamat || ''),
        Number(record.besaranGaji ?? record.besaran_gaji) || 0,
        String(record.telepon || ''),
        String(record.status || 'Aktif'),
        String(record.tanggalMulai || record.tanggal_mulai || ''),
        String(record.nomorRekening || record.nomor_rekening || '-'),
        String(record.namaBank || record.nama_bank || 'Tunai'),
        String(record.keterangan || ''),
      ]
    );
    return true;
  },

  async upsertBatch(records: Array<Record<string, any>>): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool || records.length === 0) return false;
    for (const rec of records) {
      await mysqlDaftarPetugas.upsert(rec);
    }
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM daftar_petugas WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

export const mysqlAbsensiPetugas = {
  async list(filters?: { tanggal?: string; dates?: string[]; jenisAbsen?: string; search?: string }) {
    const activePool = getMysqlPool();
    if (!activePool) return null;

    const conditions: string[] = [];
    const params: any[] = [];
    if (Array.isArray(filters?.dates) && filters.dates.length > 0) {
      const cleanDates = filters.dates.map((d) => String(d || '').trim()).filter(Boolean);
      if (cleanDates.length > 0) {
        conditions.push(`tanggal IN (${cleanDates.map(() => '?').join(', ')})`);
        params.push(...cleanDates);
      }
    } else if (filters?.tanggal?.trim()) {
      conditions.push('tanggal = ?');
      params.push(filters.tanggal.trim());
    }
    if (filters?.jenisAbsen?.trim() && filters.jenisAbsen !== 'Semua') {
      conditions.push('jenis_absen = ?');
      params.push(filters.jenisAbsen.trim().toUpperCase());
    }
    if (filters?.search?.trim()) {
      const like = `%${filters.search.trim()}%`;
      conditions.push('(nama_petugas LIKE ? OR id_petugas LIKE ? OR jabatan LIKE ? OR keterangan_izin LIKE ? OR kategori_izin LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await activePool.execute<RowDataPacket[]>(
      `SELECT * FROM absensi_petugas ${whereClause} ORDER BY tanggal DESC, jam_absen DESC, created_at DESC LIMIT 1000`,
      params
    );
    return rows.map((r) => {
      const rawJenis = String(r.jenis_absen || 'MASUK').trim().toUpperCase();
      const jenisAbsen = (rawJenis === 'PULANG' ? 'PULANG' : rawJenis === 'IZIN' ? 'IZIN' : 'MASUK') as
        | 'MASUK'
        | 'PULANG'
        | 'IZIN';
      const rawKat = String(r.kategori_izin || '').trim().toUpperCase();
      const kategoriIzin =
        rawKat === 'SAKIT' || rawKat === 'IZIN' || rawKat === 'LAINNYA'
          ? (rawKat as 'SAKIT' | 'IZIN' | 'LAINNYA')
          : null;
      return {
        id: String(r.id),
        idPetugas: String(r.id_petugas || ''),
        namaPetugas: String(r.nama_petugas || ''),
        jabatan: String(r.jabatan || ''),
        tanggal: String(r.tanggal || ''),
        jamAbsen: String(r.jam_absen || ''),
        jenisAbsen,
        kategoriIzin,
        keteranganIzin: r.keterangan_izin ? String(r.keterangan_izin) : null,
        fotoWajah: String(r.foto_wajah || ''),
        fotoBukti: r.foto_bukti ? String(r.foto_bukti) : null,
        latitude: Number(r.latitude) || 0,
        longitude: Number(r.longitude) || 0,
        jarakMeter: Number(r.jarak_meter) || 0,
        statusLokasi: String(r.status_lokasi || 'DALAM_RADIUS'),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ''),
      };
    });
  },

  async insert(record: {
    id: string;
    idPetugas: string;
    namaPetugas: string;
    jabatan: string;
    tanggal: string;
    jamAbsen: string;
    jenisAbsen: 'MASUK' | 'PULANG' | 'IZIN';
    kategoriIzin?: 'SAKIT' | 'IZIN' | 'LAINNYA' | null;
    keteranganIzin?: string | null;
    fotoWajah: string;
    fotoBukti?: string | null;
    latitude: number;
    longitude: number;
    jarakMeter: number;
    statusLokasi: string;
  }): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const safePhoto = record.fotoWajah ? sanitizeMysqlImageUrl(record.fotoWajah) : '';
    const safeBukti = record.fotoBukti ? sanitizeMysqlImageUrl(record.fotoBukti) : null;
    await activePool.execute<ResultSetHeader>(
      `INSERT INTO absensi_petugas (
        id, id_petugas, nama_petugas, jabatan, tanggal, jam_absen, jenis_absen,
        kategori_izin, keterangan_izin, foto_wajah, foto_bukti, latitude, longitude, jarak_meter, status_lokasi
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.idPetugas,
        record.namaPetugas,
        record.jabatan,
        record.tanggal,
        record.jamAbsen,
        record.jenisAbsen,
        record.kategoriIzin || null,
        record.keteranganIzin || null,
        safePhoto || '',
        safeBukti,
        record.latitude,
        record.longitude,
        record.jarakMeter,
        record.statusLokasi,
      ]
    );
    return true;
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM absensi_petugas WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  },
};

export const mysqlLokasiSppg = {
  async get() {
    const activePool = getMysqlPool();
    if (!activePool) return null;
    const [rows] = await activePool.execute<RowDataPacket[]>(
      'SELECT * FROM pengaturan_lokasi_sppg WHERE id = 1 LIMIT 1'
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const r = rows[0];
    return {
      id: Number(r.id) || 1,
      namaLokasi: String(r.nama_lokasi || 'SPPG Hafshawaty'),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      radiusMeter: Number(r.radius_meter) || 15,
      updatedBy: String(r.updated_by || 'System'),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    };
  },

  async upsert(record: {
    namaLokasi?: string;
    latitude: number;
    longitude: number;
    radiusMeter?: number;
    updatedBy?: string;
  }): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const radius = Math.max(5, Math.min(500, Math.round(Number(record.radiusMeter) || 15)));
    await activePool.execute<ResultSetHeader>(
      `INSERT INTO pengaturan_lokasi_sppg (id, nama_lokasi, latitude, longitude, radius_meter, updated_by)
       VALUES (1, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         nama_lokasi = VALUES(nama_lokasi),
         latitude = VALUES(latitude),
         longitude = VALUES(longitude),
         radius_meter = VALUES(radius_meter),
         updated_by = VALUES(updated_by)`,
      [
        String(record.namaLokasi || 'SPPG Probolinggo Krejengan Temenggungan').slice(0, 255),
        record.latitude,
        record.longitude,
        radius,
        String(record.updatedBy || 'Admin SPPG').slice(0, 150),
      ]
    );
    return true;
  },
};

export function normalizeMasterBahanKey(name: unknown): string {
  return String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function cleanMasterBahanText(val: unknown): string {
  return String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function mapMasterBahanRow(r: RowDataPacket) {
  return {
    id: String(r.id),
    namaBahan: String(r.nama_bahan || ''),
    kategori: String(r.kategori || 'Bahan Baku'),
    satuanPembelian: String(r.satuan_pembelian || 'Kg'),
    satuanPerhitungan: String(r.satuan_perhitungan || 'gram'),
    bddDefault: Number(r.bdd_default) || 100,
    hargaDasarPerKg: Number(r.harga_dasar_per_kg) || 0,
    supplier: String(r.supplier || ''),
    lokasi: String(r.lokasi || ''),
    keterangan: String(r.keterangan || ''),
    statusAktif: (String(r.status_aktif || 'Aktif') === 'Nonaktif' ? 'Nonaktif' : 'Aktif') as 'Aktif' | 'Nonaktif',
    faktorKonversi: String(r.faktor_konversi || '1 kg = 1000 gram'),
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
  };
}

function sortMasterBahanList<T extends { id: string; namaBahan?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const nameCompare = String(a.namaBahan || '').localeCompare(String(b.namaBahan || ''), 'id', {
      sensitivity: 'base',
    });
    if (nameCompare !== 0) return nameCompare;
    return a.id.localeCompare(b.id);
  });
}

export const mysqlMasterBahan = {
  async list() {
    const activePool = getMysqlPool();
    if (!activePool) return null;
    const [rows] = await activePool.execute<RowDataPacket[]>(
      'SELECT * FROM master_bahan_pangan_mysql ORDER BY nama_bahan ASC, id ASC'
    );
    return sortMasterBahanList(rows.map(mapMasterBahanRow));
  },

  async upsert(record: {
    id: string;
    namaBahan: string;
    kategori?: string;
    satuanPembelian?: string;
    satuanPerhitungan?: string;
    bddDefault?: number;
    hargaDasarPerKg?: number;
    supplier?: string;
    lokasi?: string;
    keterangan?: string;
    statusAktif?: 'Aktif' | 'Nonaktif';
    faktorKonversi?: string;
  }): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;

    const namaBahan = cleanMasterBahanText(record.namaBahan).slice(0, 255);
    const normKey = normalizeMasterBahanKey(namaBahan).slice(0, 255);
    if (!namaBahan || !normKey) return false;

    await activePool.execute<ResultSetHeader>(
      `INSERT INTO master_bahan_pangan_mysql (
        id, nama_bahan, nama_bahan_normalized, kategori, satuan_pembelian, satuan_perhitungan,
        bdd_default, harga_dasar_per_kg, supplier, lokasi, keterangan, status_aktif, faktor_konversi
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        nama_bahan = VALUES(nama_bahan),
        nama_bahan_normalized = VALUES(nama_bahan_normalized),
        kategori = VALUES(kategori),
        satuan_pembelian = VALUES(satuan_pembelian),
        satuan_perhitungan = VALUES(satuan_perhitungan),
        bdd_default = VALUES(bdd_default),
        harga_dasar_per_kg = VALUES(harga_dasar_per_kg),
        supplier = VALUES(supplier),
        lokasi = VALUES(lokasi),
        keterangan = VALUES(keterangan),
        status_aktif = VALUES(status_aktif),
        faktor_konversi = VALUES(faktor_konversi)`,
      [
        String(record.id).slice(0, 64),
        namaBahan,
        normKey,
        cleanMasterBahanText(record.kategori || 'Bahan Baku').slice(0, 100) || 'Bahan Baku',
        cleanMasterBahanText(record.satuanPembelian || 'Kg').slice(0, 60) || 'Kg',
        cleanMasterBahanText(record.satuanPerhitungan || 'gram').slice(0, 60) || 'gram',
        Math.min(100, Math.max(1, Number(record.bddDefault) || 100)),
        Math.max(0, Number(record.hargaDasarPerKg) || 0),
        cleanMasterBahanText(record.supplier || '').slice(0, 255),
        cleanMasterBahanText(record.lokasi || '').slice(0, 255),
        cleanMasterBahanText(record.keterangan || ''),
        record.statusAktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        cleanMasterBahanText(record.faktorKonversi || '1 kg = 1000 gram').slice(0, 120) || '1 kg = 1000 gram',
      ]
    );
    return true;
  },

  async bulkUpsert(
    items: Array<{
      id?: string;
      namaBahan: string;
      satuanPembelian: string;
      kategori?: string;
      satuanPerhitungan?: string;
      bddDefault?: number;
      hargaDasarPerKg?: number;
      supplier?: string;
      lokasi?: string;
      keterangan?: string;
      statusAktif?: 'Aktif' | 'Nonaktif';
      faktorKonversi?: string;
    }>,
    duplicateMode: 'skip' | 'update' = 'skip'
  ): Promise<{
    inserted: number;
    updated: number;
    skipped: number;
    items: ReturnType<typeof mapMasterBahanRow>[];
  }> {
    const activePool = getMysqlPool();
    if (!activePool) {
      throw new Error('Koneksi database MySQL belum tersedia');
    }

    const conn = await activePool.getConnection();
    try {
      await conn.beginTransaction();

      const [existingRows] = await conn.query<RowDataPacket[]>(
        'SELECT id, nama_bahan, nama_bahan_normalized, satuan_pembelian FROM master_bahan_pangan_mysql'
      );

      const existingByNorm = new Map<string, { id: string; namaBahan: string; satuanPembelian: string }>();
      const usedIds = new Set<string>();
      let maxIdNum = 0;

      for (const r of existingRows) {
        const idStr = String(r.id || '').trim();
        if (idStr) {
          usedIds.add(idStr);
          const match = idStr.match(/^ING-(\d+)$/i);
          if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxIdNum) maxIdNum = num;
          }
        }
        const normKey = normalizeMasterBahanKey(r.nama_bahan_normalized || r.nama_bahan);
        if (normKey) {
          existingByNorm.set(normKey, {
            id: idStr,
            namaBahan: String(r.nama_bahan || ''),
            satuanPembelian: String(r.satuan_pembelian || 'Kg'),
          });
        }
      }

      const nextGeneratedId = (preferredId?: string): string => {
        const cleanPref = cleanMasterBahanText(preferredId || '').slice(0, 64);
        if (cleanPref && !usedIds.has(cleanPref)) {
          usedIds.add(cleanPref);
          const m = cleanPref.match(/^ING-(\d+)$/i);
          if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxIdNum) maxIdNum = n;
          }
          return cleanPref;
        }
        let candidate = '';
        do {
          maxIdNum += 1;
          candidate = `ING-${String(maxIdNum).padStart(3, '0')}`;
        } while (usedIds.has(candidate));
        usedIds.add(candidate);
        return candidate;
      };

      const seenInBatch = new Set<string>();
      const rowsToInsert: any[][] = [];
      const rowsToUpdate: any[][] = [];
      let inserted = 0;
      let updated = 0;
      let skipped = 0;

      for (const raw of items) {
        const namaBahan = cleanMasterBahanText(raw.namaBahan).slice(0, 255);
        const normKey = normalizeMasterBahanKey(namaBahan).slice(0, 255);
        if (!namaBahan || !normKey) {
          skipped += 1;
          continue;
        }

        if (seenInBatch.has(normKey)) {
          skipped += 1;
          continue;
        }
        seenInBatch.add(normKey);

        const satuanPembelian = (cleanMasterBahanText(raw.satuanPembelian) || 'Kg').slice(0, 60);
        const existing = existingByNorm.get(normKey);

        if (existing) {
          if (duplicateMode === 'update') {
            rowsToUpdate.push([
              existing.id,
              namaBahan,
              normKey,
              cleanMasterBahanText(raw.kategori || 'Bahan Baku').slice(0, 100) || 'Bahan Baku',
              satuanPembelian,
              cleanMasterBahanText(raw.satuanPerhitungan || 'gram').slice(0, 60) || 'gram',
              Math.min(100, Math.max(1, Number(raw.bddDefault) || 100)),
              Math.max(0, Number(raw.hargaDasarPerKg) || 0),
              cleanMasterBahanText(raw.supplier || '').slice(0, 255),
              cleanMasterBahanText(raw.lokasi || '').slice(0, 255),
              cleanMasterBahanText(raw.keterangan || ''),
              raw.statusAktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
              cleanMasterBahanText(raw.faktorKonversi || '1 kg = 1000 gram').slice(0, 120) || '1 kg = 1000 gram',
            ]);
            updated += 1;
          } else {
            skipped += 1;
          }
          continue;
        }

        const newId = nextGeneratedId(raw.id);
        rowsToInsert.push([
          newId,
          namaBahan,
          normKey,
          cleanMasterBahanText(raw.kategori || 'Bahan Baku').slice(0, 100) || 'Bahan Baku',
          satuanPembelian,
          cleanMasterBahanText(raw.satuanPerhitungan || 'gram').slice(0, 60) || 'gram',
          Math.min(100, Math.max(1, Number(raw.bddDefault) || 100)),
          Math.max(0, Number(raw.hargaDasarPerKg) || 0),
          cleanMasterBahanText(raw.supplier || '').slice(0, 255),
          cleanMasterBahanText(raw.lokasi || '').slice(0, 255),
          cleanMasterBahanText(raw.keterangan || ''),
          raw.statusAktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
          cleanMasterBahanText(raw.faktorKonversi || '1 kg = 1000 gram').slice(0, 120) || '1 kg = 1000 gram',
        ]);
        inserted += 1;
      }

      const CHUNK_SIZE = 250;
      const rowPlaceholder = '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';

      for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
        const chunk = rowsToInsert.slice(i, i + CHUNK_SIZE);
        const placeholders = chunk.map(() => rowPlaceholder).join(', ');
        await conn.query<ResultSetHeader>(
          `INSERT IGNORE INTO master_bahan_pangan_mysql (
            id, nama_bahan, nama_bahan_normalized, kategori, satuan_pembelian, satuan_perhitungan,
            bdd_default, harga_dasar_per_kg, supplier, lokasi, keterangan, status_aktif, faktor_konversi
          ) VALUES ${placeholders}`,
          chunk.flat()
        );
      }

      for (let i = 0; i < rowsToUpdate.length; i += CHUNK_SIZE) {
        const chunk = rowsToUpdate.slice(i, i + CHUNK_SIZE);
        const placeholders = chunk.map(() => rowPlaceholder).join(', ');
        await conn.query<ResultSetHeader>(
          `INSERT INTO master_bahan_pangan_mysql (
            id, nama_bahan, nama_bahan_normalized, kategori, satuan_pembelian, satuan_perhitungan,
            bdd_default, harga_dasar_per_kg, supplier, lokasi, keterangan, status_aktif, faktor_konversi
          ) VALUES ${placeholders}
          ON DUPLICATE KEY UPDATE
            nama_bahan = VALUES(nama_bahan),
            satuan_pembelian = VALUES(satuan_pembelian)`,
          chunk.flat()
        );
      }

      const [finalRows] = await conn.query<RowDataPacket[]>(
        'SELECT * FROM master_bahan_pangan_mysql ORDER BY created_at ASC, id ASC'
      );

      await conn.commit();
      return {
        inserted,
        updated,
        skipped,
        items: sortMasterBahanList(finalRows.map(mapMasterBahanRow)),
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  },

  async delete(id: string): Promise<boolean> {
    const activePool = getMysqlPool();
    if (!activePool) return false;
    const [result] = await activePool.execute<ResultSetHeader>(
      'DELETE FROM master_bahan_pangan_mysql WHERE id = ?',
      [String(id).slice(0, 64)]
    );
    return result.affectedRows > 0;
  },
};




