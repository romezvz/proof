import { Component, computed, inject, output, signal } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { WEEKDAYS } from '../core/i18n';
import { CUSTOM_DAY, CUSTOM_DAY_MAX, EditorStore, Metric, OptionalMetric, PRESETS } from '../editor/editor.store';
import { TEMPLATES, templateInfo, templateThumb } from '../editor/artwork';
import { ColorPicker } from './color-picker';

type Field = 'distance' | 'time' | OptionalMetric;

/** Activity, Template and Style sections (same flow on mobile and desktop). */
@Component({
  selector: 'app-editor-controls',
  host: { class: 'flex flex-col gap-lg' },
  imports: [ColorPicker],
  templateUrl: './editor-controls.html',
})
export class EditorControls {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  protected readonly presets = PRESETS;
  protected readonly thumb = templateThumb;
  protected readonly count = String(TEMPLATES.length);
  protected readonly current = computed(() => templateInfo(this.store.template()));
  /** The template card asks the page to open the gallery. */
  readonly changeTemplate = output<void>();

  protected readonly moreOpen = signal(false);
  /** Fields left at least once: their errors show from then on. */
  protected readonly touched = signal<Partial<Record<Field, boolean>>>({});

  protected readonly weekdays = computed(() => WEEKDAYS[this.i18n.lang()]);

  /** Visibility switches: fixed ones, then optional metrics that have a value. */
  protected readonly switches = computed(() => {
    const t = this.i18n.t();
    const optional = this.store.optionalValues();
    const list: { metric: Metric; label: string }[] = [
      { metric: 'weekday', label: t.showWeekday },
      { metric: 'distance', label: t.distance },
      { metric: 'time', label: t.time },
      { metric: 'pace', label: t.pace },
    ];
    if (optional.elev !== null) list.push({ metric: 'elev', label: t.elevGain });
    if (optional.cal !== null) list.push({ metric: 'cal', label: t.calories });
    if (optional.maxElev !== null) list.push({ metric: 'maxElev', label: t.maxElev });
    return list;
  });

  /** Black or white, whichever reads better on the custom swatch. */
  protected readonly contrast = computed(() => {
    const hex = this.store.customColor();
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#171717' : '#FFFFFF';
  });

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
      cal: this.store.calText,
      maxElev: this.store.maxElevText,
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
