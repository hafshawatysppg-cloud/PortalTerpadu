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
  Flame,
  SlidersHorizontal,
  Trash2,
  Wand2,
  ArrowRightLeft,
} from 'lucide-react';
import { MenuHarianHargaItem, MenuHarianRecord } from '../types';
import { getAuthHeaders } from '../lib/authHeaders';
import { getLocalDateInputValue } from '../utils/realtimeDate';
import {
  DEFAULT_MENU_HARIAN_IDENTITY,
  copyTextToClipboard,
  extractGiziNumbers,
  formatRibuanId,
  formatTanggalMenuHarianLengkap,
  normalizeHargaItems,
  sumHargaItems,
} from '../utils/menuHarianReportHelper';
import {
  getMasterMenuDishesForDate,
  getSiklusMenuForDate,
} from '../utils/siklusMenuSyncHelper';
import { isSafeImageSrc } from '../utils/imageCompression';

interface GiziMetricSet {
  energi: string;
  protein: string;
  lemak: string;
  karbo: string;
  serat: string;
}

export type OmprengSlotKey =
  | 'topLeft'
  | 'topCenter'
  | 'topRight'
  | 'bottomLeft'
  | 'bottomRight';

interface OmprengSlotData {
  key: OmprengSlotKey;
  label: string;
  kategoriHint: string;
  nama: string;
  harga: string;
}

interface PamfletGeneratorProps {
  records: MenuHarianRecord[];
  initialDate?: string;
  onSavedToMenuHarian?: () => Promise<void> | void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const FONT_STACK =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const NAVY = '#0B1E59';
const GOLD_BROWN = '#8B6F4E';
const DARK_INK = '#0F172A';

const SLOT_DEFINITIONS: Array<{
  key: OmprengSlotKey;
  label: string;
  kategoriHint: string;
}> = [
  { key: 'topLeft', label: 'Sekat 1 — Kiri Atas', kategoriHint: 'Lauk Nabati' },
  { key: 'topCenter', label: 'Sekat 2 — Tengah Atas', kategoriHint: 'Lauk Hewani' },
  { key: 'topRight', label: 'Sekat 3 — Kanan Atas', kategoriHint: 'Sayur' },
  { key: 'bottomLeft', label: 'Sekat 4 — Kiri Bawah', kategoriHint: 'Buah' },
  { key: 'bottomRight', label: 'Sekat 5 — Kanan Bawah', kategoriHint: 'Karbohidrat / Nasi' },
];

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
  maxLines = 3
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

function formatGiziComma(val: string | number | undefined): string {
  const raw = String(val ?? '0').trim().replace(',', '.');
  const num = parseFloat(raw);
  if (Number.isNaN(num)) return '0';
  const rounded = Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
  return rounded.replace('.', ',');
}

function derivePamfletSppgSubtitle(rawNamaSppg?: string): string {
  const clean = String(rawNamaSppg || '').trim();
  if (!clean || clean.toUpperCase() === DEFAULT_MENU_HARIAN_IDENTITY.namaSppg.toUpperCase()) {
    return 'SPPG Temenggungan';
  }
  return clean;
}

function classifySlotForDish(name: string): OmprengSlotKey | null {
  const lower = name.toLowerCase();
  if (/(nasi|beras|kentang|singkong|ubi|jagung|roti|mie|bihun|lontong|karbo)/.test(lower)) {
    return 'bottomRight';
  }
  if (
    /(anggur|jeruk|pisang|apel|semangka|melon|pepaya|salak|kelengkeng|pir|mangga|buah|susu|yogurt|agar|pudding)/.test(
      lower
    )
  ) {
    return 'bottomLeft';
  }
  if (
    /(capcay|sayur|tumis|brokoli|sawi|wortel|bayam|kangkung|buncis|kubis|kol|pecel|urap|soup|sop|soto|salad|lalap|kacang panjang)/.test(
      lower
    )
  ) {
    return 'topRight';
  }
  if (/(tempe|tahu|mendoan|bacem|edamame|perkedel|bakwan|kacang|nabati)/.test(lower)) {
    return 'topLeft';
  }
  if (
    /(ikan|dori|ayam|chicken|daging|sapi|telur|lele|patin|tuna|tongkol|udang|bakso|teriyaki|katsu|rendang|semur|sate|hewani|fillet)/.test(
      lower
    )
  ) {
    return 'topCenter';
  }
  return null;
}

function buildAutoSlotsFromMenu(
  rec: MenuHarianRecord | undefined,
  date: string
): {
  slots: OmprengSlotData[];
  sourceItems: MenuHarianHargaItem[];
} {
  const besarItems = rec ? normalizeHargaItems(rec.itemsPorsiBesar) : [];
  const kecilItems = rec ? normalizeHargaItems(rec.itemsPorsiKecil) : [];

  let sourceItems: MenuHarianHargaItem[] =
    besarItems.length > 0 ? besarItems : kecilItems;

  if (sourceItems.length === 0) {
    const master = getMasterMenuDishesForDate(date);
    if (master.found && master.dishes.length > 0) {
      sourceItems = master.dishes.map((nama) => ({ nama, harga: 0 }));
    } else if (rec?.namaMenu) {
      sourceItems = rec.namaMenu
        .split(/[,;\n]+/)
        .map((nama) => ({ nama: nama.trim(), harga: 0 }))
        .filter((it) => it.nama.length > 0);
    } else {
      const siklus = getSiklusMenuForDate(date);
      if (siklus.found && siklus.namaMenu) {
        sourceItems = siklus.namaMenu
          .split(/[,;\n]+/)
          .map((nama) => ({ nama: nama.trim(), harga: 0 }))
          .filter((it) => it.nama.length > 0);
      }
    }
  }

  const assigned = new Map<OmprengSlotKey, MenuHarianHargaItem>();
  const unassigned: MenuHarianHargaItem[] = [];

  for (const item of sourceItems) {
    const guess = classifySlotForDish(item.nama);
    if (guess && !assigned.has(guess)) {
      assigned.set(guess, item);
    } else {
      unassigned.push(item);
    }
  }

  const slotOrder: OmprengSlotKey[] = [
    'topLeft',
    'topCenter',
    'topRight',
    'bottomLeft',
    'bottomRight',
  ];
  for (const key of slotOrder) {
    if (!assigned.has(key) && unassigned.length > 0) {
      const next = unassigned.shift();
      if (next) assigned.set(key, next);
    }
  }

  const slots: OmprengSlotData[] = SLOT_DEFINITIONS.map((def) => {
    const matched = assigned.get(def.key);
    return {
      key: def.key,
      label: def.label,
      kategoriHint: def.kategoriHint,
      nama: matched?.nama || '',
      harga: matched && matched.harga > 0 ? String(matched.harga) : '',
    };
  });

  return { slots, sourceItems };
}

function extractGiziStringsForDate(
  rec: MenuHarianRecord | undefined,
  date: string
): { besar: GiziMetricSet; kecil: GiziMetricSet } {
  const fmt = (n: number) =>
    n ? (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)))) : '0';

  if (rec) {
    const { giziBesar, giziKecil } = extractGiziNumbers(rec);
    return {
      besar: {
        energi: fmt(giziBesar.energi),
        protein: fmt(giziBesar.protein),
        lemak: fmt(giziBesar.lemak),
        karbo: fmt(giziBesar.karbo),
        serat: fmt(giziBesar.serat),
      },
      kecil: {
        energi: fmt(giziKecil.energi),
        protein: fmt(giziKecil.protein),
        lemak: fmt(giziKecil.lemak),
        karbo: fmt(giziKecil.karbo),
        serat: fmt(giziKecil.serat),
      },
    };
  }

  const siklus = getSiklusMenuForDate(date);
  if (siklus.found) {
    return {
      besar: {
        energi: fmt(Number(siklus.giziPorsiBesar?.energiKkal) || 0),
        protein: fmt(Number(siklus.giziPorsiBesar?.proteinGram) || 0),
        lemak: fmt(Number(siklus.giziPorsiBesar?.lemakGram) || 0),
        karbo: fmt(Number(siklus.giziPorsiBesar?.karbohidratGram) || 0),
        serat: fmt(Number(siklus.giziPorsiBesar?.seratGram) || 0),
      },
      kecil: {
        energi: fmt(Number(siklus.giziPorsiKecil?.energiKkal) || 0),
        protein: fmt(Number(siklus.giziPorsiKecil?.proteinGram) || 0),
        lemak: fmt(Number(siklus.giziPorsiKecil?.lemakGram) || 0),
        karbo: fmt(Number(siklus.giziPorsiKecil?.karbohidratGram) || 0),
        serat: fmt(Number(siklus.giziPorsiKecil?.seratGram) || 0),
      },
    };
  }

  const empty: GiziMetricSet = { energi: '0', protein: '0', lemak: '0', karbo: '0', serat: '0' };
  return { besar: { ...empty }, kecil: { ...empty } };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:') && !src.startsWith('/')) {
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
        const maxSide = 1400;
        let w = img.naturalWidth || img.width || 1000;
        let h = img.naturalHeight || img.height || 1000;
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
        cctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/png'));
      } catch {
        resolve(rawUrl);
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Flood-fills bright low-saturation outer background from all 4 image edges
 * so stainless steel ompreng blends seamlessly onto a clean white #FFFFFF poster
 * without erasing white rice (Nasi Putih) inside the interior tray compartments.
 */
function buildTrayCutoutCanvas(
  img: HTMLImageElement,
  cleanBg: boolean,
  threshold = 220
): HTMLCanvasElement {
  const maxDim = 920;
  let w = img.naturalWidth || img.width || 600;
  let h = img.naturalHeight || img.height || 450;
  if (Math.max(w, h) > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) return off;
  octx.drawImage(img, 0, 0, w, h);

  if (!cleanBg) {
    return off;
  }

  try {
    const imgData = octx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const visited = new Uint8Array(total);
    const isBgMask = new Uint8Array(total);

    const isOuterBgPixel = (idx: number) => {
      const p = idx * 4;
      const a = data[p + 3];
      if (a < 20) return true;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = (r + g + b) / 3;
      const sat = maxC - minC;
      return lum >= threshold && sat <= 42;
    };

    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const enqueue = (idx: number) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (isOuterBgPixel(idx)) {
        isBgMask[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x += 1) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y += 1) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    while (head < tail) {
      const cur = queue[head++];
      const x = cur % w;
      const y = (cur - x) / w;
      if (x > 0) enqueue(cur - 1);
      if (x < w - 1) enqueue(cur + 1);
      if (y > 0) enqueue(cur - w);
      if (y < h - 1) enqueue(cur + w);
    }

    // Apply clean transparency + 1-pixel edge anti-alias feather
    for (let i = 0; i < total; i += 1) {
      if (isBgMask[i]) {
        data[i * 4 + 3] = 0;
      } else {
        const x = i % w;
        const y = (i - x) / w;
        let bgNeighbors = 0;
        if (x > 0 && isBgMask[i - 1]) bgNeighbors += 1;
        if (x < w - 1 && isBgMask[i + 1]) bgNeighbors += 1;
        if (y > 0 && isBgMask[i - w]) bgNeighbors += 1;
        if (y < h - 1 && isBgMask[i + w]) bgNeighbors += 1;
        if (bgNeighbors > 0) {
          data[i * 4 + 3] = Math.round(data[i * 4 + 3] * (bgNeighbors >= 2 ? 0.35 : 0.68));
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
  } catch {
    // Ignore pixel read error on cross-origin images
  }

  return off;
}

/**
 * Draws a subtle cream traditional Indonesian kawung/floral ornament watermark
 * across the lower half of the white canvas at opacity 0.08.
 */
function drawBottomBatikMotif(ctx: CanvasRenderingContext2D, W: number, startY: number, endY: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, startY, W, endY - startY);
  ctx.clip();

  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = GOLD_BROWN;
  ctx.fillStyle = GOLD_BROWN;
  ctx.lineWidth = 2;

  const cell = 135;
  for (let y = startY; y <= endY + cell; y += cell) {
    for (let x = 0; x <= W + cell; x += cell) {
      // Kawung four-petal motif
      for (let a = 0; a < 4; a += 1) {
        const angle = (Math.PI / 4) + (a * Math.PI) / 2;
        const px = x + Math.cos(angle) * 32;
        const py = y + Math.sin(angle) * 32;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 13, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(10, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Center diamond
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws a crisp curved black arrow using quadraticCurveTo + sharp filled arrowhead.
 */
function drawCurvedArrow(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  ctrlX: number,
  ctrlY: number,
  endX: number,
  endY: number
) {
  ctx.save();
  ctx.strokeStyle = DARK_INK;
  ctx.fillStyle = DARK_INK;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();

  // Tangent direction at t = 1 on quadratic Bezier is (end - ctrl)
  const angle = Math.atan2(endY - ctrlY, endX - ctrlX);
  const headLen = 15;
  const spread = Math.PI / 6.2;

  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(
    endX - headLen * Math.cos(angle - spread),
    endY - headLen * Math.sin(angle - spread)
  );
  ctx.lineTo(
    endX - headLen * Math.cos(angle + spread),
    endY - headLen * Math.sin(angle + spread)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const PamfletGenerator: React.FC<PamfletGeneratorProps> = ({
  records,
  initialDate,
  onSavedToMenuHarian,
  onShowToast,
}) => {
  const todayStr = getLocalDateInputValue();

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

  // Pamphlet content state
  const [subjudulSppg, setSubjudulSppg] = useState<string>('SPPG Temenggungan');
  const [slots, setSlots] = useState<OmprengSlotData[]>(() =>
    SLOT_DEFINITIONS.map((d) => ({ ...d, nama: '', harga: '' }))
  );
  const [dayMenuItems, setDayMenuItems] = useState<MenuHarianHargaItem[]>([]);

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
  const [hargaPaketBesar, setHargaPaketBesar] = useState<string>('10000');
  const [hargaPaketKecil, setHargaPaketKecil] = useState<string>('8000');

  // Photo & background cleanup state
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoFileName, setPhotoFileName] = useState<string>('');
  const [loadedPhotoImg, setLoadedPhotoImg] = useState<HTMLImageElement | null>(null);
  const [bgnLogoImg, setBgnLogoImg] = useState<HTMLImageElement | null>(null);
  const [cleanBackground, setCleanBackground] = useState<boolean>(true);
  const [bgThreshold, setBgThreshold] = useState<number>(220);
  const [zoom, setZoom] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState<boolean>(false);
  const [showSlotMapper, setShowSlotMapper] = useState<boolean>(true);
  const [showGiziEditor, setShowGiziEditor] = useState<boolean>(false);
  const [isSavingToDb, setIsSavingToDb] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const dragPointerRef = useRef<{
    startX: number;
    startY: number;
    initOffX: number;
    initOffY: number;
  } | null>(null);

  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (onShowToast) {
      onShowToast(msg, type);
    }
  };

  // Load official Badan Gizi Nasional logo from /public once
  useEffect(() => {
    let active = true;
    loadImageElement('/badan_gizi_logo.png')
      .catch(() => loadImageElement('/badan-gizi-nasional-seeklogo.png'))
      .then((img) => {
        if (active) setBgnLogoImg(img);
      })
      .catch(() => {
        // Fallback vector emblem drawn if local asset missing
      });
    return () => {
      active = false;
    };
  }, []);

  const syncFieldsFromDate = (date: string, rec?: MenuHarianRecord) => {
    setSubjudulSppg(derivePamfletSppgSubtitle(rec?.namaSppg));

    const { slots: autoSlots, sourceItems } = buildAutoSlotsFromMenu(rec, date);
    setSlots(autoSlots);
    setDayMenuItems(sourceItems);

    const gizi = extractGiziStringsForDate(rec, date);
    setGiziBesar(gizi.besar);
    setGiziKecil(gizi.kecil);

    const itemsBesar = rec ? normalizeHargaItems(rec.itemsPorsiBesar) : [];
    const itemsKecil = rec ? normalizeHargaItems(rec.itemsPorsiKecil) : [];
    const totalBesar =
      (itemsBesar.length > 0 ? sumHargaItems(itemsBesar) : Number(rec?.totalHargaBesar) || 0) ||
      10000;
    const totalKecil =
      (itemsKecil.length > 0 ? sumHargaItems(itemsKecil) : Number(rec?.totalHargaKecil) || 0) ||
      8000;
    setHargaPaketBesar(String(Math.round(totalBesar)));
    setHargaPaketKecil(String(Math.round(totalKecil)));
  };

  useEffect(() => {
    syncFieldsFromDate(selectedDate, selectedRecord);
  }, [selectedDate, selectedRecord]);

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

  const cutoutTrayCanvas = useMemo(() => {
    if (!loadedPhotoImg) return null;
    return buildTrayCutoutCanvas(loadedPhotoImg, cleanBackground, bgThreshold);
  }, [loadedPhotoImg, cleanBackground, bgThreshold]);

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
      notify(`Foto "${file.name}" berhasil dimuat ke template resmi BGN!`, 'success');
    } catch {
      notify('Gagal membaca file foto ompreng.', 'error');
    }
  };

  const handleAssignItemToSlot = (slotKey: OmprengSlotKey, itemName: string) => {
    const matched = dayMenuItems.find((it) => it.nama === itemName);
    setSlots((prev) =>
      prev.map((s) =>
        s.key === slotKey
          ? {
              ...s,
              nama: itemName,
              harga: matched && matched.harga > 0 ? String(matched.harga) : s.harga,
            }
          : s
      )
    );
  };

  // Render exact 1080 x 1350 Official BGN SPPG Temenggungan Pamphlet
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1350;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    // 1. Clean White Background (#FFFFFF)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Subtle cream traditional batik ornament motif at bottom half (opacity 0.08)
    drawBottomBatikMotif(ctx, W, 720, 1235);

    // 2. HEADER ATAS (Terpusat)
    // Top Lockup: BGN Logo + "BADAN / GIZI / NASIONAL"
    const lockupY = 66;
    const logoSize = 68;
    const lockupTextWidth = 148;
    const lockupTotalW = logoSize + 14 + lockupTextWidth;
    const logoX = (W - lockupTotalW) / 2;

    if (bgnLogoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(logoX + logoSize / 2, lockupY, logoSize / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(bgnLogoImg, logoX, lockupY - logoSize / 2, logoSize, logoSize);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = NAVY;
      ctx.beginPath();
      ctx.arc(logoX + logoSize / 2, lockupY, logoSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FBBF24';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 20px ${FONT_STACK}`;
      ctx.fillText('BGN', logoX + logoSize / 2, lockupY);
      ctx.restore();
    }

    ctx.fillStyle = NAVY;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 18px ${FONT_STACK}`;
    const bgnTextX = logoX + logoSize + 14;
    ctx.fillText('BADAN', bgnTextX, lockupY - 19);
    ctx.fillText('GIZI', bgnTextX, lockupY);
    ctx.fillText('NASIONAL', bgnTextX, lockupY + 19);

    // Main 2-line Headline: Menu Makan / Bergizi Gratis
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = NAVY;
    ctx.font = `800 66px ${FONT_STACK}`;
    ctx.fillText('Menu Makan', W / 2, 166);
    ctx.fillText('Bergizi Gratis', W / 2, 236);

    // Subtitle Nama SPPG
    ctx.fillStyle = NAVY;
    ctx.font = `700 27px ${FONT_STACK}`;
    ctx.fillText(
      fitSingleLineText(ctx, subjudulSppg.trim() || 'SPPG Temenggungan', W - 120),
      W / 2,
      296
    );

    // Date Pill (White pill with 2.5px black border)
    const badgeText = formattedTanggalBadge || '-';
    ctx.font = `700 24px ${FONT_STACK}`;
    const badgeW = Math.min(W - 160, Math.max(320, ctx.measureText(badgeText).width + 82));
    const badgeH = 48;
    const badgeX = (W - badgeW) / 2;
    const badgeY = 330;

    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
    ctx.fill();

    ctx.strokeStyle = DARK_INK;
    ctx.lineWidth = 2.5;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
    ctx.stroke();

    ctx.fillStyle = DARK_INK;
    ctx.fillText(fitSingleLineText(ctx, badgeText, badgeW - 36), W / 2, badgeY + badgeH / 2 + 1);

    // 3. AREA TENGAH — FOTO OMPRENG TERBUKA + 5 PANAH MELENGKUNG OTOMATIS
    const trayBoxW = 540;
    const trayBoxH = 350;
    const trayBoxX = (W - trayBoxW) / 2;
    const trayBoxY = 496;

    if (cutoutTrayCanvas) {
      ctx.save();
      if (!cleanBackground) {
        drawRoundedRectPath(ctx, trayBoxX, trayBoxY, trayBoxW, trayBoxH, 28);
        ctx.clip();
      } else {
        // Gentle bounding clip so zoomed tray doesn't overlap text zones
        drawRoundedRectPath(ctx, trayBoxX - 30, trayBoxY - 24, trayBoxW + 60, trayBoxH + 48, 28);
        ctx.clip();
      }

      const srcW = cutoutTrayCanvas.width || 1;
      const srcH = cutoutTrayCanvas.height || 1;
      const baseScale = Math.min(trayBoxW / srcW, trayBoxH / srcH);
      const effectiveScale = baseScale * zoom;
      const drawW = srcW * effectiveScale;
      const drawH = srcH * effectiveScale;
      const drawX = trayBoxX + (trayBoxW - drawW) / 2 + offsetX * 1.6;
      const drawY = trayBoxY + (trayBoxH - drawH) / 2 + offsetY * 1.6;

      if (cleanBackground) {
        ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 10;
      }
      ctx.drawImage(cutoutTrayCanvas, drawX, drawY, drawW, drawH);
      ctx.restore();

      if (!cleanBackground) {
        ctx.save();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 3;
        drawRoundedRectPath(ctx, trayBoxX, trayBoxY, trayBoxW, trayBoxH, 28);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Clean schematic 5-sekat stainless ompreng illustration guide before photo upload
      ctx.save();
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 3;
      drawRoundedRectPath(ctx, trayBoxX + 20, trayBoxY + 18, trayBoxW - 40, trayBoxH - 36, 36);
      ctx.fill();
      ctx.stroke();

      // Draw 5 clean dashed tray compartments matching arrow targets
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      const innerX = trayBoxX + 40;
      const innerY = trayBoxY + 36;
      const innerW = trayBoxW - 80;
      const innerH = trayBoxH - 72;
      const topH = Math.round(innerH * 0.44);
      const botH = innerH - topH - 14;
      const topW = (innerW - 28) / 3;
      const botW = (innerW - 14) / 2;

      // 3 top compartments
      for (let i = 0; i < 3; i += 1) {
        drawRoundedRectPath(ctx, innerX + i * (topW + 14), innerY, topW, topH, 16);
        ctx.stroke();
      }
      // 2 bottom compartments
      for (let i = 0; i < 2; i += 1) {
        drawRoundedRectPath(ctx, innerX + i * (botW + 14), innerY + topH + 14, botW, botH, 18);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.font = `700 20px ${FONT_STACK}`;
      ctx.fillText('Unggah 1 Foto Ompreng 5 Sekat', W / 2, trayBoxY + trayBoxH / 2 - 6);
      ctx.font = `500 15px ${FONT_STACK}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText('Sesuaikan posisi X/Y & Zoom agar pas dengan 5 panah', W / 2, trayBoxY + trayBoxH / 2 + 22);
      ctx.restore();
    }

    // Helper to draw a callout label (Name + Price in parentheses) and return anchor point
    const drawCalloutLabel = (
      slot: OmprengSlotData,
      centerX: number,
      topY: number,
      maxWidth: number
    ): { bottomY: number } => {
      const displayName = slot.nama.trim() || '-';
      const priceNum = Math.max(0, Math.round(Number(String(slot.harga).replace(/[^\d]/g, '')) || 0));
      const hasPrice = slot.harga.trim() !== '' || priceNum > 0;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = NAVY;
      ctx.font = `800 22px ${FONT_STACK}`;
      const lines = wrapTextLines(ctx, displayName, maxWidth, 3);
      const lineHeight = 27;
      let curY = topY;

      lines.forEach((line) => {
        ctx.fillText(line, centerX, curY);
        curY += lineHeight;
      });

      if (hasPrice) {
        ctx.fillStyle = DARK_INK;
        ctx.font = `700 20px ${FONT_STACK}`;
        ctx.fillText(`(Rp. ${formatRibuanId(priceNum)})`, centerX, curY + 1);
        curY += 24;
      }

      return { bottomY: curY };
    };

    const slotByKey = new Map<OmprengSlotKey, OmprengSlotData>(slots.map((s) => [s.key, s]));

    // Sekat 1: Kiri Atas (Lauk Nabati)
    const s1 = slotByKey.get('topLeft')!;
    const s1Pos = drawCalloutLabel(s1, 148, 422, 236);
    drawCurvedArrow(ctx, 178, Math.min(510, s1Pos.bottomY + 8), 212, 558, 368, 574);

    // Sekat 2: Tengah Atas (Lauk Hewani)
    const s2 = slotByKey.get('topCenter')!;
    const s2Pos = drawCalloutLabel(s2, 540, 412, 340);
    drawCurvedArrow(ctx, 540, Math.min(488, s2Pos.bottomY + 6), 564, 520, 542, 558);

    // Sekat 3: Kanan Atas (Sayur)
    const s3 = slotByKey.get('topRight')!;
    const s3Pos = drawCalloutLabel(s3, 932, 418, 250);
    drawCurvedArrow(ctx, 902, Math.min(520, s3Pos.bottomY + 8), 864, 560, 714, 574);

    // Sekat 4: Kiri Bawah (Buah)
    const s4 = slotByKey.get('bottomLeft')!;
    drawCalloutLabel(s4, 148, 796, 236);
    drawCurvedArrow(ctx, 198, 774, 254, 740, 396, 738);

    // Sekat 5: Kanan Bawah (Karbohidrat/Nasi)
    const s5 = slotByKey.get('bottomRight')!;
    drawCalloutLabel(s5, 932, 796, 236);
    drawCurvedArrow(ctx, 882, 774, 826, 740, 684, 738);

    // 4. BAGIAN BAWAH — KAPSUL "Analisis Gizi" & PERBANDINGAN 2 KOLOM
    const giziPillText = 'Analisis Gizi';
    ctx.font = `800 25px ${FONT_STACK}`;
    const giziPillW = 248;
    const giziPillH = 48;
    const giziPillX = (W - giziPillW) / 2;
    const giziPillY = 902;

    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, giziPillX, giziPillY, giziPillW, giziPillH, giziPillH / 2);
    ctx.fill();

    ctx.strokeStyle = DARK_INK;
    ctx.lineWidth = 2.5;
    drawRoundedRectPath(ctx, giziPillX, giziPillY, giziPillW, giziPillH, giziPillH / 2);
    ctx.stroke();

    ctx.fillStyle = NAVY;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(giziPillText, W / 2, giziPillY + giziPillH / 2 + 1);

    // 2-Column Nutrition Comparison
    const drawGiziColumn = (
      colLeftX: number,
      colRightX: number,
      metrics: GiziMetricSet,
      legendLabel: string,
      dotColor: string
    ) => {
      const rows: Array<{ label: string; value: string; unit: string }> = [
        { label: 'Energi', value: formatGiziComma(metrics.energi), unit: 'kkal' },
        { label: 'Protein', value: formatGiziComma(metrics.protein), unit: 'g' },
        { label: 'Lemak', value: formatGiziComma(metrics.lemak), unit: 'g' },
        { label: 'Karbohidrat', value: formatGiziComma(metrics.karbo), unit: 'g' },
        { label: 'Serat', value: formatGiziComma(metrics.serat), unit: 'g' },
      ];

      let ry = 986;
      const rowStep = 36;
      rows.forEach((r) => {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = DARK_INK;
        ctx.font = `600 23px ${FONT_STACK}`;
        ctx.fillText(r.label, colLeftX, ry);

        ctx.textAlign = 'right';
        ctx.fillStyle = DARK_INK;
        ctx.font = `800 23px ${FONT_STACK}`;
        ctx.fillText(`${r.value} ${r.unit}`, colRightX, ry);
        ry += rowStep;
      });

      // Legend indicator dot + bold label below column
      const legendY = 1186;
      const centerColX = (colLeftX + colRightX) / 2;
      ctx.font = `800 24px ${FONT_STACK}`;
      const labelW = ctx.measureText(legendLabel).width;
      const dotR = 11;
      const groupW = dotR * 2 + 12 + labelW;
      const dotCx = centerColX - groupW / 2 + dotR;

      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(dotCx, legendY, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = NAVY;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(legendLabel, dotCx + dotR + 12, legendY + 1);
    };

    // Subtle hairline center separator between Porsi Besar & Porsi Kecil
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2, 976);
    ctx.lineTo(W / 2, 1196);
    ctx.stroke();

    drawGiziColumn(104, 480, giziBesar, 'Porsi Besar', GOLD_BROWN);
    drawGiziColumn(600, 976, giziKecil, 'Porsi Kecil', NAVY);

    // 5. FOOTER BAR BAWAH (Pita Cokelat Keemasan #8B6F4E)
    const footerY = 1236;
    const footerH = H - footerY;
    ctx.fillStyle = GOLD_BROWN;
    ctx.fillRect(0, footerY, W, footerH);

    // Subtle dark hairline top edge of footer
    ctx.fillStyle = 'rgba(11, 30, 89, 0.25)';
    ctx.fillRect(0, footerY, W, 3);

    // Left notices
    ctx.fillStyle = NAVY;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `800 21px ${FONT_STACK}`;
    ctx.fillText('Batas Konsumsi Maksimal 2 Jam Setelah Diterima', 54, footerY + 40);
    ctx.fillText('Dilarang Membawa Pulang Paket MBG', 54, footerY + 76);

    // Right price totals
    const besarFooterVal = Math.max(
      0,
      Math.round(Number(String(hargaPaketBesar).replace(/[^\d]/g, '')) || 0)
    );
    const kecilFooterVal = Math.max(
      0,
      Math.round(Number(String(hargaPaketKecil).replace(/[^\d]/g, '')) || 0)
    );

    ctx.textAlign = 'right';
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText(`PORSI BESAR: RP${formatRibuanId(besarFooterVal)}`, W - 54, footerY + 40);
    ctx.fillText(`PORSI KECIL: RP${formatRibuanId(kecilFooterVal)}`, W - 54, footerY + 76);
  }, [
    bgnLogoImg,
    subjudulSppg,
    formattedTanggalBadge,
    cutoutTrayCanvas,
    cleanBackground,
    zoom,
    offsetX,
    offsetY,
    slots,
    giziBesar,
    giziKecil,
    hargaPaketBesar,
    hargaPaketKecil,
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
      const blob = await exportCanvasBlob(0.95);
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
      const blob = await exportCanvasBlob(0.93);
      const filename = `pamflet-menu-${selectedDate || 'harian'}.jpg`;
      const file = new File([blob], filename, { type: 'image/jpeg' });

      const activeItems = slots.filter((s) => s.nama.trim().length > 0);
      const caption = [
        `*MENU MAKAN BERGIZI GRATIS*`,
        `${subjudulSppg} — ${formattedTanggalBadge}`,
        '',
        ...activeItems.map((it, idx) => {
          const h = Math.max(0, Math.round(Number(String(it.harga).replace(/[^\d]/g, '')) || 0));
          return `${idx + 1}. ${it.nama}${h > 0 ? ` (Rp. ${formatRibuanId(h)})` : ''}`;
        }),
        '',
        `*Analisis Gizi Porsi Besar:* Energi ${formatGiziComma(giziBesar.energi)} kkal | Protein ${formatGiziComma(giziBesar.protein)} g | Lemak ${formatGiziComma(giziBesar.lemak)} g | Karbohidrat ${formatGiziComma(giziBesar.karbo)} g | Serat ${formatGiziComma(giziBesar.serat)} g`,
        `*Analisis Gizi Porsi Kecil:* Energi ${formatGiziComma(giziKecil.energi)} kkal | Protein ${formatGiziComma(giziKecil.protein)} g | Lemak ${formatGiziComma(giziKecil.lemak)} g | Karbohidrat ${formatGiziComma(giziKecil.karbo)} g | Serat ${formatGiziComma(giziKecil.serat)} g`,
      ].join('\n');

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `Menu Makan Bergizi Gratis - ${formattedTanggalBadge}`,
          text: caption,
        });
        notify('Pamflet berhasil dibagikan!', 'success');
        return;
      }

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
        'Gambar pamflet telah diunduh & teks ringkasan disalin ke clipboard — siap dibagikan ke WhatsApp!',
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
      const outCanvas = document.createElement('canvas');
      outCanvas.width = 864;
      outCanvas.height = 1080;
      const octx = outCanvas.getContext('2d');
      if (!octx) throw new Error('Gagal menyiapkan gambar pamflet.');
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      octx.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);

      let dataUrl = outCanvas.toDataURL('image/jpeg', 0.84);
      if (dataUrl.length > 1_400_000) {
        dataUrl = outCanvas.toDataURL('image/jpeg', 0.72);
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

      const slotItems: MenuHarianHargaItem[] = slots
        .filter((s) => s.nama.trim().length > 0)
        .map((s) => ({
          nama: s.nama.trim(),
          harga: Math.max(0, Math.round(Number(String(s.harga).replace(/[^\d]/g, '')) || 0)),
        }));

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
            namaMenu: slotItems.map((i) => i.nama).join(', ') || 'Menu Makan Bergizi Gratis',
            namaSppg: DEFAULT_MENU_HARIAN_IDENTITY.namaSppg,
            yayasan: DEFAULT_MENU_HARIAN_IDENTITY.yayasan,
            itemsPorsiBesar: slotItems,
            itemsPorsiKecil: slotItems,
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
          `Pamflet resmi (${sizeKb} KB) berhasil disimpan ke Menu Harian (${formattedTanggalBadge})!`,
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
        {/* LEFT COLUMN: Date Picker, Photo Upload, Background Cleanup & 5-Slot Ompreng Mapping */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. Pilih Tanggal Menu Harian */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#0B1E59] dark:text-blue-400" />
                  <span>1. Pilih Tanggal Menu Harian</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Otomatis menarik 5 item menu, harga satuan, total paket &amp; gizi Porsi Besar/Kecil
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className="px-3 py-1.5 rounded-xl bg-[#0B1E59] hover:bg-blue-900 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
              >
                Hari Ini
              </button>
            </div>

            {sortedRecords.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Pilih Data Menu Harian Tersimpan ({sortedRecords.length})
                </label>
                <select
                  value={sortedRecords.some((r) => r.tanggalOperasional === selectedDate) ? selectedDate : ''}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                  Tanggal Menu
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  syncFieldsFromDate(selectedDate, selectedRecord);
                  notify('Data menu, harga & gizi ditarik ulang dari Menu Harian.', 'info');
                }}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tarik Ulang Data</span>
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Subjudul SPPG pada Pamflet
              </label>
              <input
                type="text"
                value={subjudulSppg}
                onChange={(e) => setSubjudulSppg(e.target.value)}
                placeholder="SPPG Temenggungan"
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* 2. Upload Foto Ompreng Terbuka + Auto Clean Latar + Pan & Zoom */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#0B1E59] dark:text-blue-400" />
                <span>2. Upload Foto Ompreng 5 Sekat</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Unggah foto ompreng terbuka, lalu sejajarkan agar 5 sekat tepat dengan ujung panah
              </p>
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
              className={`border-2 border-dashed rounded-2xl p-4 text-center transition-all space-y-2.5 ${
                isDraggingPhoto
                  ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30'
              }`}
            >
              <div className="w-11 h-11 rounded-2xl bg-[#0B1E59]/10 dark:bg-blue-950/80 text-[#0B1E59] dark:text-blue-300 flex items-center justify-center mx-auto">
                <Upload className="w-5 h-5" />
              </div>

              <div className="space-y-0.5">
                <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate px-2">
                  {photoDataUrl
                    ? `Foto Aktif: ${photoFileName || 'Foto Ompreng'}`
                    : 'Seret foto ompreng ke sini atau pilih kamera/galeri'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Disarankan foto tampak atas (top-down) berlatar terang/putih
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B1E59] hover:bg-blue-900 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Kamera HP</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Pilih Galeri</span>
                </button>
              </div>

              {selectedRecord?.fotoMenuUrl &&
                isSafeImageSrc(selectedRecord.fotoMenuUrl) &&
                photoDataUrl !== selectedRecord.fotoMenuUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(selectedRecord.fotoMenuUrl || '');
                      setPhotoFileName(selectedRecord.fotoFileName || 'foto-tersimpan.jpg');
                      setZoom(1);
                      setOffsetX(0);
                      setOffsetY(0);
                    }}
                    className="text-[11px] font-bold text-[#0B1E59] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Gunakan Foto Menu Tersimpan Tanggal Ini
                  </button>
                )}
            </div>

            {photoDataUrl && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCleanBackground((prev) => !prev)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                      cleanBackground
                        ? 'bg-[#0B1E59] text-white border-[#0B1E59]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{cleanBackground ? 'Latar Putih Bersih: AKTIF' : 'Mode Bingkai Kotak'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setOffsetX(0);
                        setOffsetY(0);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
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
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-600 dark:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>

                {cleanBackground && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="w-28 font-bold text-slate-600 dark:text-slate-300 shrink-0">
                      Bersih Tepi ({bgThreshold})
                    </span>
                    <input
                      type="range"
                      min="175"
                      max="248"
                      step="1"
                      value={bgThreshold}
                      onChange={(e) => setBgThreshold(Number(e.target.value))}
                      className="flex-1 accent-[#0B1E59] cursor-pointer"
                    />
                  </div>
                )}

                <div className="space-y-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <ZoomOut className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="w-20 font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      Zoom ({zoom.toFixed(2)}x)
                    </span>
                    <input
                      type="range"
                      min="0.65"
                      max="1.9"
                      step="0.05"
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="flex-1 accent-[#0B1E59] cursor-pointer"
                    />
                    <ZoomIn className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>

                  <div className="flex items-center gap-2">
                    <Move className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="w-20 font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      Geser X ({offsetX})
                    </span>
                    <input
                      type="range"
                      min="-120"
                      max="120"
                      step="2"
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                      className="flex-1 accent-[#0B1E59] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Move className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="w-20 font-bold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      Geser Y ({offsetY})
                    </span>
                    <input
                      type="range"
                      min="-120"
                      max="120"
                      step="2"
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                      className="flex-1 accent-[#0B1E59] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Pemetaan 5 Sekat Ompreng (Dropdown Tukar Posisi & Edit Cepat) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
            <button
              type="button"
              onClick={() => setShowSlotMapper((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-[#8B6F4E]" />
                  <span>3. Pemetaan 5 Sekat Panah Ompreng</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Tukar posisi item antar sekat atau ubah teks &amp; harga satuan
                </p>
              </div>
              <span className="text-xs font-bold text-[#0B1E59] dark:text-blue-400 shrink-0">
                {showSlotMapper ? 'Tutup' : 'Buka'}
              </span>
            </button>

            {showSlotMapper && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                {slots.map((slot) => (
                  <div
                    key={slot.key}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold text-[#0B1E59] dark:text-blue-300">
                        {slot.label}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {slot.kategoriHint}
                      </span>
                    </div>

                    {dayMenuItems.length > 0 && (
                      <select
                        value={dayMenuItems.some((it) => it.nama === slot.nama) ? slot.nama : ''}
                        onChange={(e) => {
                          if (e.target.value) handleAssignItemToSlot(slot.key, e.target.value);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                      >
                        <option value="">-- Pilih / Tukar Item dari Menu Harian --</option>
                        {dayMenuItems.map((it, idx) => (
                          <option key={`${slot.key}-opt-${idx}`} value={it.nama}>
                            {it.nama} {it.harga > 0 ? `(Rp. ${formatRibuanId(it.harga)})` : ''}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={slot.nama}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSlots((prev) =>
                            prev.map((s) => (s.key === slot.key ? { ...s, nama: val } : s))
                          );
                        }}
                        placeholder="Nama menu..."
                        className="col-span-8 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                      />
                      <div className="col-span-4 relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={slot.harga}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^\d]/g, '');
                            setSlots((prev) =>
                              prev.map((s) => (s.key === slot.key ? { ...s, harga: val } : s))
                            );
                          }}
                          placeholder="0"
                          className="w-full pl-7 pr-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Edit Cepat Analisis Gizi & Harga Paket Footer */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-3">
            <button
              type="button"
              onClick={() => setShowGiziEditor((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#0B1E59] dark:text-blue-400" />
                  <span>4. Edit Cepat Gizi &amp; Harga Paket Footer</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Sesuaikan nilai gizi 2 kolom atau nominal RP di pita bawah
                </p>
              </div>
              <span className="text-xs font-bold text-[#0B1E59] dark:text-blue-400 shrink-0">
                {showGiziEditor ? 'Tutup' : 'Buka'}
              </span>
            </button>

            {showGiziEditor && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Footer PORSI BESAR (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={hargaPaketBesar}
                      onChange={(e) => setHargaPaketBesar(e.target.value.replace(/[^\d]/g, ''))}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Footer PORSI KECIL (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={hargaPaketKecil}
                      onChange={(e) => setHargaPaketKecil(e.target.value.replace(/[^\d]/g, ''))}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-[#8B6F4E] flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Kolom Kiri — Porsi Besar</span>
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

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-[#0B1E59] dark:text-blue-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5" />
                    <span>Kolom Kanan — Porsi Kecil</span>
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

        {/* RIGHT COLUMN: Live Preview Pamflet Resmi BGN (1080 x 1350) + 3 Action Buttons */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0B1E59] dark:text-blue-400" />
                  <span>Live Preview Pamflet Resmi BGN (1080 × 1350 px)</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {photoDataUrl
                    ? 'Seret foto ompreng langsung di pratinjau untuk meluruskan 5 sekat dengan ujung panah'
                    : 'Format resmi Badan Gizi Nasional siap unduh HD & bagikan ke WhatsApp'}
                </p>
              </div>
            </div>

            <div className="flex justify-center bg-slate-100/80 dark:bg-slate-950/60 rounded-2xl p-3 sm:p-5 border border-slate-200/80 dark:border-slate-800">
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
                    Math.max(-120, Math.min(120, Math.round(dragPointerRef.current.initOffX + dx * 0.6)))
                  );
                  setOffsetY(
                    Math.max(-120, Math.min(120, Math.round(dragPointerRef.current.initOffY + dy * 0.6)))
                  );
                }}
                onPointerUp={() => {
                  dragPointerRef.current = null;
                }}
                onPointerCancel={() => {
                  dragPointerRef.current = null;
                }}
                className={`w-full max-w-[490px] h-auto rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 select-none ${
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
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0B1E59] hover:bg-blue-900 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Download Pamflet (JPG HD)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShareWhatsapp()}
                disabled={isExporting}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>Bagikan ke WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveToMenuHarian()}
                disabled={isSavingToDb}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#8B6F4E] hover:bg-[#7A6042] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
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
