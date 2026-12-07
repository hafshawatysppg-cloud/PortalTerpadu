import React, { useState, useEffect } from 'react';
import {
  ClipboardCheck,
  Printer,
  Save,
  Plus,
  Trash2,
  FileText,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit3,
  Download
} from 'lucide-react';
import { generateUniqueDocId } from '../../lib/firestoreHelper';
import { getAuthHeaders } from '../../lib/authHeaders';
import { safeParseJson } from '../../lib/safeJson';
import { MasterMenuRecord } from '../../types/masterMenu';
import { MasterDivisi } from '../../types';
import { printOrganoleptikA4, downloadOrganoleptikPdf } from '../../utils/organoleptikPdfHelper';
import {
  fetchMasterDivisiList,
  resolveGiziReportSigners
} from '../../utils/divisiDistribusiHelper';
import { useDocumentTemplate } from '../../contexts/DocumentTemplateContext';
import { GlobalReportHeader } from '../document/GlobalReportHeader';
import { PrintableReportShell } from '../document/PrintableReportShell';

export interface OrganoleptikRow {
  no: number;
  namaMakanan: string;
  rasa: string;
  warna: string;
  aroma: string;
  tekstur: string;
  statusWaktu: string;
  ket: string;
}

export interface OrganoleptikRecord {
  id: string;
  namaPemeriksa: string;
  tempatPemeriksaan: 'SPPG' | 'Satuan Pendidikan' | 'Posyandu/Lainnya';
  namaTempatPemeriksa: string;
  tanggalPemeriksaan: string;
  waktuPemeriksaan: string;
  rows: OrganoleptikRow[];
  kesimpulan: 'Aman dikonsumsi' | 'Tidak aman dikonsumsi';
  updatedAt: string;
}

const DEFAULT_ROWS: OrganoleptikRow[] = [
  { no: 1, namaMakanan: 'Nasi', rasa: '', warna: '', aroma: '', tekstur: '', statusWaktu: '', ket: '' },
  { no: 2, namaMakanan: 'Telur ceplok gurih', rasa: '', warna: '', aroma: '', tekstur: '', statusWaktu: '', ket: '' },
  { no: 3, namaMakanan: 'Tempe kecap & kerupuk udang', rasa: '', warna: '', aroma: '', tekstur: '', statusWaktu: '', ket: '' },
  { no: 4, namaMakanan: 'Capcay brokoli, jamur kuping & wortel', rasa: '', warna: '', aroma: '', tekstur: '', statusWaktu: '', ket: '' },
  { no: 5, namaMakanan: 'Apel fuji', rasa: '', warna: '', aroma: '', tekstur: '', statusWaktu: '', ket: '' },
  { no: 6, namaMakanan: '', rasa: '', warna: '', aroma: '', tekstur: '', statusWaktu: '', ket: '' },
];

const EMPTY_MASTER_MENUS: MasterMenuRecord[] = [];

interface OrganoleptikViewProps {
  masterMenus?: MasterMenuRecord[];
}

export const OrganoleptikView: React.FC<OrganoleptikViewProps> = ({ masterMenus = EMPTY_MASTER_MENUS }) => {
  const { config: docTemplateConfig } = useDocumentTemplate();
  const [activeTab, setActiveTab] = useState<'form' | 'print' | 'riwayat'>('form');
  const [records, setRecords] = useState<OrganoleptikRecord[]>([]);
  const [divisiList, setDivisiList] = useState<MasterDivisi[]>([]);

  const [editingId, setEditingId] = useState<string>('');
  const [namaPemeriksa, setNamaPemeriksa] = useState<string>('');
  const [tempatPemeriksaan, setTempatPemeriksaan] = useState<'SPPG' | 'Satuan Pendidikan' | 'Posyandu/Lainnya'>('SPPG');
  const [namaTempatPemeriksa, setNamaTempatPemeriksa] = useState<string>('');
  const [tanggalPemeriksaan, setTanggalPemeriksaan] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [waktuPemeriksaan, setWaktuPemeriksaan] = useState<string>('');
  const [rows, setRows] = useState<OrganoleptikRow[]>(DEFAULT_ROWS);
  const [kesimpulan, setKesimpulan] = useState<'Aman dikonsumsi' | 'Tidak aman dikonsumsi'>('Aman dikonsumsi');

  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadDivisi = (force = false) => {
      fetchMasterDivisiList(force).then((list) => {
        if (mounted && Array.isArray(list)) {
          setDivisiList(list);
        }
      });
    };
    loadDivisi(false);
    const onDivisiRefresh = (ev: Event) => {
      const detail = (ev as CustomEvent<{ collection?: string }>).detail;
      if (!detail?.collection || detail.collection === 'divisi') {
        loadDivisi(true);
      }
    };
    window.addEventListener('sppg-mysql-collection-refresh', onDivisiRefresh);
    return () => {
      mounted = false;
      window.removeEventListener('sppg-mysql-collection-refresh', onDivisiRefresh);
    };
  }, []);

  const officialSigners = React.useMemo(
    () => resolveGiziReportSigners(divisiList, docTemplateConfig),
    [divisiList, docTemplateConfig]
  );

  const formatParenSignerName = (name?: string) => {
    const clean = String(name || '').trim();
    if (!clean) return '(-)';
    if (clean.startsWith('(') && clean.endsWith(')')) return clean;
    return `(${clean})`;
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  const persistOrganoleptikBackup = async (list: OrganoleptikRecord[]) => {
    try {
      await fetch('/api/v1/cloud/collection/organoleptik_v1', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ data: list })
      });
    } catch (_) {}
  };

  useEffect(() => {
    let active = true;
    const loadFromMysql = async () => {
      try {
        const res = await fetch('/api/organoleptik');
        if (res.ok && active) {
          const json = await safeParseJson<{ success?: boolean; data?: OrganoleptikRecord[] }>(res);
          if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
            setRecords(json.data);
            return;
          }
        }
        const fbRes = await fetch('/api/v1/cloud/collection/organoleptik_v1');
        if (fbRes.ok && active) {
          const fbJson = await safeParseJson<{ success?: boolean; data?: OrganoleptikRecord[] }>(fbRes);
          if (fbJson?.success && Array.isArray(fbJson.data)) {
            setRecords(fbJson.data);
          }
        }
      } catch (err) {
        console.error('Gagal memuat data Uji Organoleptik dari MySQL:', err);
      }
    };

    void loadFromMysql();
    const handleRefresh = () => {
      void loadFromMysql();
    };
    window.addEventListener('sppg-mysql-collection-refresh', handleRefresh);

    return () => {
      active = false;
      window.removeEventListener('sppg-mysql-collection-refresh', handleRefresh);
    };
  }, []);

  // Auto-fill Nama Makanan strictly from Master Menu matching tanggalPemeriksaan (empty if none)
  useEffect(() => {
    if (editingId) return;
    const matchedMenu = masterMenus.find((m) => m.tanggalPelaksanaan === tanggalPemeriksaan);
    if (matchedMenu && matchedMenu.menuItems.length > 0) {
      const mappedRows: OrganoleptikRow[] = matchedMenu.menuItems.map((item, idx) => ({
        no: idx + 1,
        namaMakanan: item,
        rasa: '',
        warna: '',
        aroma: '',
        tekstur: '',
        statusWaktu: '',
        ket: '',
      }));
      setRows(mappedRows);
    } else {
      setRows((prev) => (prev.length === 0 ? prev : []));
    }
  }, [tanggalPemeriksaan, masterMenus, editingId]);

  const handleRowChange = (index: number, field: keyof OrganoleptikRow, value: string) => {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        no: prev.length + 1,
        namaMakanan: '',
        rasa: '',
        warna: '',
        aroma: '',
        tekstur: '',
        statusWaktu: '',
        ket: '',
      },
    ]);
  };

  const handleRemoveRow = (index: number) => {
    if (rows.length <= 1) return;
    setRows((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((r, idx) => ({ ...r, no: idx + 1 }))
    );
  };

  const handleResetForm = () => {
    setEditingId('');
    setNamaPemeriksa('');
    setTempatPemeriksaan('SPPG');
    setNamaTempatPemeriksa('');
    setTanggalPemeriksaan(new Date().toISOString().split('T')[0]);
    setWaktuPemeriksaan('');
    setRows(DEFAULT_ROWS.map((r) => ({ ...r })));
    setKesimpulan('Aman dikonsumsi');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = Boolean(editingId);
    const id = editingId || generateUniqueDocId(`org_${tanggalPemeriksaan}`);
    const record: OrganoleptikRecord = {
      id,
      namaPemeriksa: namaPemeriksa || '',
      tempatPemeriksaan,
      namaTempatPemeriksa: namaTempatPemeriksa || '',
      tanggalPemeriksaan,
      waktuPemeriksaan: waktuPemeriksaan || '',
      rows: rows.map((r, idx) => ({
        no: idx + 1,
        namaMakanan: r.namaMakanan || '',
        rasa: r.rasa || '',
        warna: r.warna || '',
        aroma: r.aroma || '',
        tekstur: r.tekstur || '',
        statusWaktu: r.statusWaktu || '',
        ket: r.ket || '',
      })),
      kesimpulan,
      updatedAt: new Date().toISOString(),
    };

    const nextList = [record, ...records.filter((r) => r.id !== id)].sort((a, b) =>
      (b.tanggalPemeriksaan || '').localeCompare(a.tanggalPemeriksaan || '')
    );

    try {
      const endpoint = isEdit ? `/api/organoleptik/${encodeURIComponent(id)}` : '/api/organoleptik';
      const res = await fetch(endpoint, {
        method: isEdit ? 'PUT' : 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          ...record,
          tanggal: record.tanggalPemeriksaan,
          kategori: record.tempatPemeriksaan,
          status: record.kesimpulan,
        }),
      });
      const json = await safeParseJson<{ success?: boolean; message?: string }>(res);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || 'Gagal menyimpan data Uji Organoleptik ke MySQL Server');
      }
      setRecords(nextList);
      void persistOrganoleptikBackup(nextList);
      setEditingId(id);
      showToast('Data Uji Organoleptik berhasil disimpan ke MySQL!');
      setActiveTab('print');
    } catch (err: any) {
      showToast(err?.message || 'Gagal menyimpan data Uji Organoleptik ke MySQL Server', 'error');
    }
  };

  const handleLoadRecord = (rec: OrganoleptikRecord, targetTab: 'form' | 'print') => {
    setEditingId(rec.id);
    setNamaPemeriksa(rec.namaPemeriksa);
    setTempatPemeriksaan(rec.tempatPemeriksaan);
    setNamaTempatPemeriksa(rec.namaTempatPemeriksa);
    setTanggalPemeriksaan(rec.tanggalPemeriksaan);
    setWaktuPemeriksaan(rec.waktuPemeriksaan);
    setRows(rec.rows.length > 0 ? rec.rows : DEFAULT_ROWS);
    setKesimpulan(rec.kesimpulan);
    setActiveTab(targetTab);
  };

  const handleDeleteRecord = async (id: string) => {
    if (!window.confirm('Hapus data checklist uji organoleptik ini?')) return;
    const nextList = records.filter((r) => r.id !== id);

    try {
      const res = await fetch(`/api/organoleptik/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const json = await safeParseJson<{ success?: boolean; message?: string }>(res);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || 'Gagal menghapus data Uji Organoleptik dari MySQL');
      }
      setRecords(nextList);
      void persistOrganoleptikBackup(nextList);
      if (editingId === id) {
        handleResetForm();
      }
      showToast('Data berhasil dihapus.');
    } catch (err: any) {
      showToast(err?.message || 'Gagal menghapus data Uji Organoleptik dari MySQL', 'error');
    }
  };

  const formatTanggalIndo = (iso: string) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const mIdx = parseInt(m, 10) - 1;
    return `${d} ${months[mIdx] || m} ${y}`;
  };

  const buildPrintPayload = () => ({
    namaPemeriksa,
    tempatPemeriksaan,
    namaTempatPemeriksa,
    tanggalPemeriksaan,
    tanggalFormatted: formatTanggalIndo(tanggalPemeriksaan),
    waktuPemeriksaan,
    rows,
    templateConfig: docTemplateConfig,
  });

  const handlePrintA4 = async () => {
    await printOrganoleptikA4(buildPrintPayload());
  };

  const handleDownloadPdf = async () => {
    try {
      await downloadOrganoleptikPdf(buildPrintPayload());
      showToast('File PDF Uji Organoleptik berhasil diunduh!');
    } catch {
      showToast('Gagal mengunduh file PDF.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed bottom-24 md:bottom-5 right-4 md:right-5 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 text-xs font-bold text-white print:hidden ${
            toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span className="flex-1">{toast.text}</span>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'form'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Form Uji Organoleptik</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('print')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'print'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span>Preview & Print Out</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('riwayat')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'riwayat'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Riwayat ({records.length})</span>
          </button>
        </div>

        {activeTab === 'print' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintA4}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak A4</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: FORM INPUT */}
      {activeTab === 'form' && (
        <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Form Checklist Uji Organoleptik
              </h3>
              <p className="text-xs text-slate-500">
                Isi hasil pemeriksaan organoleptik (skor 1-5) untuk dicetak atau disimpan ke riwayat.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetForm}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
            >
              Reset Form
            </button>
          </div>

          {/* Identitas Pemeriksaan */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Tanggal Pemeriksaan</label>
              <input
                type="date"
                value={tanggalPemeriksaan}
                onChange={(e) => setTanggalPemeriksaan(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Tabel Input Makanan */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                <tr>
                  <th className="p-2.5 w-10 text-center">No</th>
                  <th className="p-2.5 min-w-[180px]">Nama Makanan</th>
                  <th className="p-2.5 w-16 text-center">Rasa (1-5)</th>
                  <th className="p-2.5 w-16 text-center">Warna (1-5)</th>
                  <th className="p-2.5 w-16 text-center">Aroma (1-5)</th>
                  <th className="p-2.5 w-16 text-center">Tekstur (1-5)</th>
                  <th className="p-2.5 min-w-[160px]">Waktu Uji</th>
                  <th className="p-2.5 min-w-[120px]">KET</th>
                  <th className="p-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="p-2 text-center font-bold">{row.no}</td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.namaMakanan}
                        onChange={(e) => handleRowChange(idx, 'namaMakanan', e.target.value)}
                        placeholder="Nama menu..."
                        className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </td>
                    {(['rasa', 'warna', 'aroma', 'tekstur'] as const).map((field) => (
                      <td key={field} className="p-2">
                        <select
                          value={row[field]}
                          onChange={(e) => handleRowChange(idx, field, e.target.value)}
                          className="w-full px-1.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-bold"
                        >
                          <option value="">-</option>
                          <option value="5">5</option>
                          <option value="4">4</option>
                          <option value="3">3</option>
                          <option value="2">2</option>
                          <option value="1">1</option>
                        </select>
                      </td>
                    ))}
                    <td className="p-2">
                      <select
                        value={row.statusWaktu}
                        onChange={(e) => handleRowChange(idx, 'statusWaktu', e.target.value)}
                        className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <option value="">- Pilih -</option>
                        <option value="Sebelum Pengantaran">Sebelum Pengantaran</option>
                        <option value="Saat tiba di lokasi">Saat tiba di lokasi</option>
                        <option value="Sebelum dikonsumsi">Sebelum dikonsumsi</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={row.ket}
                        onChange={(e) => handleRowChange(idx, 'ket', e.target.value)}
                        placeholder="Keterangan..."
                        className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Hapus Baris"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 mb-20 md:mb-0">
            <button
              type="button"
              onClick={handleAddRow}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Baris Makanan</span>
            </button>

            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Save className="w-4 h-4" />
              <span>Simpan & Lihat Print Out</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: PRINT OUT FORMAT PERSIS PDF (LAMPIRAN A4) */}
      {activeTab === 'print' && (
        <div className="organoleptik-print-sheet bg-white text-black p-6 sm:p-[14mm_18mm] rounded-2xl border border-slate-200 shadow-sm w-full max-w-[210mm] min-h-[297mm] mx-auto font-['Times_New_Roman',Times,serif] print:border-none print:shadow-none print:p-0 print:max-w-none print:min-h-0">
          <PrintableReportShell
            kop={
              <GlobalReportHeader documentTypeId="laporan-menu" showMetaGrid={false} hideTitle className="mb-4" />
            }
          >

          {/* Judul */}
          <h2 className="text-center font-bold text-sm sm:text-base uppercase tracking-wider mb-4">
            CHECKLIST UJI ORGANOLEPTIK
          </h2>

          {/* Identitas */}
          <table className="w-full text-xs mb-4">
            <tbody>
              <tr>
                <td className="w-44 py-0.5">Nama Pemeriksa</td>
                <td className="w-4">:</td>
                <td className="py-0.5 font-semibold">{namaPemeriksa}</td>
              </tr>
              <tr>
                <td className="py-0.5">Tempat Pemeriksaan</td>
                <td>:</td>
                <td className="py-0.5">
                  <span className={tempatPemeriksaan === 'SPPG' ? 'font-bold underline' : ''}>SPPG</span>
                  {' / '}
                  <span className={tempatPemeriksaan === 'Satuan Pendidikan' ? 'font-bold underline' : ''}>Satuan Pendidikan</span>
                  {' / '}
                  <span className={tempatPemeriksaan === 'Posyandu/Lainnya' ? 'font-bold underline' : ''}>Posyandu/Lainnya</span>
                </td>
              </tr>
              <tr>
                <td className="py-0.5">Nama Tempat Pemeriksa</td>
                <td>:</td>
                <td className="py-0.5 font-semibold">{namaTempatPemeriksa}</td>
              </tr>
              <tr>
                <td className="py-0.5">Tanggal Pemeriksaan</td>
                <td>:</td>
                <td className="py-0.5 font-semibold">{formatTanggalIndo(tanggalPemeriksaan)}</td>
              </tr>
              <tr>
                <td className="py-0.5">Waktu Pemeriksaan</td>
                <td>:</td>
                <td className="py-0.5 font-semibold">{waktuPemeriksaan}</td>
              </tr>
            </tbody>
          </table>

          {/* Tabel Checklist */}
          <div className="w-full overflow-x-auto print:overflow-visible mb-4">
          <table className="w-full min-w-[600px] print:min-w-0 border-collapse border border-black text-xs">
            <thead>
              <tr>
                <th rowSpan={2} className="border border-black px-2 py-1.5 w-10 text-center font-bold">
                  No
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1.5 text-center font-bold">
                  Nama Makanan
                </th>
                <th colSpan={4} className="border border-black px-2 py-1 text-center font-bold">
                  Hasil Pemeriksaan (diberi skor 1-5)
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1.5 w-36 text-center font-bold leading-tight">
                  Sebelum Pengantaran/saat tiba di lokasi/sebelum dikonsumsi
                </th>
                <th rowSpan={2} className="border border-black px-2 py-1.5 w-20 text-center font-bold">
                  KET
                </th>
              </tr>
              <tr>
                <th className="border border-black px-2 py-1 w-12 text-center font-bold">Rasa</th>
                <th className="border border-black px-2 py-1 w-12 text-center font-bold">Warna</th>
                <th className="border border-black px-2 py-1 w-12 text-center font-bold">Aroma</th>
                <th className="border border-black px-2 py-1 w-12 text-center font-bold">Tekstur</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.no}>
                  <td className="border border-black px-2 py-1.5 text-center">{row.no}</td>
                  <td className="border border-black px-2 py-1.5">{row.namaMakanan}</td>
                  <td className="border border-black px-2 py-1.5 text-center">{row.rasa}</td>
                  <td className="border border-black px-2 py-1.5 text-center">{row.warna}</td>
                  <td className="border border-black px-2 py-1.5 text-center">{row.aroma}</td>
                  <td className="border border-black px-2 py-1.5 text-center">{row.tekstur}</td>
                  <td className="border border-black px-2 py-1.5 text-center text-[11px]">{row.statusWaktu}</td>
                  <td className="border border-black px-2 py-1.5 text-center">{row.ket}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={6} className="border border-black px-2 py-2 text-center font-bold">
                  Kesimpulan Menu MBG
                </td>
                <td className="border border-black px-2 py-2 text-center font-semibold">
                  Tidak/Aman dikonsumsi
                </td>
                <td className="border border-black px-2 py-2"></td>
              </tr>
            </tbody>
          </table>
          </div>

          {/* Catatan & Skor */}
          <div className="text-[11px] space-y-2 mb-6">
            <div>
              <p className="font-semibold">Catatan :</p>
              <ol className="list-decimal list-inside pl-2 space-y-0.5">
                <li>
                  Silakan dipilih salah satu untuk pengisian hasil pelaksanaan uji organoleptic (Sebelum Pengantaran/Saat tiba di Lokasi/Sebelum dikonsumsi)
                </li>
                <li>
                  Form dibawa oleh supir untuk diberikan ke penanggung jawab program MBG dan diambil Kembali bersamaan dengan pengambilan ompreng MBG, dan dibawa Kembali ke SPPG.
                </li>
              </ol>
            </div>

            <div>
              <p className="font-semibold">Skor :</p>
              <div className="grid grid-cols-[90px_10px_1fr] pl-2">
                <span>Sangat baik</span><span>:</span><span>5</span>
                <span>Baik</span><span>:</span><span>4</span>
                <span>Cukup</span><span>:</span><span>3</span>
                <span>Kurang</span><span>:</span><span>2</span>
                <span>Tidak baik</span><span>:</span><span>1</span>
              </div>
            </div>
          </div>

          {/* Tanda Tangan: Pengawas Gizi (Kiri), Pemeriksa (Kanan, nama kosong titik-titik), Kepala SPPG (Paling Bawah Tengah) */}
          <div className="w-full mt-6 pt-2 page-break-inside-avoid text-slate-900 text-xs">
            <div className="flex flex-row justify-between items-start gap-6 w-full">
              {/* Sebelah Kiri: Pengawas Gizi */}
              <div className="flex flex-col items-start text-left min-w-[160px]">
                <div className="leading-snug text-slate-900">
                  <span className="block font-normal">{officialSigners.col1.roleLabel}</span>
                  <span className="block font-normal">{officialSigners.col1.jabatan}</span>
                </div>

                <div className="h-14 my-1.5 w-full flex items-center justify-start relative">
                  {officialSigners.col1.stampImageUrl && (
                    <img
                      src={officialSigners.col1.stampImageUrl}
                      alt="Cap Resmi SPPG"
                      className="max-h-12 max-w-12 object-contain opacity-80 pointer-events-none absolute left-10 z-0"
                    />
                  )}
                  {officialSigners.col1.signatureImageUrl && (
                    <img
                      src={officialSigners.col1.signatureImageUrl}
                      alt={`Tanda Tangan ${officialSigners.col1.nama}`}
                      className="max-h-12 max-w-[130px] object-contain relative z-10"
                    />
                  )}
                </div>

                <div className="font-bold text-slate-950 text-left">
                  {formatParenSignerName(officialSigners.col1.nama)}
                </div>
              </div>

              {/* Sebelah Kanan: Pemeriksa (nama kosong dikasih titik-titik) */}
              <div className="flex flex-col items-center text-center min-w-[175px]">
                <div className="leading-snug text-slate-900">
                  <span className="block font-normal">&nbsp;</span>
                  <span className="block font-normal">Pemeriksa</span>
                </div>

                <div className="h-14 my-1.5 w-full" />

                <div className="font-bold text-slate-950 text-center whitespace-nowrap">
                  ( .................................... )
                </div>
              </div>
            </div>

            {/* Paling Bawah Tengah: Kepala SPPG */}
            <div className="mt-6 flex flex-col items-center text-center w-full">
              <div className="leading-snug text-slate-900 text-center">
                <span className="block font-normal">Mengetahui</span>
                <span className="block font-normal">{officialSigners.col2.jabatan}</span>
              </div>

              <div className="h-14 my-1.5 w-52 flex items-center justify-center relative">
                {officialSigners.col2.stampImageUrl && (
                  <img
                    src={officialSigners.col2.stampImageUrl}
                    alt="Cap Resmi SPPG"
                    className="max-h-12 max-w-12 object-contain opacity-80 pointer-events-none absolute left-1/2 translate-x-1 z-0"
                  />
                )}
                {officialSigners.col2.signatureImageUrl && (
                  <img
                    src={officialSigners.col2.signatureImageUrl}
                    alt={`Tanda Tangan ${officialSigners.col2.nama}`}
                    className="max-h-12 max-w-[130px] object-contain relative z-10"
                  />
                )}
              </div>

              <div className="font-bold text-slate-950 text-center">
                {formatParenSignerName(officialSigners.col2.nama)}
              </div>
            </div>
          </div>
          </PrintableReportShell>
        </div>
      )}

      {/* TAB 3: RIWAYAT */}
      {activeTab === 'riwayat' && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 print:hidden">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
            Riwayat Checklist Uji Organoleptik
          </h3>
          {records.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Belum ada data uji organoleptik yang tersimpan.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200">
                  <tr>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700">Tanggal</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700">Pemeriksa</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700">Tempat</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700">Kesimpulan</th>
                    <th className="p-3 border-b border-slate-200 dark:border-slate-700 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {records.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="p-3 font-semibold">{formatTanggalIndo(rec.tanggalPemeriksaan)}</td>
                      <td className="p-3">{rec.namaPemeriksa || '-'}</td>
                      <td className="p-3">
                        {rec.tempatPemeriksaan} {rec.namaTempatPemeriksa ? `(${rec.namaTempatPemeriksa})` : ''}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            rec.kesimpulan === 'Aman dikonsumsi'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {rec.kesimpulan}
                        </span>
                      </td>
                      <td className="p-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleLoadRecord(rec, 'print')}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Print</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLoadRecord(rec, 'form')}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
