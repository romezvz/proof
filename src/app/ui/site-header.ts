import { Component } from '@angular/core';
import { Preferences } from './preferences';
import { Wordmark } from './wordmark';

/** Editor header: wordmark and preferences, aligned with the 1152 px content as in AXIS and LORE. */
@Component({
  selector: 'app-site-header',
  imports: [Preferences, Wordmark],
  host: {
    role: 'banner',
    class:
      'shrink-0 px-[clamp(16px,20vw_-_48px,24px)] py-lg md:px-[max(32px,calc((100%_-_1152px)/2))] flex items-center justify-between gap-sm',
  },
  template: `
    <h1 class="m-0 leading-none"><app-wordmark /></h1>
    <app-preferences />
  `,
})
export class SiteHeader {}
