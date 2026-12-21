import { DOCUMENT } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { WEEKDAYS } from '../core/i18n';
import { LanguageService } from '../core/language.service';
import { ThemeService } from '../core/theme.service';
import { artDistance, formatDuration, paceSeconds } from '../editor/activity';
import { ArtModel, TemplateId, describeArtwork, loadArtFonts } from '../editor/artwork';
import { PRESETS } from '../editor/editor.store';
import { ArtworkCanvas } from '../ui/artwork-canvas';
import { Preferences } from '../ui/preferences';
import { Wordmark } from '../ui/wordmark';

/** Templates that show the whole activity with a similar weight, ordered so that neighbours look different. */
const SHOWCASE: TemplateId[] = [
  '01-swiss-wide',
  '04-day-banner',
  '07-split-timing',
  'o2-triple-headline',
];

/** The example activity: Sunday Run, 10.00 km in 55:00. */
const ACTIVITY = { weekday: 0, distance: 10, seconds: 55 * 60 };

const hex = (id: (typeof PRESETS)[number]['id']) => PRESETS.find((p) => p.id === id)!.hex;

/**
 * Home page: one activity going through the real templates, and the way into the
 * editor. Language and theme are the editor's own (same services, same saved choice).
 */
@Component({
  selector: 'app-root',
  imports: [ArtworkCanvas, Preferences, Wordmark],
  host: {
    class:
      'min-h-[100dvh] flex flex-col bg-light-surface dark:bg-dark-surface pt-[env(safe-area-inset-top)] pb-[max(clamp(12px,2.8dvh,24px),env(safe-area-inset-bottom))] px-[max(clamp(16px,20vw_-_48px,24px),env(safe-area-inset-left),calc((100%-720px)/2))] lg:px-2xl lg:pb-[clamp(24px,6dvh,64px)]',
  },
  template: `
    @let t = i18n.t();
    @let l = t.landing;
    <header
      class="shrink-0 w-full lg:max-w-6xl lg:mx-auto py-lg flex items-center justify-between gap-lg"
    >
      <app-wordmark />
      <div class="flex items-center gap-lg">
        <a
          href="https://romezvz.com"
          class="hidden lg:inline-flex items-center min-h-[32px] font-caption text-caption-xs text-light-text-secondary dark:text-dark-text-secondary hover:underline underline-offset-4 rounded-sm focus-ring"
          >{{ l.signature }}</a
        >
        <app-preferences />
      </div>
    </header>

    <main class="flex-1 flex flex-col w-full lg:max-w-6xl lg:mx-auto">
      <section
        [attr.aria-label]="l.showcase"
        class="flex-1 py-sm flex flex-col items-center justify-center gap-[clamp(14px,16dvh_-_92px,56px)] lg:gap-[clamp(14px,16dvh_-_112px,56px)]"
      >
        <div
          role="img"
          [attr.aria-label]="description()"
          class="landing-stage transition-opacity duration-300"
          [class.opacity-0]="!ready()"
        >
          @for (model of models(); track model.template; let i = $index) {
            @if (ready() && i < drawn()) {
              <app-artwork-canvas
                aria-hidden="true"
                class="landing-art"
                [class.is-active]="i === current()"
                [model]="model"
                [color]="color()"
              />
            }
          }
        </div>

        <div class="relative shrink-0 -my-1.5 flex items-center">
          @for (model of models(); track model.template; let i = $index) {
            @let active = i === current();
            <button
              type="button"
              [attr.data-slide]="model.template"
              [attr.aria-label]="t.templates[model.template]"
              [attr.aria-current]="active ? 'true' : null"
              (click)="show(i)"
              class="h-11 w-8 px-[3px] flex items-center rounded-sm focus-ring"
            >
              <span
                class="block h-[3px] w-full rounded-full overflow-hidden bg-light-divider dark:bg-dark-divider"
              >
                @if (active) {
                  <span
                    class="block h-full w-full origin-left bg-light-primary dark:bg-dark-primary"
                    [class.landing-progress]="ready() && playing()"
                    (animationend)="next()"
                  ></span>
                }
              </span>
            </button>
          }
          <button
            type="button"
            [attr.aria-label]="playing() ? l.pause : l.play"
            [attr.title]="playing() ? l.pause : l.play"
            (click)="playing.set(!playing())"
            class="absolute left-full h-11 w-11 inline-flex items-center justify-center rounded-sm text-light-text-secondary dark:text-dark-text-secondary hover:opacity-80 focus-ring motion-reduce:hidden"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              @if (playing()) {
                <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
              } @else {
                <path d="M8 5v14l11-7z" />
              }
            </svg>
          </button>
        </div>
      </section>

      <section
        aria-labelledby="landing-headline"
        class="shrink-0 pt-[clamp(12px,2.8dvh,32px)] flex flex-col gap-[clamp(16px,3.6dvh,32px)] lg:flex-row lg:items-end lg:justify-between lg:gap-xl"
      >
        <div class="flex flex-col gap-[clamp(10px,1.9dvh,16px)] lg:max-w-4xl">
          <h1
            id="landing-headline"
            class="m-0 font-extended text-[clamp(26px,9.1vw_-_4.4px,32px)] leading-[1.06] tracking-[-0.5px] font-extrabold md:text-extended-lg text-balance text-light-on-surface dark:text-dark-on-surface"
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
            class="min-h-[48px] w-full lg:w-auto lg:min-h-[56px] px-xl lg:px-2xl rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md lg:text-[16px] font-semibold inline-flex items-center justify-center gap-sm whitespace-nowrap hover:opacity-90 focus-ring focus-visible:ring-offset-2 dark:focus-visible:ring-offset-dark-surface"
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

    <footer class="lg:hidden shrink-0 pt-[clamp(12px,2.8dvh,28px)] flex justify-center">
      <a
        href="https://romezvz.com"
        class="inline-flex items-center min-h-[32px] px-sm font-caption text-caption-xs text-light-text-secondary dark:text-dark-text-secondary hover:underline underline-offset-4 rounded-sm focus-ring"
        >{{ l.signature }}</a
      >
    </footer>
  `,
})
export class Landing {
  protected readonly i18n = inject(LanguageService);
  private readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);

  protected readonly current = signal(0);
  protected readonly playing = signal(true);
  /** The artwork stays hidden until its fonts are in, so it never shows in a fallback face. */
  protected readonly ready = signal(false);
  /** Templates drawn so far: the current one and the next, so the page never draws them all at once. */
  protected readonly drawn = signal(2);

  protected readonly color = computed(() => hex(this.theme.dark() ? 'bone' : 'ink'));

  protected readonly models = computed<ArtModel[]>(() => {
    const lang = this.i18n.lang();
    const { weekday, distance, seconds } = ACTIVITY;
    return SHOWCASE.map((template) => ({
      template,
      day: WEEKDAYS[lang][weekday].toLocaleUpperCase(lang),
      distance: artDistance(distance),
      time: formatDuration(seconds),
      pace: formatDuration(paceSeconds(distance, seconds)),
      elev: null,
      kcal: null,
      maxAlt: null,
      labels: this.i18n.t().art,
    }));
  });

  /** One description for the whole rotation: the activity never changes, only its design. */
  protected readonly description = computed(() =>
    this.i18n.t().artworkAlt.replace('{text}', describeArtwork(this.models()[0])),
  );

  constructor() {
    effect(() => (this.document.title = `proof. — ${this.i18n.t().landing.headline}`));
    loadArtFonts().finally(() => this.ready.set(true));
  }

  protected next(): void {
    this.current.update((i) => (i + 1) % SHOWCASE.length);
    this.drawn.update((n) => Math.max(n, this.current() + 2));
  }

  /** Choosing a template stops the rotation on it. */
  protected show(index: number): void {
    this.playing.set(false);
    this.drawn.set(SHOWCASE.length);
    this.current.set(index);
  }
}
