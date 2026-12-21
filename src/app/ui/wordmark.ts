import { Component } from '@angular/core';

/** The proof. wordmark, in the version of the current theme. */
@Component({
  selector: 'app-wordmark',
  host: { class: 'block' },
  template: `
    <img
      src="/assets/proof-wordmark.svg"
      alt="proof."
      width="77"
      height="33"
      class="h-[28.5px] md:h-[33px] w-auto block dark:hidden"
    />
    <img
      src="/assets/proof-wordmark-inverted.svg"
      alt="proof."
      width="77"
      height="33"
      class="h-[28.5px] md:h-[33px] w-auto hidden dark:block"
    />
  `,
})
export class Wordmark {}
