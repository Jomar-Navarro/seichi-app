import { layoutPlace } from "@/lib/app-zoom";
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
 * senza allargarsi»): niente FLIP, niente entrata dei figli; niente tocco, e la
 * macchia compare intera e fa solo l'opacità `0 → 1 → 1 → 0`. Si chiede a
 * `prefersReducedMotion()` al momento della goccia.
 */

/** Dove si trovano righe e titoli dei giorni: la chiave sta in `data-row-key`. */
export const ROW_KEY_ATTR = "data-row-key";
/** Il titolo di una riga con la chiave: chi viaggia fra due pagine lo ritrova (#326, `stops-motion.ts`). */
export const ROW_NAME_ATTR = "data-row-name";

const FLIP_MS = 420;
const SETTLE_DELAY_MS = 110;
const SETTLE_MS = 300;
const SETTLE_STAGGER_MS = 30;
const SETTLE_RISE_PX = 6;
/** Il tocco: l'anello d'inchiostro intorno all'icona, la goccia che cade. */
const TOUCH_DELAY_MS = 90;
const TOUCH_MS = 900;
const TOUCH_SIZE_PX = 44;
/** La macchia: parte dal tocco, si apre rallentando, poi sfuma. */
const STAIN_DELAY_MS = 170;
const STAIN_GROW_MS = 1200;
const STAIN_FADE_MS = 2800;
const STAIN_FADE_REDUCED_MS = 2200;
/**
 * Veloce all'inizio e lunghissima in fondo: l'inchiostro che la carta assorbe.
 * Non parte mai piano (`movimento.md`, regola 6).
 */
const STAIN_EASE = "cubic-bezier(0.16, 0.84, 0.3, 1)";
/** Dove il gradiente della macchia si fa trasparente, in frazione del raggio. */
const STAIN_VISIBLE = 0.6;
/** Il segno della goccia, con il colore che ha usato: lo leggono gli scenari e2e. */
export const INK_DROP_ATTR = "data-ink-drop";
/**
 * Da dove la goccia prende l'inchiostro: `ListRow` lo mette sull'icona, o
 * sull'importo dove l'icona non c'è (i versamenti di un obiettivo). Mai il
 * primo figlio a caso: senza icona era il titolo, e la goccia veniva nera (#290).
 */
export const INK_SOURCE_ATTR = "data-ink-source";
/** Icona, testi, importo: i tre pezzi che entrano uno dopo l'altro. */
const SETTLE_CHILDREN = 3;
/** Metà dell'icona (22): da lì si allarga la goccia. */
const ICON_HALF = 11;

const keyed = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>(`[${ROW_KEY_ATTR}]`));

/**
 * Dov'è, in verticale, ogni riga e ogni titolo di giorno: relativo alla cima del
 * contenitore, non della pagina, che può scorrere fra un render e l'altro. Nel
 * layout (`layoutPlace`): alla chiusura del foglio la pagina è ancora arretrata.
 */
export function measureRows(container: HTMLElement): Map<string, number> {
	const base = layoutPlace(container).y;
	const positions = new Map<string, number>();
	for (const el of keyed(container)) {
		const key = el.getAttribute(ROW_KEY_ATTR);
		if (key) positions.set(key, layoutPlace(el).y - base);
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

/** Il colore del tipo, diluito al `pct` per cento: `color-mix` accetta qualunque forma di `color`. */
const ink = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/**
 * La goccia (#290, dopo la 29c): l'inchiostro del tipo del movimento, molto
 * diluito, non il grigio della riga toccata. Prima tocca l'icona (un anello che
 * si apre e svanisce), poi una macchia si apre da lì, densa al centro e sfumata
 * al bordo, appena irregolare, e sfuma. La prima versione era il fondo
 * `bg-selected` con un cerchio a bordo netto: sul telefono si leggeva come
 * un'evidenziazione.
 *
 * Il colore è quello dell'icona della riga (`ICON_CLASS[tone]` di `ListRow`),
 * o del suo importo dove l'icona non c'è: l'elemento segnato
 * `INK_SOURCE_ATTR`. Nel tema scuro un poco più carico, o sulla carta scura non
 * si vede.
 *
 * Una goccia ancora presente sulla stessa riga (due salvataggi in tre secondi)
 * la toglie `playInkDrop` prima di tutto. Lo strato va in coda alla riga: in testa
 * sarebbe diventato il «primo figlio», e `settleChildren` lo avrebbe contato.
 *
 * Tutto sta in uno strato `inset-0` ritagliato (la riga è `isolate`, così lo
 * strato `-1` sta sopra il fondo della lista e sotto il testo), creato qui e
 * tolto alla fine: `fill: "both"` va bene, perché nessuno di questi elementi
 * resta. Si muove con `transform` e `opacity`. È un fondo, non un testo:
 * l'occhio della home non c'entra.
 */
function pourDrop(row: HTMLElement, reduced: boolean) {
	const source = row.querySelector<HTMLElement>(`[${INK_SOURCE_ATTR}]`);
	const color = getComputedStyle(source ?? row).color;
	// Il punto da cui si apre: l'icona, il primo pezzo della riga.
	const first = row.firstElementChild as HTMLElement | null;
	const boost = document.documentElement.classList.contains("dark") ? 5 : 0;
	const at = (pct: number) => ink(color, pct + boost);

	const x = first ? layoutPlace(first).x - layoutPlace(row).x + Math.min(first.offsetWidth / 2, ICON_HALF) : ICON_HALF;
	// Il raggio della macchia: la sua parte visibile arriva all'angolo più lontano.
	const reach = Math.hypot(Math.max(x, row.offsetWidth - x), row.offsetHeight / 2);
	const radius = Math.ceil(reach / STAIN_VISIBLE);

	const drop = document.createElement("div");
	drop.setAttribute("aria-hidden", "true");
	drop.setAttribute(INK_DROP_ATTR, color);
	Object.assign(drop.style, { position: "absolute", inset: "0", zIndex: "-1", overflow: "hidden", pointerEvents: "none" });

	const stain = document.createElement("div");
	Object.assign(stain.style, {
		position: "absolute",
		left: `${x}px`,
		top: "50%",
		width: `${radius * 2}px`,
		height: `${radius * 2}px`,
		margin: `-${radius}px 0 0 -${radius}px`,
		borderRadius: "50%",
		// Due strati appena fuori centro: un cerchio perfetto sembra disegnato.
		background: [
			`radial-gradient(ellipse 30% 27% at 49% 51%, ${at(10)}, ${ink(color, 0)} 100%)`,
			`radial-gradient(circle at 51% 49%, ${at(22)} 0%, ${at(16)} 16%, ${at(10)} 34%, ${at(5)} 50%, ${ink(color, 0)} 64%)`,
		].join(", "),
	});
	drop.append(stain);
	row.append(drop);

	if (!reduced) {
		const touch = document.createElement("div");
		Object.assign(touch.style, {
			position: "absolute",
			left: `${x}px`,
			top: "50%",
			width: `${TOUCH_SIZE_PX}px`,
			height: `${TOUCH_SIZE_PX}px`,
			margin: `-${TOUCH_SIZE_PX / 2}px 0 0 -${TOUCH_SIZE_PX / 2}px`,
			borderRadius: "50%",
			background: at(32),
		});
		drop.append(touch);
		touch.animate(
			[
				{ transform: "scale(0.4)", opacity: 0 },
				{ transform: "scale(1.05)", opacity: 1, offset: 0.14 },
				{ transform: "none", opacity: 1, offset: 0.3 },
				{ transform: "scale(1.9)", opacity: 0, offset: 0.75 },
				{ transform: "scale(1.9)", opacity: 0 },
			],
			{ duration: TOUCH_MS, delay: TOUCH_DELAY_MS, easing: EASE_OUT, fill: "both" },
		);
		stain.animate([{ transform: "scale(0.03)" }, { transform: "none" }], {
			duration: STAIN_GROW_MS,
			delay: STAIN_DELAY_MS,
			easing: STAIN_EASE,
			fill: "backwards",
		});
	}

	const fade = stain.animate(
		[{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }],
		reduced
			? { duration: STAIN_FADE_REDUCED_MS, easing: "linear", fill: "both" }
			: { duration: STAIN_FADE_MS, delay: STAIN_DELAY_MS, easing: "linear", fill: "both" },
	);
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

	// La goccia di un salvataggio di poco fa, ancora lì: prima dei pezzi che entrano.
	row.querySelectorAll(`:scope > [${INK_DROP_ATTR}]`).forEach((old) => old.remove());
	const reduced = prefersReducedMotion();
	if (!reduced) {
		if (before) makeRoom(container, before);
		settleChildren(row);
	}
	pourDrop(row, reduced);
	return true;
}
