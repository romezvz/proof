import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { DICTIONARIES, Lang } from './i18n';

/** localStorage key, also read by the inline script in index.html. */
const STORAGE_KEY = 'proof-lang';

/**
 * Interface language. Spanish by default (Jose, 2026-12-27); an explicit choice is saved and restored on later
 * visits. Changing it never reloads the page, so the editor keeps its data.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);

  readonly lang = signal<Lang>(this.saved());
  readonly t = computed(() => DICTIONARIES[this.lang()]);

  constructor() {
    effect(() => this.document.documentElement.setAttribute('lang', this.lang()));
    // The landing and the editor are separate pages: Back may restore one frozen, before a change made in the other.
    this.document.defaultView?.addEventListener('pageshow', (event) => {
      if (event.persisted) this.lang.set(this.saved());
    });
  }

  set(lang: Lang): void {
    this.lang.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page view only.
    }
  }

  private saved(): Lang {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      if (value === 'en' || value === 'es' || value === 'ca') return value;
    } catch {
      // Storage unavailable: default applies.
    }
    return 'es';
  }
}
