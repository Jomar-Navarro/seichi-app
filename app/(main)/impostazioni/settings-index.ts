import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getAccountContext } from "@/lib/account";
import { getDailyJobHealth } from "@/lib/jobs";
import { getI18n } from "@/lib/i18n/server";
import { fill, lookup } from "@/lib/i18n/format";
import { APP_LOCK_ENABLED_COOKIE } from "@/lib/app-lock";
import { logServerError } from "@/lib/errors";
import type { SettingsIndexData } from "@/components/features/SettingsIndex";

/**
 * Ciò che l'elenco di Impostazioni mostra: il nome, l'email, il conteggio
 * delle categorie, chi gestisce la password, il PIN, l'avviso del job.
 *
 * Lo leggono due posti: la pagina `/impostazioni`, che sul telefono È
 * l'elenco, e da 1280 il layout, che lo tiene a sinistra di ogni sottopagina
 * (#261, D21). Su `/impostazioni` girano nello stesso render, e `cache()` fa sì
 * che le letture partano una volta sola.
 *
 * `account` resta sul server (la pagina ci legge valuta e lingua); `index` è
 * fatto solo di valori serializzabili, per il componente client.
 */
export const loadSettingsIndex = cache(async () => {
	const [account, jobHealth, { t }] = await Promise.all([getAccountContext(), getDailyJobHealth(), getI18n()]);

	const supabase = await createClient();
	// Il filtro esplicito è ridondante con la policy RLS, ed è voluto: se un
	// domani quella policy venisse allentata, il conteggio non deve diventare
	// globale senza che nessuno se ne accorga.
	const { count: categoriesCount, error: categoriesError } = await supabase
		.from("categories")
		.select("id", { count: "exact", head: true })
		.eq("user_id", account.userId);
	// ⚠️ Su un errore la riga non dice "0" (#124): uno zero è un'affermazione —
	// "non hai categorie" — e su una lettura fallita è falsa.
	if (categoriesError) logServerError("[impostazioni] conteggio categorie:", categoriesError.message);

	// Fase 26a — il PIN vero non lascia mai questo dispositivo (localStorage),
	// ma il flag "un PIN è configurato" è nel cookie apposta per questo: farlo
	// sapere anche a schermate che non sono la schermata di blocco. È solo la
	// copia del PIN (#125): `PinLockRow` (`SettingsIndex`, che ha preso il posto di `PinLockStatus`) la usa per il primo disegno e nel
	// browser decide con `localStorage`, o chi ha il PIN leggerebbe «Spento».
	const pinEnabled = (await cookies()).get(APP_LOCK_ENABLED_COOKIE)?.value === "1";

	/*
	 * Per un account entrato con Google o Facebook la riga della password resta,
	 * spenta e senza «›», e dice chi la gestisce: il provider si legge da
	 * `user.identities`, la stessa fonte di `hasPasswordIdentity`.
	 */
	const passwordManagedBy = account.hasPasswordIdentity
		? null
		: account.externalProvider
			? lookup(
					t.settings.providers,
					account.externalProvider,
					(provider) => fill(t.settings.passwordManagedBy, { provider }),
					t.settings.passwordManagedByOther,
				)
			: t.settings.passwordManagedByOther;

	const index: SettingsIndexData = {
		displayName: account.displayName,
		avatarUrl: account.avatarUrl,
		initials: account.initials,
		email: account.email,
		categoriesValue: categoriesError ? t.common.unavailable : (categoriesCount ?? 0),
		passwordManagedBy,
		pinEnabled,
		// L'etichetta segue l'AMBITO: «automazioni ferme» sarebbe falso se a
		// fallire sono state le sole notifiche.
		jobAlert: jobHealth?.stale ? t.jobHealth[jobHealth.scope].rowLabel : null,
	};

	return { account, index };
});
