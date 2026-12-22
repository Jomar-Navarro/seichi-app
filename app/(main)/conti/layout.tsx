import { Suspense } from "react";
import AccountsRail from "@/components/features/AccountsRail";
import AccountsSkeleton from "@/components/features/AccountsSkeleton";
import { getDictionary } from "@/lib/i18n/server";
import { SPLIT_LAYOUT, SPLIT_RAIL, splitView } from "../split-view";
import { loadTrips } from "../viaggi/trips-data";
import { defaultAccount, loadAccounts } from "./accounts-data";

/**
 * Conti sul computer: da 1280 la lista a sinistra, larga 400, e il conto a
 * destra (#261, scheda `computer.md` §5), come Impostazioni. Da un conto si
 * passa all'altro senza tornare indietro; in `/conti` a destra c'è il conto
 * guardato (`defaultAccount`).
 *
 * Sotto 1280 il layout non aggiunge niente: le due scatole sono colonne flex,
 * e la pagina ci sta come prima. A destra il padding e il tetto li dà questo
 * layout; le pagine li tolgono da `xl:` (`SPLIT_PAGE`). Il contenitore è
 * quello delle altre pagine (1440, centrato), lo stesso per la lista e per
 * ogni conto: niente salta passando dall'uno all'altro.
 *
 * ⚠️ La lista si legge solo dove la barra laterale si vede (`splitView`), e
 * dentro un Suspense: il tocco sulla barra non aspetta il database, come la
 * pagina (30e). Il layout non si rende di nuovo fra un conto e l'altro: lo
 * rileggono il caricamento completo e ogni `router.refresh()`, cioè ogni
 * salvataggio dal pannello del conto.
 */
export default async function ContiLayout({ children }: { children: React.ReactNode }) {
	const split = await splitView();

	return (
		<div className={SPLIT_LAYOUT}>
			{split && (
				<Suspense fallback={<RailSkeleton />}>
					<Rail />
				</Suspense>
			)}
			<div className="flex flex-col flex-1 min-w-0">{children}</div>
		</div>
	);
}

async function Rail() {
	const [result, trips] = await Promise.all([loadAccounts(), loadTrips()]);
	// Una lettura fallita la dice la pagina, a destra, con «Riprova» (#124): la
	// stessa frase due volte, una per lato, non direbbe di più.
	if ("error" in result) return null;
	const fallback = await defaultAccount(result.data);
	return <AccountsRail accounts={result.data} trips={"data" in trips ? trips.data : null} defaultId={fallback?.id ?? null} />;
}

async function RailSkeleton() {
	const t = await getDictionary();
	return (
		<div className={SPLIT_RAIL}>
			<AccountsSkeleton title={t.accounts.title} loadingLabel={t.common.loading} />
		</div>
	);
}
