import { Component, computed, inject, input } from '@angular/core';
import { ThemeService } from '../core/theme.service';
import { TemplateId } from '../editor/artwork';
import { EditorStore } from '../editor/editor.store';
import { ArtworkCanvas } from './artwork-canvas';

/**
 * Template thumbnail: the user's own artwork in that template. As in the landing, only the chosen
 * one has the artwork's colour; the others go in the page's own tones.
 */
@Component({
  selector: 'app-template-thumb',
  imports: [ArtworkCanvas],
  host: { class: 'block h-full w-full', 'aria-hidden': 'true' },
  template: `<app-artwork-canvas
    class="h-full w-full"
    [model]="model()"
    [color]="color()"
    [fit]="true"
  />`,
})
export class TemplateThumb {
  protected readonly store = inject(EditorStore);
  private readonly theme = inject(ThemeService);
  readonly template = input.required<TemplateId>();
  readonly active = input(false);
  protected readonly color = computed(() =>
    this.active() ? this.store.color() : this.theme.dark() ? '#E8E5DC' : '#171717',
  );
  protected readonly model = computed(() => this.store.artFor(this.template()));
}
