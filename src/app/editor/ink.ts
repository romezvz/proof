// Text: ink-box placement (x = left edge of the ink, y = baseline), sized by cap height.

export type Ctx = CanvasRenderingContext2D;

export interface Face {
  family: 'Anybody Wide' | 'Anybody Text' | 'Anybody Heavy' | 'Instrument Serif' | 'Reenie Beanie';
  weight: 400 | 600 | 700 | 800 | 900;
  italic?: boolean;
}

/** Small text (labels, stacked lines): same width, lighter, so it stays legible. */
export const W7: Face = { family: 'Anybody Wide', weight: 700 };
/** Display text (40 px cap height and up). */
export const W9: Face = { family: 'Anybody Wide', weight: 900 };
/** Main figure of the newest templates: as black as the display at width 100, so it fits larger. */
export const H9: Face = { family: 'Anybody Heavy', weight: 900 };
/** Small text of the Originals: Anybody at width 125, less extended than the display. */
export const T8: Face = { family: 'Anybody Text', weight: 800 };

export interface Fit {
  /** Reference sample: a text deeper than it (a decimal comma) pushes the rows below down. */
  ref?: [string, number];
  /** Grow up to this width (banners), at most 1.3 × or to the cap height in `tall`. */
  fill?: number;
  tall?: number;
  /** Never wider than this. */
  max?: number;
  /** Extra space between characters, as a fraction of the cap height (negative: tighter). */
  track?: number;
}

/** Ink box of a run, in unscaled font units. */
interface Glyphs {
  text: string;
  /** Per-character pen positions, only for tracked runs. */
  chars?: { ch: string; x: number }[];
  /** Ink left of the run relative to the pen origin (≤ 0), and its ink width. */
  left: number;
  width: number;
  /** Deepest ink below the baseline. */
  descent: number;
}

export function measure(ctx: Ctx, text: string, track = 0): Glyphs {
  if (track) {
    // Each character at its kerned position in the run plus the tracking.
    const chars = [...text].map((ch, i, all) => ({
      ch,
      x: ctx.measureText(all.slice(0, i).join('')).width + i * track,
    }));
    let left = Infinity;
    let right = -Infinity;
    let descent = 0;
    for (const { ch, x } of chars) {
      if (ch === ' ') continue;
      const m = ctx.measureText(ch);
      left = Math.min(left, x - m.actualBoundingBoxLeft);
      right = Math.max(right, x + m.actualBoundingBoxRight);
      descent = Math.max(descent, m.actualBoundingBoxDescent);
    }
    return { text, chars, left, width: right - left, descent };
  }
  const m = ctx.measureText(text);
  return {
    text,
    left: -m.actualBoundingBoxLeft,
    width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
    descent: m.actualBoundingBoxDescent,
  };
}

/** The day fills its line even when it is short (ROVE); from two letters up (Jose, 2026-12-28). */
export const DAY_TALL = 480;

export class Ink {
  constructor(
    private readonly glyphs: Glyphs,
    private readonly font: string,
    /** Scale of the whole run (1 = the requested cap height). */
    readonly k: number,
    private readonly cap: number,
    /** How much deeper than the reference the text goes (a decimal comma), at full size. */
    private readonly depth: number,
  ) {}

  get w(): number {
    return this.glyphs.width * this.k;
  }

  /** Extra depth below the baseline: rows below move down. */
  get drop(): number {
    return this.depth * this.k;
  }

  /** Cap height as drawn. */
  get height(): number {
    return this.cap * this.k;
  }

  /** Cap height lost by shrinking (negative when it grew): rows close up or open above it. */
  get rise(): number {
    return this.cap * (1 - this.k);
  }

  /** Smaller (or larger) by `k`, as a whole. */
  scaled(k: number): Ink {
    return new Ink(this.glyphs, this.font, this.k * k, this.cap, this.depth);
  }

  /** Ink starts at `x`. With `outline`, only the contour, that many px thick, around it. */
  draw(ctx: Ctx, x: number, baseline: number, outline = 0): void {
    ctx.font = this.font;
    ctx.save();
    ctx.translate(x - this.glyphs.left * this.k, baseline);
    ctx.scale(this.k, this.k);
    if (outline) {
      ctx.lineWidth = (outline * 2) / this.k;
      const chars = this.glyphs.chars ?? [{ ch: this.glyphs.text, x: 0 }];
      for (const g of chars) ctx.strokeText(g.ch, g.x, 0);
      // The font's 5, 6, 8 and 9 are made of overlapping shapes: their inside goes out.
      ctx.globalCompositeOperation = 'destination-out';
      for (const g of chars) ctx.fillText(g.ch, g.x, 0);
    } else if (this.glyphs.chars) for (const g of this.glyphs.chars) ctx.fillText(g.ch, g.x, 0);
    else ctx.fillText(this.glyphs.text, 0, 0);
    ctx.restore();
  }

  /** Ink ends at `x`. */
  drawRight(ctx: Ctx, x: number, baseline: number): void {
    this.draw(ctx, x - this.w, baseline);
  }
}

export const fontOf = (face: Face, size: number) =>
  `${face.italic ? 'italic ' : ''}${face.weight} ${size}px "${face.family}"`;

export function word(ctx: Ctx, text: string, face: Face, cap: number, fit: Fit = {}): Ink {
  ctx.font = fontOf(face, 100);
  const size = (cap * 100) / ctx.measureText('H').actualBoundingBoxAscent;
  const font = fontOf(face, size);
  ctx.font = font;
  const glyphs = measure(ctx, text, (fit.track ?? 0) * cap);
  const natural = glyphs.width;
  const sample = fit.ref && measure(ctx, fit.ref[0]);
  const extra = Math.max(0, glyphs.descent - (sample ? sample.descent : cap * 0.02));
  const depth = extra > cap * 0.03 ? extra : 0;
  let k = fit.fill ? Math.min(fit.fill / natural, fit.tall ? fit.tall / cap : 1.3) : 1;
  if (fit.max && natural * k > fit.max) k = fit.max / natural;
  return new Ink(glyphs, font, k, cap, depth);
}

/** Scales a row of texts down together when their total width (plus `fixed`) exceeds `avail`. */
export function squeeze<T extends Ink | null | undefined>(
  items: T[],
  fixed: number,
  avail: number,
): T[] {
  const total = items.reduce((s, i) => s + (i ? i.w : 0), 0);
  if (total + fixed <= avail || total === 0) return items;
  const k = Math.max(0, avail - fixed) / total;
  return items.map((i) => (i ? (i.scaled(k) as T) : i));
}

export const rule = (ctx: Ctx, x: number, y: number, w: number, h: number) => {
  if (w > 0) ctx.fillRect(x, y, w, h);
};
