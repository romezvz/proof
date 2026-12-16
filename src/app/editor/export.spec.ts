import { describe, expect, it } from 'vitest';
import { fileName } from './export';

describe('fileName', () => {
  it('includes the local date and time of the export', () => {
    expect(fileName(new Date(2026, 11, 9, 7, 5, 3))).toBe('proof-2026-12-09-070503.png');
  });

  it('differs between two saves a second apart', () => {
    expect(fileName(new Date(2026, 0, 1, 23, 59, 58))).not.toBe(
      fileName(new Date(2026, 0, 1, 23, 59, 59)),
    );
  });
});
