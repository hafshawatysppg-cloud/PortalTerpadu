import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  buildMasterKopHtml,
  drawMasterKopResmiPdf,
  loadImageAsPngDataUrl,
  resolveLetterheadLogoUrl,
  resolveMasterDocumentTemplateConfig,
  terbilang,
  waitForIframeAndPrint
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
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

export function getBastFasilitasDocTitle(): string {
  return 'BERITA ACARA PEMANFAATAN & INSENTIF FASILITAS PENDUKUNG';
}

export function getBastFasilitasIntroText(startIndo: string, endIndo: string): string {
  return `Pada hari ini, yang bertanda tangan di bawah ini masing-masing pihak telah bersepakat mengenai pemanfaatan fasilitas operasional dan kompensasi insentif sewa fasilitas Satuan Pelayanan Program Gizi (SPPG) Periode ${startIndo} s/d ${endIndo}. Nilai insentif fasilitas dihitung tetap sesuai skema standar Rp 2.000 per Penerima Manfaat (PM) selama hari operasional tercatat pada periode di atas.`;
}

const BAST_FASILITAS_PRINT_CSS = `
  @page {
    size: A4 portrait;
    margin: 13mm 16mm 13mm 16mm;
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
    font-size: 10.5pt;
    line-height: 1.38;
  }
  .slip-sheet {
    width: 100%;
    max-width: 178mm;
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
    font-size: 11.2pt;
    font-weight: bold;
    text-decoration: underline;
    text-transform: uppercase;
    margin: 6px 0 0 0;
    line-height: 1.3;
  }
  .doc-nomor {
    text-align: center;
    font-size: 10pt;
    font-weight: bold;
    text-transform: uppercase;
    margin: 4px 0 12px 0;
    line-height: 1.3;
  }
  .doc-intro {
    text-align: justify;
    font-size: 10pt;
    line-height: 1.44;
    margin: 0 0 12px 0;
  }
  .parties-box {
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 5px;
    padding: 8px 12px;
    margin-bottom: 12px;
    font-size: 9.8pt;
  }
  .parties-title {
    font-weight: bold;
    margin-bottom: 2px;
  }
  .parties-sub {
    margin: 0 0 6px 14px;
    line-height: 1.35;
  }
  .detail-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 12px;
    font-size: 9.2pt;
  }
  .detail-table th, .detail-table td {
    border: 1px solid #334155;
    padding: 4px 6px;
    vertical-align: middle;
  }
  .detail-table thead th {
    background: #f1f5f9;
    font-weight: bold;
    text-align: center;
    font-size: 8.6pt;
    text-transform: uppercase;
  }
  .detail-table tfoot td {
    background: #fffbeb;
    font-weight: bold;
    border-top: 2px solid #b45309;
  }
  .c { text-align: center; }
  .r { text-align: right; font-variant-numeric: tabular-nums; }
  .b { font-weight: bold; }
  .terbilang-box {
    padding: 6px 10px;
    background: #f8fafc;
    border: 1px dashed #94a3b8;
    border-radius: 5px;
    font-size: 9.5pt;
    font-style: italic;
    margin-bottom: 14px;
  }
  .sig-top-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10pt;
    margin-top: 6px;
  }
  .sig-col-left {
    width: 55%;
    vertical-align: top;
    text-align: left;
  }
  .sig-col-right {
    width: 45%;
    vertical-align: top;
    text-align: left;
  }
  .sig-space {
    height: 52px;
  }
  .sig-name {
    font-weight: bold;
    text-decoration: underline;
  }
  .sig-center-block {
    margin-top: 10px;
    text-align: center;
    font-size: 10pt;
  }
  .bottom-rule {
    border-top: 2.5px solid #222222;
    margin-top: 22px;
  }
`;

function renderBeritaAcaraFasilitasSheet(
  data: BeritaAcaraFasilitasPeriodeData,
  kopHtml: string,
  kotaLabel: string
): string {
  const nomorLengkap = formatNomorBeritaAcaraFasilitas(
    data.nomorUrut,
    data.kodeJenis,
    data.kodeInstansi,
    data.tanggalCetak,
    data.digitLength
  );
  const startIndo = formatTanggalIndoLong(data.startDate);
  const endIndo = formatTanggalIndoLong(data.endDate);
  const cetakIndo = formatTanggalIndoLong(data.tanggalCetak);
  const title = getBastFasilitasDocTitle();
  const intro = getBastFasilitasIntroText(startIndo, endIndo);
  const tarifFormatted = `Rp ${Math.round(Number(data.tarifPerPm || 2000)).toLocaleString('id-ID')}`;
  const totalInsentifFormatted = `Rp ${Math.round(Math.max(0, Number(data.totalInsentif || 0))).toLocaleString('id-ID')}`;
  const terbilangText = formatTerbilangFasilitas(data.totalInsentif);

  const rincianRows = (data.fasilitasRincian || [])
    .map(
      (item, idx) => `
      <tr>
        <td class="c">${idx + 1}</td>
        <td>${escapeHtml(item)}</td>
        <td>Tersedia &amp; Layak Pakai Higienis</td>
        <td class="c b">100%</td>
      </tr>`
    )
    .join('');

  return `
    <div class="slip-sheet">
      ${kopHtml}

      <div class="doc-title">${escapeHtml(title)}</div>
      <div class="doc-nomor">NOMOR : ${escapeHtml(nomorLengkap)}</div>

      <p class="doc-intro">${escapeHtml(intro)}</p>

      <div class="parties-box">
        <div class="parties-title">1. PIHAK PERTAMA (Penyelenggara SPPG):</div>
        <div class="parties-sub">
          Nama Penanggung Jawab : ${escapeHtml(data.pihakPertama || data.pengawasKeuangan)}<br/>
          Jabatan : Penanggung Jawab Keuangan / Kepala SPPG
        </div>
        <div class="parties-title">2. PIHAK KEDUA (Pengelola / Penyedia Fasilitas):</div>
        <div class="parties-sub" style="margin-bottom:0">
          Nama Pengelola : ${escapeHtml(data.pihakKedua)} (${escapeHtml(data.pemilikPenyedia)})<br/>
          Fasilitas &amp; Lokasi : ${escapeHtml(data.namaFasilitas)} — ${escapeHtml(data.lokasi)}
        </div>
      </div>

      <table class="detail-table">
        <thead>
          <tr>
            <th style="width:28px">No</th>
            <th>Uraian Fasilitas &amp; Kompensasi Operasional</th>
            <th style="width:130px">Keterangan / Dasar</th>
            <th style="width:105px">Nilai / Status</th>
          </tr>
        </thead>
        <tbody>
          ${rincianRows}
          <tr>
            <td class="c">-</td>
            <td class="b">Total Hari Operasional &amp; Akumulasi Sasaran PM</td>
            <td>${escapeHtml(String(data.jumlahHari))} Hari Operasional</td>
            <td class="r b">${escapeHtml(Number(data.totalSasaran || 0).toLocaleString('id-ID'))} PM</td>
          </tr>
          <tr>
            <td class="c">-</td>
            <td class="b">Kompensasi Sewa Fasilitas (${escapeHtml(tarifFormatted)} / PM)</td>
            <td>${escapeHtml(Number(data.totalSasaran || 0).toLocaleString('id-ID'))} PM × ${escapeHtml(tarifFormatted)}</td>
            <td class="r b">${escapeHtml(totalInsentifFormatted)}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" class="r">TOTAL DANA INSENTIF FASILITAS PERIODE INI</td>
            <td class="c">${escapeHtml(data.status || 'Aktif')}</td>
            <td class="r">${escapeHtml(totalInsentifFormatted)}</td>
          </tr>
        </tfoot>
      </table>

      <div class="terbilang-box">
        <strong>Terbilang:</strong> "# ${escapeHtml(terbilangText)} #"
      </div>

      <table class="sig-top-table">
        <tr>
          <td class="sig-col-left">
            <div>&nbsp;</div>
            <div><strong>PIHAK KEDUA</strong> (Penyedia Fasilitas)</div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(data.pihakKedua)}</div>
            <div style="font-size:9pt">${escapeHtml(data.pemilikPenyedia)}</div>
          </td>
          <td class="sig-col-right">
            <div>${escapeHtml(kotaLabel)}, ${escapeHtml(cetakIndo)}</div>
            <div><strong>PIHAK PERTAMA</strong> (Pengawas Keuangan)</div>
            <div class="sig-space"></div>
            <div class="sig-name">${escapeHtml(data.pengawasKeuangan)}</div>
            <div style="font-size:9pt">SPPG Badan Gizi Nasional</div>
          </td>
        </tr>
      </table>

      <div class="sig-center-block">
        <div>Mengetahui / Menyetujui,</div>
        <div><strong>Ka. SPPG</strong></div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(data.kepalaSppg)}</div>
      </div>

      <div class="bottom-rule"></div>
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
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';

  const sheets = items.map((item) => renderBeritaAcaraFasilitasSheet(item, kopHtml, kotaLabel)).join('\n');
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

function drawBeritaAcaraFasilitasPdfPage(
  doc: jsPDF,
  data: BeritaAcaraFasilitasPeriodeData,
  config: MasterDocumentTemplateConfig,
  logoDataUrl: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const centerX = pageWidth / 2;

  const afterKopY = drawMasterKopResmiPdf(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 10
  });

  let y = Math.max(afterKopY + 3, 44);
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  const titleText = getBastFasilitasDocTitle();
  doc.text(titleText, centerX, y, { align: 'center' });
  const titleWidth = doc.getTextWidth(titleText);
  doc.setLineWidth(0.35);
  doc.line(centerX - titleWidth / 2, y + 0.9, centerX + titleWidth / 2, y + 0.9);

  const nomorLengkap = formatNomorBeritaAcaraFasilitas(
    data.nomorUrut,
    data.kodeJenis,
    data.kodeInstansi,
    data.tanggalCetak,
    data.digitLength
  );
  y += 6;
  doc.setFontSize(10);
  doc.text(`NOMOR : ${nomorLengkap}`, centerX, y, { align: 'center' });

  y += 8;
  const startIndo = formatTanggalIndoLong(data.startDate);
  const endIndo = formatTanggalIndoLong(data.endDate);
  const introText = getBastFasilitasIntroText(startIndo, endIndo);

  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  const introLines = doc.splitTextToSize(introText, contentWidth);
  doc.text(introLines, marginX, y, { align: 'left', maxWidth: contentWidth });
  y = y + introLines.length * 4.5 + 4;

  // Parties Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, contentWidth, 30, 1.5, 1.5, 'FD');

  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text('1. PIHAK PERTAMA (Penyelenggara SPPG):', marginX + 4, y + 5.5);
  doc.setFont('times', 'normal');
  doc.text(`Nama Penanggung Jawab : ${data.pihakPertama || data.pengawasKeuangan}`, marginX + 9, y + 10);
  doc.text('Jabatan               : Penanggung Jawab Keuangan / Kepala SPPG', marginX + 9, y + 14.5);

  doc.setFont('times', 'bold');
  doc.text('2. PIHAK KEDUA (Pengelola / Penyedia Fasilitas):', marginX + 4, y + 19.5);
  doc.setFont('times', 'normal');
  doc.text(`Nama Pengelola        : ${data.pihakKedua} (${data.pemilikPenyedia})`, marginX + 9, y + 24);
  doc.text(`Fasilitas & Lokasi    : ${data.namaFasilitas} — ${data.lokasi}`, marginX + 9, y + 28.5);

  y += 34;

  const tarifFormatted = `Rp ${Math.round(Number(data.tarifPerPm || 2000)).toLocaleString('id-ID')}`;
  const totalInsentifFormatted = `Rp ${Math.round(Math.max(0, Number(data.totalInsentif || 0))).toLocaleString('id-ID')}`;

  const tableBody = [
    ...(data.fasilitasRincian || []).map((item, idx) => [
      String(idx + 1),
      item,
      'Tersedia & Layak Pakai Higienis',
      '100%'
    ]),
    [
      '-',
      'Total Hari Operasional & Akumulasi Sasaran PM',
      `${data.jumlahHari} Hari Operasional`,
      `${Number(data.totalSasaran || 0).toLocaleString('id-ID')} PM`
    ],
    [
      '-',
      `Kompensasi Sewa Fasilitas (${tarifFormatted} / PM)`,
      `${Number(data.totalSasaran || 0).toLocaleString('id-ID')} PM × ${tarifFormatted}`,
      totalInsentifFormatted
    ]
  ];

  autoTable(doc, {
    startY: y,
    head: [['No', 'Uraian Fasilitas & Kompensasi Operasional', 'Keterangan / Dasar', 'Nilai / Status']],
    body: tableBody,
    foot: [['', 'TOTAL DANA INSENTIF FASILITAS PERIODE INI', data.status || 'Aktif', totalInsentifFormatted]],
    theme: 'grid',
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: 255,
      fontSize: 8.2,
      fontStyle: 'bold',
      halign: 'center'
    },
    bodyStyles: {
      fontSize: 8.2,
      textColor: [15, 23, 42],
      valign: 'middle'
    },
    footStyles: {
      fillColor: [255, 251, 235],
      textColor: [15, 23, 42],
      fontSize: 8.4,
      fontStyle: 'bold'
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 86 },
      2: { cellWidth: 46 },
      3: { cellWidth: 36, halign: 'right', fontStyle: 'bold' }
    },
    margin: { left: marginX, right: marginX, bottom: 16 }
  });

  const finalY = (doc as any).lastAutoTable?.finalY || y + 48;
  let afterY = finalY + 5;

  // Terbilang Box
  const terbilangText = formatTerbilangFasilitas(data.totalInsentif);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(marginX, afterY, contentWidth, 9, 1.5, 1.5, 'FD');
  doc.setFont('times', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(`Terbilang: "# ${terbilangText} #"`, marginX + 3, afterY + 5.8);

  // Signatures
  const sigStartY = afterY + 16;
  const rightColX = marginX + 98;
  const cetakIndo = formatTanggalIndoLong(data.tanggalCetak);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';

  doc.setFont('times', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(0, 0, 0);
  doc.text('PIHAK KEDUA (Penyedia Fasilitas)', marginX, sigStartY + 5);
  doc.setFont('times', 'normal');
  doc.text(`${kotaLabel}, ${cetakIndo}`, rightColX, sigStartY);
  doc.setFont('times', 'bold');
  doc.text('PIHAK PERTAMA (Pengawas Keuangan)', rightColX, sigStartY + 5);

  const sigNameY = sigStartY + 23;
  doc.text(data.pihakKedua, marginX, sigNameY);
  doc.text(data.pengawasKeuangan, rightColX, sigNameY);
  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  doc.text(data.pemilikPenyedia, marginX, sigNameY + 4.2);
  doc.text('SPPG Badan Gizi Nasional', rightColX, sigNameY + 4.2);

  // Center Ka. SPPG
  const mengetahuiY = sigNameY + 12;
  doc.setFontSize(9.8);
  doc.text('Mengetahui / Menyetujui,', centerX, mengetahuiY, { align: 'center' });
  doc.setFont('times', 'bold');
  doc.text('Ka. SPPG', centerX, mengetahuiY + 4.5, { align: 'center' });
  doc.text(data.kepalaSppg, centerX, mengetahuiY + 22, { align: 'center' });

  const bottomRuleY = Math.min(282, mengetahuiY + 29);
  doc.setDrawColor(34, 34, 34);
  doc.setLineWidth(0.8);
  doc.line(marginX, bottomRuleY, pageWidth - marginX, bottomRuleY);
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
