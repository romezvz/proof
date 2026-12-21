import { Component, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { ThemeService } from '../core/theme.service';
import { LanguageMenu } from './language-menu';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary';

/** EN/ES/CA menu and sun/moon theme switch, shared by the editor header and the landing. */
@Component({
  selector: 'app-preferences',
  imports: [LanguageMenu],
  host: { class: 'flex items-center shrink-0 -mr-md' },
  template: `
    <app-language-menu />

    <button
      type="button"
      [attr.aria-label]="theme.dark() ? i18n.t().switchToLight : i18n.t().switchToDark"
      [attr.title]="theme.dark() ? i18n.t().switchToLight : i18n.t().switchToDark"
      (click)="theme.toggle()"
      class="min-h-[44px] min-w-[44px] px-sm rounded hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary text-light-on-surface dark:text-dark-on-surface inline-flex items-center justify-center ${FOCUS_RING}"
    >
      <svg
        class="size-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        @if (theme.dark()) {
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        } @else {
          <path
            d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"
          />
        }
      </svg>
    </button>
  `,
})
export class Preferences {
  protected readonly i18n = inject(LanguageService);
  protected readonly theme = inject(ThemeService);
}
