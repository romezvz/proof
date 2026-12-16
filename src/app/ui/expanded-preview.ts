import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { ArtworkCanvas } from './artwork-canvas';
import { ExportBar } from './export-bar';

type Backdrop = 'transparency' | 'light' | 'dark';

/**
 * Expanded square preview: full screen on mobile, modal on desktop (Stitch expanded_preview_*).
 * Native <dialog>: Escape closes it and the page behind is inert. On close, focus and scroll
 * position go back to where they were.
 */
@Component({
  selector: 'app-expanded-preview',
  imports: [ArtworkCanvas, ExportBar],
  template: `
    @let t = i18n.t();
    <dialog
      #dialog
      [attr.aria-label]="t.previewDialog"
      (cancel)="$event.preventDefault(); close()"
      (click)="onBackdrop($event)"
      class="fixed inset-0 m-0 mx-auto h-[100dvh] max-h-none w-full max-w-[430px] p-0 bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface backdrop:bg-light-surface dark:backdrop:bg-dark-surface lg:my-auto lg:h-fit lg:max-w-[680px] lg:w-[calc(100%-48px)] lg:rounded-lg lg:border lg:border-light-divider lg:dark:border-dark-divider lg:backdrop:bg-light-on-surface/50 lg:dark:backdrop:bg-black/60"
    >
      @if (open()) {
        <div class="flex h-full flex-col lg:h-fit">
          <header
            class="shrink-0 px-lg py-md lg:px-xl border-b border-light-divider dark:border-dark-divider flex items-center justify-between gap-sm lg:gap-md"
          >
            <div class="flex items-center gap-md min-w-0">
              <h2
                class="hidden lg:block font-title text-title-sm text-light-on-surface dark:text-dark-on-surface"
              >
                {{ t.preview }}
              </h2>
              <div
                role="group"
                [attr.aria-label]="t.backdrop"
                class="inline-flex items-center p-xs rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-divider dark:border-dark-divider"
              >
                @for (b of backdrops; track b) {
                  @let active = backdrop() === b;
                  <button
                    type="button"
                    [attr.aria-pressed]="active"
                    (click)="backdrop.set(b)"
                    class="min-h-[36px] px-sm lg:px-md rounded-sm font-label text-label-sm focus-ring"
                    [class]="
                      active
                        ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-divider dark:border-dark-divider font-semibold'
                        : 'text-light-on-surface dark:text-dark-text-secondary'
                    "
                  >
                    {{ t[b] }}
                  </button>
                }
              </div>
            </div>
            <button
              #closeButton
              type="button"
              (click)="close()"
              class="min-h-[44px] px-md rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-divider dark:border-dark-divider font-label text-label-sm text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-xs shrink-0 focus-ring"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
              <span>{{ t.close }}</span>
            </button>
          </header>

          <div
            class="flex-1 min-h-0 p-lg lg:p-2xl flex items-center justify-center bg-light-surface-secondary dark:bg-dark-surface-secondary"
          >
            <app-artwork-canvas
              class="w-[min(100%,calc(100dvh-200px))] aspect-square overflow-hidden rounded-lg border border-light-divider dark:border-dark-divider lg:w-[min(478px,calc(100dvh-264px))]"
              [class]="backdropClass[backdrop()]"
            />
          </div>

          <app-export-bar
            class="shrink-0 px-lg pt-md pb-[max(16px,env(safe-area-inset-bottom))] lg:px-xl lg:pb-md border-t border-light-divider dark:border-dark-divider bg-light-surface dark:bg-dark-surface"
          />
        </div>
      }
    </dialog>
  `,
})
export class ExpandedPreview {
  protected readonly i18n = inject(LanguageService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  protected readonly open = signal(false);
  protected readonly backdrop = signal<Backdrop>('transparency');
  protected readonly backdrops: Backdrop[] = ['transparency', 'light', 'dark'];
  protected readonly backdropClass: Record<Backdrop, string> = {
    transparency: 'bg-checkerboard',
    light: 'bg-backdrop-light',
    dark: 'bg-backdrop-dark',
  };

  private returnFocus: HTMLElement | null = null;
  private scrollY = 0;
  private scrollTarget: HTMLElement | null = null;
  private scrollTargetTop = 0;

  /** `scroller`: the element that scrolls behind (desktop controls panel); the window otherwise. */
  show(scroller?: HTMLElement | null): void {
    this.returnFocus = document.activeElement as HTMLElement | null;
    this.scrollY = window.scrollY;
    this.scrollTarget = scroller ?? null;
    this.scrollTargetTop = scroller?.scrollTop ?? 0;
    this.open.set(true);
    this.dialog().nativeElement.showModal();
    setTimeout(() => this.closeButton()?.nativeElement.focus());
  }

  /** A click on the dimmed area around the desktop modal closes it. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.open.set(false);
    window.scrollTo(0, this.scrollY);
    if (this.scrollTarget) this.scrollTarget.scrollTop = this.scrollTargetTop;
    this.returnFocus?.focus({ preventScroll: true });
  }
}
