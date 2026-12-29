"use client";

import { useEffect, useEffectEvent, type RefObject } from "react";
import { useDismissLayer } from "./useDialog";

/**
 * Come si chiude una tendina ancorata al suo comando: con Esc, o con un tocco fuori da `ref`, che li
 * contiene tutti e due.
 */
export function useMenuDismiss({
	ref,
	shown,
	held,
	onOutside,
	onEscape,
}: {
	ref: RefObject<HTMLElement | null>;
	shown: boolean;
	/** Ciò che vi si è toccato è in corso: niente la chiude, e l'esito si legge lì. */
	held: boolean;
	onOutside: () => void;
	/** Chiude e ridà il fuoco al comando: resterebbe su una voce appena smontata, cioè sul `<body>`. */
	onEscape: () => void;
}) {
	const outside = useEffectEvent((e: MouseEvent) => {
		if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
	});

	// L'ascoltatore esiste SOLO a menu aperto: chiuso non c'è niente da intercettare.
	useEffect(() => {
		if (!shown || held) return;
		const onMouseDown = (e: MouseEvent) => outside(e);
		document.addEventListener("mousedown", onMouseDown);
		return () => document.removeEventListener("mousedown", onMouseDown);
	}, [shown, held]);

	// Dalla #165 passa dalla pila comune degli strati, come ogni altro menu: due ascoltatori separati
	// chiuderebbero tutto ciò che è aperto con un tasto solo.
	useDismissLayer(shown, () => {
		if (!held) onEscape();
	});
}
