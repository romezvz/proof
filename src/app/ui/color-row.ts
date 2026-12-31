import { Component, ElementRef, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { EditorStore, PRESETS } from '../editor/editor.store';

/** The artwork's colours, always in sight. The custom one has its own button in the dock. */
@Component({
  selector: 'app-color-row',
  host: { class: 'contents' },
  template: `
    @let t = i18n.t();
    <div
      role="radiogroup"
      [attr.aria-label]="t.artworkColor"
      class="contents"
      (keydown)="onKey($event)"
    >
      @for (choice of presets; track choice.id; let first = $first) {
        @let active = store.colorChoice() === choice.id;
        @let name = t[choice.id];
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="active"
          [tabIndex]="active || (first && store.colorChoice() === 'custom') ? 0 : -1"
          [attr.aria-label]="name"
          [title]="name"
          (click)="store.colorChoice.set(choice.id)"
          class="press color-dot focus-ring"
        >
          <span [style.background-color]="choice.hex">
            @if (active) {
              <svg
                class="color-check"
                [class.is-dark]="store.onDark()"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="m6 12.5 4 4 8-9" />
              </svg>
            }
          </span>
        </button>
      }
    </div>
  `,
})
export class ColorRow {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  protected readonly presets = PRESETS;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Radio group keys: arrows, Home and End choose and move the focus. */
  protected onKey(event: KeyboardEvent): void {
    if ((event.target as HTMLElement).role !== 'radio') return;
    const choices = PRESETS.map((c) => c.id);
    // With the custom one chosen, the focus waits on the first.
    const at = Math.max(
      0,
      choices.findIndex((id) => id === this.store.colorChoice()),
    );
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
