import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { WEEKDAYS } from '../core/i18n';
import {
  CUSTOM_DAY,
  CUSTOM_DAY_MAX,
  ColorChoice,
  EditorStore,
  Metric,
  PRESETS,
} from '../editor/editor.store';
import { maskTime } from '../editor/activity';
import { ArtData, TEMPLATES } from '../editor/artwork';
import { ColorPicker } from './color-picker';
import { DataSwitch } from './data-switch';
import { TemplateThumb } from './template-thumb';

const TABS = ['data', 'template', 'style'] as const;
type Tab = (typeof TABS)[number];

type Field = 'distance' | 'time' | 'pace';

/** The editor's controls, one group at a time: Data, Template and Style (tabs like the ones in AXIS). */
@Component({
  selector: 'app-editor-controls',
  host: { class: 'min-h-0 flex flex-col gap-lg lg:gap-xl split:flex-1' },
  imports: [ColorPicker, DataSwitch, TemplateThumb],
  templateUrl: './editor-controls.html',
})
export class EditorControls {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  protected readonly presets = PRESETS;
  protected readonly templates = TEMPLATES;
  protected readonly tabs = TABS;
  protected readonly tab = signal<Tab>('data');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly grid = viewChild<ElementRef<HTMLElement>>('grid');

  /** Fields left with a wrong value: the error stays until it is fixed. */
  protected readonly touched = signal<Partial<Record<Field, boolean>>>({});

  protected readonly weekdays = computed(() => WEEKDAYS[this.i18n.lang()]);

  /** Whether the template has a place for it. */
  protected uses(metric: Metric): boolean {
    return !this.store.without().includes((metric === 'weekday' ? 'day' : metric) as ArtData);
  }

  /** Whether the artwork shows it: switched on, and part of the template. */
  protected shows(metric: Metric): boolean {
    return this.uses(metric) && this.store.visible()[metric];
  }

  /** Black or white, whichever reads better on the custom swatch. */
  protected readonly contrast = computed(() => {
    const hex = this.store.customColor();
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#171717' : '#FFFFFF';
  });

  constructor() {
    // On low screens the panel scrolls: it opens on the current template.
    effect(() => {
      const grid = this.grid()?.nativeElement;
      const current = grid?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!grid || !current) return;
      const panel = grid.parentElement!;
      panel.scrollTop = current.offsetTop - (panel.clientHeight - current.offsetHeight) / 2;
    });
  }

  /** Arrow keys, Home and End move between tabs. */
  protected onTabKey(event: KeyboardEvent): void {
    const at = TABS.indexOf(this.tab());
    const last = TABS.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.tab.set(TABS[next]);
    this.host.nativeElement.querySelector<HTMLElement>('#tab-' + TABS[next])?.focus();
  }

  protected error(field: Field): string | null {
    const code = this.store.errors()[field];
    if (!code || !this.touched()[field]) return null;
    return this.i18n.t().errors[code];
  }

  protected touch(field: Field): void {
    if (this.store.editing() === field) this.store.editing.set(null);
    this.touched.update((t) => ({ ...t, [field]: !!this.store.errors()[field] }));
  }

  protected input(field: Field, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'distance') this.store.distanceText.set(value);
    else if (field === 'time') this.store.setTime(value);
    else this.store.setPace(value);
    if (!this.store.errors()[field]) this.touched.update((t) => ({ ...t, [field]: false }));
  }

  /** Fields where a colon was typed by hand (120:00): they stay as written until emptied. */
  private readonly ownColons: Partial<Record<Field, boolean>> = {};

  /** Time and pace: digits get their colons as they are typed, wherever the cursor is. */
  protected inputTime(id: 'time' | 'pace', event: Event): void {
    const field = event.target as HTMLInputElement;
    const { data, inputType, isComposing } = event as InputEvent;
    const typed = !!inputType && inputType !== 'insertFromPaste' && !isComposing;
    if (!field.value) this.ownColons[id] = false;
    else if (!typed) this.ownColons[id] = field.value.includes(':');
    else if (data === ':' && !this.ownColons[id]) {
      // The colons added so far go: only the typed ones count.
      this.ownColons[id] = true;
      const at = field.selectionStart ?? field.value.length;
      const digits = (text: string) => text.replace(/:/g, '');
      field.value = digits(field.value.slice(0, at)) + ':' + digits(field.value.slice(at));
    }
    if (typed && !this.ownColons[id] && /^[\d:]+$/.test(field.value)) {
      const from = field.selectionStart ?? field.value.length;
      const after = field.value.slice(from).replace(/\D/g, '').length;
      field.value = maskTime(field.value);
      // The cursor keeps the same digits after it.
      let at = field.value.length;
      for (let left = after; left > 0 && at > 0; at--) if (field.value[at - 1] !== ':') left--;
      if (after && field.value[at - 1] === ':') at--;
      field.setSelectionRange(at, at);
    }
    this.input(id, event);
  }

  protected setWeekday(event: Event): void {
    const day = Number((event.target as HTMLSelectElement).value);
    this.store.weekday.set(day);
    // On low screens the field for the own text opens past the edge of the panel.
    if (day === CUSTOM_DAY)
      requestAnimationFrame(() =>
        this.host.nativeElement
          .querySelector('input[maxlength]')
          ?.scrollIntoView({ block: 'nearest' }),
      );
  }

  protected readonly customDay = CUSTOM_DAY;
  protected readonly customDayMax = CUSTOM_DAY_MAX;

  protected setCustomDay(event: Event): void {
    this.store.customDayText.set((event.target as HTMLInputElement).value);
  }

  protected pickCustom(): void {
    this.store.colorChoice.set('custom');
    // On low screens the picker opens past the edge of the panel.
    requestAnimationFrame(() =>
      this.host.nativeElement
        .querySelector('#custom-picker-panel')
        ?.scrollIntoView({ block: 'nearest' }),
    );
  }

  /** Radio group keys: arrows, Home and End choose and move the focus. */
  protected onColorKey(event: KeyboardEvent): void {
    const choices: ColorChoice[] = [...PRESETS.map((p) => p.id), 'custom'];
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
    if (choices[next] === 'custom') this.pickCustom();
    else this.store.colorChoice.set(choices[next]);
    this.host.nativeElement.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  }

  protected setOpacity(event: Event): void {
    this.store.opacity.set(Number((event.target as HTMLInputElement).value));
  }
}
