import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Archive, ShieldCheck } from 'lucide-react';
import { SuratMasuk, SuratKeluar } from '../../types';
import { Badge } from '../../components/common/Badge';
import { MasterDetailLayout } from '../../components/layout/MasterDetailLayout';

export const ArsipDigitalView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [suratMasuk, setSuratMasuk] = useState<SuratMasuk[]>([]);
  const [suratKeluar, setSuratKeluar] = useState<SuratKeluar[]>([]);
  const [search, setSearch] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  useEffect(() => {
    fetch('/api/v1/esurat/surat-masuk')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setSuratMasuk(data.data);
      })
      .catch(console.error);

    fetch('/api/v1/esurat/surat-keluar')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setSuratKeluar(data.data);
      })
      .catch(console.error);
  }, []);

  const allArchives = [
    ...suratMasuk.map((s) => ({ ...s, tipe: 'Surat Masuk' as const })),
    ...suratKeluar.map((s) => ({ ...s, tipe: 'Surat Keluar' as const })),
  ].filter(
    (item) =>
      item.nomorSurat.toLowerCase().includes(search.toLowerCase()) ||
      (item.perihal || '').toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    if (!selectedDoc && allArchives.length > 0) {
      setSelectedDoc(allArchives[0]);
    }
  }, [allArchives.length, selectedDoc]);

  const esuratTabs = [
    { label: 'Masuk', path: '/e-surat/masuk', active: false },
    { label: 'Keluar', path: '/e-surat/keluar', active: false },
    { label: 'Disposisi', path: '/e-surat/disposisi', active: false },
    { label: 'Arsip', path: '/e-surat/arsip', active: location.pathname.includes('/arsip') },
  ];

  return (
    <MasterDetailLayout
      title="e-Surat: Arsip Digital"
      subtitle="Repositori resmi & otentikasi QR Code"
      countLabel={`${allArchives.length} Dokumen`}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari nomor arsip atau perihal..."
      mobileShowDetail={mobileShowDetail}
      onMobileBack={() => setMobileShowDetail(false)}
      mobileBackLabel="Kembali ke Arsip Digital"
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
        allArchives.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Belum ada dokumen arsip ditemukan.
          </div>
        ) : (
          <div>
            {allArchives.map((doc, idx) => {
              const isActive =
                selectedDoc?.nomorSurat === doc.nomorSurat && selectedDoc?.tipe === doc.tipe;
              return (
                <button
                  key={`${doc.tipe}-${doc.id || idx}`}
                  type="button"
                  onClick={() => {
                    setSelectedDoc(doc);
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
                      {doc.nomorSurat}
                    </span>
                    <Badge variant={doc.tipe === 'Surat Masuk' ? 'primary' : 'success'}>
                      {doc.tipe}
                    </Badge>
                  </div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 line-clamp-1">
                    {doc.perihal}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-3 h-3" /> Terverifikasi QR
                  </span>
                </button>
              );
            })}
          </div>
        )
      }
      detailContent={
        selectedDoc ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase text-emerald-600">
                    Dokumen Arsip Resmi
                  </span>
                  <Badge variant={selectedDoc.tipe === 'Surat Masuk' ? 'primary' : 'success'}>
                    {selectedDoc.tipe}
                  </Badge>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {selectedDoc.nomorSurat}
                </h2>
              </div>
              {selectedDoc.qrCodeUrl && (
                <img
                  src={selectedDoc.qrCodeUrl}
                  alt="QR Code"
                  className="w-20 h-20 border border-slate-200 rounded-xl p-1.5 bg-white shrink-0"
                />
              )}
            </div>

            <div className="p-6 border border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50 dark:bg-slate-800/40 space-y-4 font-serif">
              <div className="text-center border-b pb-3 border-slate-300 dark:border-slate-700">
                <div className="font-bold text-sm tracking-wide text-slate-900 dark:text-slate-100">
                  PORTAL TERPADU SPPG HAFSHAWATY
                </div>
                <div className="text-[11px] text-slate-500 font-sans">
                  Arsip Digital Terverifikasi &amp; Otentikasi QR Code Resmi
                </div>
              </div>

              <div className="text-xs space-y-1.5 font-sans">
                <div>
                  Nomor: <span className="font-mono font-bold">{selectedDoc.nomorSurat}</span>
                </div>
                <div>
                  Perihal: <span className="font-semibold">{selectedDoc.perihal}</span>
                </div>
              </div>

              <div className="text-xs leading-relaxed py-2 font-sans text-slate-700 dark:text-slate-300">
                Dokumen ini merupakan arsip digital sah yang diterbitkan melalui Portal Administrasi Terpadu SPPG. Seluruh otentisitas tanda tangan dan stempel telah terekam dalam ledger otentikasi QR Code.
              </div>

              {selectedDoc.qrCodeUrl && (
                <div className="pt-4 flex justify-end font-sans">
                  <div className="text-center space-y-1">
                    <img
                      src={selectedDoc.qrCodeUrl}
                      alt="QR TTD"
                      className="w-16 h-16 mx-auto border bg-white p-1 rounded"
                    />
                    <div className="text-[10px] text-slate-400 font-mono">
                      Digitally Verified QR
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200/80 dark:border-slate-800 space-y-3">
            <Archive className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Pilih dokumen arsip di panel kiri untuk pratinjau
            </p>
          </div>
        )
      }
    />
  );
};
