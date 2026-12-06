import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  resolveMasterDocumentTemplateConfig,
  resolveLetterheadLogoUrl,
  loadImageAsPngDataUrl,
  buildMasterKopHtml,
  drawMasterKopResmiPdf,
  REPEATING_KOP_PRINT_CSS,
  wrapPrintBodyWithRepeatingKop,
  createPdfRepeatingKopController
} from './akuntanDocGenerator';
import {
  fetchMasterDivisiList,
  resolveGiziReportSigners
} from './divisiDistribusiHelper';
import { MasterDocumentTemplateConfig } from '../types/documentTemplate';

export interface OrganoleptikPrintRow {
  no: number;
  namaMakanan: string;
  rasa: string;
  warna: string;
  aroma: string;
  tekstur: string;
  statusWaktu: string;
  ket: string;
}

export interface OrganoleptikPrintData {
  namaPemeriksa: string;
  tempatPemeriksaan: 'SPPG' | 'Satuan Pendidikan' | 'Posyandu/Lainnya';
  namaTempatPemeriksa: string;
  tanggalPemeriksaan: string;
  tanggalFormatted: string;
  waktuPemeriksaan: string;
  rows: OrganoleptikPrintRow[];
  templateConfig?: MasterDocumentTemplateConfig;
}

const loadImageAsBase64 = async (url: string): Promise<string> => {
  if (!url) return '';
  if (url.startsWith('data:image/')) return url;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve('');
        }
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = url;
  });
};

const escapeHtml = (str: string): string =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const formatParenSignerName = (name: string): string => {
  const clean = String(name || '').trim();
  if (!clean) return '(-)';
  if (clean.startsWith('(') && clean.endsWith(')')) return clean;
  return `(${clean})`;
};

const PEMERIKSA_EMPTY_NAME = '( .................................... )';

const buildOrganoleptikSignatureHtml = (
  signers: ReturnType<typeof resolveGiziReportSigners>,
  gapHeightPx = 54
): string => {
  const pengawas = signers.col1;
  const kepala = signers.col2;

  const pengawasImgHtml = `
    ${
      pengawas.stampImageUrl
        ? `<img src="${escapeHtml(pengawas.stampImageUrl)}" alt="Stempel" style="max-height: ${Math.max(36, gapHeightPx - 6)}px; max-width: 52px; object-fit: contain; opacity: 0.78; position: absolute; left: 48px; z-index: 1;" />`
        : ''
    }
    ${
      pengawas.signatureImageUrl
        ? `<img src="${escapeHtml(pengawas.signatureImageUrl)}" alt="TTD ${escapeHtml(pengawas.nama)}" style="max-height: ${Math.max(36, gapHeightPx - 6)}px; max-width: 130px; object-fit: contain; position: relative; z-index: 2;" />`
        : ''
    }
  `;

  const kepalaImgHtml = `
    ${
      kepala.stampImageUrl
        ? `<img src="${escapeHtml(kepala.stampImageUrl)}" alt="Stempel" style="max-height: ${Math.max(36, gapHeightPx - 6)}px; max-width: 52px; object-fit: contain; opacity: 0.78; position: absolute; left: 54%; transform: translateX(-50%); z-index: 1;" />`
        : ''
    }
    ${
      kepala.signatureImageUrl
        ? `<img src="${escapeHtml(kepala.signatureImageUrl)}" alt="TTD ${escapeHtml(kepala.nama)}" style="max-height: ${Math.max(36, gapHeightPx - 6)}px; max-width: 130px; object-fit: contain; position: relative; z-index: 2;" />`
        : ''
    }
  `;

  return `
    <div class="organoleptik-sig-block" style="width: 100%; margin-top: 22px; page-break-inside: avoid; font-size: 10pt; color: #0f172a; font-family: &quot;Times New Roman&quot;, Times, serif;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 28px; width: 100%;">
        <div style="text-align: left; display: flex; flex-direction: column; align-items: flex-start; min-width: 200px;">
          <div style="line-height: 1.38;">
            <div style="font-weight: 400;">${escapeHtml(pengawas.roleLabel)}</div>
            <div style="font-weight: 400;">${escapeHtml(pengawas.jabatan)}</div>
          </div>
          <div style="position: relative; height: ${gapHeightPx}px; width: 100%; display: flex; align-items: center; justify-content: flex-start; margin: 4px 0;">
            ${pengawasImgHtml}
          </div>
          <div style="font-weight: 700; text-align: left;">${escapeHtml(formatParenSignerName(pengawas.nama))}</div>
        </div>

        <div style="text-align: center; display: flex; flex-direction: column; align-items: center; min-width: 210px;">
          <div style="line-height: 1.38;">
            <div style="font-weight: 400;">&nbsp;</div>
            <div style="font-weight: 400;">Pemeriksa</div>
          </div>
          <div style="position: relative; height: ${gapHeightPx}px; width: 100%; margin: 4px 0;"></div>
          <div style="font-weight: 700; text-align: center; white-space: nowrap;">${PEMERIKSA_EMPTY_NAME}</div>
        </div>
      </div>

      <div style="margin-top: 22px; width: 100%; display: flex; flex-direction: column; align-items: center; text-align: center;">
        <div style="line-height: 1.38; text-align: center;">
          <div style="font-weight: 400;">Mengetahui</div>
          <div style="font-weight: 400;">${escapeHtml(kepala.jabatan)}</div>
        </div>
        <div style="position: relative; height: ${gapHeightPx}px; width: 220px; display: flex; align-items: center; justify-content: center; margin: 4px 0;">
          ${kepalaImgHtml}
        </div>
        <div style="font-weight: 700; text-align: center;">${escapeHtml(formatParenSignerName(kepala.nama))}</div>
      </div>
    </div>
  `;
};

/**
 * Generates an isolated A4 portrait HTML document containing ONLY the
 * Checklist Uji Organoleptik attachment (starting strictly from Kop Surat)
 * and prints it via hidden iframe so no parent page UI/sidebar/tabs leak into print out.
 */
export const printOrganoleptikA4 = async (data: OrganoleptikPrintData): Promise<void> => {
  const config = await resolveMasterDocumentTemplateConfig(data.templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;
  const kopHtml = buildMasterKopHtml(config, logoSrc);
  const divisiList = await fetchMasterDivisiList();
  const officialSigners = resolveGiziReportSigners(divisiList, config);
  const sigBlockHtml = buildOrganoleptikSignatureHtml(officialSigners, 54);

  const displayRows =
    data.rows.length > 0
      ? data.rows
      : Array.from({ length: 6 }, (_, i) => ({
          no: i + 1,
          namaMakanan: '',
          rasa: '',
          warna: '',
          aroma: '',
          tekstur: '',
          statusWaktu: '',
          ket: ''
        }));

  const rowsHtml = displayRows
    .map(
      (row) => `
      <tr>
        <td class="col-center">${row.no}</td>
        <td class="col-left">${escapeHtml(row.namaMakanan)}</td>
        <td class="col-center">${escapeHtml(row.rasa)}</td>
        <td class="col-center">${escapeHtml(row.warna)}</td>
        <td class="col-center">${escapeHtml(row.aroma)}</td>
        <td class="col-center">${escapeHtml(row.tekstur)}</td>
        <td class="col-center col-small">${escapeHtml(row.statusWaktu)}</td>
        <td class="col-center">${escapeHtml(row.ket)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Checklist Uji Organoleptik - ${escapeHtml(data.tanggalPemeriksaan || 'SPPG')}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 18mm 14mm 18mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: "Times New Roman", Times, serif;
      font-size: 11pt;
      line-height: 1.35;
    }
    .sheet {
      width: 100%;
    }
    .kop-surat {
      display: flex;
      align-items: center;
      gap: 14px;
      border-bottom: 2px solid #000000;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .kop-logo {
      width: 64px;
      height: 64px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .kop-text {
      flex: 1;
      text-align: left;
    }
    .kop-text h1 {
      margin: 0;
      font-size: 13.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .kop-text h1 span {
      font-style: italic;
      font-weight: 600;
    }
    .kop-text .sub1 {
      margin: 2px 0 0 0;
      font-size: 10.5pt;
      font-weight: 600;
      text-transform: uppercase;
    }
    .kop-text .sub2 {
      margin: 1px 0 0 0;
      font-size: 9.5pt;
      font-weight: 600;
      text-transform: uppercase;
    }
    .kop-text .addr {
      margin: 2px 0 0 0;
      font-size: 8.5pt;
    }
    .doc-title {
      text-align: center;
      font-size: 12pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 0 0 12px 0;
    }
    .identitas {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 10.5pt;
    }
    .identitas td {
      padding: 2px 0;
      vertical-align: top;
      border: none;
    }
    .identitas .lbl {
      width: 165px;
    }
    .identitas .sep {
      width: 14px;
    }
    .identitas .val {
      font-weight: 600;
    }
    .identitas .val-normal {
      font-weight: 400;
    }
    .u-bold {
      font-weight: 700;
      text-decoration: underline;
    }
    .checklist {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      font-size: 10pt;
    }
    .checklist th,
    .checklist td {
      border: 1px solid #000000;
      padding: 5px 6px;
      vertical-align: middle;
    }
    .checklist th {
      font-weight: 700;
      text-align: center;
      background: #ffffff;
    }
    .col-center {
      text-align: center;
    }
    .col-left {
      text-align: left;
    }
    .col-small {
      font-size: 9.5pt;
    }
    .notes {
      font-size: 9.5pt;
      margin-bottom: 18px;
    }
    .notes p {
      margin: 0 0 3px 0;
      font-weight: 600;
    }
    .notes ol {
      margin: 0 0 10px 0;
      padding-left: 20px;
    }
    .notes li {
      margin-bottom: 2px;
    }
    .skor-grid {
      display: grid;
      grid-template-columns: 85px 10px 1fr;
      padding-left: 6px;
      row-gap: 1px;
    }
    ${REPEATING_KOP_PRINT_CSS}
  </style>
</head>
<body>
  <div class="sheet">
    ${wrapPrintBodyWithRepeatingKop(
      kopHtml,
      `
    <h2 class="doc-title">CHECKLIST UJI ORGANOLEPTIK</h2>

    <table class="identitas">
      <tbody>
        <tr>
          <td class="lbl">Nama Pemeriksa</td>
          <td class="sep">:</td>
          <td class="val">${escapeHtml(data.namaPemeriksa)}</td>
        </tr>
        <tr>
          <td class="lbl">Tempat Pemeriksaan</td>
          <td class="sep">:</td>
          <td class="val-normal">
            <span class="${data.tempatPemeriksaan === 'SPPG' ? 'u-bold' : ''}">SPPG</span> /
            <span class="${data.tempatPemeriksaan === 'Satuan Pendidikan' ? 'u-bold' : ''}">Satuan Pendidikan</span> /
            <span class="${data.tempatPemeriksaan === 'Posyandu/Lainnya' ? 'u-bold' : ''}">Posyandu/Lainnya</span>
          </td>
        </tr>
        <tr>
          <td class="lbl">Nama Tempat Pemeriksa</td>
          <td class="sep">:</td>
          <td class="val">${escapeHtml(data.namaTempatPemeriksa)}</td>
        </tr>
        <tr>
          <td class="lbl">Tanggal Pemeriksaan</td>
          <td class="sep">:</td>
          <td class="val">${escapeHtml(data.tanggalFormatted)}</td>
        </tr>
        <tr>
          <td class="lbl">Waktu Pemeriksaan</td>
          <td class="sep">:</td>
          <td class="val">${escapeHtml(data.waktuPemeriksaan)}</td>
        </tr>
      </tbody>
    </table>

    <table class="checklist">
      <thead>
        <tr>
          <th rowspan="2" style="width: 34px;">No</th>
          <th rowspan="2">Nama Makanan</th>
          <th colspan="4">Hasil Pemeriksaan (diberi skor 1-5)</th>
          <th rowspan="2" style="width: 132px; line-height: 1.2;">Sebelum Pengantaran/saat tiba di lokasi/sebelum dikonsumsi</th>
          <th rowspan="2" style="width: 66px;">KET</th>
        </tr>
        <tr>
          <th style="width: 44px;">Rasa</th>
          <th style="width: 44px;">Warna</th>
          <th style="width: 44px;">Aroma</th>
          <th style="width: 44px;">Tekstur</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr>
          <td colspan="6" style="text-align: center; font-weight: 700; padding: 6px;">Kesimpulan Menu MBG</td>
          <td style="text-align: center; font-weight: 600; padding: 6px;">Tidak/Aman dikonsumsi</td>
          <td></td>
        </tr>
      </tbody>
    </table>

    <div class="notes">
      <p>Catatan :</p>
      <ol>
        <li>Silakan dipilih salah satu untuk pengisian hasil pelaksanaan uji organoleptic (Sebelum Pengantaran/Saat tiba di Lokasi/Sebelum dikonsumsi)</li>
        <li>Form dibawa oleh supir untuk diberikan ke penanggung jawab program MBG dan diambil Kembali bersamaan dengan pengambilan ompreng MBG, dan dibawa Kembali ke SPPG.</li>
      </ol>
      <p>Skor :</p>
      <div class="skor-grid">
        <span>Sangat baik</span><span>:</span><span>5</span>
        <span>Baik</span><span>:</span><span>4</span>
        <span>Cukup</span><span>:</span><span>3</span>
        <span>Kurang</span><span>:</span><span>2</span>
        <span>Tidak baik</span><span>:</span><span>1</span>
      </div>
    </div>

    ${sigBlockHtml}
    `
    )}
  </div>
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

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.print();
    }
    setTimeout(() => {
      try {
        document.body.removeChild(iframe);
      } catch {
        // Ignore cleanup failure
      }
    }, 2500);
  }, 250);
};

/**
 * Downloads the exact A4 Checklist Uji Organoleptik as a Times New Roman PDF file.
 */
export const downloadOrganoleptikPdf = async (data: OrganoleptikPrintData): Promise<void> => {
  const config = await resolveMasterDocumentTemplateConfig(data.templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));
  const divisiList = await fetchMasterDivisiList();
  const officialSigners = resolveGiziReportSigners(divisiList, config);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;

  // 1. Kop Surat dari Master Template Dokumen (berulang tiap halaman)
  const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 11,
    compact: false,
    extraAfterKopMm: 2
  });
  const afterKopY = kopCtrl.firstAfterKopY;

  // 2. Judul
  const titleY = afterKopY + 2;
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.text('CHECKLIST UJI ORGANOLEPTIK', pageWidth / 2, titleY, { align: 'center' });

  // 3. Identitas Pemeriksaan
  let y = titleY + 6.5;
  const labelX = marginX;
  const colonX = marginX + 43;
  const valX = marginX + 46;
  const lineStep = 5.2;

  const drawIdentityRow = (label: string, value: string, boldValue = true) => {
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(label, labelX, y);
    doc.text(':', colonX, y);
    doc.setFont('times', boldValue ? 'bold' : 'normal');
    doc.text(value || '', valX, y);
    y += lineStep;
  };

  drawIdentityRow('Nama Pemeriksa', data.namaPemeriksa);
  drawIdentityRow('Tempat Pemeriksaan', 'SPPG / Satuan Pendidikan / Posyandu/Lainnya', false);
  drawIdentityRow('Nama Tempat Pemeriksa', data.namaTempatPemeriksa);
  drawIdentityRow('Tanggal Pemeriksaan', data.tanggalFormatted);
  drawIdentityRow('Waktu Pemeriksaan', data.waktuPemeriksaan);

  y += 2;

  // 4. Tabel Checklist Uji Organoleptik
  const displayRows =
    data.rows.length > 0
      ? data.rows
      : Array.from({ length: 6 }, (_, i) => ({
          no: i + 1,
          namaMakanan: '',
          rasa: '',
          warna: '',
          aroma: '',
          tekstur: '',
          statusWaktu: '',
          ket: ''
        }));

  const tableBody: any[] = displayRows.map((row) => [
    String(row.no),
    row.namaMakanan || '',
    row.rasa || '',
    row.warna || '',
    row.aroma || '',
    row.tekstur || '',
    row.statusWaktu || '',
    row.ket || ''
  ]);

  tableBody.push([
    {
      content: 'Kesimpulan Menu MBG',
      colSpan: 6,
      styles: { halign: 'center', fontStyle: 'bold' }
    },
    {
      content: 'Tidak/Aman dikonsumsi',
      styles: { halign: 'center', fontStyle: 'bold' }
    },
    ''
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, top: kopCtrl.kopMarginTop, bottom: 16 },
    didDrawPage: () => {
      kopCtrl.ensureKopOnCurrentPage();
    },
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 9.5,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      cellPadding: 1.8,
      valign: 'middle'
    },
    headStyles: {
      font: 'times',
      fontStyle: 'bold',
      fontSize: 9.5,
      fillColor: [255, 255, 255],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.25,
      halign: 'center',
      valign: 'middle'
    },
    head: [
      [
        { content: 'No', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
        { content: 'Nama Makanan', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
        { content: 'Hasil Pemeriksaan (diberi skor 1-5)', colSpan: 4, styles: { halign: 'center', valign: 'middle' } },
        {
          content: 'Sebelum Pengantaran/saat tiba di lokasi/sebelum dikonsumsi',
          rowSpan: 2,
          styles: { halign: 'center', valign: 'middle', fontSize: 8.5 }
        },
        { content: 'KET', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } }
      ],
      [
        { content: 'Rasa', styles: { halign: 'center' } },
        { content: 'Warna', styles: { halign: 'center' } },
        { content: 'Aroma', styles: { halign: 'center' } },
        { content: 'Tekstur', styles: { halign: 'center' } }
      ]
    ],
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 50, halign: 'left' },
      2: { cellWidth: 13, halign: 'center' },
      3: { cellWidth: 13, halign: 'center' },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 42, halign: 'center', fontSize: 8.5 },
      7: { cellWidth: contentWidth - 156, halign: 'center' }
    },
    body: tableBody
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || y + 55) + 5;

  // 5. Catatan & Skor
  let ny = finalY;
  if (ny + 45 > doc.internal.pageSize.getHeight() - 14) {
    ny = kopCtrl.addPageWithKop();
  }
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text('Catatan :', marginX, ny);
  ny += 4.5;

  doc.setFont('times', 'normal');
  const note1 = doc.splitTextToSize(
    '1. Silakan dipilih salah satu untuk pengisian hasil pelaksanaan uji organoleptic (Sebelum Pengantaran/Saat tiba di Lokasi/Sebelum dikonsumsi)',
    contentWidth - 4
  );
  doc.text(note1, marginX + 4, ny);
  ny += note1.length * 4;

  const note2 = doc.splitTextToSize(
    '2. Form dibawa oleh supir untuk diberikan ke penanggung jawab program MBG dan diambil Kembali bersamaan dengan pengambilan ompreng MBG, dan dibawa Kembali ke SPPG.',
    contentWidth - 4
  );
  doc.text(note2, marginX + 4, ny);
  ny += note2.length * 4 + 3;

  doc.setFont('times', 'bold');
  doc.text('Skor :', marginX, ny);
  ny += 4.5;

  doc.setFont('times', 'normal');
  const skors: Array<[string, string]> = [
    ['Sangat baik', '5'],
    ['Baik', '4'],
    ['Cukup', '3'],
    ['Kurang', '2'],
    ['Tidak baik', '1']
  ];
  for (const [label, score] of skors) {
    doc.text(label, marginX + 4, ny);
    doc.text(':', marginX + 27, ny);
    doc.text(score, marginX + 30, ny);
    ny += 4.2;
  }

  // 6. Tanda Tangan: Pengawas Gizi (kiri), Pemeriksa (kanan, titik-titik), Kepala SPPG (paling bawah tengah)
  const pengawas = officialSigners.col1;
  const kepala = officialSigners.col2;
  const sigSpaceMm = 18;
  const totalSigHeightMm = 66;
  const pageHeight = doc.internal.pageSize.getHeight();
  const bottomMargin = 14;

  let sigY = ny + 7;
  if (sigY + totalSigHeightMm > pageHeight - bottomMargin) {
    doc.addPage();
    sigY = kopCtrl.ensureKopOnCurrentPage() + 4;
  }

  const labelY = sigY;
  const jabatanY = labelY + 4.5;
  const nameY = jabatanY + sigSpaceMm;
  const rightCenterX = pageWidth - marginX - 28;
  const centerX = pageWidth / 2;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);

  // Kiri: Pengawas Gizi (seperti yang sudah ada)
  doc.setFont('times', 'normal');
  doc.text(pengawas.roleLabel, marginX, labelY);
  doc.text(pengawas.jabatan, marginX, jabatanY);

  if (pengawas.signatureImageUrl) {
    try {
      const sigPng = await loadImageAsPngDataUrl(pengawas.signatureImageUrl);
      if (sigPng) {
        doc.addImage(sigPng, 'PNG', marginX, jabatanY + 2, 26, Math.max(10, sigSpaceMm - 5));
      }
    } catch {
      // ignore invalid signature image
    }
  }

  doc.setFont('times', 'bold');
  doc.text(formatParenSignerName(pengawas.nama), marginX, nameY);

  // Kanan: Pemeriksa (nama kosong dikasih titik-titik)
  doc.setFont('times', 'normal');
  doc.text('Pemeriksa', rightCenterX, jabatanY, { align: 'center' });
  doc.setFont('times', 'bold');
  doc.text(PEMERIKSA_EMPTY_NAME, rightCenterX, nameY, { align: 'center' });

  // Paling bawah di tengah: Kepala SPPG
  const kLabelY = nameY + 10;
  const kJabatanY = kLabelY + 4.5;
  const kNameY = kJabatanY + sigSpaceMm;

  doc.setFont('times', 'normal');
  doc.text('Mengetahui', centerX, kLabelY, { align: 'center' });
  doc.text(kepala.jabatan, centerX, kJabatanY, { align: 'center' });

  if (kepala.signatureImageUrl) {
    try {
      const kSigPng = await loadImageAsPngDataUrl(kepala.signatureImageUrl);
      if (kSigPng) {
        doc.addImage(kSigPng, 'PNG', centerX - 13, kJabatanY + 2, 26, Math.max(10, sigSpaceMm - 5));
      }
    } catch {
      // ignore invalid signature image
    }
  }

  doc.setFont('times', 'bold');
  doc.text(formatParenSignerName(kepala.nama), centerX, kNameY, { align: 'center' });

  const fileDate = data.tanggalPemeriksaan || new Date().toISOString().split('T')[0];
  doc.save(`Checklist_Uji_Organoleptik_${fileDate}.pdf`);
};
