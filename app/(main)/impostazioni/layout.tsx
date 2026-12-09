import { cookies } from "next/headers";
import { SIDEBAR_COOKIE, sidebarVisibleFromCookie } from "@/lib/sidebar";
import { SettingsRail } from "@/components/features/SettingsIndex";
import { loadSettingsIndex } from "./settings-index";

/**
 * Impostazioni sul computer: l'elenco a sinistra e la sottopagina a destra,
 * da 1280 (#261, D21, variante A approvata il 2026-12-09). Da una sezione si
 * passa all'altra senza tornare indietro, e una pagina da tre campi non è più
 * una colonna da telefono in mezzo al vuoto. L'indirizzo segue la scelta, e
 * il tasto indietro del browser torna alla sottopagina di prima.
 *
 * Sotto 1280 il layout non aggiunge niente: le due scatole sono colonne flex
 * come il contenitore di `(main)` (`MainContentShell`), e la pagina ci sta
 * come prima. A destra il padding e il tetto li dà questo layout; le pagine li
 * tolgono da `xl:` (`SETTINGS_SUBPAGE`).
 *
 * ⚠️ Le letture dell'elenco partono solo dove la barra laterale si vede
 * (`SIDEBAR_COOKIE`, lo stesso criterio del suo footer): sul telefono ogni
 * sottopagina le pagherebbe per un elenco che non si mostra. Fra 1024 e 1279
 * partono e l'elenco resta nascosto: il cookie sa di `lg:`, non di `xl:`. Il
 * layout non si ri-renderizza fra una sottopagina e l'altra, quindi le paga il
 * caricamento completo e ogni `revalidatePath("/", "layout")`, che è ciò che
 * tiene freschi nome e conteggio.
 */
export default async function ImpostazioniLayout({ children }: { children: React.ReactNode }) {
	const store = await cookies();
	const index = sidebarVisibleFromCookie(store.get(SIDEBAR_COOKIE)?.value) ? (await loadSettingsIndex()).index : null;

	return (
		<div className="flex flex-col flex-1 min-w-0 xl:flex-row xl:items-start xl:gap-12 xl:px-10 xl:pt-9 xl:pb-12 xl:max-w-360 xl:mx-auto xl:w-full">
			{index && <SettingsRail data={index} />}
			<div className="flex flex-col flex-1 min-w-0">{children}</div>
		</div>
	);
}
