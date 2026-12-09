import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { EditorStore } from './editor.store';
import { deliver, fileName, renderPng } from './export';

export type ExportState = 'idle' | 'exporting' | 'done' | 'failed' | 'invalid';

/** Export flow shared by the editor's action bar and the expanded preview. */
@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly store = inject(EditorStore);

  readonly state = signal<ExportState>('idle');

  constructor() {
    // Any edit clears the last result ("ready" or "failed") so it never describes an older artwork.
    effect(() => {
      this.store.art();
      this.store.color();
      this.store.opacity();
      untracked(() => this.reset());
    });
  }

  async run(): Promise<void> {
    if (this.state() === 'exporting' || this.store.opacity() === 0) return;
    if (!this.store.requiredValid()) {
      this.state.set('invalid');
      return;
    }
    this.state.set('exporting');
    try {
      const blob = await renderPng(this.store.art(), this.store.color(), this.store.opacity());
      const delivered = await deliver(blob, fileName());
      this.state.set(delivered ? 'done' : 'idle');
    } catch (error) {
      console.error(error);
      this.state.set('failed');
    }
  }

  reset(): void {
    if (this.state() !== 'exporting') this.state.set('idle');
  }
}
