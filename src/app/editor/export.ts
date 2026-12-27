import { ArtModel, EXPORT_SIZE, drawArtwork, loadArtFonts } from './artwork';

/**
 * Renders the artwork alone (no backdrop, grid or UI) to a 1080 × 1080 PNG with alpha channel,
 * after the template fonts are available.
 */
export async function renderPng(model: ArtModel, color: string, opacity: number): Promise<Blob> {
  await loadArtFonts(model.template);
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE;
  canvas.height = EXPORT_SIZE;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  drawArtwork(ctx, EXPORT_SIZE, model, color, opacity / 100);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))),
      'image/png',
    ),
  );
}

/**
 * proof-YYYY-MM-DD-HHMMSS.png, local time of the export: every save gets its own name, so the
 * browser or the phone never offers to replace an earlier download.
 */
export function fileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `proof-${day}-${time}.png`;
}

/** Downloads the PNG on every device, phones included: no share sheet (Jose, 2026-12-14). */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari on iOS reads the file only after the person accepts the download: keep the URL alive meanwhile.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
