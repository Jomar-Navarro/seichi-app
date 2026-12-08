/**
 * Genera le `apple-touch-startup-image` — `npm run generate:pwa-splash`
 *
 * Script ONE-OFF, come `generate-pwa-icons.mjs`: si rilancia a mano solo se
 * il marchio cambia. I PNG si versionano in `public/splash/`.
 *
 * ⚠️ Perché esiste, e perché non basta il manifest: `app/manifest.ts`
 * imposta già `background_color`/`theme_color`, che Android usa per
 * disegnare lo splash nativo della PWA. **iOS NON legge quel campo per lo
 * splash di avvio** — Safari supporta solo il meccanismo proprietario
 * `apple-touch-startup-image` (precedente al Web App Manifest, mai
 * allineato ad esso), che vuole un PNG per ogni combinazione ESATTA di
 * larghezza/altezza logica e pixel-ratio del dispositivo. Senza, l'apertura
 * da home screen su iPhone mostra uno schermo vuoto (nero durante la
 * transizione di sistema, poi bianco) fino a quando la pagina vera non
 * arriva — verificato dal vivo su iPhone 15, non supposto.
 *
 * ⚠️ Le dimensioni NON sono a memoria: sono lette da
 * `apple-fallback-data.json` di elegantapp/pwa-asset-generator (licenza
 * MIT), un elenco mantenuto e verificato contro le specifiche Apple reali —
 * una tabella copiata da un gist trovato per strada avrebbe fermato la
 * copertura a iPhone 11 (verificato: è successo cercando prima di questa).
 * Solo RITRATTO: l'app di Seichi non supporta l'orizzontale.
 *
 * Copre iPhone 12 → 17/Air incluso (~ultimi 4 anni, su richiesta esplicita
 * — coprire l'intera matrice storica Apple, oltre 20 combinazioni ciascuna
 * un numero che se sbagliato non dà errore ma rende l'immagine
 * silenziosamente invisibile, non era proporzionato per un'app che oggi ha
 * un solo utente reale). Le dimensioni FISICHE sono deduplicate: più
 * modelli condividono la stessa risoluzione (es. iPhone 15/15 Pro/14
 * Pro/16 sono tutti 1179×2556@3) e usano la STESSA immagine.
 *
 * ⚠️ Contiene SOLO sfondo + badge, non "Seichi"/整地: `sharp`/librsvg
 * rasterizza SVG con i font di SISTEMA della macchina che esegue lo
 * script, e un glifo CJK potrebbe non esserci (a differenza del browser,
 * che ha un fallback di sistema affidabile) — non verificabile senza
 * generare e guardare il risultato pixel per pixel. Il testo arriva un
 * istante dopo con `BootSplash` (browser vero, fallback CJK garantito):
 * questa immagine esiste solo per non mostrare NIENTE nell'istante prima,
 * non per essere la schermata completa.
 *
 * ⚠️ `prefers-color-scheme` risponde al tema di SISTEMA del dispositivo,
 * mai al cookie di Seichi (Fase 18): a quello stadio non esiste ancora una
 * richiesta HTTP da cui leggerlo. Un utente con Seichi su scuro ma il
 * sistema su chiaro vedrà lo splash nativo chiaro e poi `BootSplash` scuro
 * — lo stesso "lampo, una volta sola" già accettato per tutta l'app.
 */

import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const ENSO_PATH =
	"M68.55 15.12L66.83 13.35L64.93 11.76L62.86 10.43L60.62 9.42L58.30 8.57L55.89 8.07L53.45 7.72L50.99 7.53L48.52 7.49L46.04 7.62L43.58 7.90L41.15 8.34L38.74 8.94L36.38 9.69L34.08 10.60L31.84 11.64L29.68 12.83L27.60 14.15L25.61 15.60L23.73 17.17L21.95 18.85L20.29 20.63L18.74 22.51L17.32 24.47L16.04 26.51L14.88 28.62L13.86 30.78L12.98 33.00L12.23 35.25L11.63 37.53L11.17 39.84L10.84 42.15L10.65 44.47L10.60 46.78L10.68 49.08L10.89 51.37L11.23 53.62L11.69 55.84L12.27 58.02L12.97 60.15L13.79 62.23L14.71 64.26L15.74 66.22L16.86 68.12L18.09 69.94L19.40 71.69L20.81 73.36L22.29 74.95L23.86 76.45L25.50 77.86L27.20 79.18L28.98 80.40L30.81 81.52L32.70 82.54L34.63 83.46L36.62 84.27L38.64 84.96L40.70 85.55L42.78 86.02L44.89 86.38L47.01 86.61L49.15 86.73L51.28 86.73L53.42 86.60L55.54 86.36L57.65 85.99L59.73 85.50L61.78 84.88L63.80 84.15L65.76 83.30L67.68 82.33L69.53 81.25L71.31 80.06L73.02 78.77L74.64 77.37L76.18 75.88L77.62 74.29L78.95 72.62L80.18 70.87L81.30 69.05L82.29 67.17L83.17 65.23L83.92 63.25L84.54 61.22L85.02 59.17L85.38 57.09L85.60 55.00L85.56 52.90L85.38 50.82L85.11 48.77L85.04 48.78L85.01 50.81L84.80 52.84L84.48 54.85L84.14 56.84L83.68 58.81L83.09 60.75L82.38 62.64L81.55 64.49L80.60 66.27L79.55 67.99L78.40 69.64L77.15 71.21L75.81 72.70L74.38 74.10L72.87 75.40L71.29 76.61L69.65 77.72L67.95 78.73L66.20 79.63L64.40 80.42L62.57 81.11L60.71 81.69L58.82 82.16L56.91 82.52L55.00 82.77L53.07 82.92L51.15 82.96L49.23 82.89L47.33 82.71L45.44 82.44L43.58 82.06L41.74 81.58L39.93 81.00L38.15 80.33L36.42 79.56L34.74 78.71L33.10 77.76L31.52 76.73L29.99 75.61L28.53 74.41L27.13 73.14L25.80 71.79L24.55 70.37L23.37 68.88L22.28 67.32L21.27 65.71L20.36 64.03L19.53 62.31L18.80 60.54L18.17 58.73L17.64 56.88L17.22 55.00L16.90 53.09L16.70 51.16L16.60 49.22L16.62 47.28L16.75 45.33L17.00 43.39L17.36 41.46L17.83 39.55L18.42 37.67L19.12 35.82L19.94 34.02L20.86 32.26L21.88 30.56L23.01 28.92L24.24 27.34L25.56 25.85L26.98 24.43L28.48 23.10L30.06 21.87L31.71 20.73L33.43 19.69L35.21 18.76L37.05 17.94L38.93 17.23L40.85 16.63L42.81 16.16L44.79 15.81L46.79 15.57L48.79 15.46L50.80 15.47L52.81 15.60L54.80 15.86L56.77 16.23L58.76 16.52L60.75 16.93L62.79 17.26L64.89 17.57L67.04 17.95A1.60 1.60 0 0 0 68.55 15.12Z";

// Stessi valori di lib/pwa-icon.ts / app/manifest.ts — duplicati qui per lo
// stesso motivo di generate-pwa-icons.mjs: Node puro, fuori dalla build,
// non può importare un modulo TypeScript.
// L'inchiostro (--text-primary) dei due temi: l'ensō non è mai in un accento.
const INK_LIGHT = "#33373d";
const INK_DARK = "#ece6da";
// I tre stop del gradiente di --background in globals.css, per tema.
const GRADIENT_LIGHT = ["#f5f1e8", "#ece6da", "#e6dfd1"];
const GRADIENT_DARK = ["#24211d", "#1b1a18", "#151412"];

const OUT_DIR = join(process.cwd(), "public", "splash");

/**
 * Risoluzioni FISICHE unificate per iPhone 12 → 17/Air, da
 * apple-fallback-data.json (elegantapp/pwa-asset-generator). `css` è la
 * larghezza/altezza LOGICA (fisica / scaleFactor): è quella che finisce
 * nella media query `device-width`/`device-height`, non la fisica.
 */
const SIZES = [
	{ css: [393, 852], scale: 3, models: "iPhone 14 Pro, 15, 15 Pro, 16, 16e" },
	{ css: [430, 932], scale: 3, models: "iPhone 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus" },
	{ css: [390, 844], scale: 3, models: "iPhone 12, 12 Pro, 13, 13 Pro, 14" },
	{ css: [428, 926], scale: 3, models: "iPhone 12 Pro Max, 13 Pro Max, 14 Plus" },
	{ css: [375, 812], scale: 3, models: "iPhone 12 mini, 13 mini" },
	{ css: [440, 956], scale: 3, models: "iPhone 16 Pro Max, 17 Pro Max" },
	{ css: [402, 874], scale: 3, models: "iPhone 16 Pro, 17, 17 Pro" },
	{ css: [420, 912], scale: 3, models: "iPhone Air" },
];

/**
 * Sfondo (gradiente radiale approssimato — SVG non ha un'ellisse nativa per
 * `radial-gradient`, un cerchio generoso è visivamente equivalente a questa
 * scala) + l'ensō da solo, senza riquadro (Fase 30g), centrato al 46% dell'altezza
 * — non al 50%: è dove il badge si trova DAVVERO dentro `BootSplash.tsx`
 * una volta che il gruppo badge+testo (che quello sì è centrato per
 * intero) si assesta. Allineare i due evita un salto verticale visibile
 * nel passaggio nativo → componente.
 */
function buildSvg(width, height, dark) {
	const gradient = dark ? GRADIENT_DARK : GRADIENT_LIGHT;
	const ink = dark ? INK_DARK : INK_LIGHT;

	// L'ensō è largo ~17% della larghezza logica: 72 su 414, come nello
	// sblocco e nel benvenuto (`Enso size={72}`), e come in `BootSplash`.
	const mark = width * 0.174;
	const scale = mark / 100;
	const cx = width / 2;
	const cy = height * 0.46;

	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
		<defs>
			<radialGradient id="bg" cx="50%" cy="0%" r="85%">
				<stop offset="0%" stop-color="${gradient[0]}" />
				<stop offset="50%" stop-color="${gradient[1]}" />
				<stop offset="100%" stop-color="${gradient[2]}" />
			</radialGradient>
		</defs>
		<rect width="${width}" height="${height}" fill="url(#bg)" />
		<g transform="translate(${cx - mark / 2} ${cy - mark / 2}) scale(${scale})"><path d="${ENSO_PATH}" fill="${ink}" /></g>
	</svg>`;
}

mkdirSync(OUT_DIR, { recursive: true });

const jobs = [];
for (const { css, scale } of SIZES) {
	const [w, h] = css;
	for (const dark of [false, true]) {
		const physW = w * scale;
		const physH = h * scale;
		const file = `splash-${w}x${h}-${dark ? "dark" : "light"}.png`;
		jobs.push({ file, physW, physH, dark, cssW: w, cssH: h, scale });
	}
}

await Promise.all(
	jobs.map(async ({ file, physW, physH, dark }) => {
		const svg = buildSvg(physW, physH, dark);
		await sharp(Buffer.from(svg)).png().toFile(join(OUT_DIR, file));
		console.log(`✅ ${file} (${physW}×${physH})`);
	}),
);

console.log(`\n${jobs.length} immagini generate in public/splash/.`);
console.log("Verificare a vista con Read prima di committare, ALMENO una per tema.");
