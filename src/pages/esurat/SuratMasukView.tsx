import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Mail,
  Send,
  ExternalLink,
  CheckCircle2,
  Clock,
  FileText,
  QrCode,
  Plus,
} from 'lucide-react';
import { SuratMasuk } from '../../types';
import { Badge } from '../../components/common/Badge';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { MasterDetailLayout } from '../../components/layout/MasterDetailLayout';

export const SuratMasukView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<SuratMasuk[]>([]);
  const [filter, setFilter] = useState('');
  const [detailMode, setDetailMode] = useState<'detail' | 'create' | 'disposisi'>('detail');
  const [selectedItem, setSelectedItem] = useState<SuratMasuk | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Realtime synchronization
  const { data: realtimeSuratMasuk } = useFirestoreRealtime<SuratMasuk>('suratMasuk');

  useEffect(() => {
    if (realtimeSuratMasuk && realtimeSuratMasuk.length > 0) {
      setItems(realtimeSuratMasuk);
    }
  }, [realtimeSuratMasuk]);

  // Form State
  const [form, setForm] = useState({
    nomorSurat: '',
    pengirim: '',
    perihal: '',
    sifat: 'Biasa' as SuratMasuk['sifat'],
    ringkasan: '',
  });

  const [disposisiForm, setDisposisiForm] = useState({
    penerimaDisposisi: 'Sekretariat / Tata Usaha & Divisi TIK',
    instruksi: 'Harap dipelajari dan ditindaklanjuti sesuai kewenangan.',
    sifat: 'Segera',
    batasWaktu: '2026-08-05',
  });

  const fetchSurat = async () => {
    try {
      const res = await fetch('/api/v1/esurat/surat-masuk');
      const data = await res.json();
      if (data.success) setItems(data.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSurat();
  }, []);

  useEffect(() => {
    if (!selectedItem && items.length > 0 && detailMode === 'detail') {
      setSelectedItem(items[0]);
    }
  }, [items, selectedItem, detailMode]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/esurat/surat-masuk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setForm({ nomorSurat: '', pengirim: '', perihal: '', sifat: 'Biasa', ringkasan: '' });
        setDetailMode('detail');
        await fetchSurat();
        if (data.data) setSelectedItem(data.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDisposisiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    try {
      const res = await fetch('/api/v1/esurat/disposisi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          suratMasukId: selectedItem.id,
          ...disposisiForm,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setDetailMode('detail');
        await fetchSurat();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredItems = items.filter(
    (i) =>
      i.nomorSurat.toLowerCase().includes(filter.toLowerCase()) ||
      i.pengirim.toLowerCase().includes(filter.toLowerCase()) ||
      i.perihal.toLowerCase().includes(filter.toLowerCase())
  );

  const esuratTabs = [
    { label: 'Masuk', path: '/e-surat/masuk', active: !location.pathname.includes('/keluar') && !location.pathname.includes('/disposisi') && !location.pathname.includes('/arsip') },
    { label: 'Keluar', path: '/e-surat/keluar', active: location.pathname.includes('/keluar') },
    { label: 'Disposisi', path: '/e-surat/disposisi', active: location.pathname.includes('/disposisi') },
    { label: 'Arsip', path: '/e-surat/arsip', active: location.pathname.includes('/arsip') },
  ];

  return (
    <MasterDetailLayout
      title="e-Surat: Surat Masuk"
      subtitle="Agenda digital, QR validasi & disposisi"
      countLabel={`${filteredItems.length} Surat`}
      searchValue={filter}
      onSearchChange={setFilter}
      searchPlaceholder="Cari nomor surat, pengirim, perihal..."
      addButtonLabel="Catat Surat"
      onAddNew={() => {
        setDetailMode('create');
        setMobileShowDetail(true);
      }}
      mobileShowDetail={mobileShowDetail}
      onMobileBack={() => setMobileShowDetail(false)}
      mobileBackLabel="Kembali ke Daftar Surat"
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
            Belum ada data surat masuk yang cocok.
          </div>
        ) : (
          <div>
            {filteredItems.map((item) => {
              const isActive = detailMode !== 'create' && selectedItem?.id === item.id;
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
                    <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                      {item.nomorAgenda} • {item.nomorSurat}
                    </span>
                    <Badge
                      variant={
                        item.status === 'Baru'
                          ? 'info'
                          : item.status === 'Proses Disposisi'
                          ? 'warning'
                          : 'success'
                      }
                    >
                      {item.status}
                    </Badge>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                    {item.perihal}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
                    <span className="truncate">{item.pengirim}</span>
                    <span className="tabular-nums shrink-0">{item.tanggalSurat}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )
      }
      detailContent={
        <div className="space-y-5">
          {/* External e-Surat Digital Strip */}
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-600 flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Portal e-Surat Digital Terpadu
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Sinkronisasi surat masuk, disposisi, &amp; validasi QR Code SPPG
                </p>
              </div>
            </div>
            <a
              href="https://e-surat-digital-1.ai.studio"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl transition flex items-center gap-1.5 shadow-xs shrink-0 whitespace-nowrap self-start sm:self-auto"
            >
              <span>Buka e-Surat Digital</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {detailMode === 'create' ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Catat Surat Masuk Baru
                  </h2>
                  <p className="text-xs text-slate-500">
                    Nomor agenda dan QR verifikasi akan diterbitkan otomatis oleh sistem
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailMode('detail')}
                  className="px-3.5 py-2 min-h-[44px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Batal
                </button>
              </div>

              <form onSubmit={handleAddSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Nomor Surat Asal *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: 102/KEMENKEU/07/2026"
                      value={form.nomorSurat}
                      onChange={(e) => setForm({ ...form, nomorSurat: e.target.value })}
                      className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Sifat Surat
                    </label>
                    <select
                      value={form.sifat}
                      onChange={(e) => setForm({ ...form, sifat: e.target.value as any })}
                      className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                    >
                      <option value="Biasa">Biasa</option>
                      <option value="Penting">Penting</option>
                      <option value="Rahasia">Rahasia</option>
                      <option value="Sangat Rahasia">Sangat Rahasia</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Instansi Pengirim *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Nama instansi pengirim"
                    value={form.pengirim}
                    onChange={(e) => setForm({ ...form, pengirim: e.target.value })}
                    className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Perihal Surat *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Perihal surat"
                    value={form.perihal}
                    onChange={(e) => setForm({ ...form, perihal: e.target.value })}
                    className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Ringkasan Isi Surat
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Ringkasan atau poin penting..."
                    value={form.ringkasan}
                    onChange={(e) => setForm({ ...form, ringkasan: e.target.value })}
                    className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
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
                    Simpan Surat Masuk
                  </button>
                </div>
              </form>
            </div>
          ) : detailMode === 'disposisi' && selectedItem ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Send className="w-4 h-4 text-emerald-600" /> Terbitkan Disposisi Digital
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Surat: <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{selectedItem.nomorSurat}</span> — {selectedItem.perihal}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailMode('detail')}
                  className="px-3.5 py-2 min-h-[44px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                >
                  Kembali
                </button>
              </div>

              <form onSubmit={handleDisposisiSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tujuan Disposisi (Divisi / Pegawai)
                  </label>
                  <input
                    type="text"
                    required
                    value={disposisiForm.penerimaDisposisi}
                    onChange={(e) =>
                      setDisposisiForm({ ...disposisiForm, penerimaDisposisi: e.target.value })
                    }
                    className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Instruksi Disposisi Pimpinan
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={disposisiForm.instruksi}
                    onChange={(e) =>
                      setDisposisiForm({ ...disposisiForm, instruksi: e.target.value })
                    }
                    className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Sifat Disposisi
                    </label>
                    <select
                      value={disposisiForm.sifat}
                      onChange={(e) =>
                        setDisposisiForm({ ...disposisiForm, sifat: e.target.value })
                      }
                      className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    >
                      <option value="Biasa">Biasa</option>
                      <option value="Penting">Penting</option>
                      <option value="Segera">Segera</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Batas Waktu Penyelesaian
                    </label>
                    <input
                      type="date"
                      value={disposisiForm.batasWaktu}
                      onChange={(e) =>
                        setDisposisiForm({ ...disposisiForm, batasWaktu: e.target.value })
                      }
                      className="w-full mt-1.5 p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs tabular-nums"
                    />
                  </div>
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
                    Kirim Disposisi
                  </button>
                </div>
              </form>
            </div>
          ) : selectedItem ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      Agenda {selectedItem.nomorAgenda}
                    </span>
                    <Badge
                      variant={
                        selectedItem.sifat === 'Sangat Rahasia'
                          ? 'danger'
                          : selectedItem.sifat === 'Penting'
                          ? 'warning'
                          : 'primary'
                      }
                    >
                      {selectedItem.sifat}
                    </Badge>
                    <Badge
                      variant={
                        selectedItem.status === 'Baru'
                          ? 'info'
                          : selectedItem.status === 'Proses Disposisi'
                          ? 'warning'
                          : 'success'
                      }
                    >
                      {selectedItem.status}
                    </Badge>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {selectedItem.perihal}
                  </h2>
                  <p className="text-xs font-mono text-slate-500">
                    Nomor Surat: {selectedItem.nomorSurat}
                  </p>
                </div>

                {selectedItem.qrCodeUrl && (
                  <img
                    src={selectedItem.qrCodeUrl}
                    alt="QR Code"
                    className="w-20 h-20 border border-slate-200 rounded-xl p-1.5 bg-white shrink-0"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 block">Pengirim</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 block">
                    {selectedItem.pengirim}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 block">Tanggal Surat</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1 block">
                    {selectedItem.tanggalSurat}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 block">Tanggal Terima</span>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1 block">
                    {selectedItem.tanggalTerima}
                  </span>
                </div>
              </div>

              <div>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-2">
                  Ringkasan Isi Surat
                </span>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
                  {selectedItem.ringkasan || 'Tidak ada ringkasan surat tercatat.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-end gap-2.5 pt-3 mb-20 md:mb-0 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDetailMode('create')}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Catat Surat Baru</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailMode('disposisi')}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Terbitkan Disposisi</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200/80 dark:border-slate-800 space-y-3">
              <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Pilih surat masuk di panel kiri atau catat surat baru
              </p>
              <button
                type="button"
                onClick={() => setDetailMode('create')}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Surat Masuk</span>
              </button>
            </div>
          )}
        </div>
      }
    />
  );
};
