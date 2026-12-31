import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { WEEKDAYS } from '../core/i18n';
import { LanguageService } from '../core/language.service';
import { ThemeService } from '../core/theme.service';
import { artDistance, formatDuration, localizeDistance, paceSeconds } from '../editor/activity';
import { ArtModel, TemplateId, loadArtFonts } from '../editor/artwork';
import { ArtworkCanvas } from '../ui/artwork-canvas';
import { neighbours } from '../ui/neighbours';
import { Preferences } from '../ui/preferences';
import { Wordmark } from '../ui/wordmark';

interface Run {
  template: TemplateId;
  distance: number;
  seconds: number;
  /** Day of the week; without it, the run is a marathon and says so. */
  weekday?: number;
}

/**
 * Example runs, ordered so that neighbours look different. The first is the one the editor opens
 * with: same template, data, day and colour.
 */
const RUNS: readonly Run[] = [
  { template: 'headline-pace', distance: 10, seconds: 3300, weekday: new Date().getDay() },
  { template: 'stamp', distance: 5, seconds: 1575, weekday: 5 },
  { template: 'echo', distance: 21.1, seconds: 6752, weekday: 6 },
  { template: 'editorial', distance: 8, seconds: 2720, weekday: 3 },
  { template: 'handwritten', distance: 7, seconds: 2415, weekday: 2 },
  { template: 'bib', distance: 42.2, seconds: 13500 },
];

/** Tiles at each side of the current one, at least: there from the first paint, still without artwork. */
const SIDE = 4;
/** Rhythm of the sentence, in ms. */
const TYPE = 48;
const ERASE = 16;
const DATUM = 140;
const HOLD = 2600;

const runAt = (index: number) => ((index % RUNS.length) + RUNS.length) % RUNS.length;

/**
 * Home page: a sentence says a run and its artwork grows with every datum, in a strip that keeps
 * the finished ones in sight. Language and theme are the editor's own (same services, same saved
 * choice).
 */
@Component({
  selector: 'app-root',
  imports: [ArtworkCanvas, Preferences, Wordmark],
  host: {
    class:
      'min-h-[100dvh] flex flex-col overflow-x-clip bg-light-surface dark:bg-dark-surface pt-[env(safe-area-inset-top)] pb-[max(clamp(12px,2.8dvh,24px),env(safe-area-inset-bottom))] px-[max(clamp(16px,20vw_-_48px,24px),env(safe-area-inset-left))] md:px-2xl',
  },
  template: `
    @let t = i18n.t();
    @let l = t.landing;
    <header
      class="shrink-0 w-full lg:max-w-6xl lg:mx-auto py-lg flex items-center justify-between gap-lg"
    >
      <app-wordmark />
      <div class="flex items-center gap-lg">
        <app-preferences />
      </div>
    </header>

    <main
      class="flex-1 flex flex-col justify-center w-full md:max-w-[720px] md:mx-auto lg:max-w-6xl"
    >
      <section [attr.aria-label]="l.showcase" class="shrink-0 pt-sm">
        <p
          aria-hidden="true"
          class="landing-sentence mt-0 mb-[clamp(12px,2.6dvh,24px)] font-body text-headline-md lg:text-[24px] lg:leading-8 font-medium text-center whitespace-nowrap tabular-nums text-light-on-surface dark:text-dark-primary"
          [class.is-still]="!playing()"
          [textContent]="sentence()"
        ></p>

        <div
          #strip
          class="landing-strip"
          role="img"
          [attr.aria-label]="l.showcase"
          [attr.data-at]="at()"
        >
          <div class="landing-track" [style.--at]="at()">
            @for (tile of tiles(); track tile.index) {
              <div
                class="landing-tile"
                [class]="
                  tile.current
                    ? 'is-current bg-card-dark dark:bg-card-light'
                    : 'bg-card-light dark:bg-card-raised'
                "
                [style.--index]="tile.index"
              >
                @if (tile.drawn) {
                  <app-artwork-canvas
                    aria-hidden="true"
                    class="absolute inset-0"
                    [model]="tile.model"
                    [color]="tile.color"
                    [fit]="true"
                  />
                }
              </div>
            }
          </div>
        </div>

        <!-- The current artwork is the pause button. -->
        <button
          type="button"
          [attr.aria-label]="playing() ? l.pause : l.play"
          (click)="toggle()"
          class="landing-toggle rounded-lg focus-ring focus-visible:ring-offset-2 dark:focus-visible:ring-offset-dark-surface motion-reduce:hidden"
          [class.is-paused]="!playing()"
        >
          <svg
            class="landing-hint absolute bottom-md right-md w-4 h-4 text-light-on-primary dark:text-dark-on-primary"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            @if (playing()) {
              <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
            } @else {
              <path d="M8 5v14l11-7z" />
            }
          </svg>
        </button>
      </section>

      <section
        aria-labelledby="landing-headline"
        class="shrink-0 pt-[clamp(20px,4dvh,40px)] flex flex-col gap-[clamp(16px,3.6dvh,32px)] md:max-lg:items-center md:max-lg:text-center lg:flex-row lg:items-end lg:justify-between lg:gap-xl"
      >
        <div
          class="flex flex-col gap-[clamp(10px,2.2dvh,20px)] md:gap-[clamp(10px,1.9dvh,16px)] lg:max-w-4xl"
        >
          <h1
            id="landing-headline"
            class="m-0 font-extended text-[clamp(20px,6.6vw,30px)] leading-[1.2] md:leading-[1.06] md:tracking-[-0.5px] font-extrabold md:max-lg:text-[40px] lg:text-extended-lg text-balance text-light-on-surface dark:text-dark-primary"
          >
            {{ l.headline }}
          </h1>
          <p
            class="m-0 font-body text-body-md md:text-headline-md md:font-normal text-pretty text-light-text-secondary dark:text-dark-text-secondary"
          >
            {{ l.description }}
          </p>
        </div>

        <div class="flex flex-col gap-[clamp(10px,1.9dvh,16px)] shrink-0">
          <a
            href="/create"
            class="press min-h-[48px] w-full md:w-auto lg:min-h-[56px] px-xl lg:px-2xl rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md lg:text-[16px] font-semibold inline-flex items-center justify-center gap-sm whitespace-nowrap hover:opacity-90 focus-ring focus-visible:ring-offset-2 dark:focus-visible:ring-offset-dark-surface"
          >
            {{ l.cta }}
            <svg
              class="w-5 h-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M4 12h16M13 5l7 7-7 7" />
            </svg>
          </a>
          <p
            class="m-0 text-center font-caption text-caption-xs text-light-text-secondary dark:text-dark-text-secondary"
          >
            {{ l.free }}
          </p>
        </div>
      </section>
    </main>

    <footer class="shrink-0 pt-[clamp(12px,2.8dvh,28px)] flex justify-center">
      <a
        href="https://romezvz.com"
        target="_blank"
        rel="noopener"
        class="inline-flex items-center min-h-[32px] px-sm font-label text-label-md text-light-text-secondary dark:text-dark-text-secondary hover:underline underline-offset-4 rounded-sm focus-ring"
        >{{ l.signature }}<span class="sr-only"> {{ l.newTab }}</span></a
      >
    </footer>
  `,
})
export class Landing {
  protected readonly i18n = inject(LanguageService);
  private readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);

  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');
  private readonly neighbours = neighbours(
    () => this.strip().nativeElement,
    '.is-current',
    '--tile-gap',
  );

  protected readonly playing = signal(true);
  /** Tile in the middle. It only grows; the runs repeat. */
  protected readonly at = signal(0);
  /** Run of the sentence: the one in the middle, or the next one while its distance is typed. */
  private readonly typing = signal(0);
  private readonly erasing = signal(false);
  private readonly chars = signal(Infinity);
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** The sentence of every run, in its three data: distance, time and day. */
  private readonly sentences = computed(() => {
    const lang = this.i18n.lang();
    const l = this.i18n.t().landing;
    return RUNS.map(({ distance, seconds, weekday }) => {
      const day = weekday === undefined ? '' : WEEKDAYS[lang][weekday];
      return [
        `${localizeDistance(String(distance), lang)} km`,
        l.inTime.replace('{t}', formatDuration(seconds)),
        day
          ? l.onDay.replace('{day}', lang === 'en' ? day : day.toLocaleLowerCase(lang))
          : l.myMarathon,
      ];
    });
  });
  private readonly parts = computed(() => this.sentences()[runAt(this.typing())]);
  protected readonly sentence = computed(() => this.parts().join('').slice(0, this.chars()));

  /** Data of the middle run already said: 1 distance, 2 time and pace, 3 day. */
  private readonly said = computed(() => {
    if (this.erasing() || this.typing() !== this.at()) return 3;
    const [distance, time, day] = this.parts().map((part) => part.length);
    const chars = this.chars();
    return chars >= distance + time + day ? 3 : chars >= distance + time ? 2 : 1;
  });

  /** Artwork of every run with one, two and three data; kept, so only what changes is drawn again. */
  private readonly models = computed(() => {
    const lang = this.i18n.lang();
    const t = this.i18n.t();
    return RUNS.map(({ template, distance, seconds, weekday }) =>
      [1, 2, 3].map((said): ArtModel => {
        const day = weekday === undefined ? t.landing.marathon : WEEKDAYS[lang][weekday];
        return {
          template,
          day: said > 2 ? day.toLocaleUpperCase(lang) : null,
          dayPlain: said > 2 ? day : null,
          distance: artDistance(distance),
          time: said > 1 ? formatDuration(seconds) : null,
          pace: said > 1 ? formatDuration(paceSeconds(distance, seconds)) : null,
          labels: t.art,
        };
      }),
    );
  });

  /** Finished at the left, in progress in the middle, only their distance at the right. */
  protected readonly tiles = computed(() => {
    const at = this.at();
    const dark = this.theme.dark();
    const drawn = this.neighbours();
    const side = Math.max(SIDE, drawn);
    return Array.from({ length: side * 2 + 1 }, (_, i) => {
      const index = at - side + i;
      const current = index === at;
      const said = index < at || this.calm ? 3 : current ? this.said() : 1;
      return {
        index,
        current,
        drawn: Math.abs(index - at) <= drawn,
        model: this.models()[runAt(index)][said - 1],
        // Always the opposite of its tile (the tones of the page's own text and buttons).
        color: current ? (dark ? '#171717' : '#FFFFFF') : dark ? '#F1F3F5' : '#171717',
      };
    });
  });

  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    effect(() => (this.document.title = `PROOF — ${this.i18n.t().landing.headline}`));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
    if (this.calm) return;
    Promise.all(RUNS.map((run) => loadArtFonts(run.template))).finally(() => this.wait(HOLD));
  }

  protected toggle(): void {
    this.playing.update((playing) => !playing);
    clearTimeout(this.timer);
    if (this.playing()) this.step();
  }

  private wait(ms: number): void {
    clearTimeout(this.timer);
    if (this.playing()) this.timer = setTimeout(() => this.step(), ms);
  }

  /** One key at a time: erase the sentence, type the next one and hold it. */
  private step(): void {
    const full = this.parts().join('').length;
    if (this.typing() === this.at() && (this.erasing() || this.chars() >= full)) {
      const left = Math.min(this.chars(), full) - 2;
      this.erasing.set(left > 0);
      this.chars.set(Math.max(0, left));
      if (left <= 0) this.typing.update((index) => index + 1);
      return this.wait(ERASE);
    }
    const chars = this.chars() + 1;
    this.chars.set(chars);
    const [distance, time] = this.parts().map((part) => part.length);
    if (chars === distance) this.at.set(this.typing());
    if (chars >= full) return this.wait(HOLD);
    this.wait(chars === distance || chars === distance + time ? TYPE + DATUM : TYPE);
  }
}
