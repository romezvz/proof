import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { EditorStore } from '../editor/editor.store';
import { TEMPLATES, TemplateGroup, TemplateId, templateThumb } from '../editor/artwork';

/**
 * Template gallery (Stitch template_picker_mobile / template_picker_desktop_dialog): full
 * screen on mobile, modal on desktop. The whole card is the button; choosing closes the picker
 * and only changes the template (values, language, colour, opacity and visibility stay).
 * Closing without choosing keeps the current one. Focus goes back to the opener.
 */
@Component({
  selector: 'app-template-picker',
  template: `
    @let t = i18n.t();
    <dialog
      #dialog
      aria-labelledby="template-picker-title"
      (cancel)="$event.preventDefault(); close()"
      (click)="onBackdrop($event)"
      class="fixed inset-0 m-0 mx-auto h-[100dvh] max-h-none w-full max-w-[430px] p-0 bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface backdrop:bg-light-surface dark:backdrop:bg-dark-surface lg:my-auto lg:h-[min(860px,calc(100dvh-48px))] lg:max-w-[960px] lg:w-[calc(100%-48px)] lg:rounded-lg lg:border lg:border-light-divider lg:dark:border-dark-divider lg:backdrop:bg-black/50"
    >
      @if (open()) {
        <div class="flex h-full flex-col">
          <header class="shrink-0 px-lg py-md lg:px-xl lg:py-lg border-b border-light-divider dark:border-dark-divider flex items-center justify-between gap-sm lg:gap-md">
            <div class="flex flex-col min-w-0">
              <h2 id="template-picker-title" class="font-title text-title-sm lg:text-headline-md text-light-on-surface dark:text-dark-on-surface">{{ t.chooseTemplate }}</h2>
              <span class="font-caption text-caption-xs lg:font-label lg:text-label-sm text-light-text-secondary dark:text-dark-text-secondary">{{ t.pickerSubtitle.replace('{n}', count) }}</span>
            </div>
            <button
              type="button"
              (click)="close()"
              class="min-h-[44px] px-md rounded bg-light-surface-secondary dark:bg-dark-surface-secondary border border-light-divider dark:border-dark-divider font-label text-label-sm text-light-on-surface dark:text-dark-on-surface inline-flex items-center gap-xs shrink-0 focus-ring"
            >
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
              <span>{{ t.close }}</span>
            </button>
          </header>

          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-lg py-md lg:px-xl lg:py-lg flex flex-col gap-xl">
            @for (g of groups(); track g.key) {
              <section class="flex flex-col gap-sm" [attr.aria-labelledby]="'group-' + g.key">
                <div class="flex items-center justify-between">
                  <h3 [id]="'group-' + g.key" class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">{{ t.groups[g.key] }}</h3>
                  <span class="font-caption text-caption-xs text-light-text-secondary dark:text-dark-text-secondary">{{ g.items.length }}</span>
                </div>
                <div class="grid grid-cols-2 lg:grid-cols-4 gap-sm lg:gap-md">
                  @for (tpl of g.items; track tpl.id) {
                    @let active = store.template() === tpl.id;
                    <button
                      type="button"
                      [attr.data-template]="tpl.id"
                      [attr.aria-current]="active ? 'true' : null"
                      (click)="choose(tpl.id)"
                      class="p-xs lg:p-sm rounded bg-light-surface-secondary dark:bg-dark-surface-secondary flex flex-col gap-xs text-left hover:opacity-90 focus-ring"
                      [class]="active ? 'border-2 border-light-primary dark:border-dark-primary' : 'border border-light-divider dark:border-dark-divider'"
                    >
                      <span class="relative w-full aspect-square rounded-sm bg-backdrop-dark p-sm flex items-center justify-center overflow-hidden select-none">
                        <img
                          [src]="thumb(tpl.id)"
                          alt=""
                          loading="lazy"
                          decoding="async"
                          draggable="false"
                          class="block max-w-full max-h-full w-auto h-auto object-contain"
                        />
                        @if (active) {
                          <span class="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary flex items-center justify-center" aria-hidden="true">
                            <span class="material-symbols-outlined text-[14px]">check</span>
                          </span>
                        }
                      </span>
                      <span class="font-label text-label-sm px-0.5 leading-tight w-full text-light-on-surface dark:text-dark-on-surface" [class.font-semibold]="active" [class.font-medium]="!active">
                        {{ t.templates[tpl.id] }}
                        @if (active) {
                          <span class="sr-only">({{ t.selected }})</span>
                        }
                      </span>
                    </button>
                  }
                </div>
              </section>
            }
          </div>
        </div>
      }
    </dialog>
  `,
})
export class TemplatePicker {
  protected readonly i18n = inject(LanguageService);
  protected readonly store = inject(EditorStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly open = signal(false);
  protected readonly thumb = templateThumb;
  protected readonly count = String(TEMPLATES.length);
  protected readonly groups = computed(() =>
    (['originals', 'horizontal', 'square'] as TemplateGroup[]).map((key) => ({
      key,
      items: TEMPLATES.filter((t) => t.group === key),
    })),
  );

  private returnFocus: HTMLElement | null = null;

  show(): void {
    this.returnFocus = document.activeElement as HTMLElement | null;
    this.open.set(true);
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    // Start on the current template, so keyboard users land where they are.
    setTimeout(() => {
      const current = dialog.querySelector<HTMLElement>('[aria-current="true"]');
      current?.focus({ preventScroll: true });
      current?.scrollIntoView({ block: 'nearest' });
    });
  }

  protected choose(id: TemplateId): void {
    this.store.template.set(id);
    this.close();
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.open.set(false);
    this.returnFocus?.focus({ preventScroll: true });
  }

  /** A click on the dimmed area around the desktop modal closes it. */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }
}
