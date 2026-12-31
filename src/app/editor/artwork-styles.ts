import { type ArtModel } from './artwork';
import { Ctx, DAY_TALL, Face, Fit, H9, Ink, W9, rule, squeeze, word } from './ink';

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

/** The day, or a long name in two lines instead of a tiny one. */
function name(c: Ctx, text: string | null, cap: number, max: number) {
  if (!text) return null;
  const whole = word(c, text, W9, cap, { max });
  let inks: Ink[] = [whole];
  if (whole.k < 0.75 && text.includes(' ')) {
    const words = text.split(' ');
    const cuts = words.slice(1).map((_, i) => {
      const lines = [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')];
      return lines.map((part) => word(c, part, W9, cap));
    });
    const wide = (lines: Ink[]) => Math.max(...lines.map((ink) => ink.w));
    const best = cuts.reduce((a, b) => (wide(b) < wide(a) ? b : a));
    const k = Math.min(0.85, max / wide(best));
    inks = best.map((ink) => ink.scaled(k));
  }
  const [h, space] = [inks[0].height, inks[0].height * 0.38];
  return {
    w: Math.max(...inks.map((ink) => ink.w)),
    h: inks.length * h + (inks.length - 1) * space,
    draw: (x: number, top: number, align: 'left' | 'center') =>
      inks.forEach((ink, i) =>
        ink.draw(c, align === 'left' ? x : x - ink.w / 2, top + h + i * (h + space)),
      ),
  };
}

/** Takes out of what is already drawn: the photo under the artwork shows through. */
function cutOut(c: Ctx, draw: () => void): void {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  draw();
  c.restore();
}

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
  | 'speed'
  | 'stamp'
  | 'echo'
  | 'bib'
  | 'handwritten'
  | 'track'
  | 'editorial'
  | 'plates'
  | 'split'
  | 'bend';

export const STYLE_COMPOSITIONS: Record<StyleId, (c: Ctx, m: ArtModel) => void> = {
  'headline-pace': (c, m) =>
    stack([
      line(c, m.day, W9, 190, 24, 'left', { fill: W, max: W, tall: DAY_TALL }),
      ...headlines(c, [km(m), pacePerKm(m)]),
      line(c, m.time, W9, 48, 34),
    ]),

  speed: (c, m) => {
    // The whole block leans forward on one axis (Jose, 2026-12-31). The figure is cut by slits that
    // widen towards the ground.
    const lean = 0.22;
    const cap = 54;
    const gap = 40;
    // Its height leans too: what it takes sideways is left out of the width.
    const w = W - 100;
    const [x0, x1] = [MID - w / 2, MID + w / 2];
    const main = m.distance ?? m.time ?? marks(m) ?? m.labels.run;
    const natural = word(c, main, H9, 300);
    const figure = natural.scaled(Math.min(w / natural.w, 1.35));
    const day = name(c, m.day, cap, w * 0.72);
    const unit = m.distance ? word(c, 'KM', W9, cap) : null;
    const [time, pace] = squeeze(
      [main !== m.time && m.time, main !== marks(m) && pacePerKm(m)].map((text) =>
        text ? word(c, text, W9, cap) : null,
      ),
      60,
      w,
    );
    const slits = 7;
    const step = figure.height / (slits - 0.4);
    c.save();
    c.transform(1, 0, -lean, 1, lean * MID, 0);
    stack([
      (day || unit) && {
        h: Math.max(day?.h ?? 0, unit ? cap : 0),
        gap: 0,
        draw: (top) => {
          const base = top + Math.max(day?.h ?? 0, unit ? cap : 0);
          day?.draw(x0, base - day.h, 'left');
          unit?.drawRight(c, x1, base);
        },
      },
      {
        h: figure.height,
        gap,
        draw: (top) => {
          c.save();
          c.beginPath();
          for (let i = 0; i < slits; i++) {
            // The first band reaches higher: round figures rise over the capitals.
            const over = i ? 0 : 30;
            c.rect(-400, top + i * step - over, 1880, step * (0.94 - i * 0.075) + over);
          }
          c.clip();
          figure.draw(c, MID - figure.w / 2, top + figure.height);
          c.restore();
        },
      },
      (time || pace) && {
        h: (time ?? pace)!.height,
        gap,
        draw: (top) => {
          const base = top + (time ?? pace)!.height;
          time?.draw(c, x0, base);
          if (time) pace?.drawRight(c, x1, base);
          else pace?.draw(c, x0, base);
        },
      },
    ]);
    c.restore();
  },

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
    const ink = word(c, main, W9, 122, { max: W - 8, track: 0.06 });
    c.lineJoin = 'round';
    // The day leads the small row when the distance is the one repeated.
    const small = m.distance ? present([m.day, m.time, marks(m)]) : rest;
    stack([
      ...[0, 1, 2, 3, 4].map((i) => ({
        h: ink.height,
        gap: 26,
        draw: (top: number) => ink.draw(c, L + 4, top + ink.height, i === 2 ? 0 : 4),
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

  track: (c, m) => {
    // An athletics track from above (Jose, 2026-12-31). The thick lane is the last lap: how far round
    // the 400 m the run ended.
    const tall = 560;
    const lanes = 5;
    const gap = 27;
    const [left, right] = [L + tall / 2, R - tall / 2];
    /** Path of a lane line, from the finish and in the direction of the race; returns its length. */
    const lane = (inset: number) => {
      const r = tall / 2 - inset;
      c.beginPath();
      c.moveTo(right, MID + r);
      c.arc(right, MID, r, Math.PI / 2, -Math.PI / 2, true);
      c.arc(left, MID, r, -Math.PI / 2, Math.PI / 2, true);
      c.closePath();
      return 2 * Math.PI * r + 2 * (right - left);
    };
    c.lineWidth = 5;
    for (let i = 0; i < lanes; i++) {
      lane(4 + i * gap);
      c.stroke();
    }
    const last = ((Number(m.distance ?? 0) * 1000) % 400) / 400;
    const lap = last < 0.005 || last > 0.995 ? 1 : last;
    const length = lane(4 + (lanes - 1.5) * gap);
    c.lineWidth = gap - 11;
    c.setLineDash([length * lap, length * 2]);
    c.stroke();
    c.setLineDash([]);
    const across = (lanes - 1) * gap;
    c.fillRect(right - 4, MID + tall / 2 - 4 - across, 9, across);

    const main = km(m) ?? m.time ?? marks(m) ?? m.labels.run;
    const day = name(c, m.day, 40, 470);
    const small = present([main !== m.time && m.time, main !== marks(m) && marks(m)]);
    // Clear of the thick lane, which closes in over and under the figure.
    const inks = squeeze(
      small.map((text) => word(c, text, W9, 40)),
      56,
      500,
    );
    const row = inks[0]?.height ?? 0;
    const space = 30;
    const free =
      tall - 2 * (4 + (lanes - 1) * gap + 34) - (day ? day.h + space : 0) - (row ? row + space : 0);
    const natural = word(c, main, H9, 150, { max: 620 });
    const figure = natural.scaled(Math.min(1, free / natural.height));
    const wide = inks.reduce((sum, i) => sum + i.w, 0) + (inks.length - 1) * 56;
    stack([
      day && { h: day.h, gap: 0, draw: (top) => day.draw(MID, top, 'center') },
      {
        h: figure.height,
        gap: space,
        draw: (top) => figure.draw(c, MID - figure.w / 2, top + figure.height),
      },
      inks.length > 0 && {
        h: row,
        gap: space,
        draw: (top) => {
          let x = MID - wide / 2;
          for (const ink of inks) {
            ink.draw(c, x, top + row);
            x += ink.w + 56;
          }
        },
      },
    ]);
  },

  editorial: (c, m) =>
    stack([
      line(c, plainDay(m), ITALIC, 210, 0, 'center'),
      line(c, distanceInTime(m), SERIF, 88, 96, 'center'),
      line(c, m.pace && fillIn(m.labels.perKm, { p: marks(m)! }), ITALIC, 56, 60, 'center'),
    ]),

  // The last three (Jose, 2026-12-31): the figures are the drawing, with a single gesture.

  plates: (c, m) => {
    // Three leaning plates with the data cut out of them.
    const lean = 0.24;
    const gap = 14;
    const pad = 34;
    const w = W - 110;
    const [x0, x1] = [MID - w / 2, MID + w / 2];
    const main = km(m) ?? m.time ?? marks(m) ?? m.labels.run;
    const figure = word(c, main, H9, 230, { max: w - 2 * pad });
    const day = name(c, m.day, 50, w * 0.72 - 2 * pad);
    const small = present([main !== m.time && m.time, main !== marks(m) && marks(m)]);
    const inks = small.map((text) => word(c, text, W9, 50));
    /** Bars thinner and thinner, from the last plate to the edge of the block. */
    const trail = (from: number, to: number, top: number, h: number) => {
      const way = Math.sign(to - from);
      let x = from;
      for (let bar = 40; bar > 4 && way * (to - x) >= bar; bar -= 6) {
        c.fillRect(way > 0 ? x : x - bar, top, bar, h);
        x += way * (bar + gap);
      }
    };
    c.save();
    c.transform(1, 0, -lean, 1, lean * MID, 0);
    stack([
      day && {
        h: day.h + 54,
        gap,
        draw: (top) => {
          const wide = day.w + 2 * pad;
          c.fillRect(x0, top, wide, day.h + 54);
          cutOut(c, () => day.draw(x0 + pad, top + 27, 'left'));
          trail(x0 + wide + gap, x1, top, day.h + 54);
        },
      },
      {
        h: figure.height + 2 * pad,
        gap,
        draw: (top) => {
          c.fillRect(x0, top, w, figure.height + 2 * pad);
          cutOut(c, () => figure.draw(c, MID - figure.w / 2, top + pad + figure.height));
        },
      },
      inks.length > 0 && {
        h: 104,
        gap,
        draw: (top) => {
          let right = x1;
          for (const ink of [...inks].reverse()) {
            const wide = ink.w + 2 * pad;
            const left = right - wide;
            c.fillRect(left, top, wide, 104);
            cutOut(c, () => ink.draw(c, left + pad, top + 77));
            right = left - gap;
          }
          trail(right, x0, top, 104);
        },
      },
    ]);
    c.restore();
  },

  split: (c, m) => {
    // The figure in two halves that slide apart, with the rest of the run between them.
    const slide = 34;
    const main = m.distance ?? m.time ?? marks(m) ?? m.labels.run;
    const natural = word(c, main, H9, 300);
    const figure = natural.scaled(Math.min((W - 2 * slide) / natural.w, 1.5));
    const h = figure.height;
    const day = name(c, m.day, 40, 400);
    const texts = present([main !== m.time && m.time, main !== marks(m) && pacePerKm(m)]);
    const room = W - (day && texts.length ? day.w + 44 : 0);
    const inks = squeeze(
      texts.map((text) => word(c, text, W9, 40)),
      44 * (texts.length - 1),
      room,
    );
    const tall = Math.max(day?.h ?? 0, inks[0]?.height ?? 0);
    const band = tall ? tall + 56 : 18;
    const top = MID - (h + band) / 2;
    const at = h * 0.52;
    const half = (from: number, to: number, x: number, base: number) => {
      c.save();
      c.beginPath();
      c.rect(-200, from, 1480, to - from);
      c.clip();
      figure.draw(c, MID - figure.w / 2 + x, base);
      c.restore();
    };
    half(top - 40, top + at, -slide, top + h);
    half(top + at + band, top + h + band + 40, slide, top + h + band);

    const middle = top + at + band / 2;
    const widths = [...(day ? [day.w] : []), ...inks.map((ink) => ink.w)];
    const free = W - widths.reduce((sum, wide) => sum + wide, 0);
    const space = free / Math.max(1, widths.length - 1);
    let x = widths.length > 1 ? L : MID - (widths[0] ?? 0) / 2;
    if (day) {
      day.draw(x, middle - day.h / 2, 'left');
      x += day.w + space;
    }
    for (const ink of inks) {
      ink.draw(c, x, middle + ink.height / 2);
      x += ink.w + space;
    }
  },

  bend: (c, m) => {
    // Stripes that run under the data, take the bend and come back, thinner towards the inside.
    const tall = 680;
    const centre = R - tall / 2;
    let inset = 0;
    c.save();
    [30, 23, 17, 11, 6].forEach((stripe, i) => {
      const r = tall / 2 - inset - stripe / 2;
      c.lineWidth = stripe;
      c.beginPath();
      c.moveTo(L + i * 95, MID - r);
      c.arc(centre, MID, r, -Math.PI / 2, Math.PI / 2);
      c.lineTo(L, MID + r);
      c.stroke();
      inset += stripe + 13;
    });
    c.restore();
    const room = R - inset - 40 - L;
    const main = km(m) ?? m.time ?? marks(m) ?? m.labels.run;
    const day = name(c, m.day, 46, room * 0.8);
    const gap = day && day.h > 60 ? 26 : 34;
    const small = present([main !== m.time && m.time, main !== marks(m) && marks(m)]);
    const inks = squeeze(
      small.map((text) => word(c, text, W9, 46)),
      64,
      room * 0.94,
    );
    // Always clear of the stripes, over and under it.
    const free =
      tall - 2 * (inset + 26) - (day ? day.h + gap : 0) - (inks[0] ? inks[0].height + gap : 0);
    const natural = word(c, main, H9, 160, { max: room });
    const figure = natural.scaled(Math.min(1, free / natural.height));
    stack([
      day && { h: day.h, gap: 0, draw: (top) => day.draw(L, top, 'left') },
      {
        h: figure.height,
        gap,
        draw: (top) => figure.draw(c, L, top + figure.height),
      },
      inks.length > 0 && {
        h: inks[0].height,
        gap,
        draw: (top) => {
          let x = L;
          for (const ink of inks) {
            ink.draw(c, x, top + ink.height);
            x += ink.w + 64;
          }
        },
      },
    ]);
  },
};
