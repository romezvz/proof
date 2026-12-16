/**
 * Artwork composition, shared by the live preview, the expanded preview and the PNG export.
 *
 * The base compositions are rebuilt from the reference PNGs in REFINAMIENTO_PROOF/plantillas:
 * every position, cap height, rule and gap below was measured on them, in the pixels of each
 * reference (square 1080 × 1080, horizontal strip 1016 × 326). Strips are drawn centred inside
 * the square. Drawing scales the square to the
 * target canvas (preview size or the 1080 × 1080 export), so preview and export always match.
 *
 * Type: only Anybody (Jose, 2026-12-09): width 150 (900 display and figures, 700 small text)
 * and width 125 for the Originals' small text, at its own proportions, shrinking as a whole
 * when longer data or another language would overflow its slot (`max`, `ref`).
 */

export type TemplateId =
  | 'o1-day-block'
  | 'o2-triple-headline'
  | 'o3-distance-block'
  | '03-horizontal-run-edition'
  | '04-day-banner'
  | '04-horizontal-timing-bar'
  | '01-swiss-wide'
  | '07-split-timing'
  | '08-corner-grid';

/** `originals`: templates designed by Jose, drawn in square coordinates. */
export type TemplateGroup = 'square' | 'horizontal' | 'originals';

export interface TemplateInfo {
  id: TemplateId;
  group: TemplateGroup;
}

/**
 * Catalogue in picker order: Originals, Horizontal, Square (Jose, 2026-12-09), each group in
 * template-number order. Retired: 06 Triple Headline (kept as O2), the vertical group, 02 Condensed
 * Stack, 05 Distance Banner and O4 Vertical Distance.
 */
export const TEMPLATES: TemplateInfo[] = [
  { id: 'o1-day-block', group: 'originals' },
  { id: 'o2-triple-headline', group: 'originals' },
  { id: 'o3-distance-block', group: 'originals' },
  { id: '03-horizontal-run-edition', group: 'horizontal' },
  { id: '04-day-banner', group: 'horizontal' },
  { id: '04-horizontal-timing-bar', group: 'horizontal' },
  { id: '01-swiss-wide', group: 'square' },
  { id: '07-split-timing', group: 'square' },
  { id: '08-corner-grid', group: 'square' },
];

/** The app opens on O1 Day Block (Jose, 2026-12-09). */
export const DEFAULT_TEMPLATE: TemplateId = 'o1-day-block';

export const templateInfo = (id: TemplateId): TemplateInfo => TEMPLATES.find((t) => t.id === id)!;

/** Template thumbnail: the reference export scaled to 480 px, as WebP. */
export const templateThumb = (id: TemplateId): string => `/templates/${id}.webp`;

export const EXPORT_SIZE = 1080;

/** Artwork words, already localized and upper-cased. */
export interface ArtLabels {
  run: string;
  workout: string;
  distance: string;
  time: string;
  pace: string;
  elevation: string;
  maxAltitude: string;
  kcal: string;
}

/**
 * What the artwork shows: localized, validated and filtered by visibility (null = hidden or
 * empty). Numbers come formatted for the language (10.00 / 10,00).
 */
export interface ArtModel {
  template: TemplateId;
  day: string | null;
  distance: string | null;
  time: string | null;
  pace: string | null;
  elev: string | null;
  kcal: string | null;
  maxAlt: string | null;
  labels: ArtLabels;
}

/** Fonts every template may use; loaded before drawing (`document.fonts.load`). */
export const ART_FONTS = [
  '700 16px "Anybody Wide"',
  '900 16px "Anybody Wide"',
  '700 16px "Anybody Text"',
  '800 16px "Anybody Text"',
];

export function loadArtFonts(): Promise<unknown> {
  return Promise.all(ART_FONTS.map((font) => document.fonts.load(font)));
}

let layer: HTMLCanvasElement | null = null;

/** Draws the artwork on a transparent square canvas of any size. */
export function drawArtwork(
  ctx: CanvasRenderingContext2D,
  size: number,
  model: ArtModel,
  color: string,
  opacity: number,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);
  if (opacity < 1) {
    // Overlapping glyph edges and rules would add up their alpha: draw the artwork opaque on
    // a layer, then apply the opacity once.
    layer ??= document.createElement('canvas');
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
    const layerCtx = layer.getContext('2d')!;
    drawArtwork(layerCtx, size, model, color, 1);
    ctx.globalAlpha = opacity;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
    return;
  }
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const k = size / EXPORT_SIZE;
  const group = templateInfo(model.template).group;
  const frame = FRAMES[group];
  const s = frame.scale;
  ctx.scale(k, k);
  ctx.translate((EXPORT_SIZE - frame.w * s) / 2, (EXPORT_SIZE - frame.h * s) / 2);
  ctx.scale(s, s);
  COMPOSITIONS[model.template](ctx, model);
  ctx.restore();
}

/** Plain-text summary of the artwork, for the canvas's accessible name. */
export function describeArtwork(model: ArtModel): string {
  const l = model.labels;
  return [
    model.day,
    model.distance && `${model.distance} KM`,
    model.time && `${l.time} ${model.time}`,
    model.pace && `${l.pace} ${model.pace} /KM`,
    model.elev && `${l.elevation} ${model.elev} M`,
    model.kcal && `${model.kcal} ${l.kcal}`,
    model.maxAlt && `${l.maxAltitude} ${model.maxAlt} M`,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ---------------------------------------------------------------------------------------------
// Frames: the reference size of each group, fitted inside the 1080 square with a 32 px margin
// (strips keep their native size).

const FRAMES: Record<TemplateGroup, { w: number; h: number; scale: number }> = {
  square: { w: 1080, h: 1080, scale: 1 },
  horizontal: { w: 1016, h: 326, scale: 1 },
  originals: { w: 1080, h: 1080, scale: 1 },
};

/**
 * Undoes the frame transform of `group`: for templates measured and approved as squares and
 * later moved to another group, so their export stays exactly as approved.
 */
function squareCoords(ctx: CanvasRenderingContext2D, group: TemplateGroup): void {
  const f = FRAMES[group];
  ctx.scale(1 / f.scale, 1 / f.scale);
  ctx.translate(-(EXPORT_SIZE - f.w * f.scale) / 2, -(EXPORT_SIZE - f.h * f.scale) / 2);
}

// ---------------------------------------------------------------------------------------------
// Text: ink-box placement (x = left edge of the ink, y = baseline), sized by cap height.

type Ctx = CanvasRenderingContext2D;

interface Face {
  family: 'Anybody Wide' | 'Anybody Text';
  weight: 700 | 800 | 900;
}

/** Small text (labels, stacked lines): same width, lighter, so it stays legible. */
const W7: Face = { family: 'Anybody Wide', weight: 700 };
/** Display text (40 px cap height and up). */
const W9: Face = { family: 'Anybody Wide', weight: 900 };
/** Small text of the Originals: Anybody at width 125, less extended than the display. */
const T7: Face = { family: 'Anybody Text', weight: 700 };
const T8: Face = { family: 'Anybody Text', weight: 800 };

interface Fit {
  /** Reference sample: a text deeper than it (a decimal comma) pushes the rows below down. */
  ref?: [string, number];
  /** Grow up to this width (banners), at most 1.3 ×. */
  fill?: number;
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

function measure(ctx: Ctx, text: string, track = 0): Glyphs {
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

class Ink {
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

  /** Ink starts at `x`. */
  draw(ctx: Ctx, x: number, baseline: number): void {
    ctx.font = this.font;
    ctx.save();
    ctx.translate(x - this.glyphs.left * this.k, baseline);
    ctx.scale(this.k, this.k);
    if (this.glyphs.chars) for (const g of this.glyphs.chars) ctx.fillText(g.ch, g.x, 0);
    else ctx.fillText(this.glyphs.text, 0, 0);
    ctx.restore();
  }

  /** Ink ends at `x`. */
  drawRight(ctx: Ctx, x: number, baseline: number): void {
    this.draw(ctx, x - this.w, baseline);
  }
}

const fontOf = (face: Face, size: number) => `${face.weight} ${size}px "${face.family}"`;

function word(ctx: Ctx, text: string, face: Face, cap: number, fit: Fit = {}): Ink {
  ctx.font = fontOf(face, 100);
  const size = (cap * 100) / ctx.measureText('H').actualBoundingBoxAscent;
  const font = fontOf(face, size);
  ctx.font = font;
  const glyphs = measure(ctx, text, (fit.track ?? 0) * cap);
  const natural = glyphs.width;
  const sample = fit.ref && measure(ctx, fit.ref[0]);
  const extra = Math.max(0, glyphs.descent - (sample ? sample.descent : cap * 0.02));
  const depth = extra > cap * 0.03 ? extra : 0;
  let k = fit.fill ? Math.min(fit.fill / natural, 1.3) : 1;
  if (fit.max && natural * k > fit.max) k = fit.max / natural;
  return new Ink(glyphs, font, k, cap, depth);
}

/** Scales a row of texts down together when their total width (plus `fixed`) exceeds `avail`. */
function squeeze<T extends Ink | null | undefined>(items: T[], fixed: number, avail: number): T[] {
  const total = items.reduce((s, i) => s + (i ? i.w : 0), 0);
  if (total + fixed <= avail || total === 0) return items;
  const k = Math.max(0, avail - fixed) / total;
  return items.map((i) => (i ? (i.scaled(k) as T) : i));
}

const rule = (ctx: Ctx, x: number, y: number, w: number, h: number) => {
  if (w > 0) ctx.fillRect(x, y, w, h);
};

// ---------------------------------------------------------------------------------------------
// Vertical flow: rows keep their reference size and the reference gap that precedes them.
// When rows disappear (hidden or empty metrics) or their text shrinks to fit, the rest closes
// up and the block stays centred (or pinned to its top or bottom edge) where the reference
// block was.

interface Row {
  top: number;
  bottom: number;
  present: boolean;
  /** Extra depth of its texts below the reference (a decimal comma): rows below move down. */
  drop: number;
  /** Height its texts lost by shrinking: the row starts lower. */
  rise: number;
  draw(ctx: Ctx, dy: number): void;
}

/** `inks`: the texts that set the row's height (their drop and rise move the rows around). */
const row = (
  top: number,
  bottom: number,
  present: unknown,
  draw: Row['draw'],
  inks: (Ink | null | undefined)[] = [],
): Row => {
  const set = inks.filter((i): i is Ink => !!i);
  return {
    top,
    bottom,
    present: !!present,
    drop: Math.max(0, ...set.map((i) => i.drop)),
    rise: set.length ? Math.min(...set.map((i) => i.rise)) : 0,
    draw,
  };
};

function flow(ctx: Ctx, rows: Row[], anchor: 'center' | 'top' | 'bottom' = 'center'): void {
  const placed: { row: Row; top: number }[] = [];
  let cursor: number | null = null;
  let previousBottom: number | null = null;
  for (const r of rows) {
    if (r.present) {
      const inkTop = r.top + r.rise;
      const top: number = cursor === null ? inkTop : cursor + (r.top - (previousBottom ?? r.top));
      placed.push({ row: r, top });
      cursor = top + (r.bottom - inkTop) + r.drop;
    }
    previousBottom = r.bottom;
  }
  if (!placed.length) return;
  const refTop = rows[0].top;
  const refBottom = rows[rows.length - 1].bottom;
  const first = placed[0].top;
  const last = cursor!;
  const shift =
    anchor === 'top'
      ? refTop - first
      : anchor === 'bottom'
        ? refBottom - last
        : (refTop + refBottom) / 2 - (first + last) / 2;
  for (const p of placed) p.row.draw(ctx, p.top + shift - p.row.top - p.row.rise);
}

const present = <T>(items: (T | null | undefined | false | '')[]): T[] =>
  items.filter(Boolean) as T[];

// ---------------------------------------------------------------------------------------------
// Compositions (coordinates in the reference pixels of each frame).

const km = (m: ArtModel) => m.distance && `${m.distance} KM`;
/** 5:10 → 5’10”. */
const paceMarks = (p: string) => p.replace(':', '’') + '”';
/** Pace in every artwork as running marks, 5’10” (Jose, 2026-12-09). */
const pace = (m: ArtModel) => m.pace && paceMarks(m.pace);
const metres = (v: string | null) => v && `${v} M`;
const kcal = (m: ArtModel) => m.kcal && `${m.kcal} ${m.labels.kcal}`;
/** 51:43 → «51M 43S», 55:00 → «55M», 1:09:12 → «1H 9M». */
const hms = (t: string) => {
  const [a, b, c] = t.split(':').map(Number);
  if (c !== undefined) return `${a}H ${b}M`;
  return b ? `${a}M ${b}S` : `${a}M`;
};
const dayRun = (m: ArtModel) => present([m.day, m.labels.run]).join(' ');

const COMPOSITIONS: Record<TemplateId, (ctx: Ctx, m: ArtModel) => void> = {
  '01-swiss-wide': (c, m) => {
    const L = 71;
    const R = 1009;
    const day = m.day ? word(c, m.day, W9, 84, { ref: ['WEDNESDAY', 668], max: R - L }) : null;
    const run = word(c, m.labels.run, W9, 43, { ref: ['RUN', 123], max: 600 });
    let [num, unit] = m.distance
      ? [
          word(c, m.distance, W9, 222, { ref: ['10.00', 723] }),
          word(c, 'KM', W9, 142, { ref: ['KM', 211] }),
        ]
      : [null, null];
    [num, unit] = squeeze([num, unit], 18, R - 59);
    const big = present([
      m.time && word(c, m.time, W9, 64, { ref: ['51:43', 192] }),
      m.pace && word(c, pace(m)!, W9, 64, { ref: ['5:10 /KM', 265] }),
    ]);
    const small = present([
      m.elev &&
        word(c, `${m.labels.elevation} ${m.elev} M`, W7, 21, { ref: ['ELEVATION 98 M', 243] }),
      kcal(m) && word(c, kcal(m)!, W7, 21, { ref: ['938 KCAL', 152] }),
      m.maxAlt &&
        word(c, `${m.labels.maxAltitude} ${m.maxAlt} M`, W7, 21, {
          ref: ['MAX ALTITUDE 80 M', 323],
        }),
    ]);
    // The small lines stack, so the row is as wide as the big values plus the widest line.
    const groups = big.length + (small.length ? 1 : 0);
    const dividers = Math.max(0, groups - 1) * (26 + 3 + 29);
    const rowW = big.reduce((s, b) => s + b.w, 0) + Math.max(0, ...small.map((s) => s.w));
    const k = rowW + dividers > R - 74 ? (R - 74 - dividers) / rowW : 1;
    const bigFit = big.map((b) => b.scaled(k));
    const smallFit = small.map((s) => s.scaled(k));
    const smallW = Math.max(0, ...smallFit.map((s) => s.w));
    // The whole data row (values, stacked lines, dividers) shrinks about its bottom edge.
    const dataTop = 781 - 80 * k;
    const divider = (x: number, dy: number) => rule(c, x, dataTop + dy, 3, 81 * k);

    flow(c, [
      row(241, 325, day, (c, dy) => day!.draw(c, L, 325 + dy), [day]),
      row(355, 398, true, (c, dy) => {
        run.draw(c, 74, 398 + dy);
        const x = 74 + run.w + 24;
        rule(c, x, 377 + dy, 1006 - x, 4);
      }),
      row(
        432,
        656,
        num,
        (c, dy) => {
          num!.draw(c, 59, 654 + dy);
          unit!.draw(c, 59 + num!.w + 18, 656 + dy);
        },
        [num],
      ),
      {
        ...row(701, 781, groups, (c, dy) => {
          let x = 74;
          bigFit.forEach((b, i) => {
            if (i) {
              divider(x + 26, dy);
              x += 58;
            }
            b.draw(c, x, 772 + dy);
            x += b.w;
          });
          if (smallFit.length) {
            if (bigFit.length) {
              divider(x + 26, dy);
              x += 58;
            }
            const first = 781 - 40 * k + ((smallFit.length - 1) * -29 * k + 21 * k) / 2;
            smallFit.forEach((s, i) => s.draw(c, x, first + i * 29 * k + dy));
            x += smallW;
          }
        }),
        rise: 80 * (1 - k),
      },
    ]);
  },

  '04-day-banner': (c, m) => {
    squareCoords(c, 'horizontal');
    const day = m.day
      ? word(c, m.day, W9, 158, { ref: ['WEDNESDAY', 956], fill: 956, max: 956 })
      : null;
    // Three equal sections under the rule (68–1013), as O1: words left-aligned, distance and
    // calories centred, time and pace right-aligned. Figures in the wide black face, words in the
    // wide face, one size for all (shrunk together if a section overflows). Each section keeps
    // its first line filled first.
    const cell = (text: string | null | undefined, face: Face) =>
      text ? word(c, text, face, 31) : null;
    let cols = [
      present([cell(m.labels.workout, W7), cell(m.labels.run, W7)]),
      present([cell(km(m), W9), cell(kcal(m), W9)]),
      present([cell(m.time, W9), cell(pace(m), W9)]),
    ];
    const section = 945 / 3;
    const widest = Math.max(1, ...cols.flat().map((i) => i.w));
    const k = widest > section - 24 ? (section - 24) / widest : 1;
    cols = cols.map((col) => col.map((i) => i.scaled(k)));
    const lines = [622, 622 + 54 * k];
    flow(c, [
      row(366, 524, day, (c, dy) => day!.draw(c, 62, 524 + dy), [day]),
      row(560, 563, day, (c, dy) => rule(c, 68, 560 + dy, 945, 3)),
      row(
        591,
        lines[0] + (Math.max(...cols.map((col) => col.length)) - 1) * 54 * k,
        true,
        (c, dy) => {
          cols[0].forEach((i, n) => i.draw(c, 68, lines[n] + dy));
          cols[1].forEach((i, n) => i.draw(c, 540.5 - i.w / 2, lines[n] + dy));
          cols[2].forEach((i, n) => i.drawRight(c, 1013, lines[n] + dy));
        },
      ),
    ]);
  },

  '07-split-timing': (c, m) => {
    const [day, run] = squeeze(
      [
        m.day ? word(c, m.day, W9, 48, { ref: ['WEDNESDAY', 341] }) : null,
        word(c, m.labels.run, W9, 48, { ref: ['RUN', 114] }),
      ],
      60,
      940,
    );
    const dist = m.distance
      ? word(c, km(m)!, W9, 192, { ref: ['10.00 KM', 961], fill: 961, max: 961 })
      : null;
    // Values in the wide face, like the distance above (Jose, 2026-12-09), on one shared size.
    // Each column is as wide as its own content, so the long pace keeps a usable size: time,
    // a 44 px gap, the divider, 44 px, pace; the pair shrinks together to the 941 px row.
    // Labels share one smaller size. The row is as tall as label, 22 px gap and value.
    const raw = present([
      m.time && { label: word(c, m.labels.time, W7, 28), value: word(c, m.time, W9, 72) },
      m.pace && { label: word(c, m.labels.pace, W7, 28), value: word(c, pace(m)!, W9, 72) },
    ]);
    const gap = 44;
    const room = 941 - (raw.length - 1) * (2 * gap + 4);
    const kv = Math.min(
      1,
      room /
        Math.max(
          1,
          raw.reduce((sum, col) => sum + Math.max(col.value.w, col.label.w), 0),
        ),
    );
    const kl = Math.min(1, kv * 1.15);
    const cols = raw.map((col) => ({ label: col.label.scaled(kl), value: col.value.scaled(kv) }));
    const labelBase = 644 + 28 * kl;
    const valueBase = labelBase + 22 + 72 * kv;
    const xs = cols.reduce<number[]>(
      (acc, _col, i) =>
        i
          ? [...acc, acc[i - 1] + Math.max(cols[i - 1].value.w, cols[i - 1].label.w) + 2 * gap + 4]
          : [70],
      [],
    );
    flow(c, [
      row(
        259,
        307,
        true,
        (c, dy) => {
          day?.draw(c, 70, 307 + dy);
          run!.drawRight(c, 1011, 307 + dy);
        },
        [day, run],
      ),
      row(334, 339, dist, (c, dy) => rule(c, 71, 334 + dy, 941, 5)),
      row(371, 565, dist, (c, dy) => dist!.draw(c, 60, 564 + dy), [dist]),
      row(602, 607, dist && cols.length, (c, dy) => rule(c, 71, 602 + dy, 941, 5)),
      row(644, valueBase, cols.length, (c, dy) => {
        cols.forEach((col, i) => {
          col.label.draw(c, xs[i], labelBase + dy);
          col.value.draw(c, xs[i] - 1, valueBase + dy);
        });
        if (cols.length === 2) rule(c, xs[1] - gap - 4, 644 + dy, 4, valueBase - 644);
      }),
    ]);
  },

  '08-corner-grid': (c, m) => {
    const [day, run] = squeeze(
      [
        m.day ? word(c, m.day, W9, 62, { ref: ['WEDNESDAY', 462] }) : null,
        word(c, m.labels.run, W9, 62, { ref: ['RUN', 124] }),
      ],
      60,
      938,
    );
    const dist = m.distance ? word(c, km(m)!, W9, 260, { fill: 938, max: 938 }) : null;
    // Values in the wide black face, like the distance above (Jose, 2026-12-09), all on one size,
    // labels on one smaller size. Each column is as wide as its value; the columns spread over
    // the 937 px row (first at the left edge, last right-aligned to the right one) with at least 72 px
    // between them, shrinking together when they do not fit. The row is as tall as label, a
    // 22 px gap and value.
    const raw = present([
      m.time && [m.labels.time, m.time],
      m.pace && [m.labels.pace, pace(m)!],
      m.elev && [m.labels.elevation, metres(m.elev)!],
    ] as ([string, string] | null | '')[]).map(([label, value]) => ({
      label: word(c, label, W7, 26),
      value: word(c, value, W9, 72),
    }));
    const minGap = 72;
    const widths = raw.map((col) => col.value.w);
    const total = widths.reduce((a, b) => a + b, 0);
    const k = Math.min(1, (937 - minGap * Math.max(0, raw.length - 1)) / Math.max(1, total));
    const gap = raw.length > 1 ? (937 - total * k) / (raw.length - 1) : 0;
    // The last column is right-aligned to the edge. A label may run past its value into the gap
    // beside it (24 px clear); the gap before the last column is shared by the two labels.
    const last = raw.length - 1;
    const room = (i: number) =>
      widths[i] * k +
      (gap - 24) * ((i < last ? (i + 1 === last ? 0.5 : 1) : 0) + (i && i === last ? 0.5 : 0));
    const kl = Math.min(1, ...raw.map((col, i) => (raw.length > 1 ? room(i) : 937) / col.label.w));
    const fitted = raw.map((col) => ({ label: col.label.scaled(kl), value: col.value.scaled(k) }));
    const xs = widths.reduce<number[]>(
      (acc, _w, i) => (i ? [...acc, acc[i - 1] + widths[i - 1] * k + gap] : [73]),
      [],
    );
    const labelBase = 638 + 26 * kl;
    const valueBase = labelBase + 22 + Math.max(0, ...fitted.map((col) => col.value.height));
    const grow = valueBase - 751;
    const [cal, maxAlt] = squeeze(
      [
        kcal(m) ? word(c, kcal(m)!, W7, 33, { ref: ['938 KCAL', 172] }) : null,
        m.maxAlt
          ? word(c, `${m.labels.maxAltitude} ${m.maxAlt} M`, W7, 33, {
              ref: ['MAX ALTITUDE 80 M', 380],
            })
          : null,
      ],
      60,
      937,
    );
    flow(c, [
      row(
        182,
        244,
        true,
        (c, dy) => {
          day?.draw(c, 71, 244 + dy);
          run!.drawRight(c, 1009, 244 + dy);
        },
        [day, run],
      ),
      row(286, 546, dist, (c, dy) => dist!.draw(c, 71, 546 + dy), [dist]),
      row(600, 604, fitted.length || cal || maxAlt, (c, dy) => rule(c, 74, 600 + dy, 935, 4)),
      row(638, valueBase, fitted.length, (c, dy) =>
        fitted.forEach((col, i) => {
          if (i && i === last) {
            col.label.drawRight(c, 1010, labelBase + dy);
            col.value.drawRight(c, 1010, valueBase + dy);
          } else {
            col.label.draw(c, xs[i], labelBase + dy);
            col.value.draw(c, xs[i] - 1, valueBase + dy);
          }
        }),
      ),
      // The rows below keep their reference gaps (36 px to the rule) from the taller value row.
      row(787 + grow, 790 + grow, fitted.length && (cal || maxAlt), (c, dy) =>
        rule(c, 74, 787 + grow + dy, 935, 3),
      ),
      row(
        822 + grow,
        855 + grow,
        cal || maxAlt,
        (c, dy) => {
          cal?.draw(c, 73, 855 + grow + dy);
          maxAlt?.drawRight(c, 1010, 855 + grow + dy);
        },
        [cal, maxAlt],
      ),
    ]);
  },

  '03-horizontal-run-edition': (c, m) => {
    // Figures in the wide black face (Jose, 2026-12-09). The distance leads at the left; time and
    // pace stack at the right edge, right-aligned, the stack exactly as tall as the distance
    // (first line on its top, second on its baseline). Distance, 48 px and the stack fill the
    // header's width (25–989); a lone figure fills it alone (up to the cap size).
    const dist = m.distance ? word(c, km(m)!, W9, 100) : null;
    const stack = present([m.time && word(c, m.time, W9, 40), m.pace && word(c, pace(m)!, W9, 40)]);
    const stackW = Math.max(0, ...stack.map((i) => i.w));
    const k = Math.min(
      1,
      (964 - (dist && stack.length ? 48 : 0)) / Math.max(1, (dist?.w ?? 0) + stackW),
    );
    const d = dist?.scaled(k) ?? null;
    // Stack lines: two lines of cap h with a gap of 0.5 h span the distance's cap height.
    const tall = d ? d.height : 100 * k;
    const h =
      stack.length === 2 ? tall / 2.5 : stack.length ? Math.min(tall, 40 * k * 2.5) / 2.5 : 0;
    const lines = stack.map((i) => i.scaled(h / 40));
    const top = 143;
    const base = top + tall;
    // The header is smaller than the figures (30 px cap) so the data leads.
    const header = word(c, dayRun(m), W9, 30, { max: 800 - 26 });
    flow(c, [
      row(65, 95, true, (c, dy) => {
        header.draw(c, 26, 95 + dy);
        const x = 26 + header.w + 33;
        if (989 - x > 40) rule(c, x, 79 + dy, 989 - x, 3);
      }),
      row(
        top,
        base,
        d || lines.length,
        (c, dy) => {
          d?.draw(c, 25, base + dy);
          if (lines.length === 2) {
            lines[0].drawRight(c, 989, top + h + dy);
            lines[1].drawRight(c, 989, base + dy);
          } else lines[0]?.drawRight(c, 989, base + dy);
        },
        [d, ...lines],
      ),
    ]);
  },

  '04-horizontal-timing-bar': (c, m) => {
    // Values in the wide black face (Jose, 2026-12-09) on one size, labels in the wide face on one
    // smaller size. Each column is as wide as its value, with a 3 px divider 24 px from each
    // neighbour; the bar shrinks to the 960 px strip and is centred on it. The dividers run
    // from the top of the labels to the values' baseline.
    const raw = present([
      m.distance && [m.labels.distance, km(m)!],
      m.time && [m.labels.time, m.time],
      m.pace && [m.labels.pace, pace(m)!],
    ] as ([string, string] | null | '')[]).map(([label, value]) => ({
      label: word(c, label, W7, 26),
      value: word(c, value, W9, 72),
    }));
    const gap = 24;
    const dividers = Math.max(0, raw.length - 1) * (2 * gap + 3);
    const total = raw.reduce((sum, col) => sum + col.value.w, 0);
    const k = Math.min(1, (960 - dividers) / Math.max(1, total));
    const values = raw.map((col) => col.value.scaled(k));
    // Labels at most half the values' cap height, and never wider than their value.
    const kl = Math.min(
      (values[0]?.height ?? 72) / 2 / 26,
      ...raw.map((col, i) => values[i].w / col.label.w),
    );
    const labels = raw.map((col) => col.label.scaled(kl));
    const span = values.reduce((sum, v) => sum + v.w, 0) + dividers;
    const labelBase = 65 + 26 * kl;
    const valueBase = labelBase + 22 + Math.max(0, ...values.map((v) => v.height));
    flow(c, [
      row(65, valueBase, values.length, (c, dy) => {
        let x = 508 - span / 2;
        values.forEach((value, i) => {
          if (i) {
            rule(c, x + gap, 65 + dy, 3, valueBase - 65);
            x += 2 * gap + 3;
          }
          labels[i].draw(c, x, labelBase + dy);
          value.draw(c, x, valueBase + dy);
          x += value.w;
        });
      }),
    ]);
  },

  // Originals: Jose's own designs, measured on his references (×2.218 to the 956 px width).

  'o1-day-block': (c, m) => {
    // One title: the day fills the whole width whatever its length (grows at most 1.3×).
    // Below, three sections of equal width (956 / 3): left-aligned, centred and right-aligned.
    // Every text shares one size, shrunk together if a line would overflow its section; each
    // value keeps its line when another is hidden.
    const day = m.day ? word(c, m.day, W9, 108.7, { fill: 956, max: 956 }) : null;
    const cell = (text: string | null | undefined | false) =>
      text ? word(c, text, T7, 26.6) : null;
    const raw = [
      [cell(m.labels.workout), cell(m.labels.run)],
      [cell(km(m)), cell(metres(m.elev))],
      [cell(m.time && hms(m.time)), cell(pace(m))],
    ];
    const section = 956 / 3;
    const widest = Math.max(0, ...raw.flat().map((i) => i?.w ?? 0));
    const k = widest > section - 24 ? (section - 24) / widest : 1;
    const cols = raw.map((col) => col.map((i) => i?.scaled(k) ?? null));
    // A decimal comma on the first line pushes the second one down by its extra depth.
    const firstLine = cols.map((col) => col[0]);
    const pitch = 33.3 + Math.max(0, ...firstLine.map((i) => i?.drop ?? 0));
    flow(c, [
      row(444.6, 551.1, day, (c, dy) => day!.draw(c, 62, 551.1 + dy), [day]),
      row(
        575.5,
        635.4,
        true,
        (c, dy) =>
          cols.forEach((col, i) =>
            col.forEach((ink, n) => {
              if (!ink) return;
              const base = 602.1 + n * pitch + dy;
              if (i === 0) ink.draw(c, 62, base);
              else if (i === 1) ink.draw(c, 540 - ink.w / 2, base);
              else ink.drawRight(c, 1018, base);
            }),
          ),
        firstLine,
      ),
    ]);
  },

  // Started as an exact copy of 06 Triple Headline, which Jose then removed from the squares
  // (2026-12-09): this is now the only triple-headline template.
  'o2-triple-headline': (c, m) => {
    const line = (text: string | null | undefined, cap: number, sample: [string, number]) =>
      text ? word(c, text, W9, cap, { ref: sample, fill: 956, max: 956 }) : null;
    const day = line(m.day, 131, ['WEDNESDAY', 955]);
    const dist = line(km(m), 169, ['10.00 KM', 956]);
    // The pace (5’10”) is shorter than the other lines: it takes the distance's size, left-aligned.
    const pc = pace(m) ? word(c, pace(m)!, W9, dist?.height ?? 167, { max: 956 }) : null;
    const pcBase = 570 + (pc?.height ?? 166);
    const grow = pcBase - 736;
    const [time, elev] = squeeze(
      [
        m.time ? word(c, m.time, W9, 50, { ref: ['51:43', 189] }) : null,
        metres(m.elev) ? word(c, metres(m.elev)!, W9, 50, { ref: ['98 M', 150] }) : null,
      ],
      80,
      949,
    );
    flow(c, [
      row(209, 340, day, (c, dy) => day!.draw(c, 63, 340 + dy), [day]),
      row(367, 536, dist, (c, dy) => dist!.draw(c, 62, 536 + dy), [dist]),
      row(570, pcBase, pc, (c, dy) => pc!.draw(c, 62, pcBase + dy), [pc]),
      row(
        776 + grow,
        825 + grow,
        time || elev,
        (c, dy) => {
          time?.draw(c, 66, 825 + grow + dy);
          elev?.drawRight(c, 1015, 825 + grow + dy);
        },
        [time, elev],
      ),
    ]);
  },
  'o3-distance-block': (c, m) => {
    // Jose's design (×2.208 to the 956 px width): the distance fills the width, tightly
    // tracked; below, pace, total time and elevation in three equal sections (left-aligned,
    // centred, right-aligned) sharing one size. Each value keeps its place when another is
    // hidden.
    const dist = m.distance
      ? word(c, km(m)!, W9, 117, { fill: 956, max: 956, track: -0.12 })
      : null;
    const cell = (text: string | null | undefined | false) =>
      text ? word(c, text, T8, 33.1) : null;
    const raw = [cell(pace(m)), cell(m.time && hms(m.time)), cell(metres(m.elev))];
    const section = 956 / 3;
    const widest = Math.max(0, ...raw.map((i) => i?.w ?? 0));
    const k = widest > section - 24 ? (section - 24) / widest : 1;
    const [left, mid, right] = raw.map((i) => i?.scaled(k) ?? null);
    flow(c, [
      row(449.5, 566.5, dist, (c, dy) => dist!.draw(c, 62, 566.5 + dy), [dist]),
      row(597.4, 630.5, left || mid || right, (c, dy) => {
        left?.draw(c, 62, 630.5 + dy);
        mid?.draw(c, 540 - mid.w / 2, 630.5 + dy);
        right?.drawRight(c, 1018, 630.5 + dy);
      }),
    ]);
  },
};
