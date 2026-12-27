import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { WEEKDAYS } from '../core/i18n';
import { CUSTOM_DAY, CUSTOM_DAY_MAX, EditorStore, Metric, PRESETS } from '../editor/editor.store';
import { TEMPLATES, paceMarks } from '../editor/artwork';
import { ColorPicker } from './color-picker';
import { TemplateThumb } from './template-thumb';

const TABS = ['data', 'template', 'style'] as const;
type Tab = (typeof TABS)[number];

type Field = 'distance' | 'time' | 'elev';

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

  protected readonly moreOpen = signal(false);
  /** Fields left at least once: their errors show from then on. */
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
    return this.store.without().includes('day')
      ? list
      : [{ metric: 'weekday' as Metric, label: t.day }, ...list];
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
      if (strip && current)
        strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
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
    this.touched.update((t) => ({ ...t, [field]: true }));
  }

  protected input(field: Field, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const target = {
      distance: this.store.distanceText,
      time: this.store.timeText,
      elev: this.store.elevText,
    }[field];
    target.set(value);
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
  }

  protected setOpacity(event: Event): void {
    this.store.opacity.set(Number((event.target as HTMLInputElement).value));
  }
}
