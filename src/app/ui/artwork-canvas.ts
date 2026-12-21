import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
  afterNextRender,
  DestroyRef,
} from '@angular/core';
import { EditorStore } from '../editor/editor.store';
import { ArtModel, describeArtwork, drawArtwork, inkBox, loadArtFonts } from '../editor/artwork';
import { LanguageService } from '../core/language.service';

/**
 * Live artwork on a canvas that fills its host: the whole square or, with `fit`, only its ink,
 * centred and as large as the host allows (the editor card and the thumbnails). Uses the same drawing code as the PNG
 * export, so what is seen is what gets exported. The backdrop is the host's CSS background.
 * Shows the editor's artwork unless it is given one (the landing).
 */
@Component({
  selector: 'app-artwork-canvas',
  host: { class: 'block' },
  template: `<canvas
    #canvas
    role="img"
    [attr.aria-label]="label()"
    class="block h-full w-full"
  ></canvas>`,
})
export class ArtworkCanvas {
  /** Artwork and colour to draw; by default, the ones in the editor. */
  readonly model = input<ArtModel>();
  readonly color = input<string>();
  readonly fit = input(false);

  private readonly store = inject(EditorStore);
  private readonly i18n = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly size = signal({ w: 0, h: 0, dpr: 1 });
  private readonly fontsReady = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  private readonly art = computed(() => this.model() ?? this.store.art());
  private readonly ink = computed(() => {
    this.fontsReady();
    return this.fit() ? inkBox(this.art()) : null;
  });
  protected readonly label = computed(() =>
    this.i18n.t().artworkAlt.replace('{text}', describeArtwork(this.art())),
  );

  constructor() {
    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        const box = entry.contentRect;
        this.size.set({ w: box.width, h: box.height, dpr: window.devicePixelRatio || 1 });
      });
      observer.observe(this.host.nativeElement);
      this.destroyRef.onDestroy(() => observer.disconnect());
      loadArtFonts().then(() => this.fontsReady.set(true));
    });

    effect(() => {
      const { w, h, dpr } = this.size();
      const art = this.art();
      const color = this.color() ?? this.store.color();
      const opacity = this.model() ? 1 : this.store.opacity() / 100;
      this.fontsReady();
      if (!w || !h) return;
      const el = this.canvas().nativeElement;
      const pw = Math.round(w * dpr);
      const ph = this.fit() ? Math.round(h * dpr) : pw;
      if (el.width !== pw || el.height !== ph) {
        el.width = pw;
        el.height = ph;
      }
      const ctx = el.getContext('2d');
      if (!ctx) return;
      const ink = this.ink();
      if (!ink) {
        drawArtwork(ctx, pw, art, color, opacity);
        return;
      }
      // The square is never wider than the host, so a lone small figure keeps its proportion.
      const size = Math.min((pw * 0.86) / ink.w, (ph * 0.74) / ink.h, pw);
      drawArtwork(ctx, size, art, color, opacity, {
        x: pw / 2 - (ink.x + ink.w / 2) * size,
        y: ph / 2 - (ink.y + ink.h / 2) * size,
      });
    });
  }
}
