import { copyOf } from "@/components/UI/sheet-motion";
import { layoutRect, layoutViewport } from "@/lib/app-zoom";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/*
 * Lo sblocco (29f, #284; scheda `docs/design/schede/movimento.md` §4.9 e §8):
 * con il PIN giusto il velo si scioglie e l'app viene avanti.
 *
 * Qui c'è il meccanismo, senza React; lo usa `AppLockScreen`. Memoria di modulo
 * (`react.md`, Confini 6): vive solo nel browser, la scrivono soltanto i gesti
 * di sblocco, e non porta dati dell'utente.
 *
 * ⚠️ Il criterio della issue è che i dati non si vedano un istante prima del PIN
 * giusto. Il velo VERO resta fino allo smontaggio, ed è la sua copia a sciogliersi:
 * la copia entra nella pagina in un MICROTASK, che gira prima del prossimo
 * disegno, quindi non esiste un fotogramma senza velo né copia. Mai
 * `requestAnimationFrame` né `setTimeout` per mostrarla: lascerebbero un
 * fotogramma con l'app nuda e i numeri in chiaro.
 */

const EXIT_ATTR = "data-lock-exit";
/** Lo strato che scorre dentro il velo (ensō, titolo, tastierino): sfuma per primo. */
export const LOCK_CONTENT_ATTR = "data-lock-content";

const CONTENT_FADE_MS = 130;
const VEIL_MS = 340;
const VEIL_GROW = 1.07;
const REDUCED_FADE_MS = 180;
const APP_MS = 560;
const APP_FROM = 0.93;

/** L'uscita armata vale poco: il tempo di un rendering, non di più. */
const ARMED_FOR_MS = 1000;
let armedUntil = 0;

/**
 * Chi sblocca arma l'uscita PRIMA di abbassare il velo. Uno smontaggio per altre
 * ragioni (l'uscita con «Esci e azzera», che fa redirect) non la arma, e il velo
 * se ne va senza animare niente.
 */
export function armUnlockExit() {
	armedUntil = Date.now() + ARMED_FOR_MS;
}

function takeUnlockExit(): boolean {
	const armed = Date.now() < armedUntil;
	armedUntil = 0;
	return armed;
}

/** Il velo si rimonta (l'app si riblocca) mentre una copia esce: via subito. */
export function clearUnlockExits() {
	document.querySelectorAll(`[${EXIT_ATTR}]`).forEach((el) => el.remove());
}

/** Quando un'animazione finisce, o viene annullata. */
function whenDone(animation: Animation, done: () => void) {
	animation.finished.then(done, done);
}

/** L'app viene avanti: ogni `[data-recede]` per sé, mai un antenato comune (porterebbe i `fixed`). */
function bringAppForward() {
	for (const el of document.querySelectorAll<HTMLElement>("[data-recede]")) {
		// Un foglio aperto: la pagina è già arretrata e la guida lui.
		if (el.style.transform !== "") continue;
		// Nelle misure del layout: lo zoom degli schermi grandi (#261) moltiplicherebbe
		// quelle lette dal browser.
		const view = layoutViewport(el);
		const rect = layoutRect(el);
		const before = el.style.getPropertyValue("transform-origin");
		el.style.setProperty("transform-origin", `${view.width / 2 - rect.left}px ${view.height / 2 - rect.top}px`);
		const restore = () => {
			if (before) el.style.setProperty("transform-origin", before);
			else el.style.removeProperty("transform-origin");
		};
		const animation = el.animate(
			{ transform: [`scale(${APP_FROM})`, "none"] },
			{ duration: APP_MS, easing: EASE_OUT },
		);
		whenDone(animation, restore);
	}
}

/**
 * Il velo si sta smontando: la sua copia si scioglie da dove si trovava. Si
 * chiama nella pulizia di un `useLayoutEffect`, quando il nodo è ancora nella
 * pagina. Non fa niente se l'uscita non è armata.
 */
export function unlockExit(root: HTMLElement) {
	if (!takeUnlockExit()) return;
	const parent = root.parentElement;
	if (!parent) return;
	const next = root.nextSibling;

	const { clone, scrolls } = copyOf(root);
	clone.setAttribute(EXIT_ATTR, "");
	const content = clone.querySelector<HTMLElement>(`[${LOCK_CONTENT_ATTR}]`);

	queueMicrotask(() => {
		// Non è uscito (lo smontaggio di prova dello sviluppo), o la pagina intera se
		// n'è andata: niente copia.
		if (root.isConnected || !parent.isConnected) return;
		if (next?.parentNode === parent) parent.insertBefore(clone, next);
		else parent.append(clone);
		for (const [el, top] of scrolls) el.scrollTop = top;

		// Senza `fill`: lo stato a riposo è quello scritto qui, già alla meta.
		clone.style.opacity = "0";
		const done = () => clone.remove();

		if (prefersReducedMotion()) {
			// Movimento ridotto: dissolvenza e basta, la pagina non si muove.
			whenDone(clone.animate({ opacity: [1, 0] }, { duration: REDUCED_FADE_MS, easing: EASE_OUT }), done);
			return;
		}

		if (content) {
			content.style.opacity = "0";
			content.animate({ opacity: [1, 0] }, { duration: CONTENT_FADE_MS, easing: EASE_OUT });
		}
		whenDone(
			clone.animate(
				{ opacity: [1, 0], transform: ["none", `scale(${VEIL_GROW})`] },
				{ duration: VEIL_MS, easing: EASE_OUT },
			),
			done,
		);
		bringAppForward();
	});
}
