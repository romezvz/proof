import { Lang } from '../core/i18n';

/** Pure parsing, validation and formatting of the activity values. */

export type FieldError = 'distance' | 'time' | 'integer' | null;

const MAX_DISTANCE_KM = 999.99;
const MAX_INTEGER = 99999;

/**
 * Distance in km. Both "." and "," are accepted as the decimal separator in every language
 * (a phone keypad shows the device's separator, not the page's). Up to 2 decimals, no grouping.
 */
export function parseDistance(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(clean)) return null;
  const value = Number(clean.replace(',', '.'));
  return value > 0 && value <= MAX_DISTANCE_KM ? value : null;
}

/** Time as m:ss / mm:ss (minutes may exceed 59) or h:mm:ss. Returns total seconds. */
export function parseTime(text: string): number | null {
  const clean = text.trim();
  let match = /^(\d{1,3}):([0-5]\d)$/.exec(clean);
  if (match) {
    const total = Number(match[1]) * 60 + Number(match[2]);
    return total > 0 ? total : null;
  }
  match = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(clean);
  if (match) {
    const total = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    return total > 0 ? total : null;
  }
  return null;
}

/** Optional whole number (elevation, calories). Empty means "no value". */
export function parseInteger(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,5}$/.test(clean)) return null;
  const value = Number(clean);
  return value <= MAX_INTEGER ? value : null;
}

/** Seconds per km, rounded to the second. */
export function paceSeconds(distanceKm: number, totalSeconds: number): number {
  return Math.round(totalSeconds / distanceKm);
}

/** 310 → "5:10"; 3725 → "1:02:05". */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export function formatDistance(km: number, lang: Lang): string {
  return new Intl.NumberFormat(lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(km);
}

/**
 * Artwork numbers are the same in every language: decimal point and no thousands separator
 * (10.00, 1234), so a comma never hangs below the line and every design looks alike.
 * The distance field keeps the separator of the interface language.
 */
export function artDistance(km: number): string {
  return km.toFixed(2);
}

export function artInteger(value: number): string {
  return String(Math.round(value));
}

/** Error for a field's current text; empty optional fields are valid. */
export function distanceError(text: string): FieldError {
  return parseDistance(text) === null ? 'distance' : null;
}

export function timeError(text: string): FieldError {
  return parseTime(text) === null ? 'time' : null;
}

export function integerError(text: string): FieldError {
  return text.trim() === '' || parseInteger(text) !== null ? null : 'integer';
}

/** Custom text for the day slot: trimmed, single spaces, upper case; empty leaves the slot empty. */
export function customDayLabel(text: string, lang: Lang): string | null {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean ? clean.toLocaleUpperCase(lang) : null;
}
