import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  afterNextRender,
  DestroyRef,
} from '@angular/core';
import { EditorStore } from '../editor/editor.store';
import { describeArtwork, drawArtwork, loadArtFonts } from '../editor/artwork';
import { LanguageService } from '../core/language.service';

/**
 * Live artwork on a canvas that fills its square host. Uses the same drawing code as the PNG
 * export, so what is seen is what gets exported. The backdrop is the host's CSS background.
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
  private readonly store = inject(EditorStore);
  private readonly i18n = inject(LanguageService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly size = signal({ w: 0, h: 0, dpr: 1 });
  private readonly fontsReady = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly label = computed(() =>
    this.i18n.t().artworkAlt.replace('{text}', describeArtwork(this.store.art())),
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
      const art = this.store.art();
      const color = this.store.color();
      const opacity = this.store.opacity() / 100;
      this.fontsReady();
      if (!w || !h) return;
      const el = this.canvas().nativeElement;
      const pw = Math.round(w * dpr);
      const ph = pw;
      if (el.width !== pw || el.height !== ph) {
        el.width = pw;
        el.height = ph;
      }
      const ctx = el.getContext('2d');
      if (ctx) drawArtwork(ctx, pw, art, color, opacity);
    });
  }
}
