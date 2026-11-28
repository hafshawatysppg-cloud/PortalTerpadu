export type DriveUploadCategory =
  | 'Menu Harian'
  | 'Siklus Menu'
  | 'Laporan Distribusi'
  | 'Suhu Masuk Ompreng'
  | 'Suhu Pengolahan'
  | 'Logistik'
  | string;

export interface DriveUploadResult {
  status: 'success';
  imageUrl: string;
  folder?: string;
  fileId?: string;
}

export interface CompressedImageData {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  sizeKb: number;
}

const GAS_UPLOAD_URL = String(import.meta.env.VITE_GAS_UPLOAD_URL ?? '').trim();

export function getGasUploadUrl(): string {
  return GAS_UPLOAD_URL;
}

export function validateGasUploadUrl(customUrl?: string): {
  valid: boolean;
  url: string;
  reason: string;
} {
  const candidate = String(customUrl ?? GAS_UPLOAD_URL).trim();
  if (!candidate) {
    return {
      valid: false,
      url: '',
      reason:
        'URL Google Apps Script belum dikonfigurasi pada Environment Variables (VITE_GAS_UPLOAD_URL).',
    };
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        url: candidate,
        reason: 'URL Google Apps Script harus menggunakan protokol http:// atau https://.',
      };
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (!cleanPath.endsWith('/exec')) {
      return {
        valid: false,
        url: candidate,
        reason:
          'URL Google Apps Script tidak valid (wajib berupa URL Web App deployment yang berakhiran /exec).',
      };
    }
    return { valid: true, url: candidate, reason: '' };
  } catch {
    return {
      valid: false,
      url: candidate,
      reason: 'Format URL Google Apps Script (VITE_GAS_UPLOAD_URL) tidak valid.',
    };
  }
}

export function isGasUploadConfigured(): boolean {
  return validateGasUploadUrl().valid;
}

export function isValidDriveOrHttpUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeImageSrc(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) return false;
  return (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('data:image/') ||
    lower.startsWith('blob:') ||
    trimmed.startsWith('/')
  );
}

function renderImageToCompressedJpeg(
  img: HTMLImageElement,
  maxDimension = 800,
  quality = 0.75
): CompressedImageData {
  let width = img.naturalWidth || img.width || maxDimension;
  let height = img.naturalHeight || img.height || maxDimension;

  const largestSide = Math.max(width, height);
  if (largestSide > maxDimension) {
    const ratio = maxDimension / largestSide;
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  // White background ensures transparent PNGs convert cleanly to JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const sizeKb = Math.max(1, Math.round((base64.length * 0.75) / 1024));

  return {
    dataUrl,
    base64,
    mimeType: 'image/jpeg',
    sizeKb,
  };
}

/**
 * Compresses an image File in-browser using HTML5 Canvas
 * (max width/height 800px preserving aspect ratio, JPEG format at quality 0.75).
 */
export function compressImageToJpeg(
  file: File,
  maxDimension = 800,
  quality = 0.75
): Promise<CompressedImageData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = (event.target?.result as string) || '';
      if (!rawDataUrl) {
        reject(new Error('File gambar tidak dapat dibaca.'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        try {
          resolve(renderImageToCompressedJpeg(img, maxDimension, quality));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal mengompresi gambar.'));
        }
      };
      img.onerror = () => reject(new Error('Gagal memuat gambar untuk kompresi.'));
      img.src = rawDataUrl;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses an image URL or data URL in-browser using HTML5 Canvas
 * with `crossOrigin = "anonymous"` for external URLs to avoid CORS tainted canvas errors.
 */
export function compressImageUrlToJpeg(
  imageSrc: string,
  maxDimension = 800,
  quality = 0.75
): Promise<CompressedImageData> {
  return new Promise((resolve, reject) => {
    const trimmed = String(imageSrc || '').trim();
    if (!trimmed) {
      reject(new Error('Sumber gambar kosong.'));
      return;
    }

    const img = new Image();
    if (!trimmed.startsWith('data:') && !trimmed.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      try {
        resolve(renderImageToCompressedJpeg(img, maxDimension, quality));
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error('Gagal mengonversi gambar ke JPEG (periksa izin CORS gambar).')
        );
      }
    };
    img.onerror = () =>
      reject(new Error('Gagal memuat gambar sumber untuk kompresi (jaringan atau CORS ditolak).'));
    img.src = trimmed;
  });
}

function buildDriveFileName(rawName: string, tanggal?: string): string {
  const datePart = (tanggal || new Date().toISOString().split('T')[0]).replace(/[^0-9-]/g, '');
  const baseName = (rawName || 'foto-sppg')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return `${datePart}_${baseName || 'dokumentasi'}.jpg`;
}

/**
 * Sends a text/plain JSON payload to the configured Google Apps Script Web App (`VITE_GAS_UPLOAD_URL`)
 * with strict pre-flight validation (/exec suffix), no CORS preflight headers, and timeout handling.
 */
export async function postToGasWebApp<T = Record<string, any>>(
  payload: Record<string, unknown>,
  timeoutMs = 45_000
): Promise<T> {
  const check = validateGasUploadUrl();
  if (!check.valid) {
    throw new Error(check.reason);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(check.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Google Apps Script mengembalikan status HTTP ${response.status}.`);
    }

    const rawText = await response.text();
    let parsed: any;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const snippet = rawText.trim().slice(0, 120);
      if (snippet.startsWith('<')) {
        throw new Error(
          'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan akses deployment Web App disetel ke "Anyone" (Siapa saja).'
        );
      }
      throw new Error('Respons Google Apps Script tidak valid (bukan format JSON).');
    }

    if (parsed?.status === 'error') {
      throw new Error(parsed?.message || 'Google Apps Script melaporkan kegagalan pemrosesan.');
    }

    return parsed as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(
        'Waktu tunggu pengiriman ke Google Apps Script habis (timeout). Pastikan ukuran foto ringan dan koneksi stabil.'
      );
    }
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('failed to fetch') || err?.name === 'TypeError') {
      throw new Error(
        'Tidak dapat menghubungi Google Apps Script (CORS atau jaringan terputus). Pastikan URL VITE_GAS_UPLOAD_URL berakhiran /exec dan akses Web App diatur ke "Anyone".'
      );
    }
    throw err instanceof Error ? err : new Error(msg || 'Gagal menghubungi Google Apps Script.');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Compresses an image File (max width/height 800px, JPEG 0.75) and uploads it to Google Drive
 * via Google Apps Script Web App (`VITE_GAS_UPLOAD_URL`) with automatic sub-folder categorization.
 * Uses `Content-Type: text/plain;charset=utf-8` to avoid CORS preflight failures on GAS.
 */
export async function uploadImageToGoogleDrive(
  file: File,
  options: {
    category: DriveUploadCategory;
    tanggal?: string;
    fileName?: string;
  }
): Promise<DriveUploadResult> {
  const compressed = await compressImageToJpeg(file, 800, 0.75);
  const formattedFileName = buildDriveFileName(options.fileName || file.name, options.tanggal);

  const parsed = await postToGasWebApp<any>({
    imageBase64: compressed.base64,
    mimeType: 'image/jpeg',
    fileName: formattedFileName,
    category: options.category,
  });

  if (parsed?.status !== 'success' || !isValidDriveOrHttpUrl(parsed?.imageUrl)) {
    throw new Error(parsed?.message || 'Google Apps Script gagal mengembalikan imageUrl.');
  }

  return {
    status: 'success',
    imageUrl: String(parsed.imageUrl).trim(),
    folder: parsed.folder ? String(parsed.folder) : options.category,
    fileId: parsed.fileId ? String(parsed.fileId) : undefined,
  };
}
