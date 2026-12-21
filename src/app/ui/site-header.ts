import { Component, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { Preferences } from './preferences';
import { Wordmark } from './wordmark';

/** Editor header: wordmark, tagline and preferences (Stitch header, 390 and 1440). */
@Component({
  selector: 'app-site-header',
  imports: [Preferences, Wordmark],
  host: {
    role: 'banner',
    class:
      'sticky top-0 z-20 shrink-0 bg-light-surface dark:bg-dark-surface border-b border-light-divider dark:border-dark-divider px-[max(clamp(16px,20vw_-_48px,24px),calc((100%-560px)/2))] py-lg lg:px-xl flex items-center justify-between gap-sm lg:gap-lg',
  },
  template: `
    <div class="flex items-center gap-md">
      <h1 class="m-0 leading-none"><app-wordmark /></h1>
      <span
        class="hidden lg:inline font-label text-label-sm text-light-text-secondary dark:text-dark-text-secondary border-l border-light-divider dark:border-dark-divider pl-md"
        >{{ i18n.t().tagline }}</span
      >
    </div>

    <app-preferences />
  `,
})
export class SiteHeader {
  protected readonly i18n = inject(LanguageService);
}
