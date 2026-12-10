import { StockMovement } from '../types';

export interface GroupedOutboundMovement {
  groupKey: string;
  namaBarang: string;
  kodeBarang: string;
  satuan: string;
  tanggal: string;
  oldestTanggal: string;
  totalJumlah: number;
  hargaSatuan: number;
  isAveragePrice: boolean;
  totalNilai: number;
  sisaStock: number | string;
  petugas: string;
  referensiNota: string;
  keterangan: string;
  items: StockMovement[];
}

const roundQty = (val: number): number => Math.round(val * 1000) / 1000;

export const normalizeOutboundItemKey = (namaBarang?: string, fallback?: string): string => {
  const base = String(namaBarang || fallback || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return base || String(fallback || 'unknown');
};

export function groupOutboundMovements(
  movements: StockMovement[],
  options: {
    getSatuan: (m: StockMovement) => string;
    getSisaStock: (m: StockMovement) => number | string;
    getUnitPrice?: (m: StockMovement) => number;
  }
): GroupedOutboundMovement[] {
  const { getSatuan, getSisaStock, getUnitPrice = (m) => Number(m.hargaSatuan) || 0 } = options;

  const map = new Map<string, StockMovement[]>();
  const orderedKeys: string[] = [];

  for (const m of movements) {
    const key = normalizeOutboundItemKey(m.namaBarang, m.kodeBarang || m.id);
    if (!map.has(key)) {
      map.set(key, []);
      orderedKeys.push(key);
    }
    map.get(key)!.push(m);
  }

  return orderedKeys.map((key) => {
    const items = [...(map.get(key) || [])].sort((a, b) =>
      (b.tanggal || '').localeCompare(a.tanggal || '')
    );
    const latest = items[0];
    const oldest = items[items.length - 1];

    const totalJumlah = roundQty(
      items.reduce((sum, item) => sum + (Number(item.jumlah) || 0), 0)
    );

    const totalNilai = items.reduce((sum, item) => {
      const unitPrice = getUnitPrice(item);
      const qty = Number(item.jumlah) || 0;
      const lineTotal = Number(item.totalHarga) || qty * unitPrice;
      return sum + lineTotal;
    }, 0);

    const uniquePrices = Array.from(
      new Set(items.map((item) => getUnitPrice(item)))
    );
    const isAveragePrice = uniquePrices.length > 1;
    const hargaSatuan = isAveragePrice
      ? totalJumlah > 0
        ? Math.round(totalNilai / totalJumlah)
        : getUnitPrice(latest)
      : uniquePrices[0] ?? 0;

    // Preserve unique Kode Barang, Satuan, Petugas, Ref Nota, Keterangan
    const kodeList = Array.from(
      new Set(items.map((i) => String(i.kodeBarang || '').trim()).filter(Boolean))
    );
    const satuanList = Array.from(
      new Set(items.map((i) => String(getSatuan(i) || '').trim()).filter(Boolean))
    );
    const petugasList = Array.from(
      new Set(items.map((i) => String(i.petugas || '').trim()).filter(Boolean))
    );
    const notaList = Array.from(
      new Set(items.map((i) => String(i.referensiNota || '').trim()).filter(Boolean))
    );
    const ketList = Array.from(
      new Set(items.map((i) => String(i.keterangan || '').trim()).filter(Boolean))
    );

    // Remaining stock: take newest movement per distinct barangId/kodeBarang and sum if multiple IDs exist
    const latestByBarang = new Map<string, StockMovement>();
    for (const item of items) {
      const bid = item.barangId || item.kodeBarang || item.id;
      if (!latestByBarang.has(bid)) {
        latestByBarang.set(bid, item);
      }
    }

    let hasNumericStock = false;
    let sumStock = 0;
    for (const item of latestByBarang.values()) {
      const raw = getSisaStock(item);
      if (raw !== '-' && raw !== '' && raw !== null && raw !== undefined) {
        const num = Number(raw);
        if (Number.isFinite(num)) {
          hasNumericStock = true;
          sumStock += num;
        }
      }
    }

    return {
      groupKey: key,
      namaBarang: String(latest.namaBarang || '').trim(),
      kodeBarang: kodeList.join(', '),
      satuan: satuanList.join(' / ') || 'Pcs',
      tanggal: latest.tanggal || '',
      oldestTanggal: oldest.tanggal || '',
      totalJumlah,
      hargaSatuan,
      isAveragePrice,
      totalNilai,
      sisaStock: hasNumericStock ? roundQty(sumStock) : '-',
      petugas: petugasList.join(', ') || 'Admin',
      referensiNota: notaList.join(', '),
      keterangan: ketList.join(' • '),
      items
    };
  });
}
