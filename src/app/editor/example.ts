import { Lang, WEEKDAYS } from '../core/i18n';
import { artDistance, artInteger, formatDuration, paceSeconds } from './activity';
import { ArtLabels, ArtModel, TemplateId } from './artwork';

/** Thumbnails are always drawn in Bone, on their dark backdrop. */
export const EXAMPLE_COLOR = '#E8E5DC';

const DISTANCE = 10;
const SECONDS = 51 * 60 + 43;

/** A complete example activity, for the template thumbnails, in the language of the app. */
export function exampleArt(
  template: TemplateId,
  weekday: number,
  lang: Lang,
  labels: ArtLabels,
): ArtModel {
  return {
    template,
    day: WEEKDAYS[lang][weekday].toLocaleUpperCase(lang),
    distance: artDistance(DISTANCE),
    time: formatDuration(SECONDS),
    pace: formatDuration(paceSeconds(DISTANCE, SECONDS)),
    elev: artInteger(98),
    kcal: artInteger(938),
    maxAlt: artInteger(80),
    labels,
  };
}
