import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  GajiKaryawanRecord,
  GajiStafRecord,
  InsentifPicRecord,
  InsentifFasilitasRecord
} from '../types/akuntan';
import {
  DEFAULT_MASTER_TEMPLATE_CONFIG,
  MasterDocumentTemplateConfig,
  MasterSignature
} from '../types/documentTemplate';
import { MasterDivisi } from '../types';
import {
  resolveBastFasilitasSigners,
  fetchMasterDivisiList,
  resolveOfficialReportSigners,
  buildOfficialThreeColumnSignatureHtml,
  drawOfficialThreeColumnSignaturePdf
} from './divisiDistribusiHelper';
import { safeParseJson } from '../lib/safeJson';

/**
 * Konversi angka rupiah ke kalimat teks Indonesia (Terbilang)
 */
export function terbilang(n: number): string {
  const bilangan = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas'
  ];

  const val = Math.floor(Math.abs(n));

  if (val < 12) {
    return bilangan[val];
  } else if (val < 20) {
    return terbilang(val - 10) + ' Belas';
  } else if (val < 100) {
    return (
      terbilang(Math.floor(val / 10)) +
      ' Puluh ' +
      bilangan[val % 10]
    ).trim();
  } else if (val < 200) {
    return ('Seratus ' + terbilang(val - 100)).trim();
  } else if (val < 1000) {
    return (
      terbilang(Math.floor(val / 100)) +
      ' Ratus ' +
      terbilang(val % 100)
    ).trim();
  } else if (val < 2000) {
    return ('Seribu ' + terbilang(val - 1000)).trim();
  } else if (val < 1000000) {
    return (
      terbilang(Math.floor(val / 1000)) +
      ' Ribu ' +
      terbilang(val % 1000)
    ).trim();
  } else if (val < 1000000000) {
    return (
      terbilang(Math.floor(val / 1000000)) +
      ' Juta ' +
      terbilang(val % 1000000)
    ).trim();
  } else if (val < 1000000000000) {
    return (
      terbilang(Math.floor(val / 1000000000)) +
      ' Miliar ' +
      terbilang(val % 1000000000)
    ).trim();
  }
  return 'Nol';
}

export function formatRupiah(val: number): string {
  return 'Rp ' + Number(val || 0).toLocaleString('id-ID');
}

/**
 * GENERATE SLIP GAJI PDF
 */
export async function generateSlipGajiPdf(
  record: GajiKaryawanRecord | GajiStafRecord,
  tipe: 'KARYAWAN' | 'STAF',
  templateConfig?: MasterDocumentTemplateConfig
) {
  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
    marginLeft: 14,
    marginRight: 14,
    topY: 10,
    compact: false,
    extraAfterKopMm: 2
  });

  const infoY = kopCtrl.firstAfterKopY + 1;
  // Document Info Box
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(`BUKTI PEMBAYARAN PENGHASILAN (SLIP GAJI ${tipe})`, 14, infoY);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Nomor Slip  : ${record.nomorSlip}`, 14, infoY + 6);
  doc.text(`Periode      : ${record.periode}`, 14, infoY + 11);
  doc.text(`Tanggal Bayar: ${record.tanggalBayar}`, 14, infoY + 16);

  doc.text(`Nama Lengkap : ${record.nama}`, 120, infoY + 6);
  doc.text(`NIK / ID      : ${record.nik}`, 120, infoY + 11);
  doc.text(`Jabatan       : ${record.jabatan}`, 120, infoY + 16);

  // Income & Deduction breakdown table
  const earnings: any[] = [];
  const deductions: any[] = [];

  earnings.push(['Gaji Pokok', formatRupiah(record.gajiPokok)]);

  if ('tunjanganHadir' in record && record.tunjanganHadir) {
    earnings.push(['Tunjangan Kehadiran', formatRupiah(record.tunjanganHadir)]);
  }
  if ('tunjanganJabatan' in record && record.tunjanganJabatan) {
    earnings.push(['Tunjangan Jabatan', formatRupiah(record.tunjanganJabatan)]);
  }
  if ('tunjanganTransport' in record && record.tunjanganTransport) {
    earnings.push(['Tunjangan Transport', formatRupiah(record.tunjanganTransport)]);
  }
  if ('uangMakan' in record && record.uangMakan) {
    earnings.push(['Uang Makan', formatRupiah(record.uangMakan)]);
  }
  if ('uangLembur' in record && record.uangLembur) {
    earnings.push(['Uang Lembur', formatRupiah(record.uangLembur)]);
  }
  if ('lembur' in record && record.lembur) {
    earnings.push(['Uang Lembur', formatRupiah(record.lembur)]);
  }
  if ('bonusKinerja' in record && record.bonusKinerja) {
    earnings.push(['Bonus Kinerja', formatRupiah(record.bonusKinerja)]);
  }

  // Deductions
  if (record.potonganBpjs) {
    deductions.push(['Potongan BPJS', formatRupiah(record.potonganBpjs)]);
  }
  if ('potonganAbsensi' in record && record.potonganAbsensi) {
    deductions.push(['Potongan Absensi', formatRupiah(record.potonganAbsensi)]);
  }
  if ('potonganPph21' in record && record.potonganPph21) {
    deductions.push(['Potongan PPh 21', formatRupiah(record.potonganPph21)]);
  }
  if (deductions.length === 0) {
    deductions.push(['Tidak ada potongan', 'Rp 0']);
  }

  const maxRows = Math.max(earnings.length, deductions.length);
  const tableBody: any[] = [];

  for (let i = 0; i < maxRows; i++) {
    const e = earnings[i] || ['', ''];
    const d = deductions[i] || ['', ''];
    tableBody.push([e[0], e[1], d[0], d[1]]);
  }

  tableBody.push([
    'TOTAL PENERIMAAN (A)',
    formatRupiah(record.totalPenerimaan),
    'TOTAL POTONGAN (B)',
    formatRupiah(record.totalPotongan)
  ]);

  autoTable(doc, {
    startY: infoY + 21,
    head: [
      [
        { content: 'PENERIMAAN (EARNINGS)', colSpan: 2, styles: { halign: 'center', fillColor: [13, 148, 136] } },
        { content: 'POTONGAN (DEDUCTIONS)', colSpan: 2, styles: { halign: 'center', fillColor: [225, 29, 72] } }
      ],
      ['Komponen', 'Nominal', 'Komponen', 'Nominal']
    ],
    body: tableBody,
    theme: 'grid',
    headStyles: {
      fontSize: 8.5,
      textColor: 255,
      fontStyle: 'bold'
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59]
    },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
      2: { cellWidth: 55 },
      3: { cellWidth: 35, halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.row.index === maxRows) {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.fontStyle = 'bold';
      }
    },
    margin: { left: 14, right: 14, top: kopCtrl.kopMarginTop, bottom: 16 },
    didDrawPage: () => {
      kopCtrl.ensureKopOnCurrentPage();
    }
  });

  let finalY = (doc as any).lastAutoTable?.finalY || infoY + 95;
  const pageHeight = doc.internal.pageSize.getHeight();
  if (finalY + 72 > pageHeight - 12) {
    finalY = kopCtrl.addPageWithKop() - 4;
  }

  // Take Home Pay Box
  doc.setFillColor(236, 253, 245); // emerald-50
  doc.setDrawColor(16, 185, 129); // emerald-500
  doc.roundedRect(14, finalY + 4, 182, 22, 3, 3, 'FD');

  doc.setFontSize(10);
  doc.setTextColor(6, 78, 59);
  doc.setFont('helvetica', 'bold');
  doc.text('GAJI BERSIH (TAKE HOME PAY):', 20, finalY + 12);
  doc.setFontSize(13);
  doc.text(formatRupiah(record.gajiBersih), 115, finalY + 12);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(51, 65, 85);
  doc.text(`Terbilang: "# ${terbilang(record.gajiBersih)} Rupiah #"`, 20, finalY + 20);

  // Signatures
  const sigY = finalY + 36;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);

  doc.text('Penerima Gaji,', 25, sigY);
  doc.text(`( ${record.nama} )`, 25, sigY + 25);
  doc.text(`NIK. ${record.nik}`, 25, sigY + 29);

  doc.text('Bagian Keuangan / Akuntan SPPG,', 130, sigY);
  doc.text('( Bagian Keuangan SPPG )', 130, sigY + 25);
  doc.text('Status: LUNAS TRANSFER', 130, sigY + 29);

  doc.save(`Slip_Gaji_${tipe}_${record.nama.replace(/\s+/g, '_')}_${record.periode.replace(/\s+/g, '_')}.pdf`);
}

/**
 * GENERATE SLIP GAJI EXCEL
 */
export function generateSlipGajiExcel(
  records: (GajiKaryawanRecord | GajiStafRecord)[],
  sheetTitle: string
) {
  const wb = XLSX.utils.book_new();
  const rows: any[] = [];

  rows.push(['BADAN GIZI NASIONAL - SATUAN PELAYANAN PROGRAM GIZI (SPPG)']);
  rows.push([`REKAPITULASI PEMBAYARAN GAJI: ${sheetTitle.toUpperCase()}`]);
  rows.push([`Tanggal Export: ${new Date().toLocaleDateString('id-ID')}`]);
  rows.push([]);

  rows.push([
    'No',
    'Nomor Slip',
    'NIK',
    'Nama Lengkap',
    'Jabatan',
    'Gaji Pokok (Rp)',
    'Total Penerimaan (Rp)',
    'Total Potongan (Rp)',
    'Gaji Bersih / THP (Rp)',
    'Terbilang',
    'Periode',
    'Status Pembayaran',
    'Rekening Bank'
  ]);

  records.forEach((r, idx) => {
    rows.push([
      idx + 1,
      r.nomorSlip,
      r.nik,
      r.nama,
      r.jabatan,
      r.gajiPokok,
      r.totalPenerimaan,
      r.totalPotongan,
      r.gajiBersih,
      `${terbilang(r.gajiBersih)} Rupiah`,
      r.periode,
      r.statusBayar,
      r.rekeningBank
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 16 },
    { wch: 25 },
    { wch: 25 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 35 },
    { wch: 16 },
    { wch: 16 },
    { wch: 22 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 30));
  XLSX.writeFile(wb, `Rekap_Gaji_${sheetTitle.replace(/\s+/g, '_')}.xlsx`);
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const formatTanggalIndo = (dateStr?: string): string => {
  if (!dateStr) {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }
  const isoMatch = String(dateStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    }
  }
  return dateStr;
};

const mergeMasterTemplateConfig = (
  incoming?: Partial<MasterDocumentTemplateConfig> | null
): MasterDocumentTemplateConfig => {
  if (!incoming || typeof incoming !== 'object') {
    return DEFAULT_MASTER_TEMPLATE_CONFIG;
  }
  return {
    ...DEFAULT_MASTER_TEMPLATE_CONFIG,
    ...incoming,
    profile: {
      ...DEFAULT_MASTER_TEMPLATE_CONFIG.profile,
      ...(incoming.profile || {})
    },
    letterhead: {
      ...DEFAULT_MASTER_TEMPLATE_CONFIG.letterhead,
      ...(incoming.letterhead || {})
    },
    format: {
      ...DEFAULT_MASTER_TEMPLATE_CONFIG.format,
      ...(incoming.format || {})
    },
    footer: {
      ...DEFAULT_MASTER_TEMPLATE_CONFIG.footer,
      ...(incoming.footer || {})
    },
    numbering: {
      ...DEFAULT_MASTER_TEMPLATE_CONFIG.numbering,
      ...(incoming.numbering || {}),
      currentCounters: {
        ...DEFAULT_MASTER_TEMPLATE_CONFIG.numbering.currentCounters,
        ...(incoming.numbering?.currentCounters || {})
      }
    },
    signatures: Array.isArray(incoming.signatures)
      ? incoming.signatures
      : DEFAULT_MASTER_TEMPLATE_CONFIG.signatures,
    documentTypes: Array.isArray(incoming.documentTypes)
      ? incoming.documentTypes
      : DEFAULT_MASTER_TEMPLATE_CONFIG.documentTypes
  };
};

export async function resolveMasterDocumentTemplateConfig(
  provided?: MasterDocumentTemplateConfig
): Promise<MasterDocumentTemplateConfig> {
  if (provided) {
    return mergeMasterTemplateConfig(provided);
  }
  try {
    const res = await fetch('/api/v1/document-template');
    if (res.ok) {
      const json = await safeParseJson<{ success?: boolean; data?: MasterDocumentTemplateConfig }>(res);
      if (json?.success && json.data) {
        return mergeMasterTemplateConfig(json.data);
      }
    }
  } catch {
    // fallback to default config when offline or unavailable
  }
  return DEFAULT_MASTER_TEMPLATE_CONFIG;
}

export const resolveLetterheadLogoUrl = (logoUrl?: string): string => {
  if (!logoUrl || logoUrl === '/badan_gizi_logo.jpg') {
    return '/badan-gizi-nasional-seeklogo.png';
  }
  return logoUrl;
};

export const loadImageAsPngDataUrl = async (url?: string): Promise<string> => {
  const cleaned = String(url || '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('data:image/')) return cleaned;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 128;
        canvas.height = img.naturalHeight || img.height || 128;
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
    img.src = cleaned;
  });
};

const getImageFormatFromDataUrl = (dataUrl: string): 'PNG' | 'JPEG' => {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  return 'PNG';
};

const hexToRgb = (hex?: string): [number, number, number] => {
  const clean = String(hex || '#0f172a').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if ([r, g, b].every((n) => Number.isFinite(n))) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if ([r, g, b].every((n) => Number.isFinite(n))) return [r, g, b];
  }
  return [15, 23, 42];
};

const mapFontFamilyToPdf = (fontFamily?: string): 'helvetica' | 'times' | 'courier' => {
  const lower = String(fontFamily || '').toLowerCase();
  if (lower.includes('times') || lower.includes('serif')) return 'times';
  if (lower.includes('courier') || lower.includes('mono')) return 'courier';
  return 'helvetica';
};

export const resolveFullAddressFromTemplate = (config: MasterDocumentTemplateConfig): string => {
  const { letterhead, profile } = config;
  if (letterhead.alamatLengkap && letterhead.alamatLengkap.trim()) {
    return letterhead.alamatLengkap.trim();
  }
  const parts = [
    profile.alamat ? `${profile.alamat}${profile.rtRw ? ` RT/RW ${profile.rtRw}` : ''}` : '',
    profile.desa ? `Desa ${profile.desa}` : '',
    profile.kecamatan ? `Kec. ${profile.kecamatan}` : '',
    profile.kabupaten || '',
    profile.provinsi ? `Prov. ${profile.provinsi}${profile.kodePos ? ` (${profile.kodePos})` : ''}` : ''
  ].filter(Boolean);
  return parts.join(', ');
};

export const resolveContactLineFromTemplate = (config: MasterDocumentTemplateConfig): string => {
  if (!config.letterhead.showContactInfo) return '';
  const { profile } = config;
  return [
    profile.nomorTelepon ? `Telp: ${profile.nomorTelepon}` : '',
    profile.email ? `Email: ${profile.email}` : '',
    profile.website ? `Web: ${profile.website}` : ''
  ]
    .filter(Boolean)
    .join(' • ');
};

export const resolveActiveSignaturesFromTemplate = (config: MasterDocumentTemplateConfig): MasterSignature[] => {
  const active = (config.signatures || [])
    .filter((s) => s.isActive !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  if (active.length > 0) return active.slice(0, 3);
  return [
    {
      id: 'FALLBACK-AKUNTAN',
      nama: 'Akuntan / Bagian Keuangan SPPG',
      jabatan: 'Akuntan / Bendahara SPPG',
      keterangan: 'Disusun Oleh',
      isActive: true,
      isDefault: true,
      order: 1
    },
    {
      id: 'FALLBACK-KA-SPPG',
      nama: config.profile.penanggungJawabNama || 'Kepala SPPG',
      jabatan: config.profile.penanggungJawabJabatan || 'Kepala SPPG',
      nip: config.profile.penanggungJawabNip,
      keterangan: 'Mengetahui / Menyetujui',
      isActive: true,
      isDefault: true,
      order: 2
    }
  ];
};

export const buildMasterKopHtml = (config: MasterDocumentTemplateConfig, logoSrc: string): string => {
  const lh = config.letterhead;
  const profile = config.profile;
  const fullAddress = resolveFullAddressFromTemplate(config);
  const contactLine = resolveContactLineFromTemplate(config);

  const instansi = lh.namaInstansi || profile.namaInstansi;
  const sppg = lh.namaSppg || profile.namaSppg;
  const yayasan = lh.namaYayasan || profile.namaYayasan;

  const isCenterLogo = lh.logoPosition === 'center';
  const isRightLogo = lh.logoPosition === 'right';
  const alignCss = lh.textAlign === 'left' ? 'left' : lh.textAlign === 'right' ? 'right' : 'center';
  const fontCss =
    lh.fontFamily && lh.fontFamily !== 'inherit'
      ? lh.fontFamily
      : 'Arial, Helvetica, sans-serif';
  const lineHeightCss =
    lh.lineSpacing === 'relaxed' ? '1.45' : lh.lineSpacing === 'normal' ? '1.3' : '1.18';
  const logoSizePx = Math.max(40, Math.min(96, Number(lh.logoSize) || 68));
  const gapPx = Math.max(8, Number(lh.gapLogoWithText) || 16);
  const borderColor = lh.borderColor || '#0f172a';
  const borderThickness = Math.max(1, Number(lh.borderThickness) || 3);
  const borderStyle = lh.borderStyle || 'double';
  const kopMarginBottom = Math.max(8, Number(lh.kopMarginBottom) || 16);

  const logoHtml =
    lh.showLogo && logoSrc
      ? `<div style="flex-shrink:0;display:flex;align-items:center;justify-content:center;">
           <img src="${escapeHtml(logoSrc)}" alt="Logo Instansi" style="width:${logoSizePx}px;height:${logoSizePx}px;object-fit:contain;display:block;" />
         </div>`
      : '';

  const textHtml = `
    <div style="flex:1;min-width:0;text-align:${alignCss};line-height:${lineHeightCss};">
      <div style="text-transform:uppercase;letter-spacing:0.2px;font-size:${lh.instansiFontSize || 15}px;font-weight:${lh.isBoldInstansi ? '800' : '500'};color:#020617;">
        ${escapeHtml(instansi)}
      </div>
      <div style="text-transform:uppercase;margin-top:2px;font-size:${lh.sppgFontSize || 13}px;font-weight:${lh.isBoldSppg ? '700' : '400'};color:#0f172a;">
        ${escapeHtml(sppg)}
      </div>
      ${
        yayasan
          ? `<div style="margin-top:2px;font-size:${lh.yayasanFontSize || 12}px;font-weight:${lh.isBoldYayasan ? '600' : '400'};color:#1e293b;">
               ${escapeHtml(yayasan)}
             </div>`
          : ''
      }
      <div style="margin-top:3px;font-size:${lh.alamatFontSize || 10}px;font-style:${lh.isItalicAlamat ? 'italic' : 'normal'};color:#334155;">
        ${escapeHtml(fullAddress)}
      </div>
      ${
        contactLine
          ? `<div style="margin-top:2px;font-size:${Math.max((lh.alamatFontSize || 10) - 1, 8)}px;color:#475569;">
               ${escapeHtml(contactLine)}
             </div>`
          : ''
      }
    </div>
  `;

  const containerDirection = isCenterLogo
    ? 'flex-direction:column;justify-content:center;text-align:center;'
    : isRightLogo
    ? 'flex-direction:row-reverse;justify-content:space-between;'
    : 'flex-direction:row;justify-content:space-between;';

  const borderRuleHtml =
    borderStyle === 'double'
      ? `<div style="border-top:${borderThickness}px solid ${escapeHtml(borderColor)};border-bottom:1px solid ${escapeHtml(borderColor)};height:5px;margin-bottom:${kopMarginBottom}px;"></div>`
      : `<div style="border-bottom:${borderThickness}px ${escapeHtml(borderStyle)} ${escapeHtml(borderColor)};margin-bottom:${kopMarginBottom}px;"></div>`;

  return `
    <div style="font-family:${escapeHtml(fontCss)};width:100%;">
      <div style="display:flex;align-items:center;padding-bottom:10px;gap:${gapPx}px;${containerDirection}">
        ${logoHtml}
        ${textHtml}
      </div>
      ${borderRuleHtml}
    </div>
  `;
};

export const drawMasterKopResmiPdf = (
  doc: jsPDF,
  config: MasterDocumentTemplateConfig,
  logoDataUrl: string,
  options?: {
    marginLeft?: number;
    marginRight?: number;
    topY?: number;
    compact?: boolean;
  }
): number => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginLeft = options?.marginLeft ?? 14;
  const marginRight = options?.marginRight ?? 14;
  const topY = options?.topY ?? 10;
  const compact = Boolean(options?.compact);
  const contentWidth = pageWidth - marginLeft - marginRight;

  const lh = config.letterhead;
  const profile = config.profile;
  const pdfFont = mapFontFamilyToPdf(lh.fontFamily);
  const scaleFactor = compact ? 0.62 : 0.72;

  const instansiPt = Math.max(8.5, Math.min(14, (lh.instansiFontSize || 15) * scaleFactor));
  const sppgPt = Math.max(8, Math.min(12.5, (lh.sppgFontSize || 13) * scaleFactor));
  const yayasanPt = Math.max(7.5, Math.min(11.5, (lh.yayasanFontSize || 12) * scaleFactor));
  const alamatPt = Math.max(6.8, Math.min(9.5, (lh.alamatFontSize || 10) * scaleFactor));

  const logoSizeMm = lh.showLogo && logoDataUrl
    ? Math.max(11, Math.min(compact ? 17 : 22, (lh.logoSize || 68) * (compact ? 0.21 : 0.25)))
    : 0;

  const isCenterLogo = lh.logoPosition === 'center';
  const isRightLogo = lh.logoPosition === 'right';
  const textAlign = lh.textAlign === 'left' ? 'left' : lh.textAlign === 'right' ? 'right' : 'center';

  let textStartX = marginLeft;
  let textMaxWidth = contentWidth;
  if (logoSizeMm > 0 && !isCenterLogo) {
    const gapMm = compact ? 3.5 : 4.5;
    textMaxWidth = contentWidth - logoSizeMm - gapMm;
    textStartX = isRightLogo ? marginLeft : marginLeft + logoSizeMm + gapMm;
  }

  const textAnchorX =
    textAlign === 'left'
      ? textStartX
      : textAlign === 'right'
      ? textStartX + textMaxWidth
      : textStartX + textMaxWidth / 2;

  let cursorY = topY;

  if (logoSizeMm > 0 && isCenterLogo) {
    try {
      doc.addImage(
        logoDataUrl,
        getImageFormatFromDataUrl(logoDataUrl),
        pageWidth / 2 - logoSizeMm / 2,
        cursorY,
        logoSizeMm,
        logoSizeMm
      );
      cursorY += logoSizeMm + 3;
    } catch {
      // ignore invalid image
    }
  }

  const instansi = String(lh.namaInstansi || profile.namaInstansi || '').toUpperCase();
  const sppg = String(lh.namaSppg || profile.namaSppg || '').toUpperCase();
  const yayasan = String(lh.namaYayasan || profile.namaYayasan || '');
  const fullAddress = resolveFullAddressFromTemplate(config);
  const contactLine = resolveContactLineFromTemplate(config);

  let textY = cursorY + (compact ? 3.2 : 3.8);

  doc.setTextColor(2, 6, 23);
  doc.setFont(pdfFont, lh.isBoldInstansi ? 'bold' : 'normal');
  doc.setFontSize(instansiPt);
  const instansiLines = doc.splitTextToSize(instansi, textMaxWidth);
  doc.text(instansiLines, textAnchorX, textY, { align: textAlign });
  textY += instansiLines.length * (instansiPt * 0.39) + 0.8;

  doc.setTextColor(15, 23, 42);
  doc.setFont(pdfFont, lh.isBoldSppg ? 'bold' : 'normal');
  doc.setFontSize(sppgPt);
  const sppgLines = doc.splitTextToSize(sppg, textMaxWidth);
  doc.text(sppgLines, textAnchorX, textY, { align: textAlign });
  textY += sppgLines.length * (sppgPt * 0.39) + 0.7;

  if (yayasan) {
    doc.setTextColor(30, 41, 59);
    doc.setFont(pdfFont, lh.isBoldYayasan ? 'bold' : 'normal');
    doc.setFontSize(yayasanPt);
    const yayasanLines = doc.splitTextToSize(yayasan, textMaxWidth);
    doc.text(yayasanLines, textAnchorX, textY, { align: textAlign });
    textY += yayasanLines.length * (yayasanPt * 0.38) + 0.7;
  }

  doc.setTextColor(51, 65, 85);
  doc.setFont(pdfFont, lh.isItalicAlamat ? 'italic' : 'normal');
  doc.setFontSize(alamatPt);
  const addrLines = doc.splitTextToSize(fullAddress, textMaxWidth);
  doc.text(addrLines, textAnchorX, textY, { align: textAlign });
  textY += addrLines.length * (alamatPt * 0.38);

  if (contactLine) {
    textY += 0.6;
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(Math.max(6.2, alamatPt - 0.8));
    const contactLines = doc.splitTextToSize(contactLine, textMaxWidth);
    doc.text(contactLines, textAnchorX, textY, { align: textAlign });
    textY += contactLines.length * ((alamatPt - 0.8) * 0.38);
  }

  const blockBottomY = isCenterLogo
    ? textY + 1.5
    : Math.max(textY + 1.2, topY + logoSizeMm + 1.2);

  if (logoSizeMm > 0 && !isCenterLogo) {
    const logoX = isRightLogo ? pageWidth - marginRight - logoSizeMm : marginLeft;
    const logoY = topY + Math.max(0, (blockBottomY - topY - logoSizeMm) / 2 - 0.5);
    try {
      doc.addImage(logoDataUrl, getImageFormatFromDataUrl(logoDataUrl), logoX, logoY, logoSizeMm, logoSizeMm);
    } catch {
      // ignore invalid image
    }
  }

  // Border rule below Kop Resmi
  const [br, bg, bb] = hexToRgb(lh.borderColor || '#0f172a');
  doc.setDrawColor(br, bg, bb);
  const thicknessMm = Math.max(0.4, Math.min(1.2, (lh.borderThickness || 3) * 0.28));

  if (lh.borderStyle === 'dashed') {
    doc.setLineWidth(thicknessMm);
    (doc as any).setLineDashPattern?.([2, 1.5], 0);
    doc.line(marginLeft, blockBottomY, pageWidth - marginRight, blockBottomY);
    (doc as any).setLineDashPattern?.([], 0);
  } else if (lh.borderStyle === 'double') {
    doc.setLineWidth(thicknessMm);
    doc.line(marginLeft, blockBottomY, pageWidth - marginRight, blockBottomY);
    doc.setLineWidth(0.3);
    doc.line(marginLeft, blockBottomY + 1.2, pageWidth - marginRight, blockBottomY + 1.2);
  } else {
    doc.setLineWidth(thicknessMm);
    doc.line(marginLeft, blockBottomY, pageWidth - marginRight, blockBottomY);
  }

  const extraMargin = compact
    ? 3.2
    : Math.max(4, Math.min(8, (lh.kopMarginBottom || 16) * 0.28));
  return blockBottomY + (lh.borderStyle === 'double' ? 1.2 : 0) + extraMargin;
};

export const waitForIframeAndPrint = (iframe: HTMLIFrameElement, fallbackMs: number = 2200) => {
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
        // ignore cleanup error
      }
    }, 1500);
  };

  if (!doc) {
    setTimeout(triggerPrint, 250);
    return;
  }

  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 200);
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
};

export const REPEATING_KOP_PRINT_CSS = `
  .print-page-shell { width: 100%; border-collapse: collapse; border: none; }
  .print-page-shell > thead { display: table-header-group; }
  .print-page-shell > tbody { display: table-row-group; }
  .print-page-shell > thead > tr,
  .print-page-shell > tbody > tr { page-break-inside: auto; break-inside: auto; }
  .print-page-shell > thead > tr > td.print-kop-cell { border: none; padding: 0 0 6px 0; vertical-align: top; background: transparent; }
  .print-page-shell > tbody > tr > td.print-body-cell { border: none; padding: 0; vertical-align: top; background: transparent; }
`;

export const wrapPrintBodyWithRepeatingKop = (kopHtml: string, bodyHtml: string): string => `
  <table class="print-page-shell">
    <thead>
      <tr>
        <td class="print-kop-cell">${kopHtml}</td>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td class="print-body-cell">${bodyHtml}</td>
      </tr>
    </tbody>
  </table>
`;

export const createPdfRepeatingKopController = (
  doc: jsPDF,
  config: MasterDocumentTemplateConfig,
  logoDataUrl: string,
  options?: {
    marginLeft?: number;
    marginRight?: number;
    topY?: number;
    compact?: boolean;
    extraAfterKopMm?: number;
  }
) => {
  const marginLeft = options?.marginLeft ?? 14;
  const marginRight = options?.marginRight ?? 14;
  const topY = options?.topY ?? 9;
  const compact = options?.compact ?? true;
  const extraAfterKopMm = options?.extraAfterKopMm ?? 2;

  const drawKop = (): number =>
    drawMasterKopResmiPdf(doc, config, logoDataUrl, {
      marginLeft,
      marginRight,
      topY,
      compact
    });

  const firstAfterKopY = drawKop();
  const kopMarginTop = firstAfterKopY + extraAfterKopMm;
  const getCurrentPageNum = (): number => {
    const pageInfo = (doc as any).internal?.getCurrentPageInfo?.();
    return typeof pageInfo?.pageNumber === 'number'
      ? pageInfo.pageNumber
      : doc.getNumberOfPages();
  };
  const drawnPages = new Set<number>([getCurrentPageNum()]);

  const ensureKopOnCurrentPage = (): number => {
    const pageNumber = getCurrentPageNum();
    if (!drawnPages.has(pageNumber)) {
      drawnPages.add(pageNumber);
      return drawKop() + extraAfterKopMm;
    }
    return kopMarginTop;
  };

  const addPageWithKop = (
    format?: string | number[],
    orientation?: 'p' | 'portrait' | 'l' | 'landscape'
  ): number => {
    if (format || orientation) {
      doc.addPage(format, orientation);
    } else {
      doc.addPage();
    }
    return ensureKopOnCurrentPage();
  };

  const resetPages = (initialDrawnPage?: number) => {
    drawnPages.clear();
    if (typeof initialDrawnPage === 'number') {
      drawnPages.add(initialDrawnPage);
    }
  };

  return {
    firstAfterKopY,
    kopMarginTop,
    drawKop,
    ensureKopOnCurrentPage,
    addPageWithKop,
    resetPages
  };
};

export interface RekapPicSekolahDocOptions {
  selectedDate: string;
  beneficiaryInfo?: {
    porsiBesar: number;
    porsiKecil: number;
    totalPm: number;
  };
  templateConfig?: MasterDocumentTemplateConfig;
  title?: string;
  subTitle?: string;
  entityLabel?: string;
  sasaranUnit?: string;
  skemaHeader?: string;
  filePrefix?: string;
}

/**
 * CETAK LANGSUNG REKAP INSENTIF PIC SEKOLAH / POSYANDU (A4 + KOP RESMI MASTER TEMPLATE)
 */
export async function printRekapPicSekolahA4(
  records: InsentifPicRecord[],
  options: RekapPicSekolahDocOptions
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(options.templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;

  const divisiList = await fetchMasterDivisiList();
  const officialSigners = resolveOfficialReportSigners(divisiList, config);
  const [c1Sig, c1Stamp, c2Sig, c2Stamp, c3Sig, c3Stamp] = await Promise.all([
    officialSigners.col1.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col1.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col1.stampImageUrl ? loadImageAsPngDataUrl(officialSigners.col1.stampImageUrl) : Promise.resolve(''),
    officialSigners.col2.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col2.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col2.stampImageUrl ? loadImageAsPngDataUrl(officialSigners.col2.stampImageUrl) : Promise.resolve(''),
    officialSigners.col3.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col3.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col3.stampImageUrl ? loadImageAsPngDataUrl(officialSigners.col3.stampImageUrl) : Promise.resolve('')
  ]);

  const kopHtml = buildMasterKopHtml(config, logoSrc);
  const totalInsentif = records.reduce((s, r) => s + Number(r.totalInsentif || 0), 0);
  const totalSasaran = records.reduce((s, r) => s + Number(r.jumlahSasaran || 0), 0);
  const tglLabel = formatTanggalIndo(options.selectedDate);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';
  const entityLabel = options.entityLabel || 'Sekolah';
  const sasaranUnit = options.sasaranUnit || 'Siswa';
  const skemaHeader = options.skemaHeader || 'Skema Tier Insentif';
  const printedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const rowsHtml =
    records.length === 0
      ? `<tr><td colspan="7" class="empty">Belum ada data insentif PIC ${escapeHtml(entityLabel)} untuk tanggal ${escapeHtml(options.selectedDate)}.</td></tr>`
      : records
          .map(
            (rec, idx) => `
          <tr>
            <td class="c">${idx + 1}</td>
            <td>
              <div class="b">${escapeHtml(rec.namaPic)}</div>
              <div class="sub">${escapeHtml(rec.telepon || '-')} &bull; NIK: ${escapeHtml(rec.nik || '-')}</div>
            </td>
            <td class="b">${escapeHtml(rec.lembaga)}</td>
            <td class="c b">${Number(rec.jumlahSasaran || 0).toLocaleString('id-ID')} ${escapeHtml(sasaranUnit)}</td>
            <td>${escapeHtml(rec.tierInfo || '-')}</td>
            <td class="r b">${escapeHtml(formatRupiah(rec.totalInsentif))}</td>
            <td class="c">${escapeHtml(rec.statusBayar || 'Draft')}</td>
          </tr>`
          )
          .join('');

  const sigBlockHtml = buildOfficialThreeColumnSignatureHtml(officialSigners, {
    marginTopPx: 22,
    fontSizePt: '8.8pt',
    gapHeightPx: 54,
    imageMap: {
      col1: { sigUrl: c1Sig, stampUrl: c1Stamp },
      col2: { sigUrl: c2Sig, stampUrl: c2Stamp },
      col3: { sigUrl: c3Sig, stampUrl: c3Stamp }
    }
  });

  const footerHtml = config.footer?.showFooter
    ? `<div class="doc-footer">
         <div>
           ${config.footer.isConfidential ? `<span class="conf-badge">${escapeHtml(config.footer.confidentialText || 'DOKUMEN RESMI')}</span>` : ''}
           <span>${escapeHtml(config.footer.customDocumentNote || '')}</span>
         </div>
         ${config.footer.showPrintDate ? `<div>Dicetak: ${escapeHtml(printedAt)}</div>` : ''}
       </div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Rekap Insentif PIC ${escapeHtml(entityLabel)} - ${escapeHtml(options.selectedDate)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; line-height: 1.35; }
    .doc-title { text-align: center; margin: 6px 0 10px 0; }
    .doc-title h2 { margin: 0; font-size: 12pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; text-decoration: underline; }
    .doc-title p { margin: 3px 0 0 0; font-size: 9pt; color: #334155; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; margin-bottom: 12px; font-size: 8.5pt; }
    .meta-lbl { display: block; font-size: 7.5pt; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .meta-val { font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; }
    table.rpt { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
    table.rpt th, table.rpt td { border: 1px solid #334155; padding: 5px 6px; vertical-align: middle; }
    table.rpt thead th { background: #f1f5f9; color: #0f172a; font-weight: 800; text-transform: uppercase; font-size: 7.8pt; text-align: center; }
    table.rpt .c { text-align: center; }
    table.rpt .r { text-align: right; font-variant-numeric: tabular-nums; }
    table.rpt .b { font-weight: 700; }
    table.rpt .sub { font-size: 7.5pt; color: #475569; margin-top: 1px; }
    table.rpt .empty { text-align: center; font-style: italic; color: #64748b; padding: 14px; }
    table.rpt tfoot td { background: #f0fdfa; font-weight: 800; border-top: 2px solid #0f766e; color: #0f172a; }
    .terbilang-box { margin-top: 8px; padding: 7px 10px; background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 6px; font-size: 8.5pt; font-style: italic; }
    .doc-footer { margin-top: 20px; padding-top: 6px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; align-items: center; font-size: 7.5pt; color: #475569; }
    .conf-badge { background: #0f172a; color: #fff; padding: 1px 5px; border-radius: 3px; font-weight: 700; margin-right: 6px; font-size: 7pt; }
    ${REPEATING_KOP_PRINT_CSS}
  </style>
</head>
<body>
  ${wrapPrintBodyWithRepeatingKop(
    kopHtml,
    `
  <div class="doc-title">
    <h2>${escapeHtml(options.title || 'REKAPITULASI INSENTIF PIC LEMBAGA (SEKOLAH)')}</h2>
    <p>${escapeHtml(options.subTitle || 'Penyaluran Insentif Koordinator & PIC Sekolah Penerima Manfaat Program Gizi')}</p>
  </div>
  <div class="meta-grid">
    <div><span class="meta-lbl">Tanggal Operasional</span><span class="meta-val">${escapeHtml(tglLabel)}</span></div>
    <div><span class="meta-lbl">Jumlah ${escapeHtml(entityLabel)}</span><span class="meta-val">${records.length} ${escapeHtml(entityLabel)}</span></div>
    <div><span class="meta-lbl">Total Sasaran PM</span><span class="meta-val">${totalSasaran.toLocaleString('id-ID')} ${escapeHtml(sasaranUnit)}</span></div>
    <div><span class="meta-lbl">Total Insentif PIC</span><span class="meta-val">${escapeHtml(formatRupiah(totalInsentif))}</span></div>
  </div>
  <table class="rpt">
    <thead>
      <tr>
        <th style="width:28px">No</th>
        <th>Nama PIC &amp; Kontak</th>
        <th>Nama Lembaga ${escapeHtml(entityLabel)}</th>
        <th style="width:76px">Sasaran PM</th>
        <th style="width:125px">${escapeHtml(skemaHeader)}</th>
        <th style="width:105px">Total Insentif</th>
        <th style="width:65px">Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="3" class="r">TOTAL KESELURUHAN (${records.length} ${escapeHtml(entityLabel.toUpperCase())})</td>
        <td class="c">${totalSasaran.toLocaleString('id-ID')} ${escapeHtml(sasaranUnit)}</td>
        <td></td>
        <td class="r">${escapeHtml(formatRupiah(totalInsentif))}</td>
        <td class="c">TERDATA</td>
      </tr>
    </tfoot>
  </table>
  <div class="terbilang-box">
    <strong>Terbilang:</strong> "# ${escapeHtml(terbilang(totalInsentif))} Rupiah #"
  </div>
  ${sigBlockHtml}
  ${footerHtml}
  `
  )}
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
  waitForIframeAndPrint(iframe, 2400);
}

/**
 * UNDUH PDF REKAP INSENTIF PIC SEKOLAH (A4 + KOP RESMI MASTER TEMPLATE)
 */
export async function downloadRekapPicSekolahPdf(
  records: InsentifPicRecord[],
  options: RekapPicSekolahDocOptions
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(options.templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));
  const divisiList = await fetchMasterDivisiList();
  const officialSigners = resolveOfficialReportSigners(divisiList, config);
  const [c1Sig, c2Sig, c3Sig] = await Promise.all([
    officialSigners.col1.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col1.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col2.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col2.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col3.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col3.signatureImageUrl) : Promise.resolve('')
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 10,
    compact: false,
    extraAfterKopMm: 2
  });
  let y = kopCtrl.firstAfterKopY;

  const totalInsentif = records.reduce((s, r) => s + Number(r.totalInsentif || 0), 0);
  const totalSasaran = records.reduce((s, r) => s + Number(r.jumlahSasaran || 0), 0);
  const tglLabel = formatTanggalIndo(options.selectedDate);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';
  const entityLabel = options.entityLabel || 'Sekolah';
  const sasaranUnit = options.sasaranUnit || 'Siswa';
  const skemaHeader = options.skemaHeader || 'Skema Tier Insentif';
  const filePrefix = options.filePrefix || 'Rekap_Insentif_PIC_Sekolah';

  // Document Title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  const titleText = options.title || 'REKAPITULASI INSENTIF PIC LEMBAGA (SEKOLAH)';
  doc.text(titleText, pageWidth / 2, y + 1, { align: 'center' });
  const titleW = doc.getTextWidth(titleText);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.line(pageWidth / 2 - titleW / 2, y + 2, pageWidth / 2 + titleW / 2, y + 2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    options.subTitle || 'Penyaluran Insentif Koordinator & PIC Sekolah Penerima Manfaat Program Gizi',
    pageWidth / 2,
    y + 6.5,
    { align: 'center' }
  );

  y += 10;

  // Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, pageWidth - marginX * 2, 12, 1.5, 1.5, 'FD');

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.text('TANGGAL OPERASIONAL', marginX + 3, y + 4.3);
  doc.text(`JUMLAH ${entityLabel.toUpperCase()}`, marginX + 54, y + 4.3);
  doc.text('TOTAL SASARAN PM', marginX + 98, y + 4.3);
  doc.text('TOTAL INSENTIF PIC', marginX + 142, y + 4.3);

  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(tglLabel, marginX + 3, y + 9.2);
  doc.text(`${records.length} ${entityLabel}`, marginX + 54, y + 9.2);
  doc.text(`${totalSasaran.toLocaleString('id-ID')} ${sasaranUnit}`, marginX + 98, y + 9.2);
  doc.text(formatRupiah(totalInsentif), marginX + 142, y + 9.2);

  y += 15;

  const tableRows = records.map((rec, idx) => [
    String(idx + 1),
    `${rec.namaPic}\n${rec.telepon || '-'} • NIK: ${rec.nik || '-'}`,
    rec.lembaga,
    `${Number(rec.jumlahSasaran || 0).toLocaleString('id-ID')} ${sasaranUnit}`,
    rec.tierInfo || '-',
    formatRupiah(rec.totalInsentif),
    rec.statusBayar || 'Draft'
  ]);

  autoTable(doc, {
    startY: y,
    head: [['No', 'Nama PIC & Kontak', `Nama Lembaga ${entityLabel}`, 'Sasaran PM', skemaHeader, 'Total Insentif', 'Status']],
    body: tableRows.length > 0 ? tableRows : [['-', `Belum ada data PIC ${entityLabel} pada tanggal ini`, '-', '0', '-', 'Rp 0', '-']],
    foot: [[
      '',
      `TOTAL KESELURUHAN (${records.length} ${entityLabel.toUpperCase()})`,
      '',
      `${totalSasaran.toLocaleString('id-ID')} ${sasaranUnit}`,
      '',
      formatRupiah(totalInsentif),
      ''
    ]],
    theme: 'grid',
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: 255,
      fontSize: 7.8,
      fontStyle: 'bold',
      halign: 'center'
    },
    bodyStyles: {
      fontSize: 7.8,
      textColor: [15, 23, 42],
      valign: 'middle'
    },
    footStyles: {
      fillColor: [240, 253, 250],
      textColor: [15, 23, 42],
      fontSize: 8,
      fontStyle: 'bold'
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 42, fontStyle: 'bold' },
      3: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 27 },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 16, halign: 'center' }
    },
    margin: { left: marginX, right: marginX, top: kopCtrl.kopMarginTop, bottom: 18 },
    didDrawPage: () => {
      kopCtrl.ensureKopOnCurrentPage();
    }
  });

  const finalY = (doc as any).lastAutoTable?.finalY || y + 30;
  let afterY = finalY + 5;
  const pageHeight = doc.internal.pageSize.getHeight();

  if (afterY + 46 > pageHeight - 16) {
    afterY = kopCtrl.addPageWithKop();
  }

  // Terbilang Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(marginX, afterY, pageWidth - marginX * 2, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(`Terbilang: "# ${terbilang(totalInsentif)} Rupiah #"`, marginX + 3, afterY + 6.2);

  // Signatures block synced with Master Divisi (3-column left-aligned Mengetahui)
  drawOfficialThreeColumnSignaturePdf(doc, officialSigners, {
    startY: afterY + 16,
    marginLeft: marginX,
    marginRight: marginX,
    bottomMargin: 16,
    fontName: 'helvetica',
    fontSize: 8.4,
    signatureSpaceMm: 20,
    onAddPage: () => kopCtrl.ensureKopOnCurrentPage() + 2,
    imageMap: {
      col1: { sigUrl: c1Sig },
      col2: { sigUrl: c2Sig },
      col3: { sigUrl: c3Sig }
    }
  });

  // Footer across pages
  if (config.footer?.showFooter) {
    const totalPages = doc.getNumberOfPages();
    const noteText = config.footer.customDocumentNote || '';
    const confPrefix = config.footer.isConfidential
      ? `[${config.footer.confidentialText || 'DOKUMEN RESMI'}] `
      : '';
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      const fy = pageHeight - 9;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(marginX, fy - 3, pageWidth - marginX, fy - 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`${confPrefix}${noteText}`.trim(), marginX, fy);
      if (config.footer.showPageNumber) {
        doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, fy, { align: 'right' });
      }
    }
  }

  doc.save(`${filePrefix}_${options.selectedDate || 'terkini'}.pdf`);
}

/**
 * PRINT LANGSUNG KWITANSI INSENTIF PIC (A5 LANDSCAPE + KOP RESMI MASTER TEMPLATE)
 */
export async function printKwitansiPicA5(
  record: InsentifPicRecord,
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;
  const kopHtml = buildMasterKopHtml(config, logoSrc);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';
  const sppgName = config.letterhead.namaSppg || config.profile.namaSppg || 'SPPG Badan Gizi Nasional';

  const isPosyandu = Boolean(
    record.kategori?.toLowerCase().includes('posyandu') ||
    record.lembaga?.toLowerCase().includes('posyandu') ||
    record.lembaga?.toLowerCase().includes('3b')
  );
  const kepalaLabel = isPosyandu ? 'Kepala Desa' : 'Kepala Sekolah';
  const kepalaNamaText = String(record.kepalaNama || '').trim() || '........................';

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Kwitansi ${escapeHtml(record.nomorKwitansi)}</title>
  <style>
    @page { size: A5 landscape; margin: 9mm 11mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; }
    .frame { border: 2px solid #0f766e; padding: 10px 14px; border-radius: 6px; }
    .kw-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
    .kw-title { font-size: 11pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: #0f172a; text-decoration: underline; }
    .kw-no { font-family: monospace; font-weight: 800; font-size: 8.5pt; padding: 3px 8px; background: #f0fdfa; border: 1px solid #0f766e; border-radius: 4px; color: #0f766e; }
    table.kw { width: 100%; border-collapse: collapse; font-size: 9pt; }
    table.kw td { padding: 4px 2px; vertical-align: top; }
    table.kw td.lbl { width: 145px; font-weight: 700; color: #334155; }
    table.kw td.col { width: 12px; text-align: center; font-weight: 700; }
    .terbilang { font-weight: 700; font-style: italic; color: #0f766e; }
    .bottom { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; margin-top: 12px; }
    .amt-box { background: #f1f5f9; border: 1.5px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; font-size: 12pt; font-weight: 900; color: #0f172a; font-variant-numeric: tabular-nums; flex-shrink: 0; }
    .sig-row { display: flex; gap: 18px; align-items: flex-end; }
    .sig-box { text-align: center; min-width: 145px; font-size: 8pt; }
    .sig-space { height: 36px; }
    .sig-name { font-weight: 800; padding-top: 3px; }
    ${REPEATING_KOP_PRINT_CSS}
  </style>
</head>
<body>
  <div class="frame">
    ${wrapPrintBodyWithRepeatingKop(
      kopHtml,
      `
    <div class="kw-head">
      <div class="kw-title">KWITANSI PEMBAYARAN INSENTIF PIC</div>
      <div class="kw-no">No: ${escapeHtml(record.nomorKwitansi)}</div>
    </div>
    <table class="kw">
      <tr>
        <td class="lbl">Telah Diterima Dari</td>
        <td class="col">:</td>
        <td>Bendahara / Akuntan ${escapeHtml(sppgName)}</td>
      </tr>
      <tr>
        <td class="lbl">Uang Sejumlah</td>
        <td class="col">:</td>
        <td class="terbilang">"# ${escapeHtml(terbilang(record.totalInsentif))} Rupiah #"</td>
      </tr>
      <tr>
        <td class="lbl">Untuk Pembayaran</td>
        <td class="col">:</td>
        <td>
          Insentif Koordinator &amp; PIC Distribusi Program Gizi - <strong>${escapeHtml(record.lembaga)}</strong><br/>
          <span style="font-size:8pt;color:#475569;">Periode: ${escapeHtml(record.periode)} (${Number(record.jumlahSasaran || 0).toLocaleString('id-ID')} Porsi Sasaran)</span>
        </td>
      </tr>
      <tr>
        <td class="lbl">Nama Penerima</td>
        <td class="col">:</td>
        <td><strong>${escapeHtml(record.namaPic)}</strong> (NIK: ${escapeHtml(record.nik || '-')})</td>
      </tr>
    </table>
    <div class="bottom">
      <div class="amt-box">${escapeHtml(formatRupiah(record.totalInsentif))}</div>
      <div class="sig-row">
        <div class="sig-box">
          <div>Mengetahui,</div>
          <div>${escapeHtml(kepalaLabel)}</div>
          <div class="sig-space"></div>
          <div class="sig-name">( ${escapeHtml(kepalaNamaText)} )</div>
          <div style="font-size:7pt;color:#475569;">${escapeHtml(record.lembaga)}</div>
        </div>
        <div class="sig-box">
          <div>${escapeHtml(kotaLabel)}, ${escapeHtml(formatTanggalIndo(record.tanggalKwitansi))}</div>
          <div>Yang Menerima,</div>
          <div class="sig-space"></div>
          <div class="sig-name">( ${escapeHtml(record.namaPic)} )</div>
          <div style="font-size:7pt;color:#475569;">Telp. ${escapeHtml(record.telepon || '-')}</div>
        </div>
      </div>
    </div>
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
  waitForIframeAndPrint(iframe, 2000);
}

/**
 * GENERATE KWITANSI INSENTIF PIC PDF (SINKRON KOP RESMI MASTER TEMPLATE)
 */
export async function generateKwitansiPdf(
  record: InsentifPicRecord,
  templateConfig?: MasterDocumentTemplateConfig
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5'
  });

  // Outer frame
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.9);
  doc.rect(7, 7, 196, 134);

  // Kop Resmi dari Master Template Dokumen
  let y = drawMasterKopResmiPdf(doc, config, logoDataUrl, {
    marginLeft: 12,
    marginRight: 12,
    topY: 10,
    compact: true
  });

  // Kwitansi title & number
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('KWITANSI PEMBAYARAN INSENTIF PIC DISTRIBUSI', 12, y + 1);

  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(13, 148, 136);
  doc.setLineWidth(0.3);
  doc.roundedRect(142, y - 3.5, 56, 7, 1.2, 1.2, 'FD');
  doc.setFontSize(8);
  doc.setTextColor(13, 148, 136);
  doc.text(`No: ${record.nomorKwitansi}`, 144, y + 1);

  y += 8.5;
  const lineGap = 8;
  const sppgName = config.letterhead.namaSppg || config.profile.namaSppg || 'SPPG Badan Gizi Nasional';
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(8.8);

  doc.setFont('helvetica', 'bold');
  doc.text('Telah Diterima Dari :', 12, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`Bendahara / Akuntan ${sppgName}`, 52, y);

  y += lineGap;
  doc.setFont('helvetica', 'bold');
  doc.text('Uang Sejumlah      :', 12, y);
  doc.setFont('helvetica', 'bolditalic');
  doc.setTextColor(13, 148, 136);
  const terbilangLines = doc.splitTextToSize(`"# ${terbilang(record.totalInsentif)} Rupiah #"`, 144);
  doc.text(terbilangLines, 52, y);
  doc.setTextColor(30, 41, 59);

  y += Math.max(lineGap, terbilangLines.length * 4.5 + 3.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Untuk Pembayaran   :', 12, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`Insentif Koordinator & PIC Distribusi Program Gizi - ${record.lembaga}`, 52, y);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Periode: ${record.periode} (${record.jumlahSasaran} Porsi Sasaran)`, 52, y + 4.5);

  y += lineGap + 4;
  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.text('Nama Penerima      :', 12, y);
  doc.setFont('helvetica', 'normal');
  doc.text(`${record.namaPic} (${record.nik || '-'})`, 52, y);

  // Amount badge
  const footerY = Math.max(y + 9, 102);
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(12, footerY + 2, 56, 15, 2, 2, 'FD');

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiah(record.totalInsentif), 15, footerY + 11.5);

  // Signatures: Center-right = Kepala Sekolah / Kepala Desa, Right = Penerima
  const isPosyandu = Boolean(
    record.kategori?.toLowerCase().includes('posyandu') ||
    record.lembaga?.toLowerCase().includes('posyandu') ||
    record.lembaga?.toLowerCase().includes('3b')
  );
  const kepalaLabel = isPosyandu ? 'Kepala Desa' : 'Kepala Sekolah';
  const kepalaNamaText = String(record.kepalaNama || '').trim() || '........................';

  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);

  // Left signature (Kepala Sekolah / Kepala Desa)
  doc.text('Mengetahui,', 78, footerY - 1);
  doc.text(kepalaLabel, 78, footerY + 4);
  doc.setFont('helvetica', 'bold');
  doc.text(`( ${kepalaNamaText} )`, 78, footerY + 24.5, { maxWidth: 52 });

  // Right signature (Penerima)
  doc.setFont('helvetica', 'normal');
  doc.text(`${kotaLabel}, ${formatTanggalIndo(record.tanggalKwitansi)}`, 136, footerY - 1);
  doc.text('Yang Menerima,', 136, footerY + 4);
  doc.setFont('helvetica', 'bold');
  doc.text(`( ${record.namaPic} )`, 136, footerY + 24.5, { maxWidth: 60 });
  doc.setFont('helvetica', 'normal');
  doc.text(`Telp. ${record.telepon || '-'}`, 136, footerY + 28.5);

  doc.save(`Kwitansi_${record.nomorKwitansi.replace(/[\/\\]/g, '_')}_${record.namaPic.replace(/\s+/g, '_')}.pdf`);
}

/**
 * GENERATE KWITANSI EXCEL
 */
export function generateKwitansiExcel(records: InsentifPicRecord[], title: string) {
  const wb = XLSX.utils.book_new();
  const rows: any[] = [];

  rows.push(['BADAN GIZI NASIONAL - SATUAN PELAYANAN PROGRAM GIZI (SPPG)']);
  rows.push([`REKAPITULASI KWITANSI PEMBAYARAN INSENTIF PIC: ${title.toUpperCase()}`]);
  rows.push([`Tanggal Export: ${new Date().toLocaleDateString('id-ID')}`]);
  rows.push([]);

  rows.push([
    'No',
    'Nomor Kwitansi',
    'Nama PIC',
    'NIK',
    'Lembaga / Sekolah',
    'Kategori',
    'Sasaran Porsi',
    'Insentif Pokok (Rp)',
    'Uang Transport (Rp)',
    'Total Insentif (Rp)',
    'Terbilang',
    'Periode',
    'Tanggal Kwitansi',
    'Status Pembayaran',
    'No Telepon'
  ]);

  records.forEach((r, idx) => {
    rows.push([
      idx + 1,
      r.nomorKwitansi,
      r.namaPic,
      r.nik,
      r.lembaga,
      r.kategori,
      r.jumlahSasaran,
      r.insentifPokok,
      r.uangTransport,
      r.totalInsentif,
      `${terbilang(r.totalInsentif)} Rupiah`,
      r.periode,
      r.tanggalKwitansi,
      r.statusBayar,
      r.telepon
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 24 },
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 35 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Kwitansi PIC');
  XLSX.writeFile(wb, `Rekap_Kwitansi_${title.replace(/\s+/g, '_')}.xlsx`);
}

export interface RekapFasilitasDailyRow {
  tanggal: string;
  jumlahSasaran: number;
  porsiBesar?: number;
  porsiKecil?: number;
  jumlahInstansi?: number;
  tarifPerPm: number;
  nominalHarian: number;
}

export interface RekapFasilitasPeriodeSummaryDoc {
  startDate: string;
  endDate: string;
  tarifPerPm: number;
  jumlahHari: number;
  totalSasaran: number;
  totalPorsiBesar?: number;
  totalPorsiKecil?: number;
  rataRataSasaran: number;
  totalInsentif: number;
  detailHarian: RekapFasilitasDailyRow[];
}

export interface RekapFasilitasDocOptions {
  selectedDate: string;
  startDate?: string;
  endDate?: string;
  dailySummary?: RekapFasilitasPeriodeSummaryDoc | null;
  beneficiaryInfo?: {
    porsiBesar: number;
    porsiKecil: number;
    totalPm: number;
  };
  templateConfig?: MasterDocumentTemplateConfig;
  title?: string;
  subTitle?: string;
  filePrefix?: string;
}

/**
 * CETAK LANGSUNG REKAP INSENTIF FASILITAS (A4 + KOP RESMI MASTER TEMPLATE)
 */
export async function printRekapFasilitasA4(
  records: InsentifFasilitasRecord[],
  options: RekapFasilitasDocOptions
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(options.templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;

  const divisiList = await fetchMasterDivisiList();
  const officialSigners = resolveOfficialReportSigners(divisiList, config);
  const [c1Sig, c1Stamp, c2Sig, c2Stamp, c3Sig, c3Stamp] = await Promise.all([
    officialSigners.col1.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col1.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col1.stampImageUrl ? loadImageAsPngDataUrl(officialSigners.col1.stampImageUrl) : Promise.resolve(''),
    officialSigners.col2.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col2.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col2.stampImageUrl ? loadImageAsPngDataUrl(officialSigners.col2.stampImageUrl) : Promise.resolve(''),
    officialSigners.col3.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col3.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col3.stampImageUrl ? loadImageAsPngDataUrl(officialSigners.col3.stampImageUrl) : Promise.resolve('')
  ]);

  const kopHtml = buildMasterKopHtml(config, logoSrc);
  const hasRangeMode = Boolean(options.startDate && options.endDate);
  const dailySummary = options.dailySummary;
  const dailyRows = dailySummary?.detailHarian || [];

  const totalPm = hasRangeMode
    ? Number(dailySummary?.totalSasaran || 0)
    : Number(options.beneficiaryInfo?.totalPm || 0);
  const porsiBesar = hasRangeMode
    ? Number(dailySummary?.totalPorsiBesar ?? 0)
    : Number(options.beneficiaryInfo?.porsiBesar || 0);
  const porsiKecil = hasRangeMode
    ? Number(dailySummary?.totalPorsiKecil ?? 0)
    : Number(options.beneficiaryInfo?.porsiKecil || 0);
  const paguSewaFasilitas = hasRangeMode
    ? Number(dailySummary?.totalInsentif ?? totalPm * 2000)
    : totalPm * 2000;
  const totalInsentif = hasRangeMode
    ? paguSewaFasilitas
    : records.reduce((s, r) => s + Number(r.totalInsentif || 0), 0);

  const periodLabel = hasRangeMode
    ? `${formatTanggalIndo(options.startDate || options.selectedDate)} s/d ${formatTanggalIndo(
        options.endDate || options.selectedDate
      )}`
    : formatTanggalIndo(options.selectedDate);
  const tglLabel = formatTanggalIndo(options.endDate || options.selectedDate);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';
  const printedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const dailyRowsHtml = hasRangeMode
    ? dailyRows.length === 0
      ? `<tr><td colspan="8" class="empty">Belum ada data Penerima Manfaat pada rentang tanggal ${escapeHtml(periodLabel)}.</td></tr>`
      : dailyRows
          .map(
            (row, idx) => `
          <tr>
            <td class="c">${idx + 1}</td>
            <td>${escapeHtml(getHariIndoAkuntan(row.tanggal))}, ${escapeHtml(formatTanggalIndo(row.tanggal))}</td>
            <td class="c">${Number(row.jumlahInstansi || 0).toLocaleString('id-ID')} Titik</td>
            <td class="r">${Number(row.porsiBesar || 0).toLocaleString('id-ID')}</td>
            <td class="r">${Number(row.porsiKecil || 0).toLocaleString('id-ID')}</td>
            <td class="r b">${Number(row.jumlahSasaran || 0).toLocaleString('id-ID')} PM</td>
            <td class="r">Rp ${Number(row.tarifPerPm || 2000).toLocaleString('id-ID')}</td>
            <td class="r b">${escapeHtml(formatRupiah(row.nominalHarian))}</td>
          </tr>`
          )
          .join('')
    : '';

  const rowsHtml =
    records.length === 0
      ? `<tr><td colspan="9" class="empty">Belum ada data insentif fasilitas untuk tanggal ${escapeHtml(options.selectedDate)}.</td></tr>`
      : records
          .map(
            (fas, idx) => `
          <tr>
            <td class="c">${idx + 1}</td>
            <td class="mono">${escapeHtml(fas.nomorBa)}</td>
            <td>
              <div class="b">${escapeHtml(fas.namaFasilitas)}</div>
              <div class="sub">${escapeHtml(fas.lokasi)}</div>
            </td>
            <td>
              <div class="b">${escapeHtml(fas.pemilikPenyedia)}</div>
              <div class="sub">${escapeHtml(fas.pihakKedua)}</div>
            </td>
            <td class="c b">${totalPm.toLocaleString('id-ID')} PM</td>
            <td class="r">Rp 2.000</td>
            <td class="r b">${escapeHtml(formatRupiah(paguSewaFasilitas))}</td>
            <td class="r b">${escapeHtml(formatRupiah(hasRangeMode ? paguSewaFasilitas : fas.totalInsentif))}</td>
            <td class="c">${escapeHtml(fas.status || 'Aktif')}</td>
          </tr>`
          )
          .join('');

  const sigBlockHtml = buildOfficialThreeColumnSignatureHtml(officialSigners, {
    marginTopPx: 22,
    fontSizePt: '8.6pt',
    gapHeightPx: 54,
    imageMap: {
      col1: { sigUrl: c1Sig, stampUrl: c1Stamp },
      col2: { sigUrl: c2Sig, stampUrl: c2Stamp },
      col3: { sigUrl: c3Sig, stampUrl: c3Stamp }
    }
  });

  const footerHtml = config.footer?.showFooter
    ? `<div class="doc-footer">
         <div>
           ${config.footer.isConfidential ? `<span class="conf-badge">${escapeHtml(config.footer.confidentialText || 'DOKUMEN RESMI')}</span>` : ''}
           <span>${escapeHtml(config.footer.customDocumentNote || '')}</span>
         </div>
         ${config.footer.showPrintDate ? `<div>Dicetak: ${escapeHtml(printedAt)}</div>` : ''}
       </div>`
    : '';

  const subtitleText =
    options.subTitle ||
    (hasRangeMode
      ? `Sinkronisasi Data Penerima Manfaat Periode ${periodLabel} (${dailySummary?.jumlahHari || 0} Hari Aktif • Rp 2.000 / PM)`
      : `Alokasi Rp 2.000 / Penerima Manfaat (PB: ${porsiBesar.toLocaleString('id-ID')} | PK: ${porsiKecil.toLocaleString('id-ID')})`);

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Rekap Insentif Fasilitas - ${escapeHtml(hasRangeMode ? `${options.startDate}_${options.endDate}` : options.selectedDate)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: Arial, Helvetica, sans-serif; font-size: 9pt; line-height: 1.35; }
    .doc-title { text-align: center; margin: 6px 0 10px 0; }
    .doc-title h2 { margin: 0; font-size: 11.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; text-decoration: underline; }
    .doc-title p { margin: 3px 0 0 0; font-size: 8.6pt; color: #334155; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; margin-bottom: 10px; font-size: 8pt; }
    .meta-lbl { display: block; font-size: 6.8pt; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .meta-val { font-weight: 800; color: #0f172a; font-variant-numeric: tabular-nums; }
    .sec-hd { margin: 10px 0 5px 0; font-size: 8.4pt; font-weight: 800; text-transform: uppercase; color: #78350f; }
    table.rpt { width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 10px; }
    table.rpt th, table.rpt td { border: 1px solid #334155; padding: 4.5px 5px; vertical-align: middle; }
    table.rpt thead th { background: #f1f5f9; color: #0f172a; font-weight: 800; text-transform: uppercase; font-size: 7pt; text-align: center; }
    table.rpt .c { text-align: center; }
    table.rpt .r { text-align: right; font-variant-numeric: tabular-nums; }
    table.rpt .b { font-weight: 700; }
    table.rpt .mono { font-family: monospace; font-size: 7.5pt; font-weight: 700; }
    table.rpt .sub { font-size: 7pt; color: #475569; margin-top: 1px; }
    table.rpt .empty { text-align: center; font-style: italic; color: #64748b; padding: 14px; }
    table.rpt tfoot td { background: #fffbeb; font-weight: 800; border-top: 2px solid #b45309; color: #0f172a; }
    .terbilang-box { margin-top: 8px; padding: 7px 10px; background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 6px; font-size: 8.2pt; font-style: italic; }
    .doc-footer { margin-top: 20px; padding-top: 6px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; align-items: center; font-size: 7.5pt; color: #475569; }
    .conf-badge { background: #0f172a; color: #fff; padding: 1px 5px; border-radius: 3px; font-weight: 700; margin-right: 6px; font-size: 7pt; }
    ${REPEATING_KOP_PRINT_CSS}
  </style>
</head>
<body>
  ${wrapPrintBodyWithRepeatingKop(
    kopHtml,
    `
  <div class="doc-title">
    <h2>${escapeHtml(options.title || 'REKAPITULASI INSENTIF & SEWA FASILITAS DAPUR SPPG')}</h2>
    <p>${escapeHtml(subtitleText)}</p>
  </div>
  <div class="meta-grid">
    <div><span class="meta-lbl">${hasRangeMode ? 'Rentang Tanggal' : 'Tanggal Operasional'}</span><span class="meta-val">${escapeHtml(periodLabel)}</span></div>
    <div><span class="meta-lbl">${hasRangeMode ? 'Hari Aktif PM' : 'Total Sasaran PM'}</span><span class="meta-val">${hasRangeMode ? `${dailySummary?.jumlahHari || 0} Hari` : `${totalPm.toLocaleString('id-ID')} PM`}</span></div>
    <div><span class="meta-lbl">Total Sasaran PM</span><span class="meta-val">${totalPm.toLocaleString('id-ID')} PM</span></div>
    <div><span class="meta-lbl">Total Insentif Fasilitas</span><span class="meta-val">${escapeHtml(formatRupiah(totalInsentif))}</span></div>
  </div>
  ${
    hasRangeMode
      ? `
  <div class="sec-hd">A. Rekapitulasi Harian Insentif Fasilitas Berdasarkan Data Penerima Manfaat</div>
  <table class="rpt">
    <thead>
      <tr>
        <th style="width:24px">No</th>
        <th>Hari / Tanggal</th>
        <th style="width:66px">Lembaga</th>
        <th style="width:64px">Porsi Besar</th>
        <th style="width:64px">Porsi Kecil</th>
        <th style="width:74px">Total PM</th>
        <th style="width:60px">Tarif/PM</th>
        <th style="width:86px">Insentif Harian</th>
      </tr>
    </thead>
    <tbody>${dailyRowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="3" class="r">AKUMULASI RENTANG (${dailySummary?.jumlahHari || 0} HARI AKTIF)</td>
        <td class="r">${porsiBesar.toLocaleString('id-ID')}</td>
        <td class="r">${porsiKecil.toLocaleString('id-ID')}</td>
        <td class="r">${totalPm.toLocaleString('id-ID')} PM</td>
        <td class="r">Rp 2.000</td>
        <td class="r">${escapeHtml(formatRupiah(totalInsentif))}</td>
      </tr>
    </tfoot>
  </table>
  <div class="sec-hd">B. Daftar Fasilitas Pengelola &amp; Referensi BAST</div>
      `
      : ''
  }
  <table class="rpt">
    <thead>
      <tr>
        <th style="width:24px">No</th>
        <th style="width:92px">No. BAST</th>
        <th>Nama Fasilitas &amp; Lokasi</th>
        <th>Pengelola / Penyedia</th>
        <th style="width:54px">Sasaran PM</th>
        <th style="width:54px">Tarif/PM</th>
        <th style="width:76px">Pagu Sewa</th>
        <th style="width:78px">Insentif</th>
        <th style="width:46px">Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="4" class="r">TOTAL INSENTIF &amp; PAGU SEWA FASILITAS (${totalPm.toLocaleString('id-ID')} PM × Rp 2.000)</td>
        <td class="c">${totalPm.toLocaleString('id-ID')} PM</td>
        <td class="r">Rp 2.000</td>
        <td class="r">${escapeHtml(formatRupiah(paguSewaFasilitas))}</td>
        <td class="r">${escapeHtml(formatRupiah(totalInsentif))}</td>
        <td class="c">AKTIF</td>
      </tr>
    </tfoot>
  </table>
  <div class="terbilang-box">
    <strong>Terbilang:</strong> "# ${escapeHtml(terbilang(totalInsentif))} Rupiah #"
  </div>
  ${sigBlockHtml}
  ${footerHtml}
  `
  )}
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
  waitForIframeAndPrint(iframe, 2400);
}

/**
 * UNDUH PDF REKAP INSENTIF FASILITAS (A4 + KOP RESMI MASTER TEMPLATE)
 */
export async function downloadRekapFasilitasPdf(
  records: InsentifFasilitasRecord[],
  options: RekapFasilitasDocOptions
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(options.templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));
  const divisiList = await fetchMasterDivisiList();
  const officialSigners = resolveOfficialReportSigners(divisiList, config);
  const [c1Sig, c2Sig, c3Sig] = await Promise.all([
    officialSigners.col1.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col1.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col2.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col2.signatureImageUrl) : Promise.resolve(''),
    officialSigners.col3.signatureImageUrl ? loadImageAsPngDataUrl(officialSigners.col3.signatureImageUrl) : Promise.resolve('')
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 10,
    compact: false,
    extraAfterKopMm: 2
  });
  let y = kopCtrl.firstAfterKopY;

  const hasRangeMode = Boolean(options.startDate && options.endDate);
  const dailySummary = options.dailySummary;
  const dailyRows = dailySummary?.detailHarian || [];

  const totalPm = hasRangeMode
    ? Number(dailySummary?.totalSasaran || 0)
    : Number(options.beneficiaryInfo?.totalPm || 0);
  const porsiBesar = hasRangeMode
    ? Number(dailySummary?.totalPorsiBesar ?? 0)
    : Number(options.beneficiaryInfo?.porsiBesar || 0);
  const porsiKecil = hasRangeMode
    ? Number(dailySummary?.totalPorsiKecil ?? 0)
    : Number(options.beneficiaryInfo?.porsiKecil || 0);
  const paguSewaFasilitas = hasRangeMode
    ? Number(dailySummary?.totalInsentif ?? totalPm * 2000)
    : totalPm * 2000;
  const totalInsentif = hasRangeMode
    ? paguSewaFasilitas
    : records.reduce((s, r) => s + Number(r.totalInsentif || 0), 0);
  const periodLabel = hasRangeMode
    ? `${formatTanggalIndo(options.startDate || options.selectedDate)} s/d ${formatTanggalIndo(
        options.endDate || options.selectedDate
      )}`
    : formatTanggalIndo(options.selectedDate);
  const tglLabel = formatTanggalIndo(options.endDate || options.selectedDate);
  const kotaLabel = config.profile.kabupaten || 'Probolinggo';
  const filePrefix = options.filePrefix || 'Rekap_Insentif_Fasilitas';

  // Document Title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  const titleText = options.title || 'REKAPITULASI INSENTIF & SEWA FASILITAS DAPUR SPPG';
  doc.text(titleText, pageWidth / 2, y + 1, { align: 'center' });
  const titleW = doc.getTextWidth(titleText);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.line(pageWidth / 2 - titleW / 2, y + 2, pageWidth / 2 + titleW / 2, y + 2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    options.subTitle ||
      (hasRangeMode
        ? `Data Penerima Manfaat Periode ${periodLabel} (${dailySummary?.jumlahHari || 0} Hari Aktif • Rp 2.000 / PM)`
        : `Alokasi Rp 2.000 / Penerima Manfaat (PB: ${porsiBesar.toLocaleString('id-ID')} | PK: ${porsiKecil.toLocaleString('id-ID')})`),
    pageWidth / 2,
    y + 6.5,
    { align: 'center' }
  );

  y += 10;

  // Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, y, pageWidth - marginX * 2, 12, 1.5, 1.5, 'FD');

  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.text(hasRangeMode ? 'RENTANG TANGGAL' : 'TANGGAL OPERASIONAL', marginX + 3, y + 4.3);
  doc.text(hasRangeMode ? 'HARI AKTIF' : 'TOTAL SASARAN PM', marginX + 66, y + 4.3);
  doc.text('TOTAL SASARAN PM', marginX + 98, y + 4.3);
  doc.text('TOTAL INSENTIF FASILITAS', marginX + 140, y + 4.3);

  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(periodLabel, marginX + 3, y + 9.2);
  doc.text(
    hasRangeMode ? `${dailySummary?.jumlahHari || 0} Hari` : `${totalPm.toLocaleString('id-ID')} PM`,
    marginX + 66,
    y + 9.2
  );
  doc.text(`${totalPm.toLocaleString('id-ID')} PM`, marginX + 98, y + 9.2);
  doc.text(formatRupiah(totalInsentif), marginX + 140, y + 9.2);

  y += 15;

  if (hasRangeMode) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(120, 53, 15);
    doc.text('A. Rekapitulasi Harian Insentif Fasilitas (Sinkron Penerima Manfaat)', marginX, y);
    y += 2.5;

    const dailyTableRows = dailyRows.map((row, idx) => [
      String(idx + 1),
      `${getHariIndoAkuntan(row.tanggal)}, ${formatTanggalIndo(row.tanggal)}`,
      `${Number(row.jumlahInstansi || 0).toLocaleString('id-ID')} Titik`,
      Number(row.porsiBesar || 0).toLocaleString('id-ID'),
      Number(row.porsiKecil || 0).toLocaleString('id-ID'),
      `${Number(row.jumlahSasaran || 0).toLocaleString('id-ID')} PM`,
      `Rp ${Number(row.tarifPerPm || 2000).toLocaleString('id-ID')}`,
      formatRupiah(row.nominalHarian)
    ]);

    autoTable(doc, {
      startY: y,
      head: [['No', 'Hari / Tanggal', 'Lembaga', 'Porsi Besar', 'Porsi Kecil', 'Total PM', 'Tarif/PM', 'Insentif Harian']],
      body:
        dailyTableRows.length > 0
          ? dailyTableRows
          : [['-', `Belum ada data Penerima Manfaat pada rentang ${periodLabel}`, '-', '-', '-', '0 PM', 'Rp 2.000', 'Rp 0']],
      foot: [
        [
          '',
          `AKUMULASI (${dailySummary?.jumlahHari || 0} HARI AKTIF)`,
          '',
          porsiBesar.toLocaleString('id-ID'),
          porsiKecil.toLocaleString('id-ID'),
          `${totalPm.toLocaleString('id-ID')} PM`,
          'Rp 2.000',
          formatRupiah(totalInsentif)
        ]
      ],
      theme: 'grid',
      headStyles: {
        fillColor: [180, 83, 9],
        textColor: 255,
        fontSize: 7.2,
        fontStyle: 'bold',
        halign: 'center'
      },
      bodyStyles: {
        fontSize: 7.3,
        textColor: [15, 23, 42],
        valign: 'middle'
      },
      footStyles: {
        fillColor: [255, 251, 235],
        textColor: [15, 23, 42],
        fontSize: 7.4,
        fontStyle: 'bold'
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 46, fontStyle: 'bold' },
        2: { cellWidth: 18, halign: 'center' },
        3: { cellWidth: 19, halign: 'right' },
        4: { cellWidth: 19, halign: 'right' },
        5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
        6: { cellWidth: 18, halign: 'right' },
        7: { cellWidth: 30, halign: 'right', fontStyle: 'bold' }
      },
      margin: { left: marginX, right: marginX, top: kopCtrl.kopMarginTop, bottom: 18 },
      didDrawPage: () => {
        kopCtrl.ensureKopOnCurrentPage();
      }
    });

    y = ((doc as any).lastAutoTable?.finalY || y + 25) + 6;
    if (y > doc.internal.pageSize.getHeight() - 60) {
      y = kopCtrl.addPageWithKop();
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(120, 53, 15);
    doc.text('B. Daftar Fasilitas Pengelola & Referensi BAST', marginX, y);
    y += 2.5;
  }

  const tableRows = records.map((fas, idx) => [
    String(idx + 1),
    fas.nomorBa,
    `${fas.namaFasilitas}\n${fas.lokasi}`,
    `${fas.pemilikPenyedia}\n${fas.pihakKedua}`,
    `${totalPm.toLocaleString('id-ID')} PM`,
    'Rp 2.000',
    formatRupiah(paguSewaFasilitas),
    formatRupiah(hasRangeMode ? paguSewaFasilitas : fas.totalInsentif),
    fas.status || 'Aktif'
  ]);

  autoTable(doc, {
    startY: y,
    head: [['No', 'No. BAST', 'Nama Fasilitas & Lokasi', 'Pengelola / Penyedia', 'Sasaran PM', 'Tarif/PM', 'Pagu Sewa', 'Insentif', 'Status']],
    body: tableRows.length > 0 ? tableRows : [['-', '-', 'Belum ada data fasilitas', '-', '0 PM', 'Rp 2.000', 'Rp 0', 'Rp 0', '-']],
    foot: [[
      '',
      '',
      `TOTAL (${totalPm.toLocaleString('id-ID')} PM × Rp 2.000)`,
      '',
      `${totalPm.toLocaleString('id-ID')} PM`,
      'Rp 2.000',
      formatRupiah(paguSewaFasilitas),
      formatRupiah(totalInsentif),
      ''
    ]],
    theme: 'grid',
    headStyles: {
      fillColor: [180, 83, 9],
      textColor: 255,
      fontSize: 7.2,
      fontStyle: 'bold',
      halign: 'center'
    },
    bodyStyles: {
      fontSize: 7.3,
      textColor: [15, 23, 42],
      valign: 'middle'
    },
    footStyles: {
      fillColor: [255, 251, 235],
      textColor: [15, 23, 42],
      fontSize: 7.5,
      fontStyle: 'bold'
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 26, fontStyle: 'bold' },
      2: { cellWidth: 40, fontStyle: 'bold' },
      3: { cellWidth: 34 },
      4: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 15, halign: 'right' },
      6: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
      8: { cellWidth: 12, halign: 'center' }
    },
    margin: { left: marginX, right: marginX, top: kopCtrl.kopMarginTop, bottom: 18 },
    didDrawPage: () => {
      kopCtrl.ensureKopOnCurrentPage();
    }
  });

  const finalY = (doc as any).lastAutoTable?.finalY || y + 30;
  let afterY = finalY + 5;
  const pageHeight = doc.internal.pageSize.getHeight();

  if (afterY + 46 > pageHeight - 16) {
    afterY = kopCtrl.addPageWithKop();
  }

  // Terbilang Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(marginX, afterY, pageWidth - marginX * 2, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(`Terbilang: "# ${terbilang(totalInsentif)} Rupiah #"`, marginX + 3, afterY + 6.2);

  // Signatures block synced with Master Divisi (3-column left-aligned Mengetahui)
  drawOfficialThreeColumnSignaturePdf(doc, officialSigners, {
    startY: afterY + 16,
    marginLeft: marginX,
    marginRight: marginX,
    bottomMargin: 16,
    fontName: 'helvetica',
    fontSize: 8.4,
    signatureSpaceMm: 20,
    onAddPage: () => kopCtrl.ensureKopOnCurrentPage() + 2,
    imageMap: {
      col1: { sigUrl: c1Sig },
      col2: { sigUrl: c2Sig },
      col3: { sigUrl: c3Sig }
    }
  });

  if (config.footer?.showFooter) {
    const totalPages = doc.getNumberOfPages();
    const noteText = config.footer.customDocumentNote || '';
    const confPrefix = config.footer.isConfidential
      ? `[${config.footer.confidentialText || 'DOKUMEN RESMI'}] `
      : '';
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      const fy = pageHeight - 9;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(marginX, fy - 3, pageWidth - marginX, fy - 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`${confPrefix}${noteText}`.trim(), marginX, fy);
      if (config.footer.showPageNumber) {
        doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, fy, { align: 'right' });
      }
    }
  }

  const suffix = hasRangeMode
    ? `${options.startDate}_sd_${options.endDate}`
    : options.selectedDate || 'terkini';
  doc.save(`${filePrefix}_${suffix}.pdf`);
}

function getHariIndoAkuntan(dateStr: string): string {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jum’at', 'Sabtu'];
  const match = String(dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return days[dt.getUTCDay()] || 'Jum’at';
  }
  return days[new Date().getDay()] || 'Jum’at';
}

function smartTitleCaseSppgDoc(raw: string): string {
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

function resolveBastDocContext(
  record: InsentifFasilitasRecord,
  config: MasterDocumentTemplateConfig,
  divisiList?: Array<Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi' | 'jabatanNama'>>
) {
  const signers = resolveBastFasilitasSigners(divisiList || [], {
    fallbackPihakKeduaNama: record.pihakKedua
  });
  const p = config.profile;
  const tempatLokasi = smartTitleCaseSppgDoc(p?.namaSppg || '');
  const desa = String(p?.desa || '').trim();
  const pihakPertamaInstansi =
    !desa || desa.toLowerCase() === 'temenggungan'
      ? 'SPPG Temenggungan 001 Hafshawaty'
      : `SPPG ${desa} 001`;
  const alamatParts: string[] = [];
  if (p?.alamat) alamatParts.push(p.alamat.trim());
  if (p?.rtRw) alamatParts.push(`RT/RW ${p.rtRw.trim()}`);
  if (p?.desa) alamatParts.push(`Desa ${p.desa.trim()}`);
  if (p?.kecamatan) alamatParts.push(`Kec. ${p.kecamatan.trim()}`);
  const pihakPertamaAlamat =
    alamatParts.length > 0
      ? alamatParts.join(' ')
      : 'Dusun Krajan RT/RW 003/004 Desa Temenggungan Kec. Krejengan';

  const rawInstansi2 = String(record.pemilikPenyedia || '').trim();
  const pihakKeduaInstansi =
    !rawInstansi2 || rawInstansi2 === 'Yayasan Hafshawaty Zainul Hasan'
      ? 'Yayasan Hafshawaty'
      : rawInstansi2;

  const rawAlamat2 = String(record.lokasi || '').trim();
  const pihakKeduaAlamat =
    !rawAlamat2 || rawAlamat2 === 'Kompleks Pesantren Zainul Hasan Genggong'
      ? 'Jl. Raya Condong Area Pendidikan Hafshawaty'
      : rawAlamat2;

  const tempatTtd =
    desa ||
    String(p?.kabupaten || '').replace(/^Kab\.?\s*/i, '').trim() ||
    'Temenggungan';

  const hariIndo = getHariIndoAkuntan(record.tanggalBeritaAcara);
  const tglLabel = formatTanggalIndo(record.tanggalBeritaAcara);
  const totalAmount = Math.round(Math.max(0, Number(record.totalInsentif || 0)));
  const totalFormatted = `Rp. ${totalAmount.toLocaleString('id-ID')}`;
  const terbilangText =
    totalAmount === 0
      ? 'Nol Rupiah'
      : `${terbilang(totalAmount).replace(/\s+/g, ' ').trim()} Rupiah`;

  return {
    signers,
    tempatLokasi,
    pihakPertamaInstansi,
    pihakPertamaAlamat,
    pihakKeduaInstansi,
    pihakKeduaAlamat,
    tempatTtd,
    hariIndo,
    tglLabel,
    totalFormatted,
    terbilangText
  };
}

/**
 * PRINT LANGSUNG BERITA ACARA INSENTIF FASILITAS (A4 + KOP RESMI MASTER TEMPLATE)
 */
export async function printBeritaAcaraFasilitasA4(
  record: InsentifFasilitasRecord,
  templateConfig?: MasterDocumentTemplateConfig,
  divisiList?: Array<Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi' | 'jabatanNama'>>
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoSrc =
    (await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl))) ||
    `${window.location.origin}${resolveLetterheadLogoUrl(config.letterhead.logoUrl)}`;
  const kopHtml = buildMasterKopHtml(config, logoSrc);
  const ctx = resolveBastDocContext(record, config, divisiList);

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>BAST Fasilitas - ${escapeHtml(record.nomorBa)}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 18mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: 'Times New Roman', Times, serif; font-size: 11.5pt; line-height: 1.42; }
    .doc-header { text-align: center; font-weight: bold; margin: 8px 0 18px 0; line-height: 1.32; }
    .doc-header .l1 { font-size: 12pt; text-transform: uppercase; }
    .doc-header .l2 { font-size: 11.5pt; text-transform: uppercase; }
    .doc-header .no { font-size: 11.5pt; margin-top: 1px; }
    .basmalah { font-style: italic; margin: 0 0 2px 0; }
    .intro { text-align: left; margin: 0 0 14px 0; }
    .party-heading { font-weight: bold; margin: 0 0 6px 0; }
    .party-table { width: calc(100% - 28px); margin: 0 0 14px 28px; border-collapse: collapse; line-height: 1.38; }
    .party-table td { padding: 1px 0; vertical-align: top; }
    .party-label { width: 125px; white-space: nowrap; }
    .party-colon { width: 14px; text-align: center; }
    .statement { text-align: left; margin: 4px 0 10px 0; }
    .rincian-table { width: calc(100% - 22px); margin: 0 0 14px 22px; border-collapse: collapse; line-height: 1.4; }
    .rincian-table td { padding: 1.5px 0; vertical-align: top; }
    .rincian-bullet { width: 20px; text-align: center; }
    .rincian-label { width: 105px; white-space: nowrap; }
    .rincian-colon { width: 14px; text-align: center; }
    .closing { text-align: left; margin: 0 0 22px 0; }
    .sig-table { width: 100%; border-collapse: collapse; line-height: 1.35; }
    .sig-left { width: 58%; vertical-align: top; text-align: left; }
    .sig-right { width: 42%; vertical-align: top; text-align: left; }
    .sig-space { height: 60px; }
    .sig-name { text-decoration: underline; }
    ${REPEATING_KOP_PRINT_CSS}
  </style>
</head>
<body>
  ${wrapPrintBodyWithRepeatingKop(
    kopHtml,
    `
  <div class="doc-header">
    <div class="l1">BERITA ACARA</div>
    <div class="l2">PENYERAHAN DANA INSENTIF PENANGGUNGJAWAB LEMBAGA</div>
    <div class="no">Nomor : ${escapeHtml(record.nomorBa)}</div>
  </div>
  <p class="basmalah">Bismillahirrahmanirrahiim</p>
  <p class="intro">
    Pada hari ini, ${escapeHtml(ctx.hariIndo)} tanggal ${escapeHtml(ctx.tglLabel)} bertempat di ${escapeHtml(ctx.tempatLokasi)}, kami yang bertanda tangan di bawah ini:
  </p>
  <div class="party-heading">1. Pihak Pertama (Pemberi Dana)</div>
  <table class="party-table">
    <tr><td class="party-label">Nama</td><td class="party-colon">:</td><td>${escapeHtml(ctx.signers.pihakPertamaNama)}</td></tr>
    <tr><td class="party-label">Jabatan</td><td class="party-colon">:</td><td>${escapeHtml(ctx.signers.pihakPertamaJabatan)}</td></tr>
    <tr><td class="party-label">Instansi</td><td class="party-colon">:</td><td>${escapeHtml(ctx.pihakPertamaInstansi)}</td></tr>
    <tr><td class="party-label">Alamat Instansi</td><td class="party-colon">:</td><td>${escapeHtml(ctx.pihakPertamaAlamat)}</td></tr>
  </table>
  <div class="party-heading">2. Pihak Kedua (Penerima Dana)</div>
  <table class="party-table">
    <tr><td class="party-label">Nama</td><td class="party-colon">:</td><td>${escapeHtml(ctx.signers.pihakKeduaNama)}</td></tr>
    <tr><td class="party-label">Jabatan</td><td class="party-colon">:</td><td>${escapeHtml(ctx.signers.pihakKeduaJabatan)}</td></tr>
    <tr><td class="party-label">Instansi</td><td class="party-colon">:</td><td>${escapeHtml(ctx.pihakKeduaInstansi)}</td></tr>
    <tr><td class="party-label">Alamat Instansi</td><td class="party-colon">:</td><td>${escapeHtml(ctx.pihakKeduaAlamat)}</td></tr>
  </table>
  <p class="statement">
    Dengan ini menyatakan bahwa <strong>pihak pertama</strong> telah menyerahkan dana insentif kepada <strong>pihak kedua</strong> dengan rincian sebagai berikut:
  </p>
  <table class="rincian-table">
    <tr><td class="rincian-bullet">&bull;</td><td class="rincian-label">Jenis Dana</td><td class="rincian-colon">:</td><td>Dana Insentif Penanggungjawab Lembaga</td></tr>
    <tr><td class="rincian-bullet">&bull;</td><td class="rincian-label">Periode</td><td class="rincian-colon">:</td><td>${escapeHtml(record.periode)}</td></tr>
    <tr><td class="rincian-bullet">&bull;</td><td class="rincian-label">Jumlah Dana</td><td class="rincian-colon">:</td><td>${escapeHtml(ctx.totalFormatted)} (<em>${escapeHtml(ctx.terbilangText)}</em>)</td></tr>
  </table>
  <p class="closing">
    Dana tersebut diberikan sebagai bentuk dukungan atas pelaksanaan tugas dan tanggung jawab PIC dalam mengelola program Makan Bergizi Gratis (MBG) di lingkungan Sekolah.
  </p>
  <table class="sig-table">
    <tr>
      <td class="sig-left">
        <div>&nbsp;</div>
        <div><strong>Pihak Pertama</strong></div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(ctx.signers.pihakPertamaNama)}</div>
        <div>${escapeHtml(ctx.signers.pihakPertamaJabatanTtd)}</div>
      </td>
      <td class="sig-right">
        <div>${escapeHtml(ctx.tempatTtd)}, ${escapeHtml(ctx.tglLabel)}</div>
        <div><strong>Pihak Kedua</strong></div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(ctx.signers.pihakKeduaNama)}</div>
        <div>${escapeHtml(ctx.signers.pihakKeduaJabatanTtd)}</div>
      </td>
    </tr>
  </table>
  `
  )}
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
  waitForIframeAndPrint(iframe, 2400);
}

/**
 * GENERATE BERITA ACARA INSENTIF FASILITAS PDF (DENGAN KOP RESMI MASTER TEMPLATE)
 */
export async function generateBeritaAcaraFasilitasPdf(
  record: InsentifFasilitasRecord,
  templateConfig?: MasterDocumentTemplateConfig,
  divisiList?: Array<Pick<MasterDivisi, 'nama' | 'kode' | 'kepalaDivisi' | 'jabatanNama'>>
): Promise<void> {
  const config = await resolveMasterDocumentTemplateConfig(templateConfig);
  const logoDataUrl = await loadImageAsPngDataUrl(resolveLetterheadLogoUrl(config.letterhead.logoUrl));
  const ctx = resolveBastDocContext(record, config, divisiList);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  const centerX = pageWidth / 2;
  const kopCtrl = createPdfRepeatingKopController(doc, config, logoDataUrl, {
    marginLeft: marginX,
    marginRight: marginX,
    topY: 10,
    compact: false,
    extraAfterKopMm: 2
  });
  const afterKopY = kopCtrl.firstAfterKopY;

  let y = Math.max(afterKopY + 4, 46);
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('BERITA ACARA', centerX, y, { align: 'center' });
  y += 5.2;
  doc.setFontSize(11.5);
  doc.text('PENYERAHAN DANA INSENTIF PENANGGUNGJAWAB LEMBAGA', centerX, y, { align: 'center' });
  y += 5.2;
  doc.text(`Nomor : ${record.nomorBa}`, centerX, y, { align: 'center' });

  y += 10;
  doc.setFont('times', 'italic');
  doc.setFontSize(11.5);
  doc.text('Bismillahirrahmanirrahiim', marginX, y);
  y += 5.2;

  doc.setFont('times', 'normal');
  const introText = `Pada hari ini, ${ctx.hariIndo} tanggal ${ctx.tglLabel} bertempat di ${ctx.tempatLokasi}, kami yang bertanda tangan di bawah ini:`;
  const introLines = doc.splitTextToSize(introText, contentWidth);
  doc.text(introLines, marginX, y);
  y += introLines.length * 5 + 4;

  const drawPartyRows = (heading: string, rows: Array<{ label: string; value: string }>) => {
    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.text(heading, marginX, y);
    y += 5.5;
    const labelX = marginX + 10;
    const colonX = marginX + 43;
    const valueX = marginX + 47;
    const valMaxWidth = marginX + contentWidth - valueX;
    doc.setFont('times', 'normal');
    rows.forEach((r) => {
      doc.text(r.label, labelX, y);
      doc.text(':', colonX, y);
      const valLines = doc.splitTextToSize(r.value, valMaxWidth);
      doc.text(valLines, valueX, y);
      y += Math.max(1, valLines.length) * 4.8;
    });
    y += 3.5;
  };

  drawPartyRows('1. Pihak Pertama (Pemberi Dana)', [
    { label: 'Nama', value: ctx.signers.pihakPertamaNama },
    { label: 'Jabatan', value: ctx.signers.pihakPertamaJabatan },
    { label: 'Instansi', value: ctx.pihakPertamaInstansi },
    { label: 'Alamat Instansi', value: ctx.pihakPertamaAlamat }
  ]);

  drawPartyRows('2. Pihak Kedua (Penerima Dana)', [
    { label: 'Nama', value: ctx.signers.pihakKeduaNama },
    { label: 'Jabatan', value: ctx.signers.pihakKeduaJabatan },
    { label: 'Instansi', value: ctx.pihakKeduaInstansi },
    { label: 'Alamat Instansi', value: ctx.pihakKeduaAlamat }
  ]);

  const drawInlineSegments = (
    segments: Array<{ text: string; style: 'normal' | 'bold' | 'italic' }>,
    sx: number,
    sy: number,
    maxW: number,
    lh: number
  ) => {
    const words: Array<{ text: string; style: 'normal' | 'bold' | 'italic' }> = [];
    segments.forEach((seg) => {
      seg.text.split(/(\s+)/).forEach((p) => {
        if (p.length > 0) words.push({ text: p, style: seg.style });
      });
    });
    let cx = sx;
    let cy = sy;
    for (const w of words) {
      if (/^\s+$/.test(w.text) && cx === sx) continue;
      doc.setFont('times', w.style);
      const ww = doc.getTextWidth(w.text);
      if (!/^\s+$/.test(w.text) && cx > sx && cx + ww > sx + maxW) {
        cx = sx;
        cy += lh;
      }
      if (!(/^\s+$/.test(w.text) && cx === sx)) {
        doc.text(w.text, cx, cy);
        cx += ww;
      }
    }
    return cy + lh;
  };

  y += 1;
  y = drawInlineSegments(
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
  const bulletX = marginX + 8;
  const bLabelX = marginX + 14;
  const bColonX = marginX + 41;
  const bValX = marginX + 45;
  const bValMaxWidth = marginX + contentWidth - bValX;

  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.text('•', bulletX, y);
  doc.text('Jenis Dana', bLabelX, y);
  doc.text(':', bColonX, y);
  doc.text('Dana Insentif Penanggungjawab Lembaga', bValX, y);
  y += 5.2;

  doc.text('•', bulletX, y);
  doc.text('Periode', bLabelX, y);
  doc.text(':', bColonX, y);
  const perLines = doc.splitTextToSize(record.periode, bValMaxWidth);
  doc.text(perLines, bValX, y);
  y += Math.max(1, perLines.length) * 5.2;

  doc.text('•', bulletX, y);
  doc.text('Jumlah Dana', bLabelX, y);
  doc.text(':', bColonX, y);
  y = drawInlineSegments(
    [
      { text: `${ctx.totalFormatted} (`, style: 'normal' },
      { text: ctx.terbilangText, style: 'italic' },
      { text: ')', style: 'normal' }
    ],
    bValX,
    y,
    bValMaxWidth,
    5
  );

  y += 4;
  doc.setFont('times', 'normal');
  const closingText =
    'Dana tersebut diberikan sebagai bentuk dukungan atas pelaksanaan tugas dan tanggung jawab PIC dalam mengelola program Makan Bergizi Gratis (MBG) di lingkungan Sekolah.';
  const closingLines = doc.splitTextToSize(closingText, contentWidth);
  doc.text(closingLines, marginX, y);
  y += closingLines.length * 5 + 9;
  if (y + 38 > doc.internal.pageSize.getHeight() - 15) {
    y = kopCtrl.addPageWithKop();
  }

  const rightColX = marginX + contentWidth * 0.58;
  doc.setFont('times', 'normal');
  doc.text(`${ctx.tempatTtd}, ${ctx.tglLabel}`, rightColX, y);
  doc.setFont('times', 'bold');
  doc.text('Pihak Pertama', marginX, y + 5.2);
  doc.text('Pihak Kedua', rightColX, y + 5.2);

  const sigNameY = y + 27;
  doc.setFont('times', 'normal');
  doc.text(ctx.signers.pihakPertamaNama, marginX, sigNameY);
  const wPertama = doc.getTextWidth(ctx.signers.pihakPertamaNama);
  doc.setLineWidth(0.25);
  doc.line(marginX, sigNameY + 0.9, marginX + wPertama, sigNameY + 0.9);
  doc.text(ctx.signers.pihakPertamaJabatanTtd, marginX, sigNameY + 5);

  doc.text(ctx.signers.pihakKeduaNama, rightColX, sigNameY);
  const wKedua = doc.getTextWidth(ctx.signers.pihakKeduaNama);
  doc.line(rightColX, sigNameY + 0.9, rightColX + wKedua, sigNameY + 0.9);
  doc.text(ctx.signers.pihakKeduaJabatanTtd, rightColX, sigNameY + 5);

  doc.save(`BAST_Fasilitas_${record.nomorBa.replace(/[\/\\]/g, '_')}.pdf`);
}

/**
 * GENERATE BERITA ACARA EXCEL
 */
export function generateBeritaAcaraFasilitasExcel(
  records: InsentifFasilitasRecord[],
  rangeOptions?: {
    startDate?: string;
    endDate?: string;
    dailySummary?: RekapFasilitasPeriodeSummaryDoc | null;
  }
) {
  const wb = XLSX.utils.book_new();
  const hasRange = Boolean(rangeOptions?.startDate && rangeOptions?.endDate && rangeOptions?.dailySummary);
  const dailySummary = rangeOptions?.dailySummary;

  if (hasRange && dailySummary) {
    const dailyRows: any[] = [];
    dailyRows.push(['BADAN GIZI NASIONAL - SATUAN PELAYANAN PROGRAM GIZI (SPPG)']);
    dailyRows.push(['REKAPITULASI HARIAN INSENTIF & SEWA FASILITAS (SINKRON PENERIMA MANFAAT)']);
    dailyRows.push([`Periode: ${rangeOptions?.startDate} s/d ${rangeOptions?.endDate} (${dailySummary.jumlahHari} Hari Aktif)`]);
    dailyRows.push([`Tanggal Export: ${new Date().toLocaleDateString('id-ID')}`]);
    dailyRows.push([]);
    dailyRows.push([
      'No',
      'Hari / Tanggal',
      'Tanggal ISO',
      'Jumlah Lembaga',
      'Porsi Besar',
      'Porsi Kecil',
      'Total Sasaran PM',
      'Tarif / PM (Rp)',
      'Total Insentif Harian (Rp)'
    ]);

    dailySummary.detailHarian.forEach((d, idx) => {
      dailyRows.push([
        idx + 1,
        `${getHariIndoAkuntan(d.tanggal)}, ${formatTanggalIndo(d.tanggal)}`,
        d.tanggal,
        Number(d.jumlahInstansi || 0),
        Number(d.porsiBesar || 0),
        Number(d.porsiKecil || 0),
        Number(d.jumlahSasaran || 0),
        Number(d.tarifPerPm || 2000),
        Number(d.nominalHarian || 0)
      ]);
    });

    dailyRows.push([
      '',
      `TOTAL AKUMULASI (${dailySummary.jumlahHari} Hari)`,
      `${rangeOptions?.startDate} s/d ${rangeOptions?.endDate}`,
      '',
      Number(dailySummary.totalPorsiBesar || 0),
      Number(dailySummary.totalPorsiKecil || 0),
      Number(dailySummary.totalSasaran || 0),
      Number(dailySummary.tarifPerPm || 2000),
      Number(dailySummary.totalInsentif || 0)
    ]);

    const wsDaily = XLSX.utils.aoa_to_sheet(dailyRows);
    wsDaily['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 14 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 18 },
      { wch: 16 },
      { wch: 24 }
    ];
    XLSX.utils.book_append_sheet(wb, wsDaily, 'Rekap Harian PM');
  }

  const rows: any[] = [];

  rows.push(['BADAN GIZI NASIONAL - SATUAN PELAYANAN PROGRAM GIZI (SPPG)']);
  rows.push(['REKAPITULASI BERITA ACARA & INSENTIF FASILITAS PENDUKUNG']);
  rows.push([`Tanggal Export: ${new Date().toLocaleDateString('id-ID')}`]);
  rows.push([]);

  rows.push([
    'No',
    'Nomor Berita Acara',
    'Nama Fasilitas',
    'Lokasi',
    'Pemilik / Penyedia',
    'Pihak Pertama (SPPG)',
    'Pihak Kedua (Pengelola)',
    'Kompensasi Pokok (Rp)',
    'Biaya Utilitas (Rp)',
    'Total Insentif (Rp)',
    'Terbilang',
    'Periode',
    'Tanggal Berita Acara',
    'Status'
  ]);

  records.forEach((r, idx) => {
    const nominal = hasRange && dailySummary ? dailySummary.totalInsentif : r.totalInsentif;
    rows.push([
      idx + 1,
      r.nomorBa,
      r.namaFasilitas,
      r.lokasi,
      r.pemilikPenyedia,
      r.pihakPertama,
      r.pihakKedua,
      r.kompensasiBulan,
      r.biayaUtilitas,
      nominal,
      `${terbilang(nominal)} Rupiah`,
      hasRange ? `${rangeOptions?.startDate} s/d ${rangeOptions?.endDate}` : r.periode,
      r.tanggalBeritaAcara,
      r.status
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 22 },
    { wch: 26 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 35 },
    { wch: 22 },
    { wch: 18 },
    { wch: 14 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Insentif Fasilitas');
  const suffix =
    hasRange && rangeOptions?.startDate && rangeOptions?.endDate
      ? `${rangeOptions.startDate}_sd_${rangeOptions.endDate}`
      : new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `Rekap_Insentif_Fasilitas_${suffix}.xlsx`);
}

/**
 * EXPORT RAB / REALISASI EXCEL
 */
export function exportTableToExcel(data: any[], headers: string[], fileName: string, sheetName: string) {
  const wb = XLSX.utils.book_new();
  const rows: any[] = [];
  rows.push(['BADAN GIZI NASIONAL - SATUAN PELAYANAN PROGRAM GIZI (SPPG)']);
  rows.push([`LAPORAN KEUANGAN: ${sheetName.toUpperCase()}`]);
  rows.push([`Tanggal Export: ${new Date().toLocaleDateString('id-ID')}`]);
  rows.push([]);
  rows.push(headers);

  data.forEach(item => {
    rows.push(item);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 30));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}
