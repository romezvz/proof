import { Component, computed, effect, inject, signal } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { EditorStore } from '../editor/editor.store';

interface Hsv {
  h: number;
  s: number;
  v: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function hexToHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return (
    '#' +
    [f(5), f(3), f(1)]
      .map((c) =>
        Math.round(c * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  );
}

/**
 * In-page colour picker (same on touch and desktop): saturation/brightness area, hue bar and
 * HEX field. Replaces the native colour input, which on phones opens a two-step system dialog.
 */
@Component({
  selector: 'app-color-picker',
  host: { class: 'flex flex-col gap-sm' },
  template: `
    @let t = i18n.t();
    <div
      #area
      role="slider"
      tabindex="0"
      [attr.aria-label]="t.customPicker"
      aria-valuemin="0"
      aria-valuemax="100"
      [attr.aria-valuenow]="round(hsv().s * 100)"
      [attr.aria-valuetext]="
        t.saturation +
        ' ' +
        round(hsv().s * 100) +
        ' %, ' +
        t.brightness +
        ' ' +
        round(hsv().v * 100) +
        ' %'
      "
      class="relative h-36 max-lg:[@media(max-height:700px)]:h-16 lg:h-28 rounded cursor-crosshair touch-none select-none focus-ring"
      [style.background-color]="hueColor()"
      (pointerdown)="startArea($event, area)"
      (pointermove)="moveArea($event, area)"
      (keydown)="keyArea($event)"
    >
      <div class="absolute inset-0 rounded bg-gradient-to-r from-white to-transparent"></div>
      <div class="absolute inset-0 rounded bg-gradient-to-t from-black to-transparent"></div>
      <div
        class="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)] pointer-events-none"
        [style.left.%]="hsv().s * 100"
        [style.top.%]="(1 - hsv().v) * 100"
        [style.background-color]="store.customColor()"
      ></div>
    </div>

    <input
      type="range"
      min="0"
      max="359"
      step="1"
      [value]="round(hsv().h)"
      (input)="onHue($event)"
      [attr.aria-label]="t.hue"
      class="hue-range w-full h-11 -my-2.5 mouse:h-6 mouse:my-0 rounded-full bg-transparent appearance-none cursor-pointer focus-ring"
    />

    <div class="flex items-center gap-sm">
      <span
        class="w-11 h-11 mouse:w-9 mouse:h-9 rounded shrink-0 border border-light-divider dark:border-dark-divider"
        [style.background-color]="store.customColor()"
        aria-hidden="true"
      ></span>
      <label
        class="flex-1 flex items-center gap-xs min-h-[44px] mouse:min-h-[36px] px-sm rounded bg-light-surface dark:bg-dark-surface border focus-within:ring-2 focus-within:ring-light-primary dark:focus-within:ring-dark-primary"
        [class]="
          hexInvalid()
            ? 'border-light-error dark:border-dark-error'
            : 'border-light-divider dark:border-dark-divider'
        "
      >
        <span
          class="font-label text-label-sm text-light-text-secondary dark:text-dark-text-secondary"
          >HEX</span
        >
        <input
          type="text"
          maxlength="7"
          autocomplete="off"
          spellcheck="false"
          [value]="hexText()"
          (input)="onHex($event)"
          (blur)="onHexBlur()"
          [attr.aria-label]="t.hexValue"
          [attr.aria-invalid]="hexInvalid()"
          class="w-full bg-transparent border-0 p-0 font-mono text-[16px] mouse:text-body-md uppercase text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-0"
        />
      </label>
    </div>
    @if (hexInvalid()) {
      <span class="font-label text-label-sm text-light-error dark:text-dark-error">{{
        t.hexError
      }}</span>
    }
  `,
  styles: `
    .hue-range {
      --hues: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
    }
    .hue-range::-webkit-slider-runnable-track {
      height: 24px;
      border-radius: 9999px;
      background: var(--hues);
    }
    .hue-range::-moz-range-track {
      height: 24px;
      border-radius: 9999px;
      background: var(--hues);
    }
    .hue-range::-webkit-slider-thumb {
      appearance: none;
      width: 24px;
      height: 24px;
      border-radius: 9999px;
      border: 2px solid #fff;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4);
      background: transparent;
    }
    .hue-range::-moz-range-thumb {
      width: 20px;
      height: 20px;
      border-radius: 9999px;
      border: 2px solid #fff;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4);
      background: transparent;
    }
  `,
})
export class ColorPicker {
  protected readonly store = inject(EditorStore);
  protected readonly i18n = inject(LanguageService);
  protected readonly round = Math.round;

  /** Kept apart from the HEX value so hue survives greys, black and white. */
  protected readonly hsv = signal<Hsv>(hexToHsv(this.store.customColor()));
  protected readonly hueColor = computed(() => hsvToHex({ h: this.hsv().h, s: 1, v: 1 }));
  protected readonly hexText = signal(this.store.customColor());
  protected readonly hexInvalid = signal(false);

  constructor() {
    // A colour set elsewhere (HEX field, restored state) moves the handles.
    effect(() => {
      const hex = this.store.customColor();
      if (hsvToHex(this.hsv()) !== hex) {
        const next = hexToHsv(hex);
        const current = this.hsv();
        this.hsv.set(next.s && next.v ? next : { ...next, h: current.h });
      }
    });
  }

  private apply(next: Hsv): void {
    this.hsv.set(next);
    const hex = hsvToHex(next);
    this.store.setCustomColor(hex);
    this.hexText.set(hex);
    this.hexInvalid.set(false);
  }

  protected startArea(event: PointerEvent, area: HTMLElement): void {
    area.setPointerCapture(event.pointerId);
    area.focus();
    this.pick(event, area);
  }

  protected moveArea(event: PointerEvent, area: HTMLElement): void {
    if (area.hasPointerCapture(event.pointerId)) this.pick(event, area);
  }

  private pick(event: PointerEvent, area: HTMLElement): void {
    const box = area.getBoundingClientRect();
    this.apply({
      h: this.hsv().h,
      s: clamp((event.clientX - box.left) / box.width, 0, 1),
      v: clamp(1 - (event.clientY - box.top) / box.height, 0, 1),
    });
  }

  /** Left/right: saturation; up/down: brightness (Shift: steps of 10 %). */
  protected keyArea(event: KeyboardEvent): void {
    const step = event.shiftKey ? 0.1 : 0.01;
    const { h, s, v } = this.hsv();
    const moves: Record<string, Hsv> = {
      ArrowLeft: { h, s: clamp(s - step, 0, 1), v },
      ArrowRight: { h, s: clamp(s + step, 0, 1), v },
      ArrowDown: { h, s, v: clamp(v - step, 0, 1) },
      ArrowUp: { h, s, v: clamp(v + step, 0, 1) },
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    this.apply(next);
  }

  protected onHue(event: Event): void {
    this.apply({ ...this.hsv(), h: Number((event.target as HTMLInputElement).value) });
  }

  protected onHex(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.hexText.set(value);
    if (this.store.setCustomColor(value)) this.hexInvalid.set(false);
  }

  protected onHexBlur(): void {
    // Left as it was: nothing has been chosen.
    if (this.hexText() === this.store.customColor()) return;
    const ok = this.store.setCustomColor(this.hexText());
    this.hexInvalid.set(!ok);
    if (ok) this.hexText.set(this.store.customColor());
  }
}
