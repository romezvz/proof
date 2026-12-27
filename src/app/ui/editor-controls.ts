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
import { ArtData, TEMPLATES, paceMarks } from '../editor/artwork';
import { ColorPicker } from './color-picker';
import { TemplateThumb } from './template-thumb';

const TABS = ['data', 'template', 'style'] as const;
type Tab = (typeof TABS)[number];

type Field = 'distance' | 'time';

/** The editor's controls, one group at a time: Data, Template and Style (tabs like the ones in AXIS). */
@Component({
  selector: 'app-editor-controls',
  host: { class: 'min-h-0 flex flex-col gap-lg split:flex-1' },
  imports: [ColorPicker, TemplateThumb],
  templateUrl: './editor-controls.html',
})
export class EditorControls {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  protected readonly presets = PRESETS;
  protected readonly templates = TEMPLATES;
  protected readonly tabs = TABS;
  /** Written as in the artwork: 5’30”. */
  protected readonly pace = computed(() => {
    const pace = this.store.pace();
    return pace ? paceMarks(pace) : '—';
  });
  protected readonly tab = signal<Tab>('data');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');

  /** Fields left with a wrong value: the error stays until it is fixed. */
  protected readonly touched = signal<Partial<Record<Field, boolean>>>({});

  protected readonly weekdays = computed(() => WEEKDAYS[this.i18n.lang()]);

  /** Data that can be hidden, among what the template shows. */
  protected readonly switches = computed(() => {
    const t = this.i18n.t();
    const list: { metric: Metric; label: string }[] = [
      { metric: 'distance', label: t.distance },
      { metric: 'time', label: t.time },
      { metric: 'pace', label: t.pace },
    ];
    const without = this.store.without();
    const shown = list.filter((s) => !without.includes(s.metric as ArtData));
    return without.includes('day')
      ? shown
      : [{ metric: 'weekday' as Metric, label: t.day }, ...shown];
  });

  /** Black or white, whichever reads better on the custom swatch. */
  protected readonly contrast = computed(() => {
    const hex = this.store.customColor();
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#171717' : '#FFFFFF';
  });

  constructor() {
    // The strip opens on the current template, which may be past the edge of a phone.
    effect(() => {
      const strip = this.strip()?.nativeElement;
      const current = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (strip && current) {
        strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
        // From 1024 px the templates are a grid and the panel scrolls.
        const panel = strip.parentElement!;
        if (strip.scrollWidth <= strip.clientWidth)
          panel.scrollTop = current.offsetTop - (panel.clientHeight - current.offsetHeight) / 2;
      }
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
    const target = {
      distance: this.store.distanceText,
      time: this.store.timeText,
    }[field];
    target.set(value);
    if (!this.store.errors()[field]) this.touched.update((t) => ({ ...t, [field]: false }));
  }

  /** Set once a colon is typed by hand (120:00): the field stays as written until emptied. */
  private ownColons = false;

  /** Time: digits get their colons as they are typed, wherever the cursor is. */
  protected inputTime(event: Event): void {
    const field = event.target as HTMLInputElement;
    const { data, inputType, isComposing } = event as InputEvent;
    const typed = !!inputType && inputType !== 'insertFromPaste' && !isComposing;
    if (!field.value) this.ownColons = false;
    else if (!typed) this.ownColons = field.value.includes(':');
    else if (data === ':' && !this.ownColons) {
      // The colons added so far go: only the typed ones count.
      this.ownColons = true;
      const at = field.selectionStart ?? field.value.length;
      const digits = (text: string) => text.replace(/:/g, '');
      field.value = digits(field.value.slice(0, at)) + ':' + digits(field.value.slice(at));
    }
    if (typed && !this.ownColons && /^[\d:]+$/.test(field.value)) {
      const from = field.selectionStart ?? field.value.length;
      const after = field.value.slice(from).replace(/\D/g, '').length;
      field.value = maskTime(field.value);
      // The cursor keeps the same digits after it.
      let at = field.value.length;
      for (let left = after; left > 0 && at > 0; at--) if (field.value[at - 1] !== ':') left--;
      if (after && field.value[at - 1] === ':') at--;
      field.setSelectionRange(at, at);
    }
    this.input('time', event);
  }

  protected setWeekday(event: Event): void {
    this.store.weekday.set(Number((event.target as HTMLSelectElement).value));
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
