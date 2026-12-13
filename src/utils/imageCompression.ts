export interface CompressedImageData {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  sizeKb: number;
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
  quality = 0.7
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
 * (max width/height 800px preserving aspect ratio, JPEG format at quality 0.7 -> <100KB).
 */
export function compressImageToJpeg(
  file: File,
  maxDimension = 800,
  quality = 0.7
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
  quality = 0.7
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

function loadImageElement(imageSrc: string): Promise<HTMLImageElement> {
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
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Gagal memuat gambar untuk diproses (periksa format atau izin CORS).'));
    img.src = trimmed;
  });
}

function renderImageByMaxWidthToJpeg(
  img: HTMLImageElement,
  maxWidth = 800,
  quality = 0.8
): CompressedImageData {
  let width = img.naturalWidth || img.width || maxWidth;
  let height = img.naturalHeight || img.height || maxWidth;

  if (width > maxWidth) {
    const ratio = maxWidth / width;
    width = maxWidth;
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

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

export function compressImageByMaxWidthToJpeg(
  file: File,
  maxWidth = 800,
  quality = 0.8
): Promise<CompressedImageData> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const rawDataUrl = (event.target?.result as string) || '';
      if (!rawDataUrl) {
        reject(new Error('File gambar tidak dapat dibaca.'));
        return;
      }
      try {
        const img = await loadImageElement(rawDataUrl);
        resolve(renderImageByMaxWidthToJpeg(img, maxWidth, quality));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Gagal mengompresi gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export async function compressImageUrlByMaxWidthToJpeg(
  imageSrc: string,
  maxWidth = 800,
  quality = 0.8
): Promise<CompressedImageData> {
  const img = await loadImageElement(imageSrc);
  return renderImageByMaxWidthToJpeg(img, maxWidth, quality);
}

/**
 * Combines fotoPengiriman (top) and fotoPenjemputan (bottom) into a single
 * 800px-wide vertical JPEG collage with a thin 8px white divider.
 * Falls back cleanly to a single resized JPEG if only one photo is provided.
 */
export async function createVerticalPhotoCollage(
  topImageSrc?: string,
  bottomImageSrc?: string,
  targetWidth = 800,
  gapPx = 8,
  quality = 0.8
): Promise<CompressedImageData | null> {
  const top = String(topImageSrc || '').trim();
  const bottom = String(bottomImageSrc || '').trim();
  if (!top && !bottom) return null;

  if (top && !bottom) {
    return compressImageUrlByMaxWidthToJpeg(top, targetWidth, quality);
  }
  if (!top && bottom) {
    return compressImageUrlByMaxWidthToJpeg(bottom, targetWidth, quality);
  }

  const [imgTop, imgBottom] = await Promise.all([
    loadImageElement(top),
    loadImageElement(bottom),
  ]);

  const topNaturalW = Math.max(1, imgTop.naturalWidth || imgTop.width || targetWidth);
  const topNaturalH = Math.max(1, imgTop.naturalHeight || imgTop.height || targetWidth);
  const bottomNaturalW = Math.max(1, imgBottom.naturalWidth || imgBottom.width || targetWidth);
  const bottomNaturalH = Math.max(1, imgBottom.naturalHeight || imgBottom.height || targetWidth);

  const topDrawH = Math.max(1, Math.round((targetWidth * topNaturalH) / topNaturalW));
  const bottomDrawH = Math.max(1, Math.round((targetWidth * bottomNaturalH) / bottomNaturalW));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = topDrawH + gapPx + bottomDrawH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  // White canvas creates the crisp 8px separator between top & bottom photos
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.drawImage(imgTop, 0, 0, targetWidth, topDrawH);
  ctx.drawImage(imgBottom, 0, topDrawH + gapPx, targetWidth, bottomDrawH);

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

export function dataUrlToJpegBlob(dataUrl: string): Blob {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/jpeg' });
}

