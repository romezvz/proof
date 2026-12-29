import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { reloadIfMissingFile } from './app/core/missing-file';

// Two pages, no router: the landing at /, in its own chunk, and the editor at /create.
// The installed app never shows the landing, including copies installed when the editor lived at /.
const installed =
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
let editor = /^\/create\/?$/.test(location.pathname);
if (!editor && installed) {
  history.replaceState(null, '', '/create');
  editor = true;
}

const root = editor ? Promise.resolve(App) : import('./app/landing/landing').then((m) => m.Landing);

root
  .then((component) => bootstrapApplication(component, appConfig))
  .catch((err) => {
    console.error(err);
    reloadIfMissingFile(err);
  });
