import { Injectable, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { Lang, WEEKDAYS } from '../core/i18n';
import {
  distanceError,
  artDistance,
  customDayLabel,
  formatDistance,
  formatDuration,
  localizeDistance,
  paceError,
  paceSeconds,
  parseDistance,
  parsePace,
  parseTime,
  timeAtPace,
  timeError,
} from './activity';
import { ArtModel, DEFAULT_TEMPLATE, TEMPLATES, TemplateId, templateInfo } from './artwork';

/** Weekday select value for a custom text instead of a weekday (Jose, 2026-12-09). */
export const CUSTOM_DAY = 7;
/** Longest custom day text: the templates shrink it to fit, this keeps it a headline. */
export const CUSTOM_DAY_MAX = 28;

/** Data that can be hidden. */
export type Metric = 'weekday' | 'distance' | 'time' | 'pace';

/** Artwork colour presets of the final Stitch export; Bone is the initial one. */
export const PRESETS = [
  { id: 'white', hex: '#FFFFFF' },
  { id: 'bone', hex: '#E8E5DC' },
  { id: 'graphite', hex: '#525252' },
  { id: 'ink', hex: '#171717' },
] as const;

export type ColorChoice = (typeof PRESETS)[number]['id'] | 'custom';

/** The custom picker starts on white (Jose, 2026-12-09). */
const DEFAULT_CUSTOM = '#FFFFFF';

const ALL_VISIBLE: Record<Metric, boolean> = {
  weekday: true,
  distance: true,
  time: true,
  pace: true,
};

/**
 * Editor state. Lives for the whole page view: theme and language changes never touch it.
 * Nothing is stored: a reload starts clean (Jose, 2026-12-27).
 */
@Injectable({ providedIn: 'root' })
export class EditorStore {
  private readonly i18n = inject(LanguageService);

  // Activity (raw text as typed, so a half-typed value is never rewritten under the cursor).
  // Starts filled with an example the user edits: 10 km and 55:00 (Jose, 2026-12-10).
  readonly distanceText = signal(formatDistance(10, this.i18n.lang()));
  /** 0–6 as Date.getDay(), or CUSTOM_DAY: the user's own text replaces the weekday. */
  readonly weekday = signal(new Date().getDay());
  /** Free text for the day slot (a race name, «CURSA DE LA MERCÈ»…), used when weekday is CUSTOM_DAY. */
  readonly customDayText = signal('');

  // Template and style.
  readonly template = signal<TemplateId>(DEFAULT_TEMPLATE);
  readonly colorChoice = signal<ColorChoice>('white');
  /** Last custom tone; picking a preset keeps it, so Custom brings it back. */
  readonly customColor = signal(DEFAULT_CUSTOM);
  /** Whether a custom tone has been chosen: from then on it has its place among the colours. */
  readonly hasCustom = signal(false);
  readonly opacity = signal(100);
  readonly visible = signal<Record<Metric, boolean>>({ ...ALL_VISIBLE });

  /**
   * Time and pace give each other: the last one typed stays as written and the other is worked out,
   * also when the distance changes (Jose, 2026-12-28).
   */
  readonly given = signal<'time' | 'pace'>('time');
  private readonly typedTime = signal('55:00');
  private readonly typedPace = signal('');

  readonly distance = computed(() => parseDistance(this.distanceText()));
  private readonly givenTime = computed(() => parseTime(this.typedTime()));
  private readonly givenPace = computed(() => parsePace(this.typedPace()));

  /** Field being typed in: a half-typed value must not take its data off the artwork. */
  readonly editing = signal<'distance' | 'time' | 'pace' | null>(null);
  private readonly lastDistance = linkedSignal<number | null, number | null>({
    source: this.distance,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });
  private readonly lastTime = linkedSignal<number | null, number | null>({
    source: this.givenTime,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });
  private readonly lastPace = linkedSignal<number | null, number | null>({
    source: this.givenPace,
    computation: (value, previous) => value ?? previous?.value ?? null,
  });
  /** What the artwork shows: while its field is edited, the last valid value. */
  private readonly shownDistance = computed(() => {
    const last = this.lastDistance();
    return this.editing() === 'distance' ? last : this.distance();
  });
  private readonly shownSeconds = computed(() => {
    const last = this.lastTime();
    if (this.given() === 'time') return this.editing() === 'time' ? last : this.givenTime();
    const distance = this.shownDistance();
    const pace = this.shownPace();
    return distance !== null && pace !== null ? timeAtPace(distance, pace) : null;
  });
  private readonly shownPace = computed((): number | null => {
    const last = this.lastPace();
    if (this.given() === 'pace') return this.editing() === 'pace' ? last : this.givenPace();
    const distance = this.shownDistance();
    const seconds = this.shownSeconds();
    return distance !== null && seconds !== null ? paceSeconds(distance, seconds) : null;
  });
  readonly pace = computed(() => {
    const pace = this.shownPace();
    return pace === null ? null : formatDuration(pace);
  });

  /** Text of both fields: as typed, or worked out from the other one. */
  readonly timeText = computed(() => {
    if (this.given() === 'time') return this.typedTime();
    const seconds = this.shownSeconds();
    return seconds === null ? '' : formatDuration(seconds);
  });
  readonly paceText = computed(() =>
    this.given() === 'pace' ? this.typedPace() : (this.pace() ?? ''),
  );

  readonly errors = computed(() => ({
    distance: distanceError(this.distanceText()),
    time: this.given() === 'time' ? timeError(this.typedTime()) : null,
    pace: this.given() === 'pace' ? paceError(this.typedPace()) : null,
  }));

  readonly color = computed(() => {
    const choice = this.colorChoice();
    return choice === 'custom' ? this.customColor() : PRESETS.find((p) => p.id === choice)!.hex;
  });

  /** Whether the artwork reads better on a dark backdrop than on a light one (WCAG luminance). */
  readonly onDark = computed(() => {
    const hex = this.color();
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18;
  });

  readonly requiredValid = computed(
    () =>
      this.distance() !== null &&
      (this.given() === 'time' ? this.givenTime() : this.givenPace()) !== null,
  );
  /** Whether any data is left on the artwork: with everything hidden, some templates are blank. */
  readonly hasData = computed(() => {
    const { day, distance, time, pace } = this.art();
    return [day, distance, time, pace].some((value) => value !== null);
  });
  readonly canExport = computed(() => this.requiredValid() && this.opacity() > 0 && this.hasData());

  /** Data the current template leaves out. */
  readonly without = computed(() => templateInfo(this.template()).without ?? []);

  readonly art = computed(() => this.artFor(this.template()));

  /** One per template, kept until its data change: only then is it drawn again. */
  private readonly arts = new Map(
    TEMPLATES.map(({ id }) => [id, computed(() => this.compose(id))] as const),
  );

  /** The user's artwork in any template (the current one, and the thumbnails). */
  artFor(template: TemplateId): ArtModel {
    return this.arts.get(template)!();
  }

  private compose(template: TemplateId): ArtModel {
    const lang = this.i18n.lang();
    const vis = this.visible();
    const distance = this.shownDistance();
    const seconds = this.shownSeconds();
    const without = templateInfo(template).without ?? [];
    return {
      template,
      day: vis.weekday && !without.includes('day') ? this.dayText(lang) : null,
      dayPlain: vis.weekday && !without.includes('day') ? this.plainDay(lang) : null,
      distance:
        vis.distance && distance !== null && !without.includes('distance')
          ? artDistance(distance)
          : null,
      time:
        vis.time && seconds !== null && !without.includes('time') ? formatDuration(seconds) : null,
      pace: vis.pace && !without.includes('pace') ? this.pace() : null,
      labels: this.i18n.t().art,
    };
  }

  constructor() {
    // A language change rewrites the distance with that language's decimal separator.
    let previous: Lang = this.i18n.lang();
    effect(() => {
      const lang = this.i18n.lang();
      if (lang === previous) return;
      previous = lang;
      this.distanceText.update((text) => localizeDistance(text, lang));
    });
  }

  setTime(text: string): void {
    this.typedTime.set(text);
    this.given.set('time');
  }

  setPace(text: string): void {
    this.typedPace.set(text);
    this.given.set('pace');
  }

  toggle(metric: Metric): void {
    this.visible.update((v) => ({ ...v, [metric]: !v[metric] }));
  }

  /** Before the picker opens: the custom tone, or the current colour to start from. */
  startCustom(): void {
    if (this.hasCustom()) this.colorChoice.set('custom');
    else this.customColor.set(this.color());
  }

  /** Applies a HEX typed or picked for the custom colour; returns false if it is not #RRGGBB. */
  setCustomColor(value: string): boolean {
    const hex = (value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`).toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(hex)) return false;
    this.customColor.set(hex);
    this.hasCustom.set(true);
    this.colorChoice.set('custom');
    return true;
  }

  /** The day slot: the weekday, or the custom text (empty custom text leaves the slot empty). */
  private dayText(lang: Lang): string | null {
    if (this.weekday() !== CUSTOM_DAY)
      return WEEKDAYS[lang][this.weekday()].toLocaleUpperCase(lang);
    return customDayLabel(this.customDayText(), lang);
  }

  /** The same slot as people write it: Domingo, Marató de Barcelona. */
  private plainDay(lang: Lang): string | null {
    if (this.weekday() !== CUSTOM_DAY) return WEEKDAYS[lang][this.weekday()];
    return this.customDayText().trim().replace(/\s+/g, ' ') || null;
  }
}
