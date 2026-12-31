/**
 * Artwork composition, shared by the live preview, the thumbnails, the landing and the PNG export.
 *
 * The base compositions are rebuilt from the original reference designs: every position,
 * cap height, rule and gap below was measured on them, in the pixels of each
 * reference (square 1080 × 1080, horizontal strip 1016 × 326). Strips are drawn centred inside
 * the square. Drawing scales the square to the
 * target canvas (preview size or the 1080 × 1080 export), so preview and export always match.
 *
 * Type: Anybody, except the written styles (artwork-styles.ts): width 150 (900 display and figures, 700 small text)
 * and width 125 for the Originals' small text, at its own proportions, shrinking as a whole
 * when longer data or another language would overflow its slot (`max`, `ref`).
 */

import { STYLE_COMPOSITIONS, StyleId } from './artwork-styles';
import { Ctx, DAY_TALL, Face, Ink, T8, W7, W9, rule, squeeze, word } from './ink';

export type TemplateId =
  StyleId | 'o1-day-block' | 'o3-distance-block' | '04-horizontal-timing-bar' | '01-swiss-wide';

/** Data an artwork can show. */
export type ArtData = 'day' | 'distance' | 'time' | 'pace';

export interface TemplateInfo {
  id: TemplateId;
  /** Data this template leaves out: the editor does not ask for it. */
  without?: readonly ArtData[];
}

/** Catalogue in picker order (Jose, 2026-12-27). */
export const TEMPLATES: TemplateInfo[] = [
  { id: 'headline-pace' },
  { id: '01-swiss-wide' },
  { id: 'speed' },
  { id: 'o1-day-block' },
  { id: 'o3-distance-block', without: ['day'] },
  { id: '04-horizontal-timing-bar', without: ['day'] },
  { id: 'echo' },
  { id: 'stamp' },
  { id: 'bib' },
  { id: 'handwritten' },
  { id: 'track' },
  { id: 'editorial' },
  { id: 'plates' },
  { id: 'split' },
  { id: 'bend' },
];

/** The app opens on the first of the list (Jose, 2026-12-27). */
export const DEFAULT_TEMPLATE: TemplateId = 'headline-pace';

export const templateInfo = (id: TemplateId): TemplateInfo => TEMPLATES.find((t) => t.id === id)!;

export const EXPORT_SIZE = 1080;

/** Artwork words, already localized; the single ones, upper-cased. */
export interface ArtLabels {
  run: string;
  distance: string;
  time: string;
  pace: string;
  /** Sentences of the written templates: {d} distance, {t} time, {p} pace. */
  distanceInTime: string;
  perKm: string;
}

/**
 * What the artwork shows: localized, validated and filtered by visibility (null = hidden or
 * empty). Numbers come formatted for the language (10.00 / 10,00).
 */
export interface ArtModel {
  template: TemplateId;
  day: string | null;
  /** The day as written, without the capitals. */
  dayPlain?: string | null;
  distance: string | null;
  time: string | null;
  pace: string | null;
  labels: ArtLabels;
}

/** Fonts every template may use; loaded before drawing (`document.fonts.load`). */
export const ART_FONTS = [
  '700 16px "Anybody Wide"',
  '900 16px "Anybody Wide"',
  '800 16px "Anybody Text"',
];

const HAND = '400 16px "Reenie Beanie"';
const HEAVY = '900 16px "Anybody Heavy"';
/** Faces only some templates use: loaded when one of them is drawn. */
const EXTRA_FONTS: Partial<Record<TemplateId, string[]>> = {
  handwritten: [HAND],
  speed: [HEAVY],
  track: [HEAVY],
  plates: [HEAVY],
  split: [HEAVY],
  bend: [HEAVY],
  editorial: ['400 16px "Instrument Serif"', 'italic 400 16px "Instrument Serif"'],
};

export function loadArtFonts(template?: TemplateId): Promise<unknown> {
  const extra = (template && EXTRA_FONTS[template]) || [];
  return Promise.all([...ART_FONTS, ...extra].map((font) => document.fonts.load(font)));
}

let layer: HTMLCanvasElement | null = null;

/**
 * Draws the artwork on a transparent canvas, as a square of `size` px with its corner at `origin`
 * (the canvas is that same square, except in the editor's card and the template thumbnails).
 */
export function drawArtwork(
  ctx: CanvasRenderingContext2D,
  size: number,
  model: ArtModel,
  color: string,
  opacity: number,
  origin = { x: 0, y: 0 },
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (opacity < 1) {
    // Overlapping glyph edges and rules would add up their alpha: draw the artwork opaque on
    // a layer, then apply the opacity once.
    layer ??= document.createElement('canvas');
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
    const layerCtx = layer.getContext('2d')!;
    drawArtwork(layerCtx, size, model, color, 1, origin);
    ctx.globalAlpha = opacity;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
    return;
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const k = size / EXPORT_SIZE;
  ctx.translate(origin.x, origin.y);
  ctx.scale(k, k);
  COMPOSITIONS[model.template](ctx, model);
  ctx.restore();
}

/** Canvas where the ink is measured, always the same one. */
let probe: CanvasRenderingContext2D | null = null;

/** Where the ink of the artwork is, as fractions of its square; null when nothing is drawn. */
export function inkBox(model: ArtModel): { x: number; y: number; w: number; h: number } | null {
  const size = 270;
  if (!probe) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    probe = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!probe) return null;
  drawArtwork(probe, size, model, '#000', 1);
  const { data } = probe.getImageData(0, 0, size, size);
  let [left, top, right, bottom] = [size, size, -1, -1];
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 16) continue;
    const x = ((i - 3) / 4) % size;
    const y = Math.floor((i - 3) / 4 / size);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  return {
    x: left / size,
    y: top / size,
    w: (right - left + 1) / size,
    h: (bottom - top + 1) / size,
  };
}

/** Plain-text summary of the artwork, for the canvas's accessible name. */
export function describeArtwork(model: ArtModel): string {
  const l = model.labels;
  return [
    model.day,
    model.distance && `${model.distance} KM`,
    model.time && `${l.time} ${model.time}`,
    model.pace && `${l.pace} ${model.pace} /KM`,
  ]
    .filter(Boolean)
    .join(' · ');
}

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
// Compositions (coordinates in the 1080 px square).

const km = (m: ArtModel) => m.distance && `${m.distance} KM`;
/** 5:10 → 5’10”. */
export const paceMarks = (p: string) => p.replace(':', '’') + '”';
/** Pace in every artwork as running marks, 5’10” (Jose, 2026-12-09). */
const pace = (m: ArtModel) => m.pace && paceMarks(m.pace);

const COMPOSITIONS: Record<TemplateId, (ctx: Ctx, m: ArtModel) => void> = {
  ...STYLE_COMPOSITIONS,
  '01-swiss-wide': (c, m) => {
    // Every row starts at the same left edge; day, distance, time and pace, without the word
    // RUN or rules (Jose, 2026-12-27).
    const L = 71;
    const R = 1009;
    const day = m.day ? word(c, m.day, W9, 84, { fill: R - L, max: R - L, tall: DAY_TALL }) : null;
    // The unit as large as the figure (Jose, 2026-12-27).
    const dist = m.distance ? word(c, km(m)!, W9, 222, { max: R - L }) : null;
    // Time at the left edge, pace at the right one, no divider (Jose, 2026-12-27).
    const [time, tempo] = squeeze(
      [
        m.time ? word(c, m.time, W9, 64, { ref: ['51:43', 192] }) : null,
        m.pace ? word(c, pace(m)!, W9, 64, { ref: ['5:10 /KM', 265] }) : null,
      ],
      58,
      R - L,
    );
    const k = (time ?? tempo)?.k ?? 1;

    flow(c, [
      row(314, 398, day, (c, dy) => day!.draw(c, L, 398 + dy), [day]),
      row(432, 654, dist, (c, dy) => dist!.draw(c, L, 654 + dy), [dist]),
      {
        ...row(701, 781, time || tempo, (c, dy) => {
          time?.draw(c, L, 772 + dy);
          tempo?.drawRight(c, R, 772 + dy);
        }),
        rise: 80 * (1 - k),
      },
    ]);
  },

  '04-horizontal-timing-bar': (c, m) => {
    // Measured on a 1016 × 326 strip, centred in the square.
    c.translate(32, 377);
    // Values in the wide black face on one size, labels in the wide face on one smaller size.
    // Columns over the 956 px width with open space between them, no dividers (Jose,
    // 2026-12-27): first at the left edge, last ending at the right one.
    const raw = present([
      m.distance && [m.labels.distance, km(m)!],
      m.time && [m.labels.time, m.time],
      m.pace && [m.labels.pace, pace(m)!],
    ] as ([string, string] | null | '')[]).map(([label, value]) => ({
      label: word(c, label, W7, 26),
      value: word(c, value, W9, 72),
    }));
    const gaps = Math.max(0, raw.length - 1);
    const total = raw.reduce((sum, col) => sum + col.value.w, 0);
    const k = Math.min(1, (956 - gaps * 72) / Math.max(1, total));
    const values = raw.map((col) => col.value.scaled(k));
    // Two columns alone stay together instead of drifting to the edges.
    const gap = Math.min(180, (956 - total * k) / Math.max(1, gaps));
    const kl = Math.min(
      ((values[0]?.height ?? 72) * 0.68) / 26,
      ...raw.map((col, i) => values[i].w / col.label.w),
    );
    const labels = raw.map((col) => col.label.scaled(kl));
    const span = total * k + gaps * gap;
    const labelBase = 65 + 26 * kl;
    const valueBase = labelBase + 28 + Math.max(0, ...values.map((v) => v.height));
    flow(c, [
      row(65, valueBase, values.length, (c, dy) => {
        let x = 508 - span / 2;
        values.forEach((value, i) => {
          labels[i].draw(c, x, labelBase + dy);
          value.draw(c, x, valueBase + dy);
          x += value.w + gap;
        });
      }),
    ]);
  },

  // Originals: Jose's own designs, measured on his references (×2.218 to the 956 px width).

  'o1-day-block': (c, m) => {
    // One title: the day fills the whole width whatever its length.
    // Below, distance, total time and pace (Jose, 2026-12-27) on one size: the first at the left
    // edge, the last at the right one, the time with the same space on both sides (at least
    // 40 px). Each keeps its place when another is hidden.
    const day = m.day ? word(c, m.day, W9, 108.7, { fill: 956, max: 956, tall: DAY_TALL }) : null;
    const cell = (text: string | null) => (text ? word(c, text, T8, 38) : null);
    const raw = [cell(km(m)), cell(m.time), cell(pace(m))];
    const wide = raw.reduce((sum, i) => sum + (i?.w ?? 0), 0);
    const k = Math.min(1, (956 - 80) / Math.max(1, wide));
    const [left, mid, right] = raw.map((i) => i?.scaled(k) ?? null);
    flow(c, [
      row(444.6, 551.1, day, (c, dy) => day!.draw(c, 62, 551.1 + dy), [day]),
      row(583, 621, left || mid || right, (c, dy) => {
        const base = 583 + 38 * k + dy;
        left?.draw(c, 62, base);
        // Halfway between its neighbours, or centred when one of them is missing.
        const middle = left && right ? 540 + (left.w - right.w) / 2 : 540;
        mid?.draw(c, middle - mid.w / 2, base);
        right?.drawRight(c, 1018, base);
      }),
    ]);
  },

  'o3-distance-block': (c, m) => {
    // Jose's design (×2.208 to the 956 px width): the distance fills the width, tightly
    // tracked; below, pace at the left edge and total time at the right one, sharing one size (Jose,
    // 2026-12-27: no elevation). Each keeps its place when the other is hidden.
    const dist = m.distance
      ? word(c, km(m)!, W9, 117, { fill: 956, max: 956, track: -0.12 })
      : null;
    const cell = (text: string | null | undefined | false) =>
      text ? word(c, text, T8, 33.1) : null;
    const raw = [cell(pace(m)), cell(m.time)];
    const section = 956 / 2;
    const widest = Math.max(0, ...raw.map((i) => i?.w ?? 0));
    const k = widest > section - 24 ? (section - 24) / widest : 1;
    const [left, right] = raw.map((i) => i?.scaled(k) ?? null);
    flow(c, [
      row(449.5, 566.5, dist, (c, dy) => dist!.draw(c, 62, 566.5 + dy), [dist]),
      row(597.4, 630.5, left || right, (c, dy) => {
        left?.draw(c, 62, 630.5 + dy);
        right?.drawRight(c, 1018, 630.5 + dy);
      }),
    ]);
  },
};
