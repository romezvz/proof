import { Component, computed, inject, input } from '@angular/core';
import { TemplateId } from '../editor/artwork';
import { EditorStore } from '../editor/editor.store';
import { ArtworkCanvas } from './artwork-canvas';

/** Template thumbnail: the user's own artwork, data and colour, in that template. */
@Component({
  selector: 'app-template-thumb',
  imports: [ArtworkCanvas],
  host: { class: 'block h-full w-full', 'aria-hidden': 'true' },
  template: `<app-artwork-canvas
    class="h-full w-full"
    [model]="model()"
    [color]="store.color()"
    [fit]="true"
  />`,
})
export class TemplateThumb {
  protected readonly store = inject(EditorStore);
  readonly template = input.required<TemplateId>();
  protected readonly model = computed(() => this.store.artFor(this.template()));
}
