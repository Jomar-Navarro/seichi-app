"use client";

import type { ReactNode } from "react";
import { useNavHidden } from "./useNavVisibility";

/**
 * Il gutter della sidebar (Fase 28a) — `{children}` di `(main)/layout.tsx`
 * passa da qui perché la larghezza riservata dipende da `fullScreenActive`
 * (Zustand), che un Server Component non può leggere.
 *
 * Stessa condizione di `Sidebar.tsx` (`useNavHidden`): il gutter sparisce
 * esattamente quando la sidebar sparisce — mai uno spazio vuoto lasciato da
 * chi non c'è più a riempirlo.
 *
 * #280 — è la pagina che arretra dietro un foglio (`data-recede`, vedi
 * `sheet-motion.ts`): dentro di lei non c'è niente che sia `fixed` e debba
 * restare fermo, perché i pannelli vivono nello strato accanto. La safe area in
 * alto sta qui e non nel layout: la card che arretra comincia dal bordo vero
 * dello schermo, come la pagina che si vedeva.
 */
export default function MainContentShell({ children }: { children: ReactNode }) {
	const hidden = useNavHidden();

	return (
		<div
			data-recede="page"
			className={`flex flex-col flex-1 min-w-0 ${hidden ? "" : "lg:pl-64"}`}
			style={{ paddingTop: "env(safe-area-inset-top)" }}
		>
			{children}
		</div>
	);
}
