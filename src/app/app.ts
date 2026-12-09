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
 * Mobile (< 1024 px): header, compact square preview and export bar stay on screen; only the
 * controls scroll between them. Desktop: controls column with its own scroll and pinned export
 * bar on the left, large square preview on the right (Stitch desktop_editor_*_1440_px).
 */
@Component({
  selector: 'app-root',
  imports: [SiteHeader, ArtworkCanvas, EditorControls, ExportBar, ExpandedPreview, TemplatePicker],
  host: {
    class:
      'h-[100dvh] flex flex-col overflow-hidden max-w-[430px] mx-auto bg-light-surface dark:bg-dark-surface lg:max-w-none',
  },
  template: `
    @let t = i18n.t();
    <app-site-header class="shrink-0" />

    <main class="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[440px_1fr]">
      <!-- Live square preview: compact on mobile, viewport-fitted on desktop. The art opens the viewer too. -->
      <section
        [attr.aria-label]="t.livePreview"
        class="shrink-0 px-lg py-sm [@media(max-height:560px)]:py-xs border-b border-light-divider dark:border-dark-divider lg:relative lg:col-start-2 lg:row-start-1 lg:min-h-0 lg:p-xl lg:border-b-0 lg:bg-light-surface-secondary lg:dark:bg-dark-surface-secondary lg:flex lg:items-center lg:justify-center"
      >
        <div class="relative w-full rounded-lg border border-light-divider dark:border-dark-divider bg-light-surface-secondary dark:bg-dark-surface-secondary py-sm px-xl [@media(max-height:560px)]:py-xs flex items-center justify-center lg:static lg:h-full lg:p-0 lg:border-0 lg:rounded-none lg:bg-transparent lg:dark:bg-transparent">
          <button
            type="button"
            (click)="expand()"
            [attr.aria-label]="t.expandPreview"
            [title]="t.expandPreview"
            aria-haspopup="dialog"
            class="absolute top-2 right-2 z-10 min-h-[36px] min-w-[36px] rounded bg-light-surface dark:bg-dark-surface border border-light-divider dark:border-dark-divider text-light-on-surface dark:text-dark-on-surface font-label text-label-sm inline-flex items-center justify-center gap-xs hover:opacity-80 focus-ring lg:top-6 lg:right-6 lg:min-h-[44px] lg:px-md"
          >
            <span class="material-symbols-outlined text-[18px] lg:text-[16px]" aria-hidden="true">open_in_full</span>
            <span class="hidden lg:inline" aria-hidden="true">{{ t.expandPreview }}</span>
          </button>
          <button
            type="button"
            (click)="expand()"
            [attr.aria-label]="t.expandPreview"
            aria-describedby="artwork-description"
            aria-haspopup="dialog"
            class="block h-[clamp(72px,24dvh,200px)] aspect-square overflow-hidden rounded border border-light-divider dark:border-dark-divider bg-checkerboard cursor-zoom-in focus-ring lg:h-auto lg:w-[min(100%,calc(100dvh-200px))] lg:max-w-[600px] lg:rounded-lg"
          >
            <app-artwork-canvas class="h-full w-full" />
          </button>
          <span id="artwork-description" class="sr-only">{{ description() }}</span>
        </div>
      </section>

      <!-- Controls: the only scrolling area on mobile; a scrolling column on desktop -->
      <aside class="flex-1 min-h-0 flex flex-col lg:col-start-1 lg:row-start-1 lg:border-r lg:border-light-divider lg:dark:border-dark-divider">
        <div #scroller class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-lg py-md lg:p-xl">
          <app-editor-controls (changeTemplate)="pickTemplate()" />
        </div>
        <app-export-bar class="shrink-0 bg-light-surface dark:bg-dark-surface border-t border-light-divider dark:border-dark-divider px-lg pt-md pb-[max(16px,env(safe-area-inset-bottom))] lg:px-xl lg:py-lg" />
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
