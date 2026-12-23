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

/** Se questo browser sa disegnarla. Si chiede prima di scaricarla. */
export function canDrawMap(): boolean {
	try {
		const context = document.createElement("canvas").getContext("webgl2");
		// Il contesto di prova si restituisce: iOS ne concede pochi, e poi spegne i più vecchi.
		context?.getExtension("WEBGL_lose_context")?.loseContext();
		return context !== null;
	} catch {
		return false;
	}
}
