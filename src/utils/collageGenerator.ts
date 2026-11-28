import { isSafeImageSrc } from './imageCompression';

function loadSafeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const trimmed = String(src || '').trim();
    if (!trimmed || !isSafeImageSrc(trimmed)) {
      reject(new Error('Sumber gambar tidak valid atau tidak aman.'));
      return;
    }

    const img = new Image();
    if (!trimmed.startsWith('data:') && !trimmed.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar dokumentasi untuk kolase.'));
    img.src = trimmed;
  });
}

function getScaledHeight(img: HTMLImageElement, targetWidth: number): number {
  const naturalW = img.naturalWidth || img.width || targetWidth;
  const naturalH = img.naturalHeight || img.height || Math.round(targetWidth * 0.66);
  return Math.max(1, Math.round((naturalH / naturalW) * targetWidth));
}

/**
 * Menggabungkan foto pengiriman dan foto penjemputan secara vertikal pada lebar standar 800px
 * dengan pemisah putih 8px di tengah, atau mengompresi foto tunggal ke lebar maks 800px JPEG 0.8.
 */
export async function createDistributionCollage(
  fotoPengiriman?: string | null,
  fotoPenjemputan?: string | null
): Promise<string | null> {
  const src1 = String(fotoPengiriman || '').trim();
  const src2 = String(fotoPenjemputan || '').trim();

  if (!src1 && !src2) {
    return null;
  }

  const [res1, res2] = await Promise.allSettled([
    src1 ? loadSafeImage(src1) : Promise.reject(new Error('empty')),
    src2 ? loadSafeImage(src2) : Promise.reject(new Error('empty')),
  ]);

  const img1 = res1.status === 'fulfilled' ? res1.value : null;
  const img2 = res2.status === 'fulfilled' ? res2.value : null;

  if (!img1 && !img2) {
    return null;
  }

  const targetWidth = 800;
  const dividerHeight = 8;

  if (img1 && img2) {
    const h1 = getScaledHeight(img1, targetWidth);
    const h2 = getScaledHeight(img2, targetWidth);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = h1 + dividerHeight + h2;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia.');
    }

    // Latar belakang putih termasuk garis pemisah 8px di tengah
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Foto pengiriman di bagian atas (y = 0)
    ctx.drawImage(img1, 0, 0, targetWidth, h1);

    // Garis pemisah putih 8px
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, h1, targetWidth, dividerHeight);

    // Foto penjemputan tepat di bawah pemisah
    ctx.drawImage(img2, 0, h1 + dividerHeight, targetWidth, h2);

    return canvas.toDataURL('image/jpeg', 0.8);
  }

  // Hanya satu foto yang tersedia: kompres ke lebar maksimal 800px JPEG 0.8
  const singleImg = (img1 || img2)!;
  const naturalW = singleImg.naturalWidth || singleImg.width || targetWidth;
  const naturalH = singleImg.naturalHeight || singleImg.height || targetWidth;
  const outWidth = naturalW > targetWidth ? targetWidth : naturalW;
  const outHeight = Math.max(1, Math.round((naturalH / naturalW) * outWidth));

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outWidth, outHeight);
  ctx.drawImage(singleImg, 0, 0, outWidth, outHeight);

  return canvas.toDataURL('image/jpeg', 0.8);
}
