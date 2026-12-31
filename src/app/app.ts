import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { LanguageService } from './core/language.service';
import { OpeningService } from './core/opening.service';
import { EditorDock } from './ui/editor-dock';
import { Opening } from './ui/opening';
import { SiteFooter } from './ui/site-footer';
import { SiteHeader } from './ui/site-header';
import { TemplateCarousel } from './ui/template-carousel';

/**
 * The editor: one DOM for every layout, always one viewport high. On phones the artwork takes all the
 * height the dock leaves free; from 700 px it is a square, as in the landing. Under it, the dock with the data, the colours
 * and Export.
 */
@Component({
  selector: 'app-root',
  imports: [Opening, SiteFooter, SiteHeader, TemplateCarousel, EditorDock],
  host: {
    class: 'h-[100dvh] flex flex-col overflow-hidden bg-light-surface dark:bg-dark-surface',
    '[class.is-typing]': 'typing() !== null',
    // Small phones: the field goes in one line and the header leaves.
    '[class.is-tight]': '(typing() ?? 999) < 420',
    '[style.height.px]': 'typing()',
  },
  template: `
    <app-site-header />
    <main
      class="flex-1 min-h-0 w-full flex flex-col justify-center px-[clamp(16px,20vw_-_48px,24px)] pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      <app-template-carousel />
      <app-editor-dock />
    </main>
    <app-site-footer />
    @if (opening.playing()) {
      <app-opening />
    }
  `,
})
export class App {
  protected readonly i18n = inject(LanguageService);
  protected readonly opening = inject(OpeningService);

  /**
   * Height left by the keyboard of a phone while a value is typed; null the rest of the time. Only the
   * artwork, the field and the data stay on screen then (.is-typing in styles.css).
   */
  protected readonly typing = signal<number | null>(null);

  constructor() {
    const document = inject(DOCUMENT);
    effect(() => (document.title = `PROOF — ${this.i18n.t().landing.cta}`));
    this.watchKeyboard(document);
  }

  private watchKeyboard(document: Document): void {
    const view = window.visualViewport;
    if (!view) return;
    let full = { width: window.innerWidth, height: view.height };
    const resize = () => {
      // Zoomed in with two fingers: not a keyboard.
      if (view.scale > 1.01) return;
      const { height } = view;
      const field = document.activeElement?.matches('#editor-panel input:not([type="range"])');
      if (!field || window.innerWidth !== full.width) full = { width: window.innerWidth, height };
      const typing = !!field && height < full.height - 140;
      this.typing.set(typing ? height : null);
      // iPhones push the page up to show the field: here it is already in sight.
      if (typing) window.scrollTo(0, 0);
    };
    view.addEventListener('resize', resize);
    inject(DestroyRef).onDestroy(() => view.removeEventListener('resize', resize));
  }
}
