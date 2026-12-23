/**
 * Le curve del movimento (scheda `docs/design/schede/movimento.md` §3, «Le
 * misure»), in un posto solo per chi anima da JavaScript.
 *
 * - `EASE_OUT`: chi entra e chi esce. Parte subito, mai piano: il primo istante
 *   è quello in cui si aspetta una risposta (regola 7 della scheda).
 * - `EASE_DRAW`: ciò che si disegna (un tratto, un cerchio, una spunta).
 * - `EASE_TRAVEL`: un mezzo che va da una tappa all'altra (#326). L'unica che parte piano:
 *   si stacca da un posto e si ferma in un altro, e non risponde a un tocco.
 */
export const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
export const EASE_DRAW = "cubic-bezier(0.65, 0, 0.35, 1)";
export const EASE_TRAVEL = "cubic-bezier(0.5, 0, 0.4, 1)";

/**
 * Movimento ridotto (issue #153) — la parte che il CSS non raggiunge.
 *
 * Chi anima da JavaScript lo chiede a `prefersReducedMotion()` al momento del
 * gesto, e lì scrive che cosa fa invece di muovere.
 */
export function prefersReducedMotion(): boolean {
	if (typeof window === "undefined" || !window.matchMedia) return false;
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Uno scorrimento chiesto da JavaScript, col movimento ridotto.
 *
 * Le animazioni CSS si regolano da sé in `globals.css`, con una regola
 * `prefers-reduced-motion` accanto a ciascuna. Uno scorrimento chiesto da
 * JavaScript (`scrollTo`, `scrollIntoView`) invece no: `behavior: "smooth"` fa
 * scorrere la pagina anche a chi ha chiesto di ridurre il movimento, e uno
 * scorrimento lungo è proprio il movimento che dà fastidio a chi soffre di
 * cinetosi. Con movimento ridotto si salta, senza scorrere.
 *
 * Letto al momento del gesto, non sottoscritto: la preferenza cambia dalle
 * impostazioni del sistema, e il prossimo scorrimento la vede già.
 *
 * ⚠️ `"auto"` non vuol dire "istantaneo": vuol dire "quello che dice il CSS
 * (`scroll-behavior`) del contenitore". Oggi nessun contenitore dice `smooth`,
 * quindi salta. Chi aggiunge uno scorrimento fluido in CSS lo scrive
 * `motion-safe:` — serve comunque, o scorrerebbero da sole anche le ancore — e
 * `"auto"` resta giusto. `"instant"` sarebbe più esplicito, ma un valore che
 * un Safari meno recente non conosce fa sollevare un `TypeError` a
 * `scrollTo`, e qui uno scorrimento è chiamato anche da un effetto di React.
 *
 * ⚠️ I grafici non passano di qui: Recharts non anima mai
 * (`isAnimationActive={false}`, #283), e ciò che si muove nel grafico di
 * Analisi lo muove `components/UI/column-motion.ts`, che chiede
 * `prefersReducedMotion()` come tutti.
 */
export function scrollBehavior(): ScrollBehavior {
	return prefersReducedMotion() ? "auto" : "smooth";
}
