import { cache } from "react";
import { cookies } from "next/headers";
import { SIDEBAR_COOKIE, sidebarVisibleFromCookie } from "@/lib/sidebar";
import { getSelectedAccount } from "@/lib/accounts-server";
import type { AccountWithBalance } from "@/types";
import { getAccounts } from "./actions";

/**
 * I conti, letti una volta per render: li vogliono il layout (la lista accanto
 * al conto) e `/conti` (la lista della pagina e il conto da aprire).
 */
export const loadAccounts = cache(getAccounts);

/**
 * Se la lista sta accanto al conto (#261, da 1280). Lo decide la barra
 * laterale (`SIDEBAR_COOKIE`), come in Impostazioni: sul telefono il layout non
 * legge niente e la pagina resta quella di prima. Fra 1024 e 1279 la lista si
 * legge e resta nascosta: il cookie sa di `lg:`, non di `xl:`.
 */
export async function contiSplit(): Promise<boolean> {
	return sidebarVisibleFromCookie((await cookies()).get(SIDEBAR_COOKIE)?.value);
}

/**
 * Il conto che `/conti` apre accanto alla lista: il conto guardato (il cookie,
 * glossario di CLAUDE.md) se è ancora fra i conti dell'utente, altrimenti il
 * primo attivo. L'indirizzo resta `/conti`: l'URL è un'istruzione, il cookie
 * una memoria, e una memoria che non vale più si dimentica.
 */
export async function defaultAccount(accounts: AccountWithBalance[]): Promise<AccountWithBalance | null> {
	const { id } = await getSelectedAccount();
	return accounts.find((a) => a.id === id) ?? accounts.find((a) => !a.archived) ?? null;
}
