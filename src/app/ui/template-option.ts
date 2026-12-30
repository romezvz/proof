import { Component, computed, inject, input } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { TemplateId } from '../editor/artwork';
import { EditorStore } from '../editor/editor.store';
import { TemplateThumb } from './template-thumb';

/**
 * One template to choose in the window with all of them: the user's artwork on a square tile. Only
 * the chosen one has the artwork's card and colour. Its name is for screen readers only.
 */
@Component({
  selector: 'button[appTemplateOption]',
  imports: [TemplateThumb],
  host: {
    type: 'button',
    '[attr.data-template]': 'template()',
    '[attr.aria-pressed]': 'active()',
    '[attr.aria-label]': 'i18n.t().templates[template()]',
    class:
      'press block min-w-0 aspect-square rounded overflow-hidden ring-offset-2 ring-offset-light-surface dark:ring-offset-dark-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-text-secondary dark:focus-visible:ring-dark-text-secondary',
    '[class]': 'tile()',
  },
  template: `<app-template-thumb [template]="template()" [active]="active()" />`,
})
export class TemplateOption {
  private readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  readonly template = input.required<TemplateId>({ alias: 'appTemplateOption' });

  protected readonly active = computed(() => this.store.template() === this.template());
  protected readonly tile = computed(() => {
    if (!this.active())
      return 'bg-light-surface-secondary dark:bg-dark-surface-secondary hover:bg-light-divider/70 dark:hover:bg-dark-divider/60';
    const card = this.store.onDark()
      ? 'bg-light-on-surface dark:bg-dark-surface-secondary'
      : 'bg-off-white dark:bg-bone';
    return 'ring-2 ring-light-primary dark:ring-dark-primary ' + card;
  });
}
