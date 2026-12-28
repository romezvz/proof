import { DOCUMENT } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { LanguageService } from './core/language.service';
import { OpeningService } from './core/opening.service';
import { EditorStore } from './editor/editor.store';
import { ArtworkCanvas } from './ui/artwork-canvas';
import { EditorControls } from './ui/editor-controls';
import { ExportBar } from './ui/export-bar';
import { Opening } from './ui/opening';
import { SiteFooter } from './ui/site-footer';
import { SiteHeader } from './ui/site-header';

/**
 * The editor: one DOM for every layout, always one viewport high. The artwork is the protagonist,
 * on a plain card; under it (beside it on desktop and on phones held sideways, the `split`
 * variant) go the tabs, one group of controls and Export. The card takes the height the controls
 * leave free; when they still do not fit, only the controls scroll.
 */
@Component({
  selector: 'app-root',
  imports: [Opening, SiteFooter, SiteHeader, ArtworkCanvas, EditorControls, ExportBar],
  host: {
    class: 'h-[100dvh] flex flex-col overflow-hidden bg-light-surface dark:bg-dark-surface',
  },
  template: `
    @let t = i18n.t();
    <app-site-header />

    <main
      class="flex-1 min-h-0 w-full max-w-[608px] mx-auto flex flex-col gap-lg px-[clamp(16px,20vw_-_48px,24px)] pb-[max(16px,env(safe-area-inset-bottom))] foot:pb-sm low:pb-0 split:max-w-[1216px] split:flex-row split:items-center split:gap-xl split:md:px-2xl lg:gap-3xl lg:px-2xl lg:pb-3xl lg:foot:pb-lg"
    >
      <section
        [attr.aria-label]="t.livePreview"
        class="flex-1 basis-0 min-h-[150px] max-lg:[@media(max-height:600px)]:min-h-[112px] max-h-[min(400px,100vw_-_48px)] md:max-h-[400px] mt-auto split:mt-0 split:h-full split:min-w-0 lg:max-h-[clamp(500px,66dvh,680px)] rounded-lg overflow-hidden transition-colors duration-state-change ease-state-change"
        [class]="
          store.onDark()
            ? 'bg-light-on-surface dark:bg-dark-surface-secondary'
            : 'bg-off-white dark:bg-bone'
        "
      >
        <app-artwork-canvas class="h-full w-full" [fit]="true" />
      </section>

      <div
        class="[--edge:clamp(16px,20vw_-_48px,24px)] split:[--edge:4px] md:[--edge:4px] min-h-0 mb-auto flex flex-col split:mb-0 split:h-full split:w-[320px] split:shrink-0 lg:w-[400px] lg:max-h-[clamp(500px,66dvh,680px)]"
      >
        <app-editor-controls />
        <!-- The line for its messages is always there, so the artwork never moves on export. -->
        <app-export-bar
          class="shrink-0 pt-lg low:pt-sm lg:pt-xl [&>[role=status]]:min-h-[16px] [&>[role=status]]:mb-sm"
        />
      </div>
    </main>
    <app-site-footer />
    @if (opening.playing()) {
      <app-opening />
    }
  `,
})
export class App {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(EditorStore);
  protected readonly opening = inject(OpeningService);

  constructor() {
    const document = inject(DOCUMENT);
    effect(() => (document.title = `PROOF — ${this.i18n.t().landing.cta}`));
  }
}
