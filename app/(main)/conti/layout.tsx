import { Suspense } from "react";
import AccountsRail from "@/components/features/AccountsRail";
import AccountsSkeleton from "@/components/features/AccountsSkeleton";
import { getDictionary } from "@/lib/i18n/server";
import { contiSplit, defaultAccount, loadAccounts } from "./accounts-data";

/**
 * Conti sul computer: da 1280 la lista a sinistra, larga 400, e il conto a
 * destra (#261, scheda `computer.md` §5), come Impostazioni. Da un conto si
 * passa all'altro senza tornare indietro; in `/conti` a destra c'è il conto
 * guardato (`defaultAccount`).
 *
 * Sotto 1280 il layout non aggiunge niente: le due scatole sono colonne flex,
 * e la pagina ci sta come prima. A destra il padding e il tetto li dà questo
 * layout; le pagine li tolgono da `xl:` (`CONTI_PAGE`). Il contenitore è
 * quello delle altre pagine (1440, centrato), lo stesso per la lista e per
 * ogni conto: niente salta passando dall'uno all'altro.
 *
 * ⚠️ La lista si legge solo dove la barra laterale si vede (`contiSplit`), e
 * dentro un Suspense: il tocco sulla barra non aspetta il database, come la
 * pagina (30e). Il layout non si rende di nuovo fra un conto e l'altro: lo
 * rileggono il caricamento completo e ogni `router.refresh()`, cioè ogni
 * salvataggio dal pannello del conto.
 */
export default async function ContiLayout({ children }: { children: React.ReactNode }) {
	const split = await contiSplit();

	return (
		<div className="flex flex-col flex-1 min-w-0 xl:flex-row xl:items-start xl:gap-12 xl:px-10 xl:pt-9 xl:pb-12 xl:max-w-360 xl:mx-auto xl:w-full">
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
	const result = await loadAccounts();
	// Una lettura fallita la dice la pagina, a destra, con «Riprova» (#124): la
	// stessa frase due volte, una per lato, non direbbe di più.
	if ("error" in result) return null;
	const fallback = await defaultAccount(result.data);
	return <AccountsRail accounts={result.data} defaultId={fallback?.id ?? null} />;
}

async function RailSkeleton() {
	const t = await getDictionary();
	return (
		<div className="hidden xl:flex flex-col w-100 shrink-0">
			<AccountsSkeleton title={t.accounts.title} loadingLabel={t.common.loading} />
		</div>
	);
}
