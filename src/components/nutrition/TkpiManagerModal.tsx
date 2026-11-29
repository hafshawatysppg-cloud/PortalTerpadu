import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Search,
  Edit3,
  Trash2,
  Database,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  BahanTkpiItem,
  DEFAULT_TKPI_BAHAN,
  TKPI_CATEGORIES,
  TkpiCategory,
} from '../../utils/nutritionCalculator';
import { getAuthHeaders } from '../../lib/authHeaders';
import { safeParseJson } from '../../lib/safeJson';

const TKPI_LOCAL_KEY = 'sppg_tkpi_bahan_cache_v1';

export async function fetchTkpiDatabase(): Promise<BahanTkpiItem[]> {
  try {
    const res = await fetch('/api/bahan-tkpi');
    if (res.ok) {
      const json = await safeParseJson<{ success?: boolean; data?: BahanTkpiItem[] }>(res);
      if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
        try {
          localStorage.setItem(TKPI_LOCAL_KEY, JSON.stringify(json.data));
        } catch {
          // ignore storage quota
        }
        return json.data;
      }
    }
  } catch {
    // fallback to local cache / defaults
  }

  try {
    const raw = localStorage.getItem(TKPI_LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore parse error
  }
  return [...DEFAULT_TKPI_BAHAN];
}

interface TkpiManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  tkpiList: BahanTkpiItem[];
  onTkpiListChange: (nextList: BahanTkpiItem[]) => void;
}

export const TkpiManagerModal: React.FC<TkpiManagerModalProps> = ({
  isOpen,
  onClose,
  tkpiList,
  onTkpiListChange,
}) => {
  const [search, setSearch] = useState('');
  const [filterKategori, setFilterKategori] = useState<string>('Semua');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [namaBahan, setNamaBahan] = useState('');
  const [kategori, setKategori] = useState<TkpiCategory>('Karbohidrat');
  const [bddPersen, setBddPersen] = useState<string>('100');
  const [energiKkal, setEnergiKkal] = useState<string>('');
  const [proteinG, setProteinG] = useState<string>('');
  const [lemakG, setLemakG] = useState<string>('');
  const [karbohidratG, setKarbohidratG] = useState<string>('');
  const [seratG, setSeratG] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setNamaBahan('');
    setKategori('Karbohidrat');
    setBddPersen('100');
    setEnergiKkal('');
    setProteinG('');
    setLemakG('');
    setKarbohidratG('');
    setSeratG('');
  };

  const handleEdit = (item: BahanTkpiItem) => {
    setEditingId(item.id);
    setNamaBahan(item.namaBahan);
    setKategori(item.kategori);
    setBddPersen(String(item.bddPersen ?? 100));
    setEnergiKkal(String(item.energiKkal ?? 0));
    setProteinG(String(item.proteinG ?? 0));
    setLemakG(String(item.lemakG ?? 0));
    setKarbohidratG(String(item.karbohidratG ?? 0));
    setSeratG(String(item.seratG ?? 0));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaBahan.trim()) {
      setFeedback({ msg: 'Nama bahan wajib diisi.', type: 'error' });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    const id = editingId || `tkpi-${Date.now()}`;
    const payload: BahanTkpiItem = {
      id,
      namaBahan: namaBahan.trim(),
      kategori,
      bddPersen: Math.max(1, Math.min(100, Number(bddPersen) || 100)),
      energiKkal: Math.max(0, Number(energiKkal) || 0),
      proteinG: Math.max(0, Number(proteinG) || 0),
      lemakG: Math.max(0, Number(lemakG) || 0),
      karbohidratG: Math.max(0, Number(karbohidratG) || 0),
      seratG: Math.max(0, Number(seratG) || 0),
    };

    try {
      const endpoint = editingId ? `/api/bahan-tkpi/${encodeURIComponent(id)}` : '/api/bahan-tkpi';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });

      let saved = payload;
      if (res.ok) {
        const json = await safeParseJson<{ success?: boolean; data?: BahanTkpiItem }>(res);
        if (json?.data) saved = json.data;
      }

      const nextList = editingId
        ? tkpiList.map((item) => (item.id === id ? saved : item))
        : [...tkpiList, saved];
      nextList.sort((a, b) => a.namaBahan.localeCompare(b.namaBahan));

      onTkpiListChange(nextList);
      try {
        localStorage.setItem(TKPI_LOCAL_KEY, JSON.stringify(nextList));
      } catch {
        // ignore
      }
      setFeedback({
        msg: editingId
          ? `Bahan "${saved.namaBahan}" berhasil diperbarui.`
          : `Bahan "${saved.namaBahan}" ditambahkan ke Database TKPI.`,
        type: 'success',
      });
      resetForm();
    } catch (err: any) {
      setFeedback({
        msg: err?.message || 'Gagal menyimpan data bahan TKPI.',
        type: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (item: BahanTkpiItem) => {
    try {
      await fetch(`/api/bahan-tkpi/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
    } catch {
      // continue updating local cache
    }
    const nextList = tkpiList.filter((x) => x.id !== item.id);
    onTkpiListChange(nextList);
    try {
      localStorage.setItem(TKPI_LOCAL_KEY, JSON.stringify(nextList));
    } catch {
      // ignore
    }
    if (editingId === item.id) resetForm();
    setFeedback({ msg: `Bahan "${item.namaBahan}" dihapus.`, type: 'success' });
  };

  const filtered = tkpiList.filter((item) => {
    const matchKat = filterKategori === 'Semua' || item.kategori === filterKategori;
    const matchSearch =
      !search.trim() || item.namaBahan.toLowerCase().includes(search.trim().toLowerCase());
    return matchKat && matchSearch;
  });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-2xl border border-emerald-200 dark:border-emerald-800">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-slate-100">
                Master Bahan Baku Gizi (Standar TKPI per 100g BDD)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Nilai gizi per 100 gram Berat Dapat Dimakan (BDD) digunakan otomatis pada Master Menu &amp; Siklus Menu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {feedback && (
          <div
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
              feedback.type === 'error'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Form Input / Edit Bahan TKPI */}
        <form
          onSubmit={handleSave}
          className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-slate-800 dark:text-slate-100">
              {editingId ? 'Edit Nilai Gizi Bahan TKPI' : 'Tambah Bahan Baku TKPI Baru'}
            </span>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-700 underline cursor-pointer"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Nama Bahan
              </label>
              <input
                type="text"
                value={namaBahan}
                onChange={(e) => setNamaBahan(e.target.value)}
                placeholder="Misal: Ikan Lele / Kacang Hijau"
                required
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Kategori
              </label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value as TkpiCategory)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
              >
                {TKPI_CATEGORIES.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                BDD (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="1"
                max="100"
                value={bddPersen}
                onChange={(e) => setBddPersen(e.target.value)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Energi (kkal) / 100g
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={energiKkal}
                onChange={(e) => setEnergiKkal(e.target.value)}
                placeholder="0.0"
                required
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Protein (g) / 100g
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={proteinG}
                onChange={(e) => setProteinG(e.target.value)}
                placeholder="0.0"
                required
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Lemak (g) / 100g
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={lemakG}
                onChange={(e) => setLemakG(e.target.value)}
                placeholder="0.0"
                required
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Karbohidrat (g) / 100g
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={karbohidratG}
                onChange={(e) => setKarbohidratG(e.target.value)}
                placeholder="0.0"
                required
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="font-bold text-emerald-700 dark:text-emerald-300 block mb-1">
                Serat (g) per 100g
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={seratG}
                onChange={(e) => setSeratG(e.target.value)}
                placeholder="0.0"
                required
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {editingId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingId ? 'Simpan Perubahan' : 'Tambah ke Database TKPI'}</span>
            </button>
          </div>
        </form>

        {/* Search & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari bahan makanan TKPI..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <select
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="Semua">Semua Kategori ({tkpiList.length})</option>
            {TKPI_CATEGORIES.map((kat) => (
              <option key={kat} value={kat}>
                {kat}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="overflow-auto flex-1 rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] uppercase font-bold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3">Nama Bahan</th>
                <th className="py-2.5 px-3">Kategori</th>
                <th className="py-2.5 px-2 text-right">BDD (%)</th>
                <th className="py-2.5 px-2 text-right">Energi (kkal)</th>
                <th className="py-2.5 px-2 text-right">Protein (g)</th>
                <th className="py-2.5 px-2 text-right">Lemak (g)</th>
                <th className="py-2.5 px-2 text-right">Karbohidrat (g)</th>
                <th className="py-2.5 px-2 text-right text-emerald-700 dark:text-emerald-300">
                  Serat (g)
                </th>
                <th className="py-2.5 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[11px]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2 px-3 font-bold text-slate-900 dark:text-slate-100">
                    {item.namaBahan}
                  </td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{item.kategori}</td>
                  <td className="py-2 px-2 text-right font-semibold">{item.bddPersen}%</td>
                  <td className="py-2 px-2 text-right font-bold text-amber-700 dark:text-amber-300">
                    {item.energiKkal}
                  </td>
                  <td className="py-2 px-2 text-right">{item.proteinG}</td>
                  <td className="py-2 px-2 text-right">{item.lemakG}</td>
                  <td className="py-2 px-2 text-right">{item.karbohidratG}</td>
                  <td className="py-2 px-2 text-right font-bold text-emerald-700 dark:text-emerald-300">
                    {item.seratG}
                  </td>
                  <td className="py-2 px-3">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        className="p-1 text-amber-600 hover:bg-amber-50 rounded cursor-pointer"
                        title="Edit bahan TKPI"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                        title="Hapus bahan TKPI"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-400">
                    Tidak ada bahan TKPI yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
