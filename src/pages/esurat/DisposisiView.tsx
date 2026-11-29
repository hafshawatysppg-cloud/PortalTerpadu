import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Send, Clock } from 'lucide-react';
import { Disposisi } from '../../types';
import { Badge } from '../../components/common/Badge';
import { useFirestoreRealtime } from '../../lib/useFirestoreRealtime';
import { MasterDetailLayout } from '../../components/layout/MasterDetailLayout';

export const DisposisiView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<Disposisi[]>([]);
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<Disposisi | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const { data: realtimeDisposisi } = useFirestoreRealtime<Disposisi>('disposisi');

  useEffect(() => {
    if (realtimeDisposisi && realtimeDisposisi.length > 0) {
      setItems(realtimeDisposisi);
    }
  }, [realtimeDisposisi]);

  useEffect(() => {
    fetch('/api/v1/esurat/disposisi')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setItems(data.data);
      })
      .catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedItem && items.length > 0) {
      setSelectedItem(items[0]);
    }
  }, [items, selectedItem]);

  const filteredItems = items.filter((dsp) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      dsp.nomorSurat.toLowerCase().includes(q) ||
      dsp.penerimaDisposisi.toLowerCase().includes(q) ||
      dsp.instruksi.toLowerCase().includes(q)
    );
  });

  const esuratTabs = [
    { label: 'Masuk', path: '/e-surat/masuk', active: false },
    { label: 'Keluar', path: '/e-surat/keluar', active: false },
    { label: 'Disposisi', path: '/e-surat/disposisi', active: location.pathname.includes('/disposisi') },
    { label: 'Arsip', path: '/e-surat/arsip', active: false },
  ];

  return (
    <MasterDetailLayout
      title="e-Surat: Disposisi"
      subtitle="Tracking instruksi & tindak lanjut pimpinan"
      countLabel={`${filteredItems.length} Item`}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari nomor surat, penerima, instruksi..."
      mobileShowDetail={mobileShowDetail}
      onMobileBack={() => setMobileShowDetail(false)}
      mobileBackLabel="Kembali ke Daftar Disposisi"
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
            Belum ada data disposisi ditemukan.
          </div>
        ) : (
          <div>
            {filteredItems.map((dsp) => {
              const isActive = selectedItem?.id === dsp.id;
              return (
                <button
                  key={dsp.id}
                  type="button"
                  onClick={() => {
                    setSelectedItem(dsp);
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
                      {dsp.nomorSurat}
                    </span>
                    <Badge variant={dsp.sifat === 'Segera' ? 'danger' : 'warning'}>
                      {dsp.sifat}
                    </Badge>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 line-clamp-1">
                    {dsp.penerimaDisposisi}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
                    <span className="tabular-nums">Deadline: {dsp.batasWaktu}</span>
                    <Badge variant={dsp.status === 'Selesai' ? 'success' : 'warning'}>
                      {dsp.status}
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>
        )
      }
      detailContent={
        selectedItem ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {selectedItem.nomorSurat}
                  </span>
                  <Badge variant={selectedItem.sifat === 'Segera' ? 'danger' : 'warning'}>
                    {selectedItem.sifat}
                  </Badge>
                  <Badge variant={selectedItem.status === 'Selesai' ? 'success' : 'warning'}>
                    {selectedItem.status}
                  </Badge>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                  Disposisi kepada {selectedItem.penerimaDisposisi}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>Deadline: {selectedItem.batasWaktu}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block">Pengirim Disposisi</span>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 block">
                  {selectedItem.pengirimDisposisi}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                <span className="text-[11px] text-slate-500 block">Penerima Tugas</span>
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 mt-1 block">
                  {selectedItem.penerimaDisposisi}
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">
                Instruksi Pimpinan:
              </span>
              <p className="text-slate-900 dark:text-slate-100 leading-relaxed">
                {selectedItem.instruksi}
              </p>
            </div>

            {selectedItem.catatanPenerima && (
              <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-xl text-xs border border-emerald-200 dark:border-emerald-800/60 space-y-1.5">
                <span className="font-bold text-emerald-700 dark:text-emerald-300 block">
                  Catatan Tindak Lanjut:
                </span>
                <p className="text-slate-800 dark:text-slate-200 leading-relaxed">
                  {selectedItem.catatanPenerima}
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200/80 dark:border-slate-800 space-y-3">
            <Send className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Pilih item disposisi di panel kiri untuk melihat instruksi lengkap
            </p>
          </div>
        )
      }
    />
  );
};
