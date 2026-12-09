import { Component, computed, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { EditorStore } from '../editor/editor.store';
import { ExportService } from '../editor/export.service';

/**
 * "Only text and stats are exported." + Export transparent PNG, with its feedback line
 * (exporting, ready, failed with Try again, or why export is disabled).
 */
@Component({
  selector: 'app-export-bar',
  host: { class: 'block' },
  template: `
    @let t = i18n.t();
    @let s = status();
    <div role="status" aria-live="polite" class="text-center font-label text-label-sm" [class]="s ? 'mb-sm ' + s.tone : ''">
      @if (s) {
        <span>{{ s.text }}</span>
        @if (s.retry) {
          <button type="button" (click)="exporter.run()" class="ml-xs underline underline-offset-2 font-semibold focus-ring rounded-sm">{{ t.tryAgain }}</button>
        }
      }
    </div>
    <div class="flex items-center justify-between gap-sm lg:gap-md">
      <div class="flex flex-col min-w-0">
        <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{{ t.exportNote }}</span>
        <span class="font-caption text-caption-xs text-light-text-secondary dark:text-dark-text-secondary">1080 × 1080</span>
      </div>
      <button
        type="button"
        [disabled]="!store.canExport() || exporter.state() === 'exporting'"
        [attr.aria-busy]="exporter.state() === 'exporting'"
        (click)="exporter.run()"
        class="min-h-[44px] px-lg shrink-0 whitespace-nowrap rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md inline-flex items-center justify-center gap-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary dark:focus-visible:ring-offset-dark-surface"
      >
        <span>{{ exporter.state() === 'exporting' ? t.exporting : t.exportBtn }}</span>
      </button>
    </div>
  `,
})
export class ExportBar {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(EditorStore);
  protected readonly exporter = inject(ExportService);

  private readonly error = 'text-light-error dark:text-dark-error';

  protected readonly status = computed(() => {
    const t = this.i18n.t();
    if (!this.store.requiredValid()) return { text: t.invalidFields, tone: this.error, retry: false };
    if (this.store.opacity() === 0) return { text: t.opacityZero, tone: this.error, retry: false };
    switch (this.exporter.state()) {
      case 'exporting':
        return { text: t.exporting, tone: 'text-light-text-secondary dark:text-dark-text-secondary', retry: false };
      case 'done':
        return { text: t.exportReady, tone: 'text-light-success dark:text-dark-success', retry: false };
      case 'failed':
        return { text: t.exportFailed, tone: this.error, retry: true };
      default:
        return null;
    }
  });
}
