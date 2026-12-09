import { cookies } from "next/headers";
import { getGoals } from "./actions";
import { getTransactions } from "../action";
import { getAccountOptions } from "../conti/actions";
import GoalsPageClient from "@/components/features/GoalsPageClient";
import RecentDeposits from "@/components/features/RecentDeposits";
import { getDictionary } from "@/lib/i18n/server";
import { logServerError } from "@/lib/errors";
import { SIDEBAR_COOKIE, sidebarVisibleFromCookie } from "@/lib/sidebar";
import type { Transaction } from "@/types";

/** Quanti versamenti nella colonna accanto alla griglia: quanti ne regge l'altezza di due card. */
const RECENT_DEPOSITS = 5;

export default async function RisparmiPage() {
	/*
	 * I versamenti recenti si vedono solo da 1280 (#261): si leggono solo dove
	 * la barra laterale si vede, come l'elenco di Impostazioni e la lista dei
	 * conti. Sul telefono la pagina legge ciò che leggeva prima.
	 */
	const side = sidebarVisibleFromCookie((await cookies()).get(SIDEBAR_COOKIE)?.value);
	const [result, t, deposits, accounts] = await Promise.all([
		getGoals(),
		getDictionary(),
		side ? getTransactions({ tipo: "risparmio", limit: RECENT_DEPOSITS }) : null,
		side ? getAccountOptions() : null,
	]);

	if ("error" in result) return <p className="p-6 text-muted text-sm">{t.goals.loadError}</p>;

	let aside = null;
	if (deposits && accounts) {
		if ("error" in deposits) logServerError("[obiettivi] versamenti:", deposits.error);
		// Senza i nomi dei conti le righe direbbero solo il giorno: un aiuto in
		// meno, non un errore della colonna.
		if ("error" in accounts) logServerError("[obiettivi] conti:", accounts.error);
		aside = (
			<RecentDeposits
				transactions={"error" in deposits ? null : ((deposits.data as Transaction[]) ?? [])}
				accounts={"error" in accounts ? [] : accounts.data}
			/>
		);
	}

	return (
		// Da `lg:` il wrapper delle pagine desktop di #108: la bottom nav non c'è
		// più, quindi il fondo torna a un margine normale.
		<div className="flex flex-col min-h-dvh px-5 pt-7 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full">
			<GoalsPageClient goals={result.data} aside={aside} />
		</div>
	);
}
