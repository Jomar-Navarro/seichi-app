/**
 * Da dove nasce una tendina (#283, scheda `docs/design/schede/movimento.md` §4.7 e
 * regola 5: «le cose nascono dal comando che le ha chieste, e tornano lì»).
 *
 * Il punto è il bordo del comando che guarda la tendina, al centro del comando:
 * sotto di lui (il caso comune) la tendina cresce dal suo bordo basso, sopra di
 * lui (in fondo alla finestra si apre verso l'alto) dal suo bordo alto. In
 * orizzontale il centro del comando resta dentro la tendina: una tendina più
 * larga del chip che l'ha aperta, spostata per stare nella finestra, nasce
 * comunque dal suo lato.
 *
 * Le misure sono nello stesso sistema (quelle del layout, `lib/app-zoom.ts`), e
 * il risultato è relativo all'angolo in alto a sinistra della tendina: è ciò che
 * vuole `transform-origin`, anche fuori dal suo rettangolo.
 */
export interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}

export function menuOrigin(anchor: Box, menu: Box): { x: number; y: number } {
	const center = anchor.left + anchor.width / 2 - menu.left;
	const x = Math.min(Math.max(center, 0), menu.width);
	// Sotto o sopra si decide sui centri: una tendina che copre in parte il suo
	// comando (la campanella, sul computer) sta comunque da una parte.
	const below = menu.top + menu.height / 2 >= anchor.top + anchor.height / 2;
	const y = below ? anchor.top + anchor.height - menu.top : anchor.top - menu.top;
	return { x, y };
}
