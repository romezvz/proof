import { type ArtModel } from './artwork';
import { Ctx, DAY_TALL, Face, Fit, W9, rule, squeeze, word } from './ink';

/*
 * Templates of the 2026-12-27 round, chosen by Jose. Drawn in square coordinates (1080), 956 px
 * wide like the Originals. Each one is a stack of pieces centred on the square: a hidden value
 * takes its piece away and the rest closes up.
 */

const L = 62;
const W = 956;
const R = L + W;
const MID = 540;

const HAND: Face = { family: 'Reenie Beanie', weight: 400 };
const SERIF: Face = { family: 'Instrument Serif', weight: 400 };
const ITALIC: Face = { family: 'Instrument Serif', weight: 400, italic: true };

/** Marks 5’10”, as in every artwork (Jose, 2026-12-09). */
const marks = (m: ArtModel) => m.pace && m.pace.replace(':', '’') + '”';
const km = (m: ArtModel) => m.distance && `${m.distance} KM`;
const kmLow = (m: ArtModel) => m.distance && `${m.distance} km`;
const pacePerKm = (m: ArtModel) => m.pace && `${marks(m)} /KM`;
/** The day as people write it (Domingo), not in capitals. */
const plainDay = (m: ArtModel) => m.dayPlain ?? m.day;
const fillIn = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');

type Maybe<T> = T | null | undefined | false | '';
const present = <T>(items: Maybe<T>[]): T[] => items.filter(Boolean) as T[];

// ---------------------------------------------------------------------------------------------
// Pieces

interface Piece {
  h: number;
  /** Space above it, when it is not the first one. */
  gap: number;
  draw(top: number): void;
}

const height = (pieces: Piece[]) => pieces.reduce((sum, p, i) => sum + p.h + (i ? p.gap : 0), 0);

function drawFrom(pieces: Piece[], top: number): void {
  pieces.forEach((p, i) => {
    if (i) top += p.gap;
    p.draw(top);
    top += p.h;
  });
}

const stack = (pieces: Maybe<Piece>[], centre = MID) => {
  const list = present(pieces);
  drawFrom(list, centre - height(list) / 2);
};

type Align = 'left' | 'center' | 'right';

/** One line of text, as tall as its capitals. */
function line(
  c: Ctx,
  text: Maybe<string>,
  face: Face,
  cap: number,
  gap: number,
  align: Align = 'left',
  fit: Fit = { max: W },
  [x0, x1] = [L, R],
): Piece | null {
  if (!text) return null;
  const ink = word(c, text, face, cap, fit);
  const x = align === 'left' ? x0 : align === 'right' ? x1 - ink.w : (x0 + x1 - ink.w) / 2;
  return { h: ink.height, gap, draw: (top) => ink.draw(c, x, top + ink.height) };
}

/** Texts spread over the width: first at the left edge, last at the right one. */
function spread(
  c: Ctx,
  texts: Maybe<string>[],
  face: Face,
  cap: number,
  gap: number,
  [x0, x1] = [L, R],
): Piece | null {
  const raw = present(texts).map((text) => word(c, text, face, cap));
  if (!raw.length) return null;
  const min = cap * 1.1;
  const inks = squeeze(raw, min * (raw.length - 1), x1 - x0);
  const free = x1 - x0 - inks.reduce((sum, i) => sum + i.w, 0);
  const h = inks[0].height;
  return {
    h,
    gap,
    draw: (top) => {
      let x = x0;
      for (const ink of inks) {
        ink.draw(c, x, top + h);
        x += ink.w + free / Math.max(1, inks.length - 1);
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Shared parts

/** Headlines that fill the width, one per value; short ones stop at a 190 px cap height. */
const headlines = (c: Ctx, texts: Maybe<string>[]) =>
  texts.map((text) => line(c, text, W9, 190, 24));

/** One pen stroke per finished kilometre, in groups of five crossed out. */
function tally(c: Ctx, m: ArtModel): Piece | null {
  const count = Math.floor(Number(m.distance ?? 0));
  if (!count) return null;
  const groups = Math.ceil(count / 5);
  const perRow = groups <= 15 ? 5 : Math.ceil(Math.sqrt(groups * 2.4));
  const cols = Math.min(perRow, groups);
  const rows = Math.ceil(groups / perRow);
  const [stepX, stepY, w, h] = [196, 200, 150, 146];
  const wide = cols * stepX - (stepX - w);
  const tall = rows * stepY - (stepY - h);
  const s = Math.min(1, W / (wide + 20), 560 / tall);
  return {
    h: tall * s,
    gap: 0,
    draw: (top) => {
      c.save();
      c.translate(MID - (wide * s) / 2, top);
      c.scale(s, s);
      c.lineWidth = 11;
      c.lineCap = 'round';
      for (let k = 0; k < count; k++) {
        const group = Math.floor(k / 5);
        const x = (group % perRow) * stepX;
        const y = Math.floor(group / perRow) * stepY;
        const j = k % 5;
        // Fixed wobble: the same run always looks the same.
        const q = ((k * 37) % 11) - 5;
        c.beginPath();
        if (j < 4) {
          c.moveTo(x + 18 + j * 36 + q * 0.6, y + q);
          c.quadraticCurveTo(x + 18 + j * 36 - q, y + 70, x + 14 + j * 36 + q, y + 146 + q);
        } else {
          c.moveTo(x - 10, y + 112 + q);
          c.quadraticCurveTo(x + 70, y + 60, x + w + 10, y + 34 + q);
        }
        c.stroke();
      }
      c.restore();
    },
  };
}

const handDay = (m: ArtModel) => present([plainDay(m)?.toLocaleLowerCase(), kmLow(m)]).join(' · ');

/** 10.00 km en 47:01, or whichever of the two is shown. */
const distanceInTime = (m: ArtModel) =>
  m.distance && m.time
    ? fillIn(m.labels.distanceInTime, { d: kmLow(m)!, t: m.time })
    : kmLow(m) || m.time;

// ---------------------------------------------------------------------------------------------
// Compositions

export type StyleId =
  | 'headline-pace'
  | 'total-block'
  | 'stamp'
  | 'echo'
  | 'bib'
  | 'handwritten'
  | 'tally'
  | 'editorial';

export const STYLE_COMPOSITIONS: Record<StyleId, (c: Ctx, m: ArtModel) => void> = {
  'headline-pace': (c, m) =>
    stack([
      line(c, m.day, W9, 190, 24, 'left', { fill: W, max: W, tall: DAY_TALL }),
      ...headlines(c, [km(m), pacePerKm(m)]),
      line(c, m.time, W9, 48, 34),
    ]),

  'total-block': (c, m) => stack(headlines(c, [km(m), pacePerKm(m), m.time])),

  stamp: (c, m) => {
    c.lineWidth = 7;
    for (const radius of [470, 330]) {
      c.beginPath();
      c.arc(MID, MID, radius, 0, 2 * Math.PI);
      c.stroke();
    }
    // The first value shown takes the centre; the others go round, repeated until they fill it.
    const main = m.distance ?? m.time ?? marks(m) ?? m.labels.run;
    const around = present([
      m.day,
      main !== m.labels.run && m.labels.run,
      main !== m.time && m.time,
      m.pace && main !== marks(m) && pacePerKm(m),
    ]);
    stack([
      line(c, main, W9, 140, 0, 'center', { max: 540 }),
      m.distance && line(c, 'KM', W9, 62, 38, 'center'),
    ]);
    if (!around.length) return;
    const once = around.join(' • ') + ' • ';
    const cap = 44;
    c.font = '900 100px "Anybody Wide"';
    const size = (cap * 100) / c.measureText('H').actualBoundingBoxAscent;
    const track = 374;
    const round = 2 * Math.PI * track;
    c.font = `900 ${size}px "Anybody Wide"`;
    // Letter by letter, as they are drawn: measured together, kerning would leave the ring short.
    const natural = [...once].reduce((sum, ch) => sum + c.measureText(ch).width, 0);
    const times = Math.max(1, Math.floor((round * 0.97) / natural));
    const text = once.repeat(times);
    const k = Math.min(1, (round * 0.94) / (natural * times));
    const extra = (round - natural * times * k) / text.length;
    const baseline = 400 - (cap * k) / 2;
    c.save();
    c.font = `900 ${size * k}px "Anybody Wide"`;
    c.textAlign = 'center';
    let angle = -Math.PI / 2 - Math.min(0.9, c.measureText(around[0]).width / 2 / track);
    for (const ch of text) {
      const half = (c.measureText(ch).width + extra) / 2 / track;
      angle += half;
      c.save();
      c.translate(MID + baseline * Math.cos(angle), MID + baseline * Math.sin(angle));
      c.rotate(angle + Math.PI / 2);
      c.fillText(ch, 0, 0);
      c.restore();
      angle += half;
    }
    c.restore();
  },

  echo: (c, m) => {
    const [main, ...rest] = present([km(m), m.time, marks(m), m.day]);
    if (!main) return;
    const ink = word(c, main, W9, 122, { max: W - 4, track: 0.06 });
    c.lineJoin = 'round';
    // The day leads the small row when the distance is the one repeated.
    const small = m.distance ? present([m.day, m.time, marks(m)]) : rest;
    stack([
      ...[0, 1, 2, 3, 4].map((i) => ({
        h: ink.height,
        gap: 26,
        draw: (top: number) => ink.draw(c, L + 2, top + ink.height, i === 2 ? 0 : 4),
      })),
      spread(c, small, W9, 36, 40),
    ]);
  },

  bib: (c, m) => {
    // Wider than the rest, so that the distance and its unit share one line (Jose, 2026-12-27).
    const [x0, x1] = [32, 1048];
    const sections = [
      present([line(c, m.day, W9, 58, 0, 'center', { max: 720 })]),
      present([line(c, km(m), W9, 150, 0, 'center', { max: 908 })]),
      present([
        m.time && m.pace
          ? spread(c, [m.time, marks(m)], W9, 54, 0, [x0 + 100, x1 - 100])
          : line(c, m.time || marks(m), W9, 54, 0, 'center'),
      ]),
    ].filter((s) => s.length);
    if (!sections.length) sections.push(present([line(c, m.labels.run, W9, 58, 0, 'center')]));
    const pad = 58;
    const h = sections.reduce((sum, s) => sum + height(s) + 2 * pad, 0);
    let y = MID - h / 2;
    c.lineWidth = 10;
    c.beginPath();
    c.roundRect(x0 + 5, y + 5, x1 - x0 - 10, h - 10, 44);
    c.stroke();
    for (const x of [x0 + 50, x1 - 50])
      for (const hole of [y + 50, y + h - 50]) {
        c.beginPath();
        c.arc(x, hole, 15, 0, 2 * Math.PI);
        c.fill();
      }
    sections.forEach((section, i) => {
      if (i) rule(c, x0 + 5, y - 3, x1 - x0 - 10, 6);
      drawFrom(section, y + pad);
      y += height(section) + 2 * pad;
    });
  },

  handwritten: (c, m) =>
    stack([
      tally(c, m),
      line(c, handDay(m), HAND, 84, 76, 'center'),
      line(c, present([m.time, marks(m)]).join(' · '), HAND, 62, 62, 'center'),
    ]),

  tally: (c, m) => stack([tally(c, m), line(c, handDay(m), HAND, 92, 80, 'center')]),

  editorial: (c, m) =>
    stack([
      line(c, plainDay(m), ITALIC, 210, 0, 'center'),
      line(c, distanceInTime(m), SERIF, 88, 96, 'center'),
      line(c, m.pace && fillIn(m.labels.perKm, { p: marks(m)! }), ITALIC, 56, 60, 'center'),
    ]),
};
