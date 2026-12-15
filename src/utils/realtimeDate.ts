import { useEffect, useState } from 'react';

export const WIB_TIMEZONE = 'Asia/Jakarta';

interface JakartaDateParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
}

function getJakartaParts(date: Date = new Date()): JakartaDateParts {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: WIB_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(safeDate);
    const map: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        map[part.type] = part.value;
      }
    }
    const hour = map.hour === '24' ? '00' : (map.hour || '00');
    return {
      year: map.year || String(safeDate.getFullYear()),
      month: map.month || String(safeDate.getMonth() + 1).padStart(2, '0'),
      day: map.day || String(safeDate.getDate()).padStart(2, '0'),
      hour,
      minute: map.minute || String(safeDate.getMinutes()).padStart(2, '0'),
      second: map.second || String(safeDate.getSeconds()).padStart(2, '0'),
    };
  } catch {
    return {
      year: String(safeDate.getFullYear()),
      month: String(safeDate.getMonth() + 1).padStart(2, '0'),
      day: String(safeDate.getDate()).padStart(2, '0'),
      hour: String(safeDate.getHours()).padStart(2, '0'),
      minute: String(safeDate.getMinutes()).padStart(2, '0'),
      second: String(safeDate.getSeconds()).padStart(2, '0'),
    };
  }
}

/**
 * Mengembalikan string tanggal format input HTML (`YYYY-MM-DD`)
 * berdasarkan zona waktu WIB (`Asia/Jakarta`) / lokal tanpa pergeseran UTC `.toISOString()`.
 */
export function getLocalDateInputValue(date: Date = new Date()): string {
  const { year, month, day } = getJakartaParts(date);
  return `${year}-${month}-${day}`;
}

/**
 * Mengembalikan tanggal awal bulan berjalan (`YYYY-MM-01`) dalam WIB.
 */
export function getRealtimeMonthStartInputValue(date: Date = new Date()): string {
  const { year, month } = getJakartaParts(date);
  return `${year}-${month}-01`;
}

/**
 * Mengembalikan tanggal akhir bulan berjalan (`YYYY-MM-DD`) dalam WIB.
 */
export function getRealtimeMonthEndInputValue(date: Date = new Date()): string {
  const { year, month } = getJakartaParts(date);
  const y = Number(year);
  const m = Number(month);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
}

/**
 * Mengembalikan nilai `YYYY-MM-DDTHH:mm` untuk input `datetime-local` dalam zona waktu WIB.
 */
export function getRealtimeDateTimeInputWib(date: Date = new Date()): string {
  const { year, month, day, hour, minute } = getJakartaParts(date);
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Menggeser tanggal string `YYYY-MM-DD` sebanyak `deltaDays` hari secara murni di kalender UTC
 * sehingga tidak pernah meleset akibat DST atau offset zona waktu lokal.
 */
export function shiftDateInputValue(ymd: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((ymd || '').trim());
  if (!match) {
    const base = getLocalDateInputValue();
    return shiftDateInputValue(base, deltaDays);
  }
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const shifted = new Date(Date.UTC(y, m, d + deltaDays));
  const sy = shifted.getUTCFullYear();
  const sm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const sd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${sy}-${sm}-${sd}`;
}

/**
 * Memformat hari, tanggal, bulan, dan tahun berbahasa Indonesia (`Asia/Jakarta`).
 * Contoh: "Selasa, 15 Desember 2026"
 */
export function formatRealtimeDateId(date: Date = new Date()): string {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(safeDate);
}

/**
 * Memformat tanggal ringkas berbahasa Indonesia (`Asia/Jakarta`), misal "15 Des 2026".
 */
export function formatRealtimeDateShortId(date: Date = new Date()): string {
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(safeDate);
}

/**
 * Memformat string `YYYY-MM-DD` ke format tanggal Indonesia secara aman tanpa pergeseran hari UTC.
 */
export function formatDateInputIndo(
  ymd: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((ymd || '').trim());
  if (!match) return ymd || '-';
  const safeNoonUtc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: WIB_TIMEZONE,
    ...options,
  }).format(safeNoonUtc);
}

/**
 * Memformat jam real-time (`HH:mm WIB` atau `HH:mm:ss WIB`, zona waktu `Asia/Jakarta`).
 */
export function formatRealtimeTimeWib(date: Date = new Date(), withSeconds = false): string {
  const { hour, minute, second } = getJakartaParts(date);
  return withSeconds ? `${hour}:${minute}:${second} WIB` : `${hour}:${minute} WIB`;
}

/**
 * Ringkasan tanggal + jam real-time WIB untuk header / indikator modul.
 * Contoh: "Selasa, 15 Desember 2026 • 18:35 WIB"
 */
export function getRealtimeTimestampWib(date: Date = new Date(), withSeconds = false): string {
  return `${formatRealtimeDateId(date)} • ${formatRealtimeTimeWib(date, withSeconds)}`;
}

/**
 * Mengembalikan angka tahun saat ini (WIB) dalam string, misal "2026".
 */
export function getRealtimeYearString(date: Date = new Date()): string {
  return getJakartaParts(date).year;
}

/**
 * Mengembalikan string bulan saat ini (`YYYY-MM`) dalam WIB.
 */
export function getRealtimeMonthString(date: Date = new Date()): string {
  const { year, month } = getJakartaParts(date);
  return `${year}-${month}`;
}

export interface RealtimeClockState {
  now: Date;
  todayInput: string;
  dateId: string;
  shortDateId: string;
  timeWib: string;
  timestampWib: string;
}

/**
 * Hook React untuk waktu real-time WIB yang langsung diperbarui setiap:
 * 1) `triggerKey` (rute / tab / menu aktif) berubah,
 * 2) tab browser kembali fokus (`visibilitychange` / `focus`),
 * 3) interval berkala (default 30 detik).
 */
export function useRealtimeClock(triggerKey?: string | number | boolean, intervalMs = 30000): RealtimeClockState {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    setNow(new Date());
  }, [triggerKey]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, intervalMs);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intervalMs]);

  return {
    now,
    todayInput: getLocalDateInputValue(now),
    dateId: formatRealtimeDateId(now),
    shortDateId: formatRealtimeDateShortId(now),
    timeWib: formatRealtimeTimeWib(now),
    timestampWib: getRealtimeTimestampWib(now),
  };
}
