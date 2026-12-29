"use client";

import { createContext, use, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { DeviceAccounts } from "@/lib/portachiavi";

const Context = createContext<DeviceAccounts & { switching: boolean; setSwitching: (switching: boolean) => void }>({
	others: [],
	full: false,
	switching: false,
	setSwitching: () => {},
});

/**
 * Gli altri account di questo dispositivo (#292), per chi li elenca e per ogni «Esci». Li legge il
 * layout dai cookie, senza rete.
 *
 * `switching`: si sta passando a un altro. Sul computer la barra e Impostazioni sono a vista insieme, e
 * due richieste che riscrivono gli stessi cookie lascerebbero decidere a chi arriva per ultima.
 */
export default function DeviceAccountsProvider({ value, children }: { value: DeviceAccounts; children: ReactNode }) {
	const [switching, setSwitching] = useState(false);
	return <Context value={{ ...value, switching, setSwitching }}>{children}</Context>;
}

export const useDeviceAccounts = () => use(Context);

/**
 * Un account che esce dall'elenco si porta via la sua riga, e il fuoco con lei: riparte da `ref`, dal suo
 * comando se ne ha uno. Solo se si è perso: chi intanto è andato altrove resta dov'è.
 *
 * ⚠️ Senza un comando, cioè il nome nella barra, si decide per ultimi: sul computer Impostazioni è a vista
 * insieme, e il suo effetto gira dopo. Preso prima, il fuoco passerebbe dalla pagina alla barra.
 *
 * @param waiting Un pannello è ancora aperto, e il fuoco è suo: si decide quando si chiude.
 */
export function useFocusAfterRemoval(ref: RefObject<HTMLElement | null>, waiting = false) {
	const count = useDeviceAccounts().others.length;
	const before = useRef(count);
	useEffect(() => {
		if (waiting) return;
		const gone = count < before.current;
		before.current = count;
		if (!gone) return;
		const button = ref.current?.querySelector("button");
		const take = () => {
			if (document.activeElement === document.body) (button ?? ref.current)?.focus({ preventScroll: true });
		};
		if (button) take();
		else queueMicrotask(take);
	}, [count, waiting, ref]);
}
