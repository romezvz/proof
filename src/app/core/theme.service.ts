import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

const STORAGE_KEY = 'proof-theme';

/** Browser UI colour per theme (`light-surface` / `dark-surface`). */
const THEME_COLOR = { light: '#FFFFFF', dark: '#121212' };

/**
 * Light/dark mode via the `dark` class on <html> (Tailwind `darkMode: 'class'`).
 * Light by default, as in ROMEZVZ; the inline script in index.html applies a saved choice
 * before first paint. This service reads that state and saves explicit changes.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly root = this.document.documentElement;

  readonly dark = signal(this.root.classList.contains('dark'));

  toggle(): void {
    const dark = !this.dark();
    this.dark.set(dark);
    this.root.classList.toggle('dark', dark);
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page view only.
    }
  }
}
