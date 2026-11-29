import type { TargetGroupKey } from '../utils/nutritionCalculator';

export interface MasterMenuIngredientRow {
  id: string;
  tkpiId?: string;
  namaBahan: string;
  beratKotor?: number;
  bddPersen: number;
  beratBersih: number;
  energi: number;
  protein: number;
  lemak: number;
  karbohidrat: number;
  serat: number;
}

export interface MasterMenuNutritionSummary {
  beratBersih: number;
  energi: number;
  protein: number;
  lemak: number;
  karbohidrat: number;
  serat: number;
}

export interface MasterMenuRecord {
  id: string;
  tanggalPelaksanaan: string;
  menuItems: string[];
  sasaranAkg?: TargetGroupKey;
  komponenBahan?: MasterMenuIngredientRow[];
  totalGizi?: MasterMenuNutritionSummary;
}

export const initialMasterMenuRecords: MasterMenuRecord[] = [
  {
    id: 'MM-20261026-000',
    tanggalPelaksanaan: '2026-10-26',
    sasaranAkg: 'SD 4-6',
    menuItems: [
      'Nasi',
      'Rolade daging',
      'Tempe krispy',
      'Tumis jagung & wortel',
      'Semangka kuning'
    ],
    komponenBahan: [
      { id: 'mm-26-1', tkpiId: 'tkpi-nasi', namaBahan: 'Nasi Putih', beratKotor: 150, bddPersen: 100, beratBersih: 150, energi: 270, protein: 4.5, lemak: 0.5, karbohidrat: 59.7, serat: 0.3 },
      { id: 'mm-26-2', tkpiId: 'tkpi-sapi', namaBahan: 'Daging Sapi', beratKotor: 50, bddPersen: 100, beratBersih: 50, energi: 136.5, protein: 8.8, lemak: 11.0, karbohidrat: 0, serat: 0 },
      { id: 'mm-26-3', tkpiId: 'tkpi-tempe', namaBahan: 'Tempe', beratKotor: 50, bddPersen: 100, beratBersih: 50, energi: 100.5, protein: 10.4, lemak: 4.4, karbohidrat: 6.8, serat: 0.7 },
      { id: 'mm-26-4', tkpiId: 'tkpi-jagung', namaBahan: 'Jagung Pipil Kuning', beratKotor: 27.8, bddPersen: 90, beratBersih: 25, energi: 36.8, protein: 1.3, lemak: 0.2, karbohidrat: 7.9, serat: 0.7 },
      { id: 'mm-26-5', tkpiId: 'tkpi-wortel', namaBahan: 'Wortel', beratKotor: 31.3, bddPersen: 80, beratBersih: 25, energi: 9.0, protein: 0.3, lemak: 0.2, karbohidrat: 2.0, serat: 0.3 },
      { id: 'mm-26-6', tkpiId: 'tkpi-semangka', namaBahan: 'Semangka', beratKotor: 217.4, bddPersen: 46, beratBersih: 100, energi: 28.0, protein: 0.5, lemak: 0.2, karbohidrat: 6.9, serat: 0.4 },
      { id: 'mm-26-7', tkpiId: 'tkpi-minyak-sawit', namaBahan: 'Minyak Sawit', beratKotor: 12.5, bddPersen: 100, beratBersih: 12.5, energi: 110.5, protein: 0, lemak: 12.5, karbohidrat: 0, serat: 0 }
    ],
    totalGizi: {
      beratBersih: 412.5,
      energi: 691.3,
      protein: 25.8,
      lemak: 29.0,
      karbohidrat: 83.3,
      serat: 2.4
    }
  },
  {
    id: 'MM-20261101-001',
    tanggalPelaksanaan: '2026-11-01',
    sasaranAkg: 'SD 4-6',
    menuItems: [
      'Nasi Putih Pulen',
      'Chicken Krambel (Ayam Krispy)',
      'Tempe Goreng Gurih',
      'Capcay Kuah Segar',
      'Buah Kelengkeng Manis'
    ]
  },
  {
    id: 'MM-20261102-002',
    tanggalPelaksanaan: '2026-11-02',
    sasaranAkg: 'SD 4-6',
    menuItems: [
      'Nasi Putih',
      'Ikan Fillet Krispy Saus Asam Manis',
      'Tahu Goreng Tepung',
      'Sayur Bening Bayam Jagung',
      'Buah Pisang Cavendish'
    ]
  },
  {
    id: 'MM-20261103-003',
    tanggalPelaksanaan: '2026-11-03',
    sasaranAkg: 'SD 4-6',
    menuItems: [
      'Nasi Putih',
      'Telur Balado Bumbu Merah',
      'Orek Tempe Kering Manis',
      'Sayur Asem Segar',
      'Buah Semangka Merah'
    ]
  },
  {
    id: 'MM-20261104-004',
    tanggalPelaksanaan: '2026-11-04',
    sasaranAkg: 'SD 4-6',
    menuItems: [
      'Nasi Pulen',
      'Daging Sapi Lada Hitam',
      'Bakwan Jagung Sayur',
      'Sop Wortel Sosis Buncis',
      'Buah Jeruk Madu'
    ]
  },
  {
    id: 'MM-20261105-005',
    tanggalPelaksanaan: '2026-11-05',
    sasaranAkg: 'SD 4-6',
    menuItems: [
      'Nasi Kuning Gurih',
      'Ayam Suwir Bumbu Rujak',
      'Perkedel Kentang Daging',
      'Tumis Buncis Wortel Jagung',
      'Buah Apel Fuji'
    ]
  }
];
