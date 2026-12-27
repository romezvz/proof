import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { OpeningService } from '../core/opening.service';
import { loadArtFonts } from '../editor/artwork';
import { EditorStore } from '../editor/editor.store';

/** A line of the artwork: where it is on screen, and where to find it in the image. */
interface Line {
  top: number;
  height: number;
  offset: number;
}

/**
 * Opening of the installed app: the artwork waiting in the editor comes in line by line, in ink on
 * the plain background and exactly where it is in the card, which then appears around it.
 */
@Component({
  selector: 'app-opening',
  host: {
    class: 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-primary',
    'aria-hidden': 'true',
    '[class.run]': 'opening.ready()',
    '(click)': 'opening.end()',
    '(document:keydown)': 'opening.end()',
    '(animationend)': 'finish($event)',
  },
  template: `
    @for (line of lines(); track line.top; let i = $index) {
      <div
        class="line"
        [style.left.px]="box().left"
        [style.width.px]="box().width"
        [style.top.px]="line.top"
        [style.height.px]="line.height"
      >
        <div
          [style.mask]="
            image() +
            ' 0 -' +
            line.offset +
            'px / ' +
            box().width +
            'px ' +
            box().height +
            'px no-repeat'
          "
          [style.animation-delay.ms]="100 + i * 180"
        ></div>
      </div>
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 60;
      overflow: hidden;
    }
    :host(.run) {
      animation: leave 500ms 1500ms ease-out both;
    }
    @keyframes leave {
      to {
        opacity: 0;
      }
    }
    .line {
      position: absolute;
      overflow: hidden;
    }
    .line > div {
      height: 100%;
      background: currentColor;
      transform: translateY(105%);
    }
    :host(.run) .line > div {
      animation: rise 700ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    @keyframes rise {
      to {
        transform: none;
      }
    }
  `,
})
export class Opening {
  protected readonly opening = inject(OpeningService);
  protected readonly lines = signal<Line[]>([]);
  protected readonly image = signal('');
  protected readonly box = signal({ left: 0, top: 0, width: 0, height: 0 });

  private readonly store = inject(EditorStore);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // The card draws its artwork once the fonts are in; one frame later it can be copied.
    afterNextRender(() =>
      loadArtFonts(this.store.template()).then(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => this.start())),
      ),
    );
  }

  /** Only the cover's own fade ends it, not the pieces inside. */
  protected finish(event: AnimationEvent): void {
    if (event.target === event.currentTarget) this.opening.end();
  }

  private start(): void {
    const canvas = this.document.querySelector<HTMLCanvasElement>('app-artwork-canvas canvas');
    if (canvas?.width && canvas.height && this.host.nativeElement.isConnected) {
      const box = canvas.getBoundingClientRect();
      this.box.set(box);
      this.image.set(`url(${canvas.toDataURL()})`);
      this.lines.set(this.split(canvas, box));
    }
    this.opening.ready.set(true);
  }

  /** The bands of the canvas that hold ink, one per line of text. */
  private split(canvas: HTMLCanvasElement, box: DOMRect): Line[] {
    const { width, height } = canvas;
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    const scale = box.height / height;
    const lines: Line[] = [];
    let start = -1;
    for (let y = 0; y <= height; y++) {
      let ink = false;
      for (let i = y * width * 4 + 3; y < height && !ink && i < (y + 1) * width * 4; i += 4)
        ink = pixels[i] > 16;
      if (ink && start < 0) start = y;
      if (!ink && start >= 0) {
        const offset = start * scale;
        lines.push({ top: box.top + offset, height: (y - start) * scale, offset });
        start = -1;
      }
    }
    return lines;
  }
}
