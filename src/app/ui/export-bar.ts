import { Component, computed, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { EditorStore } from '../editor/editor.store';
import { ExportService } from '../editor/export.service';

/**
 * Export PNG, full width (the main action), with its feedback line (what the file is, exporting, ready,
 * failed with Try again, or why export is disabled).
 */
@Component({
  selector: 'app-export-bar',
  host: { class: 'block' },
  template: `
    @let t = i18n.t();
    @let s = status();
    <div
      role="status"
      aria-live="polite"
      class="text-center font-label text-label-sm"
      [class]="s ? 'mb-sm ' + s.tone : ''"
    >
      @if (s) {
        <span>{{ s.text }}</span>
        @if (s.retry) {
          <button
            type="button"
            (click)="exporter.run()"
            class="ml-xs underline underline-offset-2 font-semibold focus-ring rounded-sm"
          >
            {{ t.tryAgain }}
          </button>
        }
      }
    </div>
    <button
      type="button"
      [disabled]="!store.canExport() || exporter.state() === 'exporting'"
      [attr.aria-busy]="exporter.state() === 'exporting'"
      (click)="exporter.run()"
      class="press w-full min-h-[48px] lg:min-h-[56px] px-lg whitespace-nowrap rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md lg:text-[16px] font-semibold inline-flex items-center justify-center gap-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary dark:focus-visible:ring-offset-dark-surface"
    >
      <svg
        class="w-5 h-5 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v12M8 11l4 4 4-4M4 19h16" />
      </svg>
      <span>{{ exporter.state() === 'exporting' ? t.exporting : t.exportBtn }}</span>
    </button>
  `,
})
export class ExportBar {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(EditorStore);
  protected readonly exporter = inject(ExportService);

  private readonly error = 'text-light-error dark:text-dark-error';
  private readonly quiet = 'text-light-text-secondary dark:text-dark-text-secondary';

  protected readonly status = computed(() => {
    const t = this.i18n.t();
    if (!this.store.requiredValid())
      return {
        text: t.invalidFields,
        // Still typing: not an error yet.
        tone: this.store.editing() ? this.quiet : this.error,
        retry: false,
      };
    if (this.store.opacity() === 0) return { text: t.opacityZero, tone: this.error, retry: false };
    if (!this.store.hasData()) return { text: t.nothingShown, tone: this.error, retry: false };
    switch (this.exporter.state()) {
      case 'exporting':
        return {
          text: t.exporting,
          tone: this.quiet,
          retry: false,
        };
      case 'done':
        return {
          text: t.exportReady,
          tone: 'text-light-success dark:text-dark-success',
          retry: false,
        };
      case 'failed':
        return { text: t.exportFailed, tone: this.error, retry: true };
      default:
        return {
          text: t.exportHint,
          tone: this.quiet,
          retry: false,
        };
    }
  });
}
