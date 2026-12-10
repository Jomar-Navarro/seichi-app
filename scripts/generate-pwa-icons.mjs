/**
 * Genera tutte le icone dell'app — `npm run generate:pwa-icons`
 *
 * È la fonte unica (#263): il favicon (`app/favicon.ico`), l'icona per iOS e
 * quelle del manifest (`public/`). I link del primo li scrive Next, quello per
 * iOS sta in `icons` di `app/layout.tsx`, gli altri in `app/manifest.ts`.
 *
 * Script ONE-OFF, non parte della build: si rilancia a mano solo se il
 * marchio cambia (colore, glifo). I file prodotti si versionano: non li
 * rigenera `next build`.
 *
 * ⚠️ Perché non `app/icon.tsx` e `app/apple-icon.tsx` (`ImageResponse`), che
 * c'erano fino alla #263: erano un secondo disegno della stessa icona, e un
 * `icons` scritto in `generateMetadata()` (gli splash) ne spegne i link in
 * silenzio. Non arrivavano a nessuna pagina. Chrome vuole comunque PNG a
 * percorso stabile nel manifest, almeno un 512×512. `sharp` è già in
 * `node_modules` (dipendenza transitiva, già autorizzato in
 * `package.json.allowScripts`).
 *
 * Il segno è l'ensō (v2, D7, Fase 30g), lo stesso di `lib/enso.ts` e
 * `components/UI/Enso.tsx`. ⚠️ Il path è DUPLICATO qui, non importato: questo
 * script gira come Node puro fuori dalla build Next e non può importare un
 * modulo TypeScript. Se il disegno cambia, va cambiato in `lib/enso.ts` e
 * qui (e in `generate-pwa-splash.mjs`).
 */

import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ENSO_PATH =
	"M68.55 15.12L66.83 13.35L64.93 11.76L62.86 10.43L60.62 9.42L58.30 8.57L55.89 8.07L53.45 7.72L50.99 7.53L48.52 7.49L46.04 7.62L43.58 7.90L41.15 8.34L38.74 8.94L36.38 9.69L34.08 10.60L31.84 11.64L29.68 12.83L27.60 14.15L25.61 15.60L23.73 17.17L21.95 18.85L20.29 20.63L18.74 22.51L17.32 24.47L16.04 26.51L14.88 28.62L13.86 30.78L12.98 33.00L12.23 35.25L11.63 37.53L11.17 39.84L10.84 42.15L10.65 44.47L10.60 46.78L10.68 49.08L10.89 51.37L11.23 53.62L11.69 55.84L12.27 58.02L12.97 60.15L13.79 62.23L14.71 64.26L15.74 66.22L16.86 68.12L18.09 69.94L19.40 71.69L20.81 73.36L22.29 74.95L23.86 76.45L25.50 77.86L27.20 79.18L28.98 80.40L30.81 81.52L32.70 82.54L34.63 83.46L36.62 84.27L38.64 84.96L40.70 85.55L42.78 86.02L44.89 86.38L47.01 86.61L49.15 86.73L51.28 86.73L53.42 86.60L55.54 86.36L57.65 85.99L59.73 85.50L61.78 84.88L63.80 84.15L65.76 83.30L67.68 82.33L69.53 81.25L71.31 80.06L73.02 78.77L74.64 77.37L76.18 75.88L77.62 74.29L78.95 72.62L80.18 70.87L81.30 69.05L82.29 67.17L83.17 65.23L83.92 63.25L84.54 61.22L85.02 59.17L85.38 57.09L85.60 55.00L85.56 52.90L85.38 50.82L85.11 48.77L85.04 48.78L85.01 50.81L84.80 52.84L84.48 54.85L84.14 56.84L83.68 58.81L83.09 60.75L82.38 62.64L81.55 64.49L80.60 66.27L79.55 67.99L78.40 69.64L77.15 71.21L75.81 72.70L74.38 74.10L72.87 75.40L71.29 76.61L69.65 77.72L67.95 78.73L66.20 79.63L64.40 80.42L62.57 81.11L60.71 81.69L58.82 82.16L56.91 82.52L55.00 82.77L53.07 82.92L51.15 82.96L49.23 82.89L47.33 82.71L45.44 82.44L43.58 82.06L41.74 81.58L39.93 81.00L38.15 80.33L36.42 79.56L34.74 78.71L33.10 77.76L31.52 76.73L29.99 75.61L28.53 74.41L27.13 73.14L25.80 71.79L24.55 70.37L23.37 68.88L22.28 67.32L21.27 65.71L20.36 64.03L19.53 62.31L18.80 60.54L18.17 58.73L17.64 56.88L17.22 55.00L16.90 53.09L16.70 51.16L16.60 49.22L16.62 47.28L16.75 45.33L17.00 43.39L17.36 41.46L17.83 39.55L18.42 37.67L19.12 35.82L19.94 34.02L20.86 32.26L21.88 30.56L23.01 28.92L24.24 27.34L25.56 25.85L26.98 24.43L28.48 23.10L30.06 21.87L31.71 20.73L33.43 19.69L35.21 18.76L37.05 17.94L38.93 17.23L40.85 16.63L42.81 16.16L44.79 15.81L46.79 15.57L48.79 15.46L50.80 15.47L52.81 15.60L54.80 15.86L56.77 16.23L58.76 16.52L60.75 16.93L62.79 17.26L64.89 17.57L67.04 17.95A1.60 1.60 0 0 0 68.55 15.12Z";

// L'icona è sumi (D20, #260), una sola per entrambi i temi: l'ensō
// nell'inchiostro chiaro del tema scuro su sumi pieno, gli stessi due colori
// dello splash scuro. iOS non lascia a un'app web una variante scura, e sulla
// carta l'icona restava l'unica chiara in una Home scura (`issue-260`).
// Sono `--background-secondary` e `--text-primary` scuri di `app/globals.css`,
// copiati come hex perché uno script Node non legge una custom property CSS.
const SUMI = "#1b1a18";
const INK_ON_SUMI = "#ece6da";

const OUT_DIR = join(process.cwd(), "public");

/**
 * @param {number} size lato del quadrato, in px
 * @param {number} fraction quanto del canvas occupa il glifo (0-1)
 *
 * Lo sfondo è SEMPRE opaco (il `<rect>` copre l'intero canvas): serve anche
 * per apple-touch-icon, dove iOS ignora l'alpha e riempirebbe di nero
 * qualunque zona trasparente. Non è un parametro perché non c'è un caso in
 * cui questo script debba produrre un'icona trasparente.
 */
function buildSvg(size, fraction) {
	// Il segno vive nel suo viewBox 0..100: scalarlo di `k` lo porta a occupare
	// `fraction` del lato del canvas.
	const k = (size * fraction) / 100;
	const offset = (size - 100 * k) / 2;
	const paths = `<path d="${ENSO_PATH}" fill="${INK_ON_SUMI}" />`;

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
		<rect width="${size}" height="${size}" fill="${SUMI}" />
		<g transform="translate(${offset} ${offset}) scale(${k})">${paths}</g>
	</svg>`;
}

/**
 * `fraction` più basse lasciano più margine:
 * - 0.7 per le icone "any" — riempiono bene senza toccare i bordi;
 * - 0.5 per la maskable — Android può ritagliare un cerchio/squircle e
 *   mangiarsi fino a ~20% per lato; il glifo resta dentro la safe zone anche
 *   nel ritaglio più aggressivo (verificare comunque visivamente, es. su
 *   maskable.app, prima di dare per buono);
 * - 0.7 per apple-touch-icon — iOS arrotonda gli angoli da sé, non ritaglia
 *   in forme arbitrarie come Android.
 */
const TARGETS = [
	{ file: "icon-192.png", size: 192, fraction: 0.7 },
	{ file: "icon-512.png", size: 512, fraction: 0.7 },
	{ file: "icon-512-maskable.png", size: 512, fraction: 0.5 },
	{ file: "apple-touch-icon.png", size: 180, fraction: 0.7 },
];

/**
 * Il favicon: le misure che un browser chiede per una scheda (16, e 32 sugli
 * schermi densi) e per un collegamento sul desktop (48). Il segno prende tutto
 * il suo viewBox, che ha già un margine: con lo 0.7 delle altre icone, a 16 px
 * il cerchio ne avrebbe 9.
 */
const FAVICON_SIZES = [16, 32, 48];
const FAVICON_FRACTION = 1;

/**
 * Un `.ico` è un indice di immagini, e le immagini possono essere PNG
 * interi: intestazione di 6 byte, una voce di 16 per immagine, poi i file.
 * `sharp` non lo scrive, e per venti righe non serve una dipendenza.
 *
 * @param {Array<{ size: number, png: Buffer }>} images
 */
function buildIco(images) {
	const header = Buffer.alloc(6 + 16 * images.length);
	header.writeUInt16LE(1, 2); // 1 = icona (2 sarebbe un cursore)
	header.writeUInt16LE(images.length, 4);
	let offset = header.length;
	images.forEach(({ size, png }, i) => {
		const entry = 6 + 16 * i;
		header.writeUInt8(size, entry); // larghezza e altezza, in un byte
		header.writeUInt8(size, entry + 1);
		header.writeUInt16LE(1, entry + 4); // piani di colore
		header.writeUInt16LE(32, entry + 6); // bit per pixel
		header.writeUInt32LE(png.length, entry + 8);
		header.writeUInt32LE(offset, entry + 12);
		offset += png.length;
	});
	return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

mkdirSync(OUT_DIR, { recursive: true });

// Quattro file indipendenti — nessuno legge l'output di un altro — quindi in
// parallelo, non in sequenza: non c'è una dipendenza fra le iterazioni da
// rispettare.
await Promise.all(
	TARGETS.map(async ({ file, size, fraction }) => {
		const svg = buildSvg(size, fraction);
		const dest = join(OUT_DIR, file);
		await sharp(Buffer.from(svg)).png().toFile(dest);
		console.log(`✅ ${file} (${size}×${size})`);
	}),
);

// `ensureAlpha()`: Turbopack legge le voci PNG di un `.ico` solo in RGBA, e senza
// canale alfa ferma la build. Da un SVG sharp lo scrive già: qui è dichiarato,
// non lasciato al caso.
const faviconImages = await Promise.all(
	FAVICON_SIZES.map(async (size) => ({
		size,
		png: await sharp(Buffer.from(buildSvg(size, FAVICON_FRACTION))).ensureAlpha().png().toBuffer(),
	})),
);
writeFileSync(join(process.cwd(), "app", "favicon.ico"), buildIco(faviconImages));
console.log(`✅ app/favicon.ico (${FAVICON_SIZES.join(", ")})`);

console.log("\nGenerate. Verificare a vista con Read prima di committare —");
console.log("un'icona corretta in SVG e sbagliata da rasterizzata non è teorica.");
