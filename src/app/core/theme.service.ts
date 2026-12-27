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

  constructor() {
    // The landing and the editor are separate pages: Back may restore one frozen, before a change made in the other.
    this.document.defaultView?.addEventListener('pageshow', (event) => {
      if (event.persisted) this.apply(this.savedDark());
    });
  }

  toggle(): void {
    const dark = !this.dark();
    this.apply(dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page view only.
    }
  }

  private savedDark(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'dark';
    } catch {
      return this.dark();
    }
  }

  private apply(dark: boolean): void {
    this.dark.set(dark);
    this.root.classList.toggle('dark', dark);
    this.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light);
  }
}
