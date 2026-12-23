"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/** `xl:` di Tailwind v4 (`width >= 80rem`), scritto come lo scrive Tailwind. */
const WIDE_QUERY = "(min-width: 80rem)";

function subscribe(onChange: () => void) {
	const query = window.matchMedia(WIDE_QUERY);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

function isWide() {
	return window.matchMedia(WIDE_QUERY).matches;
}

/**
 * Monta i figli solo da 1280 (#261): per un pannello che sotto quella
 * larghezza non si vede e che, montato, leggerebbe dati o dichiarerebbe
 * qualcosa (il conto guardato, al +).
 *
 * Il server non sa la larghezza: rende i figli, e il chiamante li nasconde
 * sotto 1280 con il CSS, così da 1280 il primo byte è già quello giusto e
 * niente salta. Sotto, all'idratazione, il client li smonta.
 *
 * ⚠️ Smonta DOPO l'idratazione: in un caricamento completo sotto 1280 gli
 * effetti dei figli partono una volta (misurato: le due letture del conto a
 * 1200) e la dichiarazione si ritira subito. In una navigazione nel client il
 * valore è già quello del browser, e i figli non si montano mai.
 */
export default function WideOnly({ children }: { children: ReactNode }) {
	return useWide(true) ? children : null;
}

/** Se lo schermo è da `xl:` in su. `onServer` è ciò che si suppone prima di saperlo. */
export function useWide(onServer: boolean): boolean {
	return useSyncExternalStore(subscribe, isWide, () => onServer);
}
