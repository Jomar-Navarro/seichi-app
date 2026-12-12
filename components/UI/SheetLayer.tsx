"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { SHEET_LAYER_ATTR } from "./sheet-motion";

/*
 * Lo strato dei pannelli (#280). I pannelli si scrivono dentro le pagine che li
 * aprono, ma a schermo vivono qui, accanto al contenuto e non dentro di lui:
 * dietro un foglio il contenuto arretra con un `transform`, e un `transform` su
 * un antenato sposterebbe il pannello `fixed` insieme a lui.
 *
 * Il contesto di React passa dal portale, gli eventi di React risalgono lungo i
 * componenti come prima. Lo strato sta dentro il contenuto che il velo del PIN
 * rende `inert`, quindi un pannello aperto resta coperto e muto sotto il velo.
 *
 * Fuori dal layout di `(main)` lo strato non c'è, e il pannello resta dove è
 * scritto, come prima.
 */

const subscribe = () => () => {};
const findLayer = () => document.querySelector<HTMLElement>(`[${SHEET_LAYER_ATTR}]`);
const noLayer = () => null;

export function InSheetLayer({ children }: { children: ReactNode }) {
	const layer = useSyncExternalStore(subscribe, findLayer, noLayer);
	return layer ? createPortal(children, layer) : children;
}

/** Lo strato, e dopo di lui il posto delle copie che escono: nel layout di `(main)`. */
export function SheetLayers() {
	return (
		<>
			<div {...{ [SHEET_LAYER_ATTR]: "" }} className="contents" />
			<div data-sheet-exits="" className="contents" />
		</>
	);
}
