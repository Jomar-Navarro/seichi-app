/**
 * La porta di `map-gl.ts` (#320): l'unico punto da cui la libreria della mappa si scarica.
 *
 * ⚠️ Memoria di modulo (react.md): vive solo nel browser, e tiene un modulo, non dati. Un tentativo
 * fallito si dimentica, o «Riprova» ridarebbe lo stesso errore.
 */
let loading: Promise<typeof import("@/lib/map-gl")> | null = null;

export function loadMapGl(): Promise<typeof import("@/lib/map-gl")> {
	loading ??= import("@/lib/map-gl").catch((error: unknown) => {
		loading = null;
		throw error;
	});
	return loading;
}

let capable = false;

/**
 * Se questo browser sa disegnarla. Si chiede prima di scaricarla, e un sì vale per sempre: dopo, un
 * contesto negato è la scarsità di un momento, e si può riprovare.
 */
export function canDrawMap(): boolean {
	if (capable) return true;
	try {
		const context = document.createElement("canvas").getContext("webgl2");
		// Il contesto di prova si restituisce: iOS ne concede pochi, e poi spegne i più vecchi.
		context?.getExtension("WEBGL_lose_context")?.loseContext();
		capable = context !== null;
	} catch {
		// Ignorabile: chi rifiuta di dirlo non la sa disegnare.
	}
	return capable;
}
