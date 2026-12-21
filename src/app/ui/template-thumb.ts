import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { TemplateId } from '../editor/artwork';
import { CUSTOM_DAY, EditorStore } from '../editor/editor.store';
import { EXAMPLE_COLOR, exampleArt } from '../editor/example';
import { ArtworkCanvas } from './artwork-canvas';

/** Template thumbnail: the real template with an example activity, in the current language. */
@Component({
  selector: 'app-template-thumb',
  imports: [ArtworkCanvas],
  host: { class: 'block aspect-square w-full', 'aria-hidden': 'true' },
  template: `<app-artwork-canvas [model]="model()" [color]="color" />`,
})
export class TemplateThumb {
  private readonly i18n = inject(LanguageService);
  private readonly store = inject(EditorStore);
  readonly template = input.required<TemplateId>();

  protected readonly color = EXAMPLE_COLOR;
  protected readonly model = computed(() => {
    // The chosen weekday, so it matches the preview; a custom text falls back to today.
    const day = this.store.weekday();
    const weekday = day === CUSTOM_DAY ? new Date().getDay() : day;
    return exampleArt(this.template(), weekday, this.i18n.lang(), this.i18n.t().art);
  });
}
