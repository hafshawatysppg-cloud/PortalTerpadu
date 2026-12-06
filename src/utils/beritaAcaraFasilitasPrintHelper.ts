import jsPDF from 'jspdf';
import {
  buildMasterKopHtml,
  drawMasterKopResmiPdf,
  loadImageAsPngDataUrl,
  resolveLetterheadLogoUrl,
  resolveMasterDocumentTemplateConfig,
  terbilang,
  waitForIframeAndPrint,
  REPEATING_KOP_PRINT_CSS,
  wrapPrintBodyWithRepeatingKop
} from './akuntanDocGenerator';
import {
  formatTanggalIndoLong,
  getRomanMonthFromDate,
  getYearFromDate,
  padNomorUrutSurat
} from './slipGajiPrintHelper';
import { MasterDocumentTemplateConfig } from '../types/documentTemplate';

export interface BeritaAcaraFasilitasPeriodeData {
  fasilitasId: string;
  nomorUrut: number | string;
  digitLength?: number;
  kodeJenis: string;
  kodeInstansi: string;
  tanggalCetak: string;
  startDate: string;
  endDate: string;
  namaFasilitas: string;
  lokasi: string;
  pemilikPenyedia: string;
  pihakPertama: string;
  pihakKedua: string;
  fasilitasRincian: string[];
  status: string;
  jumlahHari: number;
  totalSasaran: number;
  tarifPerPm: number;
  totalInsentif: number;
  pengawasKeuangan: string;
  kepalaSppg: string;
  // Optional fields synced from Master Divisi & Master Template
  pihakPertamaJabatan?: string;
  pihakPertamaJabatanTtd?: string;
  pihakPertamaInstansi?: string;
  pihakPertamaAlamat?: string;
  pihakKeduaJabatan?: string;
  pihakKeduaJabatanTtd?: string;
  pihakKeduaInstansi?: string;
  pihakKeduaAlamat?: string;
  tempatLokasi?: string;
  tempatTtd?: string;
}

const HARI_INDO = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jum’at', 'Sabtu'];

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getHariIndoFromDate(dateStr: string): string {
  const clean = String(dateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const d = parseInt(match[3], 10);
    if (y && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const dt = new Date(Date.UTC(y, m - 1, d));
      return HARI_INDO[dt.getUTCDay()] || 'Jum’at';
    }
  }
  const now = new Date();
  return HARI_INDO[now.getDay()] || 'Jum’at';
}

function smartTitleCaseSppg(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return 'SPPG Probolinggo Krejengan Temenggungan';
  const keepUpper = new Set(['SPPG', 'BGN', 'RI', 'MBG', 'RT/RW', 'RW', 'RT']);
  return clean
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (keepUpper.has(upper)) return upper;
      if (word === word.toUpperCase() && word.length > 1) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word;
    })
    .join(' ');
}

export function resolveBastTempatLokasi(config?: MasterDocumentTemplateConfig): string {
  const rawSppg = String(config?.profile?.namaSppg || '').trim();
  if (!rawSppg) return 'SPPG Probolinggo Krejengan Temenggungan';
  return smartTitleCaseSppg(rawSppg);
}

export function resolveBastPihakPertamaInstansi(config?: MasterDocumentTemplateConfig): string {
  const desa = String(config?.profile?.desa || '').trim();
  if (!desa || desa.toLowerCase() === 'temenggungan') {
    return 'SPPG Temenggungan 001 Hafshawaty';
  }
  return `SPPG ${desa} 001`;
}

export function resolveBastPihakPertamaAlamat(config?: MasterDocumentTemplateConfig): string {
  const p = config?.profile;
  if (!p) return 'Dusun Krajan RT/RW 003/004 Desa Temenggungan Kec. Krejengan';
  const parts: string[] = [];
  if (p.alamat) parts.push(p.alamat.trim());
  if (p.rtRw) parts.push(`RT/RW ${p.rtRw.trim()}`);
  if (p.desa) parts.push(`Desa ${p.desa.trim()}`);
  if (p.kecamatan) parts.push(`Kec. ${p.kecamatan.trim()}`);
  return parts.length > 0
    ? parts.join(' ')
    : 'Dusun Krajan RT/RW 003/004 Desa Temenggungan Kec. Krejengan';
}

export function resolveBastTempatTtd(config?: MasterDocumentTemplateConfig): string {
  const desa = String(config?.profile?.desa || '').trim();
  if (desa) return desa;
  const kab = String(config?.profile?.kabupaten || '')
    .replace(/^Kab\.?\s*/i, '')
    .trim();
  return kab || 'Temenggungan';
}

export function resolveBastPihakKeduaInstansi(data: BeritaAcaraFasilitasPeriodeData): string {
  if (data.pihakKeduaInstansi && data.pihakKeduaInstansi.trim()) {
    return data.pihakKeduaInstansi.trim();
  }
  const raw = String(data.pemilikPenyedia || '').trim();
  if (!raw || raw === 'Yayasan Hafshawaty Zainul Hasan') {
    return 'Yayasan Hafshawaty';
  }
  return raw;
}

export function resolveBastPihakKeduaAlamat(data: BeritaAcaraFasilitasPeriodeData): string {
  if (data.pihakKeduaAlamat && data.pihakKeduaAlamat.trim()) {
    return data.pihakKeduaAlamat.trim();
  }
  const raw = String(data.lokasi || '').trim();
  if (!raw || raw === 'Kompleks Pesantren Zainul Hasan Genggong') {
    return 'Jl. Raya Condong Area Pendidikan Hafshawaty';
  }
  return raw;
}

export function formatNomorBeritaAcaraFasilitas(
  nomorUrut: number | string,
  kodeJenis: string = 'BAST.FAS',
  kodeInstansi: string = 'SPPG-TMG',
  tanggalStr: string,
  digitLength: number = 3
): string {
  const paddedSeq = padNomorUrutSurat(nomorUrut, digitLength);
  const cleanJenis = String(kodeJenis || 'BAST.FAS').trim().toUpperCase() || 'BAST.FAS';
  const cleanInstansi = String(kodeInstansi || 'SPPG-TMG').trim().toUpperCase() || 'SPPG-TMG';
  const romanMonth = getRomanMonthFromDate(tanggalStr);
  const yearStr = getYearFromDate(tanggalStr);
  return `${paddedSeq}/${cleanJenis}/${cleanInstansi}/${romanMonth}/${yearStr}`;
}

export function formatTerbilangFasilitas(amount: number): string {
  const rounded = Math.round(Math.max(0, Number(amount || 0)));
  if (rounded === 0) return 'Nol Rupiah';
  const words = terbilang(rounded).replace(/\s+/g, ' ').trim();
  return words ? `${words} Rupiah` : 'Nol Rupiah';
}

export function formatRupiahBastFasilitas(amount: number): string {
  return `Rp. ${Math.round(Math.max(0, Number(amount || 0))).toLocaleString('id-ID')}`;
}

export function getBastFasilitasDocTitleLines(): { line1: string; line2: string } {
  return {
    line1: 'BERITA ACARA',
    line2: 'PENYERAHAN DANA INSENTIF PENANGGUNGJAWAB LEMBAGA'
  };
}

export function getBastFasilitasDocTitle(): string {
  return 'BERITA ACARA PENYERAHAN DANA INSENTIF PENANGGUNGJAWAB LEMBAGA';
}

export function getBastFasilitasIntroText(
  tanggalCetak: string,
  tempatLokasi: string = 'SPPG Probolinggo Krejengan Temenggungan'
): string {
  const hariIndo = getHariIndoFromDate(tanggalCetak);
  const tanggalIndo = formatTanggalIndoLong(tanggalCetak);
  return `Pada hari ini, ${hariIndo} tanggal ${tanggalIndo} bertempat di ${tempatLokasi}, kami yang bertanda tangan di bawah ini:`;
}

export function getBastFasilitasClosingText(): string {
  return 'Dana tersebut diberikan sebagai bentuk dukungan atas pelaksanaan tugas dan tanggung jawab PIC dalam mengelola program Makan Bergizi Gratis (MBG) di lingkungan Sekolah.';
}

const BAST_FASILITAS_PRINT_CSS = `
  @page {
    size: A4 portrait;
    margin: 15mm 18mm 15mm 18mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #000000;
    font-family: 'Times New Roman', Times, serif;
    font-size: 11.5pt;
    line-height: 1.42;
  }
  .slip-sheet {
    width: 100%;
    max-width: 174mm;
    margin: 0 auto;
    color: #000000;
    font-family: 'Times New Roman', Times, serif;
    page-break-after: always;
    break-after: page;
  }
  .slip-sheet:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .doc-header-block {
    text-align: center;
    font-weight: bold;
    margin: 8px 0 18px 0;
    line-height: 1.32;
  }
  .doc-title-line1 {
    font-size: 12pt;
    text-transform: uppercase;
  }
  .doc-title-line2 {
    font-size: 11.5pt;
    text-transform: uppercase;
  }
  .doc-nomor {
    font-size: 11.5pt;
    margin-top: 1px;
  }
  .basmalah {
    font-style: italic;
    font-size: 11.5pt;
    margin: 0 0 2px 0;
  }
  .doc-intro {
    text-align: left;
    font-size: 11.5pt;
    line-height: 1.42;
    margin: 0 0 14px 0;
  }
  .party-heading {
    font-weight: bold;
    font-size: 11.5pt;
    margin: 0 0 6px 0;
  }
  .party-table {
    width: calc(100% - 28px);
    margin: 0 0 14px 28px;
    border-collapse: collapse;
    font-size: 11.5pt;
    line-height: 1.38;
  }
  .party-table td {
    padding: 1px 0;
    vertical-align: top;
  }
  .party-label {
    width: 125px;
    white-space: nowrap;
  }
  .party-colon {
    width: 14px;
    text-align: center;
  }
  .doc-statement {
    text-align: left;
    font-size: 11.5pt;
    line-height: 1.42;
    margin: 4px 0 10px 0;
  }
  .rincian-table {
    width: calc(100% - 22px);
    margin: 0 0 14px 22px;
    border-collapse: collapse;
    font-size: 11.5pt;
    line-height: 1.4;
  }
  .rincian-table td {
    padding: 1.5px 0;
    vertical-align: top;
  }
  .rincian-bullet {
    width: 20px;
    text-align: center;
  }
  .rincian-label {
    width: 105px;
    white-space: nowrap;
  }
  .rincian-colon {
    width: 14px;
    text-align: center;
  }
  .doc-closing {
    text-align: left;
    font-size: 11.5pt;
    line-height: 1.42;
    margin: 0 0 22px 0;
  }
  .sig-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5pt;
    line-height: 1.35;
  }
  .sig-col-left {
    width: 58%;
    vertical-align: top;
    text-align: left;
  }
  .sig-col-right {
    width: 42%;
    vertical-align: top;
    text-align: left;
  }
  .sig-space {
    height: 60px;
  }
  .sig-name {
    text-decoration: underline;
  }
  ${REPEATING_KOP_PRINT_CSS}
`;

function renderBeritaAcaraFasilitasSheet(
  data: BeritaAcaraFasilitasPeriodeData,
  kopHtml: string,
  config: MasterDocumentTemplateConfig
): string {
  const nomorLengkap = formatNomorBeritaAcaraFasilitas(
    data.nomorUrut,
    data.kodeJenis,
    data.kodeInstansi,
    data.tanggalCetak,
    data.digitLength
  );
  const titleLines = getBastFasilitasDocTitleLines();
  const tempatLokasi = data.tempatLokasi || resolveBastTempatLokasi(config);
  const introText = getBastFasilitasIntroText(data.tanggalCetak, tempatLokasi);
  const startIndo = formatTanggalIndoLong(data.startDate);
  const endIndo = formatTanggalIndoLong(data.endDate);
  const cetakIndo = formatTanggalIndoLong(data.tanggalCetak);
  const totalInsentifFormatted = formatRupiahBastFasilitas(data.totalInsentif);
  const terbilangText = formatTerbilangFasilitas(data.totalInsentif);

  const pihakPertamaNama = data.pihakPertama || data.kepalaSppg || 'Sri Rohayu, S.Pd';
  const pihakPertamaJabatan = data.pihakPertamaJabatan || 'Kepala SPPG';
  const pihakPertamaJabatanTtd = data.pihakPertamaJabatanTtd || 'Ka. SPPG';
  const pihakPertamaInstansi =
    data.pihakPertamaInstansi || resolveBastPihakPertamaInstansi(config);
  const pihakPertamaAlamat =
    data.pihakPertamaAlamat || resolveBastPihakPertamaAlamat(config);

  const pihakKeduaNama = data.pihakKedua || 'Hayatul Millah, M.M';
  const pihakKeduaJabatan = data.pihakKeduaJabatan || 'Perwakilan Yayasan Hafshawaty';
  const pihakKeduaJabatanTtd = data.pihakKeduaJabatanTtd || 'Perwakilan Yayasan';
  const pihakKeduaInstansi = resolveBastPihakKeduaInstansi(data);
  const pihakKeduaAlamat = resolveBastPihakKeduaAlamat(data);
  const tempatTtd = data.tempatTtd || resolveBastTempatTtd(config);

  return `
    <div class="slip-sheet">
      ${wrapPrintBodyWithRepeatingKop(
        kopHtml,
        `
      <div class="doc-header-block">
        <div class="doc-title-line1">${escapeHtml(titleLines.line1)}</div>
        <div class="doc-title-line2">${escapeHtml(titleLines.line2)}</div>
        <div class="doc-nomor">Nomor : ${escapeHtml(nomorLengkap)}</div>
      </div>

      <p class="basmalah">Bismillahirrahmanirrahiim</p>
      <p class="doc-intro">${escapeHtml(introText)}</p>

      <div class="party-heading">1. Pihak Pertama (Pemberi Dana)</div>
      <table class="party-table">
        <tr>
          <td class="party-label">Nama</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakPertamaNama)}</td>
        </tr>
        <tr>
          <td class="party-label">Jabatan</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakPertamaJabatan)}</td>
        </tr>
        <tr>
          <td class="party-label">Instansi</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakPertamaInstansi)}</td>
        </tr>
        <tr>
          <td class="party-label">Alamat Instansi</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakPertamaAlamat)}</td>
        </tr>
      </table>

      <div class="party-heading">2. Pihak Kedua (Penerima Dana)</div>
      <table class="party-table">
        <tr>
          <td class="party-label">Nama</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakKeduaNama)}</td>
        </tr>
        <tr>
          <td class="party-label">Jabatan</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakKeduaJabatan)}</td>
        </tr>
        <tr>
          <td class="party-label">Instansi</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakKeduaInstansi)}</td>
        </tr>
        <tr>
          <td class="party-label">Alamat Instansi</td>
          <td class="party-colon">:</td>
          <td>${escapeHtml(pihakKeduaAlamat)}</td>
        </tr>
      </table>

      <p class="doc-statement">
        Dengan ini menyatakan bahwa <strong>pihak pertama</strong> telah menyerahkan dana insentif kepada <strong>pihak kedua</strong> dengan rincian sebagai berikut:
      </p>

      <table class="rincian-table">
        <tr>
          <td class="rincian-bullet">&bull;</td>
          <td class="rincian-label">Jenis Dana</td>
          <td class="rincian-colon">:</td>
          <td>Dana Insentif Penanggungjawab Lembaga</td>
        </tr>
        <tr>
          <td class="rincian-bullet">&bull;</td>
          <td class="rincian-label">Periode</td>
          <td class="rincian-colon">:</td>
          <td>${escapeHtml(startIndo)} s/d ${escapeHtml(endIndo)}</td>
        </tr>
        <tr>
          <td class="rincian-bullet">&bull;</td>
          <td class="rincian-label">Jumlah Dana</td>
          <td class="rincian-colon">:</td>
          <td>${escapeHtml(totalInsentifFormatted)} (<em>${escapeHtml(terbilangText)}</em>)</td>
        </tr>
      </table>

      <p class="doc-closing">${escapeHtml(getBastFasilitasClosingText())}</p>

      <table class="sig-table">
        <tr>
          <td class="sig-col-left">
            <div>&nbsp;</div>
            <div><strong>Pihak Pertama</strong></div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(pihakPertamaNama)}</div>
            <div>${escapeHtml(pihakPertamaJabatanTtd)}</div>
          </td>
          <td class="sig-col-right">
            <div>${escapeHtml(tempatTtd)}, ${escapeHtml(cetakIndo)}</div>
            <div><strong>Pihak Kedua</strong></div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(pihakKeduaNama)}</div>
            <div>${escapeHtml(pihakKeduaJabatanTtd)}</div>
          </td>
        </tr>
      </table>
      `
      )}
    </div>
  `;
}

export async function printBeritaAcaraFasilitasDirectly(
  item: BeritaAcaraFasilitasPeriodeData,
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  await printAllBeritaAcaraFasilitasDirectly([item], templateConfig);
}

export async function printAllBeritaAcaraFasilitasDirectly(
  items: BeritaAcaraFasilitasPeriodeData[],
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  if (!items || items.length === 0) return;

  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;
  const kopHtml = buildMasterKopHtml(config, logoSrc);

  const sheets = items.map((item) => renderBeritaAcaraFasilitasSheet(item, kopHtml, config)).join('\n');
  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(getBastFasilitasDocTitle())} - SPPG</title>
  <style>${BAST_FASILITAS_PRINT_CSS}</style>
</head>
<body>
  ${sheets}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow?.document;
  if (!frameDoc) {
    window.print();
    return;
  }

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  waitForIframeAndPrint(iframe, Math.min(3500, 1500 + items.length * 40));
}

interface RichSegment {
  text: string;
  style: 'normal' | 'bold' | 'italic';
}

function drawWrappedRichSegments(
  doc: jsPDF,
  segments: RichSegment[],
  startX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words: Array<{ text: string; style: 'normal' | 'bold' | 'italic' }> = [];
  segments.forEach((seg) => {
    const parts = seg.text.split(/(\s+)/);
    parts.forEach((p) => {
      if (p.length > 0) {
        words.push({ text: p, style: seg.style });
      }
    });
  });

  let cursorX = startX;
  let cursorY = startY;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^\s+$/.test(w.text) && cursorX === startX) {
      continue;
    }
    doc.setFont('times', w.style);
    const width = doc.getTextWidth(w.text);
    if (!/^\s+$/.test(w.text) && cursorX > startX && cursorX + width > startX + maxWidth) {
      cursorX = startX;
      cursorY += lineHeight;
    }
    if (!(/^\s+$/.test(w.text) && cursorX === startX)) {
      doc.text(w.text, cursorX, cursorY);
      cursorX += width;
    }
  }

  return cursorY + lineHeight;
}

function drawBeritaAcaraFasilitasPdfPage(
  doc: jsPDF,
  data: BeritaAcaraFasilitasPeriodeData,
  config: MasterDocumentTemplateConfig,
  logoDataUrl: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  const centerX = pageWidth / 2;

  const afterKopY = drawMasterKopResmiPdf(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 10
  });

  let y = Math.max(afterKopY + 4, 46);
  const titleLines = getBastFasilitasDocTitleLines();
  const nomorLengkap = formatNomorBeritaAcaraFasilitas(
    data.nomorUrut,
    data.kodeJenis,
    data.kodeInstansi,
    data.tanggalCetak,
    data.digitLength
  );

  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(titleLines.line1, centerX, y, { align: 'center' });
  y += 5.2;
  doc.setFontSize(11.5);
  doc.text(titleLines.line2, centerX, y, { align: 'center' });
  y += 5.2;
  doc.text(`Nomor : ${nomorLengkap}`, centerX, y, { align: 'center' });

  y += 10;
  doc.setFont('times', 'italic');
  doc.setFontSize(11.5);
  doc.text('Bismillahirrahmanirrahiim', marginX, y);
  y += 5.2;

  const tempatLokasi = data.tempatLokasi || resolveBastTempatLokasi(config);
  const introText = getBastFasilitasIntroText(data.tanggalCetak, tempatLokasi);
  doc.setFont('times', 'normal');
  const introLines = doc.splitTextToSize(introText, contentWidth);
  doc.text(introLines, marginX, y);
  y += introLines.length * 5 + 4;

  const pihakPertamaNama = data.pihakPertama || data.kepalaSppg || 'Sri Rohayu, S.Pd';
  const pihakPertamaJabatan = data.pihakPertamaJabatan || 'Kepala SPPG';
  const pihakPertamaJabatanTtd = data.pihakPertamaJabatanTtd || 'Ka. SPPG';
  const pihakPertamaInstansi =
    data.pihakPertamaInstansi || resolveBastPihakPertamaInstansi(config);
  const pihakPertamaAlamat =
    data.pihakPertamaAlamat || resolveBastPihakPertamaAlamat(config);

  const pihakKeduaNama = data.pihakKedua || 'Hayatul Millah, M.M';
  const pihakKeduaJabatan = data.pihakKeduaJabatan || 'Perwakilan Yayasan Hafshawaty';
  const pihakKeduaJabatanTtd = data.pihakKeduaJabatanTtd || 'Perwakilan Yayasan';
  const pihakKeduaInstansi = resolveBastPihakKeduaInstansi(data);
  const pihakKeduaAlamat = resolveBastPihakKeduaAlamat(data);
  const tempatTtd = data.tempatTtd || resolveBastTempatTtd(config);

  const drawPartyRows = (
    heading: string,
    rows: Array<{ label: string; value: string }>
  ) => {
    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.text(heading, marginX, y);
    y += 5.5;

    const labelX = marginX + 10;
    const colonX = marginX + 43;
    const valueX = marginX + 47;
    const valMaxWidth = marginX + contentWidth - valueX;

    doc.setFont('times', 'normal');
    rows.forEach((row) => {
      doc.text(row.label, labelX, y);
      doc.text(':', colonX, y);
      const valLines = doc.splitTextToSize(row.value, valMaxWidth);
      doc.text(valLines, valueX, y);
      y += Math.max(1, valLines.length) * 4.8;
    });
    y += 3.5;
  };

  drawPartyRows('1. Pihak Pertama (Pemberi Dana)', [
    { label: 'Nama', value: pihakPertamaNama },
    { label: 'Jabatan', value: pihakPertamaJabatan },
    { label: 'Instansi', value: pihakPertamaInstansi },
    { label: 'Alamat Instansi', value: pihakPertamaAlamat }
  ]);

  drawPartyRows('2. Pihak Kedua (Penerima Dana)', [
    { label: 'Nama', value: pihakKeduaNama },
    { label: 'Jabatan', value: pihakKeduaJabatan },
    { label: 'Instansi', value: pihakKeduaInstansi },
    { label: 'Alamat Instansi', value: pihakKeduaAlamat }
  ]);

  y += 1;
  y = drawWrappedRichSegments(
    doc,
    [
      { text: 'Dengan ini menyatakan bahwa ', style: 'normal' },
      { text: 'pihak pertama', style: 'bold' },
      { text: ' telah menyerahkan dana insentif kepada ', style: 'normal' },
      { text: 'pihak kedua', style: 'bold' },
      { text: ' dengan rincian sebagai berikut:', style: 'normal' }
    ],
    marginX,
    y,
    contentWidth,
    5
  );

  y += 3;
  const startIndo = formatTanggalIndoLong(data.startDate);
  const endIndo = formatTanggalIndoLong(data.endDate);
  const totalInsentifFormatted = formatRupiahBastFasilitas(data.totalInsentif);
  const terbilangText = formatTerbilangFasilitas(data.totalInsentif);

  const bulletX = marginX + 8;
  const bLabelX = marginX + 14;
  const bColonX = marginX + 41;
  const bValX = marginX + 45;
  const bValMaxWidth = marginX + contentWidth - bValX;

  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);

  // Bullet 1: Jenis Dana
  doc.text('•', bulletX, y);
  doc.text('Jenis Dana', bLabelX, y);
  doc.text(':', bColonX, y);
  doc.text('Dana Insentif Penanggungjawab Lembaga', bValX, y);
  y += 5.2;

  // Bullet 2: Periode
  doc.text('•', bulletX, y);
  doc.text('Periode', bLabelX, y);
  doc.text(':', bColonX, y);
  doc.text(`${startIndo} s/d ${endIndo}`, bValX, y);
  y += 5.2;

  // Bullet 3: Jumlah Dana + italic terbilang
  doc.text('•', bulletX, y);
  doc.text('Jumlah Dana', bLabelX, y);
  doc.text(':', bColonX, y);
  y = drawWrappedRichSegments(
    doc,
    [
      { text: `${totalInsentifFormatted} (`, style: 'normal' },
      { text: terbilangText, style: 'italic' },
      { text: ')', style: 'normal' }
    ],
    bValX,
    y,
    bValMaxWidth,
    5
  );

  y += 4;
  doc.setFont('times', 'normal');
  const closingLines = doc.splitTextToSize(getBastFasilitasClosingText(), contentWidth);
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 5 + 9;
  if (y + 38 > doc.internal.pageSize.getHeight() - 15) {
    doc.addPage();
    y = drawMasterKopResmiPdf(doc, config, logoDataUrl, {
      marginLeft: marginX,
      marginRight: marginX,
      topY: 10
    }) + 2;
  }

  // Two-column signature block
  const rightColX = marginX + contentWidth * 0.58;
  const cetakIndo = formatTanggalIndoLong(data.tanggalCetak);

  doc.setFont('times', 'normal');
  doc.text(`${tempatTtd}, ${cetakIndo}`, rightColX, y);
  doc.setFont('times', 'bold');
  doc.text('Pihak Pertama', marginX, y + 5.2);
  doc.text('Pihak Kedua', rightColX, y + 5.2);

  const sigNameY = y + 27;
  doc.setFont('times', 'normal');
  doc.text(pihakPertamaNama, marginX, sigNameY);
  const wPertama = doc.getTextWidth(pihakPertamaNama);
  doc.setLineWidth(0.25);
  doc.line(marginX, sigNameY + 0.9, marginX + wPertama, sigNameY + 0.9);
  doc.text(pihakPertamaJabatanTtd, marginX, sigNameY + 5);

  doc.text(pihakKeduaNama, rightColX, sigNameY);
  const wKedua = doc.getTextWidth(pihakKeduaNama);
  doc.line(rightColX, sigNameY + 0.9, rightColX + wKedua, sigNameY + 0.9);
  doc.text(pihakKeduaJabatanTtd, rightColX, sigNameY + 5);
}

export async function downloadBeritaAcaraFasilitasPeriodePdf(
  item: BeritaAcaraFasilitasPeriodeData,
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  await downloadAllBeritaAcaraFasilitasPeriodePdf([item], templateConfig);
}

export async function downloadAllBeritaAcaraFasilitasPeriodePdf(
  items: BeritaAcaraFasilitasPeriodeData[],
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  if (!items || items.length === 0) return;

  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  items.forEach((item, index) => {
    if (index > 0) doc.addPage();
    drawBeritaAcaraFasilitasPdfPage(doc, item, config, logoDataUrl);
  });

  const fileName =
    items.length === 1
      ? `BAST_Fasilitas_${items[0].namaFasilitas.replace(/[^a-zA-Z0-9]+/g, '_')}_${items[0].startDate}_sd_${items[0].endDate}.pdf`
      : `BAST_Fasilitas_Semua_${items[0].startDate}_sd_${items[0].endDate}.pdf`;

  doc.save(fileName);
}
