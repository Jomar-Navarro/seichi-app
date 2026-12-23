/**
 * Lo zoom dell'app sugli schermi grandi (#261, v2 D22): `.app-scale` in
 * `globals.css` ingrandisce tutto il layout `(main)` di `--app-zoom`.
 *
 * ⚠️ Dentro un antenato con `zoom`, `getBoundingClientRect()` e la finestra
 * (`innerWidth`, `innerHeight`) danno misure già ingrandite, mentre un valore
 * scritto in uno `style` viene ingrandito di nuovo: un menu messo a
 * `rect.bottom` finiva 1,25 volte più in basso (provato in Chromium, Firefox e
 * WebKit). Chi posiziona da JavaScript fa i conti in queste misure, quelle del
 * layout, e le costanti del componente restano nelle stesse unità.
 *
 * Fuori da `.app-scale` (le pagine di accesso) e sul telefono lo zoom è 1.
 * `currentCSSZoom` lo direbbe da sé, ma WebKit non lo ha: la fonte è la
 * variabile, la stessa che usa il CSS.
 */
export function appZoom(el: Element): number {
	const scope = el.closest(".app-scale");
	if (!scope) return 1;
	const z = Number.parseFloat(getComputedStyle(scope).getPropertyValue("--app-zoom"));
	return Number.isFinite(z) && z > 0 ? z : 1;
}

/** Il rettangolo di `el` nelle misure del layout, come le legge uno `style` lì dentro. */
export function layoutRect(el: Element) {
	const z = appZoom(el);
	const r = el.getBoundingClientRect();
	return { left: r.left / z, top: r.top / z, right: r.right / z, bottom: r.bottom / z, width: r.width / z, height: r.height / z };
}

/**
 * Dov'è `el` nel layout, dall'inizio della pagina e senza le trasformazioni in corso: serve a dire
 * quanto dista da un altro. ⚠️ Mentre un foglio scende la pagina dietro è ancora rimpicciolita
 * (`data-recede`), e due rettangoli a schermo distano meno del vero: le righe che fanno posto
 * partivano dal punto sbagliato (#326).
 */
export function layoutPlace(el: HTMLElement): { x: number; y: number } {
	const place = { x: 0, y: 0 };
	for (let node: Element | null = el; node instanceof HTMLElement; node = node.offsetParent) {
		place.x += node.offsetLeft;
		place.y += node.offsetTop;
	}
	return place;
}

/** La finestra nelle misure del layout di `el`. */
export function layoutViewport(el: Element) {
	const z = appZoom(el);
	return { width: window.innerWidth / z, height: window.innerHeight / z };
}
