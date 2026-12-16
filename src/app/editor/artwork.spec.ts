import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../core/i18n';
import {
  DEFAULT_TEMPLATE,
  TEMPLATES,
  describeArtwork,
  templateInfo,
  templateThumb,
} from './artwork';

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

  it('names every template in every language, each section numbered from 01', () => {
    for (const dict of Object.values(DICTIONARIES))
      for (const t of TEMPLATES) expect(dict.templates[t.id]).toMatch(/^(0\d|O\d) \S/);
    expect(
      TEMPLATES.filter((t) => t.group === 'square').map((t) => DICTIONARIES.es.templates[t.id]),
    ).toEqual(['01 Suizo ancho', '02 Tiempo y ritmo', '03 Rejilla de esquinas']);
  });

  it('uses the reference file names as stable ids for the local thumbnails', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    expect(templateThumb('04-horizontal-timing-bar')).toBe(
      '/templates/04-horizontal-timing-bar.webp',
    );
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
      elev: null,
      kcal: '938',
      maxAlt: null,
      labels: {
        run: 'CÓRRER',
        workout: 'SESSIÓ',
        distance: 'DISTÀNCIA',
        time: 'TEMPS',
        pace: 'RITME',
        elevation: 'DESNIVELL',
        maxAltitude: 'ALTITUD MÀX.',
        kcal: 'KCAL',
      },
    });
    expect(text).toBe('DIMECRES · 10.00 KM · TEMPS 51:43 · RITME 5:10 /KM · 938 KCAL');
  });
});
