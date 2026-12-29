"use client";

import { createContext, use, type ReactNode } from "react";
import type { DeviceAccounts } from "@/lib/portachiavi";

const Context = createContext<DeviceAccounts>({ others: [], full: false });

/**
 * Gli altri account di questo dispositivo (#292), per chi li elenca e per ogni «Esci». Li legge il
 * layout dai cookie, senza rete: l'elenco cambia solo con una pagina intera, o con `forgetAccount()`,
 * che ridisegna il layout.
 */
export default function DeviceAccountsProvider({ value, children }: { value: DeviceAccounts; children: ReactNode }) {
	return <Context value={value}>{children}</Context>;
}

export const useDeviceAccounts = () => use(Context);
