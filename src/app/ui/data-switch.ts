import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { ArtData } from '../editor/artwork';
import { EditorStore, Metric } from '../editor/editor.store';

/** Shows or hides one piece of data on the artwork, from inside its own field. */
@Component({
  selector: 'app-data-switch',
  host: { class: 'absolute inset-y-0 right-0 flex items-center' },
  template: `
    @let t = i18n.t();
    @if (used()) {
      <button
        type="button"
        role="switch"
        [attr.aria-checked]="store.visible()[metric()]"
        [attr.aria-label]="t.show + ': ' + label()"
        [attr.data-metric]="metric()"
        (click)="store.toggle(metric())"
        class="data-switch focus-ring"
      ></button>
    } @else {
      <span
        class="pr-md font-label text-label-sm text-light-text-secondary dark:text-dark-text-secondary"
        >{{ t.notUsed }}</span
      >
    }
  `,
})
export class DataSwitch {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  readonly metric = input.required<Metric>();
  readonly label = input.required<string>();
  /** Some templates leave data out. */
  protected readonly used = computed(() => {
    const metric = this.metric();
    return !this.store.without().includes((metric === 'weekday' ? 'day' : metric) as ArtData);
  });
}
