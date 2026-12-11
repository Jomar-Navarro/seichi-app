"use client";

import { useOptimistic, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isNavActive } from "./navItems";

/**
 * La voce di navigazione da accendere (#279): quella toccata, dal tocco in poi,
 * e quella della pagina aperta il resto del tempo.
 *
 * Prima si accendeva solo a pagina arrivata: finché il server non rispondeva,
 * toccando una voce non cambiava niente, e il tocco sembrava perso.
 *
 * ⚠️ `useOptimistic`, non uno stato da spegnere a mano: la scelta vale finché
 * dura la navigazione, e se fallisce, se porta altrove (un `redirect`) o se ne
 * parte un'altra, la voce accesa torna da sé a dire la verità. Per questo la
 * navigazione parte da qui, dentro la stessa transizione, e non dal `<Link>`.
 *
 * ⚠️ Solo l'aspetto: `aria-current` lo decide `current()`, dalla pagina vera.
 * Uno screen reader che leggesse «pagina corrente» prima dell'arrivo direbbe
 * una cosa falsa.
 */
export function useNavTarget() {
	const pathname = usePathname();
	const router = useRouter();
	const [, startTransition] = useTransition();
	const [target, setTarget] = useOptimistic<string | null>(null);

	return {
		/** La pagina aperta è questa, o una sua sottopagina. */
		current: (href: string) => isNavActive(pathname, href),
		/** La voce da disegnare accesa. */
		lit: (href: string) => (target === null ? isNavActive(pathname, href) : target === href),
		/**
		 * Da dare a `onNavigate` del `<Link>`, che non scatta per un tocco con Ctrl o
		 * col tasto centrale: quelli aprono un'altra scheda, e qui non cambia niente.
		 */
		go: (href: string) => (e: { preventDefault: () => void }) => {
			e.preventDefault();
			startTransition(() => {
				setTarget(href);
				router.push(href);
			});
		},
	};
}
