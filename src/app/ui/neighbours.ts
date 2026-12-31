import { DestroyRef, Signal, afterNextRender, inject, signal } from '@angular/core';

/**
 * How many artworks to draw at each side of the one in the middle, in the editor's carousel and in the
 * landing's strip: the ones that reach the edges of the screen plus one that waits outside. They come
 * after the first paint, a pair at a time: the first use of every typeface is slow, and all of them at
 * once would block the page.
 */
export function neighbours(view: () => HTMLElement, tile: string, gap: string): Signal<number> {
  const drawn = signal(0);
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 120));
  let needed = 0;
  const grow = () => {
    if (drawn() >= needed) return;
    drawn.update((now) => now + 1);
    idle(grow);
  };
  const destroyRef = inject(DestroyRef);
  afterNextRender(() => {
    const observer = new ResizeObserver(() => {
      const width = view().querySelector<HTMLElement>(tile)?.offsetWidth;
      if (!width) return;
      const space = parseFloat(getComputedStyle(view()).getPropertyValue(gap));
      needed = Math.ceil((view().clientWidth - width) / 2 / (width + space)) + 1;
      if (drawn() > needed) drawn.set(needed);
      idle(grow);
    });
    observer.observe(view());
    destroyRef.onDestroy(() => observer.disconnect());
  });
  return drawn.asReadonly();
}
