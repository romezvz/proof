import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LanguageService } from '../core/language.service';
import { TEMPLATES } from '../editor/artwork';
import { EditorStore } from '../editor/editor.store';
import { ArtworkCanvas } from './artwork-canvas';
import { TemplateGallery } from './template-gallery';

const COUNT = TEMPLATES.length;
const wrap = (index: number) => ((index % COUNT) + COUNT) % COUNT;

/** Movement, in px, from which a press is a drag and not a click. */
const DRAG_FROM = 6;

/**
 * The artwork, and the way to change its template: it slides sideways, by finger, mouse or trackpad,
 * with its neighbours showing at both sides, as the row of designs in the landing. It has no ends.
 * Only the one in the middle has the artwork's card and colour. Under it, the arrows and the window
 * with all the templates.
 */
@Component({
  selector: 'app-template-carousel',
  imports: [ArtworkCanvas, TemplateGallery],
  host: { class: 'flex flex-col' },
  template: `
    @let t = i18n.t();
    <section
      #view
      [attr.aria-label]="t.livePreview"
      class="carousel"
      [class.is-dragging]="dragging()"
      [class.is-jumping]="jumping()"
      (pointerdown)="press($event)"
      (pointermove)="move($event)"
      (pointerup)="release($event)"
      (pointercancel)="cancel()"
      (wheel)="wheel($event)"
    >
      <div class="carousel-track" [style.--at]="at()" [style.--drag.px]="drag()">
        @for (slide of slides(); track slide.index) {
          <div
            class="carousel-slide"
            [class]="
              slide.current
                ? store.onDark()
                  ? 'is-current bg-card-dark dark:bg-card-raised'
                  : 'is-current bg-card-light'
                : store.onDark()
                  ? 'bg-card-light'
                  : 'bg-card-dark dark:bg-card-raised'
            "
            [style.--index]="slide.index"
            [attr.data-slide]="slide.template"
            [attr.aria-hidden]="slide.current ? null : true"
            (click)="pick(slide.index)"
          >
            <app-artwork-canvas
              class="h-full w-full"
              [model]="slide.model"
              [color]="slide.color"
              [fit]="true"
            />
          </div>
        }
      </div>
    </section>

    <div class="carousel-bar shrink-0 flex items-center justify-between gap-sm">
      <div class="-ml-md mouse:-ml-sm flex items-center">
        <button
          type="button"
          [attr.aria-label]="t.previousTemplate"
          (click)="step(-1)"
          class="carousel-arrow press focus-ring"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span
          aria-hidden="true"
          class="min-w-[48px] text-center font-label text-label-md tabular-nums text-light-text-secondary dark:text-dark-text-secondary"
          >{{ position() }} / {{ count }}</span
        >
        <button
          type="button"
          [attr.aria-label]="t.nextTemplate"
          (click)="step(1)"
          class="carousel-arrow press focus-ring"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>
        <span class="sr-only" aria-live="polite"
          >{{ t.template }}: {{ t.templates[store.template()] }}, {{ position() }} /
          {{ count }}</span
        >
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        (click)="gallery.show()"
        class="press min-h-[44px] mouse:min-h-[36px] -mr-sm px-sm rounded-sm inline-flex items-center gap-sm font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-secondary dark:hover:bg-dark-surface-secondary focus-ring"
      >
        {{ t.seeAll }}
        <svg
          class="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      </button>
    </div>
    <app-template-gallery #gallery />
  `,
})
export class TemplateCarousel {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');

  protected readonly count = COUNT;
  /** Place in the endless row: it grows and shrinks without limit, and the templates repeat. */
  protected readonly at = signal(TEMPLATES.findIndex((t) => t.id === this.store.template()));
  protected readonly position = computed(() => wrap(this.at()) + 1);

  protected readonly drag = signal(0);
  protected readonly dragging = signal(false);
  /** A far template (chosen in the window) comes in at once: the row does not run past the others. */
  protected readonly jumping = signal(false);
  /** The neighbours are drawn after the first paint. */
  private readonly neighbours = signal(0);

  protected readonly slides = computed(() => {
    const at = this.at();
    const reach = this.neighbours();
    // Always the opposite of the one in the middle, so that it stands out (Jose, 2026-12-31).
    const tone = this.store.onDark() ? '#171717' : '#F1F3F5';
    return Array.from({ length: reach * 2 + 1 }, (_, i) => {
      const index = at - reach + i;
      const template = TEMPLATES[wrap(index)].id;
      const current = index === at;
      // The current one takes everything from the editor, opacity included.
      return {
        index,
        template,
        current,
        model: current ? undefined : this.store.artFor(template),
        color: current ? undefined : tone,
      };
    });
  });

  private start: { x: number; y: number; time: number; id: number } | null = null;
  private dragged = false;
  private wheelUntil = 0;

  constructor() {
    afterNextRender(() => {
      const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 120));
      // From 700 px the cards are squares: more of them fit at each side.
      idle(() => this.neighbours.set(window.innerWidth < 700 ? 2 : 3));
    });
    // A template chosen in the window: the row goes to it by the shortest way.
    effect(() => {
      const chosen = TEMPLATES.findIndex((t) => t.id === this.store.template());
      untracked(() => {
        const ahead = wrap(chosen - this.at());
        if (!ahead) return;
        const by = ahead > COUNT / 2 ? ahead - COUNT : ahead;
        if (Math.abs(by) > 1) {
          this.jumping.set(true);
          setTimeout(() => this.jumping.set(false), 60);
        }
        this.at.update((at) => at + by);
      });
    });
  }

  protected step(by: number): void {
    this.at.update((at) => at + by);
    this.store.template.set(TEMPLATES[wrap(this.at())].id);
  }

  /** A click on a neighbour brings it to the middle. */
  protected pick(index: number): void {
    if (!this.dragged && index !== this.at()) this.step(index - this.at());
  }

  protected press(event: PointerEvent): void {
    this.dragged = false;
    if (event.button !== 0 || !event.isPrimary) return;
    this.start = {
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      id: event.pointerId,
    };
  }

  protected move(event: PointerEvent): void {
    if (!this.start || event.pointerId !== this.start.id) return;
    const dx = event.clientX - this.start.x;
    if (!this.dragging()) {
      if (Math.abs(dx) < DRAG_FROM || Math.abs(dx) < Math.abs(event.clientY - this.start.y)) return;
      this.dragged = true;
      this.dragging.set(true);
      this.view().nativeElement.setPointerCapture(event.pointerId);
    }
    const limit = this.slideWidth();
    this.drag.set(Math.max(-limit, Math.min(limit, dx)));
  }

  /** Lets go: a fifth of the way, or a quick flick, is enough to change. */
  protected release(event: PointerEvent): void {
    const start = this.start;
    if (start && this.dragging()) {
      const dx = event.clientX - start.x;
      const speed = Math.abs(dx) / Math.max(1, event.timeStamp - start.time);
      if (Math.abs(dx) > this.slideWidth() / 5 || (speed > 0.35 && Math.abs(dx) > 20))
        this.step(dx < 0 ? 1 : -1);
    }
    this.cancel();
  }

  protected cancel(): void {
    this.start = null;
    this.dragging.set(false);
    this.drag.set(0);
  }

  /** Trackpads: one template per sideways swipe, whatever its inertia. */
  protected wheel(event: WheelEvent): void {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = event.timeStamp;
    const free = now > this.wheelUntil;
    // While the swipe goes on, it keeps counting as the same one.
    if (free && Math.abs(event.deltaX) < 8) return;
    this.wheelUntil = Math.max(this.wheelUntil, now + (free ? 420 : 90));
    if (free) this.step(event.deltaX > 0 ? 1 : -1);
  }

  private slideWidth(): number {
    return this.view().nativeElement.querySelector<HTMLElement>('.is-current')?.offsetWidth ?? 300;
  }
}
