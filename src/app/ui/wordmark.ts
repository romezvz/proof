import { Component } from '@angular/core';

/** The proof. wordmark, in the version of the current theme. */
@Component({
  selector: 'app-wordmark',
  host: { class: 'block' },
  template: `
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
  `,
})
export class Wordmark {}
