import { ArtModel, EXPORT_SIZE, drawArtwork, loadArtFonts } from './artwork';

/**
 * Renders the artwork alone (no backdrop, grid or UI) to a 1080 × 1080 PNG with alpha channel,
 * after the template fonts are available.
 */
export async function renderPng(model: ArtModel, color: string, opacity: number): Promise<Blob> {
  await loadArtFonts();
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE;
  canvas.height = EXPORT_SIZE;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  drawArtwork(ctx, EXPORT_SIZE, model, color, opacity / 100);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG encoding failed'))), 'image/png'),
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

/** Whether exporting opens the share sheet (touch device that can share a PNG) rather than downloading. */
export function willShare(): boolean {
  if (typeof matchMedia !== 'function' || typeof navigator.canShare !== 'function') return false;
  const probe = new File([new Blob()], 'proof.png', { type: 'image/png' });
  return matchMedia('(pointer: coarse)').matches && navigator.canShare({ files: [probe] });
}

/**
 * On touch devices with file sharing (iOS, Android) opens the share sheet, so the PNG can go
 * to Photos or straight to Instagram. Elsewhere it downloads the file.
 * Returns false if the person closed the share sheet without sharing.
 */
export async function deliver(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: 'image/png' });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // Share failed for another reason: fall back to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
