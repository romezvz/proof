import { describe, expect, it } from 'vitest';
import { DICTIONARIES, WEEKDAYS } from '../core/i18n';
import { exampleArt } from './example';

describe('exampleArt', () => {
  it('speaks the language of the app', () => {
    for (const lang of ['en', 'es', 'ca'] as const) {
      const art = exampleArt('o1-day-block', 1, lang, DICTIONARIES[lang].art);
      expect(art.day).toBe(WEEKDAYS[lang][1].toLocaleUpperCase(lang));
      expect(art.labels).toBe(DICTIONARIES[lang].art);
      expect([art.distance, art.time, art.pace]).toEqual(['10.00', '51:43', '5:10']);
    }
  });
});
