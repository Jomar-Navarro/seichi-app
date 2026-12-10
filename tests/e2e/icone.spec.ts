import type { Page } from "@playwright/test";
import { expect, test } from "./support/fixtures";

/**
 * Le icone dell'app arrivano alla pagina, e sono l'ensō sumi (#263, D20).
 *
 * ⚠️ Il difetto che custodisce: un `icons` scritto in `generateMetadata()`
 * spegne in silenzio i link dei file `app/icon.*` e `app/apple-icon.*`
 * (`resolve-metadata.js`: si aggiungono solo `if (!resolvedMetadata.icons)`).
 * Con gli splash dichiarati lì, l'ensō generato non compariva in nessuna
 * pagina, e la scheda del browser mostrava il triangolo di Vercel del
 * template di partenza. Build verde, `/icon` che rispondeva 200: niente lo
 * diceva.
 *
 * Per questo si guardano le due metà: il link dichiarato, e i pixel del file
 * a cui porta.
 *
 * Nessun account: le icone servono anche prima del login.
 *
 * Controprova:
 *   - il codice di prima (`icons: { other }` soltanto): cadono tutti e due,
 *     manca l'icona per iOS;
 *   - il `favicon.ico` di partenza, di Next: cade il secondo, sull'angolo;
 *   - togliere `other` da `icons` in `app/layout.tsx`: cade il primo, sugli
 *     splash.
 */

/** I `<link>` di icone e splash della pagina, come li legge il browser. */
function iconLinks(page: Page) {
	return page.evaluate(() =>
		[...document.head.querySelectorAll<HTMLLinkElement>("link[rel]")]
			.filter((l) => /icon|apple-touch/.test(l.rel))
			.map((l) => ({ rel: l.rel, path: new URL(l.href).pathname, href: l.href, sizes: l.sizes.value })),
	);
}

test("l'head dichiara il favicon, l'icona per iOS e gli splash", async ({ page, request }) => {
	await page.goto("/welcome");
	const links = await iconLinks(page);

	const of = (rel: string) => links.filter((l) => l.rel === rel);
	expect(of("icon").map((l) => l.path)).toEqual(["/favicon.ico"]);
	expect(of("apple-touch-icon").map((l) => [l.path, l.sizes])).toEqual([["/apple-touch-icon.png", "180x180"]]);
	// Otto modelli per due temi: `APPLE_SPLASH_SIZES` in `app/layout.tsx`.
	expect(of("apple-touch-startup-image")).toHaveLength(16);

	// Ogni file dichiarato c'è davvero, ed è un'immagine: il proxy manderebbe
	// un percorso che non conosce a /welcome, che risponde 200 con dell'HTML.
	for (const l of links) {
		const response = await request.get(l.href, { maxRedirects: 0 });
		expect(response.status(), l.path).toBe(200);
		expect(response.headers()["content-type"], l.path).toMatch(/^image\//);
	}
});

test("il favicon e l'icona per iOS sono l'ensō sumi", async ({ page }) => {
	await page.goto("/welcome");
	const links = (await iconLinks(page)).filter((l) => l.rel === "icon" || l.rel === "apple-touch-icon");
	expect(links.map((l) => l.rel).sort()).toEqual(["apple-touch-icon", "icon"]);

	for (const l of links) {
		const seen = await page.evaluate(async (href) => {
			const img = new Image();
			img.src = href;
			await img.decode();
			const canvas = document.createElement("canvas");
			canvas.width = img.naturalWidth;
			canvas.height = img.naturalHeight;
			const ctx = canvas.getContext("2d")!;
			ctx.drawImage(img, 0, 0);
			const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
			const at = (x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
			const cx = Math.floor(width / 2);
			const cy = Math.floor(height / 2);
			// Dal centro verso il bordo, c'è il tratto? Chiaro = più vicino
			// all'inchiostro (#ece6da) che al sumi (#1b1a18).
			const ink = (dx: number, dy: number) => {
				for (let t = 0; t < Math.min(cx, cy); t++) if (at(cx + dx * t, cy + dy * t)[0] > 130) return true;
				return false;
			};
			return {
				corner: at(0, 0),
				centre: at(cx, cy),
				stroke: { left: ink(-1, 0), top: ink(0, -1), bottom: ink(0, 1), topRight: ink(1, -1) },
			};
		}, l.href);

		const sumi = [0x1b, 0x1a, 0x18, 255];
		expect(seen.corner, `${l.path}: l'angolo è sumi, e opaco`).toEqual(sumi);
		expect(seen.centre, `${l.path}: dentro il cerchio c'è il fondo`).toEqual(sumi);
		// La forma, non solo i colori: un riquadro sumi vuoto ha angolo e centro
		// giusti anche lui.
		expect(seen.stroke, `${l.path}: un cerchio, aperto in alto a destra`).toEqual({
			left: true,
			top: true,
			bottom: true,
			topRight: false,
		});
	}
});
