"use client";

import { useEffect, useRef, type RefObject } from "react";
import { shortcutOf, type Shortcut } from "@/lib/shortcuts";
import { SIDEBAR_MEDIA_QUERY } from "@/lib/sidebar";
import { hasOpenLayer } from "./useDialog";

/** Se il tasto è testo: è premuto dentro un campo. */
export function isTyping(e: KeyboardEvent): boolean {
	return (
		e.target instanceof Element &&
		e.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])") !== null
	);
}

/**
 * Le scorciatoie da tastiera (#172): `N` per un movimento nuovo, `/` per cercare in Movimenti.
 *
 * Vivono con la barra laterale, che ne mostra i tasti: dove lei non si vede (il telefono, il
 * report, il wizard del PIN) non scattano. `root` è la barra.
 *
 * ⚠️ Tre casi in cui un tasto non è un comando:
 * - si sta scrivendo in un campo;
 * - c'è uno strato aperto: un pannello, o una tendina, che inerte non rende niente;
 * - la barra è inerte: sotto il velo del PIN «Nuovo movimento» si aprirebbe di nascosto.
 */
export function useShortcuts(root: RefObject<HTMLElement | null>, run: (shortcut: Shortcut, e: KeyboardEvent) => void) {
	const latest = useRef(run);
	useEffect(() => {
		latest.current = run;
	});

	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			const shortcut = shortcutOf(e);
			if (shortcut === null || hasOpenLayer()) return;
			if (isTyping(e)) return;
			if (!root.current || root.current.closest("[inert]")) return;
			// Firefox su «/» apre la sua ricerca nella pagina.
			e.preventDefault();
			latest.current(shortcut, e);
		}
		const wide = window.matchMedia(SIDEBAR_MEDIA_QUERY);
		function sync() {
			if (wide.matches) document.addEventListener("keydown", onKeyDown);
			else document.removeEventListener("keydown", onKeyDown);
		}
		sync();
		wide.addEventListener("change", sync);
		return () => {
			wide.removeEventListener("change", sync);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [root]);
}
