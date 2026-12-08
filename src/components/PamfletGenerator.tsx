import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Download,
  Share2,
  Save,
  RefreshCw,
  Calendar,
  ZoomIn,
  ZoomOut,
  Move,
  RotateCcw,
  CheckCircle2,
  Image as ImageIcon,
  Utensils,
  Flame,
  SlidersHorizontal,
  RectangleVertical,
  Square,
  Trash2,
} from 'lucide-react';
import { MenuHarianRecord } from '../types';
import { getAuthHeaders } from '../lib/authHeaders';
import {
  DEFAULT_MENU_HARIAN_IDENTITY,
  copyTextToClipboard,
  extractGiziNumbers,
  formatAngkaGiziId,
  formatTanggalMenuHarianLengkap,
  normalizeHargaItems,
} from '../utils/menuHarianReportHelper';
import {
  getMasterMenuDishesForDate,
  getSiklusMenuForDate,
} from '../utils/siklusMenuSyncHelper';
import { isSafeImageSrc } from '../utils/imageCompression';

export type PamfletRatio = '4:5' | '1:1';

interface GiziMetricSet {
  energi: string;
  protein: string;
  lemak: string;
  karbo: string;
  serat: string;
}

interface PamfletGeneratorProps {
  records: MenuHarianRecord[];
  initialDate?: string;
  onSavedToMenuHarian?: () => Promise<void> | void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const FONT_STACK = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = String(text || '').trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let truncated = clean;
  while (truncated.length > 3 && ctx.measureText(`${truncated}...`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated.trim()}...`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        lines.push(fitSingleLineText(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(fitSingleLineText(ctx, current, maxWidth));
  return lines.slice(0, maxLines);
}

function extractDishesFromRecord(rec: MenuHarianRecord | undefined, date: string): string[] {
  const itemsBesar = rec ? normalizeHargaItems(rec.itemsPorsiBesar) : [];
  const itemsKecil = rec ? normalizeHargaItems(rec.itemsPorsiKecil) : [];

  const fromItems = (itemsBesar.length > 0 ? itemsBesar : itemsKecil)
    .map((it) => it.nama.trim())
    .filter(Boolean);

  if (fromItems.length > 0) {
    return Array.from(new Set(fromItems));
  }

  const master = getMasterMenuDishesForDate(date);
  if (master.found && master.dishes.length > 0) {
    return Array.from(new Set(master.dishes.map((d) => d.trim()).filter(Boolean)));
  }

  if (rec?.namaMenu) {
    return Array.from(
      new Set(
        rec.namaMenu
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }

  const siklus = getSiklusMenuForDate(date);
  if (siklus.found && siklus.namaMenu) {
    return Array.from(
      new Set(
        siklus.namaMenu
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }

  return [];
}

function extractGiziStringsForDate(
  rec: MenuHarianRecord | undefined,
  date: string
): { besar: GiziMetricSet; kecil: GiziMetricSet } {
  if (rec) {
    const { giziBesar, giziKecil } = extractGiziNumbers(rec);
    return {
      besar: {
        energi: giziBesar.energi ? formatAngkaGiziId(giziBesar.energi) : '0',
        protein: giziBesar.protein ? formatAngkaGiziId(giziBesar.protein) : '0',
        lemak: giziBesar.lemak ? formatAngkaGiziId(giziBesar.lemak) : '0',
        karbo: giziBesar.karbo ? formatAngkaGiziId(giziBesar.karbo) : '0',
        serat: giziBesar.serat ? formatAngkaGiziId(giziBesar.serat) : '0',
      },
      kecil: {
        energi: giziKecil.energi ? formatAngkaGiziId(giziKecil.energi) : '0',
        protein: giziKecil.protein ? formatAngkaGiziId(giziKecil.protein) : '0',
        lemak: giziKecil.lemak ? formatAngkaGiziId(giziKecil.lemak) : '0',
        karbo: giziKecil.karbo ? formatAngkaGiziId(giziKecil.karbo) : '0',
        serat: giziKecil.serat ? formatAngkaGiziId(giziKecil.serat) : '0',
      },
    };
  }

  const siklus = getSiklusMenuForDate(date);
  if (siklus.found) {
    return {
      besar: {
        energi: formatAngkaGiziId(siklus.giziPorsiBesar?.energiKkal || 0),
        protein: formatAngkaGiziId(siklus.giziPorsiBesar?.proteinGram || 0),
        lemak: formatAngkaGiziId(siklus.giziPorsiBesar?.lemakGram || 0),
        karbo: formatAngkaGiziId(siklus.giziPorsiBesar?.karbohidratGram || 0),
        serat: formatAngkaGiziId(siklus.giziPorsiBesar?.seratGram || 0),
      },
      kecil: {
        energi: formatAngkaGiziId(siklus.giziPorsiKecil?.energiKkal || 0),
        protein: formatAngkaGiziId(siklus.giziPorsiKecil?.proteinGram || 0),
        lemak: formatAngkaGiziId(siklus.giziPorsiKecil?.lemakGram || 0),
        karbo: formatAngkaGiziId(siklus.giziPorsiKecil?.karbohidratGram || 0),
        serat: formatAngkaGiziId(siklus.giziPorsiKecil?.seratGram || 0),
      },
    };
  }

  const empty: GiziMetricSet = { energi: '0', protein: '0', lemak: '0', karbo: '0', serat: '0' };
  return { besar: { ...empty }, kecil: { ...empty } };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar ke canvas.'));
    img.src = src;
  });
}

function readAndNormalizePhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const rawUrl = String(ev.target?.result || '');
      if (!rawUrl) {
        reject(new Error('File foto kosong.'));
        return;
      }
      try {
        const img = await loadImageElement(rawUrl);
        const maxSide = 1600;
        let w = img.naturalWidth || img.width || 1200;
        let h = img.naturalHeight || img.height || 1200;
        if (Math.max(w, h) > maxSide) {
          const scale = maxSide / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const cctx = c.getContext('2d');
        if (!cctx) {
          resolve(rawUrl);
          return;
        }
        cctx.fillStyle = '#ffffff';
        cctx.fillRect(0, 0, w, h);
        cctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(rawUrl);
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export const PamfletGenerator: React.FC<PamfletGeneratorProps> = ({
  records,
  initialDate,
  onSavedToMenuHarian,
  onShowToast,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];

  const sortedRecords = useMemo(
    () =>
      [...records].sort((a, b) =>
        (b.tanggalOperasional || '').localeCompare(a.tanggalOperasional || '')
      ),
    [records]
  );

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    if (initialDate) return initialDate;
    const hasToday = records.some((r) => r.tanggalOperasional === todayStr);
    if (hasToday) return todayStr;
    return sortedRecords[0]?.tanggalOperasional || todayStr;
  });

  const hasAutoPickedInitialRef = useRef<boolean>(Boolean(initialDate || records.length > 0));
  useEffect(() => {
    if (hasAutoPickedInitialRef.current) return;
    if (sortedRecords.length > 0) {
      hasAutoPickedInitialRef.current = true;
      const hasToday = sortedRecords.some((r) => r.tanggalOperasional === todayStr);
      setSelectedDate(hasToday ? todayStr : sortedRecords[0].tanggalOperasional || todayStr);
    }
  }, [sortedRecords, todayStr]);

  useEffect(() => {
    if (initialDate) {
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  const selectedRecord = useMemo(
    () => sortedRecords.find((r) => r.tanggalOperasional === selectedDate),
    [sortedRecords, selectedDate]
  );

  // Editable pamflet content (auto-synced when date / record changes)
  const [namaSppg, setNamaSppg] = useState<string>(DEFAULT_MENU_HARIAN_IDENTITY.namaSppg);
  const [yayasan, setYayasan] = useState<string>(DEFAULT_MENU_HARIAN_IDENTITY.yayasan);
  const [judulUtama, setJudulUtama] = useState<string>('MENU MAKAN BERGIZI GRATIS');
  const [menuItemsText, setMenuItemsText] = useState<string>('');
  const [giziBesar, setGiziBesar] = useState<GiziMetricSet>({
    energi: '0',
    protein: '0',
    lemak: '0',
    karbo: '0',
    serat: '0',
  });
  const [giziKecil, setGiziKecil] = useState<GiziMetricSet>({
    energi: '0',
    protein: '0',
    lemak: '0',
    karbo: '0',
    serat: '0',
  });

  // Photo upload & framing state
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoFileName, setPhotoFileName] = useState<string>('');
  const [loadedPhotoImg, setLoadedPhotoImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0); // -100 to 100
  const [offsetY, setOffsetY] = useState<number>(0); // -100 to 100
  const [isDraggingPhoto, setIsDraggingPhoto] = useState<boolean>(false);
  const [ratio, setRatio] = useState<PamfletRatio>('4:5');
  const [showQuickEdit, setShowQuickEdit] = useState<boolean>(false);
  const [isSavingToDb, setIsSavingToDb] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const dragPointerRef = useRef<{ startX: number; startY: number; initOffX: number; initOffY: number } | null>(null);

  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (onShowToast) {
      onShowToast(msg, type);
    }
  };

  const syncFieldsFromDate = (date: string, rec?: MenuHarianRecord) => {
    setNamaSppg(rec?.namaSppg?.trim() || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg);
    setYayasan(rec?.yayasan?.trim() || DEFAULT_MENU_HARIAN_IDENTITY.yayasan);
    const dishes = extractDishesFromRecord(rec, date);
    setMenuItemsText(dishes.join('\n'));
    const gizi = extractGiziStringsForDate(rec, date);
    setGiziBesar(gizi.besar);
    setGiziKecil(gizi.kecil);
  };

  useEffect(() => {
    syncFieldsFromDate(selectedDate, selectedRecord);
  }, [selectedDate, selectedRecord]);

  // Load Image object whenever photoDataUrl changes
  useEffect(() => {
    let active = true;
    if (!photoDataUrl) {
      setLoadedPhotoImg(null);
      return;
    }
    loadImageElement(photoDataUrl)
      .then((img) => {
        if (active) setLoadedPhotoImg(img);
      })
      .catch(() => {
        if (active) {
          setLoadedPhotoImg(null);
          notify('Foto tidak dapat dimuat ke pratinjau pamflet.', 'error');
        }
      });
    return () => {
      active = false;
    };
  }, [photoDataUrl]);

  const parsedMenuItems = useMemo(
    () =>
      menuItemsText
        .split(/\n+/)
        .map((line) => line.replace(/^\d+\.\s*/, '').trim())
        .filter(Boolean),
    [menuItemsText]
  );

  const formattedTanggalBadge = useMemo(
    () => selectedRecord?.hariTanggalFormatted || formatTanggalMenuHarianLengkap(selectedDate),
    [selectedRecord, selectedDate]
  );

  const handlePhotoFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      notify('Format file harus berupa gambar (JPG, JPEG, PNG, WEBP).', 'error');
      return;
    }
    try {
      const normalizedUrl = await readAndNormalizePhotoFile(file);
      setPhotoDataUrl(normalizedUrl);
      setPhotoFileName(file.name);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      notify(`Foto "${file.name}" berhasil dimuat ke template pamflet!`, 'success');
    } catch {
      notify('Gagal membaca file foto ompreng.', 'error');
    }
  };

  // Render high-resolution HTML5 Canvas pamflet
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = ratio === '4:5' ? 1350 : 1080;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    const isSquare = ratio === '1:1';

    // 1. Base Background (Soft warm emerald-white canvas)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#ECFDF5');
    bgGrad.addColorStop(0.55, '#F8FAFC');
    bgGrad.addColorStop(1, '#ECFDF5');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Top Emerald Header Gradient (#047857 -> #065F46)
    const headerH = isSquare ? 215 : 265;
    const headerGrad = ctx.createLinearGradient(0, 0, W, headerH);
    headerGrad.addColorStop(0, '#047857');
    headerGrad.addColorStop(0.55, '#057A55');
    headerGrad.addColorStop(1, '#065F46');
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, W, headerH);

    // Subtle geometric accent arcs inside header
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.arc(90, 45, 160, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W - 60, headerH - 30, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Thin Gold Accent Line along bottom of header
    const goldGrad = ctx.createLinearGradient(0, 0, W, 0);
    goldGrad.addColorStop(0, '#F59E0B');
    goldGrad.addColorStop(0.5, '#FDE68A');
    goldGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = goldGrad;
    ctx.fillRect(0, headerH - 6, W, 6);

    // Header Texts
    const cleanSppg = (namaSppg || DEFAULT_MENU_HARIAN_IDENTITY.namaSppg).trim();
    const cleanYayasan = (yayasan || DEFAULT_MENU_HARIAN_IDENTITY.yayasan).trim();
    const subHeaderText = `${cleanSppg} • ${cleanYayasan}`;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtitle SPPG + Yayasan
    ctx.fillStyle = '#FDE68A';
    ctx.font = `700 ${isSquare ? 18 : 20}px ${FONT_STACK}`;
    ctx.fillText(fitSingleLineText(ctx, subHeaderText, W - 96), W / 2, isSquare ? 42 : 50);

    // Main Headline: MENU MAKAN BERGIZI GRATIS
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${isSquare ? 44 : 49}px ${FONT_STACK}`;
    ctx.fillText(
      fitSingleLineText(ctx, (judulUtama || 'MENU MAKAN BERGIZI GRATIS').toUpperCase(), W - 96),
      W / 2,
      isSquare ? 95 : 112
    );

    // Gold decorative underline beneath main title
    ctx.fillStyle = '#FBBF24';
    drawRoundedRectPath(ctx, W / 2 - 90, isSquare ? 126 : 148, 180, 4, 2);
    ctx.fill();

    // Date Capsule
    const badgeText = formattedTanggalBadge || '-';
    ctx.font = `800 ${isSquare ? 22 : 24}px ${FONT_STACK}`;
    const textMetrics = ctx.measureText(badgeText);
    const pillW = Math.min(W - 140, Math.max(320, textMetrics.width + 76));
    const pillH = isSquare ? 44 : 50;
    const pillX = (W - pillW) / 2;
    const pillY = isSquare ? 144 : 172;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#FEF3C7';
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.stroke();

    ctx.fillStyle = '#064E3B';
    ctx.font = `800 ${isSquare ? 21 : 23}px ${FONT_STACK}`;
    ctx.fillText(fitSingleLineText(ctx, badgeText, pillW - 36), W / 2, pillY + pillH / 2 + 1);

    // 3. Middle Photo Frame (Bingkai Foto Ompreng Terbuka)
    const padX = 56;
    const frameW = W - padX * 2;
    const frameY = isSquare ? 226 : 278;
    const frameH = isSquare ? 426 : 560;
    const frameR = 28;

    // Soft outer shadow around photo frame
    ctx.save();
    ctx.shadowColor = 'rgba(6, 78, 59, 0.22)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, padX, frameY, frameW, frameH, frameR);
    ctx.fill();
    ctx.restore();

    // Inner clipped area for photo (leaving 10px crisp white frame border)
    const borderPx = 10;
    const innerX = padX + borderPx;
    const innerY = frameY + borderPx;
    const innerW = frameW - borderPx * 2;
    const innerH = frameH - borderPx * 2;
    const innerR = Math.max(12, frameR - borderPx);

    ctx.save();
    drawRoundedRectPath(ctx, innerX, innerY, innerW, innerH, innerR);
    ctx.clip();

    if (loadedPhotoImg) {
      // Draw object-cover center-cropped image with user zoom & offsetX/Y
      const imgW = loadedPhotoImg.naturalWidth || loadedPhotoImg.width || 1;
      const imgH = loadedPhotoImg.naturalHeight || loadedPhotoImg.height || 1;
      const baseScale = Math.max(innerW / imgW, innerH / imgH);
      const effectiveScale = baseScale * zoom;
      const drawW = imgW * effectiveScale;
      const drawH = imgH * effectiveScale;

      const overflowX = Math.max(0, drawW - innerW);
      const overflowY = Math.max(0, drawH - innerH);
      const shiftX = (offsetX / 100) * (overflowX / 2 + innerW * 0.12);
      const shiftY = (offsetY / 100) * (overflowY / 2 + innerH * 0.12);

      // Subtle emerald-slate canvas underneath in case aggressive pan exposes edge
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(innerX, innerY, innerW, innerH);

      const drawX = innerX + (innerW - drawW) / 2 + shiftX;
      const drawY = innerY + (innerH - drawH) / 2 + shiftY;
      ctx.drawImage(loadedPhotoImg, drawX, drawY, drawW, drawH);
    } else {
      // Clean empty-state graphic inside photo frame
      const emptyGrad = ctx.createLinearGradient(innerX, innerY, innerX + innerW, innerY + innerH);
      emptyGrad.addColorStop(0, '#F0FDF4');
      emptyGrad.addColorStop(1, '#DCFCE7');
      ctx.fillStyle = emptyGrad;
      ctx.fillRect(innerX, innerY, innerW, innerH);

      // Dashed inner guide border
      ctx.strokeStyle = '#6EE7B7';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 10]);
      drawRoundedRectPath(ctx, innerX + 24, innerY + 24, innerW - 48, innerH - 48, 20);
      ctx.stroke();
      ctx.setLineDash([]);

      // Camera / Plate illustration
      const cx = innerX + innerW / 2;
      const cy = innerY + innerH / 2 - 22;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Simple vector camera icon
      ctx.fillStyle = '#047857';
      drawRoundedRectPath(ctx, cx - 26, cy - 16, 52, 36, 8);
      ctx.fill();
      drawRoundedRectPath(ctx, cx - 12, cy - 23, 24, 10, 4);
      ctx.fill();
      ctx.fillStyle = '#ECFDF5';
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#065F46';
      ctx.textAlign = 'center';
      ctx.font = `800 26px ${FONT_STACK}`;
      ctx.fillText('Unggah 1 Foto Ompreng Terbuka', cx, cy + 88);

      ctx.fillStyle = '#047857';
      ctx.font = `500 18px ${FONT_STACK}`;
      ctx.fillText('Foto akan otomatis masuk & disesuaikan dengan bingkai resmi', cx, cy + 122);
    }

    ctx.restore();

    // Subtle crisp inner highlight ring
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = borderPx;
    drawRoundedRectPath(
      ctx,
      padX + borderPx / 2,
      frameY + borderPx / 2,
      frameW - borderPx,
      frameH - borderPx,
      frameR - borderPx / 2
    );
    ctx.stroke();

    // 4. Bottom Panel: White Card for KOMPOSISI MENU HARI INI & Ringkasan Nilai Gizi
    const cardTopY = frameY + frameH + (isSquare ? 18 : 24);
    const footerStripH = isSquare ? 36 : 44;
    const cardH = H - cardTopY - footerStripH;
    const cardX = padX;
    const cardW = frameW;
    const cardR = 28;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, cardX, cardTopY, cardW, cardH, cardR);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#A7F3D0';
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, cardX, cardTopY, cardW, cardH, cardR);
    ctx.stroke();

    const innerPadX = 36;
    const contentLeft = cardX + innerPadX;
    const contentW = cardW - innerPadX * 2;
    let curY = cardTopY + (isSquare ? 32 : 38);

    // Card Title: KOMPOSISI MENU HARI INI
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F59E0B';
    drawRoundedRectPath(ctx, contentLeft, curY - 12, 8, 24, 4);
    ctx.fill();

    ctx.fillStyle = '#065F46';
    ctx.font = `800 ${isSquare ? 22 : 25}px ${FONT_STACK}`;
    ctx.fillText('KOMPOSISI MENU HARI INI', contentLeft + 20, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = `700 ${isSquare ? 16 : 18}px ${FONT_STACK}`;
    ctx.fillText(`${parsedMenuItems.length} Item Menu`, contentLeft + contentW, curY);

    curY += isSquare ? 22 : 28;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(contentLeft, curY);
    ctx.lineTo(contentLeft + contentW, curY);
    ctx.stroke();

    // Reserve height at bottom of card for Nutrition Bar
    const giziAreaH = isSquare ? 128 : 154;
    const giziTopY = cardTopY + cardH - giziAreaH - (isSquare ? 16 : 22);
    const itemsTopY = curY + (isSquare ? 18 : 24);
    const itemsAvailH = Math.max(70, giziTopY - itemsTopY - 12);

    // 2-Column Menu Items List with Emerald Checkmarks
    const itemsToDraw =
      parsedMenuItems.length > 0 ? parsedMenuItems.slice(0, 8) : ['Belum ada daftar item menu'];
    const rowCount = Math.max(1, Math.ceil(itemsToDraw.length / 2));
    const colGap = 28;
    const colW = (contentW - colGap) / 2;
    const rowStep = Math.min(isSquare ? 42 : 54, Math.floor(itemsAvailH / rowCount));
    const itemFontSize = rowCount > 3 ? (isSquare ? 17 : 20) : isSquare ? 19 : 23;

    itemsToDraw.forEach((itemName, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const ix = contentLeft + col * (colW + colGap);
      const iy = itemsTopY + row * rowStep + rowStep / 2 - 4;

      // Green check circle
      const cr = isSquare ? 11 : 13;
      ctx.fillStyle = parsedMenuItems.length > 0 ? '#059669' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(ix + cr, iy, cr, 0, Math.PI * 2);
      ctx.fill();

      // White checkmark stroke
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ix + cr - 5, iy + 0.5);
      ctx.lineTo(ix + cr - 1.2, iy + 4.5);
      ctx.lineTo(ix + cr + 5.5, iy - 4);
      ctx.stroke();

      // Item text (1-2 lines clean wrap)
      ctx.fillStyle = parsedMenuItems.length > 0 ? '#0F172A' : '#64748B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${itemFontSize}px ${FONT_STACK}`;
      const textX = ix + cr * 2 + 12;
      const maxTextW = colW - (cr * 2 + 14);
      const lines = wrapTextLines(ctx, itemName, maxTextW, rowCount <= 3 ? 2 : 1);
      if (lines.length === 1) {
        ctx.fillText(lines[0], textX, iy + 1);
      } else {
        const lh = itemFontSize + 3;
        ctx.fillText(lines[0], textX, iy - lh / 2 + 1);
        ctx.fillText(lines[1], textX, iy + lh / 2 + 1);
      }
    });

    // Bottom Nutrition Section inside white card (Porsi Besar & Porsi Kecil)
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(contentLeft, giziTopY);
    ctx.lineTo(contentLeft + contentW, giziTopY);
    ctx.stroke();

    const stripGap = 14;
    const stripW = (contentW - stripGap) / 2;
    const stripY = giziTopY + (isSquare ? 12 : 16);
    const stripH = giziAreaH - (isSquare ? 14 : 18);

    const drawNutritionBox = (
      bx: number,
      title: string,
      metrics: GiziMetricSet,
      bgHex: string,
      borderHex: string,
      accentHex: string
    ) => {
      ctx.fillStyle = bgHex;
      drawRoundedRectPath(ctx, bx, stripY, stripW, stripH, 16);
      ctx.fill();

      ctx.strokeStyle = borderHex;
      ctx.lineWidth = 1.5;
      drawRoundedRectPath(ctx, bx, stripY, stripW, stripH, 16);
      ctx.stroke();

      // Title row
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accentHex;
      ctx.font = `800 ${isSquare ? 14 : 16}px ${FONT_STACK}`;
      ctx.fillText(title, bx + 16, stripY + (isSquare ? 20 : 24));

      // 5 Metrics Row
      const cols: Array<{ lbl: string; val: string; unit: string }> = [
        { lbl: 'Energi', val: metrics.energi || '0', unit: 'Kkal' },
        { lbl: 'Protein', val: metrics.protein || '0', unit: 'gr' },
        { lbl: 'Lemak', val: metrics.lemak || '0', unit: 'gr' },
        { lbl: 'Karbo', val: metrics.karbo || '0', unit: 'gr' },
        { lbl: 'Serat', val: metrics.serat || '0', unit: 'gr' },
      ];

      const innerW = stripW - 24;
      const cellW = innerW / 5;
      const labelY = stripY + (isSquare ? 48 : 58);
      const valY = stripY + (isSquare ? 74 : 88);
      const unitY = stripY + (isSquare ? 93 : 110);

      cols.forEach((c, idx) => {
        const cx = bx + 12 + idx * cellW + cellW / 2;
        if (idx > 0) {
          ctx.strokeStyle = borderHex;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(bx + 12 + idx * cellW, labelY - 8);
          ctx.lineTo(bx + 12 + idx * cellW, unitY + 8);
          ctx.stroke();
        }

        ctx.textAlign = 'center';
        ctx.fillStyle = '#475569';
        ctx.font = `700 ${isSquare ? 12 : 13}px ${FONT_STACK}`;
        ctx.fillText(c.lbl, cx, labelY);

        ctx.fillStyle = '#0F172A';
        ctx.font = `800 ${isSquare ? 17 : 20}px ${FONT_STACK}`;
        ctx.fillText(fitSingleLineText(ctx, c.val, cellW - 4), cx, valY);

        ctx.fillStyle = accentHex;
        ctx.font = `700 ${isSquare ? 11 : 12}px ${FONT_STACK}`;
        ctx.fillText(c.unit, cx, unitY);
      });
    };

    drawNutritionBox(
      contentLeft,
      'ANALISIS GIZI — PORSI BESAR',
      giziBesar,
      '#ECFDF5',
      '#A7F3D0',
      '#047857'
    );
    drawNutritionBox(
      contentLeft + stripW + stripGap,
      'ANALISIS GIZI — PORSI KECIL',
      giziKecil,
      '#FFFBEB',
      '#FDE68A',
      '#B45309'
    );

    // 5. Subtle Canvas Footer Line
    const footY = H - footerStripH / 2 + 1;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#065F46';
    ctx.font = `700 ${isSquare ? 14 : 15}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(fitSingleLineText(ctx, `${cleanSppg} • ${cleanYayasan}`, 620), padX + 8, footY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = `700 ${isSquare ? 13 : 14}px ${FONT_STACK}`;
    ctx.fillText('Program Makan Bergizi Gratis • BGN RI', W - padX - 8, footY);
  }, [
    ratio,
    namaSppg,
    yayasan,
    judulUtama,
    formattedTanggalBadge,
    parsedMenuItems,
    giziBesar,
    giziKecil,
    loadedPhotoImg,
    zoom,
    offsetX,
    offsetY,
  ]);

  const exportCanvasBlob = (quality = 0.94): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        reject(new Error('Canvas pamflet belum siap.'));
        return;
      }
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Gagal menghasilkan file JPG dari canvas.'));
        },
        'image/jpeg',
        quality
      );
    });
  };

  const handleDownloadJpg = async () => {
    setIsExporting(true);
    try {
      const blob = await exportCanvasBlob(0.94);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pamflet-menu-${selectedDate || 'harian'}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify(`Pamflet HD berhasil diunduh (pamflet-menu-${selectedDate}.jpg).`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Gagal mengunduh pamflet JPG.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsapp = async () => {
    setIsExporting(true);
    try {
      const blob = await exportCanvasBlob(0.92);
      const filename = `pamflet-menu-${selectedDate || 'harian'}.jpg`;
      const file = new File([blob], filename, { type: 'image/jpeg' });

      const caption = [
        `*MENU MAKAN BERGIZI GRATIS*`,
        `${formattedTanggalBadge}`,
        `${namaSppg} • ${yayasan}`,
        '',
        `*Komposisi Menu:*`,
        ...parsedMenuItems.map((it, idx) => `${idx + 1}. ${it}`),
        '',
        `*Gizi Porsi Besar:* Energi ${giziBesar.energi} Kkal | Protein ${giziBesar.protein} gr | Lemak ${giziBesar.lemak} gr | Karbo ${giziBesar.karbo} gr | Serat ${giziBesar.serat} gr`,
        `*Gizi Porsi Kecil:* Energi ${giziKecil.energi} Kkal | Protein ${giziKecil.protein} gr | Lemak ${giziKecil.lemak} gr | Karbo ${giziKecil.karbo} gr | Serat ${giziKecil.serat} gr`,
      ].join('\n');

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `Pamflet Menu Harian - ${formattedTanggalBadge}`,
          text: caption,
        });
        notify('Pamflet berhasil dibagikan!', 'success');
        return;
      }

      // Desktop fallback without window.open / window.alert: download JPG + copy caption
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      await copyTextToClipboard(caption);
      notify(
        'Perangkat desktop belum mendukung share file langsung. Gambar pamflet sudah diunduh & teks caption disalin ke clipboard — siap ditempel di WhatsApp!',
        'info'
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      notify(err?.message || 'Gagal membagikan pamflet.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveToMenuHarian = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsSavingToDb(true);
    try {
      // Scale canvas safely under MySQL MEDIUMTEXT limit while keeping crisp HD quality
      const maxDim = 1080;
      const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
      const outCanvas = document.createElement('canvas');
      outCanvas.width = Math.round(canvas.width * scale);
      outCanvas.height = Math.round(canvas.height * scale);
      const octx = outCanvas.getContext('2d');
      if (!octx) throw new Error('Gagal menyiapkan gambar pamflet.');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      octx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);

      let quality = 0.84;
      let dataUrl = outCanvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length > 1_400_000) {
        quality = 0.72;
        dataUrl = outCanvas.toDataURL('image/jpeg', quality);
      }
      const base64Len = dataUrl.includes(',') ? dataUrl.split(',')[1].length : dataUrl.length;
      const sizeKb = Math.max(1, Math.round((base64Len * 0.75) / 1024));
      const fileName = `pamflet-menu-${selectedDate || 'harian'}.jpg`;

      const toNum = (val: string) => parseFloat(String(val).replace(',', '.')) || 0;
      const parsedBesarObj = {
        energiKkal: toNum(giziBesar.energi),
        proteinGram: toNum(giziBesar.protein),
        lemakGram: toNum(giziBesar.lemak),
        karbohidratGram: toNum(giziBesar.karbo),
        seratGram: toNum(giziBesar.serat),
      };
      const parsedKecilObj = {
        energiKkal: toNum(giziKecil.energi),
        proteinGram: toNum(giziKecil.protein),
        lemakGram: toNum(giziKecil.lemak),
        karbohidratGram: toNum(giziKecil.karbo),
        seratGram: toNum(giziKecil.serat),
      };

      const targetUrl = selectedRecord
        ? `/api/v1/menu-harian/${selectedRecord.id}`
        : '/api/v1/menu-harian';
      const method = selectedRecord ? 'PUT' : 'POST';

      const payload = selectedRecord
        ? {
            ...selectedRecord,
            tanggalOperasional: selectedRecord.tanggalOperasional || selectedDate,
            tanggal: selectedRecord.tanggalOperasional || selectedDate,
            fotoMenuUrl: dataUrl,
            foto_menu: dataUrl,
            image_url: dataUrl,
            fotoFileName: fileName,
            fotoFileSizeKb: sizeKb,
          }
        : {
            tanggalOperasional: selectedDate,
            tanggal: selectedDate,
            namaMenu: parsedMenuItems.join(', ') || 'Menu Harian SPPG',
            namaSppg,
            yayasan,
            itemsPorsiBesar: parsedMenuItems.map((nama) => ({ nama, harga: 0 })),
            itemsPorsiKecil: parsedMenuItems.map((nama) => ({ nama, harga: 0 })),
            energiKkal: parsedBesarObj.energiKkal,
            proteinGram: parsedBesarObj.proteinGram,
            lemakGram: parsedBesarObj.lemakGram,
            karbohidratGram: parsedBesarObj.karbohidratGram,
            seratGram: parsedBesarObj.seratGram,
            giziPorsiBesar: parsedBesarObj,
            giziPorsiKecil: parsedKecilObj,
            fotoMenuUrl: dataUrl,
            foto_menu: dataUrl,
            image_url: dataUrl,
            fotoFileName: fileName,
            fotoFileSizeKb: sizeKb,
          };

      const res = await fetch(targetUrl, {
        method,
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        notify(
          `Pamflet resmi (${sizeKb} KB) berhasil disimpan ke Menu Harian tanggal ${formattedTanggalBadge}!`,
          'success'
        );
        if (onSavedToMenuHarian) {
          await onSavedToMenuHarian();
        }
      } else {
        notify(json.message || 'Gagal menyimpan pamflet ke database Menu Harian.', 'error');
      }
    } catch (err: any) {
      notify(err?.message || 'Terjadi kesalahan saat menyimpan pamflet ke database.', 'error');
    } finally {
      setIsSavingToDb(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Controls, Date Selector, Upload Ompreng Photo & Quick Edit */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card 1: Pilih Tanggal / Data Menu Harian */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>1. Pilih Tanggal Menu Harian</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Item menu, tanggal, identitas SPPG &amp; gizi otomatis terisi dari database Menu Harian
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
              >
                Hari Ini
              </button>
            </div>

            {sortedRecords.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Pilih dari Riwayat Menu Tersimpan ({sortedRecords.length})
                </label>
                <select
                  value={sortedRecords.some((r) => r.tanggalOperasional === selectedDate) ? selectedDate : ''}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">-- Pilih tanggal dari database Menu Harian --</option>
                  {sortedRecords.map((rec) => (
                    <option key={rec.id} value={rec.tanggalOperasional}>
                      {rec.hariTanggalFormatted || formatTanggalMenuHarianLengkap(rec.tanggalOperasional)} — {rec.namaMenu}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Atau Pilih Tanggal Manual
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  syncFieldsFromDate(selectedDate, selectedRecord);
                  notify('Data menu & gizi ditarik ulang dari database Menu Harian.', 'info');
                }}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tarik Ulang Data</span>
              </button>
            </div>

            <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                {selectedRecord
                  ? `Data MySQL ditemukan (${parsedMenuItems.length} item)`
                  : parsedMenuItems.length > 0
                    ? `Data diambil dari Master/Siklus Menu (${parsedMenuItems.length} item)`
                    : 'Belum ada data menu di tanggal ini'}
              </span>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                {formattedTanggalBadge}
              </span>
            </div>
          </div>

          {/* Card 2: Upload 1 Foto Ompreng Terbuka + Pan & Zoom */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>2. Upload Foto Ompreng Terbuka</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Cukup unggah 1 foto ompreng, lalu atur zoom/geser agar pas di tengah bingkai
                </p>
              </div>
            </div>

            <input
              ref={galleryInputRef}
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handlePhotoFile(file);
              }}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handlePhotoFile(file);
              }}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(true);
              }}
              onDragLeave={() => setIsDraggingPhoto(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handlePhotoFile(file);
              }}
              className={`border-2 border-dashed rounded-2xl p-5 text-center transition-all space-y-3 ${
                isDraggingPhoto
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
                <Upload className="w-5 h-5" />
              </div>

              <div className="space-y-1">
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  {photoDataUrl
                    ? `Foto Aktif: ${photoFileName || 'Foto Ompreng'}`
                    : 'Seret foto ompreng terbuka ke sini atau pilih lewat tombol di bawah'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Mendukung kamera HP langsung dan galeri (JPG, PNG, WEBP)
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Ambil Foto Kamera</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Pilih Galeri / File</span>
                </button>
              </div>

              {selectedRecord?.fotoMenuUrl &&
                isSafeImageSrc(selectedRecord.fotoMenuUrl) &&
                photoDataUrl !== selectedRecord.fotoMenuUrl && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl(selectedRecord.fotoMenuUrl || '');
                        setPhotoFileName(selectedRecord.fotoFileName || 'foto-tersimpan.jpg');
                        setZoom(1);
                        setOffsetX(0);
                        setOffsetY(0);
                      }}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Gunakan Foto Tersimpan dari Menu Harian Tanggal Ini
                    </button>
                  </div>
                )}
            </div>

            {photoDataUrl && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Move className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Atur Posisi &amp; Zoom Ompreng</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setOffsetX(0);
                        setOffsetY(0);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Tengah</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoDataUrl('');
                        setPhotoFileName('');
                        if (galleryInputRef.current) galleryInputRef.current.value = '';
                        if (cameraInputRef.current) cameraInputRef.current.value = '';
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-600 dark:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5 text-[11px]">
                  <div className="flex items-center gap-2">
                    <ZoomOut className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="w-16 font-bold text-slate-600 dark:text-slate-300 shrink-0">
                      Zoom ({zoom.toFixed(2)}x)
                    </span>
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.05"
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="flex-1 accent-emerald-600 cursor-pointer"
                    />
                    <ZoomIn className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-20 font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      Geser X ({offsetX}%)
                    </span>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      step="2"
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                      className="flex-1 accent-emerald-600 cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="w-20 font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      Geser Y ({offsetY}%)
                    </span>
                    <input
                      type="range"
                      min="-100"
                      max="100"
                      step="2"
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                      className="flex-1 accent-emerald-600 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 3: Edit Teks Cepat (Opsional) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
            <button
              type="button"
              onClick={() => setShowQuickEdit((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>3. Edit Teks &amp; Gizi Cepat (Opsional)</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Sesuaikan judul, daftar item menu, atau nilai gizi sebelum diunduh
                </p>
              </div>
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                {showQuickEdit ? 'Tutup' : 'Buka Editor'}
              </span>
            </button>

            {showQuickEdit && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Judul Pamflet
                  </label>
                  <input
                    type="text"
                    value={judulUtama}
                    onChange={(e) => setJudulUtama(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Nama SPPG
                    </label>
                    <input
                      type="text"
                      value={namaSppg}
                      onChange={(e) => setNamaSppg(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Yayasan
                    </label>
                    <input
                      type="text"
                      value={yayasan}
                      onChange={(e) => setYayasan(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    <span className="flex items-center gap-1">
                      <Utensils className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Daftar Item Menu (1 item per baris)</span>
                    </span>
                    <span className="text-slate-400">{parsedMenuItems.length} item</span>
                  </label>
                  <textarea
                    rows={5}
                    value={menuItemsText}
                    onChange={(e) => setMenuItemsText(e.target.value)}
                    placeholder={'Nasi Putih\nChicken Ball\nTahu Goreng\nTumis Mix Vegetable\nJeruk Santang'}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {/* Quick Edit Gizi Porsi Besar */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Gizi Porsi Besar</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['energi', 'protein', 'lemak', 'karbo', 'serat'] as const).map((field) => (
                      <div key={`gb-${field}`} className="space-y-0.5">
                        <label className="block text-[10px] font-bold text-slate-500 capitalize">
                          {field}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={giziBesar[field]}
                          onChange={(e) =>
                            setGiziBesar((prev) => ({ ...prev, [field]: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Edit Gizi Porsi Kecil */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Gizi Porsi Kecil</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['energi', 'protein', 'lemak', 'karbo', 'serat'] as const).map((field) => (
                      <div key={`gk-${field}`} className="space-y-0.5">
                        <label className="block text-[10px] font-bold text-slate-500 capitalize">
                          {field}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={giziKecil[field]}
                          onChange={(e) =>
                            setGiziKecil((prev) => ({ ...prev, [field]: e.target.value }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Live Preview Pamflet + 3 Action Buttons */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Live Preview Pamflet Resmi SPPG</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {photoDataUrl
                    ? 'Anda dapat menyeret langsung area foto di pratinjau untuk menggeser posisi ompreng'
                    : 'Resolusi cetak HD siap unggah ke Instagram, WhatsApp & Portal Pengunjung'}
                </p>
              </div>

              {/* Ratio Switcher: 4:5 (1080x1350) vs 1:1 (1080x1080) */}
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setRatio('4:5')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    ratio === '4:5'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <RectangleVertical className="w-3.5 h-3.5" />
                  <span>4:5 Feed (1080×1350)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRatio('1:1')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    ratio === '1:1'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>1:1 Persegi (1080×1080)</span>
                </button>
              </div>
            </div>

            {/* Live HTML5 Canvas Display */}
            <div className="flex justify-center bg-slate-100/70 dark:bg-slate-950/60 rounded-2xl p-3 sm:p-5 border border-slate-200/80 dark:border-slate-800">
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  if (!photoDataUrl) return;
                  dragPointerRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    initOffX: offsetX,
                    initOffY: offsetY,
                  };
                  (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!dragPointerRef.current || !photoDataUrl) return;
                  const dx = e.clientX - dragPointerRef.current.startX;
                  const dy = e.clientY - dragPointerRef.current.startY;
                  setOffsetX(
                    Math.max(-100, Math.min(100, Math.round(dragPointerRef.current.initOffX + dx * 0.55)))
                  );
                  setOffsetY(
                    Math.max(-100, Math.min(100, Math.round(dragPointerRef.current.initOffY + dy * 0.55)))
                  );
                }}
                onPointerUp={() => {
                  dragPointerRef.current = null;
                }}
                onPointerCancel={() => {
                  dragPointerRef.current = null;
                }}
                className={`w-full max-w-[460px] h-auto rounded-2xl shadow-xl border border-emerald-200/80 dark:border-emerald-900/60 select-none ${
                  photoDataUrl ? 'cursor-grab active:cursor-grabbing touch-none' : ''
                }`}
              />
            </div>

            {/* 3 Primary Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleDownloadJpg()}
                disabled={isExporting}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Download Pamflet (JPG HD)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareWhatsapp()}
                disabled={isExporting}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Bagikan ke WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveToMenuHarian()}
                disabled={isSavingToDb}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                {isSavingToDb ? (
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Save className="w-4 h-4 shrink-0" />
                )}
                <span>{isSavingToDb ? 'Menyimpan...' : 'Simpan ke Menu Harian'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
