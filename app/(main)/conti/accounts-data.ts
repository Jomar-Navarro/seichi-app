import { cache } from "react";
import { activeAccounts, isOwnAccount } from "@/lib/accounts";
import { getSelectedAccount } from "@/lib/accounts-server";
import type { AccountWithBalance } from "@/types";
import { getAccounts } from "./actions";

/**
 * I conti, letti una volta per render: li vogliono il layout (la lista accanto
 * al conto) e `/conti` (la lista della pagina e il conto da aprire).
 */
export const loadAccounts = cache(getAccounts);

/**
 * Il conto che `/conti` apre accanto alla lista: il conto guardato (il cookie,
 * glossario di CLAUDE.md) se è ancora fra i conti dell'utente e non è quello di
 * un viaggio (#305), altrimenti il primo attivo. L'indirizzo resta `/conti`: l'URL è un'istruzione, il cookie
 * una memoria, e una memoria che non vale più si dimentica.
 */
export async function defaultAccount(accounts: AccountWithBalance[]): Promise<AccountWithBalance | null> {
	const { id } = await getSelectedAccount();
	return accounts.find((a) => a.id === id && isOwnAccount(a)) ?? activeAccounts(accounts)[0] ?? null;
}
