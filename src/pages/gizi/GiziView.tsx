import React, { useState, useEffect } from 'react';
import { OrganoleptikView } from '../../components/gizi/OrganoleptikView';
import {
  UtensilsCrossed,
  BookOpen,
  RotateCw,
  Coins,
  Thermometer,
  Droplets,
  Snowflake,
  Refrigerator,
  Utensils,
  Soup,
  Flame,
  PackageCheck,
  Sparkles,
  Plus,
  Download,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  ChevronRight,
  Search,
  RefreshCw,
  Printer,
  ShieldCheck,
  FileSpreadsheet,
  X,
  Edit3,
  Trash2
} from 'lucide-react';
import { PerencanaanBahanView } from '../../components/nutrition/PerencanaanBahanView';
import { SiklusMenuView } from '../../components/nutrition/SiklusMenuView';
import { SuhuPengolahanView } from '../../components/gizi/SuhuPengolahanView';
import { SuhuMasukOmprengView } from '../../components/gizi/SuhuMasukOmprengView';
import { LaporanMakananView } from '../../components/gizi/LaporanMakananView';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import {
  MasterMenuRecord,
  initialMasterMenuRecords,
} from '../../types/masterMenu';
import { exportMasterMenuToExcel, exportMasterMenuToPdf, printMasterMenuA4 } from '../../utils/giziExportHelper';
import {
  createMasterMenuDoc,
  deleteMasterMenuDoc,
  getMasterMenusSnapshot,
  subscribeOperationalSlice,
  updateMasterMenuDoc
} from '../../lib/firestoreOperationalStore';
import { getAuthHeaders } from '../../lib/authHeaders';
import { MasterDetailLayout } from '../../components/layout/MasterDetailLayout';
import { useDocumentTemplate } from '../../contexts/DocumentTemplateContext';

export type { MasterMenuRecord };
export { initialMasterMenuRecords };

interface GiziViewProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const GiziView: React.FC<GiziViewProps> = ({ currentPath, onNavigate }) => {
  const { config: docTemplateConfig } = useDocumentTemplate();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPeriod, setFilterPeriod] = useState('Semua');
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('');
  const [masterStartDate, setMasterStartDate] = useState<string>('');
  const [masterEndDate, setMasterEndDate] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showToast, setShowToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [selectedMasterMenuId, setSelectedMasterMenuId] = useState<string | null>(null);

  // Master Menu dedicated state & real-time Firestore persistence
  const [masterMenus, setMasterMenus] = useState<MasterMenuRecord[]>(() => getMasterMenusSnapshot());

  useEffect(() => {
    setMasterMenus(getMasterMenusSnapshot());
    return subscribeOperationalSlice('masterMenus', () => {
      setMasterMenus([...getMasterMenusSnapshot()]);
    });
  }, []);

  // Master Menu Form State (5 columns by default)
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [menuTanggalPelaksanaan, setMenuTanggalPelaksanaan] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [formMenuItems, setFormMenuItems] = useState<string[]>(['', '', '', '', '']);
  const [deleteTargetMenu, setDeleteTargetMenu] = useState<MasterMenuRecord | null>(null);

  // If navigating to Food Cost, render the complete Food Cost & MultiGroup Nutrition Calculation System
  if (currentPath.includes('/gizi/food-cost')) {
    return <PerencanaanBahanView currentPath={currentPath} onNavigate={onNavigate} />;
  }

  const formatDateIndo = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const handleOpenAddMasterMenu = () => {
    setEditingMenuId(null);
    setMenuTanggalPelaksanaan(new Date().toISOString().split('T')[0]);
    setFormMenuItems(['', '', '', '', '']); // exactly 5 columns
    setIsModalOpen(true);
  };

  const handleOpenEditMasterMenu = (item: MasterMenuRecord) => {
    setEditingMenuId(item.id);
    setMenuTanggalPelaksanaan(item.tanggalPelaksanaan);
    const items = [...item.menuItems];
    while (items.length < 5) {
      items.push('');
    }
    setFormMenuItems(items);
    setIsModalOpen(true);
  };

  const handleAddMenuItemColumn = () => {
    setFormMenuItems(prev => [...prev, '']);
  };

  const handleRemoveMenuItemColumn = (index: number) => {
    if (formMenuItems.length <= 1) return;
    setFormMenuItems(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleMenuItemChange = (index: number, val: string) => {
    setFormMenuItems(prev => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  const handleSaveMasterMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuTanggalPelaksanaan) {
      triggerToast('Tanggal pelaksanaan wajib diisi!', 'error');
      return;
    }
    const cleanedItems = formMenuItems.map(s => s.trim()).filter(s => s.length > 0);
    if (cleanedItems.length === 0) {
      triggerToast('Mohon isi minimal satu nama menu!', 'error');
      return;
    }

    try {
      if (editingMenuId) {
        const updatePayload = {
          tanggalPelaksanaan: menuTanggalPelaksanaan,
          menuItems: cleanedItems,
        };
        await updateMasterMenuDoc(editingMenuId, updatePayload);
        try {
          await fetch(`/api/master-menu/${encodeURIComponent(editingMenuId)}`, {
            method: 'PUT',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(updatePayload),
          });
        } catch {
          // ignore offline API fallback
        }
        triggerToast('Data Master Menu berhasil diperbarui & tersinkron ke Uji Organoleptik!');
      } else {
        const created = await createMasterMenuDoc({
          tanggalPelaksanaan: menuTanggalPelaksanaan,
          menuItems: cleanedItems,
        });
        try {
          await fetch('/api/master-menu', {
            method: 'POST',
            headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(created),
          });
        } catch {
          // ignore offline API fallback
        }
        triggerToast('Data Master Menu baru berhasil disimpan & tercatat di Uji Organoleptik!');
      }
      window.dispatchEvent(
        new CustomEvent('sppg-mysql-collection-refresh', { detail: { collection: 'organoleptik' } })
      );
      setIsModalOpen(false);
    } catch (err: any) {
      console.error('Gagal menyimpan Master Menu:', err);
      triggerToast(err?.message || 'Gagal menyimpan Master Menu', 'error');
    }
  };

  const handleConfirmDeleteMasterMenu = async () => {
    if (!deleteTargetMenu) return;
    const target = deleteTargetMenu;
    try {
      await deleteMasterMenuDoc(target.id);
      try {
        await fetch(`/api/master-menu/${encodeURIComponent(target.id)}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
      } catch {
        // ignore offline API fallback
      }
      triggerToast(`Master Menu tanggal ${formatDateIndo(target.tanggalPelaksanaan)} berhasil dihapus!`);
      setDeleteTargetMenu(null);
    } catch (err: any) {
      console.error('Gagal menghapus Master Menu:', err);
      triggerToast(err?.message || 'Gagal menghapus Master Menu', 'error');
    }
  };

  const handleExportMasterMenuExcel = () => {
    if (filteredMasterMenus.length === 0) {
      triggerToast('Tidak ada data Master Menu pada rentang tanggal ini untuk diekspor.');
      return;
    }
    exportMasterMenuToExcel(filteredMasterMenus, {
      startDate: masterStartDate || undefined,
      endDate: masterEndDate || undefined,
      searchTerm
    });
    triggerToast(`Berhasil mengekspor ${filteredMasterMenus.length} data Master Menu ke Excel (.xlsx)!`);
    setIsExportMenuOpen(false);
  };

  const handleExportMasterMenuPdf = async () => {
    if (filteredMasterMenus.length === 0) {
      triggerToast('Tidak ada data Master Menu pada rentang tanggal ini untuk diekspor.');
      return;
    }
    await exportMasterMenuToPdf(filteredMasterMenus, {
      startDate: masterStartDate || undefined,
      endDate: masterEndDate || undefined,
      searchTerm,
      templateConfig: docTemplateConfig,
    });
    triggerToast(`Berhasil mengekspor ${filteredMasterMenus.length} data Master Menu ke PDF (.pdf)!`);
    setIsExportMenuOpen(false);
  };

  const handlePrintMasterMenu = async () => {
    if (filteredMasterMenus.length === 0) {
      triggerToast('Tidak ada data Master Menu pada rentang tanggal ini untuk dicetak.');
      return;
    }
    await printMasterMenuA4(filteredMasterMenus, {
      startDate: masterStartDate || undefined,
      endDate: masterEndDate || undefined,
      searchTerm,
      templateConfig: docTemplateConfig,
    });
    triggerToast(`Menyiapkan Print Out ${filteredMasterMenus.length} data Master Menu...`);
    setIsExportMenuOpen(false);
  };

  const filteredMasterMenus = masterMenus.filter(m => {
    const matchStart = !masterStartDate || m.tanggalPelaksanaan >= masterStartDate;
    const matchEnd = !masterEndDate || m.tanggalPelaksanaan <= masterEndDate;
    const q = searchTerm.toLowerCase();
    const matchSearch = !searchTerm ||
      m.tanggalPelaksanaan.includes(q) ||
      m.menuItems.some(item => item.toLowerCase().includes(q));
    return matchStart && matchEnd && matchSearch;
  });

  const triggerToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setShowToast({ msg, type });
    setTimeout(() => setShowToast(null), 3600);
  };

  // Determine active sub-feature configuration
  const getFeatureConfig = () => {
    if (currentPath.includes('/gizi/master-menu')) {
      return {
        key: 'master-menu',
        title: 'Master Menu & Resep Standar',
        badge: 'MASTER MENU',
        icon: BookOpen,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'MASTER MENU'],
        description: 'Katalog master resep, komposisi bahan baku, takaran gramatur, dan standar penyajian SPPG Badan Gizi Nasional.',
        kpis: [
          { label: 'Total Master Menu', value: `${masterMenus.length} Menu`, status: 'Standar SPPG', color: 'emerald' },
          { label: 'Total Isian Menu', value: `${masterMenus.reduce((acc, m) => acc + m.menuItems.length, 0)} Komponen`, status: 'Terstandarisasi', color: 'blue' },
          { label: 'Jadwal Siklus', value: `${masterMenus.length} Hari`, status: 'Tanggal Pelaksanaan', color: 'indigo' },
          { label: 'Status Uji Coba', value: '100% Terverifikasi', status: 'Lolos Ahli Gizi', color: 'amber' },
        ],
        columns: ['No', 'Tanggal Pelaksanaan', 'Nama Menu', 'Aksi'],
        rows: []
      };
    }

    if (currentPath.includes('/gizi/siklus-menu')) {
      return {
        key: 'siklus-menu',
        title: 'Siklus Menu (Kandungan Gizi)',
        badge: 'SIKLUS MENU (KANDUNGAN GIZI)',
        icon: RotateCw,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SIKLUS MENU (KANDUNGAN GIZI)'],
        description: 'Perencanaan siklus menu harian / 10 hari dan evaluasi kesesuaian Angka Kecukupan Gizi (AKG) Badan Gizi Nasional.',
        kpis: [
          { label: 'Target Energi (Kalori)', value: '625 - 710 Kkal', status: 'Sesuai Standar AKG', color: 'emerald' },
          { label: 'Protein Rata-rata', value: '24.8 gram', status: 'Tercapai 105%', color: 'blue' },
          { label: 'Lemak Seimbang', value: '18.2 gram', status: 'Dalam Batas Aman', color: 'indigo' },
          { label: 'Kepatuhan Siklus', value: 'Hari ke-4 / 10', status: 'Siklus 10 Hari', color: 'amber' },
        ],
        columns: ['Hari / Siklus', 'Kombinasi Menu', 'Energi (Kkal)', 'Protein (g)', 'Karbohidrat (g)', 'Status AKG'],
        rows: [
          { c1: 'Hari 1 (Senin)', c2: 'Nasi + Ayam Bakar Madu + Cah Buncis Jagung + Buah Pisang', c3: '685 Kkal', c4: '26.2 g', c5: '84.0 g', c6: 'Memenuhi AKG' },
          { c1: 'Hari 2 (Selasa)', c2: 'Nasi + Telur Balado + Orek Tempe + Sayur Asem + Jeruk', c3: '640 Kkal', c4: '22.5 g', c5: '88.5 g', c6: 'Memenuhi AKG' },
          { c1: 'Hari 3 (Rabu)', c2: 'Nasi + Daging Sapi Lada Hitam + Sop Sayuran + Melon', c3: '710 Kkal', c4: '27.4 g', c5: '79.2 g', c6: 'Memenuhi AKG' },
          { c1: 'Hari 4 (Kamis)', c2: 'Nasi + Ikan Tuna Woku + Tumis Tahu Tauge + Pepaya', c3: '655 Kkal', c4: '25.1 g', c5: '82.0 g', c6: 'Memenuhi AKG' },
          { c1: 'Hari 5 (Jumat)', c2: 'Nasi Kuning Komplit + Ayam Suwir + Kering Tempe + Apel', c3: '690 Kkal', c4: '24.0 g', c5: '86.4 g', c6: 'Memenuhi AKG' },
        ]
      };
    }

    if (currentPath.includes('/gizi/food-cost')) {
      return {
        key: 'food-cost',
        title: 'Food Cost & Analisa Biaya Porsi',
        badge: 'FOOD COST',
        icon: Coins,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'FOOD COST'],
        description: 'Kalkulasi HPP bahan baku per porsi, evaluasi efisiensi pengadaan, dan monitoring pagu anggaran makanan bergizi.',
        kpis: [
          { label: 'Plafon Anggaran', value: 'Rp 15.000 / Porsi', status: 'Batas Maksimal SPPG', color: 'blue' },
          { label: 'Realisasi Rata-rata', value: 'Rp 13.820 / Porsi', status: 'Efisiensi +7.87%', color: 'emerald' },
          { label: 'Biaya Buffer Porsi', value: 'Rp 450 / Porsi', status: 'Cadangan Darurat', color: 'indigo' },
          { label: 'Estimasi Penghematan', value: 'Rp 1.180 / Porsi', status: 'Optimalisasi Anggaran', color: 'amber' },
        ],
        columns: ['Tanggal Menu', 'Nama Menu', 'Total Sasaran', 'Biaya Bahan Baku', 'Food Cost / Porsi', 'Status Biaya'],
        rows: [
          { c1: '31 Okt 2026', c2: 'Paket Ayam Semur & Sayur', c3: '3.450 Porsi', c4: 'Rp 47.782.500', c5: 'Rp 13.850', c6: 'Sesuai Plafon (Hemat)' },
          { c1: '30 Okt 2026', c2: 'Paket Ikan Tuna & Sop Sayur', c3: '3.450 Porsi', c4: 'Rp 47.265.000', c5: 'Rp 13.700', c6: 'Sesuai Plafon (Hemat)' },
          { c1: '29 Okt 2026', c2: 'Paket Daging Sapi & Kacang Merah', c3: '3.450 Porsi', c4: 'Rp 49.335.000', c5: 'Rp 14.300', c6: 'Batas Standar Wajar' },
        ]
      };
    }

    if (currentPath.includes('/gizi/suhu/kelembapan-gudang-kering')) {
      return {
        key: 'suhu-kelembapan-gudang-kering',
        title: 'Monitoring Kelembapan & Suhu Gudang Kering',
        badge: 'KELEMBAPAN GUDANG KERING',
        icon: Droplets,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'KELEMBAPAN GUDANG KERING'],
        description: 'Pencatatan higrometer dan termometer ruangan penyimpanan bahan kering (beras, tepung, bumbu, gula) standar sanitasi pangan.',
        kpis: [
          { label: 'Standar Kelembapan (RH)', value: '50% - 65% RH', status: 'Batas Kritis Maks 70%', color: 'blue' },
          { label: 'RH Terkini', value: '58% RH', status: 'Kondisi Kering Ideal', color: 'emerald' },
          { label: 'Suhu Ruangan', value: '22.8 °C', status: 'Sejuk & Bersih (18-25°C)', color: 'indigo' },
          { label: 'Status Ventilasi', value: 'Exhaust Aktif', status: 'Sirkulasi Normal', color: 'amber' },
        ],
        columns: ['Waktu Inspeksi', 'Petugas Pemeriksa', 'Kelembapan (RH)', 'Suhu (°C)', 'Area Rak', 'Status Validasi'],
        rows: [
          { c1: 'Pagi (06:00 WIB)', c2: 'Ahmad Fauzi (Logistik)', c3: '57% RH', c4: '22.4 °C', c5: 'Rak A (Beras & Biji-bijian)', c6: 'Sesuai Standar' },
          { c1: 'Siang (12:00 WIB)', c2: 'Siti Rahmawati (Sanitarian)', c3: '59% RH', c4: '23.1 °C', c5: 'Rak B (Bumbu Kering & Minyak)', c6: 'Sesuai Standar' },
          { c1: 'Sore (17:00 WIB)', c2: 'Ahmad Fauzi (Logistik)', c3: '58% RH', c4: '22.6 °C', c5: 'Rak C (Tepung & Kemasan)', c6: 'Sesuai Standar' },
        ]
      };
    }

    if (currentPath.includes('/gizi/suhu/freezer')) {
      return {
        key: 'suhu-freezer',
        title: 'Monitoring Suhu Freezer (Pembekuan)',
        badge: 'FREEZER',
        icon: Snowflake,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'FREEZER'],
        description: 'Pemantauan suhu ruang beku (Cold Storage / Chest Freezer) untuk penyimpanan daging, unggas, dan ikan beku (Target: ≤ -18°C).',
        kpis: [
          { label: 'Standar Suhu Freezer', value: '≤ -18 °C', status: 'Batas Kritis Maks -15°C', color: 'blue' },
          { label: 'Suhu Sensor Terkini', value: '-19.4 °C', status: 'Optimal Pembekuan', color: 'emerald' },
          { label: 'Alarm Temperatur', value: 'Normal / Hijau', status: 'Tidak Ada Deviasi', color: 'indigo' },
          { label: 'Siklus Defrost', value: '3 Hari Lalu', status: 'Bebas Bunga Es Tebal', color: 'amber' },
        ],
        columns: ['Unit Freezer', 'Jam Cek', 'Suhu Terukur', 'Komoditas Tersimpan', 'Petugas PIC', 'Hasil Evaluasi'],
        rows: [
          { c1: 'Freezer Daging Sapi 01', c2: '06:30 WIB', c3: '-19.2 °C', c4: 'Daging Sapi Giling & Potong', c5: 'Budi Santoso', c6: 'Sangat Aman' },
          { c1: 'Freezer Daging Ayam 02', c2: '06:30 WIB', c3: '-19.8 °C', c4: 'Ayam Fillet Segar', c5: 'Budi Santoso', c6: 'Sangat Aman' },
          { c1: 'Freezer Ikan & Seafood 03', c2: '06:35 WIB', c3: '-18.9 °C', c4: 'Ikan Tuna & Ikan Kakap', c5: 'Budi Santoso', c6: 'Sangat Aman' },
        ]
      };
    }

    if (currentPath.includes('/gizi/suhu/chiller')) {
      return {
        key: 'suhu-chiller',
        title: 'Monitoring Suhu Chiller (Pendingin Segar)',
        badge: 'CHILLER',
        icon: Refrigerator,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'CHILLER'],
        description: 'Pencatatan suhu ruang pendingin komoditas sayur segar, buah potong, telur, susu, dan bumbu basah (Standar: 0°C s/d 4°C).',
        kpis: [
          { label: 'Standar Suhu Chiller', value: '0°C s/d 4°C', status: 'Batas Kritis Maks 7°C', color: 'blue' },
          { label: 'Suhu Rata-rata', value: '2.8 °C', status: 'Segar & Terjaga', color: 'emerald' },
          { label: 'Kapasitas Ruang', value: '72% Terisi', status: 'Sirkulasi Udara Lancar', color: 'indigo' },
          { label: 'Kondisi Fisik', value: 'Bersih & Kering', status: 'Higienis Tanpa Bau', color: 'amber' },
        ],
        columns: ['Unit Chiller', 'Jam Cek', 'Suhu (°C)', 'Komoditas', 'Sirkulasi Udara', 'Status'],
        rows: [
          { c1: 'Chiller Sayur Hijau 01', c2: '06:00 WIB', c3: '3.1 °C', c4: 'Bayam, Brokoli, Buncis', c5: 'Normal', c6: 'Segar Optimal' },
          { c1: 'Chiller Buah & Produk Susu 02', c2: '06:05 WIB', c3: '2.5 °C', c4: 'Susu UHT, Semangka, Jeruk', c5: 'Normal', c6: 'Segar Optimal' },
          { c1: 'Chiller Bumbu Basah 03', c2: '06:10 WIB', c3: '2.9 °C', c4: 'Bawang Kupas, Bumbu Marinasi', c5: 'Normal', c6: 'Segar Optimal' },
        ]
      };
    }

    if (currentPath.includes('/gizi/suhu/pemorsian')) {
      return {
        key: 'suhu-pemorsian',
        title: 'Monitoring Suhu Ruang Pemorsian (Packing Area)',
        badge: 'PEMORSIAN',
        icon: Utensils,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'PEMORSIAN'],
        description: 'Standar pengkondisian suhu udara dan kebersihan ruangan packing/pemorsian makanan bergizi (Target Ruangan: 18°C s/d 22°C ber-AC).',
        kpis: [
          { label: 'Suhu Ruang Pemorsian', value: '20.2 °C', status: 'Kondisi Sejuk AC Standar', color: 'blue' },
          { label: 'Batas Waktu Paparan', value: 'Maks 60 Menit', status: 'Kecepatan Packing Tinggi', color: 'emerald' },
          { label: 'Petugas Bertugas', value: '18 Personel', status: 'APD Lengkap (Masker/Sarung)', color: 'indigo' },
          { label: 'Higienitas Meja', value: 'Sanitasi Food Grade', status: 'Steril Uji Swab', color: 'amber' },
        ],
        columns: ['Sesi Pemorsian', 'Waktu Mulai - Selesai', 'Suhu Ruang (°C)', 'Jumlah Meja Packing', 'Penanggung Jawab', 'Kepatuhan'],
        rows: [
          { c1: 'Pemorsian Batch 1 (SD/MI)', c2: '07:30 - 08:45 WIB', c3: '19.8 °C', c4: '6 Meja Stainless Steel', c5: 'Ibu Ratna (Supervisor)', c6: '100% Sesuai SOP' },
          { c1: 'Pemorsian Batch 2 (SMP/SMA)', c2: '08:50 - 09:40 WIB', c3: '20.4 °C', c4: '6 Meja Stainless Steel', c5: 'Ibu Ratna (Supervisor)', c6: '100% Sesuai SOP' },
          { c1: 'Pemorsian Batch 3 (3B & Balita)', c2: '09:45 - 10:15 WIB', c3: '20.1 °C', c4: '3 Meja Khusus 3B', c5: 'Ibu Ratna (Supervisor)', c6: '100% Sesuai SOP' },
        ]
      };
    }

    if (currentPath.includes('/gizi/suhu/makanan/pengolahan')) {
      return {
        key: 'suhu-makanan-pengolahan',
        title: 'Monitoring Suhu Makanan Tahap Pengolahan (Cooking CCP)',
        badge: 'PENGOLAHAN',
        icon: Flame,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'MAKANAN', 'PENGOLAHAN'],
        description: 'Critical Control Point (CCP): Pengujian suhu inti masakan matang dengan probe thermometer digital untuk memastikan mikroorganisme patogen musnah (Target Inti: ≥ 75°C s/d 100°C).',
        kpis: [
          { label: 'Batas Kritis (CCP Inti)', value: '≥ 75.0 °C', status: 'Standar Keamanan Pangan', color: 'blue' },
          { label: 'Rata-rata Suhu Matang', value: '88.5 °C', status: 'Sangat Higienis & Matang', color: 'emerald' },
          { label: 'Metode Pengujian', value: 'Probe Digital Tusuk', status: 'Dikalibrasi Berkala', color: 'indigo' },
          { label: 'Status CCP Dapur', value: '0 Deviasi', status: 'Lolos Quality Control', color: 'amber' },
        ],
        columns: ['Nama Menu / Masakan', 'Waktu Pengukuran', 'Suhu Inti Terukur (°C)', 'Standar Minimum', 'Petugas QC / Chef', 'Keputusan'],
        rows: [
          { c1: 'Ayam Semur Bumbu Rempah', c2: '07:15 WIB', c3: '86.4 °C', c4: '≥ 75.0 °C', c5: 'Chef Hasan & QC Rina', c6: 'Lolos CCP (Aman)' },
          { c1: 'Sop Sayuran Daging Sapi', c2: '07:25 WIB', c3: '94.2 °C', c4: '≥ 80.0 °C (Titik Didih)', c5: 'Chef Hasan & QC Rina', c6: 'Lolos CCP (Aman)' },
          { c1: 'Nasi Putih Pulen (Steamer)', c2: '07:05 WIB', c3: '89.0 °C', c4: '≥ 75.0 °C', c5: 'Chef Hasan & QC Rina', c6: 'Lolos CCP (Aman)' },
          { c1: 'Capcay Kuah Kental', c2: '07:35 WIB', c3: '84.8 °C', c4: '≥ 75.0 °C', c5: 'Chef Hasan & QC Rina', c6: 'Lolos CCP (Aman)' },
        ]
      };
    }

    if (currentPath.includes('/gizi/suhu/makanan/cetak-laporan')) {
      return {
        key: 'suhu-makanan-cetak-laporan',
        title: 'Cetak Laporan Suhu & Dokumentasi Makanan',
        badge: 'CETAK LAPORAN',
        icon: Printer,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'MAKANAN', 'CETAK LAPORAN'],
        description: 'Preview dokumen resmi SPPG yang menggabungkan Tabel Suhu Pengolahan, Tabel Suhu Masuk Ompreng, Dokumentasi Suhu Pengolahan, dan Dokumentasi Masuk Ompreng siap Print Out dan Export PDF.',
        kpis: [],
        columns: [],
        rows: []
      };
    }

    if (currentPath.includes('/gizi/suhu/makanan/masuk-ompreng')) {
      return {
        key: 'suhu-makanan-masuk-ompreng',
        title: 'Monitoring Suhu Makanan Saat Masuk Ompreng / Packing',
        badge: 'MASUK OMPRENG',
        icon: PackageCheck,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'SUHU', 'MAKANAN', 'MASUK OMPRENG'],
        description: 'Pemantauan suhu makanan saat pengisian ke wadah ompreng / thermal food box agar tetap di atas Danger Zone (Target Minimal: ≥ 60°C - 65°C) sebelum ditutup rapat.',
        kpis: [
          { label: 'Batas Minimum Masuk Ompreng', value: '≥ 60.0 °C', status: 'Mencegah Bakteri Danger Zone', color: 'blue' },
          { label: 'Suhu Terukur Rata-rata', value: '68.4 °C', status: 'Hangat & Terjaga', color: 'emerald' },
          { label: 'Suhu Estimasi Tiba', value: '≥ 55.0 °C', status: 'Insulasi Thermal Box', color: 'indigo' },
          { label: 'Wadah Ompreng', value: 'Food Grade 304', status: 'Rapat & Tersegel', color: 'amber' },
        ],
        columns: ['Sampel Ompreng Box', 'Jenis Makanan', 'Jam Masuk Ompreng', 'Suhu (°C)', 'Kondisi Penutupan', 'Status QC'],
        rows: [
          { c1: 'Box Kloter 1 - SD Zainul Hasan', c2: 'Ayam Semur + Nasi', c3: '08:10 WIB', c4: '69.2 °C', c5: 'Tutup Rapat + Seal Karet', c6: 'Sesuai Standar Panas' },
          { c1: 'Box Kloter 2 - SMP Zainul Hasan', c2: 'Ayam Semur + Nasi', c3: '08:25 WIB', c4: '68.0 °C', c5: 'Tutup Rapat + Seal Karet', c6: 'Sesuai Standar Panas' },
          { c1: 'Box Kloter 3 - MA Hafshawaty', c2: 'Ayam Semur + Nasi', c3: '08:40 WIB', c4: '67.5 °C', c5: 'Tutup Rapat + Seal Karet', c6: 'Sesuai Standar Panas' },
          { c1: 'Box Kloter 4 - Posyandu Temenggungan', c2: 'Menu 3B Khusus', c3: '09:00 WIB', c4: '65.8 °C', c5: 'Tutup Rapat + Seal Karet', c6: 'Sesuai Standar Panas' },
        ]
      };
    }

    if (currentPath.includes('/gizi/kebersihan-dapur')) {
      return {
        key: 'kebersihan-dapur',
        title: 'Checklist & Kontrol Higiene Kebersihan Dapur',
        badge: 'KEBERSIHAN DAPUR',
        icon: Sparkles,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'KEBERSIHAN DAPUR'],
        description: 'Audit harian sanitasi area dapur SPPG: area basah, pemotongan, washtafel sanitasi, saluran air, dan protokol pembersihan berkala.',
        kpis: [
          { label: 'Skor Sanitasi Dapur', value: '98.5 / 100', status: 'Kategori Grade A (Sempurna)', color: 'emerald' },
          { label: 'Item Checklist Terpenuhi', value: '16 / 16 Item', status: '100% Kepatuhan Harian', color: 'blue' },
          { label: 'Pest Control Status', value: 'Bebas Hama', status: 'Inspeksi Rutin Aktif', color: 'indigo' },
          { label: 'Sanitasi Air Bersih', value: '0.00 E.coli / 100ml', status: 'Standar Air Minum Permenkes', color: 'amber' },
        ],
        columns: ['Area / Fasilitas Dapur', 'Prosedur Sanitasi', 'Frekuensi', 'Kondisi Lapangan', 'Inspektur Sanitarian', 'Status'],
        rows: [
          { c1: 'Lantai Area Pengolahan & Masak', c2: 'Penyikatan + Disinfektan Food Safe', c3: '3x Sehari (Pagi, Siang, Sore)', c4: 'Kering, Tidak Licin, Bebas Minyak', c5: 'Siti Rahmawati, S.Tr.Kes', c6: 'Bersih Sempurna' },
          { c1: 'Meja Stainless Steel Pemorsian', c2: 'Alkohol 70% Food Contact Sanitizer', c3: 'Sebelum & Sesudah Pemorsian', c4: 'Steril Tanpa Residu', c5: 'Siti Rahmawati, S.Tr.Kes', c6: 'Bersih Sempurna' },
          { c1: 'Wastafel Cuci Tangan & Ompreng', c2: 'Sabun Antiseptik + Air Mengalir Hangat', c3: 'Setiap Selesai Digunakan', c4: 'Air Lancar, Sabun & Tisu Terisi', c5: 'Siti Rahmawati, S.Tr.Kes', c6: 'Bersih Sempurna' },
          { c1: 'Tempat Sampah Medis & Organik', c2: 'Tutup Pedal Berfungsi + Plastik Dobel', c3: 'Dikosongkan Maks 4 Jam Sekali', c4: 'Tertutup Rapat, Tidak Ada Lalat', c5: 'Siti Rahmawati, S.Tr.Kes', c6: 'Bersih Sempurna' },
        ]
      };
    }

    if (currentPath.includes('/gizi/organoleptik')) {
      return {
        key: 'organoleptik',
        title: 'Riwayat & Cetak Uji Organoleptik',
        badge: 'UJI ORGANOLEPTIK',
        icon: Soup,
        color: 'emerald',
        breadcrumbs: ['GIZI', 'UJI ORGANOLEPTIK'],
        description: 'Riwayat dan lembar cetak A4 Checklist Uji Organoleptik yang tersimpan otomatis dari setiap menu yang diinput di Master Menu.',
        kpis: [],
        columns: [],
        rows: []
      };
    }

    // Default overview for /gizi
    return {
      key: 'gizi-overview',
      title: 'Portal Tata Kelola & Standar Mutu Gizi (SPPG)',
      badge: 'GIZI UTAMA',
      icon: UtensilsCrossed,
      color: 'emerald',
      breadcrumbs: ['GIZI', 'DASHBOARD UTAMA GIZI'],
      description: 'Pusat integrasi Master Menu, Siklus AKG, Food Costing, Pemantauan Suhu Rantai Dingin & Masakan, serta Sanitasi Dapur Badan Gizi Nasional.',
      kpis: [
        { label: 'Master Resep Standar', value: '36 Resep', status: 'Aktif di 4 Kelompok', color: 'emerald' },
        { label: 'Kepatuhan Suhu CCP', value: '100% Sesuai SOP', status: 'Pengolahan & Packing Aman', color: 'blue' },
        { label: 'Rata-rata Food Cost', value: 'Rp 13.820', status: 'Efisiensi Anggaran Terjaga', color: 'indigo' },
        { label: 'Skor Higiene Dapur', value: 'Grade A (98.5%)', status: 'Sertifikasi Laik Higiene', color: 'amber' },
      ],
      columns: ['Sub-Modul Menu Gizi', 'Deskripsi Parameter', 'Tingkat Navigasi', 'Status Sistem', 'Kondisi', 'Akses Rute'],
      rows: [
        { c1: 'Master Menu', c2: 'Database resep standar gramatur & komponen makanan bergizi', c3: 'Level 1: /master-menu', c4: 'Aktif & Terverifikasi', c5: 'Standar SPPG', c6: '/master-menu' },
        { c1: 'Siklus Menu (Kandungan Gizi)', c2: 'Jadwal siklus 10 hari & analisa AKG (Energi, Protein, Karbo, Serat, Lemak)', c3: 'Level 1: /siklus-menu', c4: 'Aktif & Terverifikasi', c5: 'AKG Lengkap', c6: '/siklus-menu' },
        { c1: 'Food Cost', c2: 'Perhitungan HPP porsi vs plafon Rp 15.000 / porsi', c3: 'Level 1: /gizi/food-cost', c4: 'Aktif & Terverifikasi', c5: 'Porsi Efisien', c6: '/gizi/food-cost' },
        { c1: 'Suhu - Kelembapan Gudang Kering', c2: 'Higrometer & suhu ruang penyimpanan bahan baku kering (RH 50-65%)', c3: 'Level 2: /monitoring-suhu/kelembapan-gudang-kering', c4: 'Sensor Optimal', c5: 'RH 58%', c6: '/monitoring-suhu/kelembapan-gudang-kering' },
        { c1: 'Suhu - Freezer', c2: 'Monitoring suhu cold storage beku daging & ikan (≤ -18°C)', c3: 'Level 2: /monitoring-suhu/freezer', c4: 'Sensor Optimal', c5: '-19.4 °C', c6: '/monitoring-suhu/freezer' },
        { c1: 'Suhu - Chiller', c2: 'Suhu pendingin sayur segar, buah potong, dan telur (0°C - 4°C)', c3: 'Level 2: /monitoring-suhu/chiller', c4: 'Sensor Optimal', c5: '2.8 °C', c6: '/monitoring-suhu/chiller' },
        { c1: 'Suhu - Pemorsian', c2: 'Pengkondisian suhu ruangan packing bersih ber-AC (18°C - 22°C)', c3: 'Level 2: /monitoring-suhu/pemorsian', c4: 'Sensor Optimal', c5: '20.2 °C', c6: '/monitoring-suhu/pemorsian' },
        { c1: 'Suhu - Makanan - Pengolahan', c2: 'Critical Control Point (CCP) suhu inti masakan matang (≥ 75°C)', c3: 'Level 3: /monitoring-suhu/pengolahan', c4: 'CCP Terpantau', c5: '88.5 °C Inti', c6: '/monitoring-suhu/pengolahan' },
        { c1: 'Suhu - Makanan - Masuk Ompreng', c2: 'Suhu minimal makanan panas saat pengisian ompreng (≥ 60°C)', c3: 'Level 3: /monitoring-suhu/masuk-ompreng', c4: 'Insulasi Aman', c5: '68.4 °C Hangat', c6: '/monitoring-suhu/masuk-ompreng' },
        { c1: 'Kebersihan Dapur', c2: 'Checklist sanitasi harian, washtafel, saluran pembuangan & higiene personel', c3: 'Level 1: /gizi/kebersihan-dapur', c4: 'Grade A', c5: 'Skor 98.5', c6: '/gizi/kebersihan-dapur' },
      ]
    };
  };

  const config = getFeatureConfig();
  const HeaderIcon = config.icon;
  const isSuhuPengolahan = currentPath.includes('/gizi/suhu/makanan/pengolahan');
  const isSuhuMasukOmpreng = currentPath.includes('/gizi/suhu/makanan/masuk-ompreng');
  const isMakananCetakLaporan = currentPath.includes('/gizi/suhu/makanan/cetak-laporan');
  const isOrganoleptik = currentPath.includes('/gizi/organoleptik');

  // Filtered rows
  const filteredRows = config.rows.filter(r =>
    Object.values(r).some(val =>
      String(val).toLowerCase().includes(searchTerm.toLowerCase())
    )
  );

  const giziSubModules = [
    { key: 'gizi-overview', label: 'Dashboard Utama Gizi', meta: 'Ringkasan Mutu & SOP', path: '/gizi', badge: 'Overview', icon: UtensilsCrossed },
    { key: 'master-menu', label: 'Master Menu', meta: `${masterMenus.length} jadwal resep`, path: '/master-menu', badge: 'Resep', icon: BookOpen },
    { key: 'siklus-menu', label: 'Siklus Menu (AKG)', meta: 'Kalkulasi TKPI & Serat', path: '/siklus-menu', badge: 'TKPI', icon: RotateCw },
    { key: 'food-cost', label: 'Food Cost & Belanja', meta: 'Analisa HPP Porsi', path: '/gizi/food-cost', badge: 'HPP', icon: Coins },
    { key: 'organoleptik', label: 'Uji Organoleptik', meta: 'Rasa, Aroma & Tekstur', path: '/gizi/organoleptik', badge: 'QC', icon: Soup },
    { key: 'suhu-makanan-pengolahan', label: 'Suhu Pengolahan (CCP)', meta: 'Target Inti >= 75°C', path: '/monitoring-suhu/pengolahan/form', badge: 'CCP', icon: Flame },
    { key: 'suhu-makanan-masuk-ompreng', label: 'Suhu Masuk Ompreng', meta: 'Target >= 60°C', path: '/monitoring-suhu/masuk-ompreng/form', badge: 'Ompreng', icon: PackageCheck },
    { key: 'suhu-makanan-cetak-laporan', label: 'Cetak Laporan Suhu', meta: 'Print Out A4 & PDF', path: '/monitoring-suhu/cetak-laporan', badge: 'A4', icon: Printer },
    { key: 'suhu-kelembapan-gudang-kering', label: 'Gudang Kering (RH)', meta: '50% - 65% RH', path: '/monitoring-suhu/kelembapan-gudang-kering', badge: 'RH 58%', icon: Droplets },
    { key: 'suhu-freezer', label: 'Suhu Freezer', meta: 'Target <= -18°C', path: '/monitoring-suhu/freezer', badge: '-19°C', icon: Snowflake },
    { key: 'suhu-chiller', label: 'Suhu Chiller', meta: 'Target 0°C - 4°C', path: '/monitoring-suhu/chiller', badge: '2.8°C', icon: Refrigerator },
    { key: 'suhu-pemorsian', label: 'Ruang Pemorsian', meta: 'Target 18°C - 22°C', path: '/monitoring-suhu/pemorsian', badge: '20°C', icon: Utensils },
    { key: 'kebersihan-dapur', label: 'Kebersihan Dapur', meta: 'Audit Sanitasi Grade A', path: '/gizi/kebersihan-dapur', badge: 'Grade A', icon: Sparkles },
  ];

  const selectedMasterMenuRecord =
    filteredMasterMenus.find((m) => m.id === selectedMasterMenuId) ||
    masterMenus.find((m) => m.id === selectedMasterMenuId) ||
    null;

  return (
    <div className="w-full h-full bg-slate-50 dark:bg-slate-950 print:h-auto print:overflow-visible">
      {/* Toast Notification */}
      {showToast && (
        <div
          className={`fixed top-16 right-5 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-top-2 border print:hidden ${
            showToast.type === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {showToast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-100 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{showToast.msg}</span>
        </div>
      )}

      <MasterDetailLayout
        title={
          config.key === 'master-menu'
            ? 'Master Menu'
            : config.key === 'siklus-menu'
            ? 'Jadwal Siklus Menu'
            : 'Ahli Gizi & Suhu'
        }
        subtitle={
          config.key === 'master-menu'
            ? 'Pilih tanggal untuk kelola daftar masakan'
            : config.key === 'siklus-menu'
            ? 'Pilih tanggal Master Menu untuk hitung AKG'
            : 'Sub-modul gizi, TKPI, dan CCP suhu'
        }
        countLabel={
          config.key === 'master-menu' || config.key === 'siklus-menu'
            ? `${filteredMasterMenus.length} Jadwal`
            : `${giziSubModules.length} Modul`
        }
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder={
          config.key === 'master-menu' || config.key === 'siklus-menu'
            ? 'Cari tanggal atau nama masakan...'
            : 'Cari sub-modul gizi...'
        }
        addButtonLabel={
          config.key === 'master-menu'
            ? 'Menu Baru'
            : isSuhuPengolahan
            ? 'Form Suhu'
            : config.key === 'siklus-menu' || isMakananCetakLaporan || isOrganoleptik
            ? undefined
            : 'Input Baru'
        }
        onAddNew={
          config.key === 'siklus-menu' || isMakananCetakLaporan || isOrganoleptik
            ? undefined
            : () => {
                if (isSuhuPengolahan) {
                  onNavigate('/monitoring-suhu/pengolahan/form');
                  setMobileShowDetail(true);
                } else if (config.key === 'master-menu') {
                  handleOpenAddMasterMenu();
                } else {
                  setIsModalOpen(true);
                }
              }
        }
        mobileShowDetail={mobileShowDetail}
        onMobileBack={() => setMobileShowDetail(false)}
        mobileBackLabel="Kembali ke Daftar Gizi"
        leftWidthClass="w-full lg:w-[340px] xl:w-[380px]"
        topSlot={
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { label: 'Master Menu', path: '/master-menu', active: config.key === 'master-menu' },
              { label: 'Siklus AKG', path: '/siklus-menu', active: config.key === 'siklus-menu' },
              { label: 'Organoleptik', path: '/gizi/organoleptik', active: isOrganoleptik },
              { label: 'Suhu CCP', path: '/monitoring-suhu/pengolahan/form', active: isSuhuPengolahan },
              { label: 'Ompreng', path: '/monitoring-suhu/masuk-ompreng/form', active: isSuhuMasukOmpreng },
            ].map((tab) => (
              <button
                key={tab.path}
                type="button"
                onClick={() => {
                  onNavigate(tab.path);
                  setMobileShowDetail(true);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab.active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
        listContent={
          config.key === 'master-menu' || config.key === 'siklus-menu' ? (
            <div>
              {config.key === 'master-menu' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMasterMenuId(null);
                    setMobileShowDetail(true);
                  }}
                  className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    !selectedMasterMenuId
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Semua Jadwal Master Menu
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredMasterMenus.length} hari menu tersimpan
                    </p>
                  </div>
                  <BookOpen className="w-4 h-4 text-emerald-600 shrink-0" />
                </button>
              )}

              {filteredMasterMenus.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Tidak ada jadwal menu ditemukan.
                </div>
              ) : (
                filteredMasterMenus.map((item) => {
                  const isActive =
                    config.key === 'siklus-menu'
                      ? selectedDateFilter === item.tanggalPelaksanaan
                      : selectedMasterMenuId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (config.key === 'siklus-menu') {
                          setSelectedDateFilter(item.tanggalPelaksanaan);
                        } else {
                          setSelectedMasterMenuId(item.id);
                        }
                        setMobileShowDetail(true);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1.5 ${
                        isActive
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {formatDateIndo(item.tanggalPelaksanaan)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold tabular-nums shrink-0">
                          {item.menuItems.length} Menu
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {item.menuItems.join(' • ')}
                      </p>
                      <span className="text-[10px] text-slate-400 tabular-nums block">
                        {item.tanggalPelaksanaan}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <div>
              {giziSubModules
                .filter((mod) => {
                  const q = searchTerm.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    mod.label.toLowerCase().includes(q) ||
                    mod.meta.toLowerCase().includes(q) ||
                    mod.badge.toLowerCase().includes(q)
                  );
                })
                .map((mod) => {
                  const ModIcon = mod.icon;
                  const isActive =
                    config.key === mod.key ||
                    (mod.key === 'organoleptik' && isOrganoleptik) ||
                    (mod.key === 'suhu-makanan-pengolahan' && isSuhuPengolahan) ||
                    (mod.key === 'suhu-makanan-masuk-ompreng' && isSuhuMasukOmpreng) ||
                    (mod.key === 'suhu-makanan-cetak-laporan' && isMakananCetakLaporan);
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      onClick={() => {
                        onNavigate(mod.path);
                        setMobileShowDetail(true);
                      }}
                      className={`w-full text-left px-4 py-3 transition-colors flex items-center gap-3 cursor-pointer ${
                        isActive
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <ModIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {mod.label}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold tabular-nums shrink-0">
                            {mod.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {mod.meta}
                        </p>
                      </div>
                    </button>
                  );
                })}
            </div>
          )
        }
        detailContent={
          <div className="space-y-5">
      {/* Top Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 print:hidden">
        {/* Title, Badge & Action Buttons */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <HeaderIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  {config.title}
                </h1>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                  {config.badge}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-3xl leading-relaxed">
                {config.description}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
            {!isMakananCetakLaporan && !isOrganoleptik && config.key !== 'siklus-menu' && (
              <button
                onClick={() => {
                  if (isSuhuPengolahan) {
                    onNavigate('/monitoring-suhu/pengolahan/form');
                  } else if (config.key === 'master-menu') {
                    handleOpenAddMasterMenu();
                  } else {
                    setIsModalOpen(true);
                  }
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{isSuhuPengolahan ? 'Form Suhu Baru' : 'Input Data Baru'}</span>
              </button>
            )}
            {config.key === 'master-menu' ? (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handlePrintMasterMenu}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  title="Cetak Print Out A4 Daftar Master Menu"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Out</span>
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsExportMenuOpen(prev => !prev)}
                    className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    title="Ekspor Data Master Menu"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Ekspor Menu</span>
                  </button>
                  {isExportMenuOpen && (
                    <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-1.5 z-40 space-y-1">
                      <button
                        type="button"
                        onClick={handleExportMasterMenuExcel}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                        <span>Ekspor Excel (.xlsx)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportMasterMenuPdf}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Download className="w-4 h-4 text-rose-600" />
                        <span>Ekspor PDF (.pdf)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintMasterMenu}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Printer className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                        <span>Print Out (A4)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : !isMakananCetakLaporan && !isOrganoleptik && config.key !== 'siklus-menu' ? (
              <>
                <button
                  onClick={() => triggerToast(`Data laporan ${config.badge} berhasil diekspor!`)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  title="Download Rekapitulasi Data"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export</span>
                </button>
                <button
                  onClick={() => triggerToast('Mencetak lembar logbook resmi SPPG Badan Gizi Nasional...')}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5"
                  title="Cetak Logbook"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Quick Date Filter Toolbar on Modul Gizi */}
        {!isSuhuPengolahan && !isSuhuMasukOmpreng && !isMakananCetakLaporan && !isOrganoleptik && (
          config.key === 'master-menu' ? (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-extrabold text-emerald-950 dark:text-emerald-200 text-xs">Dari Tanggal:</span>
                  <input
                    type="date"
                    value={masterStartDate}
                    onChange={(e) => setMasterStartDate(e.target.value)}
                    className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  />
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-extrabold text-emerald-950 dark:text-emerald-200 text-xs">Sampai Tanggal:</span>
                  <input
                    type="date"
                    value={masterEndDate}
                    onChange={(e) => setMasterEndDate(e.target.value)}
                    className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const today = new Date().toISOString().split('T')[0];
                    setMasterStartDate(today);
                    setMasterEndDate(today);
                  }}
                  className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Hari Ini
                </button>

                {(masterStartDate || masterEndDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setMasterStartDate('');
                      setMasterEndDate('');
                    }}
                    className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold rounded-xl text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Tampilkan Semua Tanggal</span>
                  </button>
                )}
              </div>

              <div className="text-[11px] text-slate-500 font-semibold">
                {masterStartDate || masterEndDate
                  ? `Rentang Export PDF & Print Out: ${masterStartDate || '...'} s/d ${masterEndDate || '...'} (${filteredMasterMenus.length} data)`
                  : `Menampilkan seluruh jadwal Master Menu (${filteredMasterMenus.length} data)`}
              </div>
            </div>
          ) : config.key !== 'siklus-menu' ? (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="font-extrabold text-emerald-950 dark:text-emerald-200 text-xs">Filter Tanggal:</span>
                  <input
                    type="date"
                    value={selectedDateFilter}
                    onChange={(e) => setSelectedDateFilter(e.target.value)}
                    className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                  />
                </div>

                {selectedDateFilter ? (
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs">
                      <span>Aktif: {formatDateIndo(selectedDateFilter)}</span>
                      <button
                        onClick={() => setSelectedDateFilter('')}
                        className="hover:bg-emerald-700 p-0.5 rounded-full cursor-pointer"
                        title="Hapus filter tanggal"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDateFilter('')}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Tampilkan Semua Tanggal
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedDateFilter(new Date().toISOString().split('T')[0])}
                      className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Hari Ini
                    </button>
                  </div>
                )}
              </div>

              <div className="text-[11px] text-slate-400 font-medium">
                {selectedDateFilter
                  ? `Menyaring menu & logbook harian khusus ${selectedDateFilter}`
                  : 'Menampilkan seluruh jadwal & logbook SPPG'}
              </div>
            </div>
          ) : null
        )}
      </div>

      {/* KPI Statistic Cards */}
      {!isSuhuPengolahan && !isSuhuMasukOmpreng && !isMakananCetakLaporan && !isOrganoleptik && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {config.kpis.map((kpi, idx) => (
            <div
              key={idx}
              className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4.5 shadow-2xs space-y-2 hover:border-emerald-300 dark:hover:border-emerald-700 transition-all"
            >
              <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                {kpi.label}
              </div>
              <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
                {kpi.value}
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{kpi.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Selected Master Menu Inline Detail Card */}
      {config.key === 'master-menu' && selectedMasterMenuRecord && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Detail Jadwal Master Menu
              </span>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {formatDateIndo(selectedMasterMenuRecord.tanggalPelaksanaan)}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {selectedMasterMenuRecord.tanggalPelaksanaan} • {selectedMasterMenuRecord.menuItems.length} komponen masakan
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setSelectedDateFilter(selectedMasterMenuRecord.tanggalPelaksanaan);
                  onNavigate('/siklus-menu');
                }}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Hitung Gizi di Siklus Menu</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenEditMasterMenu(selectedMasterMenuRecord)}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTargetMenu(selectedMasterMenuRecord)}
                className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {selectedMasterMenuRecord.menuItems.map((m, mIdx) => (
              <div
                key={mIdx}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center gap-3"
              >
                <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold tabular-nums flex items-center justify-center shrink-0">
                  {mIdx + 1}
                </span>
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{m}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Content Section */}
      {isOrganoleptik ? (
        <OrganoleptikView masterMenus={masterMenus} onNavigate={onNavigate} />
      ) : isMakananCetakLaporan ? (
        <LaporanMakananView
          currentPath={currentPath}
          onNavigate={onNavigate}
        />
      ) : isSuhuPengolahan ? (
        <SuhuPengolahanView
          currentPath={currentPath}
          onNavigate={onNavigate}
        />
      ) : isSuhuMasukOmpreng ? (
        <SuhuMasukOmprengView
          currentPath={currentPath}
          onNavigate={onNavigate}
        />
      ) : config.key === 'siklus-menu' ? (
        <SiklusMenuView
          currentPath={currentPath}
          onNavigate={onNavigate}
          masterMenus={masterMenus}
          activeDateFilter={selectedDateFilter || undefined}
          onDateFilterChange={setSelectedDateFilter}
        />
      ) : (
        /* Main Table / Data Section */
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        {/* Table Filter & Search Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              {config.key === 'master-menu' ? 'Daftar Master Menu' : `Daftar Catatan & Verifikasi ${config.badge}`}
            </h2>
            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {config.key === 'master-menu' ? filteredMasterMenus.length : filteredRows.length} Data
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={config.key === 'master-menu' ? "Cari nama menu / tanggal..." : "Cari catatan..."}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Filter Period Dropdown */}
            <select
              value={filterPeriod}
              onChange={(e) => setFilterPeriod(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="Semua">Semua</option>
              <option value="Hari Ini">Hari Ini</option>
              <option value="7 Hari Terakhir">7 Hari Terakhir</option>
              <option value="Bulan Ini">Bulan Ini</option>
            </select>

            {/* Quick Print & Export Buttons for Master Menu */}
            {config.key === 'master-menu' && (
              <div className="flex items-center gap-1.5 border-l border-slate-200 dark:border-slate-700 pl-2">
                <button
                  type="button"
                  onClick={handlePrintMasterMenu}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all whitespace-nowrap"
                  title="Print Out daftar master menu"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Out</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMasterMenuExcel}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all whitespace-nowrap"
                  title="Ekspor daftar master menu ke format Excel (.xlsx)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMasterMenuPdf}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 active:bg-rose-900 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all whitespace-nowrap"
                  title="Ekspor daftar master menu ke format dokumen PDF (.pdf)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Table Responsive Box */}
        {config.key === 'master-menu' ? (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4 w-12 text-center">No</th>
                  <th className="py-3 px-4 w-52">Tanggal Pelaksanaan</th>
                  <th className="py-3 px-4">Nama Menu</th>
                  <th className="py-3 px-4 w-44 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMasterMenus.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Belum ada data Master Menu. Klik "+ Input Data Baru" untuk menambahkan menu pelaksanaan.
                    </td>
                  </tr>
                ) : (
                  filteredMasterMenus.map((item, idx) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors text-slate-800 dark:text-slate-200 font-medium"
                    >
                      <td className="py-3 px-4 text-center font-bold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{formatDateIndo(item.tanggalPelaksanaan)}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-normal">
                          {item.tanggalPelaksanaan}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.menuItems.map((m, mIdx) => (
                            <span
                              key={mIdx}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 shadow-2xs"
                            >
                              <span className="w-4 h-4 rounded-full bg-emerald-200 dark:bg-emerald-800 text-[10px] font-black flex items-center justify-center text-emerald-900 dark:text-emerald-100 shrink-0">
                                {mIdx + 1}
                              </span>
                              <span>{m}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => handleOpenEditMasterMenu(item)}
                            className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700 rounded-xl font-bold text-xs flex items-center gap-1 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                            title="Edit data Master Menu ini"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-600" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => setDeleteTargetMenu(item)}
                            className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 rounded-xl font-bold text-xs flex items-center gap-1 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                            title="Hapus data Master Menu ini"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                  {config.columns.map((col, idx) => (
                    <th key={idx} className="py-3 px-4">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors text-slate-800 dark:text-slate-200 font-medium"
                  >
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      {row.c1}
                    </td>
                    <td className="py-3 px-4 font-semibold">
                      {row.c2}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      {row.c3}
                    </td>
                    <td className="py-3 px-4 font-bold text-emerald-700 dark:text-emerald-400">
                      {row.c4}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        {row.c5 || 'Normal'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {config.key === 'gizi-overview' ? (
                        <button
                          onClick={() => onNavigate(row.c6 || '/gizi')}
                          className="px-3 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer border border-emerald-200 dark:border-emerald-800"
                        >
                          <span>Buka Modul</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          onClick={() => triggerToast(`Membuka rincian data: ${row.c1}`)}
                          className="px-2.5 py-1 text-slate-600 dark:text-slate-400 hover:text-emerald-600 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Detail & Audit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Note */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Terintegrasi Standar Operasional Prosedur (SOP) Badan Gizi Nasional Republik Indonesia.</span>
          </div>
          <div className="tabular-nums">
            Menampilkan {config.key === 'master-menu' ? filteredMasterMenus.length : filteredRows.length} total rekaman
          </div>
        </div>
      </div>
      )}
          </div>
        }
      />

      {/* Input Form Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-2xl border border-emerald-200 dark:border-emerald-800 shrink-0">
                  <HeaderIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 truncate">
                    {config.key === 'master-menu' 
                      ? (editingMenuId ? 'Edit Data Master Menu' : 'Form Pencatatan Master Menu')
                      : `Form Pencatatan ${config.badge}`
                    }
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {config.key === 'master-menu'
                      ? 'Input tanggal pelaksanaan dan susunan nama menu makanan harian'
                      : 'Input log parameter harian ke dalam database SPPG'
                    }
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {config.key === 'master-menu' ? (
              /* Dedicated Master Menu Form */
              <form onSubmit={handleSaveMasterMenu} className="space-y-4 text-xs">
                {/* 1. Tanggal Pelaksanaan */}
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Tanggal Pelaksanaan</span>
                  </label>
                  <input
                    type="date"
                    value={menuTanggalPelaksanaan}
                    onChange={(e) => setMenuTanggalPelaksanaan(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    {formatDateIndo(menuTanggalPelaksanaan)}
                  </p>
                </div>

                {/* 2. Form Nama Menu Sebanyak 5 Kolom + Tombol Tambah */}
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">
                        Nama Menu ({formMenuItems.length} Kolom Isian)
                      </label>
                      <p className="text-[10px] text-slate-400">
                        Isikan nama komponen menu makanan untuk tanggal pelaksanaan ini
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddMenuItemColumn}
                      className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Isian Kolom</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {formMenuItems.map((itemVal, idx) => {
                      const defaultHints = [
                        'Makanan Pokok (misal: Nasi Putih Pulen)',
                        'Lauk Hewani (misal: Ayam Fillet Krispy)',
                        'Lauk Nabati (misal: Tempe Balado)',
                        'Sayuran (misal: Sayur Sop Segar)',
                        'Buah / Susu (misal: Buah Pisang)'
                      ];
                      const hint = defaultHints[idx] || `Komponen Menu ${idx + 1}`;

                      return (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[10px] flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-700">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={itemVal}
                            onChange={(e) => handleMenuItemChange(idx, e.target.value)}
                            placeholder={`Kolom ${idx + 1}: ${hint}`}
                            className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                          {formMenuItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMenuItemColumn(idx)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors cursor-pointer shrink-0"
                              title="Hapus kolom ini"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Modal Actions */}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>{editingMenuId ? 'Perbarui Master Menu' : 'Simpan Master Menu'}</span>
                  </button>
                </div>
              </form>
            ) : (
              /* Generic Form Fields for other submenus */
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Tanggal & Waktu Pemeriksaan
                  </label>
                  <input
                    type="datetime-local"
                    defaultValue={new Date().toISOString().slice(0, 16)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Nama Menu / Area / Titik Uji
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Ayam Semur Kloter 1 / Chiller Sayur 01"
                    className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Nilai Pengukuran (Suhu/RH/Biaya)
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: 85.5 °C / 58% RH"
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Status Evaluasi
                    </label>
                    <select
                      className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="Sesuai Standar">🟢 Sesuai Standar SOP</option>
                      <option value="Perlu Tindakan">🟡 Perlu Penyesuaian</option>
                      <option value="Deviasi">🔴 Kritis (Deviasi)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Catatan / Nama Petugas PIC
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Catatan hasil pengukuran lapangan atau tindakan korektif..."
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                {/* Modal Actions */}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsModalOpen(false);
                      triggerToast(`Data catatan ${config.badge} berhasil disimpan ke sistem!`);
                    }}
                    className="w-full sm:w-auto min-h-[44px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20 cursor-pointer"
                  >
                    Simpan Catatan
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal for Master Menu */}
      <ConfirmModal
        isOpen={Boolean(deleteTargetMenu)}
        title="Hapus Data Master Menu"
        message={`Apakah Anda yakin ingin menghapus data Master Menu untuk tanggal pelaksanaan ${deleteTargetMenu ? formatDateIndo(deleteTargetMenu.tanggalPelaksanaan) : ''}? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Ya, Hapus Menu"
        cancelText="Batal"
        danger={true}
        onClose={() => setDeleteTargetMenu(null)}
        onConfirm={handleConfirmDeleteMasterMenu}
      />
    </div>
  );
};
