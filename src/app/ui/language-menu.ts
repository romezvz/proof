import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { LANGS, Lang } from '../core/i18n';
import { LanguageService } from '../core/language.service';

/** Same width as `.language-dialog` from 768 px. */
const POPOVER_WIDTH = 176;

/**
 * "EN ⌄" button and the three languages, as in the other apps of the family. One native modal
 * <dialog>: a floating sheet on phones, a popover under the button from 768 px. The dialog gives
 * focus trapping, Escape and focus return; arrows, Home and End move between languages.
 */
@Component({
  selector: 'app-language-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:resize)': 'close()' },
  template: `
    <button
      #trigger
      type="button"
      [attr.aria-label]="i18n.t().languageButton"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      (click)="show()"
      (keydown.arrowDown)="show($event)"
      class="focus-ring min-h-[44px] px-md rounded hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary text-light-on-surface dark:text-dark-on-surface font-label text-label-md font-semibold inline-flex items-center gap-xs"
      [class]="open() ? 'bg-light-surface-secondary dark:bg-dark-surface-secondary' : ''"
    >
      <span>{{ i18n.lang().toUpperCase() }}</span>
      <svg
        class="size-4 text-light-text-secondary dark:text-dark-text-secondary"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>

    <dialog
      #dialog
      class="language-dialog"
      [attr.aria-label]="i18n.t().language"
      (click)="onDialogClick($event)"
      (close)="open.set(false)"
      (keydown)="onMenuKey($event)"
    >
      <div
        role="menu"
        [attr.aria-label]="i18n.t().language"
        class="flex flex-col gap-xs rounded-lg md:rounded border border-light-divider dark:border-dark-divider bg-light-surface dark:bg-dark-surface p-lg md:p-xs"
      >
        @for (option of langs; track option.lang) {
          @let active = option.lang === i18n.lang();
          <button
            #item
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="active"
            [attr.lang]="option.lang"
            (click)="choose(option.lang)"
            class="focus-ring min-h-[48px] md:min-h-[40px] w-full px-lg md:px-sm rounded md:rounded-sm text-light-on-surface dark:text-dark-on-surface font-label text-body-md font-medium md:text-label-sm flex items-center justify-between"
            [class]="
              active
                ? 'bg-light-surface-secondary dark:bg-dark-surface-secondary font-semibold'
                : 'hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary'
            "
          >
            <span>{{ option.label }}</span>
            @if (active) {
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">check</span>
            }
          </button>
        }
      </div>
    </dialog>
  `,
})
export class LanguageMenu {
  protected readonly i18n = inject(LanguageService);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('item');
  protected readonly langs = LANGS;
  protected readonly open = signal(false);

  protected show(event?: Event): void {
    event?.preventDefault();
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    const rect = this.trigger().nativeElement.getBoundingClientRect();
    dialog.style.setProperty('--top', `${Math.round(rect.bottom + 4)}px`);
    dialog.style.setProperty('--left', `${Math.round(rect.right - POPOVER_WIDTH)}px`);
    dialog.showModal();
    this.open.set(true);
    this.items()[this.langs.findIndex((l) => l.lang === this.i18n.lang())]?.nativeElement.focus();
  }

  /** The browser gives focus back to the button. */
  protected close(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) dialog.close();
  }

  protected choose(lang: Lang): void {
    this.close();
    this.i18n.set(lang);
  }

  /** A click on the dialog itself (not the panel) is a click outside the menu. */
  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  protected onMenuKey(event: KeyboardEvent): void {
    const items = this.items().map((i) => i.nativeElement);
    const current = items.indexOf(event.target as HTMLButtonElement);
    const move = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[event.key];
    if (move) {
      event.preventDefault();
      items[(current + move + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    }
  }
}
