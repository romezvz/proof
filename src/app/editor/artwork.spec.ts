import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../core/i18n';
import { DEFAULT_TEMPLATE, TEMPLATES, describeArtwork, templateInfo } from './artwork';

describe('template catalogue', () => {
  it('has 3 originals, 3 horizontal and 3 square templates, in that order', () => {
    expect(TEMPLATES).toHaveLength(9);
    const count = (g: string) => TEMPLATES.filter((t) => t.group === g).length;
    expect([count('originals'), count('horizontal'), count('square')]).toEqual([3, 3, 3]);
    expect([...new Set(TEMPLATES.map((t) => t.group))]).toEqual([
      'originals',
      'horizontal',
      'square',
    ]);
    expect(TEMPLATES.filter((t) => t.group === 'originals').map((t) => t.id)).toEqual([
      'o1-day-block',
      'o2-triple-headline',
      'o3-distance-block',
    ]);
    expect(templateInfo('04-day-banner').group).toBe('horizontal');
  });

  it('starts on O1 Day Block', () => {
    expect(DEFAULT_TEMPLATE).toBe('o1-day-block');
    expect(templateInfo(DEFAULT_TEMPLATE).group).toBe('originals');
  });

  it('names every template in every language, without repeating a name', () => {
    for (const dict of Object.values(DICTIONARIES)) {
      const names = TEMPLATES.map((t) => dict.templates[t.id]);
      expect(names.every(Boolean)).toBe(true);
      expect(new Set(names).size).toBe(TEMPLATES.length);
    }
  });

  it('has no repeated ids', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });
});

describe('describeArtwork', () => {
  it('lists only the visible values, localized', () => {
    const text = describeArtwork({
      template: '01-swiss-wide',
      day: 'DIMECRES',
      distance: '10.00',
      time: '51:43',
      pace: '5:10',
      elev: '98',
      labels: {
        run: 'CÓRRER',
        workout: 'SESSIÓ',
        distance: 'DISTÀNCIA',
        time: 'TEMPS',
        pace: 'RITME',
        elevation: 'DESNIVELL',
      },
    });
    expect(text).toBe('DIMECRES · 10.00 KM · TEMPS 51:43 · RITME 5:10 /KM · DESNIVELL 98 M');
  });
});
