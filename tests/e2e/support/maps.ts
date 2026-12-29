import type { BrowserContext, Request, Route } from "@playwright/test";

/**
 * I servizi della mappa delle tappe (#320), finti: mai una richiesta vera da una prova, che
 * dipenderebbe dalla rete e userebbe server gratuiti di altri.
 *
 * Valgono per ogni scenario, non solo per quelli della mappa: il campo «Dove» cerca appena si
 * scrive. I riquadri sono vuoti, quindi il fondo è un colore solo; numeri, strada e nomi li disegna
 * Seichi. ⚠️ Che le mappe vere si vedano non lo può dire questa suite: si guarda l'app.
 */

export type MapService = "base" | "photos" | "search" | "sights";

export interface MapServers {
	/** Ogni richiesta uscita verso quei servizi. */
	asked: { service: MapService; url: string; headers: Record<string, string> }[];
	/** Chi in questo momento non risponde. */
	down: Set<MapService>;
	/** Che cosa trova la ricerca, nella forma di Open-Meteo. */
	places: object[];
	/** Che cosa trova la ricerca di un posto da vedere (#378), nome per nome, nella forma di Nominatim. */
	sights: Record<string, object[]>;
	/** La rete lenta: finché non si risolve, nessuno risponde. */
	hold: Promise<void> | null;
}

const HOSTS: Record<string, MapService> = {
	"tiles.openfreemap.org": "base",
	"tiles.mapterhorn.com": "photos",
	"geocoding-api.open-meteo.com": "search",
	"nominatim.openstreetmap.org": "sights",
};

/** 256×256, il rosso che nel rilievo vuol dire «zero metri». */
const FLAT = Buffer.from("UklGRiQAAABXRUJQVlA4TBcAAAAv/8A/AAcQBYz+BwAU6f9/iuh/6n//AQA=", "base64");
const HEADERS = { "access-control-allow-origin": "*" };

/** Un posto come lo racconta Nominatim, le coordinate in lettere: `type` è «tourism/museum». */
export function foundSight(name: string, type: string, city: string, latitude: number, longitude: number) {
	const [category, kind] = type.split("/");
	return { name, category, type: kind, lat: String(latitude), lon: String(longitude), addresstype: category, address: { city, country: "Giappone" }, extratags: null };
}

/**
 * MapLibre disegna solo con WebGL, e un Chromium senza scheda grafica (la CI) lo fa via software se
 * glielo si dice. Con `test.use({ launchOptions: … })`, in cima ai file che guardano la mappa:
 * altrove costerebbe tempo a tutti.
 */
export const SOFTWARE_WEBGL = { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };

export async function fakeMaps(context: BrowserContext): Promise<MapServers> {
	const servers: MapServers = { asked: [], down: new Set(), places: [], sights: {}, hold: null };
	// Le ombre dei monti si disegnano trasparenti, senza calcolarle: a zero metri non se ne vedono, e senza scheda
	// grafica costavano più di tutto il resto. Un fotogramma arrivava a 13 secondi, e sulle macchine lente della
	// CI cadevano scenari sani. Se dopo un aggiornamento di MapLibre il 3D torna lento, si guardi questo nome.
	await context.addInitScript(() => {
		const { shaderSource } = WebGL2RenderingContext.prototype;
		WebGL2RenderingContext.prototype.shaderSource = function (shader, source) {
			const shades = source.includes("standard_hillshade");
			shaderSource.call(this, shader, shades ? source.replace(/void main\(\)[^]*$/, "void main() { fragColor = vec4(0.0); }") : source);
		};
	});
	const serviceOf = (request: Request) => HOSTS[new URL(request.url()).host];
	await context.route(
		(url) => url.host in HOSTS,
		async (route: Route) => {
			const request = route.request();
			const service = serviceOf(request);
			servers.asked.push({ service, url: request.url(), headers: request.headers() });
			await servers.hold;
			if (servers.down.has(service)) return route.fulfill({ status: 503, headers: HEADERS });
			const { origin, pathname, searchParams } = new URL(request.url());
			if (service === "sights") return route.fulfill({ json: servers.sights[searchParams.get("q") ?? ""] ?? [], headers: HEADERS });
			if (service === "search") return route.fulfill({ json: { results: servers.places }, headers: HEADERS });
			if (pathname === "/planet" || pathname.endsWith("tilejson.json")) {
				const kind = pathname === "/planet" ? "pbf" : "webp";
				const tiles = [`${origin}/prova${pathname.replace(/\W+/g, "-")}/{z}/{x}/{y}.${kind}`];
				return route.fulfill({ json: { tilejson: "3.0.0", tiles, minzoom: 0, maxzoom: 12, vector_layers: [] }, headers: HEADERS });
			}
			if (pathname.endsWith(".webp")) return route.fulfill({ body: FLAT, contentType: "image/webp", headers: HEADERS });
			// Un riquadro, o un alfabeto, senza niente dentro.
			return route.fulfill({ body: "", contentType: "application/x-protobuf", headers: HEADERS });
		},
	);
	return servers;
}
