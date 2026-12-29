"use client";

import { createContext, use, useState, type ReactNode } from "react";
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
