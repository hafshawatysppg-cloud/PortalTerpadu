import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mail, Plus, Check, FileText, CheckCircle2, XCircle } from 'lucide-react';
import { SuratKeluar, TemplateSurat } from '../../types';
import { Badge } from '../../components/common/Badge';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { MasterDetailLayout } from '../../components/layout/MasterDetailLayout';

export const SuratKeluarView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<SuratKeluar[]>([]);
  const [templates, setTemplates] = useState<TemplateSurat[]>([]);
  const [search, setSearch] = useState('');
  const [detailMode, setDetailMode] = useState<'detail' | 'create'>('detail');
  const [selectedItem, setSelectedItem] = useState<SuratKeluar | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const { data: realtimeSuratKeluar } = useFirestoreRealtime<SuratKeluar>('suratKeluar');

  useEffect(() => {
    if (realtimeSuratKeluar && realtimeSuratKeluar.length > 0) {
      setItems(realtimeSuratKeluar);
    }
  }, [realtimeSuratKeluar]);

  const [form, setForm] = useState({
    nomorSurat: '',
    tujuan: '',
    perihal: '',
    templateId: 'TMP-001',
    pembuat: 'Siti Rahmawati, S.STP',
  });

  const fetchData = async () => {
    try {
      const res1 = await fetch('/api/v1/esurat/surat-keluar');
      const data1 = await res1.json();
      if (data1.success) setItems(data1.data);

      const res2 = await fetch('/api/v1/esurat/templates');
      const data2 = await res2.json();
      if (data2.success) setTemplates(data2.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!selectedItem && items.length > 0 && detailMode === 'detail') {
      setSelectedItem(items[0]);
    }
  }, [items, selectedItem, detailMode]);

  const handleGenerateNumber = async () => {
    try {
      const res = await fetch('/api/v1/esurat/surat-keluar/generate-number', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ divisiCode: 'TIK' }),
      });
      const data = await res.json();
      if (data.success) {
        setForm((prev) => ({ ...prev, nomorSurat: data.data.nomorSurat }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/esurat/surat-keluar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setForm({
          nomorSurat: '',
          tujuan: '',
          perihal: '',
          templateId: 'TMP-001',
          pembuat: 'Siti Rahmawati, S.STP',
        });
        setDetailMode('detail');
        await fetchData();
        if (data.data) setSelectedItem(data.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleApprove = async (id: string, status: 'Disetujui' | 'Ditolak') => {
    try {
      const res = await fetch(`/api/v1/esurat/surat-keluar/${id}/approve`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          statusApproval: status,
          approver: 'Dr. H. Ahmad Pratama, M.Kom',
        }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchData();
        setSelectedItem((prev) =>
          prev && prev.id === id
            ? { ...prev, statusApproval: status, approver: 'Dr. H. Ahmad Pratama, M.Kom' }
            : prev
        );
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredItems = items.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.nomorSurat.toLowerCase().includes(q) ||
      item.tujuan.toLowerCase().includes(q) ||
      item.perihal.toLowerCase().includes(q)
    );
  });

  const esuratTabs = [
    { label: 'Masuk', path: '/e-surat/masuk', active: false },
    { label: 'Keluar', path: '/e-surat/keluar', active: location.pathname.includes('/keluar') },
    { label: 'Disposisi', path: '/e-surat/disposisi', active: false },
    { label: 'Arsip', path: '/e-surat/arsip', active: false },
  ];

  return (
    <MasterDetailLayout
      title="e-Surat: Surat Keluar"
      subtitle="Penomoran otomatis, template & approval"
      countLabel={`${filteredItems.length} Draft`}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari nomor, tujuan, perihal..."
      addButtonLabel="Buat Draft"
      onAddNew={() => {
        void handleGenerateNumber();
        setDetailMode('create');
        setMobileShowDetail(true);
      }}
      mobileShowDetail={mobileShowDetail}
      onMobileBack={() => setMobileShowDetail(false)}
      mobileBackLabel="Kembali ke Surat Keluar"
      topSlot={
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl text-[11px] font-semibold">
          {esuratTabs.map((tab) => (
            <button
              key={tab.path}
              type="button"
              onClick={() => navigate(tab.path)}
              className={`py-1.5 px-2 rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                tab.active
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      }
      listContent={
        filteredItems.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Belum ada data surat keluar ditemukan.
          </div>
        ) : (
          <div>
            {filteredItems.map((item) => {
              const isActive = detailMode === 'detail' && selectedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedItem(item);
                    setDetailMode('detail');
                    setMobileShowDetail(true);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1.5 ${
                    isActive
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                      {item.nomorSurat}
                    </span>
                    <Badge
                      variant={
                        item.statusApproval === 'Disetujui'
                          ? 'success'
                          : item.statusApproval === 'Ditolak'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {item.statusApproval}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                    {item.perihal}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
                    <span className="truncate">{item.tujuan}</span>
                    <span className="tabular-nums shrink-0">{item.tanggalSurat}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )
      }
      detailContent={
        detailMode === 'create' ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Buat Draft Surat Keluar Baru
                </h2>
                <p className="text-xs text-slate-500">
                  Penerbitan nomor otomatis &amp; pemilihan template surat resmi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailMode('detail')}
                className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nomor Surat Otomatis *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateNumber}
                    className="text-xs text-emerald-600 hover:underline font-semibold cursor-pointer"
                  >
                    Generate Ulang
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={form.nomorSurat}
                  onChange={(e) => setForm({ ...form, nomorSurat: e.target.value })}
                  className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pilih Template Surat Resmi
                </label>
                <select
                  value={form.templateId}
                  onChange={(e) => setForm({ ...form, templateId: e.target.value })}
                  className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nama} ({t.kategori})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Instansi Tujuan *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Instansi atau nama tujuan"
                  value={form.tujuan}
                  onChange={(e) => setForm({ ...form, tujuan: e.target.value })}
                  className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Perihal Surat *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Perihal surat keluar"
                  value={form.perihal}
                  onChange={(e) => setForm({ ...form, perihal: e.target.value })}
                  className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2 mb-20 md:mb-0">
                <button
                  type="button"
                  onClick={() => setDetailMode('detail')}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold cursor-pointer flex items-center justify-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer flex items-center justify-center"
                >
                  Ajukan untuk Approval
                </button>
              </div>
            </form>
          </div>
        ) : selectedItem ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {selectedItem.nomorSurat}
                  </span>
                  <Badge
                    variant={
                      selectedItem.statusApproval === 'Disetujui'
                        ? 'success'
                        : selectedItem.statusApproval === 'Ditolak'
                        ? 'danger'
                        : 'warning'
                    }
                  >
                    {selectedItem.statusApproval}
                  </Badge>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {selectedItem.perihal}
                </h2>
                <p className="text-xs text-slate-500">Tujuan: {selectedItem.tujuan}</p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {selectedItem.statusApproval === 'Menunggu Approval' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApprove(selectedItem.id, 'Disetujui')}
                      className="min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApprove(selectedItem.id, 'Ditolak')}
                      className="min-h-[44px] px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </>
                )}
                {selectedItem.statusApproval === 'Disetujui' && (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" /> PDF Siap Cetak
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block">Tanggal Surat</span>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1 block">
                  {selectedItem.tanggalSurat}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block">Pembuat Draft</span>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 block">
                  {selectedItem.pembuat}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block">Pejabat Approver</span>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 block">
                  {selectedItem.approver || 'Menunggu Pimpinan'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200/80 dark:border-slate-800 space-y-3">
            <Mail className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Pilih surat keluar atau buat draft baru
            </p>
            <button
              type="button"
              onClick={() => {
                void handleGenerateNumber();
                setDetailMode('create');
              }}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Draft Surat Keluar</span>
            </button>
          </div>
        )
      }
    />
  );
};
