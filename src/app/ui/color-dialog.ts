import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { ColorPicker } from './color-picker';

/**
 * The custom colour in its own window: a sheet from the bottom on phones, next to its button from
 * 768 px. Nothing is dimmed, so the artwork shows the real colour while it is chosen. Same rules as
 * the window with the templates: it closes with its button, Escape or a click outside.
 */
@Component({
  selector: 'app-color-dialog',
  imports: [ColorPicker],
  host: { class: 'contents', '(window:resize)': 'place()' },
  template: `
    @let t = i18n.t();
    <dialog
      #dialog
      class="gallery-dialog color-dialog"
      aria-labelledby="color-title"
      (pointerdown)="outside = $event.target === dialog"
      (click)="onDialogClick($event)"
      (close)="open.set(false)"
    >
      <div
        class="gallery-panel flex flex-col overflow-y-auto bg-light-surface dark:bg-dark-surface border border-light-divider dark:border-dark-divider"
      >
        <div class="shrink-0 flex items-center justify-between gap-md pl-lg pr-sm pt-sm pb-xs">
          <h2
            id="color-title"
            class="m-0 font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface"
          >
            {{ t.customColor }}
          </h2>
          <button
            type="button"
            [attr.aria-label]="t.close"
            [title]="t.close"
            (click)="close()"
            class="press w-11 h-11 mouse:w-9 mouse:h-9 inline-flex items-center justify-center rounded-full text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary focus-ring"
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
        @if (open()) {
          <app-color-picker id="custom-picker-panel" class="px-lg pb-lg" />
        }
      </div>
    </dialog>
  `,
})
export class ColorDialog {
  protected readonly i18n = inject(LanguageService);
  protected readonly open = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private anchor: HTMLElement | null = null;

  /** Whether the press began outside: a drag that only ends there does not close it. */
  protected outside = false;

  show(anchor: HTMLElement): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    this.anchor = anchor;
    this.open.set(true);
    dialog.showModal();
    requestAnimationFrame(() => {
      this.place();
      dialog.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true });
    });
  }

  protected close(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) dialog.close();
  }

  protected onDialogClick(event: MouseEvent): void {
    if (this.outside && event.target === this.dialog().nativeElement) this.close();
  }

  /** From 768 px: over its button, or under it if it does not fit, always whole on the screen. */
  protected place(): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open || !this.anchor) return;
    const button = this.anchor.getBoundingClientRect();
    const fit = (at: number, size: number, screen: number) =>
      Math.max(8, Math.min(at, screen - size - 8));
    const { offsetWidth: width, offsetHeight: height } = dialog;
    dialog.style.setProperty('--x', `${fit(button.right - width, width, innerWidth)}px`);
    const over = button.top - 8 - height;
    dialog.style.setProperty(
      '--y',
      `${fit(over < 8 ? button.bottom + 8 : over, height, innerHeight)}px`,
    );
  }
}
