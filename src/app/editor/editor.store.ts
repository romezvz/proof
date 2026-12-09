import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { Lang, WEEKDAYS } from '../core/i18n';
import {
  distanceError,
  artDistance,
  artInteger,
  customDayLabel,
  formatDistance,
  formatDuration,
  integerError,
  paceSeconds,
  parseDistance,
  parseInteger,
  parseTime,
  timeError,
} from './activity';
import { ArtModel, DEFAULT_TEMPLATE, TemplateId } from './artwork';

export type OptionalMetric = 'elev' | 'cal' | 'maxElev';
/** Weekday select value for a custom text instead of a weekday (Jose, 2026-12-09). */
export const CUSTOM_DAY = 7;
/** Longest custom day text: the templates shrink it to fit, this keeps it a headline. */
export const CUSTOM_DAY_MAX = 28;

export type Metric = 'weekday' | 'distance' | 'time' | 'pace' | OptionalMetric;

/** Artwork colour presets of the final Stitch export; Bone is the initial one. */
export const PRESETS = [
  { id: 'white', hex: '#FFFFFF' },
  { id: 'bone', hex: '#E8E5DC' },
  { id: 'graphite', hex: '#525252' },
  { id: 'ink', hex: '#171717' },
] as const;

export type ColorChoice = (typeof PRESETS)[number]['id'] | 'custom';

/** Initial custom tone: the one shown in the Stitch custom colour screen. */
/** The custom picker starts on white (Jose, 2026-12-09). */
const DEFAULT_CUSTOM = '#FFFFFF';

const ALL_VISIBLE: Record<Metric, boolean> = {
  weekday: true,
  distance: true,
  time: true,
  pace: true,
  elev: true,
  cal: true,
  maxElev: true,
};

/**
 * Editor state. Lives for the whole page view: theme and language changes never touch it.
 * Only theme and language are persisted (handoff: the MVP is local and keeps no activity data).
 */
@Injectable({ providedIn: 'root' })
export class EditorStore {
  private readonly i18n = inject(LanguageService);

  // Activity (raw text as typed, so a half-typed value is never rewritten under the cursor).
  // Starts filled with an example the user edits: 10 km, 55:00, 10 m of elevation (Jose, 2026-12-09).
  readonly distanceText = signal(formatDistance(10, this.i18n.lang()));
  readonly timeText = signal('55:00');
  /** 0–6 as Date.getDay(), or CUSTOM_DAY: the user's own text replaces the weekday. */
  readonly weekday = signal(new Date().getDay());
  /** Free text for the day slot (a race name, «CURSA DE LA MERCÈ»…), used when weekday is CUSTOM_DAY. */
  readonly customDayText = signal('');
  readonly elevText = signal('10');
  readonly calText = signal('');
  readonly maxElevText = signal('');

  // Template and style.
  readonly template = signal<TemplateId>(DEFAULT_TEMPLATE);
  readonly colorChoice = signal<ColorChoice>('bone');
  /** Last custom tone; picking a preset keeps it, so Custom brings it back. */
  readonly customColor = signal(DEFAULT_CUSTOM);
  readonly opacity = signal(100);
  readonly visible = signal<Record<Metric, boolean>>({ ...ALL_VISIBLE });

  readonly distance = computed(() => parseDistance(this.distanceText()));
  readonly seconds = computed(() => parseTime(this.timeText()));
  readonly pace = computed(() => {
    const d = this.distance();
    const s = this.seconds();
    return d !== null && s !== null ? formatDuration(paceSeconds(d, s)) : null;
  });

  readonly errors = computed(() => ({
    distance: distanceError(this.distanceText()),
    time: timeError(this.timeText()),
    elev: integerError(this.elevText()),
    cal: integerError(this.calText()),
    maxElev: integerError(this.maxElevText()),
  }));

  /** Optional metrics with a valid value: only these get a visibility switch. */
  readonly optionalValues = computed<Record<OptionalMetric, number | null>>(() => ({
    elev: parseInteger(this.elevText()),
    cal: parseInteger(this.calText()),
    maxElev: parseInteger(this.maxElevText()),
  }));

  readonly color = computed(() => {
    const choice = this.colorChoice();
    return choice === 'custom'
      ? this.customColor()
      : PRESETS.find((p) => p.id === choice)!.hex;
  });

  readonly requiredValid = computed(() => this.distance() !== null && this.seconds() !== null);
  readonly canExport = computed(() => this.requiredValid() && this.opacity() > 0);

  readonly art = computed<ArtModel>(() => {
    const lang = this.i18n.lang();
    const vis = this.visible();
    const optional = this.optionalValues();
    const distance = this.distance();
    const seconds = this.seconds();
    const value = (on: boolean, n: number | null) => (on && n !== null ? artInteger(n) : null);
    return {
      template: this.template(),
      day: vis.weekday ? this.dayText(lang) : null,
      distance: vis.distance && distance !== null ? artDistance(distance) : null,
      time: vis.time && seconds !== null ? formatDuration(seconds) : null,
      pace: vis.pace ? this.pace() : null,
      elev: value(vis.elev, optional.elev),
      kcal: value(vis.cal, optional.cal),
      maxAlt: value(vis.maxElev, optional.maxElev),
      labels: this.i18n.t().art,
    };
  });

  constructor() {
    // A language change rewrites a valid distance with that language's decimal separator.
    let previous: Lang = this.i18n.lang();
    effect(() => {
      const lang = this.i18n.lang();
      if (lang === previous) return;
      previous = lang;
      const d = untracked(this.distance);
      if (d !== null) this.distanceText.set(formatDistance(d, lang));
    });

    // Removing an optional value removes its switch; a new value starts visible again.
    effect(() => {
      const optional = this.optionalValues();
      const vis = untracked(this.visible);
      const reset = (Object.keys(optional) as OptionalMetric[]).filter(
        (k) => optional[k] === null && !vis[k],
      );
      if (reset.length) {
        this.visible.update((v) => ({ ...v, ...Object.fromEntries(reset.map((k) => [k, true])) }));
      }
    });
  }

  toggle(metric: Metric): void {
    this.visible.update((v) => ({ ...v, [metric]: !v[metric] }));
  }

  /** Applies a HEX typed or picked for the custom colour; returns false if it is not #RRGGBB. */
  setCustomColor(value: string): boolean {
    const hex = (value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`).toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(hex)) return false;
    this.customColor.set(hex);
    this.colorChoice.set('custom');
    return true;
  }

  /** The day slot: the weekday, or the custom text (empty custom text leaves the slot empty). */
  private dayText(lang: Lang): string | null {
    if (this.weekday() !== CUSTOM_DAY) return WEEKDAYS[lang][this.weekday()].toLocaleUpperCase(lang);
    return customDayLabel(this.customDayText(), lang);
  }
}
