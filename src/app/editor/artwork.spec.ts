import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../core/i18n';
import { DEFAULT_TEMPLATE, TEMPLATES, describeArtwork } from './artwork';

describe('template catalogue', () => {
  it('keeps the order chosen for the picker', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual([
      'headline-pace',
      '01-swiss-wide',
      'speed',
      'o1-day-block',
      'o3-distance-block',
      '04-horizontal-timing-bar',
      'echo',
      'stamp',
      'bib',
      'handwritten',
      'track',
      'editorial',
      'plates',
      'split',
      'bend',
    ]);
  });

  it('starts on the first of the list, Triple Headline', () => {
    expect(DEFAULT_TEMPLATE).toBe('headline-pace');
    expect(TEMPLATES[0].id).toBe(DEFAULT_TEMPLATE);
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
      labels: DICTIONARIES.ca.art,
    });
    expect(text).toBe('DIMECRES · 10.00 KM · TEMPS 51:43 · RITME 5:10 /KM');
  });
});
