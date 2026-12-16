# proof.

Editor web que convierte los datos de una carrera (distancia, tiempo, ritmo, desnivel…) en un diseño tipográfico y lo exporta como PNG transparente de 1080 × 1080, listo para superponerlo a una foto o una story.

- **Despliegue:** Cloudflare Workers ([wrangler.jsonc](wrangler.jsonc)), en https://proof.romezvz.com. Cada push a `main` publica (Workers Builds). Solo sirve archivos estáticos; todo ocurre en el navegador y no se guarda ningún dato de actividad.
- **Documentación del proyecto** (decisiones, plantillas aprobadas, referencias de diseño): fuera de este repositorio, en la carpeta del proyecto de NOX.

## Stack

- Angular 22 con componentes standalone y signals, sin zone.js ni router: es una sola pantalla.
- Se renderiza solo en el navegador. El idioma guardado se aplica al arrancar, sin que se vea antes el inglés.
- Tailwind CSS 3.4 ([tailwind.config.js](tailwind.config.js)) con los plugins `forms` y `container-queries`.
- Tests con Vitest.

## Estructura

- [src/app/editor/artwork.ts](src/app/editor/artwork.ts): **catálogo y composición del arte**, compartidos por la vista previa, el visor y la exportación.
  - 9 plantillas en tres secciones, en este orden: Originals (O1–O3), Horizontal (01–03) y Square (01–03). Los identificadores internos (`o1-day-block`, `04-day-banner`…) no cambian aunque cambie el número visible.
  - Cada plantilla está medida en los píxeles de su referencia: cuadrado de 1080 o tira de 1016 × 326 centrada en el cuadrado. El cuadrado se escala al canvas de destino, así que lo que se ve es lo que se exporta.
  - Los textos se colocan por su tinta y su altura de mayúscula, y se reducen en bloque si no caben. Las filas se juntan cuando falta una métrica.
  - Los números del arte usan siempre punto decimal, y el ritmo se escribe como 5’10”.
  - Si la opacidad es menor de 100, el arte se dibuja opaco en una capa y la opacidad se aplica una vez, para que los solapes no sumen alfa.
- [src/app/editor/export.ts](src/app/editor/export.ts): genera el PNG con canal alfa tras esperar a las fuentes. En todos los dispositivos, móviles incluidos, descarga `proof-AAAA-MM-DD-HHMMSS.png`.
- [src/app/editor/editor.store.ts](src/app/editor/editor.store.ts): estado del editor. Arranca en O1 Day Block con 10 km y 55:00 como ejemplo. El día puede ser un día de la semana o un texto personalizado (por ejemplo el nombre de una carrera). Solo se guardan el tema y el idioma.
- [src/app/editor/activity.ts](src/app/editor/activity.ts): validación y formato de los datos. La distancia admite `.` y `,` en cualquier idioma, con hasta 2 decimales. El tiempo va como `mm:ss` o `h:mm:ss`. El ritmo se calcula.
- [src/app/core/i18n.ts](src/app/core/i18n.ts): textos en EN, ES y CA, incluidos los nombres de las plantillas.
- `src/app/ui/`: cabecera, controles, selector de color, lienzo, barra de exportación, selector de plantillas y visor. Los dos últimos son `<dialog>` nativos: pantalla completa en móvil, modal en escritorio.
- `public/templates/`: miniaturas del selector, exportadas por la propia app.

## Convenciones

- **Layout:** una sola estructura HTML, siempre de una pantalla de alto.
  - Por debajo de 1024 px: columna de hasta 430 px con la cabecera, la vista previa compacta y la exportación fijas. Solo hacen scroll los controles.
  - Desde 1024 px: panel de 440 px con scroll propio a la izquierda y vista previa cuadrada a la derecha.
- **Tema:** clase `dark` en `<html>`, claro por defecto. Se guarda en `localStorage` (`proof-theme`) y un script de `index.html` lo aplica antes del primer pintado.
- **Idioma:** EN por defecto. Se guarda en `localStorage` (`proof-lang`) y cambia al instante.
- **Fuentes:** todas alojadas en `public/fonts` ([src/fonts.css](src/fonts.css)); la web no hace peticiones a terceros.
  - Inter (variable, interfaz).
  - Anybody con anchura 150 (700 y 900, arte) y 125 (700 y 800, texto pequeño de Originals).
  - Material Symbols, solo con los iconos usados.
- **Marca:** `public/assets/` tiene los dos wordmarks de la cabecera. Iconos: `favicon.svg`, `favicon.ico` (16, 32 y 48), `apple-touch-icon.png` y `public/icons/` (192 y 512, normales y maskable). `og-image.png` (1200 × 630) es la imagen al compartir.
- **Miniaturas:** `public/templates/<id>.webp`, la exportación de referencia reducida a 480 px.
- **PWA:** `manifest.webmanifest` + service worker de Angular ([ngsw-config.json](ngsw-config.json), solo en producción). Guarda la app, las fuentes y las miniaturas: se instala y funciona sin conexión. Una versión nueva se descarga en segundo plano y se usa al volver a abrir la app. Para probarla en local: `npm run preview` (con `npm start` no hay service worker).
- **Cloudflare:** `/` sirve el editor y cualquier otra ruta desconocida devuelve `404.html` con estado 404. `public/_headers` (el mismo archivo en PROOF, AXIS y LORE) pone HSTS, CSP solo con el propio dominio, COOP y el resto de cabeceras de seguridad, y deja en caché un año solo los archivos con hash. Si se activa Cloudflare Web Analytics hay que permitir `static.cloudflareinsights.com` (script) y `cloudflareinsights.com` (connect) en la CSP. workers.dev no fuerza HTTPS: lo hace un script al principio de `index.html` y `404.html`. Dirección de producción: https://proof.romezvz.com (dominio propio del Worker en `wrangler.jsonc`); https://proof.romezvz.workers.dev sigue funcionando como respaldo. `robots.txt`, `sitemap.xml`, el canonical y Open Graph de `index.html` apuntan al subdominio.

## Pruebas

1. `npm run lint && npm test && npm run build` deben pasar.
2. Extremo a extremo: la suite de Chrome (53 comprobaciones, incluida una exportación real del PNG) está en la carpeta del proyecto en NOX (`03_TECHNICAL/QA`). Se lanza contra un build local o contra producción.
3. Cambios en el motor del arte: comparar las exportaciones con `REFINAMIENTO_PROOF/aprobadas/` antes de publicar.

## Comandos

```bash
npm start          # desarrollo en http://localhost:4200
npm run start:lan  # igual, accesible desde el móvil en la misma red (http://<IP-del-PC>:4200)
npm run build      # build de producción en dist/proof/browser
npm test           # tests unitarios (Vitest), una pasada
npm run lint       # Prettier (comprobación) + tipos estrictos de la app y los tests
npm run format     # Prettier sobre src
npm run preview    # build + wrangler dev: como en Cloudflare, en http://localhost:8787
npm run deploy     # build + wrangler deploy a mano (normalmente publica el push a main vía Workers Builds)
```
