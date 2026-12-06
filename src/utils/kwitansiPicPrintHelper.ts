import jsPDF from 'jspdf';
import {
  buildMasterKopHtml,
  drawMasterKopResmiPdf,
  loadImageAsPngDataUrl,
  resolveLetterheadLogoUrl,
  resolveMasterDocumentTemplateConfig,
  terbilang
} from './akuntanDocGenerator';
import {
  formatTanggalIndoLong,
  getRomanMonthFromDate,
  getYearFromDate,
  padNomorUrutSurat
} from './slipGajiPrintHelper';
import { MasterDocumentTemplateConfig } from '../types/documentTemplate';

export type KwitansiPicMode = 'sekolah' | 'posyandu';

export interface KwitansiPicPeriodeData {
  mode: KwitansiPicMode;
  nomorUrut: number | string;
  digitLength?: number;
  kodeJenis: string;
  kodeInstansi: string;
  tanggalCetak: string;
  startDate: string;
  endDate: string;
  namaPic: string;
  lembaga: string;
  telepon?: string;
  kepalaNama?: string;
  jumlahHari: number;
  totalSasaran: number;
  skemaTarif: string;
  totalInsentif: number;
  pengawasKeuangan: string;
  kepalaSppg: string;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatNomorKwitansiPic(
  nomorUrut: number | string,
  kodeJenis: string = 'KWT.PIC',
  kodeInstansi: string = 'SPPG-TMG',
  tanggalStr: string,
  digitLength: number = 3
): string {
  const paddedSeq = padNomorUrutSurat(nomorUrut, digitLength);
  const cleanJenis = String(kodeJenis || 'KWT.PIC').trim().toUpperCase() || 'KWT.PIC';
  const cleanInstansi = String(kodeInstansi || 'SPPG-TMG').trim().toUpperCase() || 'SPPG-TMG';
  const romanMonth = getRomanMonthFromDate(tanggalStr);
  const yearStr = getYearFromDate(tanggalStr);
  return `${paddedSeq}/${cleanJenis}/${cleanInstansi}/${romanMonth}/${yearStr}`;
}

export function formatTerbilangKwitansi(amount: number): string {
  const rounded = Math.round(Math.max(0, Number(amount || 0)));
  if (rounded === 0) return 'Nol Rupiah';
  const words = terbilang(rounded).replace(/\s+/g, ' ').trim();
  return words ? `${words} Rupiah` : 'Nol Rupiah';
}

export function getKwitansiDocTitle(mode: KwitansiPicMode): string {
  return mode === 'posyandu'
    ? 'TANDA TERIMA INSENTIF KADER PIC POSYANDU'
    : 'TANDA TERIMA INSENTIF PIC SEKOLAH';
}

export function getKwitansiIntroText(
  mode: KwitansiPicMode,
  startIndo: string,
  endIndo: string
): string {
  if (mode === 'posyandu') {
    return `Bersama ini kami lampirkan kwitansi tanda terima insentif Kader PIC Posyandu (Sasaran Balita, Ibu Hamil & Ibu Menyusui) Periode ${startIndo} s/d ${endIndo} atas nama kader penanggung jawab yang bersangkutan sebagai bukti pembayaran insentif sesuai dengan periode di atas. Insentif dihitung berdasarkan skema Rp 1.000 per porsi sasaran selama periode di atas, dan tanda terima ini ditandatangani sebagai bukti konfirmasi penerimaan total insentif untuk periode tersebut.`;
  }
  return `Bersama ini kami lampirkan kwitansi tanda terima insentif PIC Lembaga Sekolah Periode ${startIndo} s/d ${endIndo} atas nama koordinator PIC sekolah yang bersangkutan sebagai bukti pembayaran insentif sesuai dengan periode di atas. Insentif dihitung berdasarkan skema harian penerima manfaat selama periode di atas, dan tanda terima ini ditandatangani sebagai bukti konfirmasi penerimaan total insentif untuk periode tersebut.`;
}

const KWITANSI_PRINT_CSS = `
  @page {
    size: A4 portrait;
    margin: 14mm 18mm 14mm 18mm;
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
    font-size: 11pt;
    line-height: 1.4;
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
  .doc-title {
    text-align: center;
    font-size: 11.5pt;
    font-weight: bold;
    text-decoration: underline;
    text-transform: uppercase;
    margin: 6px 0 0 0;
    line-height: 1.3;
  }
  .doc-nomor {
    text-align: center;
    font-size: 10.5pt;
    font-weight: bold;
    text-transform: uppercase;
    margin: 6px 0 18px 0;
    line-height: 1.3;
  }
  .doc-intro {
    text-align: justify;
    font-size: 10.5pt;
    line-height: 1.48;
    margin: 0 0 18px 0;
  }
  .detail-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 28px;
    font-size: 10.5pt;
  }
  .detail-table td {
    padding: 3px 0;
    vertical-align: top;
    line-height: 1.42;
  }
  .detail-label {
    width: 195px;
  }
  .detail-colon {
    width: 14px;
    text-align: center;
  }
  .detail-value {
    width: auto;
  }
  .terbilang-text {
    font-style: italic;
  }
  .sig-top-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5pt;
    margin-top: 8px;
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
    height: 54px;
  }
  .sig-name {
    font-weight: bold;
  }
  .sig-bottom-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5pt;
    margin-top: 16px;
  }
  .bottom-rule {
    border-top: 3px solid #222222;
    margin-top: 28px;
  }
`;

function renderKwitansiPicSheet(
  data: KwitansiPicPeriodeData,
  kopHtml: string,
  kotaLabel: string
): string {
  const nomorLengkap = formatNomorKwitansiPic(
    data.nomorUrut,
    data.kodeJenis,
    data.kodeInstansi,
    data.tanggalCetak,
    data.digitLength
  );
  const startIndo = formatTanggalIndoLong(data.startDate);
  const endIndo = formatTanggalIndoLong(data.endDate);
  const cetakIndo = formatTanggalIndoLong(data.tanggalCetak);
  const title = getKwitansiDocTitle(data.mode);
  const intro = getKwitansiIntroText(data.mode, startIndo, endIndo);
  const totalInsentifFormatted = `Rp ${Math.round(Math.max(0, Number(data.totalInsentif || 0))).toLocaleString('id-ID')}`;
  const terbilangText = formatTerbilangKwitansi(data.totalInsentif);
  const sasaranUnit = data.mode === 'posyandu' ? 'Balita & Bumil' : 'Siswa/Porsi';
  const picLabel = data.mode === 'posyandu' ? 'Nama Kader PIC' : 'Nama PIC';
  const lembagaLabel = data.mode === 'posyandu' ? 'Nama Posyandu' : 'Lembaga / Sekolah';

  return `
    <div class="slip-sheet">
      ${kopHtml}

      <div class="doc-title">${escapeHtml(title)}</div>
      <div class="doc-nomor">NOMOR : ${escapeHtml(nomorLengkap)}</div>

      <p class="doc-intro">${escapeHtml(intro)}</p>

      <table class="detail-table">
        <tr>
          <td class="detail-label">${escapeHtml(picLabel)}</td>
          <td class="detail-colon">:</td>
          <td class="detail-value">${escapeHtml(data.namaPic)}</td>
        </tr>
        <tr>
          <td class="detail-label">${escapeHtml(lembagaLabel)}</td>
          <td class="detail-colon">:</td>
          <td class="detail-value">${escapeHtml(data.lembaga)}</td>
        </tr>
        <tr>
          <td class="detail-label">Total Hari Distribusi</td>
          <td class="detail-colon">:</td>
          <td class="detail-value">${escapeHtml(String(data.jumlahHari))} Hari</td>
        </tr>
        <tr>
          <td class="detail-label">Total Sasaran Porsi</td>
          <td class="detail-colon">:</td>
          <td class="detail-value">${escapeHtml(Number(data.totalSasaran || 0).toLocaleString('id-ID'))} ${escapeHtml(sasaranUnit)}</td>
        </tr>
        <tr>
          <td class="detail-label">Skema Tarif Insentif</td>
          <td class="detail-colon">:</td>
          <td class="detail-value">${escapeHtml(data.skemaTarif || '-')}</td>
        </tr>
        <tr>
          <td class="detail-label">Total insentif yang diterima</td>
          <td class="detail-colon">:</td>
          <td class="detail-value"><strong>${escapeHtml(totalInsentifFormatted)}</strong></td>
        </tr>
        <tr>
          <td class="detail-label">Terbilang</td>
          <td class="detail-colon">:</td>
          <td class="detail-value"><span class="terbilang-text">${escapeHtml(terbilangText)}</span></td>
        </tr>
        <tr>
          <td class="detail-label">No. Telepon / Kontak</td>
          <td class="detail-colon">:</td>
          <td class="detail-value">${escapeHtml(String(data.telepon || '-').trim() || '-')}</td>
        </tr>
      </table>

      <table class="sig-top-table">
        <tr>
          <td class="sig-col-left">
            <div>&nbsp;</div>
            <div>Penerima</div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(data.namaPic)}</div>
          </td>
          <td class="sig-col-right">
            <div>${escapeHtml(kotaLabel)}, ${escapeHtml(cetakIndo)}</div>
            <div>Pengawas Keuangan</div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(data.pengawasKeuangan)}</div>
          </td>
        </tr>
      </table>

      <table class="sig-bottom-table">
        <tr>
          <td class="sig-col-left">
            <div>Mengetahui,</div>
            <div>${escapeHtml(data.mode === 'posyandu' ? 'Kepala Desa' : 'Kepala Sekolah')}</div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(String(data.kepalaNama || '').trim() || '( .................................... )')}</div>
          </td>
          <td class="sig-col-right">
            <div>Mengetahui,</div>
            <div>Ka. SPPG</div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(data.kepalaSppg)}</div>
          </td>
        </tr>
      </table>

      <div class="bottom-rule"></div>
    </div>
  `;
}

function waitForIframeImagesAndPrint(iframe: HTMLIFrameElement, fallbackMs: number = 2200): void {
  const win = iframe.contentWindow;
  const doc = win?.document;
  const triggerPrint = () => {
    try {
      win?.focus();
      win?.print();
    } catch {
      window.print();
    }
    setTimeout(() => {
      try {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      } catch {
        // ignore cleanup
      }
    }, 1500);
  };

  if (!doc) {
    setTimeout(triggerPrint, 250);
    return;
  }

  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 250);
    return;
  }

  let printed = false;
  const printOnce = () => {
    if (printed) return;
    printed = true;
    setTimeout(triggerPrint, 120);
  };

  const pending = imgs.map(
    (img) =>
      new Promise<void>((resolve) => {
        if (img.complete) {
          resolve();
          return;
        }
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      })
  );

  Promise.race([
    Promise.all(pending),
    new Promise<void>((resolve) => setTimeout(resolve, fallbackMs))
  ]).then(printOnce);
}

export async function printKwitansiPicPeriodeDirectly(
  item: KwitansiPicPeriodeData,
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  await printAllKwitansiPicPeriodeDirectly([item], templateConfig);
}

export async function printAllKwitansiPicPeriodeDirectly(
  items: KwitansiPicPeriodeData[],
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  if (!items || items.length === 0) return;

  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;
  const kopHtml = buildMasterKopHtml(config, logoSrc);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';

  const sheets = items.map((item) => renderKwitansiPicSheet(item, kopHtml, kotaLabel)).join('\n');
  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(getKwitansiDocTitle(items[0].mode))} - SPPG</title>
  <style>${KWITANSI_PRINT_CSS}</style>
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

  waitForIframeImagesAndPrint(iframe, Math.min(3500, 1500 + items.length * 40));
}

function drawKwitansiPicPdfPage(
  doc: jsPDF,
  data: KwitansiPicPeriodeData,
  config: MasterDocumentTemplateConfig,
  logoDataUrl: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2; // 170mm
  const centerX = pageWidth / 2;

  const afterKopY = drawMasterKopResmiPdf(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 12
  });

  // Title & Letter Number
  let y = Math.max(afterKopY + 4, 46);
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  const titleText = getKwitansiDocTitle(data.mode);
  doc.text(titleText, centerX, y, { align: 'center' });
  const titleWidth = doc.getTextWidth(titleText);
  doc.setLineWidth(0.35);
  doc.line(centerX - titleWidth / 2, y + 0.9, centerX + titleWidth / 2, y + 0.9);

  const nomorLengkap = formatNomorKwitansiPic(
    data.nomorUrut,
    data.kodeJenis,
    data.kodeInstansi,
    data.tanggalCetak,
    data.digitLength
  );
  y += 7;
  doc.setFontSize(10.5);
  doc.text(`NOMOR : ${nomorLengkap}`, centerX, y, { align: 'center' });

  // Intro Paragraph
  y += 10;
  const startIndo = formatTanggalIndoLong(data.startDate);
  const endIndo = formatTanggalIndoLong(data.endDate);
  const introText = getKwitansiIntroText(data.mode, startIndo, endIndo);

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  const introLines = doc.splitTextToSize(introText, contentWidth);
  doc.text(introLines, marginX, y, { align: 'left', maxWidth: contentWidth });

  // Detail Block
  y = y + introLines.length * 5.2 + 7;
  const colonX = marginX + 51;
  const valX = marginX + 55;

  const sasaranUnit = data.mode === 'posyandu' ? 'Balita & Bumil' : 'Siswa/Porsi';
  const picLabel = data.mode === 'posyandu' ? 'Nama Kader PIC' : 'Nama PIC';
  const lembagaLabel = data.mode === 'posyandu' ? 'Nama Posyandu' : 'Lembaga / Sekolah';
  const totalInsentifFormatted = `Rp ${Math.round(Math.max(0, Number(data.totalInsentif || 0))).toLocaleString('id-ID')}`;
  const terbilangText = formatTerbilangKwitansi(data.totalInsentif);

  const detailRows: Array<{ label: string; value: string; italic?: boolean; bold?: boolean }> = [
    { label: picLabel, value: data.namaPic },
    { label: lembagaLabel, value: data.lembaga },
    { label: 'Total Hari Distribusi', value: `${data.jumlahHari} Hari` },
    {
      label: 'Total Sasaran Porsi',
      value: `${Number(data.totalSasaran || 0).toLocaleString('id-ID')} ${sasaranUnit}`
    },
    { label: 'Skema Tarif Insentif', value: data.skemaTarif || '-' },
    { label: 'Total insentif yang diterima', value: totalInsentifFormatted, bold: true },
    { label: 'Terbilang', value: terbilangText, italic: true },
    { label: 'No. Telepon / Kontak', value: String(data.telepon || '-').trim() || '-' }
  ];

  for (const row of detailRows) {
    doc.setFont('times', 'normal');
    doc.text(row.label, marginX, y);
    doc.text(':', colonX, y);
    if (row.italic) {
      doc.setFont('times', 'italic');
      const wrapped = doc.splitTextToSize(row.value, contentWidth - 55);
      doc.text(wrapped, valX, y);
      y += Math.max(1, wrapped.length) * 5.5;
    } else {
      doc.setFont('times', row.bold ? 'bold' : 'normal');
      const wrapped = doc.splitTextToSize(row.value, contentWidth - 55);
      doc.text(wrapped, valX, y);
      y += Math.max(1, wrapped.length) * 5.5;
    }
  }

  // Signatures
  const sigStartY = Math.max(y + 10, 128);
  const rightColX = marginX + 100;
  const cetakIndo = formatTanggalIndoLong(data.tanggalCetak);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.text('Penerima', marginX, sigStartY + 5);
  doc.text(`${kotaLabel}, ${cetakIndo}`, rightColX, sigStartY);
  doc.text('Pengawas Keuangan', rightColX, sigStartY + 5);

  const sigNameY = sigStartY + 24;
  doc.setFont('times', 'bold');
  doc.text(data.namaPic, marginX, sigNameY);
  doc.text(data.pengawasKeuangan, rightColX, sigNameY);

  // Mengetahui: Left = Kepala Sekolah / Kepala Desa, Right = Ka. SPPG
  const mengetahuiY = sigNameY + 10;
  const kepalaLabel = data.mode === 'posyandu' ? 'Kepala Desa' : 'Kepala Sekolah';
  const kepalaName = String(data.kepalaNama || '').trim() || '( .................................... )';

  doc.setFont('times', 'normal');
  doc.text('Mengetahui,', marginX, mengetahuiY);
  doc.text(kepalaLabel, marginX, mengetahuiY + 5);
  doc.text('Mengetahui,', rightColX, mengetahuiY);
  doc.text('Ka. SPPG', rightColX, mengetahuiY + 5);

  const mengetahuiNameY = mengetahuiY + 24;
  doc.setFont('times', 'bold');
  doc.text(kepalaName, marginX, mengetahuiNameY);
  doc.text(data.kepalaSppg, rightColX, mengetahuiNameY);

  // Bottom thick rule
  const bottomRuleY = Math.min(282, mengetahuiNameY + 14);
  doc.setDrawColor(34, 34, 34);
  doc.setLineWidth(0.9);
  doc.line(marginX, bottomRuleY, pageWidth - marginX, bottomRuleY);
}

export async function downloadKwitansiPicPeriodePdf(
  item: KwitansiPicPeriodeData,
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  await downloadAllKwitansiPicPeriodePdf([item], templateConfig);
}

export async function downloadAllKwitansiPicPeriodePdf(
  items: KwitansiPicPeriodeData[],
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
    drawKwitansiPicPdfPage(doc, item, config, logoDataUrl);
  });

  const prefix = items[0].mode === 'posyandu' ? 'Kwitansi_PIC_Posyandu' : 'Kwitansi_PIC_Sekolah';
  const fileName =
    items.length === 1
      ? `${prefix}_${items[0].lembaga.replace(/[^a-zA-Z0-9]+/g, '_')}_${items[0].startDate}_sd_${items[0].endDate}.pdf`
      : `${prefix}_Semua_${items[0].startDate}_sd_${items[0].endDate}.pdf`;

  doc.save(fileName);
}
