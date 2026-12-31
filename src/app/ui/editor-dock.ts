import { ChangeDetectorRef, Component, ElementRef, computed, inject, signal } from '@angular/core';
import { WEEKDAYS, WEEKDAYS_SHORT } from '../core/i18n';
import { LanguageService } from '../core/language.service';
import { formatDistance, localizeDistance, maskDistance, maskTime } from '../editor/activity';
import { ArtData } from '../editor/artwork';
import { CUSTOM_DAY, CUSTOM_DAY_MAX, EditorStore, Metric } from '../editor/editor.store';
import { ColorDialog } from './color-dialog';
import { ColorRow } from './color-row';
import { ExportBar } from './export-bar';

type Field = 'distance' | 'time' | 'pace';
type Panel = Metric | 'opacity';

/** Width of the panel where it opens over its button (styles.css). */
const PANEL = 400;

/**
 * The editor's controls: a dock that shows every piece of data at a glance, the colours and Export.
 * Each piece of data, and the opacity, is edited in a panel over the dock, one at a time. The panel
 * closes with its button, Escape or a press outside; trying values does not close it.
 */
@Component({
  selector: 'app-editor-dock',
  imports: [ColorDialog, ColorRow, ExportBar],
  host: {
    class: 'dock',
    '(document:keydown.escape)': 'escape()',
    '(document:pointerdown)': 'pressed($event)',
    '(document:selectionchange)': 'caret()',
  },
  template: `
    @let t = i18n.t();
    @if (open(); as id) {
      <section
        id="editor-panel"
        [attr.aria-label]="name(id)"
        class="dock-panel"
        [class.is-style]="id === 'opacity'"
        [style.--left.px]="left()"
      >
        <div class="flex items-center gap-xs">
          <span class="dock-name field-label flex-1" aria-hidden="true">{{
            id === 'opacity' ? name(id) : tag(id)
          }}</span>
          @if (id === 'opacity') {
            <span
              class="font-label text-label-md font-semibold tabular-nums text-light-on-surface dark:text-dark-on-surface"
              >{{ store.opacity() }}%</span
            >
          } @else {
            <span class="dock-show field-label" aria-hidden="true">{{ t.show }}</span>
            <button
              type="button"
              role="switch"
              [attr.aria-checked]="store.visible()[id]"
              [attr.data-metric]="id"
              [attr.aria-label]="t.show + ': ' + name(id)"
              (mousedown)="$event.preventDefault()"
              (click)="store.toggle(id)"
              class="data-switch !h-10 focus-ring"
            ></button>
          }
          <button
            type="button"
            [attr.aria-label]="t.close"
            (click)="close(true)"
            class="press w-10 h-10 inline-flex items-center justify-center rounded-full text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary focus-ring"
          >
            <svg
              class="w-5 h-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="dock-body">
          @if (id === 'opacity') {
            <input
              id="opacity-slider"
              type="range"
              min="0"
              max="100"
              [value]="store.opacity()"
              (input)="setOpacity($event)"
              [attr.aria-label]="t.opacityLabel"
              [attr.aria-valuetext]="store.opacity() + '%'"
              class="slider focus-ring w-full"
            />
          } @else if (id === 'weekday') {
            <div class="grid grid-cols-7 gap-xs" role="group" [attr.aria-label]="t.day">
              @for (d of [1, 2, 3, 4, 5, 6, 0]; track d) {
                <button
                  type="button"
                  [attr.aria-pressed]="store.weekday() === d"
                  [title]="weekdays()[d]"
                  (click)="store.weekday.set(d)"
                  class="press dock-day focus-ring"
                >
                  <span aria-hidden="true">{{ short()[d] }}</span>
                  <span class="sr-only">{{ weekdays()[d] }}</span>
                </button>
              }
            </div>
            <input
              type="text"
              autocomplete="off"
              enterkeyhint="done"
              [attr.maxlength]="customDayMax"
              [attr.aria-label]="t.customDayLabel"
              [placeholder]="t.customDayPlaceholder"
              [value]="store.customDayText()"
              (input)="ownDay($event)"
              (keydown.enter)="$event.preventDefault(); close(true)"
              class="field min-h-[44px] w-full px-md mt-sm text-center"
            />
          } @else {
            <!-- What is still to be typed shows in grey, with its colons, and the unit after it. -->
            <label class="dock-mask">
              <span aria-hidden="true">{{ ahead(id) }}</span>
              <span class="dock-typed" [class.at-end]="atEnd()">
                <span aria-hidden="true" class="dock-rest"
                  ><i>{{ text(id) }}</i
                  >{{ rest(id) }}<small>{{ unit(id) }}</small></span
                >
                <input
                  [id]="id + '-field'"
                  type="text"
                  [attr.inputmode]="id === 'distance' ? 'decimal' : 'numeric'"
                  autocomplete="off"
                  [attr.enterkeyhint]="id === 'distance' ? 'next' : 'done'"
                  [value]="text(id)"
                  (input)="typed(id, $event)"
                  (focus)="store.editing.set(id)"
                  (blur)="touch(id)"
                  (keyup)="caret()"
                  (click)="caret()"
                  (keydown.enter)="
                    $event.preventDefault(); id === 'distance' ? show('time') : close(true)
                  "
                  [attr.aria-label]="name(id)"
                  [attr.aria-invalid]="!!error(id)"
                  [attr.aria-describedby]="error(id) ? id + '-error' : null"
                  class="dock-value"
                  [class.is-fresh]="fresh()"
                />
              </span>
            </label>
            @if (error(id); as message) {
              <span
                [id]="id + '-error'"
                role="alert"
                class="block text-center font-label text-label-sm text-light-error dark:text-dark-error"
                >{{ message }}</span
              >
            }
          }
        </div>
      </section>
    }
    <div class="dock-rows">
      <div class="dock-group dock-chips">
        @for (id of metrics; track id) {
          <button
            type="button"
            [disabled]="!uses(id)"
            [attr.data-panel]="id"
            [attr.aria-expanded]="open() === id"
            (mousedown)="$event.preventDefault()"
            (click)="open() === id ? close(true) : show(id)"
            class="dock-cell dock-chip focus-ring"
            [class.is-off]="!shows(id)"
            [class.is-wrong]="wrong(id)"
          >
            <small
              >{{ tag(id) }}
              @if (uses(id)) {
                <svg class="dock-pencil" viewBox="0 0 24 24" aria-hidden="true">
                  <path [attr.d]="pencil" />
                </svg>
              }</small
            ><span class="sr-only">: </span>
            <b>{{ uses(id) ? value(id) : t.notUsed }}</b>
          </button>
        }
      </div>
      <div class="dock-under">
        <div class="dock-look">
          <div class="dock-colors">
            <app-color-row />
            <button
              #colorButton
              type="button"
              aria-haspopup="dialog"
              [attr.aria-pressed]="store.colorChoice() === 'custom'"
              [attr.aria-label]="
                t.customColor + (store.hasCustom() ? ': ' + store.customColor() : '')
              "
              [title]="t.customColor"
              (click)="store.startCustom(); colorDialog.show(colorButton)"
              class="press color-dot dock-tone focus-ring"
            >
              <span class="color-any">
                @if (store.hasCustom()) {
                  <i [style.background-color]="store.customColor()"></i>
                }
                @if (store.colorChoice() === 'custom') {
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
          </div>
          <button
            type="button"
            data-panel="opacity"
            [attr.aria-expanded]="open() === 'opacity'"
            [attr.aria-label]="t.opacityLabel + ': ' + store.opacity() + '%'"
            [title]="t.opacityLabel"
            (click)="open() === 'opacity' ? close(true) : show('opacity')"
            class="press dock-opacity focus-ring"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1a7 7 0 0 0 0 14Z" />
              <path
                d="M8 1h2.3v2.3H8zM10.3 3.3h2.4v2.4h-2.4zM8 5.7h2.3V8H8zM12.7 5.7H14.6A7 7 0 0 1 15 8h-2.3zM10.3 8h2.4v2.3h-2.4zM8 10.3h2.3v2.4H8zM10.3 12.7h2A7 7 0 0 1 10.3 14.6z"
              />
              <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="0.8" />
            </svg>
            {{ store.opacity() }}%
          </button>
          <app-color-dialog #colorDialog />
        </div>
        <app-export-bar />
      </div>
    </div>

    <!-- Says the value worked out from the one typed: the pace, or the time. -->
    <p role="status" aria-live="polite" class="sr-only">
      @if (store.given() === 'time') {
        {{ t.pace }}: {{ store.paceText() || '—' }} /km
      } @else {
        {{ t.time }}: {{ store.timeText() || '—' }}
      }
    </p>
  `,
})
export class EditorDock {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly metrics: Metric[] = ['distance', 'time', 'pace', 'weekday'];
  protected readonly pencil = 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4';
  protected readonly customDayMax = CUSTOM_DAY_MAX;
  protected readonly weekdays = computed(() => WEEKDAYS[this.i18n.lang()]);
  protected readonly short = computed(() => WEEKDAYS_SHORT[this.i18n.lang()]);

  protected readonly open = signal<Panel | null>(null);
  /** Where the panel starts, over its button. */
  protected readonly left = signal(0);

  /** Fields left with a wrong value: the error stays until it is fixed. */
  private readonly touched = signal<Partial<Record<Field, boolean>>>({});

  /** Whether the template has a place for it. */
  protected uses(metric: Metric): boolean {
    return !this.store.without().includes((metric === 'weekday' ? 'day' : metric) as ArtData);
  }

  /** Whether the artwork shows it: switched on, and part of the template. */
  protected shows(metric: Metric): boolean {
    return this.uses(metric) && this.store.visible()[metric];
  }

  protected error(field: Field): string | null {
    const code = this.store.errors()[field];
    if (!code || !this.touched()[field]) return null;
    return this.i18n.t().errors[code];
  }

  protected touch(field: Field): void {
    if (this.store.editing() === field) this.store.editing.set(null);
    this.touched.update((t) => ({ ...t, [field]: !!this.store.errors()[field] }));
    // Left as it is read everywhere else: 10 → 10,00. The official ones keep their decimals.
    const distance = this.store.distance();
    if (field !== 'distance' || distance === null) return;
    const lang = this.i18n.lang();
    this.store.distanceText.update((text) =>
      /[.,]\d{2,}$/.test(text) ? localizeDistance(text, lang) : formatDistance(distance, lang),
    );
  }

  protected input(field: Field, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'distance') this.store.distanceText.set(value);
    else if (field === 'time') this.store.setTime(value);
    else this.store.setPace(value);
    if (!this.store.errors()[field]) this.touched.update((t) => ({ ...t, [field]: false }));
  }

  /** Fields where the separator was typed by hand (120:00, 100,): they stay as written. */
  private readonly own: Partial<Record<Field, boolean>> = {};

  /** Just opened, in grey: the first digit takes the place of the whole value. */
  protected readonly fresh = signal(false);
  /** The cursor after the last digit, where a thicker one is drawn. */
  protected readonly atEnd = signal(true);

  /** Moving the cursor among the digits is correcting them: the value is no longer to be replaced. */
  protected caret(): void {
    const field = this.host.nativeElement.querySelector<HTMLInputElement>('.dock-value');
    if (!field || field !== document.activeElement) return;
    const end = field.value.length;
    this.atEnd.set(field.selectionStart === end && field.selectionEnd === end);
    if (!this.atEnd()) this.fresh.set(false);
  }

  /** Digits get their colons, or their decimal separator, as they are typed, wherever the cursor is. */
  protected typed(id: Field, event: Event): void {
    const field = event.target as HTMLInputElement;
    const { data, inputType, isComposing } = event as InputEvent;
    // The first thing typed after the old value takes its place; anywhere else, it corrects it.
    const old = this.text(id);
    const added = field.value.slice(old.length);
    if (
      this.fresh() &&
      inputType?.startsWith('insert') &&
      field.value.startsWith(old) &&
      field.selectionStart === field.value.length &&
      /\d/.test(added)
    )
      field.value = added;
    this.fresh.set(false);
    const byHand = !!inputType && inputType !== 'insertFromPaste' && !isComposing;
    const separator = id === 'distance' ? /[.,]/ : /:/;
    const separated = separator.test(field.value);
    if (!separated) this.own[id] = false;
    // A distance being corrected keeps its separator in place.
    else if (!byHand || (id === 'distance' && inputType.startsWith('delete'))) this.own[id] = true;
    else if (data && separator.test(data) && !this.own[id]) {
      // The ones added so far go: only the typed one counts.
      this.own[id] = true;
      const at = field.selectionStart ?? field.value.length;
      const digits = (text: string) => text.replace(/[:.,]/g, '');
      field.value = digits(field.value.slice(0, at)) + data + digits(field.value.slice(at));
    }
    if (byHand && !this.own[id] && /^[\d:.,]+$/.test(field.value)) {
      const from = field.selectionStart ?? field.value.length;
      const after = field.value.slice(from).replace(/\D/g, '').length;
      field.value =
        id === 'distance' ? maskDistance(field.value, this.i18n.lang()) : maskTime(field.value);
      // The cursor keeps the same digits after it.
      let at = field.value.length;
      for (let left = after; left > 0 && at > 0; at--) if (/\d/.test(field.value[at - 1])) left--;
      if (after && /\D/.test(field.value[at - 1] ?? '')) at--;
      field.setSelectionRange(at, at);
    }
    this.input(id, event);
  }

  /** Mask before what is typed: 00:00 → 00:05 → 05:53 → 55:30. */
  protected ahead(id: Field): string {
    const text = this.text(id);
    const mask = { distance: '', time: '00:00', pace: '0:00' }[id];
    return /^[\d:]*$/.test(text) && !this.own[id]
      ? mask.slice(0, Math.max(0, mask.length - text.length))
      : '';
  }
  /** Decimals still to be typed: 10 → 10,00. */
  protected rest(id: Field): string {
    if (id !== 'distance') return '';
    const comma = this.i18n.lang() === 'en' ? '.' : ',';
    const [whole, decimals] = this.text(id).split(/[.,]/);
    if (!whole) return `0${comma}00`;
    return decimals === undefined ? `${comma}00` : '00'.slice(decimals.length);
  }
  protected unit(id: Field): string {
    if (id === 'distance') return 'km';
    if (id === 'pace') return 'min/km';
    return this.text(id).split(':').length > 2 ? 'h' : 'min';
  }

  protected name(id: Panel): string {
    const t = this.i18n.t();
    if (id === 'opacity') return t.opacityLabel;
    return { distance: t.distanceLabel, time: t.time, pace: `${t.pace} (/km)`, weekday: t.day }[id];
  }
  protected tag(id: Metric): string {
    const t = this.i18n.t();
    return { distance: t.distance, time: t.time, pace: t.pace, weekday: t.day }[id];
  }
  protected text(id: 'distance' | 'time' | 'pace'): string {
    if (id === 'distance') return this.store.distanceText();
    return id === 'time' ? this.store.timeText() : this.store.paceText();
  }
  protected value(id: Metric): string {
    if (id === 'weekday')
      return this.store.weekday() === CUSTOM_DAY
        ? this.store.customDayText()
        : this.weekdays()[this.store.weekday()];
    const text = this.text(id) || '–';
    return id === 'distance' ? `${text} km` : id === 'pace' ? `${text} /km` : text;
  }
  protected wrong(id: Metric): boolean {
    return id !== 'weekday' && !!this.error(id);
  }
  /** Emptying the own text goes back to today. */
  protected ownDay(event: Event): void {
    this.store.customDayText.set((event.target as HTMLInputElement).value);
    this.store.weekday.set(this.store.customDayText().trim() ? CUSTOM_DAY : new Date().getDay());
  }

  protected show(id: Panel): void {
    const root = this.host.nativeElement;
    const chip = root.querySelector<HTMLElement>(`[data-panel=${id}]`)!;
    const box = root.getBoundingClientRect();
    const button = chip.getBoundingClientRect();
    // The data panel starts with its cell; the opacity one is centred over its small button.
    const from = id === 'opacity' ? button.left + (button.width - PANEL) / 2 : button.left;
    this.left.set(Math.max(0, Math.min(from - box.left, box.width - PANEL)));
    this.settle();
    this.open.set(id);
    // Its separator is already there: correcting it does not move it.
    if (id === 'distance') this.own.distance = true;
    // In the same tap, or phones do not bring the keyboard.
    this.cdr.detectChanges();
    const field = root.querySelector<HTMLInputElement>('.dock-value, .dock-panel .slider');
    field?.focus({ preventScroll: true });
    // Not selected (Jose, 2026-12-31): the cursor waits at the end.
    if (field?.type === 'text') field.setSelectionRange(field.value.length, field.value.length);
    this.fresh.set(true);
    this.atEnd.set(true);
    // From one value to the next the field is the same element: it gets no focus event.
    if (id === 'distance' || id === 'time' || id === 'pace') this.store.editing.set(id);
  }

  /** Leaves the field being edited, with its error if it has one. */
  private settle(): void {
    const id = this.open();
    if (id === 'distance' || id === 'time' || id === 'pace') this.touch(id);
  }

  /** Back: the focus returns to its button, unless something else was pressed. */
  protected close(back = false): void {
    const id = this.open();
    this.settle();
    this.open.set(null);
    if (back) this.host.nativeElement.querySelector<HTMLElement>(`[data-panel=${id}]`)?.focus();
  }
  protected escape(): void {
    if (this.open()) this.close(true);
  }
  protected pressed(event: Event): void {
    if (this.open() && !(event.target as Element).closest('.dock-panel, [data-panel]'))
      this.close();
  }

  protected setOpacity(event: Event): void {
    this.store.opacity.set(Number((event.target as HTMLInputElement).value));
  }
}
