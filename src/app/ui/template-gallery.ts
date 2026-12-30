import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { TEMPLATES, TemplateId } from '../editor/artwork';
import { EditorStore } from '../editor/editor.store';
import { TemplateOption } from './template-option';

/**
 * Every template at once: a sheet from the bottom on phones, a centred window from
 * 768 px. Native <dialog>: focus is held inside, Escape closes and focus goes back to the button
 * that opened it. Choosing does not close it, so several can be tried: it closes with its button,
 * Escape or a click outside.
 */
@Component({
  selector: 'app-template-gallery',
  imports: [TemplateOption],
  template: `
    @let t = i18n.t();
    <dialog
      #dialog
      class="gallery-dialog"
      aria-labelledby="gallery-title"
      (pointerdown)="outside = $event.target === dialog"
      (click)="onDialogClick($event)"
      (close)="open.set(false)"
    >
      <div
        class="gallery-panel flex flex-col bg-light-surface dark:bg-dark-surface border border-light-divider dark:border-dark-divider"
      >
        <div class="shrink-0 flex items-center justify-between gap-md pl-xl pr-md pt-md pb-sm">
          <h2
            id="gallery-title"
            class="m-0 font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
          >
            {{ t.allTemplates }}
          </h2>
          <button
            type="button"
            [attr.aria-label]="t.close"
            [title]="t.close"
            (click)="close()"
            class="press w-11 h-11 inline-flex items-center justify-center rounded-full text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary focus-ring"
          >
            <svg
              class="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="min-h-0 overflow-y-auto overscroll-contain scroll-area px-xl pt-xs pb-xl">
          <!-- Drawn only while open: twelve more canvases are not needed the rest of the time. -->
          @if (open()) {
            <div role="group" [attr.aria-label]="t.allTemplates" class="gallery-grid grid">
              @for (tpl of templates; track tpl.id) {
                <button [appTemplateOption]="tpl.id" (click)="choose(tpl.id)"></button>
              }
            </div>
          }
        </div>
      </div>
    </dialog>
  `,
})
export class TemplateGallery {
  protected readonly i18n = inject(LanguageService);
  private readonly store = inject(EditorStore);
  protected readonly templates = TEMPLATES;
  protected readonly open = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Whether the press began outside: a drag that only ends there does not close it. */
  protected outside = false;

  show(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    this.open.set(true);
    dialog.showModal();
    // Opens on the current template, focused.
    requestAnimationFrame(() => {
      const current = dialog.querySelector<HTMLElement>('[aria-pressed="true"]');
      current?.focus({ preventScroll: true });
      current?.scrollIntoView({ block: 'center' });
    });
  }

  protected close(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) dialog.close();
  }

  protected choose(id: TemplateId): void {
    this.store.template.set(id);
  }

  /** A click on the dialog itself (around the panel) closes it. */
  protected onDialogClick(event: MouseEvent): void {
    if (this.outside && event.target === this.dialog().nativeElement) this.close();
  }
}
