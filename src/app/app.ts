import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { LanguageService } from './core/language.service';
import { EditorStore } from './editor/editor.store';
import { describeArtwork } from './editor/artwork';
import { ArtworkCanvas } from './ui/artwork-canvas';
import { EditorControls } from './ui/editor-controls';
import { ExpandedPreview } from './ui/expanded-preview';
import { ExportBar } from './ui/export-bar';
import { SiteHeader } from './ui/site-header';
import { TemplatePicker } from './ui/template-picker';

/**
 * The editor: one DOM for both layouts, always one viewport high.
 * Mobile and tablet (< 1024 px): full width, with header, controls and export bar in a centred
 * column of up to 560 px. The square preview takes the height the controls leave free (at least
 * 34 % of the screen); when they do not fit, only the controls scroll. Desktop: controls column with its own scroll and pinned export
 * bar on the left, large square preview on the right (Stitch desktop_editor_*_1440_px).
 */
@Component({
  selector: 'app-root',
  imports: [SiteHeader, ArtworkCanvas, EditorControls, ExportBar, ExpandedPreview, TemplatePicker],
  host: {
    class: 'h-[100dvh] flex flex-col overflow-hidden bg-light-surface dark:bg-dark-surface',
  },
  template: `
    @let t = i18n.t();
    <app-site-header class="shrink-0" />

    <main class="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[440px_1fr]">
      <!-- Live square preview: compact on mobile, viewport-fitted on desktop. The art opens the viewer too. -->
      <section
        [attr.aria-label]="t.livePreview"
        class="preview-pane flex items-center justify-center px-[clamp(16px,20vw_-_48px,24px)] py-sm border-b border-light-divider dark:border-dark-divider lg:relative lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:[container-type:normal] lg:p-xl lg:border-b-0 lg:bg-light-surface-secondary lg:dark:bg-dark-surface-secondary lg:flex lg:items-center lg:justify-center"
      >
        <!-- Mobile: the canvas fills the column and the expand button sits on its corner. -->
        <div
          class="relative w-fit mx-auto flex items-center justify-center lg:static lg:w-full lg:h-full"
        >
          <button
            type="button"
            (click)="expand()"
            [attr.aria-label]="t.expandPreview"
            [title]="t.expandPreview"
            aria-haspopup="dialog"
            class="absolute top-2 right-2 z-10 min-h-[36px] min-w-[36px] rounded bg-black/45 text-white backdrop-blur-sm font-label text-label-sm inline-flex items-center justify-center gap-xs hover:opacity-80 focus-ring lg:top-6 lg:right-6 lg:min-h-[44px] lg:px-md lg:bg-light-surface lg:dark:bg-dark-surface lg:text-light-on-surface lg:dark:text-dark-on-surface lg:border lg:border-light-divider lg:dark:border-dark-divider lg:backdrop-blur-none"
          >
            <span class="material-symbols-outlined text-[18px] lg:text-[16px]" aria-hidden="true"
              >open_in_full</span
            >
            <span class="hidden lg:inline" aria-hidden="true">{{ t.expandPreview }}</span>
          </button>
          <button
            type="button"
            (click)="expand()"
            [attr.aria-label]="t.expandPreview"
            aria-describedby="artwork-description"
            aria-haspopup="dialog"
            class="block preview-size aspect-square overflow-hidden rounded border border-light-divider dark:border-dark-divider bg-checkerboard cursor-zoom-in focus-ring lg:h-auto lg:w-[min(100%,calc(100dvh-220px))] lg:max-w-[760px] lg:rounded-lg"
          >
            <app-artwork-canvas class="h-full w-full" />
          </button>
          <span id="artwork-description" class="sr-only">{{ description() }}</span>
        </div>
      </section>

      <!-- Controls: the only scrolling area on mobile; a scrolling column on desktop -->
      <aside
        class="flex-[0_1_auto] min-h-0 flex flex-col lg:col-start-1 lg:row-start-1 lg:border-r lg:border-light-divider lg:dark:border-dark-divider"
      >
        <div
          #scroller
          class="lg:scroll-area flex-1 min-h-0 overflow-y-auto overscroll-contain px-[max(clamp(16px,20vw_-_48px,24px),calc((100%-560px)/2))] py-md lg:p-xl lg:pr-lg"
        >
          <app-editor-controls (changeTemplate)="pickTemplate()" />
        </div>
        <!-- Mobile: a soft shadow instead of a rule, so a section divider scrolling under it never doubles up. -->
        <app-export-bar
          class="shrink-0 relative bg-light-surface dark:bg-dark-surface shadow-[0_-10px_16px_-12px_rgba(0,0,0,0.18)] dark:shadow-[0_-10px_16px_-10px_rgba(0,0,0,0.7)] lg:shadow-none lg:border-t lg:border-light-divider lg:dark:border-dark-divider px-[max(clamp(16px,20vw_-_48px,24px),calc((100%-560px)/2))] pt-md pb-[max(16px,env(safe-area-inset-bottom))] lg:px-xl lg:py-lg"
        />
      </aside>
    </main>

    <app-expanded-preview />
    <app-template-picker />
  `,
})
export class App {
  protected readonly i18n = inject(LanguageService);
  private readonly store = inject(EditorStore);
  private readonly preview = viewChild.required(ExpandedPreview);
  private readonly picker = viewChild.required(TemplatePicker);
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  protected readonly description = computed(() =>
    this.i18n.t().artworkAlt.replace('{text}', describeArtwork(this.store.art())),
  );

  protected expand(): void {
    this.preview().show(this.scroller().nativeElement);
  }

  protected pickTemplate(): void {
    this.picker().show();
  }
}
