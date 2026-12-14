import { flipDeltas } from "@/lib/flip";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/*
 * La riga che si posa con la goccia, e la lista che fa posto (29c, #281; scheda
 * `docs/design/schede/movimento.md` §4.2). Qui il meccanismo, senza React; lo
 * usa `useInkDrop`.
 *
 * Si muove con `element.animate()` e senza `fill` sugli elementi veri della
 * lista (`movimento.md`, regola 7): alla fine resta lo stile vero. Per chi entra
 * con un ritardo basta `fill: "backwards"`, che tiene lo stato di partenza
 * durante l'attesa e non resta dopo. Mai `requestAnimationFrame`.
 *
 * Movimento ridotto (scheda §7: «goccia sulla riga: il fondo si accende e sfuma,
 * senza allargarsi»): niente FLIP, niente entrata dei figli; la goccia copre
 * tutta la riga da subito, senza `clip-path` animato, e fa solo l'opacità
 * `1 → 1 → 0`. Si chiede a `prefersReducedMotion()` al momento della goccia.
 */

/** Dove si trovano righe e titoli dei giorni: la chiave sta in `data-row-key`. */
export const ROW_KEY_ATTR = "data-row-key";

const FLIP_MS = 420;
const SETTLE_DELAY_MS = 110;
const SETTLE_MS = 300;
const SETTLE_STAGGER_MS = 30;
const SETTLE_RISE_PX = 6;
const DROP_DELAY_MS = 90;
const DROP_GROW_MS = 700;
const DROP_FADE_MS = 2000;
/** Icona, testi, importo: i tre pezzi che entrano uno dopo l'altro. */
const SETTLE_CHILDREN = 3;
/** Metà dell'icona (22): da lì si allarga la goccia. */
const ICON_HALF = 11;

const keyed = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>(`[${ROW_KEY_ATTR}]`));

/**
 * Dov'è, in verticale, ogni riga e ogni titolo di giorno: relativo alla cima del
 * contenitore, non della pagina, che può scorrere fra un render e l'altro.
 */
export function measureRows(container: HTMLElement): Map<string, number> {
	const base = container.getBoundingClientRect().top;
	const positions = new Map<string, number>();
	for (const el of keyed(container)) {
		const key = el.getAttribute(ROW_KEY_ATTR);
		if (key) positions.set(key, el.getBoundingClientRect().top - base);
	}
	return positions;
}

/** La lista fa posto: chi c'era già e si è spostato va dal posto vecchio al nuovo. */
function makeRoom(container: HTMLElement, before: ReadonlyMap<string, number>) {
	const deltas = flipDeltas(before, measureRows(container));
	if (deltas.size === 0) return;
	for (const el of keyed(container)) {
		const dy = deltas.get(el.getAttribute(ROW_KEY_ATTR) ?? "");
		if (dy === undefined) continue;
		el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: FLIP_MS, easing: EASE_OUT });
	}
}

/** I tre pezzi della riga entrano uno dopo l'altro, dopo l'inizio del FLIP. */
function settleChildren(row: HTMLElement) {
	Array.from(row.children)
		.slice(0, SETTLE_CHILDREN)
		.forEach((child, i) => {
			child.animate(
				[
					{ opacity: 0, transform: `translateY(${SETTLE_RISE_PX}px)` },
					{ opacity: 1, transform: "none" },
				],
				{ duration: SETTLE_MS, delay: SETTLE_DELAY_MS + i * SETTLE_STAGGER_MS, easing: EASE_OUT, fill: "backwards" },
			);
		});
}

/**
 * La goccia: un fondo che sta dentro la riga, sotto il testo (la riga è
 * `isolate`, così lo strato `-1` non scende sotto il fondo della lista), creato
 * qui e tolto alla fine. È un fondo, non un testo: l'occhio della home non c'entra.
 */
function pourDrop(row: HTMLElement, reduced: boolean) {
	const drop = document.createElement("div");
	drop.setAttribute("aria-hidden", "true");
	// Classe scritta per intero: lo scanner di Tailwind legge il sorgente.
	drop.className = "bg-selected pointer-events-none";
	drop.style.position = "absolute";
	drop.style.inset = "0";
	drop.style.zIndex = "-1";

	const first = row.firstElementChild as HTMLElement | null;
	row.prepend(drop);

	if (!reduced) {
		const rowRect = row.getBoundingClientRect();
		const firstRect = first?.getBoundingClientRect();
		const x = firstRect ? firstRect.left - rowRect.left + Math.min(firstRect.width / 2, ICON_HALF) : ICON_HALF;
		const reach = Math.hypot(rowRect.width, rowRect.height);
		drop.animate(
			[{ clipPath: `circle(0px at ${x}px 50%)` }, { clipPath: `circle(${reach}px at ${x}px 50%)` }],
			{ duration: DROP_GROW_MS, delay: DROP_DELAY_MS, easing: EASE_OUT, fill: "backwards" },
		);
	}

	const fade = drop.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], {
		duration: DROP_FADE_MS,
		easing: "linear",
	});
	const remove = () => drop.remove();
	fade.finished.then(remove, remove);
}

/**
 * Posa la goccia sulla riga `id` del contenitore. `before` sono le posizioni del
 * render prima (assenti al primo): senza, la lista non ha da far posto a niente.
 * Restituisce `false` se la riga non è in questo contenitore, e non fa nulla.
 */
export function playInkDrop(container: HTMLElement, id: string, before: ReadonlyMap<string, number> | null): boolean {
	const row = keyed(container).find((el) => el.getAttribute(ROW_KEY_ATTR) === id);
	if (!row) return false;

	const reduced = prefersReducedMotion();
	if (!reduced) {
		if (before) makeRoom(container, before);
		settleChildren(row);
	}
	pourDrop(row, reduced);
	return true;
}
