import { Component, ElementRef, inject, signal, viewChildren } from '@angular/core';
import { LANGS, Lang } from '../core/i18n';
import { LanguageService } from '../core/language.service';
import { ThemeService } from '../core/theme.service';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary';

/** Wordmark, EN/ES/CA menu and sun/moon theme switch (Stitch header, 390 and 1440). */
@Component({
  selector: 'app-site-header',
  host: {
    role: 'banner',
    class:
      'sticky top-0 z-20 shrink-0 bg-light-surface dark:bg-dark-surface border-b border-light-divider dark:border-dark-divider px-[max(16px,calc((100%-560px)/2))] py-md lg:px-xl flex items-center justify-between gap-sm lg:gap-lg',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeMenu(true)',
  },
  template: `
    <div class="flex items-center gap-md">
      <h1 class="m-0 leading-none">
        <img
          src="/assets/proof-wordmark.svg"
          alt="proof."
          width="66"
          height="24"
          class="h-6 w-auto block dark:hidden"
        />
        <img
          src="/assets/proof-wordmark-inverted.svg"
          alt="proof."
          width="66"
          height="24"
          class="h-6 w-auto hidden dark:block"
        />
      </h1>
      <span
        class="hidden lg:inline font-label text-label-sm text-light-text-secondary dark:text-dark-text-secondary border-l border-light-divider dark:border-dark-divider pl-md"
        >{{ i18n.t().tagline }}</span
      >
    </div>

    <div class="flex items-center gap-xs lg:gap-sm shrink-0">
      <div class="relative">
        <button
          #langButton
          type="button"
          [attr.aria-label]="i18n.t().languageButton"
          aria-haspopup="menu"
          [attr.aria-expanded]="open()"
          aria-controls="lang-menu"
          (click)="toggleMenu()"
          (keydown.arrowDown)="openMenu($event)"
          class="min-h-[44px] px-sm rounded bg-light-surface-secondary dark:bg-dark-surface-secondary text-light-on-surface dark:text-dark-on-surface font-label text-label-sm font-semibold inline-flex items-center gap-xs ${FOCUS_RING}"
          [class]="
            open()
              ? 'border-2 border-light-primary dark:border-dark-primary'
              : 'border border-light-divider dark:border-dark-divider'
          "
        >
          <span>{{ i18n.lang().toUpperCase() }}</span>
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">expand_more</span>
        </button>

        @if (open()) {
          <div
            id="lang-menu"
            role="menu"
            [attr.aria-label]="i18n.t().language"
            (keydown)="onMenuKey($event)"
            class="absolute right-0 top-full mt-xs w-44 rounded bg-light-surface dark:bg-dark-surface border border-light-divider dark:border-dark-divider p-xs z-40 flex flex-col gap-xs"
          >
            @for (option of langs; track option.lang) {
              @let active = option.lang === i18n.lang();
              <button
                #langItem
                type="button"
                role="menuitemradio"
                [attr.aria-checked]="active"
                [attr.lang]="option.lang"
                (click)="choose(option.lang)"
                class="min-h-[40px] w-full px-sm rounded-sm text-light-on-surface dark:text-dark-on-surface font-label text-label-sm flex items-center justify-between ${FOCUS_RING}"
                [class]="
                  active
                    ? 'bg-light-surface-secondary dark:bg-dark-surface-secondary font-semibold'
                    : 'hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary'
                "
              >
                <span>{{ option.label }}</span>
                @if (active) {
                  <span class="material-symbols-outlined text-[16px]" aria-hidden="true"
                    >check</span
                  >
                }
              </button>
            }
          </div>
        }
      </div>

      <button
        type="button"
        [attr.aria-label]="theme.dark() ? i18n.t().switchToLight : i18n.t().switchToDark"
        [attr.title]="theme.dark() ? i18n.t().switchToLight : i18n.t().switchToDark"
        (click)="theme.toggle()"
        class="min-h-[44px] min-w-[44px] px-sm rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-divider dark:border-dark-divider text-light-on-surface dark:text-dark-on-surface inline-flex items-center justify-center hover:opacity-80 ${FOCUS_RING}"
      >
        <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{
          theme.dark() ? 'light_mode' : 'dark_mode'
        }}</span>
      </button>
    </div>
  `,
})
export class SiteHeader {
  protected readonly i18n = inject(LanguageService);
  protected readonly theme = inject(ThemeService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('langItem');
  private readonly button = viewChildren<ElementRef<HTMLButtonElement>>('langButton');
  protected readonly langs = LANGS;
  protected readonly open = signal(false);

  protected toggleMenu(): void {
    if (this.open()) this.closeMenu(false);
    else this.openMenu();
  }

  protected openMenu(event?: Event): void {
    event?.preventDefault();
    this.open.set(true);
    // Focus the active language once the menu is rendered.
    setTimeout(() => {
      const index = this.langs.findIndex((l) => l.lang === this.i18n.lang());
      this.items()[index]?.nativeElement.focus();
    });
  }

  protected closeMenu(restoreFocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    if (restoreFocus) this.button()[0]?.nativeElement.focus();
  }

  protected choose(lang: Lang): void {
    this.i18n.set(lang);
    this.closeMenu(true);
  }

  protected onMenuKey(event: KeyboardEvent): void {
    const items = this.items().map((i) => i.nativeElement);
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move) {
      event.preventDefault();
      items[(current + move + items.length) % items.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      this.closeMenu(false);
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.closeMenu(false);
    }
  }
}
