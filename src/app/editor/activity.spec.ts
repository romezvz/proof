import { describe, expect, it } from 'vitest';
import {
  artDistance,
  customDayLabel,
  formatDistance,
  formatDuration,
  localizeDistance,
  maskDistance,
  maskTime,
  paceSeconds,
  parseDistance,
  parsePace,
  parseTime,
  timeAtPace,
} from './activity';

describe('activity', () => {
  it('adds the decimal separator to a distance typed as digits', () => {
    const typed = ['', '5', '10', '525', '1050', '10050', '42195', '210975'];
    expect(typed.map((text) => maskDistance(text, 'es'))).toEqual([
      '',
      '5',
      '10',
      '5,25',
      '10,50',
      '100,50',
      '42,195',
      '21,0975',
    ]);
    expect(maskDistance('1050', 'en')).toBe('10.50');
  });

  it('computes the handoff example: 10 km in 51:43 is 5:10/km', () => {
    expect(formatDuration(paceSeconds(parseDistance('10')!, parseTime('51:43')!))).toBe('5:10');
  });

  it('accepts both decimal separators and rejects the rest', () => {
    expect(parseDistance('10,5')).toBe(10.5);
    expect(parseDistance('10.50')).toBe(10.5);
    expect(parseDistance('0')).toBeNull();
    expect(parseDistance('1,000.5')).toBeNull();
    expect(parseDistance('10.12345')).toBeNull();
    expect(parseDistance('0.001')).toBeNull();
    expect(parseDistance('abc')).toBeNull();
  });

  it('accepts the official marathon and half marathon distances', () => {
    expect(parseDistance('42,195')).toBe(42.195);
    expect(parseDistance('21.0975')).toBe(21.0975);
    expect(artDistance(42.195)).toBe('42.20');
    expect(localizeDistance('42.195', 'es')).toBe('42,195');
  });

  it('adds the colons to a time typed as digits', () => {
    const typed = ['5', '55', '553', '5530', '14530', '1234567'];
    expect(typed.map(maskTime)).toEqual(['5', '55', '5:53', '55:30', '1:45:30', '12:34:56']);
  });

  it('formats distance with the language separator', () => {
    expect(formatDistance(10, 'en')).toBe('10.00');
    expect(formatDistance(10, 'es')).toBe('10,00');
    expect(formatDistance(10, 'ca')).toBe('10,00');
  });

  it('writes artwork numbers alike in every language: decimal point, no grouping', () => {
    expect(artDistance(10)).toBe('10.00');
    expect(artDistance(21.0975)).toBe('21.10');
  });

  it('parses m:ss and h:mm:ss', () => {
    expect(parseTime('51:43')).toBe(3103);
    expect(parseTime('75:00')).toBe(4500);
    expect(parseTime('1:02:05')).toBe(3725);
    expect(parseTime('51:60')).toBeNull();
    expect(parseTime('0:00')).toBeNull();
    expect(parseTime('51')).toBeNull();
  });

  it('reads a pace with a colon or as the artwork writes it', () => {
    expect(['5:30', '5’30”', "5'30"].map(parsePace)).toEqual([330, 330, 330]);
    expect(['5', '5:75', ''].map(parsePace)).toEqual([null, null, null]);
  });

  it('works the time out from the distance and the pace', () => {
    expect(formatDuration(timeAtPace(10, 330))).toBe('55:00');
    expect(formatDuration(timeAtPace(21.0975, 300))).toBe('1:45:29');
    expect(formatDuration(timeAtPace(42.195, 341))).toBe('3:59:48');
  });

  it('formats long durations with hours', () => {
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('writes a custom day text as a headline, keeping every letter', () => {
    expect(customDayLabel('  Cursa   de la Mercè ', 'ca')).toBe('CURSA DE LA MERCÈ');
    expect(customDayLabel('Maratón de Sevilla', 'es')).toBe('MARATÓN DE SEVILLA');
    expect(customDayLabel('   ', 'en')).toBeNull();
  });
});
