import {
  BeneficiaryGroup,
  BeneficiaryLocation,
  DailyBeneficiaryRecord,
  KategoriLembaga,
  KlasifikasiPorsi
} from '../types';
import { getKategoriConfig, inferKategoriFromText } from '../components/common/GroupFormModal';

export interface MasterLembagaData {
  targetMaster: number;
  kategoriLembaga?: KategoriLembaga;
  breakdownKelas: Record<string, any>;
  targetSiswa: number;
  targetGuru: number;
  targetBalita: number;
  targetBumilBusui: number;
  klasifikasiPorsi?: KlasifikasiPorsi;
  namaKelompok?: string;
}

export interface DemografiCounts {
  guru: number;
  siswaL: number;
  siswaP: number;
}

export function getMasterLembagaData(
  namaInstansi: string,
  groups: BeneficiaryGroup[],
  locations: BeneficiaryLocation[],
  locationId?: string,
  groupId?: string
): MasterLembagaData | null {
  const norm = (s: string) => (s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanName = norm(namaInstansi);

  const buildFromGroupLembaga = (
    g: BeneficiaryGroup,
    l: NonNullable<BeneficiaryGroup['lembagaList']>[number]
  ): MasterLembagaData => {
    const lName = norm(l.namaInstansi);
    const isCat3B =
      (l.kategoriLembaga || g.kategoriLembaga || '').includes('3B') ||
      lName.includes('posyandu') ||
      lName.includes('3b') ||
      cleanName.includes('posyandu') ||
      cleanName.includes('3b');
    const lBd = l.breakdownKelas || {};
    const lBumil = Number(lBd.bumil_w ?? lBd.bumil) || 0;
    const lBusui = Number(lBd.busui_w ?? lBd.busui) || 0;
    const lBaduta = (Number(lBd.balita511_l) || 0) + (Number(lBd.balita511_p) || 0) || Number(lBd.baduta) || 0;
    const lBalita = (Number(lBd.balita1259_l) || 0) + (Number(lBd.balita1259_p) || 0) || Number(lBd.balita) || 0;
    const lKader = (Number(lBd.kader_l) || 0) + (Number(lBd.kader_p) || 0) || Number(lBd.kader) || 0;

    const targetSiswa = isCat3B ? 0 : (Number(l.targetSiswa) || 0);
    const targetGuru = isCat3B
      ? (lKader || Number(l.targetKader) || Number(l.targetGuru) || 0)
      : (Number(l.targetGuru) || 0);
    const targetBalita = Number(l.targetBalita) || (lBaduta + lBalita) || 0;
    const targetBumilBusui = Number(l.targetBumilBusui) || (lBumil + lBusui) || 0;

    const totalMaster = isCat3B
      ? (targetBalita + targetBumilBusui + targetGuru)
      : (targetSiswa + targetGuru + targetBalita + targetBumilBusui || Number(l.total) || 0);

    return {
      targetMaster: totalMaster,
      kategoriLembaga: l.kategoriLembaga || g.kategoriLembaga,
      breakdownKelas:
        l.breakdownKelas && Object.keys(l.breakdownKelas).length > 0
          ? l.breakdownKelas
          : (cleanName.includes('temenggungan')
              ? { busui_w: 21, bumil_w: 30, balita511_l: 15, balita511_p: 18, balita1259_l: 17, balita1259_p: 18, kader_l: 0, kader_p: 0 }
              : {}),
      targetSiswa,
      targetGuru,
      targetBalita,
      targetBumilBusui,
      klasifikasiPorsi: l.klasifikasiPorsi || g.klasifikasiPorsi,
      namaKelompok: g.nama
    };
  };

  const buildFromLocation = (loc: BeneficiaryLocation): MasterLembagaData => {
    const locName = norm(loc.namaInstansi);
    const isLoc3B = (loc.kategoriLembaga || '').includes('3B') || locName.includes('posyandu') || locName.includes('3b');
    const kb = loc.kategoriBreakdown || {};
    const locBd = loc.breakdownKelas || kb.breakdownKelas || {};
    const locKader = (Number(locBd.kader_l) || 0) + (Number(locBd.kader_p) || 0) || Number(locBd.kader) || Number(kb.kader) || 0;
    const sumKb =
      (Number(kb.siswa) || 0) +
      (isLoc3B ? locKader : (Number(kb.guru) || 0)) +
      (Number(kb.balita) || 0) +
      (Number(kb.ibuHamil) || 0) +
      (Number(kb.ibuMenyusui) || 0);
    const totalMaster = sumKb > 0 ? sumKb : Number(loc.defaultJumlah) || 0;
    return {
      targetMaster: totalMaster,
      kategoriLembaga: loc.kategoriLembaga,
      breakdownKelas: locBd,
      targetSiswa: isLoc3B ? 0 : (Number(kb.siswa) || 0),
      targetGuru: isLoc3B ? locKader : (Number(kb.guru) || 0),
      targetBalita: Number(kb.balita) || 0,
      targetBumilBusui: (Number(kb.ibuHamil) || 0) + (Number(kb.ibuMenyusui) || 0),
      klasifikasiPorsi: loc.klasifikasiPorsi,
      namaKelompok: loc.groupNama
    };
  };

  // Pass 1: Strict match by locationId or exact normalized name inside groups
  if (groups && groups.length > 0) {
    for (const g of groups) {
      if (g.lembagaList && g.lembagaList.length > 0) {
        for (const l of g.lembagaList) {
          if (locationId && l.id && l.id === locationId) {
            return buildFromGroupLembaga(g, l);
          }
        }
      }
    }
    for (const g of groups) {
      if (g.lembagaList && g.lembagaList.length > 0) {
        for (const l of g.lembagaList) {
          if (cleanName && norm(l.namaInstansi) === cleanName && (!groupId || !g.id || g.id === groupId)) {
            return buildFromGroupLembaga(g, l);
          }
        }
      }
    }
    for (const g of groups) {
      if (g.lembagaList && g.lembagaList.length > 0) {
        for (const l of g.lembagaList) {
          if (cleanName && norm(l.namaInstansi) === cleanName) {
            return buildFromGroupLembaga(g, l);
          }
        }
      }
    }
  }

  // Pass 2: Strict match inside locations by locationId or exact normalized name
  if (locations && locations.length > 0) {
    if (locationId) {
      const byId = locations.find(loc => loc.id === locationId);
      if (byId) return buildFromLocation(byId);
    }
    const byExactName = locations.find(loc => cleanName && norm(loc.namaInstansi) === cleanName);
    if (byExactName) return buildFromLocation(byExactName);
  }

  // Pass 3: Safe substring fallback across groups then locations
  if (groups && groups.length > 0 && cleanName.length > 3) {
    for (const g of groups) {
      if (g.lembagaList && g.lembagaList.length > 0) {
        for (const l of g.lembagaList) {
          const lName = norm(l.namaInstansi);
          if (lName.length > 3 && (lName.includes(cleanName) || cleanName.includes(lName))) {
            return buildFromGroupLembaga(g, l);
          }
        }
      }
    }
  }

  if (locations && locations.length > 0 && cleanName.length > 3) {
    for (const loc of locations) {
      const locName = norm(loc.namaInstansi);
      if (locName.length > 3 && (locName.includes(cleanName) || cleanName.includes(locName))) {
        return buildFromLocation(loc);
      }
    }
  }

  // Fallback baseline for known regional SPPG Temenggungan institutions
  if (cleanName.includes('temenggungan') || cleanName.includes('posyandu')) {
    return {
      targetMaster: 119,
      kategoriLembaga: '3B (Balita, Ibu Hamil & Ibu Menyusui)' as KategoriLembaga,
      breakdownKelas: { busui_w: 21, bumil_w: 30, balita511_l: 15, balita511_p: 18, balita1259_l: 17, balita1259_p: 18, kader_l: 0, kader_p: 0 },
      targetSiswa: 0,
      targetGuru: 0,
      targetBalita: 68,
      targetBumilBusui: 51,
      klasifikasiPorsi: 'Bumil & Busui' as KlasifikasiPorsi,
      namaKelompok: '3B (Balita, Bumil & Busui)'
    };
  }
  if (cleanName.includes('smp') && (cleanName.includes('zainul') || cleanName.includes('genggong') || cleanName.includes('zaha'))) {
    return {
      targetMaster: 370,
      kategoriLembaga: 'SMP / MTs' as KategoriLembaga,
      breakdownKelas: { kelas7: 120, kelas8: 115, kelas9: 115 },
      targetSiswa: 350,
      targetGuru: 20,
      targetBalita: 0,
      targetBumilBusui: 0,
      klasifikasiPorsi: 'Porsi Besar' as KlasifikasiPorsi,
      namaKelompok: 'SMP / MTs'
    };
  }
  if (cleanName.includes('sd') && (cleanName.includes('zainul') || cleanName.includes('genggong'))) {
    return {
      targetMaster: 409,
      kategoriLembaga: 'SD / MI' as KategoriLembaga,
      breakdownKelas: { kelas1: 65, kelas2: 65, kelas3: 65, kelas4: 63, kelas5: 63, kelas6: 63 },
      targetSiswa: 384,
      targetGuru: 25,
      targetBalita: 0,
      targetBumilBusui: 0,
      klasifikasiPorsi: 'Porsi Kecil' as KlasifikasiPorsi,
      namaKelompok: 'SD / MI'
    };
  }
  if (cleanName.includes('ma') && cleanName.includes('hafshawaty')) {
    return {
      targetMaster: 243,
      kategoriLembaga: 'SMA / SMK / MA' as KategoriLembaga,
      breakdownKelas: { kelas10: 75, kelas11: 72, kelas12: 71 },
      targetSiswa: 218,
      targetGuru: 25,
      targetBalita: 0,
      targetBumilBusui: 0,
      klasifikasiPorsi: 'Porsi Besar' as KlasifikasiPorsi,
      namaKelompok: 'SMA / MA'
    };
  }

  return null;
}

export function getRecordDemografiCounts(
  item: DailyBeneficiaryRecord,
  allRecords: DailyBeneficiaryRecord[],
  groups: BeneficiaryGroup[] = [],
  locations: BeneficiaryLocation[] = []
): DemografiCounts {
  if (item.statusKbm === 'Libur Full' || item.catatan?.includes('Libur Full') || item.totalPenerima === 0) {
    return { guru: 0, siswaL: 0, siswaP: 0 };
  }

  const cleanInst = (item.namaInstansi || '').trim().toLowerCase();
  if (item.kategori === 'Guru / Staf' || cleanInst.includes('(guru)')) {
    const gVal = Number(item.totalPenerima) || Number(item.rincianSasaran?.guru) || 0;
    return { guru: gVal, siswaL: 0, siswaP: 0 };
  }

  const master = getMasterLembagaData(item.namaInstansi, groups, locations, item.locationId, item.groupId);
  const rawCat = item.kategoriLembaga || master?.kategoriLembaga || inferKategoriFromText(item.namaInstansi, 'SD / MI');
  const conf = getKategoriConfig(rawCat);
  const is3B =
    rawCat.includes('3B') ||
    conf.id.includes('3B') ||
    conf.targetCategory === '3B' ||
    (item.groupNama || '').includes('3B') ||
    cleanInst.includes('posyandu') ||
    cleanInst.includes('3b');

  const recBd: Record<string, any> = item.breakdownKelas || item.rincianSasaran?.breakdownKelas || {};
  const masterBd: Record<string, any> = master?.breakdownKelas || {};
  const hasGenderKeys = (obj: Record<string, any>) =>
    Object.keys(obj).some(
      (k) => (k.endsWith('_l') || k.endsWith('_p') || k.endsWith('_w')) && obj[k] !== undefined && obj[k] !== ''
    );

  let effectiveBd: Record<string, any> = recBd;
  if (item.statusKbm !== 'Libur Sebagian') {
    if (Object.keys(masterBd).length > 0 && (Object.keys(recBd).length === 0 || (!hasGenderKeys(recBd) && hasGenderKeys(masterBd)))) {
      effectiveBd = masterBd;
    } else if (Object.keys(recBd).length === 0) {
      effectiveBd = masterBd;
    }
  } else if (Object.keys(recBd).length === 0) {
    effectiveBd = masterBd;
  }

  if (is3B) {
    const b511L = Number(effectiveBd.balita511_l || 0);
    const b511P = Number(effectiveBd.balita511_p || 0);
    const b1259L = Number(effectiveBd.balita1259_l || 0);
    const b1259P = Number(effectiveBd.balita1259_p || 0);
    const busuiW = Number(effectiveBd.busui_w ?? effectiveBd.busui) || Number(item.rincianSasaran?.ibuMenyusui) || 0;
    const bumilW = Number(effectiveBd.bumil_w ?? effectiveBd.bumil) || Number(item.rincianSasaran?.ibuHamil) || 0;
    const kL = Number(effectiveBd.kader_l || 0);
    const kP = Number(effectiveBd.kader_p || 0);
    const kader = (kL + kP) || Number(effectiveBd.kader) || Number(item.rincianSasaran?.guru) || Number(master?.targetGuru) || 0;

    let siswaL = b511L + b1259L;
    let siswaP = b511P + b1259P + busuiW + bumilW;

    if (b511L + b511P + b1259L + b1259P === 0) {
      const legacyBalita = (Number(effectiveBd.baduta) || 0) + (Number(effectiveBd.balita) || 0) || Number(item.rincianSasaran?.balita) || Number(master?.targetBalita) || 0;
      if (legacyBalita > 0) {
        siswaL += Math.ceil(legacyBalita / 2);
        siswaP += Math.floor(legacyBalita / 2);
      }
    }

    return { guru: kader, siswaL, siswaP };
  }

  let siswaL = 0;
  let siswaP = 0;

  conf.classes.forEach((cls) => {
    const rawL = effectiveBd[`${cls.key}_l`];
    const rawP = effectiveBd[`${cls.key}_p`];
    if (rawL !== undefined || rawP !== undefined) {
      siswaL += Number(rawL) || 0;
      siswaP += Number(rawP) || 0;
    } else if (effectiveBd[cls.key]) {
      const totalCls = Number(effectiveBd[cls.key]) || 0;
      siswaL += Math.ceil(totalCls / 2);
      siswaP += Math.floor(totalCls / 2);
    }
  });

  if (siswaL === 0 && siswaP === 0 && Object.keys(effectiveBd).length > 0) {
    const seenBases = new Set<string>();
    Object.keys(effectiveBd).forEach((k) => {
      const base = k.replace(/_(l|p|w)$/, '');
      if (base === 'kader' || seenBases.has(base)) return;
      seenBases.add(base);
      const rawL = effectiveBd[`${base}_l`];
      const rawP = effectiveBd[`${base}_p`];
      if (rawL !== undefined || rawP !== undefined) {
        siswaL += Number(rawL) || 0;
        siswaP += Number(rawP) || 0;
      } else if (effectiveBd[base]) {
        const totalCls = Number(effectiveBd[base]) || 0;
        siswaL += Math.ceil(totalCls / 2);
        siswaP += Math.floor(totalCls / 2);
      }
    });
  }

  const baseNameNorm = cleanInst.replace(/\(guru\)/g, '').trim();
  const hasSeparateGuruRow = allRecords.some(
    (r) =>
      r.id !== item.id &&
      (r.kategori === 'Guru / Staf' || (r.namaInstansi || '').toLowerCase().includes('(guru)')) &&
      (r.namaInstansi || '').toLowerCase().replace(/\(guru\)/g, '').trim() === baseNameNorm
  );

  let guru = 0;
  if (!hasSeparateGuruRow) {
    if (item.rincianSasaran?.guru !== undefined && (Number(item.rincianSasaran.guru) > 0 || item.statusKbm === 'Libur Sebagian')) {
      guru = Number(item.rincianSasaran.guru) || 0;
    } else if (master?.targetGuru !== undefined && Number(master.targetGuru) > 0 && item.totalPenerima >= Number(master.targetGuru)) {
      guru = Number(master.targetGuru) || 0;
    } else {
      guru = Number(item.rincianSasaran?.guru) || 0;
    }
  }

  if (siswaL === 0 && siswaP === 0) {
    const fallbackSiswa =
      item.statusKbm !== 'Libur Sebagian' && master?.targetSiswa && item.rincianSasaran?.siswa === undefined
        ? Number(master.targetSiswa)
        : Number(item.rincianSasaran?.siswa) || Math.max(0, (Number(item.totalPenerima) || 0) - guru);
    if (fallbackSiswa > 0) {
      siswaL = Math.ceil(fallbackSiswa / 2);
      siswaP = Math.floor(fallbackSiswa / 2);
    }
  }

  return { guru, siswaL, siswaP };
}
