import { Component, ElementRef, computed, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { ColorChoice, EditorStore, PRESETS } from '../editor/editor.store';

/** The artwork's colours, always in sight: the presets and, once chosen, the custom one. */
@Component({
  selector: 'app-color-row',
  host: { class: 'block' },
  template: `
    @let t = i18n.t();
    <div
      role="radiogroup"
      [attr.aria-label]="t.artworkColor"
      class="flex"
      (keydown)="onKey($event)"
    >
      @for (choice of choices(); track choice.id) {
        @let active = store.colorChoice() === choice.id;
        @let name = choice.id === 'custom' ? t.customColor : t[choice.id];
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="active"
          [tabIndex]="active ? 0 : -1"
          [attr.aria-label]="name"
          [title]="name"
          (click)="store.colorChoice.set(choice.id)"
          class="press color-dot focus-ring"
        >
          <span [style.background-color]="choice.hex"></span>
        </button>
      }
    </div>
  `,
})
export class ColorRow {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  protected readonly choices = computed((): { id: ColorChoice; hex: string }[] =>
    this.store.hasCustom()
      ? [...PRESETS, { id: 'custom', hex: this.store.customColor() }]
      : [...PRESETS],
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Radio group keys: arrows, Home and End choose and move the focus. */
  protected onKey(event: KeyboardEvent): void {
    if ((event.target as HTMLElement).role !== 'radio') return;
    const choices = this.choices().map((c) => c.id);
    const at = choices.indexOf(this.store.colorChoice());
    const moves: Record<string, number> = {
      ArrowRight: at + 1,
      ArrowDown: at + 1,
      ArrowLeft: at - 1,
      ArrowUp: at - 1,
      Home: 0,
      End: -1,
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const next = (move + choices.length) % choices.length;
    this.store.colorChoice.set(choices[next]);
    this.host.nativeElement.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  }
}
