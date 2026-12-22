"use client";

import { usePathname } from "next/navigation";
import AccountsPageClient from "./AccountsPageClient";
import { useI18n } from "./I18nProvider";
import type { TripSummary } from "@/lib/trips";
import type { AccountWithBalance } from "@/types";
import { SPLIT_RAIL_ATTR } from "@/components/UI/journey-motion";

/**
 * La lista dei conti accanto al conto aperto, da 1280 (#261, scheda
 * `computer.md` §5). È la lista di `/conti`, larga 400, con la riga del conto
 * aperto sul fondo della voce attiva.
 *
 * Il conto aperto si legge dall'indirizzo, perché il layout non si rende di
 * nuovo passando da un conto all'altro; in `/conti` è quello che la pagina
 * apre da sé (`defaultId`), senza cambiare l'indirizzo.
 */
export default function AccountsRail({
	accounts,
	trips,
	defaultId,
}: {
	accounts: AccountWithBalance[];
	trips: TripSummary[] | null;
	defaultId: string | null;
}) {
	const { t } = useI18n();
	const pathname = usePathname();
	const currentId = pathname === "/conti" ? defaultId : (pathname.split("/")[2] ?? null);

	return (
		<nav aria-label={t.accounts.title} {...{ [SPLIT_RAIL_ATTR]: "" }} className="hidden xl:flex flex-col w-100 shrink-0">
			<AccountsPageClient accounts={accounts} trips={trips} rail currentId={currentId} />
		</nav>
	);
}
