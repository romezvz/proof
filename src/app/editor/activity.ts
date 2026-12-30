import { Lang } from '../core/i18n';

/** Pure parsing, validation and formatting of the activity values. */

export type FieldError = 'distance' | 'time' | 'pace' | null;

const MAX_DISTANCE_KM = 999.99;

/**
 * Distance in km. Both "." and "," are accepted as the decimal separator in every language
 * (a phone keypad shows the device's separator, not the page's). Up to 4 decimals (42.195 and 21.0975 are the
 * official distances), no grouping; the artwork shows 2.
 */
export function parseDistance(text: string): number | null {
  const clean = text.trim();
  if (!/^\d{1,3}([.,]\d{1,4})?$/.test(clean)) return null;
  const value = Number(clean.replace(',', '.'));
  return value >= 0.005 && value <= MAX_DISTANCE_KM ? value : null;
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

/** Pace per km as m:ss, also written as in the artwork: 5’30”. Returns seconds. */
export function parsePace(text: string): number | null {
  return parseTime(text.replace(/['’]/, ':').replace(/["”]$/, ''));
}

/**
 * Colons for a time typed as plain digits, filled from the right: 5500 → 55:00, 14530 → 1:45:30.
 * Phone number pads have no colon key.
 */
export function maskTime(text: string): string {
  return text
    .replace(/\D/g, '')
    .slice(0, 6)
    .replace(/\B(?=(\d{2})+$)/g, ':');
}

/** The official distances, whose three or four decimals are typed as one number too. */
const OFFICIAL: Record<string, number> = { '42195': 2, '21097': 2, '210975': 2 };

/**
 * Decimal separator for a distance typed as plain digits: up to two are whole kilometres and from
 * three the last two are the decimals. 10 → 10, 1050 → 10,50, 42195 → 42,195.
 */
export function maskDistance(text: string, lang: Lang): string {
  const digits = text.replace(/\D/g, '').slice(0, 6);
  if (digits.length < 3) return digits;
  const at = OFFICIAL[digits] ?? digits.slice(0, 5).length - 2;
  const kept = OFFICIAL[digits] ? digits : digits.slice(0, 5);
  return kept.slice(0, at) + (lang === 'en' ? '.' : ',') + kept.slice(at);
}

/** The same distance with the decimal separator of the language. */
export function localizeDistance(text: string, lang: Lang): string {
  return text.replace(/[.,]/, lang === 'en' ? '.' : ',');
}

/** Seconds per km, rounded to the second. */
export function paceSeconds(distanceKm: number, totalSeconds: number): number {
  return Math.round(totalSeconds / distanceKm);
}

/** Total seconds of a distance run at a pace, rounded to the second. */
export function timeAtPace(distanceKm: number, pace: number): number {
  return Math.max(1, Math.round(distanceKm * pace));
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
  // Rounded first: 42.195 is a hair below in binary.
  return (Math.round(km * 100 + 1e-6) / 100).toFixed(2);
}

/** Error for a field's current text; empty optional fields are valid. */
export function distanceError(text: string): FieldError {
  return parseDistance(text) === null ? 'distance' : null;
}

export function timeError(text: string): FieldError {
  return parseTime(text) === null ? 'time' : null;
}

export function paceError(text: string): FieldError {
  return parsePace(text) === null ? 'pace' : null;
}

/** Custom text for the day slot: trimmed, single spaces, upper case; empty leaves the slot empty. */
export function customDayLabel(text: string, lang: Lang): string | null {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean ? clean.toLocaleUpperCase(lang) : null;
}
